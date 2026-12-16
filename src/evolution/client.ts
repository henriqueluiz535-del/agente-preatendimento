import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { variantesContato } from '../db/repositories.js';

// Cliente minimalista da Evolution API.
// Docs: https://doc.evolution-api.com

/** Token do webhook de uma instância (HMAC — sem banco, derivado da chave do servidor). */
export function tokenWebhook(instance: string): string {
  return createHmac('sha256', config.adminApiKey).update(`webhook:${instance}`).digest('base64url').slice(0, 32);
}

/** Confere o token recebido no webhook em tempo constante. */
export function tokenWebhookValido(instance: string, recebido: unknown): boolean {
  if (typeof recebido !== 'string' || !recebido) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(tokenWebhook(instance));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** URL pública do webhook de uma instância, já com o token. */
export function urlWebhook(instance: string, base?: string): string {
  const raiz = (base ?? `${config.publicUrl}/webhook/${instance}`).split('?')[0];
  return `${raiz}?k=${tokenWebhook(instance)}`;
}

const PRAZO_MIDIA_MS = 240_000;

async function evoFetch(path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${config.evolution.url}${path}`, {
    // prazo padrão (2 min): uma chamada pendurada não pode travar fila de envio nem ciclo de
    // lembretes. Mídia passa o próprio prazo, mais longo (arquivo grande demora de verdade).
    signal: AbortSignal.timeout(120_000),
    ...init,
    headers: {
      'Content-Type': 'application/json',
      apikey: config.evolution.apiKey,
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: any;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = text;
  }
  if (!res.ok) {
    logger.error({ path, status: res.status, body }, 'Erro na Evolution API');
    throw new Error(`Evolution API ${res.status}: ${JSON.stringify(body)}`);
  }
  return body;
}

// ------------------------------------------------------------------
// Registro de mensagens enviadas pelo bot (últimos minutos).
// Necessário para distinguir, no webhook, uma mensagem fromMe enviada
// pela Júria de uma digitada MANUALMENTE pelo advogado no celular
// (caso em que a Júria deve pausar e deixar o humano assumir).
// ------------------------------------------------------------------
const enviadosPeloBot = new Map<string, number>();
const TTL_ENVIO_MS = 5 * 60 * 1000;

function chaveEnvio(instance: string, number: string, text: string): string {
  return `${instance}|${number}|${text.trim()}`;
}

function limparExpirados(): void {
  const agora = Date.now();
  for (const [k, exp] of enviadosPeloBot) {
    if (exp < agora) enviadosPeloBot.delete(k);
  }
}

/** A mensagem fromMe recebida no webhook foi enviada pela própria Júria? */
// Envios manuais FEITOS PELO SISTEMA (CRM/agendadas/grupo): o eco fromMe
// deles não deve ser gravado de novo — o CRM já registrou a mensagem.
const enviadosPeloCrm = new Map<string, number>();

// O JID do eco pode vir com/sem o nono dígito em relação ao número usado no
// envio (caso Nathálya) — por isso o lookup testa as duas variantes.
function temEnvio(mapa: Map<string, number>, instance: string, number: string, text: string): boolean {
  return variantesContato(number).some((n) => mapa.has(chaveEnvio(instance, n, text)));
}

export function foiEnviadoPeloCrm(instance: string, number: string, text: string): boolean {
  const agora = Date.now();
  for (const [k, exp] of enviadosPeloCrm) {
    if (exp < agora) enviadosPeloCrm.delete(k);
  }
  return temEnvio(enviadosPeloCrm, instance, number, text);
}

export function foiEnviadoPeloBot(instance: string, number: string, text: string): boolean {
  limparExpirados();
  return temEnvio(enviadosPeloBot, instance, number, text);
}

/**
 * Converte formatação markdown que a IA possa emitir para o formato do
 * WhatsApp: **negrito** -> *negrito*; remove títulos markdown (#).
 */
function paraFormatoWhatsApp(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/gs, '*$1*')
    .replace(/^#{1,6}\s+/gm, '');
}

/**
 * Envia uma mensagem de texto para um número/JID através de uma instância.
 * opts.manual = true: envio feito por um HUMANO pelo CRM — NÃO marca como
 * mensagem do bot, para o webhook reconhecer como resposta manual e pausar
 * a Júria naquela conversa (mesmo takeover do celular).
 */
export async function sendText(
  instance: string,
  number: string,
  text: string,
  opts: { manual?: boolean; quotedId?: string | null; quotedText?: string | null } = {},
): Promise<string | null> {
  const texto = paraFormatoWhatsApp(text);
  if (!opts.manual) enviadosPeloBot.set(chaveEnvio(instance, number, texto), Date.now() + TTL_ENVIO_MS);
  else enviadosPeloCrm.set(chaveEnvio(instance, number, texto), Date.now() + TTL_ENVIO_MS);
  const corpo: any = { number, text: texto };
  if (opts.quotedId) {
    corpo.quoted = { key: { id: opts.quotedId }, message: { conversation: opts.quotedText || ' ' } };
  }
  try {
    const r = await evoFetch(`/message/sendText/${instance}`, {
      method: 'POST',
      body: JSON.stringify(corpo),
    });
    return r?.key?.id ? String(r.key.id) : null;
  } catch (err) {
    // Formato de citação pode variar entre versões da Evolution: se o envio
    // CITADO falhar, reenvia sem a citação pra mensagem nunca se perder.
    if (corpo.quoted) {
      logger.warn({ err, instance }, 'Envio com citação falhou — reenviando sem citar');
      const r2 = await evoFetch(`/message/sendText/${instance}`, {
        method: 'POST',
        body: JSON.stringify({ number, text: texto }),
      });
      return r2?.key?.id ? String(r2.key.id) : null;
    }
    throw err;
  }
}

/**
 * Envia mídia (imagem, vídeo ou documento) em base64. Sempre manual (CRM):
 * registra a legenda no mapa do CRM pro eco do webhook não duplicar.
 */
export async function sendMedia(
  instance: string,
  number: string,
  opts: { mediatype: 'image' | 'video' | 'document'; mimetype: string; base64: string; fileName?: string; caption?: string },
): Promise<string | null> {
  if (opts.caption?.trim()) {
    enviadosPeloCrm.set(chaveEnvio(instance, number, opts.caption.trim()), Date.now() + TTL_ENVIO_MS);
  }
  const r = await evoFetch(`/message/sendMedia/${instance}`, {
    signal: AbortSignal.timeout(PRAZO_MIDIA_MS),
    method: 'POST',
    body: JSON.stringify({
      number,
      mediatype: opts.mediatype,
      mimetype: opts.mimetype,
      media: opts.base64,
      fileName: opts.fileName ?? 'arquivo',
      ...(opts.caption ? { caption: opts.caption } : {}),
    }),
  });
  return r?.key?.id ? String(r.key.id) : null;
}

/** Envia áudio (voz) em base64. Marca '[áudio]' no mapa do CRM pro eco não duplicar. */
export async function sendAudio(instance: string, number: string, base64: string): Promise<string | null> {
  enviadosPeloCrm.set(chaveEnvio(instance, number, '[áudio]'), Date.now() + TTL_ENVIO_MS);
  const r = await evoFetch(`/message/sendWhatsAppAudio/${instance}`, {
    signal: AbortSignal.timeout(PRAZO_MIDIA_MS),
    method: 'POST',
    body: JSON.stringify({ number, audio: base64 }),
  });
  return r?.key?.id ? String(r.key.id) : null;
}

/** Configuração do webhook da instância (pra conferir/ligar o evento dos ticks ✓✓). */
export async function webhookFind(instance: string): Promise<any> {
  return evoFetch(`/webhook/find/${instance}`, { method: 'GET' });
}
export async function webhookSet(instance: string, body: any): Promise<any> {
  return evoFetch(`/webhook/set/${instance}`, { method: 'POST', body: JSON.stringify(body) });
}

/**
 * Cria um GRUPO de WhatsApp pelo número do escritório (ex.: grupo do caso
 * com o lead + advogado + equipe). Retorna os dados do grupo (id etc.).
 */
export async function criarGrupo(
  instance: string,
  nome: string,
  participantes: string[],
): Promise<any> {
  return evoFetch(`/group/create/${instance}`, {
    method: 'POST',
    body: JSON.stringify({ subject: nome, participants: participantes }),
  });
}

/** Link de convite do grupo (pra mandar ao lead caso a adição direta falhe). */
export async function conviteGrupo(instance: string, groupJid: string): Promise<string | null> {
  try {
    const r = await evoFetch(`/group/inviteCode/${instance}?groupJid=${encodeURIComponent(groupJid)}`, {
      method: 'GET',
    });
    const code = r?.inviteCode ?? r?.code ?? null;
    if (code) return `https://chat.whatsapp.com/${code}`;
    return r?.inviteUrl ?? null;
  } catch {
    return null;
  }
}

