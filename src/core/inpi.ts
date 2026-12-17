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
import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  created_at?: string | null;
}

/**
 * Cadastros que ainda estão sendo procurados nas revistas ANTERIORES ao cadastro. Enquanto estiverem
 * aqui, nada do que for achado vira aviso no celular (a pessoa está na tela vendo, e é coisa antiga).
 */
const emBusca = new Set<string>();
/** Dia (Brasília) em que o cadastro foi feito, AAAA-MM-DD. */
const diaDoCadastro = (m: Marca): string | null => {
  const t = Date.parse(String(m.created_at ?? ''));
  return Number.isNaN(t) ? null : new Date(t - 3 * 3600_000).toISOString().slice(0, 10);
};
/** Este despacho, desta revista, merece aviso no celular pra este cadastro? Só revista que saiu depois do cadastro. */
const mereceAviso = (m: Marca, dataRevista: string | null): boolean => {
  if (emBusca.has(m.id)) return false;
  const dia = diaDoCadastro(m);
  return !dataRevista || !dia || dataRevista >= dia;
};

/**
 * O módulo está liberado neste servidor? INPI_MODULO=off desliga tudo (some de Módulos, as rotas
 * param de gravar e a rotina não consulta o INPI), mesmo pra quem já tinha ligado.
 */
export const inpiNoAr = (): boolean => (process.env.INPI_MODULO ?? 'on') !== 'off';

const semTabela = (e: { code?: string; message?: string } | null): boolean =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|could not find the table|schema cache/i.test(e.message ?? ''));

/** O módulo Marcas no INPI está ligado neste escritório? */
export async function inpiLigado(tenantId: string): Promise<boolean> {
  if (!inpiNoAr()) return false;
  const { data, error } = await db.from('tenants').select('modulos, ativo').eq('id', tenantId).maybeSingle();
  if (error || !data) return false;
  return (data as any).ativo !== false && (data as any).modulos?.inpi === true;
}

