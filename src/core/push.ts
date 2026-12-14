// ============================================================
// Notificações push (Web Push) do CRM — custo zero:
// o próprio servidor envia direto pros servidores de push do
// Google/Apple/Mozilla, sem serviço pago e sem IA.
//
// As chaves VAPID são geradas UMA vez e guardadas no banco —
// nenhuma configuração manual é necessária.
//
// Tipos de notificação (cada aparelho liga/desliga as suas em prefs):
//   novolead   — a Júria iniciou triagem com um contato novo
//   qualificado— a Júria qualificou/encaminhou um lead
//   reuniao    — alguém marcou reunião no CRM
//   fechado    — lead virou cliente (etapa Fechado)
//   lembrete   — 30 min antes de cada reunião
//   parcela    — parcela de honorário atrasada
// ============================================================
import { generateVAPIDKeys, setVapidDetails, sendNotification } from 'web-push';
import { db } from '../db/client.js';
import { logger } from '../logger.js';

let vapid: { publicKey: string; privateKey: string } | null = null;

/** Endpoint de inscrição aceito: https e host de um serviço de push conhecido. */
export function endpointPushValido(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:' || u.port) return false;
    const h = u.hostname.toLowerCase();
    return (
      h === 'fcm.googleapis.com' ||
      h === 'updates.push.services.mozilla.com' ||
      h.endsWith('.push.apple.com') ||
      h.endsWith('.notify.windows.com') ||
      h === 'android.googleapis.com'
    );
  } catch {
    return false;
  }
}
const SUBJECT = 'mailto:contato@henriquecerdigital.com';

/** Carrega (ou cria na primeira vez) as chaves VAPID. */
export async function getVapid(): Promise<{ publicKey: string; privateKey: string } | null> {
  if (vapid) return vapid;
  try {
    const { data } = await db.from('crm_push_keys').select('public_key, private_key').eq('id', 1).maybeSingle();
    if (data) {
      vapid = { publicKey: data.public_key, privateKey: data.private_key };
      return vapid;
    }
    const novas = generateVAPIDKeys();
    const { error } = await db
      .from('crm_push_keys')
      .insert({ id: 1, public_key: novas.publicKey, private_key: novas.privateKey });
    if (error) {
      // corrida entre dois boots: relê o que o outro gravou
      const { data: d2 } = await db.from('crm_push_keys').select('public_key, private_key').eq('id', 1).maybeSingle();
      if (d2) {
        vapid = { publicKey: d2.public_key, privateKey: d2.private_key };
        return vapid;
      }
      return null;
    }
    vapid = novas;
    logger.info('Chaves VAPID do push geradas e guardadas');
    return vapid;
  } catch (err) {
    logger.warn({ err }, 'Push indisponível (migração crm_push_keys pendente?)');
    return null;
  }
}

/**
 * Envia uma notificação a todos os aparelhos inscritos do escritório
 * cujo tipo não esteja desligado nas preferências. Nunca lança erro.
 */
export async function enviarPushTenant(
  tenantId: string,
  tipo: string,
  titulo: string,
  corpo: string,
  soEmail?: string,
): Promise<void> {
  try {
    const chaves = await getVapid();
    if (!chaves) return;
    setVapidDetails(SUBJECT, chaves.publicKey, chaves.privateKey);
    let q = db
      .from('crm_push_subs')
      .select('id, endpoint, p256dh, auth, prefs')
      .eq('tenant_id', tenantId);
    if (soEmail) q = q.eq('email', soEmail);
    const { data: subs } = await q.limit(200);
    for (const s of subs ?? []) {
      const prefs = (s.prefs ?? {}) as Record<string, unknown>;
      if (prefs[tipo] === false) continue;
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ titulo, corpo, tipo }),
          { TTL: 3600 },
        );
      } catch (err: any) {
        // 404/410 = inscrição morta (app desinstalado) — remove
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await db.from('crm_push_subs').delete().eq('id', s.id);
        } else {
          logger.warn({ err: err?.message, tipo }, 'Falha ao enviar push a um aparelho');
        }
      }
    }
  } catch (err) {
    logger.warn({ err }, 'Falha geral no envio de push (seguindo normalmente)');
  }
}
