// ---------------------------------------------------------------------------
// Asaas — regra de negócio: conexão do escritório, cobrança da parcela no
// Asaas e sincronia nos dois sentidos (CRM → Asaas pelas rotas; Asaas → CRM
// pelo webhook). Toda consulta leva tenant_id: nada aqui cruza escritórios.
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { variantesContato } from '../db/repositories.js';
import { decifrar } from './cofre.js';
import {
  AsaasErro,
  type Conta,
  type AsaasCobranca,
  atualizarCliente,
  atualizarCobranca,
  celularParaAsaas,
  clientesPorCpf,
  cobrancasPorReferencia,
  contatoDoAsaas,
  cpfCnpjValido,
  criarCliente,
  criarCobranca,
  desfazerDinheiro,
  excluirCobranca,
  excluirWebhook,
  obterCliente,
  obterCobranca,
  receberEmDinheiro,
} from './client.js';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const soDigitos = (v: unknown): string => String(v ?? '').replace(/\D/g, '');
export const hojeBRT = (): string => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

/** Status do Asaas que significam "dinheiro recebido". */
export const PAGO_ASAAS = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DUNNING_RECEIVED'];
/** Recebido de verdade pelo Asaas (boleto/Pix, ou recuperado na negativação) — não dá pra desfazer pelo CRM. */
const PAGO_PELO_ASAAS = ['RECEIVED', 'CONFIRMED', 'DUNNING_RECEIVED'];
/** Em disputa, estorno ou negativação: a régua de lembretes não mexe. */
export const SEM_LEMBRETE_ASAAS = ['REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL', 'DUNNING_REQUESTED'];

export interface AsaasCfg {
  tenant_id: string;
  chave_cifrada: string | null;
  chave_final: string | null;
  ambiente: 'producao' | 'sandbox' | null;
  conta_nome: string | null;
  webhook_id: string | null;
  webhook_token: string | null;
  conectado_em: string | null;
  conectado_por?: string | null;
  desligar_notif: boolean;
  instancia_avisos: string | null;
  usar_principal: boolean;
  regua: unknown;
  ultimo_erro: string | null;
  ultimo_webhook_em: string | null;
}

/** migrado=false: o SQL do Asaas ainda não rodou neste banco. */
export async function lerCfg(tenantId: string): Promise<{ cfg: AsaasCfg | null; migrado: boolean }> {
  const { data, error } = await db.from('crm_asaas_config').select('*').eq('tenant_id', tenantId).maybeSingle();
  if (error) {
    const falta = error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message ?? '');
    if (!falta) throw new Error('asaas_cfg: ' + error.message); // soluço do banco não vira "não conectado"
    return { cfg: null, migrado: false };
  }
  return { cfg: (data as AsaasCfg) ?? null, migrado: true };
}

/** Conta pronta pra chamar o Asaas, ou null (não conectado / chave ilegível). */
export function contaDe(cfg: AsaasCfg | null): Conta | null {
  if (!cfg?.chave_cifrada || !cfg.ambiente) return null;
  const chave = decifrar(cfg.chave_cifrada);
  return chave ? { chave, ambiente: cfg.ambiente } : null;
}

/**
 * O módulo Asaas está ligado neste escritório? (fecha tudo quando desligado)
 * Soluço do banco LANÇA erro — nunca vira "desligado": quem chama decide o que
 * fazer (o webhook pede pro Asaas reenviar, as telas mostram erro).
 */
export async function moduloLigado(tenantId: string): Promise<boolean> {
  const { data, error } = await db.from('tenants').select('modulos, ativo').eq('id', tenantId).maybeSingle();
  if (error) {
    if (error.code === '42703' || /column .* does not exist/i.test(error.message ?? '')) return false; // banco sem a coluna de módulos
    throw new Error('modulos: ' + error.message);
  }
  if (!data) return false;
  return (data as any).ativo !== false && (data as any).modulos?.asaas === true;
}

export class PrecisaCpf extends Error {
  constructor(public motivo: 'falta' | 'invalido') {
    super(motivo === 'falta' ? 'informe o CPF ou CNPJ do cliente' : 'CPF ou CNPJ inválido — confira os números');
  }
}

