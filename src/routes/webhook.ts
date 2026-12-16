import type { FastifyInstance } from 'fastify';
import { logger } from '../logger.js';
import {
  getTenantByInstance,
  pauseConversationByContact,
  resumeConversationByContact,
  getConversation,
  conversaDeCliente,
  reabrirSeFechada,
  getOrCreateConversation,
  registrarBloqueado,
  getOrCreateConversaEspelho,
  promoverConversaEspelho,
  addMessage,
  touchConversa,
  chipSistema,
} from '../db/repositories.js';
import { parseIncoming } from '../evolution/webhook.js';
import { getBase64FromMediaMessage, sendText, foiEnviadoPeloBot, foiEnviadoPeloCrm, tokenWebhookValido } from '../evolution/client.js';
import { config } from '../config.js';
import { marcarEntregaPorWaId } from '../db/repositories.js';
import { db } from '../db/client.js';
import { transcricaoAtiva, transcreverAudio } from '../agent/transcribe.js';
import { uploadAnexo, extensaoDoMime } from '../db/storage.js';
import { handleLeadMessage, ativarEResponderPendente } from '../core/conversation.js';
import { tratarWebhookAvisos } from '../asaas/regua.js';

const avisadosSemToken = new Set<string>();

export async function webhookRoutes(app: FastifyInstance): Promise<void> {
  // A Evolution API chama esta rota a cada mensagem recebida.
  app.post('/webhook/:instance', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const payload = req.body as any;

    // Responde 200 imediatamente para não estourar timeout do webhook;
    // o processamento acontece em background.
    reply.code(200).send({ ok: true });

    // Autenticidade: a Evolution chama com ?k=<token da instância>.
    // Token errado é sempre descartado; token ausente só é aceito até o
    // WEBHOOK_EXIGIR_TOKEN ser ligado (transição das instâncias antigas).
    const k = (req.query as any)?.k;
    if (k !== undefined) {
      if (!tokenWebhookValido(instance, k)) {
        logger.warn({ instance }, 'Webhook com token inválido — descartado');
        return;
      }
    } else if (config.webhookExigirToken) {
      logger.warn({ instance }, 'Webhook sem token — descartado (WEBHOOK_EXIGIR_TOKEN ligado)');
      return;
    } else if (!avisadosSemToken.has(instance)) {
      avisadosSemToken.add(instance);
      logger.warn({ instance }, 'Webhook sem token — reconfigure com POST /admin/evolution/:instance/webhook-ticks');
    }

    // WhatsApp de avisos e cobrança (2º número do escritório): só grava a
    // mensagem na conversa do cliente. NUNCA passa pela Júria — e, como é
    // instância nova, o token é sempre obrigatório.
    if (/^avisos-[0-9a-f]{32}$/.test(instance)) {
      if (k === undefined) return;
      try {
        await tratarWebhookAvisos(instance, payload);
      } catch (err) {
        logger.warn({ err: (err as Error).message, instance }, 'Falha no webhook do WhatsApp de avisos');
      }
      return;
    }

    try {
      // Ticks ✓✓: confirmações de entrega/leitura chegam como messages.update.
      // Processadas num bloco isolado — nunca tocam o fluxo de atendimento.
      const evento = String(payload?.event ?? '').toLowerCase().replace(/_/g, '.');
      if (evento === 'messages.update') {
        try {
          const tenantTicks = await getTenantByInstance(instance);
          if (!tenantTicks) return; // instância desconhecida não toca em nada
          const itens = Array.isArray(payload?.data) ? payload.data : [payload?.data].filter(Boolean);
          for (const it of itens) {
            const waId = it?.keyId ?? it?.key?.id ?? it?.messageId ?? null;
            const bruto = it?.status ?? it?.update?.status ?? it?.ack ?? null;
            if (!waId || bruto == null) continue;
            const st = String(bruto).toUpperCase();
            if (st === 'READ' || st === 'PLAYED' || st === '4' || st === '5') {
              await marcarEntregaPorWaId(String(waId), 'lida', tenantTicks.id);
            } else if (st === 'DELIVERY_ACK' || st === '3') {
              await marcarEntregaPorWaId(String(waId), 'entregue', tenantTicks.id);
            }
          }
        } catch (err) {
          logger.warn({ err, instance }, 'Falha ao processar ticks (messages.update)');
        }
        return;
      }

      const msg = parseIncoming(payload);
      if (!msg || msg.isGroup) return;

      // Mensagem enviada PELO número do escritório (fromMe):
      // se não foi a Júria que enviou, foi o ADVOGADO manualmente (texto ou
      // áudio) — a Júria pausa e deixa o humano assumir.
      // A pausa vale por TAKEOVER_HORAS e renova a cada mensagem manual; se a
      // janela expirar e o lead voltar a escrever, a Júria reassume sozinha.
      // Comandos do advogado no chat: "#pausar" (pausa sem prazo) e
      // "#voltar" (devolve a conversa para a Júria imediatamente).
      if (msg.fromMe) {
        const TAKEOVER_HORAS = 24;
        const ehManual =
          (msg.texto && !foiEnviadoPeloBot(instance, msg.contato, msg.texto)) || msg.isAudio;
        if (!ehManual) return;

        const tenant = await getTenantByInstance(instance);
        if (!tenant) return;

        const comando = (msg.texto ?? '').trim().toLowerCase();
        // Cliente fechado: nenhum comando devolve o contato pra Júria.
        if (comando === '#voltar' || comando === '#retomar' || comando === '#atender') {
          const convCmd = await getConversation(tenant.id, msg.contato);
          if (convCmd && (await conversaDeCliente(tenant.id, convCmd.id))) {
            await chipSistema(convCmd.id, 'Este contato já é cliente (Venda fechada) — a Júria não atende clientes');
            logger.info({ instance, contato: msg.contato }, `Comando ${comando} ignorado — contato é cliente fechado`);
            return;
          }
          // devolver pra Júria uma conversa que estava na aba Fechadas também a reabre
          await reabrirSeFechada(convCmd, 'escritorio');
        }
        if (comando === '#voltar' || comando === '#retomar') {
          const id = await resumeConversationByContact(tenant.id, msg.contato);
          if (id) logger.info({ instance, contato: msg.contato }, 'Comando #voltar — Júria reassumiu');
          return;
        }
        if (comando === '#pausar') {
          await pauseConversationByContact(tenant.id, msg.contato, null); // sem prazo
          const convPausar = await getConversation(tenant.id, msg.contato);
          if (convPausar) await chipSistema(convPausar.id, 'Você pausou a Júria nesta conversa (#pausar)');
          logger.info({ instance, contato: msg.contato }, 'Comando #pausar — Júria pausada sem prazo');
          return;
        }
        if (comando === '#atender') {
          // Ativa a Júria para este contato (útil no modo "só anúncios":
          // libera um contato que não veio de anúncio para ser atendido).
          const convAtender = await getOrCreateConversation(tenant.id, msg.contato, null);
          if (convAtender.espelho) await promoverConversaEspelho(convAtender.id);
          await resumeConversationByContact(tenant.id, msg.contato);
          await chipSistema(convAtender.id, 'Júria reativada pelo escritório (#atender)');
          logger.info({ instance, contato: msg.contato }, 'Comando #atender — Júria ativada para este contato');
          // Se o lead já mandou mensagem e ficou sem resposta, responde agora.
          try {
            const r = await ativarEResponderPendente(tenant, msg.contato);
            if (r === 'respondido')
              logger.info({ instance, contato: msg.contato }, '#atender — pendência do lead respondida');
          } catch (err) {
            logger.error({ err, instance }, 'Falha ao responder pendência após #atender');
          }
          return;
        }

        // Registro da mensagem manual na thread do CRM (caixa completa).
        // O que o PRÓPRIO CRM enviou (responder/agendada/grupo) já foi
        // gravado lá — o eco não duplica.
        const textoManual = msg.texto ?? (msg.isAudio ? '[áudio]' : '');
        const viaCrm =
          (!!msg.texto && foiEnviadoPeloCrm(instance, msg.contato, msg.texto)) ||
          (!!msg.isAudio && foiEnviadoPeloCrm(instance, msg.contato, '[áudio]'));
        let convManual = await getConversation(tenant.id, msg.contato);
        if (!convManual && textoManual) {
          // Advogado puxou papo com contato novo (ex.: cliente antigo do
          // CRM anterior) — nasce como conversa "Outros" (espelho).
          try {
            convManual = await getOrCreateConversaEspelho(tenant.id, msg.contato, null);
          } catch (err) {
            logger.warn({ err, instance }, 'Falha ao criar conversa "Outros" (migração pendente?)');
          }
        }
        // O escritório voltou a falar numa conversa fechada (pelo celular ou pelo CRM): ela reabre.
        if (textoManual) await reabrirSeFechada(convManual, 'escritorio');
        if (convManual && textoManual && !viaCrm) {
          await addMessage(convManual.id, 'advogado', textoManual, 'celular', { waId: msg.messageId });
          await touchConversa(convManual.id);
        }
        // Áudio gravado no celular do escritório: o "[áudio]" já está na conversa
        // (na hora e na ordem certa). Depois da pausa, o arquivo é guardado e o
        // registro ganha o player — baixar a mídia pode demorar.
        const audioDoCelular =
          !!convManual && !msg.texto && !!msg.isAudio && !viaCrm && !!msg.messageId && !/^status/i.test(msg.contato);
        const registrarAudioDoCelular = async (): Promise<void> => {
          if (!audioDoCelular || !convManual || !msg.messageId) return;
          try {
            // Sem transcrição: é áudio do próprio escritório, não gasta IA.
            const media = await getBase64FromMediaMessage(instance, msg.messageId);
            if (!media || !/^audio\//i.test(media.mimetype) || media.base64.length > 20_000_000) return;
            const pathAudio = `${tenant.id}/anexos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensaoDoMime(media.mimetype)}`;
            await uploadAnexo(pathAudio, media.base64, media.mimetype);
            const { error } = await db
              .from('messages')
              .update({ content: `[áudio][audio:${pathAudio}]` })
              .eq('conversation_id', convManual.id)
              .eq('wa_id', msg.messageId)
              .eq('role', 'advogado')
              .eq('content', '[áudio]');
            if (error) throw error;
          } catch (err) {
            logger.warn({ err, instance }, 'Falha ao guardar áudio do escritório (registro fica sem player)');
          }
        };

        if (convManual?.espelho) {
          await registrarAudioDoCelular();
          return; // espelho não tem Júria — nada a pausar
        }
        // Cliente fechado: a Júria já não atua nesta conversa — nada a pausar.
        if (convManual && (await conversaDeCliente(tenant.id, convManual.id))) {
          await registrarAudioDoCelular();
          return;
        }

        const ate = new Date(Date.now() + TAKEOVER_HORAS * 3600_000).toISOString();
        const pausada = await pauseConversationByContact(tenant.id, msg.contato, ate);
        if (pausada) {
          if (convManual) await chipSistema(convManual.id, 'Você assumiu a conversa · Júria pausada por 24h');
          logger.info(
            { instance, contato: msg.contato, ate },
            'Advogado assumiu a conversa — Júria pausada (janela renovável)',
          );
        }
        await registrarAudioDoCelular();
        return;
      }

      if (!msg.texto && !msg.isAudio && !msg.anexo) return; // ignora outros tipos de mídia

      const tenant = await getTenantByInstance(instance);
      if (!tenant) {
        logger.warn({ instance }, 'Webhook recebido para instância sem tenant ativo');
        return;
      }

      // Cliente "Somente CRM" não tem Júria — nunca responde (não deveria nem
      // ter instância no Evolution; guarda de segurança).
      if ((tenant.modo_atendimento ?? 'todos') === 'somente_crm') return;

      // Modo "só anúncios": em WhatsApp misto (clientes do dia a dia + leads),
      // a Júria só inicia atendimento de contato NOVO que venha de anúncio
      // (metadados do Meta) ou cuja 1ª mensagem contenha frase do anúncio.
      // Conversas já iniciadas seguem normalmente; #atender libera exceções.
      if ((tenant.modo_atendimento ?? 'todos') === 'so_anuncio') {
        const conversaExistente = await getConversation(tenant.id, msg.contato);
        // Conversa espelho conta como "contato novo" pra Júria: cada mensagem
        // reavalia a origem — senão um lead barrado uma vez (ou importado)
        // nunca mais seria atendido, nem mandando a frase do anúncio.
        if (!conversaExistente || conversaExistente.espelho) {
          const frases = (tenant.frases_anuncio ?? '')
            .split(',')
            .map((f) => f.trim().toLowerCase())
            .filter(Boolean);
          const bateFrase =
            !!msg.texto && frases.some((f) => (msg.texto as string).toLowerCase().includes(f));
          if (!msg.veioDeAnuncio && !bateFrase) {
            if (conversaExistente?.espelho) {
              // segue: handleLeadMessage grava na thread espelho (aba Do celular)
            } else {
              logger.info(
                { instance, contato: msg.contato },
                'Modo só-anúncios: contato sem origem de anúncio — Júria não responde',
              );
              const textoBloq = msg.texto ?? (msg.isAudio ? '[áudio]' : '[mídia]');
              await registrarBloqueado(tenant.id, msg.contato, textoBloq);
              // Caixa completa: a conversa aparece na aba "Outros" do CRM
              try {
                const esp = await getOrCreateConversaEspelho(tenant.id, msg.contato, msg.nomeContato);
                await reabrirSeFechada(esp, 'contato');
                await addMessage(esp.id, 'user', textoBloq);
                await touchConversa(esp.id);
              } catch (err) {
                logger.warn({ err, instance }, 'Falha ao espelhar conversa barrada (migração pendente?)');
              }
              return;
            }
          } else if (conversaExistente?.espelho) {
            // Contato espelhado chegou por anúncio: volta pro funil da Júria
            await promoverConversaEspelho(conversaExistente.id, 'ativo');
            await chipSistema(conversaExistente.id, 'Chegou por anúncio — Júria assumiu a triagem');
            logger.info({ instance, contato: msg.contato }, 'Conversa espelho promovida: origem de anúncio detectada');
          }
        }
      }

      let texto = msg.texto;

      // Mensagem de áudio: baixa da Evolution e transcreve
      if (!texto && msg.isAudio && msg.messageId) {
        // Cliente fechado: a Júria não manda NADA pra ele (nem "recebi seu
        // áudio") — o áudio só fica registrado e tocável pro escritório.
        const convAudio = await getConversation(tenant.id, msg.contato);
        const ehCliente = !!convAudio && (await conversaDeCliente(tenant.id, convAudio.id));
        if (!transcricaoAtiva() && !ehCliente) {
          await sendText(
            instance,
            msg.contato,
            'Recebi seu áudio! 🎙️ No momento consigo te atender melhor por *texto* — pode me escrever a sua dúvida?',
          );
          return;
        }
        const media = await getBase64FromMediaMessage(instance, msg.messageId);
        if (media) {
          if (transcricaoAtiva()) {
            try {
              texto = await transcreverAudio(media.base64, media.mimetype);
            } catch (err) {
              if (!ehCliente) throw err;
              logger.warn({ err, instance }, 'Falha ao transcrever áudio de cliente (segue só com o player)');
            }
          }
          if (texto) logger.info({ instance }, 'Áudio transcrito com sucesso');
          // Mensagem de voz tocável no CRM: guarda o áudio original no Storage
          // e marca a transcrição com 🎙 + [audio:...] (o marcador sai do texto
          // antes de ir pra IA; o CRM mostra o player).
          if ((texto || ehCliente) && media.base64.length <= 20_000_000) {
            try {
              const pathAudio = `${tenant.id}/anexos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensaoDoMime(media.mimetype)}`;
              await uploadAnexo(pathAudio, media.base64, media.mimetype);
              texto = texto ? `🎙 ${texto}[audio:${pathAudio}]` : `[áudio][audio:${pathAudio}]`;
            } catch (err) {
              logger.warn({ err, instance }, 'Falha ao guardar áudio do lead (seguindo só com a transcrição)');
            }
          }
        }
        if (!texto) {
          if (ehCliente) {
            texto = '[áudio]';
          } else {
            await sendText(
              instance,
              msg.contato,
              'Desculpe, não consegui entender o áudio. 😔 Pode tentar de novo ou me escrever por texto?',
            );
            return;
          }
        }
      }

      // Anexo (documento/foto): entra como marcador para a IA saber que chegou,
      // junto com a legenda, se houver. O ARQUIVO em si é baixado da Evolution
      // e guardado no Storage — o advogado baixa pela conversa no CRM.
      // O caminho vai embutido no marcador como "[arquivo:...]" (removido do
      // texto antes de ir para a IA).
      let marcadorAnexo = msg.anexo;
      if (msg.anexo && msg.messageId) {
        try {
          const media = await getBase64FromMediaMessage(instance, msg.messageId);
          if (media && media.base64.length <= 20_000_000) {
            const path = `${tenant.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensaoDoMime(media.mimetype)}`;
            await uploadAnexo(path, media.base64, media.mimetype);
            marcadorAnexo = `${msg.anexo}[arquivo:${path}]`;
            logger.info({ instance, path }, 'Anexo do lead salvo no storage');
          }
        } catch (err) {
          logger.warn({ err, instance }, 'Falha ao guardar anexo (seguindo só com o marcador)');
        }
      }
      if (marcadorAnexo) texto = texto ? `${marcadorAnexo} ${texto}` : marcadorAnexo;

      if (!texto) return;

      // Citação: o lead respondeu uma mensagem específica — resolve quem era
      // o autor da mensagem citada pelo id do WhatsApp (se estiver no banco).
      let quoteTexto: string | null = msg.quoteTexto;
      let quoteRole: string | null = null;
      if (msg.quoteStanzaId) {
        try {
          const { data: citadas } = await db
            .from('messages')
            .select('role, content, conversations!inner(tenant_id)')
            .eq('wa_id', msg.quoteStanzaId)
            .eq('conversations.tenant_id', tenant.id)
            .limit(1);
          const citada = (citadas ?? [])[0] as any;
          if (citada) {
            quoteRole = citada.role;
            if (!quoteTexto) quoteTexto = String(citada.content).slice(0, 500);
          }
        } catch {
          // coluna wa_id pode não existir ainda — segue com o texto do webhook
        }
      }

      await handleLeadMessage(
        tenant,
        msg.contato,
        msg.nomeContato,
        texto,
        {
          id: msg.anuncioId,
          titulo: msg.anuncioTitulo,
        },
        { waId: msg.messageId, quoteTexto, quoteRole: quoteRole ?? (quoteTexto ? 'advogado' : null) },
      );
    } catch (err) {
      logger.error({ err, instance }, 'Erro ao processar webhook');
    }
  });
}
