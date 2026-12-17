// ---------------------------------------------------------------------------
// Marcas no INPI — rotina que confere a revista semanal.
//
// O escritório cadastra números de processo de marca e, se quiser, o nome do
// procurador como aparece na revista. De 10 em 10 minutos esta rotina olha se
// tem alguma coisa a conferir: revista nova (sai às terças) ou cadastro novo
// (que é procurado nas últimas 6 revistas). Só então baixa a revista — uma
// vez, pra todos os escritórios juntos — e grava os despachos que interessam.
//
// Cuidados:
//  • ninguém usando o módulo = nenhuma chamada ao INPI;
//  • o INPI falhou = nada é marcado como conferido; tenta de novo mais tarde;
//  • cadastro novo não dispara aviso no celular (a pessoa está na tela vendo);
//  • tudo que grava leva o tenant_id do cadastro que pediu.
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { enviarPushTenant } from './push.js';
import { baixarRevista, lerProcesso, listarRevistas, percorrerRevista, type Alvos, type ProcessoLido, type RevistaIndice } from './inpiRevista.js';

/** Quantas revistas pra trás um cadastro novo é procurado (a página do INPI lista 8). */
export const JANELA_INPI = 6;
export const MAX_PROCESSOS = 300;
export const MAX_PROCURADORES = 5;
/** Teto de despachos gravados por escritório numa mesma revista (procurador de escritório grande). */
const MAX_POR_REVISTA = 1500;

interface Marca {
  id: string;
  tenant_id: string;
  tipo: 'processo' | 'procurador';
  valor: string;
  verificado_ate: number | null;
  /** cadastro que nunca tinha sido conferido quando esta rodada começou (não dispara aviso no celular) */
  novo?: boolean;
}

const semTabela = (e: { code?: string; message?: string } | null): boolean =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|could not find the table|schema cache/i.test(e.message ?? ''));

/** O módulo Marcas no INPI está ligado neste escritório? */
export async function inpiLigado(tenantId: string): Promise<boolean> {
  const { data, error } = await db.from('tenants').select('modulos, ativo').eq('id', tenantId).maybeSingle();
  if (error || !data) return false;
  return (data as any).ativo !== false && (data as any).modulos?.inpi === true;
}

async function escritoriosComModulo(): Promise<Set<string>> {
  const { data, error } = await db.from('tenants').select('id, modulos, ativo').limit(2000);
  if (error) return new Set();
  return new Set((data ?? []).filter((t: any) => t.ativo !== false && t.modulos?.inpi === true).map((t: any) => String(t.id)));
}

async function todasAsMarcas(tenants: Set<string>): Promise<Marca[] | null> {
  const out: Marca[] = [];
  const ids = [...tenants];
  for (let i = 0; i < ids.length; i += 100) {
    const lote = ids.slice(i, i + 100);
    for (let de = 0; de < 60_000; de += 1000) {
      const { data, error } = await db
        .from('crm_inpi_marcas')
        .select('id, tenant_id, tipo, valor, verificado_ate')
        .in('tenant_id', lote)
        .order('id')
        .range(de, de + 999);
      if (error) {
        if (!semTabela(error)) logger.warn({ err: error.message }, 'INPI: não consegui ler os cadastros de marcas');
        return null;
      }
      out.push(...((data ?? []) as Marca[]).map((m) => ({ ...m, novo: m.verificado_ate == null })));
      if ((data ?? []).length < 1000) break;
    }
  }
  return out;
}

// ---------- Índice das revistas (guardado um tempo, pra não bater no INPI à toa) ----------
let indice: { em: number; lista: RevistaIndice[] } | null = null;
async function revistasRecentes(): Promise<RevistaIndice[]> {
  // terça e quarta (Brasília) a revista nova pode aparecer a qualquer hora: olha a cada 30 min; nos outros dias, a cada 3 h
  const dia = new Date(Date.now() - 3 * 3600_000).getUTCDay();
  const idadeMax = Number(process.env.INPI_INDICE_MS) || (dia === 2 || dia === 3 ? 30 * 60_000 : 3 * 3600_000);
  if (indice && Date.now() - indice.em < idadeMax) return indice.lista;
  const lista = await listarRevistas();
  if (!lista.length) throw new Error('a página do INPI não listou nenhuma revista de marcas');
  indice = { em: Date.now(), lista };
  return lista;
}

let rodando = false;
let pedida = false;
/** depois de uma falha do INPI, espera antes de tentar de novo */
let folgaAte = 0;
/** escritório cuja gravação falhou: fica de fora por um tempo (não trava os outros nem faz baixar a revista sem parar) */
const falhaDoEscritorio = new Map<string, number>();
/** última revista conferida com sucesso e quando — a tela mostra */
let ultima: { numero: number; data: string | null; em: string } | null = null;
export const ultimaRevistaInpi = (): { numero: number; data: string | null; em: string } | null => ultima;