const COLS_PARC =
  'id, tenant_id, lead_id, descricao, valor, vencimento, status, pago_em, asaas_id, asaas_url, asaas_status, asaas_cliente_id, asaas_cliente_nome, origem, forma';

// ---------- CRM → Asaas ----------

/** Garante o cliente no Asaas (procura pelo CPF antes de criar) e devolve o id dele. */
async function garantirCliente(conta: Conta, cfg: AsaasCfg, lead: any, cpfInformado: unknown): Promise<string> {
  if (lead.asaas_cliente_id) return String(lead.asaas_cliente_id);
  const cpf = soDigitos(cpfInformado) || soDigitos(lead.cpf_cnpj);
  if (!cpf) throw new PrecisaCpf('falta');
  if (!cpfCnpjValido(cpf)) throw new PrecisaCpf('invalido');
  const conv = Array.isArray(lead.conversations) ? lead.conversations[0] : lead.conversations;
  const nome = String(lead.nome || conv?.nome_contato || 'Cliente').slice(0, 100);
  // O Asaas aceita vários cadastros com o mesmo CPF (inclusive criados pelo próprio
  // pagador num link de pagamento, com o e-mail que ele quiser). Só reaproveita um
  // cadastro que ESTE CRM criou pra ESTE cliente; senão cria um novo — os avisos do
  // Asaas nunca vão pra um contato que não veio do escritório.
  const cel = celularParaAsaas(conv?.contato);
  const achados = await clientesPorCpf(conta, cpf);
  let cli = achados.find((c) => c.externalReference === lead.id) ?? null;
  if (!cli) {
    const corpo: Record<string, unknown> = {
      name: nome,
      cpfCnpj: cpf,
      externalReference: lead.id,
      notificationDisabled: cfg.desligar_notif === true,
    };
    try {
      cli = await criarCliente(conta, cel ? { ...corpo, mobilePhone: cel } : corpo);
    } catch (err) {
      // telefone que o Asaas não aceita não pode impedir a cobrança: tenta sem ele
      if (!(err instanceof AsaasErro) || err.status !== 400 || !cel) throw err;
      cli = await criarCliente(conta, corpo);
    }
  } else if (cfg.desligar_notif && cli.notificationDisabled === false) {
    await atualizarCliente(conta, cli.id, { notificationDisabled: true }).catch(() => undefined);
  }
  const { error } = await db.from('leads').update({ cpf_cnpj: cpf, asaas_cliente_id: cli.id }).eq('id', lead.id).eq('tenant_id', cfg.tenant_id);
  if (error) throw new Error('asaas_cliente: ' + error.message);
  return cli.id;
}

const emAndamento = new Set<string>(); // evita duas cobranças pro mesmo clique duplo

export type ResultadoCobranca =
  | { ok: true; parcela: any }
  | { ok: false; erro: string; precisaCpf?: boolean; status: number };

