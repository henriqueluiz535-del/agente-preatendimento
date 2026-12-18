// ---------------------------------------------------------------------------
// Cobrança mensal (mensalidade / taxa de manutenção do processo) — rotas do CRM.
//
// Quem pode: ler = quem vê o Financeiro; criar, editar e encerrar = quem edita o
// Financeiro. Ligar a cobrança automática no Asaas segue a regra do Asaas: a
// conta de suporte da agência não mexe (o dinheiro é do escritório).
// Antes do SQL novo: a tela recebe "ainda não disponível" e nada é gravado.
// ---------------------------------------------------------------------------
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { usuarioPorToken, type CrmUsuario } from '../crm/auth.js';
import { ehSuporteHenriquecer, podeEditarFinanceiro, podeVerFinanceiro } from '../crm/permissoes.js';
import { contaDe, hojeBRT, lerCfg, moduloLigado } from '../asaas/servico.js';
import { cpfCnpjValido } from '../asaas/client.js';
import { ANTECEDENCIA_DIAS, lancarProxima, mensalidadesNoAr, semTabelaMens, somaDias, type Mensalidade } from '../core/mensalidades.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ATIVAS = 300;
const MAX_POR_CLIENTE = 5;
const limpa = (v: unknown, max: number): string =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
/** Data de verdade (AAAA-MM-DD, ano 2000–2100, dia que existe). */
function dataOk(v: unknown): v is string {
  if (typeof v !== 'string' || !/^(20\d{2}|2100)-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T12:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
const dinheiro = (v: unknown): number => Math.round((Number(v) || 0) * 100) / 100;

async function auth(req: FastifyRequest, reply: FastifyReply, editar: boolean): Promise<CrmUsuario | null> {
  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const u = await usuarioPorToken(token);
  if (!u) {
    reply.code(401).send({ error: 'não autorizado' });
    return null;
  }
  if (!podeVerFinanceiro(u)) {
    reply.code(403).send({ error: 'seu acesso não inclui o Financeiro', semAcesso: true });
    return null;
  }
  if (editar && !podeEditarFinanceiro(u)) {
    reply.code(403).send({ error: 'seu acesso ao Financeiro é só de consulta', semAcesso: true });
    return null;
  }
  return u;
}

/** Pode ligar a cobrança automática no Asaas? Devolve o motivo quando não pode. */
async function asaasPronto(u: CrmUsuario): Promise<string | null> {
  if (ehSuporteHenriquecer(u)) return 'o suporte só consulta o Asaas — quem liga a cobrança automática é alguém do escritório';
  if (!(await moduloLigado(u.tenant_id))) return 'ligue o módulo Cobrança Asaas antes de pedir a cobrança automática';
  const { cfg } = await lerCfg(u.tenant_id);
  if (!cfg || !contaDe(cfg)) return 'conecte a conta do Asaas antes de pedir a cobrança automática';
  return null;
}

const COLS = 'id, lead_id, descricao, valor, dia, proximo, fim, ativo, cobrar_asaas, forma, ultimo_aviso, criado_por, encerrada_em, created_at, leads!lead_id(nome)'; // a dica !lead_id diz por qual ligação buscar o cliente (sem ambiguidade)

export async function crmMensalidadesRoutes(app: FastifyInstance): Promise<void> {
  app.setErrorHandler((err, req, reply) => {
    const e = err as { message?: string; statusCode?: number };
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: 'pedido inválido' });
    logger.error({ err: e.message, rota: req.routeOptions?.url }, 'Cobrança mensal: erro inesperado');
    return reply.code(500).send({ error: 'não consegui concluir agora — tente de novo em instantes' });
  });

  app.get('/api/crm/fin/mensalidades', async (req, reply) => {
    const u = await auth(req, reply, false);
    if (!u) return;
    if (!mensalidadesNoAr()) return reply.send({ disponivel: false, mensalidades: [] });
    const { data, error } = await db
      .from('crm_mensalidades')
      .select(COLS)
      .eq('tenant_id', u.tenant_id)
      .order('ativo', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(600);
    if (error) {
      if (semTabelaMens(error)) return reply.send({ disponivel: false, mensalidades: [] });
      logger.error({ err: error.message, tenant: u.tenant_id }, 'Cobrança mensal: falha ao listar');
      return reply.code(500).send({ error: 'não consegui abrir as cobranças mensais agora' });
    }
    return reply.send({ disponivel: true, antecedencia: ANTECEDENCIA_DIAS, mensalidades: data ?? [] });
  });

  app.post('/api/crm/fin/mensalidades', async (req, reply) => {
    const u = await auth(req, reply, true);
    if (!u) return;
    if (!mensalidadesNoAr()) return reply.code(409).send({ error: 'a cobrança mensal ainda não está disponível' });
    const b = (req.body ?? {}) as any;
    const leadId = String(b.lead_id ?? '');
    if (!UUID_RE.test(leadId)) return reply.code(400).send({ error: 'escolha o cliente' });
    const descricao = limpa(b.descricao, 120) || 'Taxa de manutenção do processo';
    const valor = dinheiro(b.valor);
    if (!(valor > 0) || valor > 100_000_000) return reply.code(400).send({ error: 'informe o valor mensal' });
    const primeiro = b.primeiro_vencimento;
    const hoje = hojeBRT();
    if (!dataOk(primeiro)) return reply.code(400).send({ error: 'informe o primeiro vencimento' });
    if (primeiro < hoje) return reply.code(400).send({ error: 'o primeiro vencimento não pode estar no passado' });
    if (primeiro > somaDias(hoje, 400)) return reply.code(400).send({ error: 'o primeiro vencimento está longe demais — confira o ano' });
    const fim = b.fim === null || b.fim === undefined || b.fim === '' ? null : b.fim;
    if (fim !== null && !dataOk(fim)) return reply.code(400).send({ error: 'data final inválida' });
    if (fim !== null && fim < primeiro) return reply.code(400).send({ error: 'a data final vem antes do primeiro vencimento' });
    const cobrar = b.cobrar_asaas === true;
    const forma = String(b.forma) === 'PIX' ? 'PIX' : 'BOLETO';

    const { data: lead, error: eLead } = await db.from('leads').select('id, cpf_cnpj, asaas_cliente_id').eq('id', leadId).eq('tenant_id', u.tenant_id).maybeSingle();
    if (eLead) return reply.code(500).send({ error: 'não consegui conferir o cliente agora' });
    if (!lead) return reply.code(400).send({ error: 'cliente inválido' });

    // tudo que pode recusar o pedido vem ANTES de gravar qualquer coisa (inclusive o CPF do cliente)
    const ativas = await db.from('crm_mensalidades').select('id, lead_id, valor, dia, descricao').eq('tenant_id', u.tenant_id).eq('ativo', true).limit(MAX_ATIVAS + 1);
    if (ativas.error) {
      if (semTabelaMens(ativas.error)) return reply.code(409).send({ error: 'a cobrança mensal ainda está sendo preparada neste escritório — avise o suporte' });
      return reply.code(500).send({ error: 'não consegui gravar agora — tente de novo' });
    }
    const lista = (ativas.data ?? []) as { lead_id: string; valor: number; dia: number; descricao: string }[];
    if (lista.length >= MAX_ATIVAS) return reply.code(400).send({ error: `limite de ${MAX_ATIVAS} cobranças mensais ativas — encerre alguma antes` });
    const doCliente = lista.filter((x) => x.lead_id === leadId);
    // clique repetido (ou conexão que caiu no meio): a mesma cobrança não entra duas vezes
    if (doCliente.some((x) => Math.round(Number(x.valor) * 100) === Math.round(valor * 100) && Number(x.dia) === Number(primeiro.slice(8, 10)) && x.descricao === descricao))
      return reply.code(409).send({ error: 'este cliente já tem uma cobrança mensal igual a esta (mesmo valor, dia e descrição)', duplicada: true });
    if (doCliente.length >= MAX_POR_CLIENTE) return reply.code(400).send({ error: `este cliente já tem ${MAX_POR_CLIENTE} cobranças mensais ativas — encerre alguma antes` });

    if (cobrar) {
      const motivo = await asaasPronto(u);
      if (motivo) return reply.code(400).send({ error: motivo });
      // sem CPF a cobrança do mês não sairia sozinha: pede agora, enquanto tem alguém na tela
      if (!(lead as any).asaas_cliente_id && !(lead as any).cpf_cnpj) {
        const cpf = String(b.cpf ?? '').replace(/\D/g, '');
        if (!cpf) return reply.code(400).send({ error: 'informe o CPF ou CNPJ do cliente', precisaCpf: true });
        if (!cpfCnpjValido(cpf)) return reply.code(400).send({ error: 'CPF ou CNPJ inválido — confira os números', precisaCpf: true });
        const { error: eCpf } = await db.from('leads').update({ cpf_cnpj: cpf }).eq('id', leadId).eq('tenant_id', u.tenant_id);
        if (eCpf) return reply.code(500).send({ error: 'não consegui gravar o CPF do cliente' });
      }
    }

    const { data, error } = await db
      .from('crm_mensalidades')
      .insert({
        tenant_id: u.tenant_id,
        lead_id: leadId,
        descricao,
        valor,
        dia: Number(primeiro.slice(8, 10)),
        proximo: primeiro,
        fim,
        cobrar_asaas: cobrar,
        forma: cobrar ? forma : null,
        criado_por: u.email,
      })
      .select('*')
      .maybeSingle();
    if (error || !data) {
      if (semTabelaMens(error)) return reply.code(409).send({ error: 'a cobrança mensal ainda está sendo preparada neste escritório — avise o suporte' });
      logger.error({ err: error?.message, tenant: u.tenant_id }, 'Cobrança mensal: falha ao criar');
      return reply.code(500).send({ error: 'não consegui gravar agora — tente de novo' });
    }
    logger.info({ tenant: u.tenant_id, por: u.email, mensalidade: (data as any).id, valor, asaas: cobrar, fim }, 'Cobrança mensal criada');
    // se o primeiro vencimento já está perto, a parcela do mês sai agora (com a cobrança, se pedida)
    let lancada = false;
    try {
      lancada = (await lancarProxima(data as Mensalidade)) === 'lancada';
    } catch (err) {
      logger.warn({ err: (err as Error).message, tenant: u.tenant_id }, 'Cobrança mensal: criada, mas a primeira parcela fica pro próximo ciclo');
    }
    const { data: atual } = await db.from('crm_mensalidades').select(COLS).eq('id', (data as any).id).eq('tenant_id', u.tenant_id).maybeSingle();
    return reply.send({ ok: true, mensalidade: atual ?? data, lancada });
  });

  app.patch('/api/crm/fin/mensalidades/:id', async (req, reply) => {
    const u = await auth(req, reply, true);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'cobrança inválida' });
    const { data: m, error: eM } = await db.from('crm_mensalidades').select('*').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (eM) return reply.code(semTabelaMens(eM) ? 409 : 500).send({ error: 'não consegui abrir esta cobrança agora' });
    if (!m) return reply.code(404).send({ error: 'cobrança mensal não encontrada' });
    if (!(m as any).ativo) return reply.code(400).send({ error: 'esta cobrança mensal já foi encerrada — crie outra' });
    // cobrança que sai sozinha no Asaas mexe na conta do escritório: o suporte da agência não altera
    if (((m as any).cobrar_asaas || (req.body as any)?.cobrar_asaas === true) && ehSuporteHenriquecer(u))
      return reply.code(403).send({ error: 'cobrança mensal com Asaas só é alterada por alguém do escritório' });
    const b = (req.body ?? {}) as any;
    const patch: Record<string, unknown> = {};
    if (b.descricao !== undefined) {
      const d = limpa(b.descricao, 120);
      if (!d) return reply.code(400).send({ error: 'informe a descrição' });
      patch.descricao = d;
    }
    if (b.valor !== undefined) {
      const v = dinheiro(b.valor);
      if (!(v > 0) || v > 100_000_000) return reply.code(400).send({ error: 'informe o valor mensal' });
      patch.valor = v;
    }
    if (b.fim !== undefined) {
      const fim = b.fim === null || b.fim === '' ? null : b.fim;
      if (fim !== null && !dataOk(fim)) return reply.code(400).send({ error: 'data final inválida' });
      patch.fim = fim;
      // data final antes da próxima parcela = não lança mais nada: já fica encerrada
      if (fim !== null && fim < String((m as any).proximo).slice(0, 10)) {
        patch.ativo = false;
        patch.encerrada_em = new Date().toISOString();
        patch.ultimo_aviso = null; // encerrada por quem editou: nada mais é cobrado nem tentado de novo
      }
    }
    if (b.cobrar_asaas !== undefined) {
      const cobrar = b.cobrar_asaas === true;
      if (cobrar && !(m as any).cobrar_asaas) {
        const motivo = await asaasPronto(u);
        if (motivo) return reply.code(400).send({ error: motivo });
      }
      patch.cobrar_asaas = cobrar;
      patch.forma = cobrar ? (String(b.forma ?? (m as any).forma) === 'PIX' ? 'PIX' : 'BOLETO') : null;
      if (!cobrar) patch.ultimo_aviso = null;
    } else if (b.forma !== undefined && (m as any).cobrar_asaas) patch.forma = String(b.forma) === 'PIX' ? 'PIX' : 'BOLETO';
    if (!Object.keys(patch).length) return reply.code(400).send({ error: 'nada pra alterar' });
    const { error } = await db.from('crm_mensalidades').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) {
      logger.error({ err: error.message, tenant: u.tenant_id }, 'Cobrança mensal: falha ao alterar');
      return reply.code(500).send({ error: 'não consegui gravar agora — tente de novo' });
    }
    logger.info({ tenant: u.tenant_id, por: u.email, mensalidade: id, campos: Object.keys(patch) }, 'Cobrança mensal alterada');
    const { data: atual } = await db.from('crm_mensalidades').select(COLS).eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    return reply.send({ ok: true, mensalidade: atual });
  });

  /** Encerrar: não lança mais nada. As parcelas que já saíram continuam em Honorários. */
  app.post('/api/crm/fin/mensalidades/:id/encerrar', async (req, reply) => {
    const u = await auth(req, reply, true);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'cobrança inválida' });
    const { data: m, error: eM } = await db.from('crm_mensalidades').select('id, ativo, cobrar_asaas').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (eM) return reply.code(semTabelaMens(eM) ? 409 : 500).send({ error: 'não consegui abrir esta cobrança agora' });
    if (!m) return reply.code(404).send({ error: 'cobrança mensal não encontrada' });
    if ((m as any).cobrar_asaas && ehSuporteHenriquecer(u)) return reply.code(403).send({ error: 'cobrança mensal com Asaas só é encerrada por alguém do escritório' });
    if ((m as any).ativo) {
      const { error } = await db.from('crm_mensalidades').update({ ativo: false, encerrada_em: new Date().toISOString() }).eq('id', id).eq('tenant_id', u.tenant_id);
      if (error) return reply.code(500).send({ error: 'não consegui encerrar agora — tente de novo' });
      logger.info({ tenant: u.tenant_id, por: u.email, mensalidade: id }, 'Cobrança mensal encerrada');
    }
    return reply.send({ ok: true });
  });
}
