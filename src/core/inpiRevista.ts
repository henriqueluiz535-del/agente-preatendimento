// ---------------------------------------------------------------------------
// Leitor da Revista da Propriedade Industrial (RPI) — seção de Marcas.
//
// O INPI publica a revista toda terça, de graça, em
// https://revistas.inpi.gov.br/rpi/ . A seção de marcas vem num zip
// (RM<número>.zip, ~9 MB) com um XML só (~50 MB, ~35 mil processos):
//
//   <revista numero="2919" data="15/12/2026">
//     <processo numero="946011230" data-deposito="24/11/2026">
//       <despachos><despacho codigo="IPAS009" nome="Publicação de pedido…">
//         <texto-complementar>…</texto-complementar>
//         <protocolo numero="…" data="…"><requerente nome-razao-social="…"/><procurador>…</procurador></protocolo>
//       </despacho></despachos>
//       <titulares><titular nome-razao-social="…" pais="BR" uf="SP"/></titulares>
//       <marca apresentacao="Mista" natureza="…"><nome>…</nome></marca>
//       <lista-classe-nice><classe-nice codigo="35">…</classe-nice></lista-classe-nice>
//       <procurador>…</procurador>
//     </processo>
//
// Este arquivo não fala com o banco: só baixa, abre e lê. O XML é lido em
// fluxo, processo por processo, sem carregar os 50 MB de uma vez. Formato
// conferido contra a revista real 2919 (15/12/2026).
// ---------------------------------------------------------------------------
import * as zlib from 'node:zlib';
import { createInflateRaw } from 'node:zlib';
import { logger } from '../logger.js';

const OFICIAL = 'https://revistas.inpi.gov.br';
/** Só os testes trocam o endereço, e só por um servidor local. */
function base(): string {
  const t = String(process.env.INPI_URL_BASE ?? '').trim().replace(/\/+$/, '');
  return /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(t) ? t : OFICIAL;
}

const ZIP_MAX = 80 * 1024 * 1024; // o zip real tem ~9 MB
const XML_MAX = 600 * 1024 * 1024; // o XML real tem ~50 MB
const BLOCO_MAX = 1024 * 1024; // o maior <processo> da revista real tem 240 KB

export interface RevistaIndice {
  numero: number;
  /** AAAA-MM-DD, quando a página informa */
  data: string | null;
}

async function baixar(caminho: string, limite: number, esperaMs: number): Promise<Buffer> {
  const res = await fetch(base() + caminho, {
    headers: { 'User-Agent': 'henriquecer-crm', 'Accept-Encoding': 'identity' },
    signal: AbortSignal.timeout(esperaMs),
    redirect: 'error',
  });
  if (!res.ok) throw new Error('INPI respondeu ' + res.status);
  const declarado = Number(res.headers.get('content-length') ?? 0);
  if (declarado > limite) throw new Error('arquivo do INPI maior que o esperado');
  const partes: Buffer[] = [];
  let total = 0;
  for await (const p of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += p.byteLength;
    if (total > limite) throw new Error('arquivo do INPI maior que o esperado');
    partes.push(Buffer.from(p));
  }
  // o servidor do INPI às vezes corta a transferência no meio: arquivo pela metade não serve
  if (declarado && total !== declarado && !res.headers.get('content-encoding')) throw new Error('o INPI cortou a transferência no meio');
  return Buffer.concat(partes, total);
}

/** Revistas que têm a seção de marcas em XML, da mais nova pra mais antiga. */
export async function listarRevistas(): Promise<RevistaIndice[]> {
  const html = (await baixar('/rpi/', 3 * 1024 * 1024, 30_000)).toString('utf8');
  const datas = new Map<number, string>();
  // a página mostra a data como 2026-12-15 ou 15/12/2026, conforme quem pede
  for (const m of html.matchAll(/<td>\s*(\d{3,5})\s*<\/td>\s*<td>\s*(?:(\d{4}-\d{2}-\d{2})|(\d{2})\/(\d{2})\/(\d{4}))\s*<\/td>/g)) {
    datas.set(Number(m[1]), m[2] ?? `${m[5]}-${m[4]}-${m[3]}`);
  }
  const nums = new Set<number>();
  for (const m of html.matchAll(/txt\/RM(\d{3,5})\.zip/g)) nums.add(Number(m[1]));
  return [...nums].sort((a, b) => b - a).map((numero) => ({ numero, data: datas.get(numero) ?? null }));
}