/** Alguém cadastrou um processo: confere logo, sem esperar o próximo ciclo. */
export function pedirRodadaInpi(): void {
  pedida = true;
  folgaAte = 0;
  setTimeout(() => void rodarInpi().catch(() => undefined), Number(process.env.INPI_PEDIDO_MS) || 1500).unref?.();
}

export async function rodarInpi(): Promise<void> {
  if (rodando) {
    pedida = true;
    return;
  }
  rodando = true;
  try {
    do {
      pedida = false;
      await umaRodada();
    } while (pedida);
  } catch (err) {
    logger.warn({ err: (err as Error)?.message }, 'INPI: falha na rodada (tenta de novo no próximo ciclo)');
  } finally {
    rodando = false;
  }
}

async function umaRodada(): Promise<void> {
  if (Date.now() < folgaAte) return;
  const tenants = await escritoriosComModulo();
  if (!tenants.size) return;
  for (const [t, ate] of falhaDoEscritorio) if (ate < Date.now()) falhaDoEscritorio.delete(t);
  const todas = await todasAsMarcas(tenants);
  const agora = Date.now();
  const marcas = (todas ?? []).filter((m) => (falhaDoEscritorio.get(m.tenant_id) ?? 0) < agora);
  if (!marcas.length) return;

  let lista: RevistaIndice[];
  try {
    lista = await revistasRecentes();
  } catch (err) {
    folgaAte = Date.now() + (Number(process.env.INPI_FOLGA_MS) || 20 * 60_000);
    logger.warn({ err: (err as Error)?.message }, 'INPI: não consegui ler a lista de revistas');
    return;
  }
  const alvo = lista.slice(0, JANELA_INPI).sort((a, b) => a.numero - b.numero);
  for (const rev of alvo) {
    // quem teve falha de gravação nesta rodada não avança pra revista seguinte (senão pularia esta)
    const precisam = marcas.filter((m) => (m.verificado_ate == null || m.verificado_ate < rev.numero) && !falhaDoEscritorio.has(m.tenant_id));
    if (!precisam.length) continue;
    const ok = await conferirRevista(rev, precisam);
    if (!ok) return; // não pula revista: a próxima rodada recomeça desta
    await new Promise((r) => setTimeout(r, Number(process.env.INPI_ENTRE_MS) || 2000)); // educação com o servidor do INPI
  }
}

