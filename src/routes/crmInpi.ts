// ---------------------------------------------------------------------------
// Marcas no INPI — rotas do CRM.
//
// O escritório cadastra os processos de marca que acompanha (número de 9
// dígitos) e, se quiser, o nome do procurador como sai na revista. A rotina em
// core/inpi.ts confere a revista semanal e grava os despachos; aqui a tela lê,
// marca como visto/tratado e gerencia os cadastros.
//
// Permissão: a mesma área de Intimações (ler = "vê"; mexer = "vê e edita").
// Módulo desligado: nada é lido nem gravado. Antes do SQL novo: a tela avisa.
// ---------------------------------------------------------------------------
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { usuarioPorToken, type CrmUsuario } from '../crm/auth.js';
import { podeNaRota } from '../crm/permissoes.js';
import { JANELA_INPI, MAX_PROCESSOS, MAX_PROCURADORES, inpiLigado, pedirRodadaInpi, revistaComFalhaInpi, ultimaRevistaInpi } from '../core/inpi.js';

/** Cadastros por escritório na última hora (freio contra laço de cadastrar e remover). */
const cadastrosNaHora = new Map<string, number[]>();
const MAX_CADASTROS_HORA = Number(process.env.INPI_CADASTROS_HORA) || 400;
import { normalizarNome } from '../core/inpiRevista.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const semTabela = (e: { code?: string; message?: string } | null): boolean =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|could not find the table|schema cache/i.test(e.message ?? ''));
const limpa = (v: unknown, max: number): string =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/**
 * O que a lei costuma pedir depois de cada despacho mais comum (Lei 9.279/96 — LPI).
 * É só referência pra quem vai abrir a demanda: a data NUNCA é preenchida sozinha,
 * a contagem e a conferência são do advogado.
 */
const REFERENCIA: Record<string, [RegExp, string]> = {
  IPAS005: [/exig[êe]ncia formal/i, 'Exigência formal: a LPI dá 5 dias para cumprir, sob pena de o pedido ser considerado inexistente (art. 157).'],
  IPAS009: [/publica[çc][ãa]o de pedido/i, 'Pedido publicado: abre o prazo de 60 dias para oposição de terceiros (art. 158). Para o titular, em regra, não há providência agora.'],
  IPAS423: [/notifica[çc][ãa]o de oposi[çc][ãa]o/i, 'Notificação de oposição: o depositante tem 60 dias para se manifestar (art. 158, § 1º).'],
  IPAS136: [/exig[êe]ncia de m[ée]rito/i, 'Exigência de mérito: 60 dias para responder; sem resposta, o pedido é arquivado definitivamente (art. 159).'],
  IPAS267: [/exig[êe]ncia/i, 'Exigência em petição: confira no texto do despacho o que foi pedido e o prazo para cumprir.'],
  IPAS772: [/exig[êe]ncia/i, 'Exigência em designação (Protocolo de Madri): confira no texto do despacho o que foi pedido e o prazo para cumprir.'],
  IPAS029: [/^deferimento do pedido/i, 'Pedido deferido: 60 dias para pagar a concessão e o primeiro decênio; depois disso, mais 30 dias com adicional. Sem pagamento, o pedido é arquivado (art. 162).'],
  IPAS024: [/^indeferimento do pedido/i, 'Pedido indeferido: cabe recurso em 60 dias (art. 212).'],
  IPAS360: [/notifica[çc][ãa]o de recurso/i, 'Notificação de recurso: os interessados têm 60 dias para apresentar contrarrazões (art. 213).'],
  IPAS400: [/nulidade/i, 'Processo de nulidade instaurado: o titular tem 60 dias para se manifestar (art. 170).'],
  IPAS437: [/nulidade/i, 'Processo de nulidade instaurado de ofício: o titular tem 60 dias para se manifestar (art. 170).'],
  IPAS338: [/caducidade/i, 'Pedido de caducidade: o titular tem 60 dias para se manifestar, e cabe a ele provar o uso da marca (art. 143, § 2º).'],
  IPAS158: [/^concess[ãa]o de registro/i, 'Registro concedido: vale por 10 anos a partir da concessão. A prorrogação é pedida no último ano de vigência ou, com adicional, nos 6 meses seguintes (art. 133).'],
  IPAS139: [/arquivamento definitivo/i, 'Pedido arquivado definitivamente por falta de resposta à exigência.'],
  IPAS161: [/extin[çc][ãa]o de registro/i, 'Registro extinto pelo fim da vigência sem prorrogação.'],
};
/** A referência só aparece quando o código E o nome do despacho batem com o que foi conferido na revista. */
function referenciaDe(codigo: unknown, despacho: unknown): string | null {
  const c = String(codigo ?? '');
  const r = Object.hasOwn(REFERENCIA, c) ? REFERENCIA[c] : undefined;
  return r && r[0].test(String(despacho ?? '')) ? r[1] : null;
}

