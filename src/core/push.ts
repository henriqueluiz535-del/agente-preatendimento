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
import { acessoArea, ehAdmin, type Area } from '../crm/permissoes.js';
import type { CrmUsuario } from '../crm/auth.js';

/**
 * De que área do CRM é cada aviso. Quem não tem acesso à área não recebe o
 * aviso dela: o comercial não recebe andamento de processo, o estagiário sem
 * Funil não recebe lead chegando, quem não vê o Financeiro não recebe parcela.
 * 'demanda' não tem área: já vai só pra pessoa. 'teste' também não tem: vai pra todos os aparelhos do escritório.
 */
export const AREA_DO_AVISO: Record<string, Area> = {
  novolead: 'comercial',
  qualificado: 'comercial',
  fechado: 'comercial',
  reuniao: 'agenda',
  lembrete: 'agenda',
  parcela: 'financeiro',
  radar: 'casos',
  intimacao: 'intimacoes',
};

export const AVISO_SO_PRA_QUEM_EDITA = ['novolead', 'qualificado', 'radar'];
/** Avisos que podem envolver prazo: nunca ficam sem ninguém pra receber. */
const AVISO_DE_PRAZO = ['intimacao', 'radar', 'lembrete'];

type Aparelho = { email?: string | null; prefs?: unknown };
/**
 * Quais aparelhos do escritório recebem este aviso: tira quem desligou o tipo no
 * aparelho, quem não é mais da equipe e quem não tem a área. Rede de segurança:
 * se um aviso de prazo ficar sem NENHUM destinatário por causa das áreas, vai pra
 * todos que não desligaram — prazo sem aviso é pior do que um aviso a mais.
 * `donos` vazio = não deu pra saber quem é quem (banco antigo ou oscilando): vale só o liga/desliga.
 */
export function aparelhosDoAviso<T extends Aparelho>(tipo: string, subs: T[], donos: Map<string, CrmUsuario & { ativo?: boolean | null }>): T[] {
  const ligados = subs.filter((s) => ((s.prefs ?? {}) as Record<string, unknown>)[tipo] !== false);
  if (!donos.size) return ligados;
  const daEquipe = ligados.filter((s) => {
    const email = String(s.email ?? '').toLowerCase();
    return !email || donos.has(email); // aparelho de quem não é mais da equipe fica de fora
  });
  const daArea = daEquipe.filter((s) => podeReceberAviso(tipo, donos.get(String(s.email ?? '').toLowerCase())));
  if (!daArea.length && AVISO_DE_PRAZO.includes(tipo)) {
    const ativos = daEquipe.filter((s) => donos.get(String(s.email ?? '').toLowerCase())?.ativo !== false);
    if (ativos.length) logger.warn({ tipo }, 'Push: ninguém da área tem aparelho ligado — aviso de prazo enviado a toda a equipe ativa');
    return ativos;
  }
  return daArea;
}

/** Este usuário pode receber este tipo de aviso? (conta desativada não recebe nada) */
export function podeReceberAviso(tipo: string, usuario: (CrmUsuario & { ativo?: boolean | null }) | null | undefined): boolean {
  const area = AREA_DO_AVISO[tipo];
  if (!area) return true;
  if (!usuario) return true; // aparelho antigo, sem dono registrado: segue como sempre foi
  if (usuario.ativo === false) return false;
  if (ehAdmin(usuario)) return true;
  const nivel = acessoArea(usuario, area);
  // lead chegando e andamento de processo são pra quem TRABALHA na área (vê e edita);
  // só poder consultar o Funil ou a pasta do caso não basta pra ser avisado
  return AVISO_SO_PRA_QUEM_EDITA.includes(tipo) ? nivel === 'edita' : nivel !== 'nao';
}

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
      .select('id, endpoint, p256dh, auth, prefs, email')
      .eq('tenant_id', tenantId);
    if (soEmail) q = q.eq('email', soEmail);
    const { data: subs } = await q.limit(200);
    // quem é o dono de cada aparelho e o que ele pode ver (só pra avisos de área)
    const donos = new Map<string, CrmUsuario & { ativo?: boolean | null }>();
    if (AREA_DO_AVISO[tipo] && (subs ?? []).length) {
      const { data: us, error: eUs } = await db
        .from('crm_usuarios')
        .select('id, tenant_id, email, nome, papel, acesso_financeiro, permissoes, ativo')
        .eq('tenant_id', tenantId)
        .limit(500);
      // banco ainda sem as colunas de equipe (ou oscilando): avisa todo mundo, como antes —
      // perder o aviso de um prazo é pior do que alguém receber um aviso a mais
      if (!eUs) for (const x of (us ?? []) as any[]) donos.set(String(x.email).toLowerCase(), x);
    }
    for (const s of aparelhosDoAviso(tipo, (subs ?? []) as any[], donos)) {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ titulo, corpo, tipo }),
          { TTL: 3600, timeout: 15_000 }, // aparelho/serviço que não responde em 15 s não segura os outros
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
