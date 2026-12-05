// ============================================================
// Notificações automáticas do CRM (sem IA, custo zero):
// - Lembrete de reunião: push 30 min antes de cada evento da agenda
// - Parcela atrasada: 1x por dia de manhã, lista as parcelas
//   pendentes já vencidas de cada escritório
// ============================================================
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { enviarPushTenant } from './push.js';

const TICK_MS = 5 * 60 * 1000; // 5 min
const FUSO_BRASILIA = -3;
let rodando = false;

export function iniciarNotificacoes(): void {
  setInterval(() => {
    if (rodando) return;
    rodando = true;
    tick()
      .catch((err) => logger.error({ err }, 'Erro no ciclo de notificações do CRM'))
      .finally(() => {
        rodando = false;
      });
  }, TICK_MS);
  logger.info('Notificações do CRM ativadas (lembretes e parcelas, a cada 5 min)');
}

async function tick(): Promise<void> {
  await lembretesReuniao();
  await parcelasAtrasadas();
}

/** Push 30 min antes das reuniões (janela 20–40 min pra absorver o tick de 5). */
async function lembretesReuniao(): Promise<void> {
  const de = new Date(Date.now() + 20 * 60_000).toISOString();
  const ate = new Date(Date.now() + 40 * 60_000).toISOString();
  const { data, error } = await db
    .from('crm_eventos')
    .select('id, tenant_id, titulo, inicio, local')
    .eq('lembrete_enviado', false)
    .gte('inicio', de)
    .lte('inicio', ate)
    .limit(100);
  if (error) return; // coluna pode não existir ainda (migração pendente)
  for (const ev of data ?? []) {
    const hora = new Date(ev.inicio).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Maceio',
    });
    await enviarPushTenant(
      ev.tenant_id,
      'lembrete',
      '⏰ Reunião em 30 minutos',
      `${ev.titulo} — ${hora}${ev.local ? ` · ${ev.local}` : ''}`,
    );
    await db.from('crm_eventos').update({ lembrete_enviado: true }).eq('id', ev.id);
  }
}

/** 1x por dia (08h–10h de Brasília): parcelas pendentes já vencidas. */
async function parcelasAtrasadas(): Promise<void> {
  const horaLocal = (new Date().getUTCHours() + 24 + FUSO_BRASILIA) % 24;
  if (horaLocal < 8 || horaLocal >= 10) return;
  const hoje = new Date(Date.now() + FUSO_BRASILIA * 3600_000).toISOString().slice(0, 10);
  const { data, error } = await db
    .from('crm_parcelas')
    .select('id, tenant_id, descricao, valor, vencimento, leads(nome)')
    .eq('status', 'pendente')
    .lt('vencimento', hoje)
    .or(`notificado_em.is.null,notificado_em.lt.${hoje}`)
    .limit(200);
  if (error) return; // migração pendente
  // Agrupa por escritório: um push só com o total do dia
  const porTenant = new Map<string, { qtd: number; total: number; exemplo: string }>();
  for (const p of data ?? []) {
    const atual = porTenant.get(p.tenant_id) ?? { qtd: 0, total: 0, exemplo: '' };
    atual.qtd += 1;
    atual.total += Number(p.valor) || 0;
    if (!atual.exemplo) {
      const nome = (p as any).leads?.nome || p.descricao || 'parcela';
      atual.exemplo = nome;
    }
    porTenant.set(p.tenant_id, atual);
  }
  for (const [tenantId, r] of porTenant) {
    const valor = r.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const corpo =
      r.qtd === 1
        ? `${r.exemplo} — ${valor} vencida. Veja na aba Financeiro.`
        : `${r.qtd} parcelas somando ${valor} (ex.: ${r.exemplo}). Veja na aba Financeiro.`;
    await enviarPushTenant(tenantId, 'parcela', '⚠️ Parcela atrasada', corpo);
  }
  const ids = (data ?? []).map((p) => p.id);
  if (ids.length) await db.from('crm_parcelas').update({ notificado_em: hoje }).in('id', ids);
}