/** Gera no Asaas a cobrança (Pix e/ou boleto, nunca cartão) de UMA parcela pendente do CRM. */
export async function gerarCobranca(
  tenantId: string,
  parcelaId: string,
  opts: { cpf?: unknown; forma?: unknown },
): Promise<ResultadoCobranca> {
  if (!UUID_RE.test(parcelaId)) return { ok: false, erro: 'parcela inválida', status: 400 };
  const { cfg } = await lerCfg(tenantId);
  const conta = contaDe(cfg);
  if (!cfg || !conta) return { ok: false, erro: 'conecte a conta do Asaas primeiro', status: 400 };
  const chave = `${tenantId}:${parcelaId}`;
  if (emAndamento.has(chave)) return { ok: false, erro: 'essa cobrança já está sendo gerada', status: 409 };
  emAndamento.add(chave);
  try {
    const { data: parc, error: eParc } = await db.from('crm_parcelas').select(COLS_PARC).eq('id', parcelaId).eq('tenant_id', tenantId).maybeSingle();
    if (eParc) throw new Error('asaas_parcela: ' + eParc.message);
    if (!parc) return { ok: false, erro: 'parcela não encontrada', status: 404 };
    if (parc.status === 'pago') return { ok: false, erro: 'esta parcela já está paga', status: 400 };
    if (parc.asaas_id) return { ok: true, parcela: parc }; // já tem cobrança: devolve a que existe
    if (!parc.lead_id) return { ok: false, erro: 'vincule a parcela a um cliente antes de cobrar', status: 400 };
    const { data: lead } = await db
      .from('leads')
      .select('id, nome, cpf_cnpj, asaas_cliente_id, conversations(contato, nome_contato)')
      .eq('id', parc.lead_id)
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (!lead) return { ok: false, erro: 'cliente não encontrado', status: 404 };

    const cliente = await garantirCliente(conta, cfg, lead, opts.cpf);
    const hoje = hojeBRT();
    const venc = String(parc.vencimento).slice(0, 10);
    // Cartão de crédito fica de fora: nele o Asaas desconta taxa e o escritório recebe menos
    // que a parcela. BOLETO = "Pix ou boleto" (o boleto do Asaas sai com o QR Code do Pix
    // quando a conta tem chave Pix); PIX = só Pix. Nunca UNDEFINED, que abriria o cartão.
    const forma = String(opts.forma) === 'PIX' ? 'PIX' : 'BOLETO';
    const valor = Math.round(Number(parc.valor) * 100) / 100;
    // Já existe cobrança viva com a referência desta parcela (clique repetido depois de
    // uma falha no meio do caminho)? Usa ela — nunca cria a mesma cobrança duas vezes.
    const jaTem = (await cobrancasPorReferencia(conta, parc.id)).find((c) => c.customer === cliente && Math.abs(Number(c.value) - valor) < 0.005);
    const cob =
      jaTem ??
      (await criarCobranca(conta, {
        customer: cliente,
        billingType: forma,
        value: valor,
        dueDate: venc < hoje ? hoje : venc, // o Asaas não aceita vencimento no passado
        description: String(parc.descricao || 'Honorários').slice(0, 300),
        externalReference: parc.id,
      }));
    const campos = {
      asaas_id: cob.id,
      asaas_url: urlSegura(cob.invoiceUrl ?? cob.bankSlipUrl),
      asaas_status: cob.status ?? 'PENDING',
      asaas_cliente_id: cliente,
      forma: cob.billingType ?? forma,
    };
    // o webhook PAYMENT_CREATED pode ter chegado antes e já ligado as duas pontas — tudo bem
    const { error: eGrava } = await db.from('crm_parcelas').update(campos).eq('id', parc.id).eq('tenant_id', tenantId).is('asaas_id', null);
    if (eGrava) {
      logger.error({ tenant: tenantId, parcela: parc.id }, 'Asaas: cobrança criada, mas não consegui gravar o vínculo');
      return { ok: false, erro: 'a cobrança foi criada no Asaas, mas não consegui gravar aqui — clique em gerar de novo (não duplica)', status: 500 };
    }
    logger.info({ tenant: tenantId, parcela: parc.id, reaproveitada: !!jaTem }, 'Asaas: cobrança gerada');
    return { ok: true, parcela: { ...parc, ...campos } };
  } catch (err) {
    if (err instanceof PrecisaCpf) return { ok: false, erro: err.message, precisaCpf: true, status: 400 };
    if (err instanceof AsaasErro) return { ok: false, erro: err.descricao, status: err.status >= 400 && err.status < 500 && err.status !== 429 ? 400 : 502 };
    logger.error({ err, tenant: tenantId }, 'Asaas: falha ao gerar cobrança');
    return { ok: false, erro: 'não consegui gerar a cobrança agora', status: 500 };
  } finally {
    emAndamento.delete(chave);
  }
}

/** Só aceita link https do próprio Asaas (o link vai pra tela e pro WhatsApp do cliente). */
export function urlSegura(u: unknown): string | null {
  try {
    const url = new URL(String(u ?? ''));
    if (url.protocol !== 'https:') return null;
    if (!/(^|\.)asaas\.com$/i.test(url.hostname)) return null;
    return url.toString().slice(0, 500);
  } catch {
    return null;
  }
}

type Gancho = { bloqueia?: string; aviso?: string };

