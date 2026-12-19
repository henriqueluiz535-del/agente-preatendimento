// Páginas grandes e fixas (a tela do CRM tem ~600 KB) saem comprimidas e com "impressão digital" (ETag):
// o navegador baixa cerca de 1/5 do tamanho na primeira vez e, enquanto a versão não muda, nem baixa de
// novo (resposta 304). A compressão é feita UMA vez, quando o servidor sobe — não a cada acesso.
import type { FastifyReply, FastifyRequest } from 'fastify';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

export interface TextoPronto {
  puro: Buffer;
  gz: Buffer;
  br: Buffer;
  etag: string;
}

export function prepararTexto(texto: string): TextoPronto {
  const puro = Buffer.from(texto, 'utf8');
  return {
    puro,
    gz: gzipSync(puro, { level: 9 }),
    br: brotliCompressSync(puro, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: puro.length } }),
    etag: '"' + createHash('sha1').update(puro).digest('hex').slice(0, 20) + '"',
  };
}

/** `cache`: valor do Cache-Control. 'no-cache' = o navegador sempre pergunta se mudou (e recebe 304 se não). */
export function enviarTexto(req: FastifyRequest, reply: FastifyReply, tipo: string, t: TextoPronto, cache = 'no-cache'): FastifyReply {
  reply.header('Content-Type', tipo).header('Cache-Control', cache).header('ETag', t.etag).header('Vary', 'Accept-Encoding');
  // o navegador já tem esta versão? (alguns proxies reescrevem o ETag como "fraco": W/"…")
  const tem = String(req.headers['if-none-match'] ?? '');
  if (tem && tem.split(',').some((x) => x.trim().replace(/^W\//, '') === t.etag)) return reply.code(304).send();
  const aceita = String(req.headers['accept-encoding'] ?? '').toLowerCase();
  if (/(^|[,\s])br\s*(;|,|$)/.test(aceita) && !/br\s*;\s*q=0(\.0*)?\s*(,|$)/.test(aceita)) return reply.header('Content-Encoding', 'br').send(t.br);
  if (/(^|[,\s])gzip\s*(;|,|$)/.test(aceita) && !/gzip\s*;\s*q=0(\.0*)?\s*(,|$)/.test(aceita)) return reply.header('Content-Encoding', 'gzip').send(t.gz);
  return reply.send(t.puro);
}