/** Baixa o zip de marcas de uma revista. Tenta de novo quando o INPI corta a transferência. */
export async function baixarRevista(numero: number): Promise<Buffer> {
  if (!Number.isInteger(numero) || numero < 1000 || numero > 99999) throw new Error('número de revista inválido');
  let ultimo: unknown;
  for (let t = 0; t < 3; t++) {
    if (t) await new Promise((r) => setTimeout(r, Number(process.env.INPI_ESPERA_MS) || t * 8000));
    try {
      const zip = await baixar(`/txt/RM${numero}.zip`, ZIP_MAX, 150_000);
      if (zip.length < 100 || zip.readUInt32LE(0) !== 0x04034b50) throw new Error('o arquivo do INPI não é um zip');
      return zip;
    } catch (err) {
      ultimo = err;
      logger.warn({ revista: numero, tentativa: t + 1, err: (err as Error)?.message }, 'INPI: falha ao baixar a revista de marcas');
    }
  }
  throw ultimo instanceof Error ? ultimo : new Error('não consegui baixar a revista');
}

/** Acha, dentro do zip, o arquivo .xml: onde começam os dados, como estão guardados e os tamanhos. */
export function acharXmlNoZip(zip: Buffer): { inicio: number; comprimido: number; tamanho: number; metodo: number; crc: number } {
  // fim do diretório central: procura de trás pra frente (o comentário do zip tem no máximo 65535 bytes)
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65535); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('zip do INPI sem índice');
  const entradas = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < entradas && n < 50; n++) {
    if (p + 46 > zip.length || zip.readUInt32LE(p) !== 0x02014b50) break;
    const metodo = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const comprimido = zip.readUInt32LE(p + 20);
    const tamanho = zip.readUInt32LE(p + 24);
    const nomeLen = zip.readUInt16LE(p + 28);
    const extraLen = zip.readUInt16LE(p + 30);
    const comentLen = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const nome = zip.subarray(p + 46, p + 46 + nomeLen).toString('utf8');
    p += 46 + nomeLen + extraLen + comentLen;
    if (!/\.xml$/i.test(nome)) continue;
    if (metodo !== 8 && metodo !== 0) throw new Error('zip do INPI num formato que não conheço');
    if (tamanho > XML_MAX) throw new Error('XML do INPI maior que o esperado');
    if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) throw new Error('zip do INPI corrompido');
    const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (inicio + comprimido > zip.length) throw new Error('zip do INPI corrompido');
    return { inicio, comprimido, tamanho, metodo, crc };
  }
  throw new Error('zip do INPI sem o XML de marcas');
}

export interface CabecalhoRevista {
  numero: number | null;
  /** AAAA-MM-DD */
  data: string | null;
}

/**
 * Percorre o XML de marcas chamando `aoProcesso` com o texto de cada <processo>…</processo>.
 * Devolve o cabeçalho da revista e quantos processos passaram.
 */
