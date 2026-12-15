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
  clientePorCpf,
  contatoDoAsaas,
  cpfCnpjValido,
  criarCliente,
  criarCobranca,
  desfazerDinheiro,
  excluirCobranca,
  obterCliente,
  receberEmDinheiro,
} from './client.js';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const soDigitos = (v: unknown): string => String(v ?? '').replace(/\D/g, '');
export const hojeBRT = (): string => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

/** Status do Asaas que significam "dinheiro recebido". */
export const PAGO_ASAAS = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'];
/** Recebido de verdade pelo Asaas (boleto/Pix/cartão) — não dá pra desfazer pelo CRM. */
const PAGO_PELO_ASAAS = ['RECEIVED', 'CONFIRMED'];

export interface AsaasCfg {
  tenant_id: string;
  chave_cifrada: string | null;
  chave_final: string | null;
  ambiente: 'producao' | 'sandbox' | null;
  conta_nome: string | null;
  webhook_id: string | null;
  webhook_token: string | null;
  conectado_em: string | null;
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

/** O módulo Asaas está ligado neste escritório? (fecha tudo quando desligado) */
export async function moduloLigado(tenantId: string): Promise<boolean> {
  const { data, error } = await db.from('tenants').select('modulos, ativo').eq('id', tenantId).maybeSingle();
  if (error || !data) return false;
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
  let cli = await clientePorCpf(conta, cpf);
  if (!cli) {
    const corpo: Record<string, unknown> = {
      name: nome,
      cpfCnpj: cpf,
      externalReference: lead.id,
      notificationDisabled: cfg.desligar_notif === true,
    };
    const cel = celularParaAsaas(conv?.contato);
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
  await db.from('leads').update({ cpf_cnpj: cpf, asaas_cliente_id: cli.id }).eq('id', lead.id).eq('tenant_id', cfg.tenant_id);
  return cli.id;
}

const emAndamento = new Set<string>(); // evita duas cobranças pro mesmo clique duplo

export type ResultadoCobranca =
  | { ok: true; parcela: any }
  | { ok: false; erro: string; precisaCpf?: boolean; status: number };

/** Gera no Asaas a cobrança (boleto/Pix/cartão) de UMA parcela pendente do CRM. */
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
    const { data: parc } = await db.from('crm_parcelas').select(COLS_PARC).eq('id', parcelaId).eq('tenant_id', tenantId).maybeSingle();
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
    const forma = ['BOLETO', 'PIX', 'CREDIT_CARD'].includes(String(opts.forma)) ? String(opts.forma) : 'UNDEFINED';
    const cob = await criarCobranca(conta, {
      customer: cliente,
      billingType: forma,
      value: Math.round(Number(parc.valor) * 100) / 100,
      dueDate: venc < hoje ? hoje : venc, // o Asaas não aceita vencimento no passado
      description: String(parc.descricao || 'Honorários').slice(0, 300),
      externalReference: parc.id,
    });
    const campos = {
      asaas_id: cob.id,
      asaas_url: urlSegura(cob.invoiceUrl ?? cob.bankSlipUrl),
      asaas_status: cob.status ?? 'PENDING',
      asaas_cliente_id: cliente,
      forma: cob.billingType ?? forma,
    };
    // o webhook PAYMENT_CREATED pode ter chegado antes e já ligado as duas pontas — tudo bem
    await db.from('crm_parcelas').update(campos).eq('id', parc.id).eq('tenant_id', tenantId).is('asaas_id', null);
    logger.info({ tenant: tenantId, parcela: parc.id }, 'Asaas: cobrança gerada');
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

async function contaDoTenant(tenantId: string): Promise<Conta | null> {
  try {
    if (!(await moduloLigado(tenantId))) return null;
    return contaDe((await lerCfg(tenantId)).cfg);
  } catch {
    return null;
  }
}

/** O escritório marcou a parcela como paga no CRM: avisa o Asaas ("recebido em dinheiro"). */
export async function aoMarcarPaga(tenantId: string, parc: any): Promise<Gancho> {
  if (!parc?.asaas_id || PAGO_ASAAS.includes(String(parc.asaas_status))) return {};
  const conta = await contaDoTenant(tenantId);
  if (!conta) return {};
  try {
    await receberEmDinheiro(conta, parc.asaas_id, { paymentDate: hojeBRT(), value: Number(parc.valor), notifyCustomer: false });
    await db.from('crm_parcelas').update({ asaas_status: 'RECEIVED_IN_CASH' }).eq('id', parc.id).eq('tenant_id', tenantId);
    return {};
  } catch (err) {
    const d = err instanceof AsaasErro ? err.descricao : 'falha de comunicação';
    return { aviso: `Marquei como paga aqui, mas o Asaas não aceitou a baixa (${d}). Dê a baixa também no painel do Asaas pra cobrança parar de valer.` };
  }
}

/** Reabrir parcela: só dá se a baixa foi manual. Dinheiro que entrou pelo Asaas se estorna lá. */
export async function aoReabrir(tenantId: string, parc: any): Promise<Gancho> {
  if (!parc?.asaas_id) return {};
  const st = String(parc.asaas_status);
  if (PAGO_PELO_ASAAS.includes(st)) {
    return { bloqueia: 'esta parcela foi paga pelo Asaas — o estorno é feito no painel do Asaas e volta pra cá sozinho' };
  }
  if (st !== 'RECEIVED_IN_CASH') return {};
  const conta = await contaDoTenant(tenantId);
  if (!conta) return {};
  try {
    const cob = await desfazerDinheiro(conta, parc.asaas_id);
    await db.from('crm_parcelas').update({ asaas_status: cob?.status ?? 'PENDING' }).eq('id', parc.id).eq('tenant_id', tenantId);
    return {};
  } catch (err) {
    return { bloqueia: 'o Asaas não deixou reabrir: ' + (err instanceof AsaasErro ? err.descricao : 'falha de comunicação') };
  }
}

/** Excluir parcela com cobrança no Asaas: apaga lá primeiro (senão o cliente paga um boleto órfão). */
export async function aoExcluir(tenantId: string, parc: any): Promise<Gancho> {
  if (!parc?.asaas_id) return {};
  if (PAGO_PELO_ASAAS.includes(String(parc.asaas_status))) {
    return { bloqueia: 'esta parcela foi paga pelo Asaas — ela faz parte do seu caixa e não pode ser apagada' };
  }
  const conta = await contaDoTenant(tenantId);
  if (!conta) return {}; // Asaas desconectado: apaga só aqui
  try {
    await excluirCobranca(conta, parc.asaas_id);
    return {};
  } catch (err) {
    if (err instanceof AsaasErro && err.status === 404) return {}; // já não existe lá
    return { bloqueia: 'o Asaas não deixou excluir a cobrança: ' + (err instanceof AsaasErro ? err.descricao : 'falha de comunicação') };
  }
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
  const conta = await contaDoTenant(tenantId);
  if (!conta) return {};
  try {
    await atualizarCobranca(conta, parc.asaas_id, corpo);
    return {};
  } catch (err) {
    return { bloqueia: 'o Asaas não aceitou a alteração: ' + (err instanceof AsaasErro ? err.descricao : 'falha de comunicação') };
  }
}

// ---------- Asaas → CRM ----------

/** Acha o cliente do CRM que corresponde a um cliente do Asaas (id já ligado, CPF ou telefone). */
async function leadDoClienteAsaas(
  tenantId: string,
  conta: Conta | null,
  clienteId: string,
): Promise<{ leadId: string | null; nome: string | null }> {
  const { data: jaLigado } = await db.from('leads').select('id, nome').eq('tenant_id', tenantId).eq('asaas_cliente_id', clienteId).limit(1);
  if (jaLigado?.length) return { leadId: jaLigado[0].id, nome: jaLigado[0].nome ?? null };
  if (!conta) return { leadId: null, nome: null };
  let cli;
  try {
    cli = await obterCliente(conta, clienteId);
  } catch {
    return { leadId: null, nome: null };
  }
  const nome = String(cli?.name ?? '').slice(0, 120) || null;
  let leadId: string | null = null;
  const cpf = soDigitos(cli?.cpfCnpj);
  if (cpf.length === 11 || cpf.length === 14) {
    const { data } = await db.from('leads').select('id').eq('tenant_id', tenantId).eq('cpf_cnpj', cpf).limit(2);
    if (data?.length === 1) leadId = data[0].id; // dois clientes com o mesmo CPF: o escritório decide
  }
  if (!leadId) {
    const contato = contatoDoAsaas(cli?.mobilePhone) ?? contatoDoAsaas(cli?.phone);
    if (contato) {
      const { data: convs } = await db.from('conversations').select('id').eq('tenant_id', tenantId).in('contato', variantesContato(contato)).limit(2);
      if (convs?.length === 1) {
        const { data: l } = await db.from('leads').select('id').eq('tenant_id', tenantId).eq('conversation_id', convs[0].id).maybeSingle();
        leadId = l?.id ?? null;
      }
    }
  }
  if (leadId) {
    const patch: Record<string, unknown> = { asaas_cliente_id: clienteId };
    await db.from('leads').update(patch).eq('id', leadId).eq('tenant_id', tenantId);
    if (cpf) await db.from('leads').update({ cpf_cnpj: cpf }).eq('id', leadId).eq('tenant_id', tenantId).is('cpf_cnpj', null);
  }
  return { leadId, nome };
}

const dinheiro = (v: unknown): number => Math.round((Number(v) || 0) * 100) / 100;
const pagoEm = (p: AsaasCobranca): string => {
  const d = [p.paymentDate, p.clientPaymentDate].find((x) => DATA_RE.test(String(x ?? '')));
  return `${d ?? hojeBRT()}T12:00:00-03:00`; // meio-dia de Brasília: o dia não escorrega no fuso
};

/** Eventos que DESFAZEM um pagamento (só eles tiram o "pago" de uma parcela). */
const EVENTOS_DESFAZ = ['PAYMENT_REFUNDED', 'PAYMENT_RECEIVED_IN_CASH_UNDONE', 'PAYMENT_CHARGEBACK_REQUESTED'];

/**
 * Aplica no CRM o estado de uma cobrança do Asaas. Vale pra evento de webhook
 * e pro "Sincronizar agora" (evento = 'SYNC'). Reaplicar o mesmo evento não
 * muda nada (o Asaas reenvia quando não recebe 200).
 */
export async function aplicarCobranca(tenantId: string, cfg: AsaasCfg, evento: string, p: AsaasCobranca): Promise<'criada' | 'atualizada' | 'removida' | 'ignorada'> {
  if (!p?.id || typeof p.id !== 'string' || p.id.length > 80) return 'ignorada';
  let { data: parc } = await db.from('crm_parcelas').select(COLS_PARC).eq('tenant_id', tenantId).eq('asaas_id', p.id).maybeSingle();
  if (!parc && UUID_RE.test(String(p.externalReference ?? ''))) {
    // cobrança que NÓS criamos e o webhook chegou antes de gravarmos o id
    const r = await db.from('crm_parcelas').select(COLS_PARC).eq('tenant_id', tenantId).eq('id', String(p.externalReference)).is('asaas_id', null).maybeSingle();
    parc = r.data ?? null;
  }

  if (evento === 'PAYMENT_DELETED' || p.deleted === true) {
    if (!parc) return 'ignorada';
    if (parc.origem === 'asaas' && parc.status !== 'pago') {
      await db.from('crm_parcelas').delete().eq('id', parc.id).eq('tenant_id', tenantId);
      return 'removida';
    }
    // nasceu no CRM (ou já tem dinheiro recebido): a parcela fica, só perde o vínculo
    await db.from('crm_parcelas').update({ asaas_id: null, asaas_url: null, asaas_status: 'DELETED' }).eq('id', parc.id).eq('tenant_id', tenantId);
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
    if (!venc || !(valor > 0)) return 'ignorada';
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
    parc = r.data ?? null;
    if (!parc) return 'ignorada';
  }

  const patch: Record<string, unknown> = { ...campos };
  if (pago && parc.status !== 'pago') {
    patch.status = 'pago';
    patch.pago_em = pagoEm(p);
  } else if (!pago && parc.status === 'pago' && EVENTOS_DESFAZ.includes(evento)) {
    patch.status = 'pendente';
    patch.pago_em = null;
  }
  // valor e vencimento: o Asaas manda quando a cobrança nasceu lá ou foi editada lá
  if (parc.origem === 'asaas' || evento === 'PAYMENT_UPDATED') {
    if (valor > 0) patch.valor = valor;
    if (venc) patch.vencimento = venc;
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