/**
 * Cria uma nova instância (novo WhatsApp de um advogado) já apontando o webhook
 * para este serviço. É o coração do "plug and play".
 */
export async function createInstance(instanceName: string): Promise<any> {
  const webhookUrl = urlWebhook(instanceName);
  return evoFetch('/instance/create', {
    method: 'POST',
    body: JSON.stringify({
      instanceName,
      qrcode: true,
      integration: 'WHATSAPP-BAILEYS',
      webhook: {
        enabled: true,
        url: webhookUrl,
        byEvents: false,
        base64: false,
        events: ['MESSAGES_UPSERT'],
      },
    }),
  });
}

/** Retorna o QR Code (base64) para o advogado escanear e conectar o WhatsApp. */
export async function connectInstance(instanceName: string): Promise<any> {
  return evoFetch(`/instance/connect/${instanceName}`, { method: 'GET' });
}

/** Estado da conexão de uma instância (open = conectado). */
export async function connectionState(instanceName: string): Promise<any> {
  return evoFetch(`/instance/connectionState/${instanceName}`, { method: 'GET' });
}

/** Lista os chats que a Evolution tem guardados pra instância (formato varia por versão). */
export async function findChats(instanceName: string): Promise<any[]> {
  const r = await evoFetch(`/chat/findChats/${instanceName}`, { method: 'POST', body: JSON.stringify({}), signal: AbortSignal.timeout(60_000) });
  if (Array.isArray(r)) return r;
  if (Array.isArray(r?.records)) return r.records;
  if (Array.isArray(r?.chats)) return r.chats;
  return [];
}