async function auth(req: FastifyRequest, reply: FastifyReply): Promise<CrmUsuario | null> {
  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const u = await usuarioPorToken(token);
  if (!u) {
    reply.code(401).send({ error: 'não autorizado' });
    return null;
  }
  const perm = podeNaRota(u, req.routeOptions?.url ?? '', req.method);
  if (!perm.ok) {
    reply.code(403).send({ error: req.method === 'GET' ? 'seu acesso não inclui esta área' : 'seu acesso a esta área é só de consulta', semAcesso: true, area: perm.area });
    return null;
  }
  return u;
}

/** Pra tudo que grava: módulo precisa estar ligado. */
async function authLigado(req: FastifyRequest, reply: FastifyReply): Promise<CrmUsuario | null> {
  const u = await auth(req, reply);
  if (!u) return null;
  if (!(await inpiLigado(u.tenant_id))) {
    reply.code(403).send({ error: 'o módulo Marcas no INPI está desligado neste escritório' });
    return null;
  }
  return u;
}

const COLS_PUB = 'id, processo, revista, seq, data, codigo, despacho, texto, marca, apresentacao, titular, procurador, classes, via, lida, tratada, created_at';

export async function crmInpiRoutes(app: FastifyInstance): Promise<void> {
  // Erro inesperado nestas rotas: resposta genérica (o detalhe do banco fica só no log)
  app.setErrorHandler((err, req, reply) => {
    const e = err as { message?: string; statusCode?: number };
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: 'pedido inválido' });
    logger.error({ err: e.message, rota: req.routeOptions?.url }, 'INPI: erro inesperado');
    return reply.code(500).send({ error: 'não consegui concluir agora — tente de novo em instantes' });
  });

  // ---------- Tudo que a tela precisa ----------
  app.get('/api/crm/inpi', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!(await inpiLigado(u.tenant_id))) return reply.send({ ligado: false });
    const rm = await db
      .from('crm_inpi_marcas')
      .select('id, tipo, valor, rotulo, verificado_ate, created_at')
      .eq('tenant_id', u.tenant_id)
      .order('created_at', { ascending: false })
      .limit(MAX_PROCESSOS + MAX_PROCURADORES + 10);
    if (rm.error) {
      if (semTabela(rm.error)) return reply.send({ ligado: true, pendenteMigracao: true });
      throw new Error('inpi_marcas: ' + rm.error.message);
    }
    const marcas = rm.data ?? [];

    const qs = (req.query ?? {}) as Record<string, string | undefined>;
    const status = ['sem_destino', 'todas', 'tratadas'].includes(String(qs.status)) ? String(qs.status) : 'sem_destino';
    const limite = Math.min(100, Math.max(1, parseInt(String(qs.limite ?? '50'), 10) || 50));
    const offset = Math.min(50_000, Math.max(0, parseInt(String(qs.offset ?? '0'), 10) || 0));
    // busca: só letras, números e espaço — vira ilike seguro
    const q = String(qs.q ?? '')
      .replace(/[^\p{L}\p{N} ]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);

    let sel = db.from('crm_inpi_publicacoes').select(COLS_PUB, { count: 'exact' }).eq('tenant_id', u.tenant_id);
    if (status === 'sem_destino') sel = sel.eq('tratada', false);
    if (status === 'tratadas') sel = sel.eq('tratada', true);
    if (q) {
      const dig = q.replace(/\D/g, '');
      sel = dig.length >= 5 && dig.length === q.replace(/\s/g, '').length ? sel.ilike('processo', `%${dig}%`) : sel.or(`marca.ilike.%${q}%,titular.ilike.%${q}%,despacho.ilike.%${q}%`);
    }
    const rp = await sel.order('revista', { ascending: false }).order('processo').order('seq').range(offset, offset + limite - 1);
    if (rp.error) {
      if (semTabela(rp.error)) return reply.send({ ligado: true, pendenteMigracao: true });
      throw new Error('inpi_publicacoes: ' + rp.error.message);
    }
    const rc = await db.from('crm_inpi_publicacoes').select('id', { count: 'exact', head: true }).eq('tenant_id', u.tenant_id).eq('tratada', false);

    return reply.send({
      ligado: true,
      marcas,
      publicacoes: (rp.data ?? []).map((p: any) => ({ ...p, referencia: referenciaDe(p.codigo, p.despacho) })),
      total: rp.count ?? (rp.data ?? []).length,
      naoTratadas: rc.count ?? 0,
      // cadastro novo ainda sendo procurado nas revistas anteriores
      verificando: marcas.some((m: any) => m.verificado_ate == null),
      conferidoAte: marcas.reduce((mx: number, m: any) => Math.max(mx, Number(m.verificado_ate) || 0), 0) || null,
      ultimaRevista: ultimaRevistaInpi(),
      // revista que o servidor não está conseguindo ler (só interessa a quem ainda não foi conferido até ela)
      revistaComFalha: ((f) => (f && marcas.some((m: any) => (Number(m.verificado_ate) || 0) < f.numero) ? f.numero : null))(revistaComFalhaInpi()),
      janela: JANELA_INPI,
      limites: { processos: MAX_PROCESSOS, procuradores: MAX_PROCURADORES },
    });
  });

  // ---------- Cadastrar um processo (ou o nome do procurador) ----------
  app.post('/api/crm/inpi/marcas', async (req, reply) => {
    const u = await authLigado(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const tipo = b.tipo === 'procurador' ? 'procurador' : 'processo';
    let valor: string;
    let rotulo: string | null;
    if (tipo === 'processo') {
      const dig = String(b.valor ?? '').replace(/\D/g, '');
      if (dig.length < 6 || dig.length > 9) return reply.code(400).send({ error: 'o número do processo de marca tem 9 dígitos — confira' });
      valor = dig.padStart(9, '0');
      rotulo = limpa(b.rotulo, 120) || null;
    } else {
      const como = limpa(b.valor, 160);
      valor = normalizarNome(como);
      if (valor.length < 5 || !/[A-Z]{3}/.test(valor)) return reply.code(400).send({ error: 'escreva o nome do procurador como ele aparece nas publicações do INPI' });
      rotulo = como;
    }
    const teto = tipo === 'processo' ? MAX_PROCESSOS : MAX_PROCURADORES;
    const msgTeto = tipo === 'processo' ? `limite de ${MAX_PROCESSOS} processos acompanhados — fale com a HENRIQUECER se precisar de mais` : `limite de ${MAX_PROCURADORES} nomes de procurador`;
    const contar = () => db.from('crm_inpi_marcas').select('id', { count: 'exact', head: true }).eq('tenant_id', u.tenant_id).eq('tipo', tipo);
    const falhaBanco = (e: { code?: string; message?: string }) =>
      reply.code(semTabela(e) ? 400 : 500).send({ error: semTabela(e) ? 'o módulo ainda está sendo preparado pra este escritório — avise a HENRIQUECER' : 'não consegui salvar agora' });
    // (a contagem sozinha não acusa tabela que ainda não existe; a consulta abaixo acusa)
    const { data: ja, error: eJa } = await db.from('crm_inpi_marcas').select('id').eq('tenant_id', u.tenant_id).eq('tipo', tipo).eq('valor', valor).limit(1);
    if (eJa) return falhaBanco(eJa);
    const c0 = await contar();
    if (c0.error) return falhaBanco(c0.error);
    if ((ja ?? []).length) return reply.code(409).send({ error: tipo === 'processo' ? 'esse processo já está na lista' : 'esse procurador já está na lista' });
    if ((c0.count ?? 0) >= teto) return reply.code(400).send({ error: msgTeto });
    const agora = Date.now();
    const recentes = (cadastrosNaHora.get(u.tenant_id) ?? []).filter((t) => agora - t < 3600_000);
    if (recentes.length >= MAX_CADASTROS_HORA) return reply.code(429).send({ error: 'muitos cadastros em pouco tempo — continue daqui a alguns minutos' });
    recentes.push(agora);
    cadastrosNaHora.set(u.tenant_id, recentes);
    if (cadastrosNaHora.size > 5000) cadastrosNaHora.clear();
    const { data, error } = await db
      .from('crm_inpi_marcas')
      .insert({ tenant_id: u.tenant_id, tipo, valor, rotulo, criado_por: u.email })
      .select('id, tipo, valor, rotulo, verificado_ate, created_at')
      .maybeSingle();
    if (error) {
      if (/duplicate|unique/i.test(error.message ?? '')) return reply.code(409).send({ error: 'já está na lista' });
      logger.warn({ tenant: u.tenant_id, err: error.message }, 'INPI: falha ao cadastrar');
      return reply.code(500).send({ error: 'não consegui salvar agora' });
    }
    // dois cadastros ao mesmo tempo podem passar juntos pela conferência do limite: confere de novo depois de gravar
    const c1 = await contar();
    if (!c1.error && (c1.count ?? 0) > teto && data?.id) {
      await db.from('crm_inpi_marcas').delete().eq('id', data.id).eq('tenant_id', u.tenant_id);
      return reply.code(400).send({ error: msgTeto });
    }
    logger.info({ tenant: u.tenant_id, tipo, por: u.email }, 'INPI: cadastro novo');
    pedirRodadaInpi(); // procura logo nas últimas revistas, sem esperar o ciclo
    return reply.send({ ok: true, marca: data });
  });

  app.patch('/api/crm/inpi/marcas/:id', async (req, reply) => {
    const u = await authLigado(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'cadastro inválido' });
    const rotulo = limpa((req.body as any)?.rotulo, 120) || null;
    // só o apelido de processo muda (no procurador, o texto é o próprio nome)
    const { data, error } = await db.from('crm_inpi_marcas').update({ rotulo }).eq('id', id).eq('tenant_id', u.tenant_id).eq('tipo', 'processo').select('id');
    if (error) return reply.code(500).send({ error: 'não consegui salvar agora' });
    if (!data?.length) return reply.code(404).send({ error: 'cadastro não encontrado' });
    return reply.send({ ok: true });
  });

  app.delete('/api/crm/inpi/marcas/:id', async (req, reply) => {
    const u = await authLigado(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'cadastro inválido' });
    // os despachos já recebidos ficam (são histórico do escritório); só para de acompanhar
    const { data, error } = await db.from('crm_inpi_marcas').delete().eq('id', id).eq('tenant_id', u.tenant_id).select('id');
    if (error) return reply.code(500).send({ error: 'não consegui remover agora' });
    if (!data?.length) return reply.code(404).send({ error: 'cadastro não encontrado' });
    logger.info({ tenant: u.tenant_id, por: u.email }, 'INPI: cadastro removido');
    return reply.send({ ok: true });
  });

  // ---------- Despachos: visto, tratado (um ou vários) ----------
  app.post('/api/crm/inpi/publicacoes/lote', async (req, reply) => {
    const u = await authLigado(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map((x: unknown) => String(x)).filter((x: string) => UUID_RE.test(x)))].slice(0, 200) : [];
    if (!ids.length) return reply.code(400).send({ error: 'escolha pelo menos um despacho' });
    const acao = String(b.acao ?? '');
    const patch: Record<string, unknown> | null =
      acao === 'tratar'
        ? { tratada: true, tratada_em: new Date().toISOString(), lida: true }
        : acao === 'reabrir'
          ? { tratada: false, tratada_em: null }
          : acao === 'lida'
            ? { lida: true }
            : null;
    if (!patch) return reply.code(400).send({ error: 'ação desconhecida' });
    const { data, error } = await db.from('crm_inpi_publicacoes').update(patch).eq('tenant_id', u.tenant_id).in('id', ids as string[]).select('id');
    if (error) return reply.code(500).send({ error: 'não consegui salvar agora' });
    return reply.send({ ok: true, alteradas: (data ?? []).length });
  });
}
