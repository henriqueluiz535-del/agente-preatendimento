// ---------------------------------------------------------------------------
// Financeiro 2.0 do CRM — despesas, receitas avulsas, categorias, recorrência,
// relatório mensal (DRE de caixa), fluxo de caixa e inadimplência.
//
// Fontes do caixa do escritório:
//   • crm_parcelas      → honorários dos clientes (já existiam)
//   • crm_lancamentos   → despesas e receitas avulsas (novo)
// Regras (as mesmas do Zenit, pra ninguém estranhar):
//   entrou    = recebido de fato no período (data do pagamento)
//   saiu      = despesas pagas no período (data do pagamento)
//   a receber / a pagar = em aberto com vencimento no período
//   vencido   = em aberto com vencimento antes de hoje
//   inadimplência do período = vencido no período ÷ total que venceu no período
// Tudo funciona antes da migração: sem as tabelas novas, o relatório usa só
// as parcelas e as telas avisam que falta ativar.
// ---------------------------------------------------------------------------
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { usuarioPorToken, type CrmUsuario } from '../crm/auth.js';
import { podeVerFinanceiro, podeEditarFinanceiro } from '../crm/permissoes.js';

/** Todo o arquivo é Financeiro: ler exige "vê"; lançar/editar/excluir exige "vê e edita". */
async function auth(req: FastifyRequest, reply: FastifyReply): Promise<CrmUsuario | null> {
  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const u = await usuarioPorToken(token);
  if (!u) {
    reply.code(401).send({ error: 'não autorizado' });
    return null;
  }
  const leitura = req.method === 'GET';
  if (leitura ? !podeVerFinanceiro(u) : !podeEditarFinanceiro(u)) {
    reply.code(403).send({ error: leitura ? 'seu acesso não inclui o Financeiro' : 'seu acesso ao Financeiro é só de consulta', semAcesso: true });
    return null;
  }
  return u;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA_RE0 = /^\d{4}-\d{2}-\d{2}$/;
/** AAAA-MM-DD de verdade (31/02 não passa). */
const DATA_RE = {
  test(v: unknown): boolean {
    const s = String(v ?? '');
    if (!DATA_RE0.test(s)) return false;
    const d = new Date(s + 'T12:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  },
};
const FORMAS = ['pix', 'boleto', 'cartao', 'dinheiro', 'transferencia', 'debito_automatico', 'outro'];

export const CATEGORIAS_PADRAO: Record<'despesa' | 'receita', string[]> = {
  despesa: [
    'Aluguel',
    'Salários e pró-labore',
    'Impostos e taxas',
    'Custas processuais',
    'Sistemas e assinaturas',
    'Marketing',
    'Contabilidade',
    'Água, luz e internet',
    'Material de escritório',
    'Deslocamento',
    'Tarifas bancárias',
    'Anuidade OAB',
    'Outros',
  ],
  receita: ['Honorários', 'Consultoria', 'Êxito', 'Reembolso de custas', 'Outros'],
};

/** Hoje em Brasília (UTC-3). */
function hojeBRT(): string {
  return new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
}
/** Data de um timestamptz no fuso de Brasília. */
function diaBRT(ts: unknown): string | null {
  if (!ts) return null;
  const s = String(ts);
  if (DATA_RE.test(s)) return s;
  const t = Date.parse(s);
  if (Number.isNaN(t)) return null;
  return new Date(t - 3 * 3600_000).toISOString().slice(0, 10);
}
function somarMeses(iso: string, n: number, dia?: number): string {
  const [y, m] = iso.split('-').map(Number);
  const alvoDia = dia ?? Number(iso.slice(8, 10));
  const base = new Date(Date.UTC(y, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  base.setUTCDate(Math.min(alvoDia, ultimo)); // dia 31 em fevereiro vira 28/29
  return base.toISOString().slice(0, 10);
}
const dinheiro = (v: unknown): number => Math.round((Number(v) || 0) * 100) / 100;
const texto = (v: unknown, max: number): string => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

/** Busca todas as linhas (passa do teto de 1000 do Supabase), até `max`. */
async function todas<T>(montar: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: any }>, max = 20_000) {
  const out: T[] = [];
  for (let de = 0; de < max; de += 1000) {
    const { data, error } = await montar(de, de + 999);
    if (error) return { data: out, error };
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return { data: out, error: null };
}

async function leadDoTenant(tenantId: string, leadId: unknown): Promise<boolean> {
  if (!leadId) return true;
  if (!UUID_RE.test(String(leadId))) return false;
  const { data } = await db.from('leads').select('id').eq('id', String(leadId)).eq('tenant_id', tenantId).maybeSingle();
  return !!data;
}

const COLS_LANC =
  'id, tipo, descricao, contraparte, lead_id, categoria, forma, valor, vencimento, status, pago_em, serie_id, parcela_n, parcelas_total, recorrente, observacao, created_at, leads(nome)';

// ---------- Recorrência: mantém sempre 12 meses lançados à frente ----------
async function estenderRecorrencias(tenantId?: string): Promise<void> {
  const limite = somarMeses(hojeBRT(), 12);
  // só as que têm mês pra lançar, paginando (o Supabase devolve no máximo 1000 por vez)
  const { data: recs, error } = await todas<any>((a, b) => {
    let q = db.from('crm_recorrencias').select('*').eq('ativo', true).lte('proximo', limite);
    if (tenantId) q = q.eq('tenant_id', tenantId);
    return q.order('proximo').order('id').range(a, b);
  }, 50_000);
  if (error || !recs?.length) return;
  for (const r of recs as any[]) {
    let proximo: string = r.proximo;
    const linhas: Record<string, unknown>[] = [];
    while (proximo <= limite && linhas.length < 24) {
      linhas.push({ ...r.modelo, tenant_id: r.tenant_id, serie_id: r.id, recorrente: true, vencimento: proximo, status: 'pendente' });
      proximo = somarMeses(proximo, 1, r.dia);
    }
    if (!linhas.length) continue;
    const gravar = (ls: Record<string, unknown>[]) =>
      // único por (série, vencimento): rodar duas vezes nunca duplica o mês
      db.from('crm_lancamentos').upsert(ls, { onConflict: 'serie_id,vencimento', ignoreDuplicates: true });
    let { error: e1 } = await gravar(linhas);
    if (e1 && (e1.code === '42P10' || /no unique or exclusion constraint/i.test(e1.message ?? ''))) {
      // banco sem o índice único (SQL do financeiro rodado numa versão antiga): lança só o que ainda não existe
      const { data: ja } = await db.from('crm_lancamentos').select('vencimento').eq('serie_id', r.id).limit(2000);
      const tem = new Set(((ja ?? []) as any[]).map((x) => String(x.vencimento).slice(0, 10)));
      const faltam = linhas.filter((l) => !tem.has(String(l.vencimento)));
      e1 = faltam.length ? (await db.from('crm_lancamentos').insert(faltam)).error : null;
      logger.warn({ rec: r.id }, 'Recorrência: índice único ausente — rode de novo o SQL 2026-12-15-financeiro2.sql');
    }
    if (e1 && /foreign key|lead_id/i.test(e1.message ?? '') && r.modelo?.lead_id) {
      // o cliente foi apagado: a conta fixa segue, sem vínculo com ele
      const modelo = { ...r.modelo, lead_id: null };
      await db.from('crm_recorrencias').update({ modelo }).eq('id', r.id);
      ({ error: e1 } = await gravar(linhas.map((l) => ({ ...l, lead_id: null }))));
    }
    if (e1) {
      logger.warn({ e1, rec: r.id }, 'Recorrência: falha ao lançar os próximos meses');
      continue;
    }
    await db.from('crm_recorrencias').update({ proximo }).eq('id', r.id);
  }
}

export function iniciarRecorrencias(): void {
  const rodar = () => estenderRecorrencias().catch((err) => logger.warn({ err }, 'Falha ao estender recorrências'));
  setTimeout(rodar, 3 * 60_000);
  setInterval(rodar, 24 * 3600_000);
}

export async function crmFinanceiroRoutes(app: FastifyInstance): Promise<void> {
  // ---------- Categorias ----------
  app.get('/api/crm/fin/categorias', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('crm_fin_categorias')
      .select('id, tipo, nome')
      .eq('tenant_id', u.tenant_id)
      .order('nome')
      .limit(500);
    let fornecedores: string[] = [];
    if (!error) {
      const { data: fs } = await db
        .from('crm_lancamentos')
        .select('contraparte')
        .eq('tenant_id', u.tenant_id)
        .eq('tipo', 'despesa')
        .not('contraparte', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1000);
      fornecedores = [...new Set((fs ?? []).map((x: any) => String(x.contraparte)))].slice(0, 300).sort();
    }
    return reply.send({ padrao: CATEGORIAS_PADRAO, proprias: error ? [] : data ?? [], fornecedores, pendenteMigracao: !!error });
  });

  app.post('/api/crm/fin/categorias', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const tipo = b.tipo === 'receita' ? 'receita' : 'despesa';
    const nome = texto(b.nome, 50);
    if (nome.length < 2) return reply.code(400).send({ error: 'dê um nome à categoria' });
    const { data, error } = await db
      .from('crm_fin_categorias')
      .insert({ tenant_id: u.tenant_id, tipo, nome })
      .select('id, tipo, nome')
      .single();
    if (error) {
      if (/duplicate|unique/i.test(error.message)) return reply.code(409).send({ error: 'essa categoria já existe' });
      return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar o Financeiro 2.0 (migração)' });
    }
    return reply.send({ categoria: data });
  });

  app.delete('/api/crm/fin/categorias/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'id inválido' });
    await db.from('crm_fin_categorias').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    return reply.send({ ok: true }); // lançamentos antigos mantêm o nome da categoria
  });

  // ---------- Lançamentos (despesas e receitas avulsas) ----------
  app.get('/api/crm/fin/lancamentos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const qs = (req.query ?? {}) as Record<string, string | undefined>;
    const de = DATA_RE.test(String(qs.de)) ? String(qs.de) : null;
    const ate = DATA_RE.test(String(qs.ate)) ? String(qs.ate) : null;
    const r = await todas<any>((a, b) => {
      let q = db.from('crm_lancamentos').select(COLS_LANC).eq('tenant_id', u.tenant_id);
      if (qs.tipo === 'despesa' || qs.tipo === 'receita') q = q.eq('tipo', qs.tipo);
      if (de) q = q.gte('vencimento', de);
      if (ate) q = q.lte('vencimento', ate);
      return q.order('vencimento').order('id').range(a, b);
    }, 10_000);
    if (r.error) return reply.send({ lancamentos: [], pendenteMigracao: true });
    return reply.send({ lancamentos: r.data, hoje: hojeBRT() });
  });

  app.post('/api/crm/fin/lancamentos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const tipo = b.tipo === 'receita' ? 'receita' : 'despesa';
    const descricao = texto(b.descricao, 160);
    const valor = dinheiro(b.valor);
    const venc = String(b.vencimento ?? '');
    if (!descricao) return reply.code(400).send({ error: 'descreva o lançamento' });
    if (!(valor > 0) || valor > 100_000_000) return reply.code(400).send({ error: 'informe o valor' });
    if (!DATA_RE.test(venc)) return reply.code(400).send({ error: 'informe o vencimento' });
    if (!(await leadDoTenant(u.tenant_id, b.lead_id))) return reply.code(400).send({ error: 'cliente inválido' });
    const forma = FORMAS.includes(b.forma) ? b.forma : null;
    const pago = b.pago === true;
    const pagoEm = pago ? (DATA_RE.test(String(b.pago_em)) ? String(b.pago_em) : hojeBRT()) : null;
    const modelo = {
      tipo,
      descricao,
      contraparte: texto(b.contraparte, 120) || null,
      lead_id: b.lead_id || null,
      categoria: texto(b.categoria, 50) || null,
      forma,
      valor,
      observacao: texto(b.observacao, 1000) || null,
      criado_por: u.email ?? null,
    };

    // Recorrente: todo mês, sozinho (12 meses lançados à frente, renovados pelo ciclo diário)
    if (b.recorrente === true) {
      const dia = Number(venc.slice(8, 10));
      const { data: rec, error: eR } = await db
        .from('crm_recorrencias')
        .insert({ tenant_id: u.tenant_id, modelo, dia, proximo: venc, ativo: true })
        .select('id')
        .single();
      if (eR || !rec) return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar o Financeiro 2.0 (migração)' });
      await estenderRecorrencias(u.tenant_id);
      if (pago) {
        await db
          .from('crm_lancamentos')
          .update({ status: 'pago', pago_em: pagoEm })
          .eq('tenant_id', u.tenant_id)
          .eq('serie_id', rec.id)
          .eq('vencimento', venc);
      }
      return reply.send({ ok: true, serie_id: rec.id });
    }

    // Parcelado: N lançamentos mensais
    const n = Math.min(Math.max(parseInt(String(b.parcelas ?? '1'), 10) || 1, 1), 60);
    const serie = n > 1 ? crypto.randomUUID() : null;
    const linhas = Array.from({ length: n }, (_, i) => ({
      ...modelo,
      tenant_id: u.tenant_id,
      vencimento: somarMeses(venc, i),
      status: pago && i === 0 ? 'pago' : 'pendente',
      pago_em: pago && i === 0 ? pagoEm : null,
      serie_id: serie,
      parcela_n: n > 1 ? i + 1 : null,
      parcelas_total: n > 1 ? n : null,
      recorrente: false,
    }));
    const { error } = await db.from('crm_lancamentos').insert(linhas);
    if (error) {
      logger.warn({ error }, 'Falha ao lançar no financeiro');
      return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar o Financeiro 2.0 (migração)' });
    }
    return reply.send({ ok: true, criados: n });
  });

  app.patch('/api/crm/fin/lancamentos/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'id inválido' });
    const b = (req.body ?? {}) as any;
    const patch: Record<string, unknown> = {};
    if (b.status === 'pago') {
      patch.status = 'pago';
      patch.pago_em = DATA_RE.test(String(b.pago_em)) ? String(b.pago_em) : hojeBRT();
    } else if (b.status === 'pendente' || b.status === 'cancelado') {
      patch.status = b.status;
      patch.pago_em = null;
    }
    if (b.descricao !== undefined) {
      const d = texto(b.descricao, 160);
      if (!d) return reply.code(400).send({ error: 'descreva o lançamento' });
      patch.descricao = d;
    }
    if (b.valor !== undefined) {
      const v = dinheiro(b.valor);
      if (!(v > 0)) return reply.code(400).send({ error: 'valor inválido' });
      patch.valor = v;
    }
    if (b.vencimento !== undefined) {
      if (!DATA_RE.test(String(b.vencimento))) return reply.code(400).send({ error: 'vencimento inválido' });
      patch.vencimento = b.vencimento;
    }
    if (b.contraparte !== undefined) patch.contraparte = texto(b.contraparte, 120) || null;
    if (b.categoria !== undefined) patch.categoria = texto(b.categoria, 50) || null;
    if (b.observacao !== undefined) patch.observacao = texto(b.observacao, 1000) || null;
    if (b.forma !== undefined) patch.forma = FORMAS.includes(b.forma) ? b.forma : null;
    if (b.lead_id !== undefined) {
      if (!(await leadDoTenant(u.tenant_id, b.lead_id))) return reply.code(400).send({ error: 'cliente inválido' });
      patch.lead_id = b.lead_id || null;
    }
    if (!Object.keys(patch).length) return reply.code(400).send({ error: 'nada pra atualizar' });
    const { data, error } = await db
      .from('crm_lancamentos')
      .update(patch)
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .select('id');
    if (error) return reply.code(500).send({ error: error.message });
    if (!data?.length) return reply.code(404).send({ error: 'lançamento não encontrado' });
    return reply.send({ ok: true });
  });

  /** escopo=um (padrão) | futuras: esta e as próximas EM ABERTO da série (e encerra a recorrência). */
  app.delete('/api/crm/fin/lancamentos/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'id inválido' });
    const escopo = (req.query as any)?.escopo === 'futuras' ? 'futuras' : 'um';
    const { data: l } = await db
      .from('crm_lancamentos')
      .select('id, serie_id, vencimento, recorrente')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!l) return reply.code(404).send({ error: 'lançamento não encontrado' });
    if (escopo === 'futuras' && l.serie_id) {
      if (l.recorrente)
        await db.from('crm_recorrencias').update({ ativo: false }).eq('id', l.serie_id).eq('tenant_id', u.tenant_id);
      const { data: apagados } = await db
        .from('crm_lancamentos')
        .delete()
        .eq('tenant_id', u.tenant_id)
        .eq('serie_id', l.serie_id)
        .eq('status', 'pendente')
        .gte('vencimento', l.vencimento)
        .select('id');
      // a própria (se já paga) fica: histórico de caixa não se apaga por engano
      return reply.send({ ok: true, apagados: apagados?.length ?? 0 });
    }
    await db.from('crm_lancamentos').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    return reply.send({ ok: true, apagados: 1 });
  });

  // ---------- Relatório: mês a mês, categorias, fluxo de caixa e inadimplência ----------
  app.get('/api/crm/fin/relatorio', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const qs = (req.query ?? {}) as Record<string, string | undefined>;
    const hoje = hojeBRT();
    const meses = [3, 6, 12].includes(Number(qs.meses)) ? Number(qs.meses) : 6;
    const anoAtual = qs.meses === 'ano';
    const ini = anoAtual ? `${hoje.slice(0, 4)}-01-01` : `${somarMeses(hoje, -(meses - 1)).slice(0, 7)}-01`;
    const fimMes = `${somarMeses(`${hoje.slice(0, 7)}-01`, 1).slice(0, 7)}-01`; // 1º dia do mês seguinte
    const horizonte = somarMeses(hoje, 3);

    // Parcelas de honorários (sempre existem)
    const P = await todas<any>((a, b) =>
      db
        .from('crm_parcelas')
        .select('id, valor, vencimento, status, pago_em, lead_id, descricao, leads(nome)')
        .eq('tenant_id', u.tenant_id)
        .order('id')
        .range(a, b),
    );
    // Lançamentos (só depois da migração)
    const L = await todas<any>((a, b) =>
      db
        .from('crm_lancamentos')
        .select('id, tipo, valor, vencimento, status, pago_em, categoria, lead_id, contraparte, descricao, leads(nome)')
        .eq('tenant_id', u.tenant_id)
        .neq('status', 'cancelado')
        .order('id')
        .range(a, b),
    );
    const temLanc = !L.error;
    type Mov = { tipo: 'receita' | 'despesa'; valor: number; venc: string; pago: string | null; categoria: string; quem: string; lead: string | null; desc: string };
    const movs: Mov[] = [];
    for (const p of P.data) {
      movs.push({
        tipo: 'receita',
        valor: dinheiro(p.valor),
        venc: String(p.vencimento),
        pago: p.status === 'pago' ? diaBRT(p.pago_em) ?? String(p.vencimento) : null,
        categoria: 'Honorários',
        quem: p.leads?.nome ?? '',
        lead: p.lead_id ?? null,
        desc: p.descricao ?? '',
      });
    }
    if (temLanc)
      for (const l of L.data) {
        movs.push({
          tipo: l.tipo === 'receita' ? 'receita' : 'despesa',
          valor: dinheiro(l.valor),
          venc: String(l.vencimento),
          pago: l.status === 'pago' ? diaBRT(l.pago_em) ?? String(l.vencimento) : null,
          categoria: l.categoria || (l.tipo === 'receita' ? 'Outros' : 'Sem categoria'),
          quem: l.leads?.nome ?? l.contraparte ?? '',
          lead: l.lead_id ?? null,
          desc: l.descricao ?? '',
        });
      }

    // Mês a mês (caixa realizado + previsto)
    const chaves: string[] = [];
    for (let m = ini.slice(0, 7); m < fimMes.slice(0, 7); m = somarMeses(`${m}-01`, 1).slice(0, 7)) chaves.push(m);
    const porMes = new Map(chaves.map((k) => [k, { mes: k, entrou: 0, saiu: 0, aReceber: 0, aPagar: 0, faturado: 0, vencidoAberto: 0 }]));
    const catDesp = new Map<string, number>();
    const catRec = new Map<string, number>();
    for (const m of movs) {
      if (m.pago && m.pago >= ini && m.pago < fimMes) {
        const g = porMes.get(m.pago.slice(0, 7));
        if (g) {
          if (m.tipo === 'receita') g.entrou += m.valor;
          else g.saiu += m.valor;
        }
        const mapa = m.tipo === 'receita' ? catRec : catDesp;
        mapa.set(m.categoria, (mapa.get(m.categoria) ?? 0) + m.valor);
      }
      if (m.tipo === 'receita' && m.venc >= ini && m.venc < fimMes) {
        const g = porMes.get(m.venc.slice(0, 7));
        if (g) {
          g.faturado += m.valor;
          if (!m.pago && m.venc < hoje) g.vencidoAberto += m.valor;
        }
      }
      if (!m.pago && m.venc >= ini && m.venc < fimMes) {
        const g = porMes.get(m.venc.slice(0, 7));
        if (g) {
          if (m.tipo === 'receita') g.aReceber += m.valor;
          else g.aPagar += m.valor;
        }
      }
    }
    let acumulado0 = 0;
    const mesAMes = [...porMes.values()].map((g) => ({
      ...g,
      faturado: dinheiro(g.faturado),
      vencidoAberto: dinheiro(g.vencidoAberto),
      inadPct: g.faturado > 0 ? Math.round((g.vencidoAberto / g.faturado) * 1000) / 10 : 0,
      margem: g.entrou > 0 ? Math.round(((g.entrou - g.saiu) / g.entrou) * 1000) / 10 : null,
      acumulado: dinheiro((acumulado0 += g.entrou - g.saiu)),
      entrou: dinheiro(g.entrou),
      saiu: dinheiro(g.saiu),
      resultado: dinheiro(g.entrou - g.saiu),
      aReceber: dinheiro(g.aReceber),
      aPagar: dinheiro(g.aPagar),
    }));

    // Inadimplência: receitas em aberto vencidas (por cliente, com dias de atraso)
    const devedores = new Map<string, { cliente: string; lead: string | null; valor: number; qtd: number; maisAntiga: string }>();
    let vencidoTotal = 0;
    let vencidoQtd = 0;
    for (const m of movs) {
      if (m.tipo !== 'receita' || m.pago || m.venc >= hoje) continue;
      vencidoTotal += m.valor;
      vencidoQtd++;
      const k = m.lead ?? `sem:${m.quem || m.desc}`;
      const d = devedores.get(k) ?? { cliente: m.quem || m.desc || 'Sem cliente', lead: m.lead, valor: 0, qtd: 0, maisAntiga: m.venc };
      d.valor += m.valor;
      d.qtd++;
      if (m.venc < d.maisAntiga) d.maisAntiga = m.venc;
      devedores.set(k, d);
    }
    // Quanto tempo está vencido (foto de hoje, independe do período)
    const faixas = [
      { faixa: 'A vencer', min: -Infinity, max: 0 },
      { faixa: 'Vencido 1–15 dias', min: 1, max: 15 },
      { faixa: 'Vencido 16–30 dias', min: 16, max: 30 },
      { faixa: 'Vencido 31–60 dias', min: 31, max: 60 },
      { faixa: 'Vencido há mais de 60 dias', min: 61, max: Infinity },
    ].map((f) => ({ ...f, qtd: 0, valor: 0 }));
    for (const m of movs) {
      if (m.tipo !== 'receita' || m.pago) continue;
      const atraso = Math.round((Date.parse(hoje) - Date.parse(m.venc)) / 86400_000);
      const f = faixas.find((x) => atraso >= x.min && atraso <= x.max) ?? faixas[0];
      f.qtd++;
      f.valor += m.valor;
    }
    const idade = faixas.map((f) => ({ faixa: f.faixa, qtd: f.qtd, valor: dinheiro(f.valor) }));
    const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);
    const inadimplentes = [...devedores.values()]
      .map((d) => ({ ...d, valor: dinheiro(d.valor), diasAtraso: diasEntre(d.maisAntiga, hoje) }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 100);
    // taxa do mês atual: o que venceu até hoje neste mês e não foi pago ÷ tudo que venceu até hoje neste mês
    let venceuMes = 0;
    let naoPagoMes = 0;
    for (const m of movs) {
      if (m.tipo !== 'receita' || m.venc.slice(0, 7) !== hoje.slice(0, 7) || m.venc >= hoje) continue;
      venceuMes += m.valor;
      if (!m.pago) naoPagoMes += m.valor;
    }

    // Fluxo de caixa: próximas 12 semanas (o que vence), com saldo acumulado
    const semanas: { de: string; ate: string; entra: number; sai: number; saldo: number }[] = [];
    let acumulado = 0;
    for (let i = 0; i < 13; i++) {
      const de = new Date(Date.parse(hoje) + i * 7 * 86400_000).toISOString().slice(0, 10);
      const ate = new Date(Date.parse(hoje) + (i * 7 + 6) * 86400_000).toISOString().slice(0, 10);
      if (de > horizonte) break;
      let entra = 0;
      let sai = 0;
      for (const m of movs) {
        if (m.pago || m.venc < de || m.venc > ate) continue;
        if (m.tipo === 'receita') entra += m.valor;
        else sai += m.valor;
      }
      acumulado += entra - sai;
      semanas.push({ de, ate, entra: dinheiro(entra), sai: dinheiro(sai), saldo: dinheiro(acumulado) });
    }
    const atrasadoPagar = dinheiro(movs.filter((m) => m.tipo === 'despesa' && !m.pago && m.venc < hoje).reduce((s, m) => s + m.valor, 0));

    const ordenar = (mp: Map<string, number>) =>
      [...mp.entries()].map(([categoria, valor]) => ({ categoria, valor: dinheiro(valor) })).sort((a, b) => b.valor - a.valor);
    return reply.send({
      hoje,
      periodo: { de: ini, ate: somarMeses(fimMes, 0) },
      temLancamentos: temLanc,
      mesAMes,
      totais: {
        entrou: dinheiro(mesAMes.reduce((s, g) => s + g.entrou, 0)),
        saiu: dinheiro(mesAMes.reduce((s, g) => s + g.saiu, 0)),
        resultado: dinheiro(mesAMes.reduce((s, g) => s + g.resultado, 0)),
        faturado: dinheiro(mesAMes.reduce((s, g) => s + g.faturado, 0)),
        vencidoAberto: dinheiro(mesAMes.reduce((s, g) => s + g.vencidoAberto, 0)),
      },
      categoriasDespesa: ordenar(catDesp),
      categoriasReceita: ordenar(catRec),
      inadimplencia: {
        total: dinheiro(vencidoTotal),
        parcelas: vencidoQtd,
        clientes: devedores.size,
        taxaMesAtual: venceuMes > 0 ? Math.round((naoPagoMes / venceuMes) * 1000) / 10 : 0,
        totalAberto: dinheiro(idade.reduce((s, f) => s + f.valor, 0)),
        idade,
        lista: inadimplentes,
      },
      fluxo: { semanas, atrasadoReceber: dinheiro(vencidoTotal), atrasadoPagar },
    });
  });
}
