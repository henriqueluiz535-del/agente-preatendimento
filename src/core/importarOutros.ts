// ============================================================
// Importação única dos chats antigos do WhatsApp pra aba "Outros".
//
// Puxa da Evolution a lista de conversas que ela tem guardadas
// (contatos do dia a dia, clientes antigos) e cria no CRM as
// conversas espelho que ainda não existem, com o histórico que a
// Evolution tiver (normalmente as mensagens desde que a instância
// conectou — o passado completo do celular não está disponível).
//
// Custo de IA: ZERO. Nada passa pelo modelo — é só banco + Evolution.
// ============================================================
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { findChats, findMessages } from '../evolution/client.js';
import { getConversation } from '../db/repositories.js';
import type { Tenant } from '../db/types.js';

const MAX_CHATS = 200; // teto por importação (os mais recentes)
const MSGS_POR_CHAT = 30;

function extrairNumero(jid: string | undefined | null): string | null {
  if (!jid || typeof jid !== 'string') return null;
  if (!jid.endsWith('@s.whatsapp.net')) return null; // ignora grupos, broadcast, newsletters
  const num = jid.split('@')[0];
  return /^\d{8,15}$/.test(num) ? num : null;
}

function textoDaMensagem(m: any): string {
  const msg = m?.message ?? {};
  const texto =
    msg.conversation ??
    msg.extendedTextMessage?.text ??
    msg.imageMessage?.caption ??
    msg.videoMessage?.caption ??
    null;
  if (texto && String(texto).trim()) return String(texto).slice(0, 4000);
  if (msg.audioMessage) return '[áudio]';
  if (msg.imageMessage) return '[imagem]';
  if (msg.videoMessage) return '[vídeo]';
  if (msg.documentMessage) return `[documento] ${msg.documentMessage.fileName ?? ''}`.trim();
  if (msg.stickerMessage) return '[figurinha]';
  if (msg.contactMessage || msg.contactsArrayMessage) return '[contato]';
  if (msg.locationMessage) return '[localização]';
  return '';
}

function timestampDaMensagem(m: any): Date | null {
  let t = m?.messageTimestamp;
  if (t && typeof t === 'object' && 'low' in t) t = t.low; // Long do Baileys
  const n = Number(t);
  if (!n || Number.isNaN(n)) return null;
  // segundos vs milissegundos
  return new Date(n > 1e12 ? n : n * 1000);
}

export interface ResultadoImportacao {
  conversasCriadas: number;
  mensagensImportadas: number;
  jaExistiam: number;
  chatsVistos: number;
}

// trava por tenant: nunca duas importações ao mesmo tempo (evita duplicatas)
const rodandoAgora = new Set<string>();
export function importacaoEmAndamento(tenantId: string): boolean {
  return rodandoAgora.has(tenantId);
}

export async function importarOutros(tenant: Tenant): Promise<ResultadoImportacao> {
  const resultado: ResultadoImportacao = {
    conversasCriadas: 0,
    mensagensImportadas: 0,
    jaExistiam: 0,
    chatsVistos: 0,
  };
  if (!tenant.evolution_instance) return resultado;
  if (rodandoAgora.has(tenant.id)) return resultado;
  rodandoAgora.add(tenant.id);
  try {
    return await importarOutrosInterno(tenant, resultado);
  } finally {
    rodandoAgora.delete(tenant.id);
  }
}

