// ---------------------------------------------------------------------------
// Cofre: cifra segredos de terceiros (chave da API do Asaas, token do webhook)
// antes de gravar no banco. AES-256-GCM com chave derivada (HKDF) de um
// segredo que só existe no servidor — um vazamento do banco, sozinho, não
// entrega as chaves dos escritórios.
//
// Segredo-mestre: COFRE_CHAVE no .env (se houver) ou, por padrão, a chave de
// serviço do Supabase. Trocar o segredo-mestre invalida o que estava guardado:
// o sistema percebe (decifrar devolve null) e pede pra reconectar.
// ---------------------------------------------------------------------------
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { config } from '../config.js';

const PREFIXO = 'v1';

function chaveMestra(): Buffer {
  const segredo = (process.env.COFRE_CHAVE ?? '').trim() || config.supabase.serviceRoleKey;
  return Buffer.from(hkdfSync('sha256', segredo, 'henriquecer-crm', 'cofre-asaas-v1', 32));
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chaveMestra(), iv);
  const corpo = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return [PREFIXO, iv.toString('base64url'), c.getAuthTag().toString('base64url'), corpo.toString('base64url')].join('.');
}

/** null = não deu pra decifrar (segredo-mestre mudou ou dado corrompido). Nunca lança. */
export function decifrar(blob: unknown): string | null {
  try {
    const [v, iv, tag, corpo] = String(blob ?? '').split('.');
    if (v !== PREFIXO || !iv || !tag || !corpo) return null;
    const etiqueta = Buffer.from(tag, 'base64url');
    if (etiqueta.length !== 16) return null; // etiqueta curta enfraquece a conferência de integridade
    const d = createDecipheriv('aes-256-gcm', chaveMestra(), Buffer.from(iv, 'base64url'), { authTagLength: 16 });
    d.setAuthTag(etiqueta);
    return Buffer.concat([d.update(Buffer.from(corpo, 'base64url')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** Comparação em tempo constante (não vaza o tamanho nem o ponto da diferença). */
export function iguais(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Token aleatório pro webhook do Asaas. O Asaas recusa tokens fracos
 * (sequências, caractere repetido 4x), então sorteia até passar no crivo.
 */
export function novoTokenWebhook(): string {
  for (let i = 0; i < 50; i++) {
    const t = 'whk_' + randomBytes(36).toString('base64url');
    if (/(.)\1{3}/.test(t)) continue;
    if (/0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef/i.test(t)) continue;
    return t;
  }
  return 'whk_' + randomBytes(36).toString('base64url');
}