export async function percorrerRevista(zip: Buffer, aoProcesso: (bloco: string) => void): Promise<CabecalhoRevista & { processos: number }> {
  const x = acharXmlNoZip(zip);
  const dados = zip.subarray(x.inicio, x.inicio + x.comprimido);
  const dec = new TextDecoder('utf-8');
  let resto = '';
  let processos = 0;
  let bytes = 0;
  const cab: CabecalhoRevista = { numero: null, data: null };
  let viuCab = false;
  // conferência de integridade (o zip traz o CRC do XML): arquivo corrompido não vira "nenhum despacho"
  const crc32 = (zlib as unknown as { crc32?: (d: Uint8Array, v?: number) => number }).crc32;
  let crc = 0;
  const engole = (pedaco: Uint8Array, fim: boolean): void => {
    bytes += pedaco.byteLength;
    if (crc32 && pedaco.byteLength) crc = crc32(pedaco, crc);
    if (bytes > XML_MAX) throw new Error('XML do INPI maior que o esperado');
    resto += dec.decode(pedaco, { stream: !fim });
    if (!viuCab) {
      const m = resto.slice(0, 4096).match(/<revista\b[^>]*>/);
      if (!m && resto.length > 4096) throw new Error('XML do INPI sem o cabeçalho da revista');
      if (m) {
        viuCab = true;
        const n = m[0].match(/\bnumero="(\d{3,5})"/);
        const d = m[0].match(/\bdata="(\d{2})\/(\d{2})\/(\d{4})"/);
        cab.numero = n ? Number(n[1]) : null;
        cab.data = d ? `${d[3]}-${d[2]}-${d[1]}` : null;
      }
    }
    for (;;) {
      const f = resto.indexOf('</processo>');
      if (f < 0) break;
      const i = resto.lastIndexOf('<processo', f);
      if (i >= 0) {
        processos++;
        aoProcesso(resto.slice(i, f));
      }
      resto = resto.slice(f + 11);
    }
    if (resto.length > BLOCO_MAX) throw new Error('XML do INPI num formato inesperado (processo sem fim)');
  };
  if (x.metodo === 0) engole(dados, true);
  else {
    const inf = createInflateRaw();
    inf.end(dados);
    for await (const pedaco of inf) engole(pedaco as Buffer, false);
    engole(new Uint8Array(0), true);
  }
  if (!viuCab) throw new Error('XML do INPI sem o cabeçalho da revista');
  if (bytes !== x.tamanho || (crc32 && crc >>> 0 !== x.crc >>> 0)) throw new Error('a revista do INPI chegou corrompida');
  return { ...cab, processos };
}

// ---------- Leitura de um processo ----------

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** Troca as entidades do XML (&amp; &#225; …) e tira caracteres de controle. */
export function textoXml(s: string | undefined | null): string {
  return String(s ?? '')
    .replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[a-z]{2,5});/g, (tudo, e: string) => {
      if (e[0] !== '#') return ENT[e] ?? tudo;
      const cod = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return cod > 0 && cod <= 0x10ffff && !(cod >= 0xd800 && cod <= 0xdfff) ? String.fromCodePoint(cod) : '';
    })
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Nome pra comparar: sem acento, maiúsculo, só letras e números separados por um espaço. */
export function normalizarNome(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .slice(0, 160);
}

/** Corta sem deixar meio caractere no fim (o banco recusa texto com metade de um emoji). */
const corta = (s: string, max: number): string => {
  const c = s.slice(0, max);
  const f = (c as unknown as { toWellFormed?: () => string }).toWellFormed;
  return f ? f.call(c) : c;
};

const attr = (tag: string, nome: string): string => {
  const m = tag.match(new RegExp('\\s' + nome + '="([^"]*)"'));
  return m ? textoXml(m[1]) : '';
};

export interface Alvos {
  /** números de processo (só dígitos) */
  processos: Set<string>;
  /** nomes de procurador já normalizados */
  procuradores: Set<string>;
}

export interface DespachoLido {
  seq: number;
  codigo: string;
  nome: string;
  texto: string;
}

export interface ProcessoLido {
  processo: string;
  /** por que este processo interessa: número cadastrado e/ou procurador cadastrado (nome normalizado) */
  porProcesso: boolean;
  porProcurador: string[];
  despachos: DespachoLido[];
  marca: string;
  apresentacao: string;
  titular: string;
  procurador: string;
  classes: string;
}

