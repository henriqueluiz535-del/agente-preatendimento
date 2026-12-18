import Fastify from 'fastify';
import { config } from './config.js';
import { logger } from './logger.js';
import { webhookRoutes } from './routes/webhook.js';
import { adminRoutes } from './routes/admin.js';
import { painelRoutes } from './routes/painel.js';
import { maqueteRoutes } from './routes/maquete.js';
import { crmApiRoutes } from './routes/crmApi.js';
import { crmAppRoutes } from './routes/crmApp.js';
import { crmFinanceiroRoutes, iniciarRecorrencias } from './routes/crmFinanceiro.js';
import { crmEquipeRoutes } from './routes/crmEquipe.js';
import { crmAsaasRoutes } from './routes/crmAsaas.js';
import { crmInpiRoutes } from './routes/crmInpi.js';
import { crmMensalidadesRoutes } from './routes/crmMensalidades.js';
import { iniciarMensalidades } from './core/mensalidades.js';
import { iniciarInpi } from './core/inpi.js';
import { crmConversasRoutes } from './routes/crmConversas.js';
import { iniciarRegua } from './asaas/regua.js';
import { iniciarFollowups } from './core/followups.js';
import { iniciarAgendadas } from './core/agendadas.js';
import { iniciarNotificacoes } from './core/notificacoes.js';
import { iniciarRadar } from './core/radarProcessos.js';
import { iniciarIntimacoes } from './core/intimacoes.js';

async function main(): Promise<void> {
  const app = Fastify({ loggerInstance: logger as any });

  app.get('/health', async () => ({ status: 'ok' }));

  await app.register(webhookRoutes);
  await app.register(adminRoutes);
  await app.register(painelRoutes);
  await app.register(maqueteRoutes);
  await app.register(crmApiRoutes);
  await app.register(crmAppRoutes);
  await app.register(crmFinanceiroRoutes);
  await app.register(crmEquipeRoutes);
  await app.register(crmAsaasRoutes);
  await app.register(crmInpiRoutes);
  await app.register(crmMensalidadesRoutes);
  await app.register(crmConversasRoutes);

  await app.listen({ port: config.port, host: '0.0.0.0' });
  logger.info(`Agente de pré-atendimento no ar na porta ${config.port}`);

  iniciarFollowups();
  iniciarAgendadas();
  iniciarNotificacoes();
  iniciarRadar();
  iniciarIntimacoes();
  iniciarRecorrencias();
  iniciarRegua();
  iniciarInpi();
  iniciarMensalidades();
}

main().catch((err) => {
  logger.error({ err }, 'Falha ao iniciar o servidor');
  process.exit(1);
});