/** null SÓ quando o módulo está desligado ou não há conta conectada. Soluço do banco lança erro. */
async function contaDoTenant(tenantId: string): Promise<Conta | null> {
  if (!(await moduloLigado(tenantId))) return null;
  return contaDe((await lerCfg(tenantId)).cfg);
}
const SEM_CONFIRMAR = 'não consegui confirmar com o Asaas agora — tente de novo em instantes';
/** Roda `f` com a conta do escritório. Sem conta: nada a fazer. Não deu pra saber: devolve `naDuvida` (nunca "segue sem o Asaas"). */
/** naDuvida = o banco não respondeu; semConta = módulo desligado ou conta desconectada. */
async function comConta(tenantId: string, naDuvida: Gancho, semConta: Gancho, f: (conta: Conta) => Promise<Gancho>): Promise<Gancho> {
  let conta: Conta | null;
  try {
    conta = await contaDoTenant(tenantId);
  } catch {
    return naDuvida;
  }
  return conta ? f(conta) : semConta;
}
const COBRANCA_VIVA = 'a cobrança desta parcela continua valendo no Asaas, e a conta não está conectada aqui (ou o módulo está desligado)';

/** O escritório marcou a parcela como paga no CRM: avisa o Asaas ("recebido em dinheiro"). */
export async function aoMarcarPaga(tenantId: string, parc: any): Promise<Gancho> {
  if (!parc?.asaas_id || PAGO_ASAAS.includes(String(parc.asaas_status))) return {};
  const naoDeu = (d: string): Gancho => ({
    aviso: `Marquei como paga aqui, mas o Asaas não aceitou a baixa (${d}). Dê a baixa também no painel do Asaas pra cobrança parar de valer.`,
  });
  const solta: Gancho = { aviso: `Marquei como paga aqui, mas ${COBRANCA_VIVA}. Cancele a cobrança no painel do Asaas, senão o cliente ainda consegue pagar o link.` };
  return comConta(tenantId, naoDeu('sem comunicação agora'), solta, async (conta) => {
    try {
      await receberEmDinheiro(conta, parc.asaas_id, { paymentDate: hojeBRT(), value: Number(parc.valor), notifyCustomer: false });
      await db.from('crm_parcelas').update({ asaas_status: 'RECEIVED_IN_CASH' }).eq('id', parc.id).eq('tenant_id', tenantId);
      return {};
    } catch (err) {
      return naoDeu(err instanceof AsaasErro ? err.descricao : 'falha de comunicação');
    }
  });
}

/** Reabrir parcela: só dá se a baixa foi manual. Dinheiro que entrou pelo Asaas se estorna lá. */
export async function aoReabrir(tenantId: string, parc: any): Promise<Gancho> {
  if (!parc?.asaas_id) return {};
  const st = String(parc.asaas_status);
  if (PAGO_PELO_ASAAS.includes(st)) {
    return { bloqueia: 'esta parcela foi paga pelo Asaas — o estorno é feito no painel do Asaas e volta pra cá sozinho' };
  }
  if (st !== 'RECEIVED_IN_CASH') return {};
  return comConta(tenantId, { bloqueia: SEM_CONFIRMAR }, {}, async (conta) => {
    try {
      const cob = await desfazerDinheiro(conta, parc.asaas_id);
      await db.from('crm_parcelas').update({ asaas_status: cob?.status ?? 'PENDING' }).eq('id', parc.id).eq('tenant_id', tenantId);
      return {};
    } catch (err) {
      return { bloqueia: 'o Asaas não deixou reabrir: ' + (err instanceof AsaasErro ? err.descricao : 'falha de comunicação') };
    }
  });
}