/** Mensagens guardadas de um chat (as mais recentes primeiro, conforme a Evolution devolver). */
export async function findMessages(instanceName: string, remoteJid: string, limit = 50): Promise<any[]> {
  const r = await evoFetch(`/chat/findMessages/${instanceName}`, {
    method: 'POST',
    body: JSON.stringify({ where: { key: { remoteJid } }, limit }),
    signal: AbortSignal.timeout(30_000),
  });
  if (Array.isArray(r)) return r;
  if (Array.isArray(r?.messages?.records)) return r.messages.records;
  if (Array.isArray(r?.messages)) return r.messages;
  if (Array.isArray(r?.records)) return r.records;
  return [];
}

/**
 * Registra um texto como "enviado pelo CRM" sem enviar nada: usado quando o CRM
 * EDITA uma mensagem — se o eco da edição chegar como mensagem nova, o webhook
 * reconhece e não grava de novo nem pausa a Júria.
 */
export function marcarEnviadoPeloCrm(instance: string, number: string, text: string): void {
  enviadosPeloCrm.set(chaveEnvio(instance, number, paraFormatoWhatsApp(text)), Date.now() + TTL_ENVIO_MS);
}

/**
 * Descobre em qual chat (JID) a Evolution guardou uma mensagem, pelo id dela.
 * O JID real pode diferir do número salvo (nono dígito, @lid): apagar/editar
 * com o JID errado "dá certo" na API mas não muda nada no WhatsApp do cliente.
 * Devolve null se a Evolution não achar a mensagem.
 */