async function importarOutrosInterno(tenant: Tenant, resultado: ResultadoImportacao): Promise<ResultadoImportacao> {

  const chats = await findChats(tenant.evolution_instance);
  // A ordem da Evolution varia por versão — ordena pela última atividade
  // (quando o registro traz) pra garantir que o teto fique com os recentes.
  const tsChat = (c: any): number => {
    const cand = c?.updatedAt ?? c?.lastMsgTimestamp ?? c?.lastMessage?.messageTimestamp ?? null;
    if (cand == null) return 0;
    if (typeof cand === 'number') return cand > 1e12 ? cand : cand * 1000;
    const d = Date.parse(String(cand));
    return Number.isNaN(d) ? 0 : d;
  };
  chats.sort((a, b) => tsChat(b) - tsChat(a));
  const lista = chats.slice(0, MAX_CHATS * 2); // folga pra descartar grupos
  const numeroAdv = (tenant.whatsapp_advogado ?? '').replace(/\D/g, '');

  logger.info({ tenant: tenant.id, chats: chats.length }, 'Importação: chats recebidos da Evolution');
  let processados = 0;
  for (const c of lista) {
    if (processados >= MAX_CHATS) break;
    const jid = c?.remoteJid ?? c?.id?.remoteJid ?? c?.jid ?? c?.id;
    const numero = extrairNumero(typeof jid === 'string' ? jid : null);
    if (!numero) continue;
    if (numeroAdv && numero === numeroAdv) continue; // conversa consigo mesmo
    processados++;
    resultado.chatsVistos++;
    if (processados % 25 === 0) {
      logger.info({ tenant: tenant.id, processados, criadas: resultado.conversasCriadas }, 'Importação: progresso');
    }

    // Já existe conversa (lead da Júria ou espelho)? Não mexe.
    let existente;
    try {
      existente = await getConversation(tenant.id, numero);
    } catch (err) {
      logger.warn({ err, numero }, 'Importação: falha ao checar conversa — pulando este chat');
      continue;
    }
    if (existente) {
      resultado.jaExistiam++;
      continue;
    }

    const nome =
      (typeof c?.pushName === 'string' && c.pushName.trim()) ||
      (typeof c?.name === 'string' && c.name.trim()) ||
      null;

    // Busca o histórico ANTES de criar a conversa — se a Evolution falhar
    // aqui, não deixamos uma conversa vazia pra trás.
    let registros: any[] = [];
    try {
      registros = await findMessages(tenant.evolution_instance, `${numero}@s.whatsapp.net`, MSGS_POR_CHAT);
    } catch (err) {
      logger.warn({ err, numero }, 'Importação: falha ao buscar mensagens do chat — importando só o contato');
    }

    const mensagens = registros
      .map((m) => ({
        role: m?.key?.fromMe ? ('advogado' as const) : ('user' as const),
        content: textoDaMensagem(m),
        criadaEm: timestampDaMensagem(m),
      }))
      .filter((m) => m.content)
      .sort((a, b) => (a.criadaEm?.getTime() ?? 0) - (b.criadaEm?.getTime() ?? 0));

    const ultimaEm =
      mensagens.length && mensagens[mensagens.length - 1].criadaEm
        ? mensagens[mensagens.length - 1].criadaEm!.toISOString()
        : new Date().toISOString();

    const { data: conv, error } = await db
      .from('conversations')
      .insert({
        tenant_id: tenant.id,
        contato: numero,
        nome_contato: nome,
        espelho: true,
        status: 'pausado',
        updated_at: ultimaEm,
      })
      .select('id')
      .single();
    if (error || !conv) {
      logger.warn({ error: error?.message, numero }, 'Importação: falha ao criar conversa espelho');
      continue;
    }
    resultado.conversasCriadas++;

    if (mensagens.length) {
      const linhas = mensagens.map((m) => ({
        conversation_id: conv.id,
        role: m.role,
        content: m.content,
        origem: m.role === 'advogado' ? 'celular' : null,
        ...(m.criadaEm ? { created_at: m.criadaEm.toISOString() } : {}),
      }));
      let { error: e2 } = await db.from('messages').insert(linhas);
      if (e2) {
        // coluna origem pode não existir (migração pendente) — tenta sem ela
        const semOrigem = linhas.map(({ origem: _o, ...resto }) => resto);
        ({ error: e2 } = await db.from('messages').insert(semOrigem));
      }
      if (e2) logger.warn({ error: e2.message, numero }, 'Importação: falha ao gravar mensagens do chat');
      else resultado.mensagensImportadas += linhas.length;
    }
  }

  logger.info(
    { tenant: tenant.id, instance: tenant.evolution_instance, ...resultado },
    'Importação de conversas antigas (aba Outros) concluída',
  );
  return resultado;
}