/** Excluir parcela com cobrança no Asaas: apaga lá primeiro (senão o cliente paga um boleto órfão). */
export async function aoExcluir(tenantId: string, parc: any): Promise<Gancho> {
  if (!parc?.asaas_id) return {};
  if (PAGO_PELO_ASAAS.includes(String(parc.asaas_status))) {
    return { bloqueia: 'esta parcela foi paga pelo Asaas — ela faz parte do seu caixa e não pode ser apagada' };
  }
  // Asaas desconectado ou módulo desligado: apaga só aqui, avisando. Banco oscilando: não apaga nada.
  const solta: Gancho = !['PENDING', 'OVERDUE', '', 'null', 'undefined'].includes(String(parc.asaas_status ?? '')) ? {} : { aviso: `Apaguei aqui, mas ${COBRANCA_VIVA}. Cancele a cobrança no painel do Asaas, senão o cliente ainda consegue pagar o link.` };
  return comConta(tenantId, { bloqueia: SEM_CONFIRMAR }, solta, async (conta) => {
    try {
      await excluirCobranca(conta, parc.asaas_id);
      return {};
    } catch (err) {
      if (err instanceof AsaasErro && err.status === 404) return {}; // já não existe lá
      return { bloqueia: 'o Asaas não deixou excluir a cobrança: ' + (err instanceof AsaasErro ? err.descricao : 'falha de comunicação') };
    }
  });
}

/** Editar valor/vencimento/descrição de parcela com cobrança: muda no Asaas antes de gravar aqui. */
export async function aoEditar(tenantId: string, parc: any, patch: { valor?: number; vencimento?: string; descricao?: string }): Promise<Gancho> {
  if (!parc?.asaas_id) return {};
  const corpo: Record<string, unknown> = {};
  if (patch.valor !== undefined && Number(patch.valor) !== Number(parc.valor)) corpo.value = patch.valor;
  if (patch.vencimento !== undefined && patch.vencimento !== String(parc.vencimento).slice(0, 10)) corpo.dueDate = patch.vencimento;
  if (patch.descricao !== undefined && patch.descricao !== parc.descricao) corpo.description = patch.descricao;
  if (!Object.keys(corpo).length) return {};
  if (PAGO_ASAAS.includes(String(parc.asaas_status))) return { bloqueia: 'cobrança já paga no Asaas não pode ser alterada' };
  // sem conta não altera: a parcela ficaria diferente do boleto que o cliente tem em mãos
  const solta: Gancho = { bloqueia: `não alterei: ${COBRANCA_VIVA}. Conecte a conta de novo pra mudar valor, vencimento ou descrição` };
  return comConta(tenantId, { bloqueia: SEM_CONFIRMAR }, solta, async (conta) => {
    try {
      await atualizarCobranca(conta, parc.asaas_id, corpo);
      return {};
    } catch (err) {
      return { bloqueia: 'o Asaas não aceitou a alteração: ' + (err instanceof AsaasErro ? err.descricao : 'falha de comunicação') };
    }
  });
}

/**
 * A conta que está sendo conectada é OUTRA em relação aos vínculos já gravados?
 * Confere buscando nela cobranças e pagadores que este escritório já tinha. Se
 * NENHUM existir lá, é outra conta (ou saiu do sandbox pra produção). Só responde;
 * quem solta os vínculos é soltarVinculosDaContaAntiga, depois de gravar a conexão.
 */
export async function contaEhOutra(tenantId: string, conta: Conta): Promise<boolean> {
  const [parcs, leads] = await Promise.all([
    db.from('crm_parcelas').select('asaas_id').eq('tenant_id', tenantId).not('asaas_id', 'is', null).order('created_at', { ascending: false }).limit(2),
    db.from('leads').select('asaas_cliente_id').eq('tenant_id', tenantId).not('asaas_cliente_id', 'is', null).limit(2),
  ]);
  if (parcs.error || leads.error) throw new Error('asaas_troca: ' + (parcs.error ?? leads.error)!.message);
  const sondas: (() => Promise<unknown>)[] = [
    ...(parcs.data ?? []).map((p: any) => () => obterCobranca(conta, String(p.asaas_id))),
    ...(leads.data ?? []).map((l: any) => () => obterCliente(conta, String(l.asaas_cliente_id))),
  ];
  if (!sondas.length) return false; // nada gravado: nada a soltar
  for (const sonda of sondas) {
    try {
      await sonda();
      return false; // achou pelo menos um: é a mesma conta
    } catch (err) {
      // só 404 quer dizer "não existe nesta conta"; qualquer outra resposta (403 de chave
      // restrita, queda) NÃO autoriza soltar vínculo nenhum — a conexão é recusada e tenta-se de novo
      if (!(err instanceof AsaasErro) || err.status !== 404) throw err;
    }
  }
  return true;
}

