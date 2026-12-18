import { logger } from '../logger.js';
import type { Tenant, Conversation } from '../db/types.js';
import {
  getOrCreateConversation,
  conversaDeCliente,
  reabrirSeFechada,
  anotarContatoJaCliente,
  getConversation,
  getLastMessage,
  addMessage,
  getRecentMessages,
  upsertLead,
  markLeadEncaminhado,
  setConversationStatus,
  touchLeadActivity,
  ensureLead,
  marcarEtapaQualificado,
  registrarAtribuicao,
  touchConversa,
  chipSistema,
  promoverConversaEspelho,
} from '../db/repositories.js';
import { pensar } from '../agent/brain.js';
import { sendText } from '../evolution/client.js';
import { notificarAdvogado, notificarClienteAguardando } from '../notify/handoff.js';
import { enviarPushTenant } from './push.js';

/**
 * Miolo do atendimento: lê o histórico, pensa (IA), responde pelo WhatsApp,
 * atualiza a ficha e encaminha se qualificado. Usado tanto quando chega
 * mensagem nova do lead quanto ao "ativar a Júria" com pendência.
 */
async function conduzirConversa(
  tenant: Tenant,
  conversa: Conversation,
  contato: string,
  opcoes?: { ignorarJaCliente?: boolean },
): Promise<void> {
  const history = await getRecentMessages(conversa.id, 30);
  // Ajustes internos antes de ir para a IA:
  // - o caminho do anexo ("[arquivo:...]") sai do texto
  // - mensagem enviada pelo ADVOGADO via CRM vira 'assistant' com marcador,
  //   para a IA saber que não foi ela quem escreveu
  const historyIA = history.filter((m) => m.role !== 'sistema').map((m) => ({
    role: (m.role === 'advogado' ? 'assistant' : m.role) as 'user' | 'assistant',
    content:
      (m.role === 'advogado' ? '[mensagem enviada pelo advogado] ' : '') +
      (m.content.replace(/\[(arquivo|audio):[^\]]+\]/g, '').replace(/^🎙 /, '').trim() || m.content),
  }));
  const { reply, lead, prontoParaEncaminhar, jaECliente } = await pensar(tenant, historyIA, conversa.id);

  // A pessoa já é cliente e só quer notícia do caso: a Júria fica em silêncio
  // (não manda NADA pra ela) e o escritório é avisado — andamento de processo
  // não é assunto do pré-atendimento.
  // Não vale quando o escritório mandou a Júria atender (#atender) nem quando a
  // mensagem veio de clique em anúncio: aí é atendimento de lead, sempre.
  if (jaECliente && !opcoes?.ignorarJaCliente) {
    await chipSistema(conversa.id, 'Já é cliente e pediu notícia do processo — a Júria não respondeu. Atendimento com o escritório');
    // Primeiro o que não pode falhar em silêncio: tirar da fila da Júria e avisar o escritório.
    try {
      if (conversa.status !== 'encaminhado') await setConversationStatus(conversa.id, 'encaminhado');
    } catch (err) {
      // mesmo sem conseguir mudar o status, o escritório PRECISA ser avisado (segue abaixo)
      logger.error({ err, conversa: conversa.id }, 'Falha ao tirar a conversa da fila da Júria (cliente pedindo notícia)');
    }
    try {
      await notificarClienteAguardando(tenant, contato, lead.nome ?? null, lead.resumo_caso ?? null);
    } catch (err) {
      logger.error({ err, conversa: conversa.id }, 'Falha ao avisar o escritório do cliente aguardando');
    }
    enviarPushTenant(
      tenant.id,
      'qualificado',
      '🔵 Cliente pedindo notícia do processo',
      `${lead.nome ?? 'Um cliente'} já é cliente e escreveu pedindo novidades. A Júria não respondeu: é com o escritório.`,
    ).catch(() => {});
    try {
      await anotarContatoJaCliente(conversa.id, tenant.id, lead.nome, lead.resumo_caso);
    } catch (err) {
      logger.warn({ err, conversa: conversa.id }, 'Falha ao anotar na ficha que o contato já é cliente');
    }
    logger.info({ instance: tenant.evolution_instance, contato, conversa: conversa.id }, 'Contato já é cliente — Júria em silêncio, escritório avisado');
    return;
  }

  // Responde ao lead pelo WhatsApp
  const waIdResposta = await sendText(tenant.evolution_instance, contato, reply);
  await addMessage(conversa.id, 'assistant', reply, null, { waId: waIdResposta });
  logger.info(
    { instance: tenant.evolution_instance, contato, conversa: conversa.id },
    'Resposta enviada ao lead',
  );

  // Atualiza a ficha estruturada, se houver algo novo
  if (Object.keys(lead).length > 0) {
    await upsertLead(conversa.id, tenant.id, {
      nome: lead.nome,
      area_juridica: lead.area_juridica,
      resumo_caso: lead.resumo_caso,
      urgencia: lead.urgencia,
      qualificado: lead.qualificado ?? undefined,
      dados: lead.observacoes ? { observacoes: lead.observacoes } : undefined,
    });
  }

  // Encaminhamento: notifica o advogado uma única vez.
  // Dispara tanto pela flag explícita quanto por qualificado=true — a IA às
  // vezes marca só um dos dois, e um lead qualificado nunca pode se perder.
  const deveEncaminhar = prontoParaEncaminhar || lead.qualificado === true;
  if (deveEncaminhar && conversa.status !== 'encaminhado') {
    await chipSistema(conversa.id, 'Triagem concluída — Júria encaminhou pro escritório');
    await notificarAdvogado(tenant, contato, lead);
    await markLeadEncaminhado(conversa.id);
    await setConversationStatus(conversa.id, 'encaminhado');
    await marcarEtapaQualificado(conversa.id); // avança no funil do CRM
    // Push no celular: o momento de ouro — lead qualificado esperando contato
    enviarPushTenant(
      tenant.id,
      'qualificado',
      '✅ Triagem feita!',
      `${lead.nome ?? 'Lead'}${lead.area_juridica ? ` — ${lead.area_juridica}` : ''}. A Júria concluiu a triagem e encaminhou: hora de agir.`,
    ).catch(() => {});
  }
}