/** Baixa UMA revista e grava o que interessa aos cadastros de `precisam`. false = falhou, nada foi marcado. */
async function conferirRevista(rev: RevistaIndice, precisam: Marca[]): Promise<boolean> {
  const porProcesso = new Map<string, Marca[]>();
  const porProcurador = new Map<string, Marca[]>();
  for (const m of precisam) {
    const mapa = m.tipo === 'processo' ? porProcesso : porProcurador;
    const l = mapa.get(m.valor);
    if (l) l.push(m);
    else mapa.set(m.valor, [m]);
  }
  const alvos: Alvos = { processos: new Set(porProcesso.keys()), procuradores: new Set(porProcurador.keys()) };
  const achados: ProcessoLido[] = [];
  let cab;
  try {
    const zip = await baixarRevista(rev.numero);
    cab = await percorrerRevista(zip, (bloco) => {
      const r = lerProcesso(bloco, alvos);
      if (r) achados.push(r);
    });
    if (cab.numero !== rev.numero) throw new Error(`pedi a revista ${rev.numero} e veio a ${cab.numero}`);
    if (cab.processos < 100) throw new Error('revista com poucos processos demais — formato mudou?');
  } catch (err) {
    folgaAte = Date.now() + (Number(process.env.INPI_FOLGA_MS) || 30 * 60_000);
    logger.warn({ revista: rev.numero, err: (err as Error)?.message }, 'INPI: não consegui ler a revista de marcas (tento de novo em 30 minutos)');
    return false;
  }
  const data = cab.data ?? rev.data;

  // monta as linhas de cada escritório
  const linhas = new Map<string, Record<string, unknown>[]>();
  const avisar = new Map<string, { n: number; exemplo: string }>();
  for (const a of achados) {
    const interessados = new Map<string, { via: 'processo' | 'procurador'; antigo: boolean }>();
    for (const n of a.porProcurador) {
      for (const m of porProcurador.get(n) ?? []) {
        const x = interessados.get(m.tenant_id);
        interessados.set(m.tenant_id, { via: 'procurador', antigo: (x?.antigo ?? false) || !m.novo });
      }
    }
    if (a.porProcesso) {
      for (const m of porProcesso.get(a.processo) ?? []) {
        const x = interessados.get(m.tenant_id);
        interessados.set(m.tenant_id, { via: 'processo', antigo: (x?.antigo ?? false) || !m.novo });
      }
    }
    for (const [tenantId, info] of interessados) {
      let l = linhas.get(tenantId);
      if (!l) linhas.set(tenantId, (l = []));
      for (const d of a.despachos) {
        if (l.length >= MAX_POR_REVISTA) break;
        l.push({
          tenant_id: tenantId,
          processo: a.processo,
          revista: rev.numero,
          seq: d.seq,
          data,
          codigo: d.codigo || null,
          despacho: d.nome || null,
          texto: d.texto || null,
          marca: a.marca || null,
          apresentacao: a.apresentacao || null,
          titular: a.titular || null,
          procurador: a.procurador || null,
          classes: a.classes || null,
          via: info.via,
          _antigo: info.antigo,
        });
      }
    }
  }

  // grava (o que já estava lá é ignorado) e conta o que é novidade de verdade
  const falhou = new Set<string>();
  for (const [tenantId, l] of linhas) {
    for (let i = 0; i < l.length; i += 200) {
      const lote = l.slice(i, i + 200);
      const antigos = new Set(lote.filter((x) => x._antigo).map((x) => `${x.processo}:${x.seq}`));
      const { data: novas, error } = await db
        .from('crm_inpi_publicacoes')
        .upsert(lote.map(({ _antigo, ...resto }) => resto), { onConflict: 'tenant_id,processo,revista,seq', ignoreDuplicates: true })
        .select('processo, seq, despacho, marca');
      if (error) {
        falhou.add(tenantId);
        falhaDoEscritorio.set(tenantId, Date.now() + 6 * 3600_000);
        logger.warn({ tenant: tenantId, revista: rev.numero, err: error.message }, 'INPI: falha ao gravar despachos');
        break;
      }
      for (const n of (novas ?? []) as any[]) {
        if (!antigos.has(`${n.processo}:${n.seq}`)) continue; // cadastro novo: sem aviso no celular
        const av = avisar.get(tenantId) ?? { n: 0, exemplo: '' };
        av.n++;
        if (!av.exemplo) av.exemplo = `${n.marca || 'Processo ' + n.processo} — ${n.despacho || 'despacho novo'}`;
        avisar.set(tenantId, av);
      }
    }
  }

  // marca como conferido (menos quem teve falha de gravação: esse tenta de novo)
  const porTenant = new Map<string, string[]>();
  for (const m of precisam) {
    if (falhou.has(m.tenant_id)) continue;
    const l = porTenant.get(m.tenant_id);
    if (l) l.push(m.id);
    else porTenant.set(m.tenant_id, [m.id]);
  }
  for (const [tenantId, ids] of porTenant) {
    for (let i = 0; i < ids.length; i += 150) {
      const { error } = await db
        .from('crm_inpi_marcas')
        .update({ verificado_ate: rev.numero })
        .eq('tenant_id', tenantId)
        .in('id', ids.slice(i, i + 150))
        .or(`verificado_ate.is.null,verificado_ate.lt.${rev.numero}`);
      if (error) logger.warn({ tenant: tenantId, err: error.message }, 'INPI: não consegui marcar os cadastros como conferidos');
    }
  }
  for (const m of precisam) if (!falhou.has(m.tenant_id)) m.verificado_ate = rev.numero;

  for (const [tenantId, av] of avisar) {
    void enviarPushTenant(
      tenantId,
      'intimacao',
      av.n > 1 ? `${av.n} despachos novos de marcas no INPI` : 'Despacho novo de marca no INPI',
      `${av.exemplo}${av.n > 1 ? ' e mais ' + (av.n - 1) : ''} · Revista ${rev.numero} — veja em Marcas (INPI)`.slice(0, 220),
    ).catch(() => undefined);
  }
  if (!ultima || rev.numero >= ultima.numero) ultima = { numero: rev.numero, data, em: new Date().toISOString() };
  logger.info({ revista: rev.numero, processosNaRevista: cab.processos, cadastros: precisam.length, achados: achados.length, escritorios: linhas.size }, 'INPI: revista de marcas conferida');
  return true;
}

/** Liga a rotina: primeira conferência 4 minutos depois de o servidor subir, depois de 10 em 10 minutos. */
export function iniciarInpi(): void {
  if (process.env.INPI_ROTINA === 'off') return;
  const ciclo = Math.max(Number(process.env.INPI_CICLO_MS) || 10 * 60_000, 2_000);
  setTimeout(() => void rodarInpi(), Math.min(ciclo, 4 * 60_000));
  setInterval(() => void rodarInpi(), ciclo);
  logger.info('Marcas no INPI: rotina ligada (só consulta o INPI quando algum escritório usa o módulo)');
}