/**
 * Solta tudo o que apontava pra conta antiga (chamar DEPOIS de gravar a conexão nova):
 * cobranças em aberto que só existiam lá somem, parcelas do CRM e clientes perdem o vínculo.
 * Parcela já paga fica como está — é histórico de caixa.
 */
export async function soltarVinculosDaContaAntiga(tenantId: string): Promise<void> {
  const a = await db.from('crm_parcelas').delete().eq('tenant_id', tenantId).eq('origem', 'asaas').eq('status', 'pendente');
  const b = await db
    .from('crm_parcelas')
    .update({ asaas_id: null, asaas_url: null, asaas_status: null, asaas_cliente_id: null })
    .eq('tenant_id', tenantId)
    .eq('status', 'pendente')
    .not('asaas_id', 'is', null);
  const c = await db.from('leads').update({ asaas_cliente_id: null }).eq('tenant_id', tenantId).not('asaas_cliente_id', 'is', null);
  const erro = a.error ?? b.error ?? c.error;
  if (erro) throw new Error('asaas_troca: ' + erro.message);
  logger.info({ tenant: tenantId }, 'Asaas: conta diferente da anterior — vínculos antigos soltos');
}

/** Escritório excluído: apaga o webhook no Asaas e a chave guardada (não fica credencial de quem saiu). */
export async function esquecerContaDoTenant(tenantId: string): Promise<void> {
  const { cfg, migrado } = await lerCfg(tenantId);
  if (!migrado || !cfg) return;
  const conta = contaDe(cfg);
  if (conta && cfg.webhook_id) await excluirWebhook(conta, cfg.webhook_id).catch(() => undefined);
  const { error } = await db
    .from('crm_asaas_config')
    .update({ chave_cifrada: null, chave_final: null, ambiente: null, webhook_id: null, webhook_token: null, conectado_em: null, regua: {} })
    .eq('tenant_id', tenantId);
  if (error) throw new Error('asaas_esquecer: ' + error.message);
}

// ---------- Asaas → CRM ----------

/**
 * De qual cliente do CRM é um pagador do Asaas. Só vale vínculo CONFIRMADO: o id
 * do pagador já está no cadastro do cliente (porque este CRM gerou uma cobrança
 * pra ele, ou porque alguém do escritório ligou os dois na tela). Nada de casar
 * por CPF ou telefone — num link de pagamento é o próprio pagador quem digita
 * esses dados, e um terceiro poderia jogar cobrança na pasta de outro cliente.
 */
async function leadDoClienteAsaas(
  tenantId: string,
  conta: Conta | null,
  clienteId: string,
): Promise<{ leadId: string | null; nome: string | null }> {
  const { data: ligado, error } = await db
    .from('leads')
    .select('id, nome')
    .eq('tenant_id', tenantId)
    .eq('asaas_cliente_id', clienteId)
    .order('id')
    .limit(1);
  if (error) throw new Error('asaas_lead: ' + error.message);
  if (ligado?.length) return { leadId: ligado[0].id, nome: ligado[0].nome ?? null };
  if (!conta) return { leadId: null, nome: null };
  try {
    const cli = await obterCliente(conta, clienteId); // só pelo nome, pra tela de "sem cliente"
    return { leadId: null, nome: String(cli?.name ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120) || null };
  } catch {
    return { leadId: null, nome: null };
  }
}

const dinheiro = (v: unknown): number => Math.round((Number(v) || 0) * 100) / 100;
const pagoEm = (p: AsaasCobranca): string => {
  const d = [p.paymentDate, p.clientPaymentDate].find((x) => DATA_RE.test(String(x ?? '')));
  return `${d ?? hojeBRT()}T12:00:00-03:00`; // meio-dia de Brasília: o dia não escorrega no fuso
};

