// ============================================================
// Mensagens agendadas pelo CRM: o advogado escreve o texto e marca
// dia/hora; o servidor verifica a cada minuto e envia pelo WhatsApp
// do escritório na hora certa.
//
// Custo zero de IA: o texto é fixo, nada passa pelo modelo.
// O envio sai como MANUAL (igual a responder pelo CRM): o eco do
// webhook reconhece e pausa a Júria por 24h naquela conversa.
// ============================================================
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { sendText } from '../evolution/client.js';
import { addMessage } from '../db/repositories.js';

const TICK_MS = 60_000; // 1 min — precisão de minuto é suficiente
let rodando = false;

export function iniciarAgendadas(): void {
  setInterval(() => {
    if (rodando) return; // nunca sobrepõe dois ciclos
    rodando = true;
    tick()
      .catch((err) => logger.error({ err }, 'Erro no ciclo de mensagens agendadas'))
      .finally(() => {
        rodando = false;
      });
  }, TICK_MS);
  logger.info('Mensagens agendadas ativadas (verificação a cada 1 min)');
}

async function tick(): Promise<void> {
  const { data, error } = await db
    .from('crm_agendadas')
    .select('*')
    .eq('status', 'pendente')
    .lte('enviar_em', new Date().toISOString())
    .order('enviar_em')
    .limit(20);
  if (error) {
    // Tabela pode não existir ainda (migração pendente) — não derruba nada.
    logger.warn({ error: error.message }, 'Mensagens agendadas: falha ao buscar pendentes (migração pendente?)');
    return;
  }
  for (const ag of data ?? []) {
    try {
      await enviar(ag);
    } catch (err) {
      logger.error({ err, agendada: ag.id }, 'Falha ao enviar mensagem agendada');
      await db.from('crm_agendadas').update({ status: 'erro' }).eq('id', ag.id);
    }
  }
}

async function enviar(ag: any): Promise<void> {
  const { data: tenant } = await db
    .from('tenants')
    .select('evolution_instance, modo_atendimento')
    .eq('id', ag.tenant_id)
    .maybeSingle();
  if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
    await db.from('crm_agendadas').update({ status: 'erro' }).eq('id', ag.id);
    logger.warn({ agendada: ag.id }, 'Mensagem agendada sem WhatsApp conectado — marcada como erro');
    return;
  }
  const waIdAg = await sendText(tenant.evolution_instance, ag.contato, ag.texto, { manual: true });
  if (ag.conversation_id) {
    await addMessage(ag.conversation_id, 'advogado', ag.texto, 'agendada', { waId: waIdAg });
  }
  await db
    .from('crm_agendadas')
    .update({ status: 'enviada', enviado_em: new Date().toISOString() })
    .eq('id', ag.id);
  logger.info({ agendada: ag.id, tenant: ag.tenant_id }, 'Mensagem agendada enviada');
}