/**
 * "Ativar a Júria" para um contato (#atender, #voltar ou botão no CRM/painel):
 * reativa a conversa e, se a ÚLTIMA mensagem for do lead (pendência sem
 * resposta), a Júria responde na hora — sem esperar o lead escrever de novo.
 */
export async function ativarEResponderPendente(
  tenant: Tenant,
  contato: string,
): Promise<'respondido' | 'sem_pendencia' | 'sem_conversa'> {
  const conversa = await getConversation(tenant.id, contato);
  if (!conversa) return 'sem_conversa';
  if (conversa.status !== 'ativo') {
    await setConversationStatus(conversa.id, 'ativo');
    conversa.status = 'ativo';
  }
  const ultima = await getLastMessage(conversa.id);
  if (!ultima || ultima.role !== 'user') return 'sem_pendencia';
  await conduzirConversa(tenant, conversa, contato, { ignorarJaCliente: true }); // o escritório mandou atender
  return 'respondido';
}

/**
 * Fluxo principal de uma mensagem recebida de um lead:
 * salva -> pensa (IA) -> responde -> registra ficha -> notifica advogado se qualificado.
 */
export async function handleLeadMessage(
  tenant: Tenant,
  contato: string,
  nomeContato: string | null,
  texto: string,
  anuncio?: { id: string | null; titulo: string | null },
  extra?: { waId?: string | null; quoteTexto?: string | null; quoteRole?: string | null },
): Promise<void> {
  const conversa = await getOrCreateConversation(tenant.id, contato, nomeContato);
  // Conversa fechada pelo escritório: o contato escreveu de novo, então ela volta pras listas.
  if (await reabrirSeFechada(conversa, 'contato')) {
    enviarPushTenant(
      tenant.id,
      'qualificado',
      '🔁 Conversa fechada voltou',
      `${nomeContato || 'Um contato'} escreveu de novo. A conversa reabriu${conversa.espelho ? ' (aba Do celular)' : ' e está em "Precisam de você"'}.`,
    ).catch(() => {});
  }

  // Conversa "espelho" (aba Outros do CRM): a Júria NUNCA responde aqui —
  // só registra a mensagem pra thread ficar completa. Exceção: se a mensagem
  // chegou COM origem de anúncio (ctwa), o contato virou lead de verdade —
  // promove e segue pra triagem (vale pra importados e barrados antigos).
  if (conversa.espelho) {
    if (anuncio?.id) {
      await promoverConversaEspelho(conversa.id, 'ativo');
      await chipSistema(conversa.id, 'Chegou por anúncio — Júria assumiu a triagem');
      conversa.espelho = false;
      conversa.status = 'ativo';
    } else {
      await addMessage(conversa.id, 'user', texto, null, extra);
      await touchConversa(conversa.id);
      return;
    }
  }

  // Contato novo: a Júria acabou de iniciar a triagem — avisa o celular do escritório
  if (conversa.criadaAgora) {
    await chipSistema(conversa.id, 'Entrou pelo WhatsApp');
    enviarPushTenant(
      tenant.id,
      'novolead',
      '🚀 Novo lead na triagem',
      `${nomeContato || contato} chegou agora — a Júria já está atendendo.`,
    ).catch(() => {});
  }

  // Cliente fechado (lead em "Venda fechada"): a Júria não atua mais neste
  // contato, nem depois de expirar uma pausa — só registra a mensagem. Quem
  // responde é o escritório.
  if (!conversa.criadaAgora && (await conversaDeCliente(tenant.id, conversa.id))) {
    await addMessage(conversa.id, 'user', texto, null, extra);
    await touchLeadActivity(conversa.id);
    // Sai da fila da Júria de vez: no CRM aparece em "Precisam de você" e
    // deixa de ser candidata a follow-up.
    if (conversa.status !== 'encaminhado') await setConversationStatus(conversa.id, 'encaminhado');
    logger.info(
      { conversa: conversa.id, instance: tenant.evolution_instance },
      'Mensagem de cliente fechado — escritório responde (Júria fora desta conversa)',
    );
    return;
  }

  // Se um humano (advogado) assumiu, a IA não responde — só registra.
  // Exceção: se a janela de takeover expirou, a Júria reassume sozinha
  // (para o lead não ficar sem resposta caso o advogado tenha esquecido).
  if (conversa.status === 'pausado') {
    const janelaExpirou =
      conversa.pausado_ate != null && new Date(conversa.pausado_ate).getTime() < Date.now();
    if (!janelaExpirou) {
      logger.info(
        { conversa: conversa.id, instance: tenant.evolution_instance, contato },
        'Conversa pausada (advogado assumiu) — IA não responde',
      );
      await addMessage(conversa.id, 'user', texto, null, extra);
      await touchLeadActivity(conversa.id);
      return;
    }
    await setConversationStatus(conversa.id, 'ativo');
    conversa.status = 'ativo';
    await chipSistema(conversa.id, 'Janela de 24h expirou — Júria reassumiu a conversa');
    logger.info({ conversa: conversa.id }, 'Janela de takeover expirou — Júria reassumiu');
  }

  // Lead voltou depois do encerramento por inatividade: reabre a conversa.
  if (conversa.status === 'encerrado') {
    await setConversationStatus(conversa.id, 'ativo');
    conversa.status = 'ativo';
  }

  // Lead já encaminhado: o escritório assumiu — a Júria fica em silêncio.
  // A mensagem é registrada (aparece no painel/CRM), mas não há resposta
  // automática. Para reativar a Júria nesta conversa: #voltar.
  if (conversa.status === 'encaminhado') {
    await addMessage(conversa.id, 'user', texto, null, extra);
    await touchLeadActivity(conversa.id);
    logger.info(
      { conversa: conversa.id, instance: tenant.evolution_instance, contato },
      'Mensagem de lead encaminhado — escritório assume (Júria em silêncio)',
    );
    return;
  }

  await addMessage(conversa.id, 'user', texto, null, extra);
  await touchLeadActivity(conversa.id); // zera o ciclo de follow-ups
  await ensureLead(conversa.id, tenant.id, nomeContato); // entra no funil do CRM ("novo")

  // Atribuição do criativo (só grava na primeira mensagem do lead).
  try {
    await registrarAtribuicao(conversa.id, anuncio?.id ?? null, anuncio?.titulo ?? null, texto);
  } catch (err) {
    logger.warn({ err }, 'Falha ao registrar atribuição do criativo (migração pendente?)');
  }

  await conduzirConversa(tenant, conversa, contato, { ignorarJaCliente: !!anuncio?.id }); // veio de anúncio = lead novo
}
