// ---------------------------------------------------------------------------
// Radar de Intimações — DJEN (Diário de Justiça Eletrônico Nacional / CNJ)
//
// O escritório cadastra a OAB (número + UF) e o sistema consulta a API
// pública do Comunica (comunicaapi.pje.jus.br) 2x por dia. Comunicação nova
// vira registro em crm_intimacoes + push no celular. Da intimação o advogado
// cria demanda com prazo em 1 clique (no CRM).
//
// Atenção: a API é pública e sem chave, mas o CloudFront do CNJ bloqueia IPs
// de fora do Brasil — em produção (VPS no Brasil) funciona; em ambientes de
// desenvolvimento estrangeiros a chamada pode falhar com 403. O código trata
// qualquer falha como "tenta de novo no próximo ciclo".
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { enviarPushTenant } from './push.js';
import { createHash } from 'node:crypto';
import { textoAvisoNovas, chaveMesmaComunicacao, TEOR_MAX, type OabNome, type LinhaAviso } from './intimacoesTexto.js';

// (DJEN_URL_BASE e DJEN_CICLO_MS só existem pros testes — um Diário de mentira e uma varredura sem
// esperar horas. Em produção são ignorados, pra uma variável esquecida não desligar o radar de ninguém.)
const EM_TESTE = process.env.NODE_ENV !== 'production';
const BASE = (EM_TESTE && String(process.env.DJEN_URL_BASE ?? '').trim()) || 'https://comunicaapi.pje.jus.br/api/v1/comunicacao';
/** Pausa entre consultas ao Diário (educação com a API pública). */
const ENTRE_MS = (EM_TESTE && Number(process.env.DJEN_ENTRE_MS)) || 1500;
const pausa = (ms = ENTRE_MS): Promise<void> => new Promise((r) => setTimeout(r, ms));

export interface IntimacaoNormalizada {
  djen_id: string;
  data: string | null;
  tribunal: string | null;
  orgao: string | null;
  processo: string | null;
  classe: string | null;
  tipo: string | null;
  teor: string | null;
  link: string | null;
  /** impressão digital do texto INTEIRO (o banco guarda só o começo). Só existe em memória: não vai pro banco. */
  teor_hash?: string | null;
}

function campo(it: any, ...nomes: string[]): any {
  for (const n of nomes) {
    if (it?.[n] !== undefined && it?.[n] !== null && it?.[n] !== '') return it[n];
  }
  return null;
}