/**
 * Aplica no CRM o estado de uma cobrança do Asaas. `p` tem que ser a cobrança
 * LIDA do Asaas (webhook: a rota busca pelo id antes de chamar aqui; sincronizar:
 * vem da listagem) — nunca o corpo do webhook, que pode ser velho ou forjado.
 * Reaplicar não muda nada. Qualquer falha de banco lança erro (o Asaas reenvia).
 */
export async function aplicarCobranca(tenantId: string, cfg: AsaasCfg, evento: string, p: AsaasCobranca): Promise<'criada' | 'atualizada' | 'removida' | 'ignorada'> {
  if (!p?.id || typeof p.id !== 'string' || p.id.length > 80) return 'ignorada';
  const r0 = await db.from('crm_parcelas').select(COLS_PARC).eq('tenant_id', tenantId).eq('asaas_id', p.id).maybeSingle();
  if (r0.error) throw new Error('asaas_buscar: ' + r0.error.message);
  let parc = r0.data ?? null;
  if (!parc && UUID_RE.test(String(p.externalReference ?? ''))) {
    // cobrança que NÓS criamos e o webhook chegou antes de gravarmos o id. Só adota
    // se for mesmo a nossa: mesmo valor e mesmo pagador do cliente da parcela — a
    // referência sozinha qualquer um com acesso ao painel do Asaas consegue escrever.
    const r = await db.from('crm_parcelas').select(COLS_PARC).eq('tenant_id', tenantId).eq('id', String(p.externalReference)).is('asaas_id', null).maybeSingle();
    if (r.error) throw new Error('asaas_buscar: ' + r.error.message);
    const cand = r.data ?? null;
    if (cand?.lead_id && Math.abs(dinheiro(cand.valor) - dinheiro(p.value)) < 0.005) {
      const rl = await db.from('leads').select('asaas_cliente_id').eq('id', cand.lead_id).eq('tenant_id', tenantId).maybeSingle();
      if (rl.error) throw new Error('asaas_buscar: ' + rl.error.message);
      if (rl.data?.asaas_cliente_id && rl.data.asaas_cliente_id === p.customer) parc = cand;
    }
  }

  // Excluída: só quando o próprio Asaas diz (deleted=true, ou a cobrança sumiu de lá —
  // a rota do webhook monta esse caso). O nome do evento, sozinho, não apaga nada.
  if (p.deleted === true) {
    if (!parc || evento === 'REPARO') return 'ignorada'; // a reposição automática não remove nada
    if (parc.origem === 'asaas' && parc.status !== 'pago') {
      const del = await db.from('crm_parcelas').delete().eq('id', parc.id).eq('tenant_id', tenantId);
      if (del.error) throw new Error('asaas_remover: ' + del.error.message);
      return 'removida';
    }
    // nasceu no CRM (ou já tem dinheiro recebido): a parcela fica, só perde o vínculo
    const upd = await db.from('crm_parcelas').update({ asaas_id: null, asaas_url: null, asaas_status: 'DELETED' }).eq('id', parc.id).eq('tenant_id', tenantId);
    if (upd.error) throw new Error('asaas_remover: ' + upd.error.message);
    return 'atualizada';
  }

  const pago = PAGO_ASAAS.includes(String(p.status));
  const campos: Record<string, unknown> = {
    asaas_id: p.id,
    asaas_url: urlSegura(p.invoiceUrl ?? p.bankSlipUrl),
    asaas_status: String(p.status ?? '').slice(0, 40) || null,
    asaas_cliente_id: p.customer ? String(p.customer).slice(0, 80) : null,
    forma: p.billingType ? String(p.billingType).slice(0, 30) : null,
  };
  const valor = dinheiro(p.value);
  const venc = DATA_RE.test(String(p.dueDate ?? '')) ? String(p.dueDate) : null;

  if (!parc) {
    // REPARO (reposição automática depois de o aviso ficar parado): só atualiza o que já está no CRM
    if (evento === 'REPARO' || !venc || !(valor > 0)) return 'ignorada';
    const dono = p.customer ? await leadDoClienteAsaas(tenantId, contaDe(cfg), String(p.customer)) : { leadId: null, nome: null };
    const linha = {
      tenant_id: tenantId,
      lead_id: dono.leadId,
      descricao: String(p.description ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200) || 'Cobrança do Asaas',
      valor,
      vencimento: venc,
      status: pago ? 'pago' : 'pendente',
      pago_em: pago ? pagoEm(p) : null,
      origem: 'asaas',
      asaas_cliente_nome: dono.nome,
      ...campos,
    };
    const { error } = await db.from('crm_parcelas').insert(linha);
    if (!error) return 'criada';
    if (!/duplicate|unique/i.test(error.message ?? '')) throw new Error('asaas_inserir: ' + error.message);
    // dois eventos da mesma cobrança ao mesmo tempo: o outro já criou — segue como atualização
    const r = await db.from('crm_parcelas').select(COLS_PARC).eq('tenant_id', tenantId).eq('asaas_id', p.id).maybeSingle();
    if (r.error) throw new Error('asaas_buscar: ' + r.error.message);
    parc = r.data ?? null;
    if (!parc) return 'ignorada';
  }

  const patch: Record<string, unknown> = { ...campos };
  if (pago && parc.status !== 'pago') {
    patch.status = 'pago';
    patch.pago_em = pagoEm(p);
  } else if (!pago && parc.status === 'pago' && PAGO_ASAAS.includes(String(parc.asaas_status))) {
    // estava pago PELO Asaas e o Asaas agora diz que não está (estorno, baixa desfeita,
    // contestação). Baixa dada à mão no CRM, que o Asaas nunca registrou, não é desfeita.
    if (evento === 'SYNC' || evento === 'REPARO') {
      // A sincronização trabalha com uma lista que pode ter alguns segundos de idade: se o aviso de
      // pagamento chegou nesse intervalo, a lista ainda diz "pendente". Antes de desfazer uma baixa,
      // confere a cobrança agora; na dúvida, não desfaz.
      const contaAgora = contaDe(cfg);
      let segueNaoPago = false;
      try {
        const real = contaAgora ? await obterCobranca(contaAgora, String(p.id)) : null;
        // só desfaz com resposta inteira e da MESMA cobrança dizendo, agora, que não está paga
        segueNaoPago = !!real && real.id === p.id && typeof real.status === 'string' && real.status.length > 0 && !PAGO_ASAAS.includes(real.status);
      } catch {
        segueNaoPago = false;
      }
      if (!segueNaoPago) return 'ignorada';
    }
    patch.status = 'pendente';
    patch.pago_em = null;
  }
  // valor e vencimento: o Asaas manda quando a cobrança nasceu lá ou foi editada lá
  if (parc.origem === 'asaas' || evento === 'PAYMENT_UPDATED') {
    if (valor > 0) patch.valor = valor;
    if (venc) patch.vencimento = venc;
  }
  // Pago por um valor diferente do que está aqui (parcela editada com o módulo desligado, ou
  // cobrança editada no painel e o aviso se perdeu): o caixa mostra o que o Asaas recebeu.
  if (pago && valor > 0 && Math.abs(valor - Number(parc.valor)) > 0.005 && patch.valor === undefined) {
    patch.valor = valor;
    logger.warn({ tenant: tenantId, parcela: parc.id, de: Number(parc.valor), para: valor }, 'Asaas: parcela paga por valor diferente do que estava no CRM');
    await db
      .from('crm_asaas_config')
      .update({ ultimo_erro: 'Uma parcela foi paga no Asaas por um valor diferente do que estava aqui. Ajustei pelo valor do Asaas — confira em Honorários.' })
      .eq('tenant_id', tenantId)
      .is('ultimo_erro', null); // não passa por cima de um aviso que já esteja na tela
  }
  if (!parc.lead_id && p.customer) {
    const dono = await leadDoClienteAsaas(tenantId, contaDe(cfg), String(p.customer));
    if (dono.leadId) patch.lead_id = dono.leadId;
    if (dono.nome && !parc.asaas_cliente_nome) patch.asaas_cliente_nome = dono.nome;
  }
  const { error } = await db.from('crm_parcelas').update(patch).eq('id', parc.id).eq('tenant_id', tenantId);
  if (error) throw new Error('asaas_atualizar: ' + error.message);
  return 'atualizada';
}