/**
 * Lê um <processo> e devolve os dados SE ele interessa a alguém (número cadastrado, ou
 * procurador cadastrado aparecendo no processo ou numa petição dele). Senão, null.
 */
export function lerProcesso(bloco: string, alvos: Alvos): ProcessoLido | null {
  const mNum = bloco.match(/^<processo\b[^>]*?\snumero="(\d{5,12})"/);
  if (!mNum) return null;
  const processo = mNum[1]!;
  const porProcesso = alvos.processos.has(processo);
  const porProcurador: string[] = [];
  if (alvos.procuradores.size && bloco.includes('<procurador>')) {
    for (const m of bloco.matchAll(/<procurador>([^<]*)<\/procurador>/g)) {
      const n = normalizarNome(textoXml(m[1]));
      if (n && alvos.procuradores.has(n) && !porProcurador.includes(n)) porProcurador.push(n);
    }
  }
  if (!porProcesso && !porProcurador.length) return null;

  const despachos: DespachoLido[] = [];
  let seq = 0;
  for (const m of bloco.matchAll(/<despacho\b([^>]*?)(\/>|>([\s\S]*?)<\/despacho>)/g)) {
    const dentro = m[3] ?? '';
    const partes: string[] = [];
    const tc = dentro.match(/<texto-complementar>([\s\S]*?)<\/texto-complementar>/);
    if (tc) partes.push(textoXml(tc[1]));
    for (const pr of dentro.matchAll(/<protocolo\b([^>]*?)(\/>|>([\s\S]*?)<\/protocolo>)/g)) {
      const num = attr(pr[1] ?? '', 'numero');
      const dt = attr(pr[1] ?? '', 'data');
      const req = (pr[3] ?? '').match(/<requerente\b[^>]*?\snome-razao-social="([^"]*)"/);
      const proc = (pr[3] ?? '').match(/<procurador>([^<]*)<\/procurador>/);
      partes.push(
        'Petição' + (num ? ' nº ' + num : '') + (dt ? ' de ' + dt : '') + (req ? ' — requerente: ' + textoXml(req[1]) : '') + (proc ? ' — procurador: ' + textoXml(proc[1]) : ''),
      );
    }
    despachos.push({
      seq: seq++,
      codigo: corta(attr(m[1] ?? '', 'codigo'), 20),
      nome: corta(attr(m[1] ?? '', 'nome'), 300),
      texto: corta(partes.filter(Boolean).join('\n'), 6000),
    });
    if (seq >= 20) break;
  }
  if (!despachos.length) return null;

  // os dados do processo ficam fora de <despachos> (lá dentro, titular e procurador são os da petição)
  const fora = bloco.replace(/<despachos>[\s\S]*?<\/despachos>/, '');
  const titulares = [...fora.matchAll(/<titular\b[^>]*?\snome-razao-social="([^"]*)"/g)].map((m) => textoXml(m[1])).filter(Boolean);
  const marcaTag = fora.match(/<marca\b([^>]*)>/);
  const nomeMarca = fora.match(/<marca\b[^>]*>\s*<nome>([\s\S]*?)<\/nome>/);
  const procurador = fora.match(/<procurador>([^<]*)<\/procurador>/);
  const classes = [...new Set([...fora.matchAll(/<classe-nice\b[^>]*?\scodigo="([^"]*)"/g)].map((m) => textoXml(m[1])).filter(Boolean))];
  return {
    processo,
    porProcesso,
    porProcurador,
    despachos,
    marca: corta(textoXml(nomeMarca?.[1]), 200),
    apresentacao: marcaTag ? corta(attr(marcaTag[1] ?? '', 'apresentacao'), 40) : '',
    titular: corta(titulares.slice(0, 3).join('; ') + (titulares.length > 3 ? ` e mais ${titulares.length - 3}` : ''), 300),
    procurador: corta(textoXml(procurador?.[1]), 200),
    classes: corta(classes.slice(0, 45).join(', '), 200),
  };
}