/** Consulta o DJEN por OAB. Lança erro em falha de rede/HTTP (quem chama decide). */
/** Só guarda link http(s): um javascript:/data: viraria script no clique do advogado. */
function linkSeguro(v: string | null): string | null {
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function consultarDJEN(
  oab: string,
  uf: string,
  desdeISO: string,
  ateISO: string,
  maxPaginas = 5,
): Promise<IntimacaoNormalizada[]> {
  // Pagina até 5 páginas (500 comunicações por janela): advogado de alto
  // volume não pode perder intimação por corte na página 1.
  const brutos: any[] = [];
  for (let pagina = 1; pagina <= maxPaginas; pagina++) {
    const url =
      `${BASE}?numeroOab=${encodeURIComponent(oab)}&ufOab=${encodeURIComponent(uf)}` +
      `&dataDisponibilizacaoInicio=${desdeISO}&dataDisponibilizacaoFim=${ateISO}` +
      `&itensPorPagina=100&pagina=${pagina}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`DJEN HTTP ${res.status}`);
    const body: any = await res.json();
    const items: any[] = Array.isArray(body?.items) ? body.items : Array.isArray(body) ? body : [];
    brutos.push(...items);
    if (items.length < 100) break; // página incompleta = acabou
    await new Promise((r) => setTimeout(r, 600));
  }
  return brutos
    .map((it): IntimacaoNormalizada | null => {
      const id = campo(it, 'id', 'hash', 'codigo');
      if (id == null) return null;
      // teor: texto pode vir com HTML — remove tags pro CRM mostrar limpo
      // (sem caractere nulo nem "meio caractere" no corte: o banco recusaria o lote inteiro por causa de um)
      const bruto = String(campo(it, 'texto', 'teor', 'conteudo') ?? '');
      const inteiro = bruto.replace(/<[^>]+>/g, ' ').replace(/\u0000/g, ' ').replace(/\s+/g, ' ').trim();
      const cortado = inteiro.slice(0, TEOR_MAX);
      const teor = (typeof (cortado as any).toWellFormed === 'function' ? (cortado as any).toWellFormed() : cortado) || null;
      const teor_hash = inteiro ? createHash('sha1').update(inteiro).digest('hex') : null;
      const dataRaw = String(campo(it, 'data_disponibilizacao', 'dataDisponibilizacao', 'data') ?? '');
      const data = /^\d{4}-\d{2}-\d{2}/.test(dataRaw) ? dataRaw.slice(0, 10) : null;
      return {
        djen_id: String(id),
        data,
        tribunal: campo(it, 'siglaTribunal', 'sigla_tribunal', 'tribunal'),
        orgao: campo(it, 'nomeOrgao', 'nome_orgao', 'orgao'),
        processo: campo(it, 'numeroprocessocommascara', 'numero_processo', 'numeroProcesso', 'processo'),
        classe: campo(it, 'nomeClasse', 'nomeclasse', 'classe'),
        tipo: campo(it, 'tipoComunicacao', 'tipo_comunicacao', 'tipoDocumento', 'tipodocumento', 'tipo'),
        teor,
        link: linkSeguro(campo(it, 'link', 'url')),
        teor_hash,
      };
    })
    .filter((x): x is IntimacaoNormalizada => x !== null);
}

// ---------- "Não é meu": processos que o escritório mandou ignorar ----------
const soDig = (v: unknown): string => String(v ?? '').replace(/\D/g, '');

/** A migração da página de Intimações (coluna `ignorada`) já rodou? Cache de 10 min. */
let colIgnorada: { ok: boolean; em: number } | null = null;
export async function temColunaIgnorada(): Promise<boolean> {
  if (colIgnorada && Date.now() - colIgnorada.em < 10 * 60_000) return colIgnorada.ok;
  const { error } = await db.from('crm_intimacoes').select('ignorada').limit(1);
  colIgnorada = { ok: !error, em: Date.now() };
  return colIgnorada.ok;
}

/** Dígitos dos processos ignorados do escritório (vazio se a tabela não existe). */
export async function processosIgnorados(tenantId: string): Promise<Set<string>> {
  const { data, error } = await db
    .from('crm_processos_ignorados')
    .select('processo_digitos')
    .eq('tenant_id', tenantId)
    .limit(5000);
  if (error) return new Set();
  return new Set((data ?? []).map((r: any) => String(r.processo_digitos)));
}

// ---------- Mais de uma OAB por escritório ----------
// A OAB principal continua em tenants.oab_numero/oab_uf (é ela que liga o radar). As outras ficam em
// crm_oabs: outro advogado do escritório ou a inscrição suplementar em outro estado. Cada publicação
// guarda em `oabs` TODAS as OABs do escritório que a encontraram (uma publicação costuma citar mais de
// um advogado do mesmo escritório), no formato "12345/AL".
// Limite de OABs ADICIONAIS por escritório (3 no total, com a principal). Começa baixo de propósito: cada OAB é
// mais uma consulta ao Diário a cada varredura. Aumentar é só mudar este número.
export const MAX_OABS_EXTRAS = 2;
export const UFS_OAB = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];

export interface OabExtra {
  id: string;
  numero: string;
  uf: string;
  nome: string | null;
  sincronizada_em: string | null;
  created_at?: string | null;
}

/** "12345/AL" — só dígitos e duas letras, então serve direto em filtro e em literal de array. */
export function refOab(numero: unknown, uf: unknown): string {
  return `${soDig(numero)}/${String(uf ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2)}`;
}
export const refOabValida = (v: unknown): v is string => typeof v === 'string' && /^\d{2,8}\/[A-Z]{2}$/.test(v);

/**
 * A migração das OABs adicionais (tabela crm_oabs + coluna crm_intimacoes.oabs) já rodou?
 * 'sim' fica guardado pra sempre (migração não se desfaz). 'nao' = o banco disse com todas as letras que
 * a tabela/coluna não existe (guardado por 30 s). 'incerto' = o banco não respondeu: não se guarda, e
 * nenhuma rota que APAGA publicações segue adiante nesse estado.
 */
const FALTA_NO_BANCO = ['PGRST205', 'PGRST204', '42P01', '42703'];
let cacheOabs: { ok: boolean; em: number } | null = null;
export async function estadoOabs(): Promise<'sim' | 'nao' | 'incerto'> {
  if (cacheOabs?.ok) return 'sim';
  if (cacheOabs && Date.now() - cacheOabs.em < 30_000) return 'nao';
  const [a, b] = await Promise.all([
    db.from('crm_oabs').select('id').limit(1),
    db.from('crm_intimacoes').select('oabs').limit(1),
  ]);
  if (!a.error && !b.error) {
    cacheOabs = { ok: true, em: Date.now() };
    return 'sim';
  }
  const falta = (e: any): boolean => !!e && FALTA_NO_BANCO.includes(String(e.code));
  if ((a.error && !falta(a.error)) || (b.error && !falta(b.error))) return 'incerto';
  cacheOabs = { ok: false, em: Date.now() };
  return 'nao';
}
export async function temOabsExtras(): Promise<boolean> {
  return (await estadoOabs()) === 'sim';
}

/** OABs adicionais do escritório; `null` quando o banco não respondeu (quem chama decide o que fazer). */
export async function oabsExtrasEstrito(tenantId: string): Promise<OabExtra[] | null> {
  const { data, error } = await db
    .from('crm_oabs')
    .select('id, numero, uf, nome, sincronizada_em, created_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: true })
    .limit(MAX_OABS_EXTRAS * 2);
  if (error) return null;
  return ((data ?? []) as any[]).filter((o) => refOabValida(refOab(o.numero, o.uf)));
}

/** OABs adicionais do escritório (vazio se a migração não rodou ou o banco oscilou) — só pra LEITURA. */
export async function oabsExtras(tenantId: string): Promise<OabExtra[]> {
  if (!(await temOabsExtras())) return [];
  return (await oabsExtrasEstrito(tenantId)) ?? [];
}

// ---------- uma gravação por vez em cada escritório ----------
// Conferência automática, "Verificar agora", histórico, cadastro/remoção de OAB e troca da principal
// mexem nas mesmas publicações. Cada escritório tem uma fila: só um desses blocos roda por vez
// (o servidor é um processo só). A consulta ao Diário fica FORA da fila; só a gravação entra.
const filas = new Map<string, Promise<unknown>>();
export function naFilaDoEscritorio<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
  const antes = filas.get(tenantId) ?? Promise.resolve();
  // quem vem depois espera esta terminar — ou 2 minutos depois de ela COMEÇAR, pra um banco travado não
  // parar o radar do escritório
  let soltar: () => void = () => {};
  const estouro = new Promise<void>((r) => {
    soltar = r;
  });
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const rodar = (): Promise<T> => {
    relogio = setTimeout(soltar, 120_000);
    relogio.unref?.();
    return fn();
  };
  const minha = antes.then(rodar, rodar);
  const desligar = (): void => {
    if (relogio) clearTimeout(relogio);
  };
  minha.then(desligar, desligar);
  const livre = Promise.race([minha.then(() => undefined, () => undefined), estouro]);
  filas.set(tenantId, livre);
  livre.then(() => {
    if (filas.get(tenantId) === livre) filas.delete(tenantId);
  });
  return minha;
}

/** OABs (escritório|ref) já conferidas com sucesso desde que o servidor subiu. */
const jaConferidas = new Set<string>();
/** Publicação nova à espera do aviso único do escritório (com o que já se sabe dela, caso a releitura falhe). */
type NovaPraAvisar = LinhaAviso & { id: string };
/** As publicações de uma OAB (ou de todas do escritório) saíram: a próxima busca dela volta a ser "a primeira". */
export function esquecerConferidas(tenantId: string, ref?: string): void {
  if (ref) jaConferidas.delete(`${tenantId}|${ref}`);
  else for (const k of [...jaConferidas]) if (k.startsWith(tenantId + '|')) jaConferidas.delete(k);
}

/**
 * Publicações sem marca nenhuma só existem da OAB principal (de antes da migração, ou gravadas enquanto o
 * servidor ainda não tinha visto a coluna nova): ganham a marca dela ANTES de qualquer outra OAB mexer.
 * Devolve false se o banco recusou (quem chama não segue: sem isso a publicação viraria "só da outra OAB").
 */
async function marcarAntigasDaPrincipal(tenantId: string): Promise<boolean> {
  const { data: tn, error: eT } = await db.from('tenants').select('oab_numero, oab_uf').eq('id', tenantId).maybeSingle();
  if (eT) return false;
  const refP = refOab(tn?.oab_numero, tn?.oab_uf);
  if (!refOabValida(refP)) return true;
  const { error } = await db.from('crm_intimacoes').update({ oabs: [refP] }).eq('tenant_id', tenantId).is('oabs', null);
  return !error;
}

/**
 * A OAB que acabou de ser consultada AINDA é deste escritório? (ela pode ter sido removida, ou a principal
 * trocada, enquanto o Diário respondia). `null` = o banco não respondeu: na dúvida, não grava nada.
 */
async function oabValeAgora(tenantId: string, numero: string, uf: string, extraId?: string | null): Promise<boolean | null> {
  const { data: tn, error } = await db.from('tenants').select('oab_numero, oab_uf').eq('id', tenantId).maybeSingle();
  if (error) return null;
  if (!tn?.oab_numero) return false; // radar desligado: nada é gravado, nem de adicional que tenha sobrado
  const ehPrincipal = soDig(tn.oab_numero) === numero && String(tn.oab_uf ?? '').toUpperCase() === uf;
  if (!extraId) return ehPrincipal;
  if (ehPrincipal) return true; // a adicional foi promovida a principal no meio do caminho: continua valendo
  const { data: o, error: eO } = await db.from('crm_oabs').select('id').eq('id', extraId).eq('tenant_id', tenantId).maybeSingle();
  if (eO) return null;
  return !!o;
}

/**
 * Acrescenta `ref` nas publicações (por djen_id) que já estavam no banco sem ela: a mesma publicação
 * achada por duas OABs do escritório fica marcada com as duas. Devolve false se o banco recusou.
 * (Chamar sempre de dentro da fila do escritório.)
 */
async function marcarOab(tenantId: string, djenIds: string[], ref: string): Promise<boolean> {
  try {
    for (let i = 0; i < djenIds.length; i += 150) {
      const { data, error } = await db
        .from('crm_intimacoes')
        .select('id, oabs')
        .eq('tenant_id', tenantId)
        .in('djen_id', djenIds.slice(i, i + 150));
      if (error) return false;
      // agrupa por conteúdo atual: poucas combinações, poucas gravações
      const grupos = new Map<string, { atual: string[]; ids: string[] }>();
      for (const r of (data ?? []) as any[]) {
        const atual: string[] = Array.isArray(r.oabs) ? r.oabs.filter(refOabValida) : [];
        if (atual.includes(ref)) continue;
        const k = atual.join(',');
        if (!grupos.has(k)) grupos.set(k, { atual, ids: [] });
        grupos.get(k)!.ids.push(String(r.id));
      }
      for (const g of grupos.values()) {
        const { error: eU } = await db
          .from('crm_intimacoes')
          .update({ oabs: [...g.atual, ref] })
          .eq('tenant_id', tenantId)
          .in('id', g.ids);
        if (eU) return false;
      }
    }
    return true;
  } catch (err) {
    logger.warn({ err, tenant: tenantId }, 'Falha ao marcar a OAB nas publicações já gravadas');
    return false;
  }
}

/**
 * Tira `ref` das publicações do escritório: as que só ela encontrou são apagadas; as que outra OAB do
 * escritório também encontrou continuam, sem a marca. `comSemMarca` apaga também as antigas sem marca
 * nenhuma (só existem da OAB principal, de antes da migração). Devolve false se algo falhou.
 * Esta versão é pra quem JÁ está dentro da fila do escritório; de fora, use removerPublicacoesDaOab.
 */
export async function removerPublicacoesDaOabNaFila(tenantId: string, ref: string, comSemMarca = false): Promise<boolean> {
  if (!refOabValida(ref)) return false;
  esquecerConferidas(tenantId, ref);
  let acabou = false;
  for (let volta = 0; volta < 400 && !acabou; volta++) {
    const { data, error } = await db
      .from('crm_intimacoes')
      .select('id, oabs')
      .eq('tenant_id', tenantId)
      .contains('oabs', [ref])
      .order('id')
      .limit(500);
    if (error) return false;
    const linhas = (data ?? []) as any[];
    if (!linhas.length) {
      acabou = true;
      break;
    }
    const exclusivas: string[] = [];
    const grupos = new Map<string, { resto: string[]; ids: string[] }>();
    for (const r of linhas) {
      const resto: string[] = (Array.isArray(r.oabs) ? r.oabs : []).filter((x: unknown) => refOabValida(x) && x !== ref);
      if (!resto.length) exclusivas.push(String(r.id));
      else {
        const k = resto.join(',');
        if (!grupos.has(k)) grupos.set(k, { resto, ids: [] });
        grupos.get(k)!.ids.push(String(r.id));
      }
    }
    // lotes de 150 ids: lista maior que isso não cabe no endereço da chamada ao banco
    for (const g of grupos.values()) {
      for (let i = 0; i < g.ids.length; i += 150) {
        const { error: eU } = await db.from('crm_intimacoes').update({ oabs: g.resto }).eq('tenant_id', tenantId).in('id', g.ids.slice(i, i + 150));
        if (eU) return false; // não fica rodando em círculo se o banco está recusando
      }
    }
    for (let i = 0; i < exclusivas.length; i += 150) {
      const { error: eD } = await db.from('crm_intimacoes').delete().eq('tenant_id', tenantId).in('id', exclusivas.slice(i, i + 150));
      if (eD) return false;
    }
  }
  if (!acabou) return false; // ainda sobrou publicação com a marca: quem chamou avisa em vez de dizer que deu certo
  if (comSemMarca) {
    const { error } = await db.from('crm_intimacoes').delete().eq('tenant_id', tenantId).is('oabs', null);
    if (error) return false;
  }
  return true;
}
export function removerPublicacoesDaOab(tenantId: string, ref: string, comSemMarca = false): Promise<boolean> {
  return naFilaDoEscritorio(tenantId, () => removerPublicacoesDaOabNaFila(tenantId, ref, comSemMarca));
}

/**
 * Impressão digital do texto INTEIRO das comunicações longas vistas neste processo, por escritório+registro.
 * O banco guarda só o começo do texto; como cada conferência relê a janela dos últimos dias, a de uma
 * comunicação já gravada volta a ficar conhecida a cada ciclo. Sem ela, texto cortado nunca é dado como igual.
 */
const hashesVistos = new Map<string, string>();
function lembrarHashes(tenantId: string, itens: IntimacaoNormalizada[]): void {
  if (hashesVistos.size > 50_000) hashesVistos.clear(); // teto de memória (recomeça; no máximo deixa de juntar uma repetida)
  for (const i of itens) {
    if (i.teor_hash && String(i.teor ?? '').length >= TEOR_MAX) hashesVistos.set(`${tenantId}|${i.djen_id}`, i.teor_hash);
  }
}

/**
 * Tira do lote as comunicações que são "a mesma" de outra (mesmo tribunal, órgão, tipo, processo, data e texto
 * completo idêntico — o Diário às vezes publica duas vezes, com números de registro diferentes). Devolve o que
 * gravar e os djen_id das que JÁ ESTÃO no banco e correspondem às descartadas (pra ganharem a marca desta OAB).
 * Na dúvida (banco não respondeu, texto cortado sem impressão digital), não descarta nada: no máximo fica uma
 * linha repetida, nunca uma a menos. Cada descarte fica registrado no log. (Chamar de dentro da fila do escritório.)
 */
async function separarRepetidas(
  tenantId: string,
  itens: IntimacaoNormalizada[],
): Promise<{ gravar: IntimacaoNormalizada[]; jaNoBanco: string[] }> {
  lembrarHashes(tenantId, itens);
  // 1) dentro do próprio lote: fica a primeira
  const doLote = new Map<string, string>();
  const semRepetir: IntimacaoNormalizada[] = [];
  for (const i of itens) {
    const k = chaveMesmaComunicacao(i);
    if (k) {
      const ja = doLote.get(k);
      if (ja && ja !== i.djen_id) {
        logger.info({ tenant: tenantId, descartada: i.djen_id, igualA: ja, processo: i.processo, data: i.data }, 'Intimação repetida pelo Diário (mesmo conteúdo, outro registro): não gravada');
        continue;
      }
      doLote.set(k, i.djen_id);
    }
    semRepetir.push(i);
  }
  // 2) contra o que já está gravado (mesmos processos, mesmas datas)
  const comChave = semRepetir.filter((i) => chaveMesmaComunicacao(i));
  if (!comChave.length) return { gravar: semRepetir, jaNoBanco: [] };
  const procs = [...new Set(comChave.map((i) => String(i.processo)))];
  const datas = comChave.map((i) => String(i.data)).sort();
  const noBanco = new Map<string, string>();
  for (let a = 0; a < procs.length; a += 100) {
    const { data, error } = await db
      .from('crm_intimacoes')
      .select('djen_id, data, tribunal, orgao, tipo, processo, teor')
      .eq('tenant_id', tenantId)
      .in('processo', procs.slice(a, a + 100))
      .gte('data', datas[0])
      .lte('data', datas[datas.length - 1])
      .order('created_at', { ascending: true })
      .limit(1000);
    if (error) return { gravar: semRepetir, jaNoBanco: [] };
    for (const r of (data ?? []) as any[]) {
      // texto gravado cortado: só vale se a impressão digital do inteiro for conhecida (vista neste processo)
      const k = chaveMesmaComunicacao({ ...r, teor_hash: hashesVistos.get(`${tenantId}|${r.djen_id}`) ?? null });
      if (k && !noBanco.has(k)) noBanco.set(k, String(r.djen_id));
    }
  }
  const gravar: IntimacaoNormalizada[] = [];
  const jaNoBanco: string[] = [];
  for (const i of semRepetir) {
    const k = chaveMesmaComunicacao(i);
    const igual = k ? noBanco.get(k) : undefined;
    if (igual && igual !== i.djen_id) {
      logger.info({ tenant: tenantId, descartada: i.djen_id, igualA: igual, processo: i.processo, data: i.data }, 'Intimação repetida pelo Diário (igual a uma já gravada): não gravada');
      jaNoBanco.push(igual);
    } else gravar.push(i);
  }
  return { gravar, jaNoBanco };
}

/** Monta as linhas pro banco: marca ignoradas e, no histórico, já tratadas. */
async function montarLinhas(
  tenantId: string,
  itens: IntimacaoNormalizada[],
  opts: { historicoAntesDe?: string; ref?: string | null } = {},
): Promise<Record<string, unknown>[]> {
  const comIgn = await temColunaIgnorada();
  const ign = comIgn ? await processosIgnorados(tenantId) : new Set<string>();
  return itens.map((i) => {
    const { teor_hash: _soMemoria, ...campos } = i;
    const l: Record<string, unknown> = { tenant_id: tenantId, ...campos };
    if (opts.ref) l.oabs = [opts.ref];
    if (comIgn) l.ignorada = ign.has(soDig(i.processo));
    // Histórico antigo (importação de 1 ano) entra como já tratado: prazo
    // de publicação com mais de 30 dias já correu — não pode virar uma
    // enxurrada de "sem destino" no dia da migração.
    // (todas as linhas com as mesmas colunas: no upsert em lote, coluna
    // ausente numa linha viraria NULL e quebraria o NOT NULL)
    if (comIgn) {
      const antigo = !!(opts.historicoAntesDe && i.data && i.data < opts.historicoAntesDe);
      l.tratada = antigo;
      l.lida = antigo;
    }
    return l;
  });
}

function diasAtras(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

/**
 * Sincroniza as intimações de UMA OAB do escritório: a principal (sem `extra`) ou uma adicional.
 * Retorna quantas NOVAS entraram, -1 em erro do Diário, -2 em erro do banco. Push só depois da
 * primeira sincronização daquela OAB (senão o lote inicial viraria uma rajada de notificações).
 * `rotular`: o escritório tem mais de uma OAB — o aviso diz de qual é.
 */
export async function sincronizarIntimacoes(
  tenant: {
    id: string;
    oab_numero?: string | null;
    oab_uf?: string | null;
    nome_escritorio?: string | null;
  },
  extra?: OabExtra | null,
  rotular = false,
  coletar?: NovaPraAvisar[],
): Promise<number> {
  const oab = String((extra ? extra.numero : tenant.oab_numero) ?? '').replace(/\D/g, '');
  const uf = String((extra ? extra.uf : tenant.oab_uf) ?? '').toUpperCase();
  if (!oab || !/^[A-Z]{2}$/.test(uf)) return -1;
  const comOabs = await temOabsExtras();
  const ref = comOabs ? refOab(oab, uf) : null;
  if (extra && !ref) return -1; // OAB adicional só existe depois da migração

  // Primeira busca desta OAB = carga inicial (30 dias, sem aviso). Pra principal, "primeira" é não ter
  // nenhuma publicação dela E ainda não ter sido conferida desde que o servidor subiu: OAB que publica
  // pouco não pode ficar pra sempre em "primeira busca" e perder o aviso da 1ª publicação de verdade.
  const chave = `${tenant.id}|${oab}/${uf}`;
  let semNada = false;
  let primeiraSync: boolean;
  if (extra) primeiraSync = !extra.sincronizada_em;
  else {
    let qc = db.from('crm_intimacoes').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id);
    if (ref) qc = qc.contains('oabs', [ref]);
    const { count } = await qc;
    semNada = (count ?? 0) === 0;
    primeiraSync = semNada && !jaConferidas.has(chave);
  }

  // primeira vez (ou OAB ainda sem nenhuma publicação) pega 30 dias; depois, janela de 7 (cobre indisponibilidades)
  const desde = primeiraSync || semNada ? diasAtras(30) : diasAtras(7);
  const ate = new Date().toISOString().slice(0, 10);

  let itens: IntimacaoNormalizada[];
  try {
    itens = await consultarDJEN(oab, uf, desde, ate);
  } catch (err) {
    logger.warn({ err, tenant: tenant.id }, 'DJEN indisponível nesta consulta (tenta no próximo ciclo)');
    return -1;
  }

  // Daqui pra baixo é gravação: entra na fila do escritório (uma por vez).
  const res = await naFilaDoEscritorio(tenant.id, async (): Promise<{ n: number; novas?: any[] }> => {
    // a OAB saiu do escritório enquanto o Diário respondia (removida, ou a principal foi trocada)? não grava nada
    const vale = await oabValeAgora(tenant.id, oab, uf, extra?.id);
    if (vale === false) return { n: 0 };
    if (vale === null) return { n: -2 };
    // publicações antigas da principal, sem marca: ganham a dela antes de qualquer OAB mexer nelas
    if (ref && !(await marcarAntigasDaPrincipal(tenant.id))) return { n: -2 };
    // As publicações da principal podem ter saído (radar desligado e religado, OAB trocada e destrocada)
    // enquanto o Diário respondia. Se agora ela está "do zero" e esta consulta não foi a de 30 dias, não
    // grava: a busca completa que a própria troca dispara faz a carga certa, sem aviso de "novas".
    if (!extra && !primeiraSync) {
      let qc2 = db.from('crm_intimacoes').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id);
      if (ref) qc2 = qc2.contains('oabs', [ref]);
      const { count: agora, error: eC } = await qc2;
      if (eC) return { n: -2 };
      if ((agora ?? 0) === 0 && !jaConferidas.has(chave)) return { n: 0 };
    }
    let inseridas: any[] = [];
    if (itens.length) {
      // a mesma comunicação publicada duas vezes pelo Diário entra uma vez só
      const { gravar, jaNoBanco } = await separarRepetidas(tenant.id, itens);
      if (gravar.length) {
        const linhas = await montarLinhas(tenant.id, gravar, { ref });
        const up = await db
          .from('crm_intimacoes')
          .upsert(linhas, { onConflict: 'tenant_id,djen_id', ignoreDuplicates: true })
          .select('id, djen_id, processo, tribunal');
        if (up.error) {
          logger.warn({ error: up.error, tenant: tenant.id }, 'Falha ao gravar intimações (migração pendente?)');
          return { n: -2 };
        }
        inseridas = up.data ?? [];
      }
      // as que já estavam no banco (achadas antes por outra OAB do escritório, ou iguais a uma já gravada)
      // ganham a marca desta
      if (ref) {
        const novasIds = new Set(inseridas.map((x: any) => String(x.djen_id)));
        const jaTinha = [...new Set(gravar.map((x) => x.djen_id).filter((id) => !novasIds.has(id)).concat(jaNoBanco))];
        if (jaTinha.length && !(await marcarOab(tenant.id, jaTinha, ref))) return { n: -2 };
      }
    }
    if (extra) {
      await db.from('crm_oabs').update({ sincronizada_em: new Date().toISOString() }).eq('id', extra.id).eq('tenant_id', tenant.id);
    }
    jaConferidas.add(chave);
    return { n: inseridas.length, novas: inseridas };
  });
  if (res.n <= 0) return res.n;

  // processo marcado "não é meu" entra no banco (dá pra desfazer), mas não avisa ninguém
  const ign = (await temColunaIgnorada()) ? await processosIgnorados(tenant.id) : new Set<string>();
  const valem = (res.novas ?? []).filter((x: any) => !ign.has(soDig(x.processo)));
  const novas = valem.length;

  if (novas > 0 && !primeiraSync) {
    // Quem confere o escritório inteiro junta as novas de todas as OABs e manda UM aviso no fim
    // (sincronizarEscritorio). Chamada avulsa, de uma OAB só, avisa aqui mesmo.
    if (coletar) coletar.push(...valem.map((x: any) => ({ id: String(x.id), tribunal: x.tribunal ?? null, processo: x.processo ?? null, oabs: ref ? [ref] : [] })));
    else {
      const oabsAviso: OabNome[] = ref ? [{ ref, nome: extra?.nome ?? null }] : [];
      const { titulo, corpo } = textoAvisoNovas(valem.map((x: any) => ({ tribunal: x.tribunal, processo: x.processo, oabs: ref ? [ref] : [] })), novas, rotular && ref ? [...oabsAviso, { ref: '', nome: null }] : oabsAviso);
      enviarPushTenant(tenant.id, 'intimacao', titulo, corpo).catch(() => {});
    }
  }
  return novas;
}

/** Nome que o escritório deu à OAB principal (coluna opcional: se não existir ou o banco oscilar, fica sem nome). */
export async function nomeDaPrincipal(tenantId: string): Promise<string | null> {
  const { data, error } = await db.from('tenants').select('oab_nome').eq('id', tenantId).maybeSingle();
  if (error) return null;
  const n = String((data as any)?.oab_nome ?? '').trim();
  return n || null;
}

/**
 * UM aviso pelas publicações novas do escritório nesta conferência, dizendo em nome de quem cada uma está.
 * A publicação que cita dois advogados do escritório conta uma vez só. Nunca lança nem segura quem chamou:
 * o envio ao celular segue em segundo plano (um aparelho lento não pode parar o radar).
 */
async function avisarNovasDoEscritorio(
  tenant: { id: string; oab_numero?: string | null; oab_uf?: string | null },
  novas: NovaPraAvisar[],
  extras: OabExtra[],
): Promise<void> {
  try {
    const porId = new Map<string, NovaPraAvisar>();
    for (const n of novas) if (!porId.has(n.id)) porId.set(n.id, n);
    if (!porId.size) return;
    let linhas: LinhaAviso[] = [...porId.values()];
    let total = porId.size;
    // depois da migração, relê do banco: a esta altura cada publicação já tem a marca de TODAS as OABs que a
    // encontraram. Se a releitura falhar, vale o que foi coletado (o aviso sai do mesmo jeito).
    if (await temOabsExtras()) {
      const { data, error } = await db
        .from('crm_intimacoes')
        .select('id, processo, tribunal, oabs')
        .eq('tenant_id', tenant.id)
        .in('id', [...porId.keys()].slice(0, 150))
        .order('data', { ascending: false });
      if (!error) {
        // publicação que saiu no meio do caminho (OAB removida, radar desligado) não é anunciada
        if (porId.size <= 150) total = (data ?? []).length;
        linhas = (data ?? []) as any[];
        if (!linhas.length) return;
      }
    }
    const oabs: OabNome[] = [{ ref: refOab(tenant.oab_numero, tenant.oab_uf), nome: extras.length ? await nomeDaPrincipal(tenant.id) : null }].concat(
      extras.map((e) => ({ ref: refOab(e.numero, e.uf), nome: e.nome ?? null })),
    );
    const { titulo, corpo } = textoAvisoNovas(linhas, total, oabs);
    enviarPushTenant(tenant.id, 'intimacao', titulo, corpo).catch(() => {});
  } catch (err) {
    logger.warn({ err, tenant: tenant.id }, 'Falha ao avisar das publicações novas (seguindo normalmente)');
  }
}

/**
 * Sincroniza a principal e todas as adicionais do escritório. `principal` é o resultado da OAB principal
 * (>= 0 novas, -1 Diário fora do ar, -2 banco); `novas` soma todas; `falharam` lista as adicionais que
 * não responderam (ou "?" quando nem a lista delas veio).
 */
export async function sincronizarEscritorio(tenant: {
  id: string;
  oab_numero?: string | null;
  oab_uf?: string | null;
  nome_escritorio?: string | null;
}): Promise<{ novas: number; principal: number; falharam: string[] }> {
  const comOabs = await temOabsExtras();
  const extras = comOabs ? await oabsExtrasEstrito(tenant.id) : [];
  const falharam: string[] = [];
  let novas = 0;
  const paraAvisar: NovaPraAvisar[] = []; // as novas de todas as OABs: um aviso só, no fim
  let principal = -1;
  try {
    principal = await sincronizarIntimacoes(tenant, null, (extras ?? []).length > 0, paraAvisar);
    if (principal > 0) novas += principal;
    if (!extras) falharam.push('?');
    for (const e of extras ?? []) {
      await pausa();
      const n = await sincronizarIntimacoes(tenant, e, true, paraAvisar);
      if (n < 0) falharam.push(refOab(e.numero, e.uf));
      else novas += n;
    }
  } finally {
    // o que já entrou é avisado mesmo que uma das OABs tenha dado erro no meio
    if (paraAvisar.length) await avisarNovasDoEscritorio(tenant, paraAvisar, extras ?? []);
  }
  return { novas, principal, falharam };
}

// ---------- Importação do histórico (1 a 36 meses, o escritório escolhe) — pra migrar de uma vez ----------
export interface StatusHistorico {
  rodando: boolean;
  /** quantas OABs entram na busca (1 = só a principal) */
  oabs: number;
  janelas: number;
  feitas: number;
  novas: number;
  falhas: number;
  inicio: string;
  fim?: string;
}
const historicos = new Map<string, StatusHistorico>();

export function statusHistorico(tenantId: string): StatusHistorico | null {
  return historicos.get(tenantId) ?? null;
}

/**
 * Busca as publicações da OAB nos últimos `meses` em janelas de 30 dias
 * (o DJEN responde melhor em janelas curtas). Sem push: é carga de
 * migração. Publicações com mais de 30 dias entram como já tratadas.
 * Roda em background; acompanhe por statusHistorico().
 */
export function iniciarHistorico(
  tenant: { id: string; oab_numero?: string | null; oab_uf?: string | null },
  meses = 12,
  extras: { id?: string | null; numero: string; uf: string }[] = [],
  comMarca = false,
): StatusHistorico | null {
  const atual = historicos.get(tenant.id);
  if (atual?.rodando) return atual;
  const oab = soDig(tenant.oab_numero);
  const uf = String(tenant.oab_uf ?? '').toUpperCase();
  if (!oab || !/^[A-Z]{2}$/.test(uf)) return null;
  // a principal e, se houver, as adicionais: cada uma percorre o período inteiro
  const lista: { oab: string; uf: string; id: string | null }[] = [{ oab, uf, id: null as string | null }].concat(
    extras
      .map((e) => ({ oab: soDig(e.numero), uf: String(e.uf ?? '').toUpperCase(), id: e.id ? String(e.id) : null }))
      .filter((e) => e.oab && /^[A-Z]{2}$/.test(e.uf) && !!e.id)
      .slice(0, MAX_OABS_EXTRAS),
  );
  const porOab = Math.max(1, Math.min(37, Math.ceil((meses * 30.5) / 30)));
  const janelas = porOab * lista.length;
  const st: StatusHistorico = { rodando: true, oabs: lista.length, janelas, feitas: 0, novas: 0, falhas: 0, inicio: new Date().toISOString() };
  historicos.set(tenant.id, st);
  const corteTratadas = diasAtras(30);
  (async () => {
    for (const o of lista) {
      const ref = comMarca ? refOab(o.oab, o.uf) : null;
      let saiu = false; // a OAB deixou de ser do escritório no meio da busca: pula o resto dela
      for (let j = 0; j < porOab; j++) {
        if (saiu) {
          st.feitas++;
          continue;
        }
        const ate = diasAtras(j * 30);
        const desde = diasAtras(j * 30 + 29);
        try {
          const itens = await consultarDJEN(o.oab, o.uf, desde, ate, 10);
          if (itens.length) {
            const r = await naFilaDoEscritorio(tenant.id, async (): Promise<number> => {
              const vale = await oabValeAgora(tenant.id, o.oab, o.uf, o.id);
              if (vale === false) return -9;
              if (vale === null) return -1;
              if (ref && !(await marcarAntigasDaPrincipal(tenant.id))) return -1;
              const { gravar, jaNoBanco } = await separarRepetidas(tenant.id, itens);
              let data: any[] = [];
              if (gravar.length) {
                const linhas = await montarLinhas(tenant.id, gravar, { historicoAntesDe: corteTratadas, ref });
                const up = await db
                  .from('crm_intimacoes')
                  .upsert(linhas, { onConflict: 'tenant_id,djen_id', ignoreDuplicates: true })
                  .select('id, djen_id');
                if (up.error) return -1;
                data = up.data ?? [];
              }
              if (ref) {
                const novasIds = new Set(data.map((x: any) => String(x.djen_id)));
                const jaTinha = [...new Set(gravar.map((x) => x.djen_id).filter((id) => !novasIds.has(id)).concat(jaNoBanco))];
                if (jaTinha.length && !(await marcarOab(tenant.id, jaTinha, ref))) return -1;
              }
              return data.length;
            });
            if (r === -9) saiu = true;
            else if (r < 0) st.falhas++;
            else st.novas += r;
          }
        } catch (err) {
          st.falhas++;
          logger.warn({ err, tenant: tenant.id, desde, ate }, 'Histórico DJEN: janela falhou (segue nas próximas)');
        }
        st.feitas++;
        await pausa(); // educação com a API pública
      }
    }
    st.rodando = false;
    st.fim = new Date().toISOString();
    logger.info({ tenant: tenant.id, novas: st.novas, falhas: st.falhas }, 'Histórico de intimações importado');
  })().catch((err) => {
    st.rodando = false;
    st.falhas++;
    st.fim = new Date().toISOString();
    logger.error({ err, tenant: tenant.id }, 'Falha no histórico de intimações');
  });
  return st;
}

let rodando = false;

/** Varre todos os escritórios com OAB cadastrada (chamado pelo ciclo e pelo admin). */
export async function rodarIntimacoes(): Promise<void> {
  if (rodando) return;
  rodando = true;
  try {
    const { data: tenants, error } = await db
      .from('tenants')
      .select('id, nome_escritorio, oab_numero, oab_uf')
      .not('oab_numero', 'is', null)
      .limit(300);
    if (error) {
      logger.warn({ error }, 'Intimações: coluna oab_numero ausente? (migração pendente)');
      return;
    }
    for (const t of tenants ?? []) {
      if (!t.oab_numero) continue;
      try {
        await sincronizarEscritorio(t);
      } catch (err) {
        // um escritório com erro não pode deixar os outros sem a conferência do dia
        logger.error({ err, tenant: t.id }, 'Falha ao conferir as intimações de um escritório (seguindo pros próximos)');
      }
      await pausa(); // educação com a API pública
    }
  } finally {
    rodando = false;
  }
}

/** Liga o ciclo: primeira varredura 5min após o boot, depois a cada 12h. */
/**
 * Cobrador de pendências: publicações dos últimos 7 dias que ninguém
 * tratou (nem viraram demanda, nem foram marcadas "ciente") geram um
 * push de cobrança — a rede de segurança contra o cansaço. Nunca lança.
 */
export async function cobrarPendentes(): Promise<void> {
  try {
    const { data: tenants } = await db
      .from('tenants')
      .select('id, oab_numero')
      .not('oab_numero', 'is', null);
    const corte = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
    for (const t of tenants ?? []) {
      if (!String(t.oab_numero ?? '').trim()) continue;
      let qp = db
        .from('crm_intimacoes')
        .select('id')
        .eq('tenant_id', t.id)
        .eq('tratada', false)
        .gte('data', corte);
      if (await temColunaIgnorada()) qp = qp.eq('ignorada', false);
      const { data: pend, error } = await qp.limit(50);
      if (error) return; // migração do tratamento ainda não rodou — sai em silêncio
      const n = (pend ?? []).length;
      if (!n) continue;
      await enviarPushTenant(
        t.id,
        'intimacao',
        '⚖️ Publicações aguardando tratamento',
        `${n} publicação(ões) dos últimos dias sem demanda nem "ciente" — abra Casos ▸ Intimações e dê o destino de cada uma.`,
      );
    }
  } catch (err) {
    logger.warn({ err }, 'Falha no cobrador de publicações pendentes (seguindo normalmente)');
  }
}

/** Agenda uma tarefa diária num horário fixo de Brasília (hora:minuto). */
function agendarDiario(horaBRT: number, minuto: number, tarefa: () => Promise<unknown>): void {
  const proxima = (): number => {
    const agora = new Date();
    // Brasília = UTC-3 (sem horário de verão desde 2019)
    const alvo = new Date(agora);
    alvo.setUTCHours(horaBRT + 3, minuto, 0, 0);
    if (alvo.getTime() <= agora.getTime()) alvo.setUTCDate(alvo.getUTCDate() + 1);
    return alvo.getTime() - agora.getTime();
  };
  const marcar = (): void => {
    setTimeout(() => {
      tarefa().catch((err) => logger.error({ err }, 'Falha na tarefa diária de intimações'));
      marcar();
    }, proxima());
  };
  marcar();
}

export function iniciarIntimacoes(): void {
  // (DJEN_CICLO_MS só existe pros testes rodarem a varredura sem esperar horas)
  const cicloTeste = EM_TESTE ? Number(process.env.DJEN_CICLO_MS) || 0 : 0;
  if (cicloTeste >= 1000) {
    setInterval(() => {
      rodarIntimacoes().catch((err) => logger.error({ err }, 'Falha no ciclo de intimações'));
    }, cicloTeste);
    return;
  }
  setTimeout(() => {
    rodarIntimacoes().catch((err) => logger.error({ err }, 'Falha no ciclo de intimações'));
  }, 5 * 60 * 1000);
  setInterval(() => {
    rodarIntimacoes().catch((err) => logger.error({ err }, 'Falha no ciclo de intimações'));
  }, 12 * 60 * 60 * 1000);
  // O diário publica a edição de manhã e os concorrentes entregam o lote ~10h.
  // Varreduras fixas às 7h45 e 9h20 (Brasília) põem a publicação no celular
  // do advogado antes disso — na percepção diária, somos os primeiros.
  // Às 8h10, o cobrador lembra das publicações que ninguém tratou ainda.
  agendarDiario(7, 45, rodarIntimacoes);
  agendarDiario(8, 10, cobrarPendentes);
  agendarDiario(9, 20, rodarIntimacoes);
  logger.info('Radar de intimações (DJEN) ativado — ciclo de 12h + varreduras 7h45/9h20 + cobrador 8h10 BRT');
}