export async function jidDaMensagem(instance: string, id: string): Promise<string | null> {
  try {
    const r = await evoFetch(`/chat/findMessages/${instance}`, {
      method: 'POST',
      body: JSON.stringify({ where: { key: { id } }, limit: 5 }),
      signal: AbortSignal.timeout(30_000),
    });
    const lista: any[] = Array.isArray(r)
      ? r
      : Array.isArray(r?.messages?.records)
        ? r.messages.records
        : Array.isArray(r?.messages)
          ? r.messages
          : Array.isArray(r?.records)
            ? r.records
            : [];
    const m = lista.find((x) => String(x?.key?.id ?? '') === id);
    const jid = m?.key?.remoteJid;
    return typeof jid === 'string' && jid.includes('@') ? jid : null;
  } catch (err) {
    logger.warn({ err, instance }, 'Não consegui localizar a mensagem na Evolution (seguindo com o número salvo)');
    return null;
  }
}

/** Apaga PARA TODOS uma mensagem enviada pelo número do escritório. Lança erro se a Evolution recusar. */
export async function apagarMensagemParaTodos(instance: string, remoteJid: string, id: string): Promise<void> {
  await evoFetch(`/chat/deleteMessageForEveryone/${instance}`, {
    method: 'DELETE',
    body: JSON.stringify({ id, remoteJid, fromMe: true }),
    signal: AbortSignal.timeout(30_000),
  });
}

/** Edita o texto de uma mensagem enviada pelo número do escritório. Lança erro se a Evolution recusar. */
export async function editarMensagem(
  instance: string,
  number: string,
  remoteJid: string,
  id: string,
  texto: string,
): Promise<void> {
  await evoFetch(`/chat/updateMessage/${instance}`, {
    method: 'POST',
    body: JSON.stringify({ number, key: { remoteJid, fromMe: true, id }, text: paraFormatoWhatsApp(texto) }),
    signal: AbortSignal.timeout(30_000),
  });
}

/** Desconecta o WhatsApp da instância (logout) sem apagar a instância. */
export async function logoutInstance(instanceName: string): Promise<any> {
  return evoFetch(`/instance/logout/${instanceName}`, { method: 'DELETE' });
}

/** Apaga a instância no Evolution (usado ao excluir um escritório). */
export async function deleteInstance(instanceName: string): Promise<any> {
  return evoFetch(`/instance/delete/${instanceName}`, { method: 'DELETE' });
}

/** Baixa uma mídia (ex: áudio) em base64 a partir do ID da mensagem. */
export async function getBase64FromMediaMessage(
  instance: string,
  messageId: string,
): Promise<{ base64: string; mimetype: string } | null> {
  try {
    const res = await evoFetch(`/chat/getBase64FromMediaMessage/${instance}`, {
      signal: AbortSignal.timeout(PRAZO_MIDIA_MS),
      method: 'POST',
      body: JSON.stringify({ message: { key: { id: messageId } }, convertToMp4: false }),
    });
    if (!res?.base64) return null;
    return { base64: res.base64, mimetype: res.mimetype ?? 'audio/ogg' };
  } catch (err) {
    logger.error({ err, instance }, 'Falha ao baixar mídia da Evolution');
    return null;
  }
}

/** URL da foto de perfil do WhatsApp de um contato (pública; pode não existir). */
export async function fetchProfilePicture(instance: string, number: string): Promise<string | null> {
  try {
    const res = await evoFetch(`/chat/fetchProfilePictureUrl/${instance}`, {
      method: 'POST',
      body: JSON.stringify({ number }),
    });
    const url = res?.profilePictureUrl ?? res?.url ?? null;
    return typeof url === 'string' && url.startsWith('https://') ? url : null;
  } catch {
    return null; // contato sem foto ou com privacidade — segue sem
  }
}