async function escritoriosComModulo(): Promise<Set<string>> {
  const out = new Set<string>();
  if (!inpiNoAr()) return out;
  for (let de = 0; de < 20_000; de += 1000) {
    const { data, error } = await db.from('tenants').select('id, modulos, ativo').order('id').range(de, de + 999);
    if (error) return new Set();
    for (const t of (data ?? []) as any[]) if (t.ativo !== false && t.modulos?.inpi === true) out.add(String(t.id));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

async function todasAsMarcas(tenants: Set<string>): Promise<Marca[] | null> {
  const out: Marca[] = [];
  const ids = [...tenants];
  for (let i = 0; i < ids.length; i += 100) {
    const lote = ids.slice(i, i + 100);
    for (let de = 0; de < 60_000; de += 1000) {
      const { data, error } = await db
        .from('crm_inpi_marcas')
        .select('id, tenant_id, tipo, valor, verificado_ate, created_at')
        .in('tenant_id', lote)
        .order('id')
        .range(de, de + 999);
      if (error) {
        if (!semTabela(error)) logger.warn({ err: error.message }, 'INPI: não consegui ler os cadastros de marcas');
        return null;
      }
      out.push(...((data ?? []) as Marca[]));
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

// ---------- Revistas já baixadas (guardadas em disco enquanto estão na janela) ----------
// Cada cadastro novo é procurado nas últimas 6 revistas. Sem guardar, cadastrar 50 processos
// um por um faria o servidor baixar as mesmas 6 revistas dezenas de vezes do INPI.
const PASTA = String(process.env.INPI_PASTA ?? '').trim() || join(tmpdir(), 'crm-inpi-revistas');
const arquivoDa = (numero: number): string => join(PASTA, `RM${numero}.zip`);
async function zipDaRevista(numero: number, janela: number[]): Promise<Buffer> {
  try {
    const z = await readFile(arquivoDa(numero));
    if (z.length > 100 && z.readUInt32LE(0) === 0x04034b50) return z;
  } catch {
    // ainda não baixada
  }
  const z = await baixarRevista(numero);
  try {
    await mkdir(PASTA, { recursive: true });
    await writeFile(arquivoDa(numero) + '.tmp', z);
    await rename(arquivoDa(numero) + '.tmp', arquivoDa(numero));
    // o que saiu da janela não serve mais
    for (const f of await readdir(PASTA)) {
      const m = f.match(/^RM(\d+)\.zip$/);
      if (!m || !janela.includes(Number(m[1]))) await unlink(join(PASTA, f)).catch(() => undefined);
    }
  } catch (err) {
    logger.warn({ err: (err as Error)?.message }, 'INPI: não consegui guardar a revista em disco (sigo sem guardar)');
  }
  return z;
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

/** quantas vezes seguidas cada revista falhou (pra não travar as mais novas pra sempre) */
const falhasDaRevista = new Map<number, number>();
const DESISTE_DEPOIS = Number(process.env.INPI_DESISTE) || 48; // ~24 h tentando, de 30 em 30 minutos

/**
 * Alguém cadastrou um processo: confere logo, sem esperar o próximo ciclo. Vários cadastros em
 * seguida viram UMA conferência, alguns segundos depois do último (não uma por cadastro).
 * Não zera a espera depois de uma falha do INPI: se ele está fora, insistir não ajuda.
 */
let pedidoT: ReturnType<typeof setTimeout> | null = null;
export function pedirRodadaInpi(): void {
  if (pedidoT) clearTimeout(pedidoT);
  pedidoT = setTimeout(() => {
    pedidoT = null;
    void rodarInpi();
  }, Number(process.env.INPI_PEDIDO_MS) || 8000);
  pedidoT.unref?.();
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
  for (const m of todas ?? []) if (m.verificado_ate == null) emBusca.add(m.id);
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
  // cadastro parado há mais revistas do que a janela cobre (módulo desligado por meses, servidor parado): fica registrado
  const perdidos = marcas.filter((m) => m.verificado_ate != null && alvo.length > 0 && m.verificado_ate < alvo[0]!.numero - 1);
  if (perdidos.length) {
    logger.warn({ cadastros: perdidos.length, escritorios: new Set(perdidos.map((m) => m.tenant_id)).size, desde: Math.min(...perdidos.map((m) => m.verificado_ate as number)), janelaComeca: alvo[0]!.numero }, 'INPI: há cadastros com revistas antigas que não serão conferidas (fora da janela)');
  }
  for (const rev of alvo) {
    // quem teve falha de gravação nesta rodada não avança pra revista seguinte (senão pularia esta)
    const precisam = marcas.filter((m) => (m.verificado_ate == null || m.verificado_ate < rev.numero) && !falhaDoEscritorio.has(m.tenant_id));
    if (!precisam.length) continue;
    const ok = await conferirRevista(rev, precisam, alvo.map((r) => r.numero));
    if (!ok) {
      const n = (falhasDaRevista.get(rev.numero) ?? 0) + 1;
      falhasDaRevista.set(rev.numero, n);
      if (n < DESISTE_DEPOIS) return; // não pula revista: a próxima rodada recomeça desta
      // um dia inteiro sem conseguir ler ESTA revista: segue pras mais novas, pra não segurar tudo por causa de uma
      logger.error({ revista: rev.numero, tentativas: n }, 'INPI: desisti desta revista depois de um dia tentando — os despachos dela NÃO foram conferidos');
      continue;
    }
    falhasDaRevista.delete(rev.numero);
    await new Promise((r) => setTimeout(r, Number(process.env.INPI_ENTRE_MS) || 2000)); // educação com o servidor do INPI
  }
}

/** Baixa UMA revista e grava o que interessa aos cadastros de `precisam`. false = falhou, nada foi marcado. */
async function conferirRevista(rev: RevistaIndice, precisam: Marca[], janela: number[]): Promise<boolean> {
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
  const jaVisto = new Map<string, number>(); // processo que aparece mais de uma vez na mesma revista: a numeração dos despachos continua
  let cab;
  try {
    const zip = await zipDaRevista(rev.numero, janela);
    cab = await percorrerRevista(zip, (bloco) => {
      const r = lerProcesso(bloco, alvos);
      if (!r || achados.length >= 60_000) return;
      const base = jaVisto.get(r.processo) ?? 0;
      if (base) for (const d of r.despachos) d.seq += base;
      jaVisto.set(r.processo, base + r.despachos.length);
      achados.push(r);
    });
    if (cab.numero !== rev.numero) throw new Error(`pedi a revista ${rev.numero} e veio a ${cab.numero}`);
    if (cab.processos < 100) throw new Error('revista com poucos processos demais — formato mudou?');
  } catch (err) {
    await unlink(arquivoDa(rev.numero)).catch(() => undefined); // se o problema era o arquivo guardado, baixa de novo na próxima
    folgaAte = Date.now() + (Number(process.env.INPI_FOLGA_MS) || 30 * 60_000);
    logger.warn({ revista: rev.numero, err: (err as Error)?.message }, 'INPI: não consegui ler a revista de marcas (tento de novo em 30 minutos)');
    return false;
  }
  const data = cab.data ?? rev.data;

  // monta as linhas de cada escritório
  const linhas = new Map<string, Record<string, unknown>[]>();
  const avisar = new Map<string, { n: number; exemplo: string }>();
  // primeiro os processos que o escritório cadastrou pelo número: se o teto por revista cortar alguma coisa
  // (procurador de escritório muito grande), o que fica de fora é o que entrou só pelo nome
  achados.sort((a, b) => Number(b.porProcesso) - Number(a.porProcesso));
  const cortados = new Set<string>();
  for (const a of achados) {
    const interessados = new Map<string, { via: 'processo' | 'procurador'; antigo: boolean }>();
    for (const n of a.porProcurador) {
      for (const m of porProcurador.get(n) ?? []) {
        const x = interessados.get(m.tenant_id);
        interessados.set(m.tenant_id, { via: 'procurador', antigo: (x?.antigo ?? false) || mereceAviso(m, data) });
      }
    }
    if (a.porProcesso) {
      for (const m of porProcesso.get(a.processo) ?? []) {
        const x = interessados.get(m.tenant_id);
        interessados.set(m.tenant_id, { via: 'processo', antigo: (x?.antigo ?? false) || mereceAviso(m, data) });
      }
    }
    for (const [tenantId, info] of interessados) {
      let l = linhas.get(tenantId);
      if (!l) linhas.set(tenantId, (l = []));
      for (const d of a.despachos) {
        if (l.length >= MAX_POR_REVISTA) {
          cortados.add(tenantId);
          break;
        }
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
      if (error) {
        // sem marcar, a revista seria conferida de novo a cada ciclo: trata como falha do escritório e dá um tempo
        falhou.add(tenantId);
        falhaDoEscritorio.set(tenantId, Date.now() + 6 * 3600_000);
        logger.warn({ tenant: tenantId, err: error.message }, 'INPI: não consegui marcar os cadastros como conferidos');
        break;
      }
    }
  }
  for (const m of precisam) {
    if (falhou.has(m.tenant_id)) continue;
    m.verificado_ate = rev.numero;
    // chegou na revista mais nova: a busca nas anteriores acabou, daqui pra frente é novidade de verdade
    if (rev.numero >= Math.max(...janela)) emBusca.delete(m.id);
  }
  if (cortados.size) logger.warn({ revista: rev.numero, escritorios: [...cortados], teto: MAX_POR_REVISTA }, 'INPI: escritório passou do teto de despachos por revista — parte dos achados pelo nome do procurador ficou de fora');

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
