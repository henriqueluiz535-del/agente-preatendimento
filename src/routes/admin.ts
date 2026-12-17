import { baixarAnexoStorage } from '../db/storage.js';
import type { FastifyInstance } from 'fastify';
import { createHash, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { relatorioAuditoria } from '../core/auditoria.js';
import { createTenant, getTenantByInstance, listTenants, listLeads, listLeadMessages, desativarTenant, reativarTenant, updateTenant, resumoCrmTenant, listApelidosCriativo, setApelidoCriativo, engajamentoPorConversa, getOrCreateConversation, resumeConversationByContact, addMessage, ensureLead } from '../db/repositories.js';
import { createInstance, connectInstance, connectionState, logoutInstance, deleteInstance, sendText, webhookFind, webhookSet, urlWebhook } from '../evolution/client.js';
import { criarUsuarioCrm, escritorioJaTemUsuario, gerarSenhaAleatoria } from '../crm/auth.js';
import { gerarConvite, gerarAcessoDireto } from '../crm/convite.js';
import { loginEquipe, validarTokenEquipe, listarEquipe, criarMembro, removerMembro } from '../painel/equipe.js';
import {
  resumoCentral, feedCentral, radarCentral, salvarMeta,
  lancarVendaManual, lancarReuniaoManual, relatorioTenant, enviarPushAgencia,
} from '../core/central.js';
import { getVapid, endpointPushValido } from '../core/push.js';
import { importarOutros, importacaoEmAndamento } from '../core/importarOutros.js';
import { rodarRadar } from '../core/radarProcessos.js';
import { db } from '../db/client.js';
import { esquecerContaDoTenant } from '../asaas/servico.js';

interface CriarTenantBody {
  nome_escritorio: string;
  nome_advogado: string;
  nome_assistente?: string;
  email_advogado?: string; // login do CRM (plug and play)
  areas?: string[];
  tom?: string;
  instrucoes_customizadas?: string;
  criterios_qualificacao?: string;
  horario_atendimento?: string;
  whatsapp_advogado?: string;
  evolution_instance?: string;
  modo_atendimento?: string;
  apresentacao?: string;
  frases_anuncio?: string;
  somente_crm?: boolean;
}

/**
 * Normaliza número de WhatsApp brasileiro: remove tudo que não é dígito e
 * garante o DDI 55 (número local com DDD tem 10-11 dígitos).
 */
function normalizarWhatsapp(n?: string): string | null {
  if (!n) return null;
  const digitos = n.replace(/\D/g, '');
  if (!digitos) return null;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
}

/** Compara dois segredos em tempo constante (hash antes, para igualar tamanhos). */
function segredoIgual(recebido: unknown, esperado: string): boolean {
  if (typeof recebido !== 'string' || !recebido || !esperado) return false;
  const a = createHash('sha256').update(recebido).digest();
  const b = createHash('sha256').update(esperado).digest();
  return timingSafeEqual(a, b);
}

/** Nome de instância aceito (é usado em caminhos da Evolution API). */
const INSTANCIA_OK = /^[A-Za-z0-9_-]{1,64}$/;

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);
}

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  // Autenticação nas rotas /admin/*:
  //  - x-admin-key = ADMIN_API_KEY  -> papel "dono" (acesso total)
  //  - x-admin-token = login de equipe -> papel "operador" (sem excluir/
  //    desconectar escritórios e sem gestão de equipe)
  app.addHook('preHandler', async (req, reply) => {
    // Decide pela ROTA que o roteador casou, nunca pelo texto cru de req.url:
    // o roteador decodifica %XX no caminho (/%61dmin casa /admin/...) e
    // ignora a query string — comparar req.url deixava passar sem chave.
    const rota = req.routeOptions?.url ?? '';
    if (!rota.startsWith('/admin')) return;
    if (rota === '/admin/login') return; // rota pública de login

    // Instância vira caminho na Evolution API: só letras, números, - e _.
    const params = (req.params ?? {}) as Record<string, unknown>;
    if (typeof params.instance === 'string' && !INSTANCIA_OK.test(params.instance)) {
      reply.code(400).send({ error: 'instância inválida' });
      return;
    }

    // Chave só-leitura da auditoria de custo: vale APENAS para GET /admin/auditoria.
    if (
      req.method === 'GET' &&
      rota.startsWith('/admin/auditoria') &&
      segredoIgual(req.headers['x-auditoria-key'], config.auditoria.apiKey ?? '')
    ) {
      (req as any).papel = 'auditor';
      return;
    }

    if (segredoIgual(req.headers['x-admin-key'], config.adminApiKey)) {
      (req as any).papel = 'dono';
      return;
    }

    const token = req.headers['x-admin-token'];
    if (typeof token === 'string' && token) {
      const membro = await validarTokenEquipe(token);
      if (membro) {
        (req as any).papel = membro.papel;
        if (membro.papel !== 'dono') {
          const excluirTenant = req.method === 'DELETE' && rota === '/admin/tenants/:instance';
          const desconectar = req.method === 'POST' && rota.endsWith('/disconnect');
          const gerirEquipe = rota.startsWith('/admin/equipe');
          const acessoDireto = rota.startsWith('/admin/crm-acesso-direto');
          const metaCentral = rota.startsWith('/admin/central/meta');
          if (excluirTenant || desconectar || gerirEquipe || acessoDireto || metaCentral) {
            reply.code(403).send({ error: 'seu acesso não permite esta ação — fale com o administrador' });
            return;
          }
        }
        return;
      }
    }

    reply.code(401).send({ error: 'não autorizado' });
  });

  // Auditoria de custo da IA (dono ou chave só-leitura AUDITORIA_API_KEY).
  app.get('/admin/auditoria', async (req, reply) => {
    const papel = (req as any).papel;
    if (papel !== 'dono' && papel !== 'auditor') return reply.code(403).send({ error: 'somente o dono' });
    const dias = Math.min(90, Math.max(1, Number((req.query as any)?.dias) || 7));
    return reply.send(await relatorioAuditoria(dias));
  });

  // Login da equipe (e-mail + senha) — devolve token com validade de 30 dias
  app.post('/admin/login', async (req, reply) => {
    const { email, senha } = (req.body ?? {}) as { email?: string; senha?: string };
    if (!email || !senha) return reply.code(400).send({ error: 'informe e-mail e senha' });
    const r = await loginEquipe(email, senha);
    if (!r) return reply.code(401).send({ error: 'e-mail ou senha inválidos' });
    return reply.send(r);
  });

  // Gestão de equipe (somente dono — o hook bloqueia operadores)
  app.get('/admin/equipe', async (_req, reply) => {
    return reply.send({ equipe: await listarEquipe() });
  });
  app.post('/admin/equipe', async (req, reply) => {
    const { email, nome } = (req.body ?? {}) as { email?: string; nome?: string };
    if (!email?.trim()) return reply.code(400).send({ error: 'email é obrigatório' });
    const senha = await criarMembro(email, nome ?? '');
    logger.info({ email }, 'Membro da equipe criado/redefinido');
    return reply.send({ email: email.trim().toLowerCase(), senha });
  });
  app.delete('/admin/equipe/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    await removerMembro(id);
    return reply.send({ ok: true });
  });

  /**
   * Onboarding plug-and-play de um novo advogado:
   * 1. cria o tenant no banco
   * 2. cria a instância no Evolution (com webhook apontado para cá)
   * 3. retorna o QR Code para o advogado escanear
   */
  app.post('/admin/tenants', async (req, reply) => {
    const body = req.body as CriarTenantBody;
    if (!body?.nome_escritorio || !body?.nome_advogado) {
      return reply.code(400).send({ error: 'nome_escritorio e nome_advogado são obrigatórios' });
    }

    const instance =
      body.evolution_instance || `${slugify(body.nome_escritorio)}-${Date.now().toString(36)}`;
    if (!INSTANCIA_OK.test(instance)) {
      return reply.code(400).send({ error: 'nome de instância inválido (use letras, números, - e _)' });
    }

    // Cliente "Somente CRM": sem WhatsApp e sem Júria — não cria instância no
    // Evolution. O escritório usa apenas o CRM (leads manuais, agenda, funil).
    // Marcado via modo_atendimento='somente_crm' (nenhum webhook chega mesmo,
    // já que não existe número conectado).
    const somenteCrm = body.somente_crm === true;

    try {
      // 1. Cria a instância no Evolution (webhook já configurado)
      if (!somenteCrm) await createInstance(instance);

      // 2. Persiste o tenant
      const tenant = await createTenant({
        nome_escritorio: body.nome_escritorio,
        nome_advogado: body.nome_advogado,
        // O nome da assistente é padronizado: Júria em todos os escritórios.
        nome_assistente: 'Júria',
        areas: body.areas ?? [],
        tom: body.tom ?? 'cordial, profissional e acolhedor',
        instrucoes_customizadas: body.instrucoes_customizadas ?? '',
        criterios_qualificacao: body.criterios_qualificacao ?? '',
        horario_atendimento: body.horario_atendimento ?? 'Segunda a sexta, das 9h às 18h',
        whatsapp_advogado: normalizarWhatsapp(body.whatsapp_advogado),
        evolution_instance: instance,
        ...(somenteCrm ? { modo_atendimento: 'somente_crm' } : {}),
      });

      // 3. Cria o acesso ao CRM (plug and play), se veio e-mail
      let crm: { email: string; senha: string } | null = null;
      if (body.email_advogado?.trim()) {
        const senha = gerarSenhaAleatoria();
        try {
          await criarUsuarioCrm(tenant.id, body.email_advogado, senha, body.nome_advogado);
          crm = { email: body.email_advogado.trim().toLowerCase(), senha };
        } catch (e: any) {
          if (e?.code !== 'EMAIL_OUTRO_ESCRITORIO') throw e;
          logger.warn({ tenant: tenant.id }, 'E-mail do advogado já pertence a outro escritório — acesso ao CRM não criado');
        }
      }

      // 3.5. Onboarding semeado: o CRM nunca nasce vazio — demandas de
      // boas-vindas ensinam os primeiros passos (melhor-esforço).
      try {
        await db.from('crm_demandas').insert([
          {
            tenant_id: tenant.id,
            titulo: '👋 Bem-vindo ao seu CRM — comece por aqui',
            descricao:
              'Explore o Painel (resumo do seu dia), o Funil e a aba Conversas. Qualquer dúvida, chame a gente na aba Suporte — respondemos por dentro do sistema. Pra concluir esta tarefa, arraste o card pra "Concluídas". 😉',
            status: 'a_fazer',
          },
          {
            tenant_id: tenant.id,
            titulo: '📱 Instale o CRM no celular (vira aplicativo)',
            descricao:
              'No Android, o navegador oferece "Instalar". No iPhone: Safari → Compartilhar → Adicionar à Tela de Início. Depois ative os avisos em Meu perfil → Notificações no celular — novo lead, reunião e parcela atrasada chegam como notificação.',
            status: 'a_fazer',
          },
          {
            tenant_id: tenant.id,
            titulo: '⚡ Crie sua primeira mensagem rápida',
            descricao:
              'Aba Conversas → botão ⚡ → + Nova. Cadastre o que vocês mais repetem (valores, endereço, lista de documentos) e envie com 2 cliques — aceita texto, imagem, vídeo, áudio e PDF.',
            status: 'a_fazer',
          },
        ]);
      } catch {
        // semear é cortesia — nunca derruba o onboarding
      }

      if (somenteCrm) {
        return reply.send({
          tenant: { id: tenant.id, evolution_instance: instance },
          somente_crm: true,
          crm,
          instrucao: 'Escritório criado no modo Somente CRM. Gere o link de convite em "Acesso CRM" no card.',
        });
      }

      // 4. Busca o QR Code de conexão
      const qr = await connectInstance(instance);

      return reply.send({
        tenant: { id: tenant.id, evolution_instance: instance },
        // qr.base64 / qr.code dependendo da versão da Evolution — devolvemos tudo.
        qrcode: qr,
        crm,
        instrucao: 'Peça ao advogado para escanear o QR Code no WhatsApp > Aparelhos conectados.',
      });
    } catch (err) {
      logger.error({ err, instance }, 'Falha no onboarding do tenant');
      return reply.code(500).send({ error: 'falha ao criar tenant', detalhe: String(err) });
    }
  });

  // Listar todos os advogados (tenants)
  app.get('/admin/tenants', async (_req, reply) => {
    const tenants = await listTenants();
    return reply.send({ tenants });
  });

  // Listar leads (opcionalmente filtrando por tenant_id).
  // Cada lead com conversa ganha o campo "engajou": o lead respondeu depois
  // da primeira mensagem da Júria? (métrica de aproveitamento do 1º contato)
  app.get('/admin/leads', async (req, reply) => {
    const { tenant_id } = req.query as { tenant_id?: string };
    const leads = await listLeads(tenant_id);
    try {
      const convIds = leads.map((l: any) => l.conversation_id).filter(Boolean);
      const eng = await engajamentoPorConversa(convIds);
      for (const l of leads as any[]) {
        l.engajou = l.conversation_id ? (eng[l.conversation_id] ?? false) : null;
      }
    } catch (err) {
      logger.warn({ err }, 'Falha ao calcular engajamento do 1º contato (seguindo sem)');
    }
    return reply.send({ leads });
  });

  // Apelidos dos criativos (renomear no relatório de anúncios).
  // Tolerante à migração pendente: sem a tabela, devolve mapa vazio.
  app.get('/admin/criativos/apelidos', async (_req, reply) => {
    try {
      return reply.send({ apelidos: await listApelidosCriativo() });
    } catch (err) {
      logger.warn({ err }, 'Tabela criativo_apelidos indisponível (migração pendente?)');
      return reply.send({ apelidos: {} });
    }
  });
  app.post('/admin/criativos/apelido', async (req, reply) => {
    const { chave, apelido } = (req.body ?? {}) as { chave?: string; apelido?: string };
    if (!chave?.trim()) return reply.code(400).send({ error: 'chave é obrigatória' });
    try {
      await setApelidoCriativo(chave.trim(), apelido ?? '');
      return reply.send({ ok: true });
    } catch (err) {
      logger.error({ err }, 'Falha ao salvar apelido do criativo');
      return reply
        .code(500)
        .send({ error: 'não consegui salvar — a migração dos apelidos já foi rodada no Supabase?' });
    }
  });

  // Link mágico de acesso direto ao CRM (sem senha) — SOMENTE chave mestra.
  // O link vale 1 ano e loga como o usuário do e-mail informado.
  app.get('/admin/crm-acesso-direto', async (req, reply) => {
    const { email } = req.query as { email?: string };
    if (!email?.trim()) return reply.code(400).send({ error: 'informe o email' });
    const token = gerarAcessoDireto(email);
    const host = req.headers.host ?? 'juria.henriquecerdigital.com';
    return reply.send({ link: `https://${host}/crm?acesso=${token}`, validade_dias: 365 });
  });

  // "Ver CRM" do painel: entra no CRM de um escritório como conta interna
  // da HENRIQUECER (suporte), sem senha — pra agência ver como está.
  // Disponível pra dono e operadores do painel.
  app.get('/admin/tenants/:instance/crm-link', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    const emailInterno = `suporte+${tenant.id}@henriquecer.crm`;
    await criarUsuarioCrm(tenant.id, emailInterno, gerarSenhaAleatoria(), 'HENRIQUECER · Suporte');
    // Link da conta de SUPORTE: é aberto na hora pelo operador, então vale só 2h
    // (um operador removido não guarda acesso de um ano a todos os escritórios).
    const token = gerarAcessoDireto(emailInterno, 2 * 3600_000);
    const host = req.headers.host ?? 'juria.henriquecerdigital.com';
    logger.info({ instance }, 'Painel abriu o CRM do escritório (conta interna de suporte)');
    return reply.send({ link: `https://${host}/crm?acesso=${token}` });
  });

  // ================= CENTRAL HENRIQUECER (cockpit da agência) =================
  app.get('/admin/central', async (_req, reply) => {
    const [resumo, feed, radar] = await Promise.all([resumoCentral(), feedCentral(), radarCentral()]);
    return reply.send({ ...resumo, feed, radar });
  });

  app.post('/admin/central/meta', async (req, reply) => {
    const b = (req.body ?? {}) as any;
    const valor = Number(b.valor);
    const ano = Number(b.ano) || new Date().getFullYear() + 1;
    if (!Number.isFinite(valor) || valor < 0) return reply.code(400).send({ error: 'informe a meta' });
    await salvarMeta(valor, ano);
    return reply.send({ ok: true });
  });

  // Lançamento manual — pro cliente que não preenche o CRM (relatório de sexta)
  app.post('/admin/central/venda', async (req, reply) => {
    const b = (req.body ?? {}) as any;
    const tenant = await getTenantByInstance(String(b.instance ?? ''));
    if (!tenant) return reply.code(404).send({ error: 'escritório não encontrado' });
    try {
      const r = await lancarVendaManual(tenant.id, b);
      logger.info({ instance: b.instance, valor: r.valor }, 'Venda lançada manualmente pela agência');
      return reply.send({ ok: true, ...r });
    } catch (err: any) {
      return reply.code(500).send({ error: err.message });
    }
  });

  app.post('/admin/central/reuniao', async (req, reply) => {
    const b = (req.body ?? {}) as any;
    const tenant = await getTenantByInstance(String(b.instance ?? ''));
    if (!tenant) return reply.code(404).send({ error: 'escritório não encontrado' });
    try {
      await lancarReuniaoManual(tenant.id, b);
      logger.info({ instance: b.instance }, 'Reunião lançada manualmente pela agência');
      return reply.send({ ok: true });
    } catch (err: any) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Relatório por escritório (semana/mês — o do grupo de sexta)
  app.get('/admin/tenants/:instance/relatorio', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const { de, ate } = req.query as { de?: string; ate?: string };
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    const deISO = de && !Number.isNaN(Date.parse(de)) ? new Date(de).toISOString() : new Date(Date.now() - 7 * 86400_000).toISOString();
    const ateISO = ate && !Number.isNaN(Date.parse(ate)) ? new Date(ate).toISOString() : new Date().toISOString();
    const r = await relatorioTenant(tenant.id, deISO, ateISO);
    return reply.send({ escritorio: tenant.nome_escritorio, de: deISO, ate: ateISO, ...r });
  });

  // ---------- push do time da agência ----------
  app.get('/admin/push/chave', async (_req, reply) => {
    const chaves = await getVapid();
    if (!chaves) return reply.code(503).send({ error: 'push indisponível (migração pendente)' });
    return reply.send({ publicKey: chaves.publicKey });
  });

  app.post('/admin/push/sub', async (req, reply) => {
    const b = (req.body ?? {}) as any;
    const endpoint = String(b.endpoint ?? '');
    const p256dh = String(b.keys?.p256dh ?? '');
    const authKey = String(b.keys?.auth ?? '');
    if (!endpointPushValido(endpoint) || !p256dh || !authKey) {
      return reply.code(400).send({ error: 'inscrição inválida' });
    }
    const prefs = typeof b.prefs === 'object' && b.prefs ? b.prefs : {};
    const { error } = await db
      .from('agencia_push_subs')
      .upsert({ email: String(b.email ?? ''), endpoint, p256dh, auth: authKey, prefs }, { onConflict: 'endpoint' });
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  app.patch('/admin/push/sub', async (req, reply) => {
    const b = (req.body ?? {}) as any;
    const endpoint = String(b.endpoint ?? '');
    if (!endpoint) return reply.code(400).send({ error: 'endpoint é obrigatório' });
    const prefs = typeof b.prefs === 'object' && b.prefs ? b.prefs : {};
    const { error } = await db.from('agencia_push_subs').update({ prefs }).eq('endpoint', endpoint);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  app.delete('/admin/push/sub', async (req, reply) => {
    const endpoint = String(((req.body ?? {}) as any).endpoint ?? '');
    if (endpoint) await db.from('agencia_push_subs').delete().eq('endpoint', endpoint);
    return reply.send({ ok: true });
  });

  app.post('/admin/push/teste', async (_req, reply) => {
    await enviarPushAgencia('teste', '🔔 Central HENRIQUECER ativa!', 'Os avisos da operação vão chegar assim.');
    return reply.send({ ok: true });
  });

  // Iniciar atendimento da Júria com um contato (resgate de lead que ficou
  // invisível — ex: barrado pelo modo só-anúncios). A Júria manda a PRIMEIRA
  // mensagem (gancho) pelo WhatsApp do escritório, a conversa fica registrada
  // e as respostas do lead seguem o fluxo normal.
  app.post('/admin/tenants/:instance/iniciar', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const b = (req.body ?? {}) as { contato?: string; mensagem?: string };
    const contato = (b.contato ?? '').replace(/\D/g, '');
    if (!contato || contato.length < 10) return reply.code(400).send({ error: 'informe o contato (DDI+DDD+número)' });
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    if (tenant.modo_atendimento === 'somente_crm') {
      return reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado (Somente CRM)' });
    }
    const conversa = await getOrCreateConversation(tenant.id, contato, null);
    await resumeConversationByContact(tenant.id, contato);
    const area = tenant.areas?.length ? ` sobre ${tenant.areas[0]}` : '';
    const texto =
      b.mensagem?.trim() ||
      `Olá! Sou a Júria, assistente ${tenant.apresentacao === 'escritorio' ? `do escritório ${tenant.nome_escritorio}` : `de ${tenant.nome_advogado}`} 😊 Vi seu contato${area} — me conta rapidinho: o que está acontecendo?`;
    try {
      await sendText(instance, contato, texto);
    } catch (err) {
      logger.error({ err, instance, contato }, 'Falha ao iniciar atendimento (envio)');
      return reply.code(502).send({ error: 'não consegui enviar — o WhatsApp do escritório está conectado?' });
    }
    await addMessage(conversa.id, 'assistant', texto);
    await ensureLead(conversa.id, tenant.id, null); // aparece no painel e no CRM
    logger.info({ instance, contato }, 'Atendimento iniciado pela Júria via comando');
    return reply.send({ ok: true, contato, enviado: texto });
  });

  // Importação única dos chats antigos do WhatsApp pra aba "Outros" do CRM.
  // Roda em SEGUNDO PLANO: contas grandes levam vários minutos e estouravam
  // o timeout do proxy quando a resposta esperava tudo terminar (502).
  app.post('/admin/tenants/:instance/importar-outros', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    if (tenant.modo_atendimento === 'somente_crm' || !tenant.evolution_instance) {
      return reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado' });
    }
    if (importacaoEmAndamento(tenant.id)) {
      return reply.code(409).send({ error: 'a importação deste escritório já está rodando — aguarde alguns minutos' });
    }
    importarOutros(tenant)
      .then((r) => logger.info({ instance, ...r }, 'Importação em segundo plano concluída'))
      .catch((err) => logger.error({ err, instance }, 'Falha na importação de conversas antigas'));
    return reply.send({ ok: true, background: true });
  });

  // ---------- Sugestões dos escritórios (caixa de feedback do CRM) ----------
  app.get('/admin/sugestoes', async (_req, reply) => {
    const { data, error } = await db
      .from('crm_sugestoes')
      .select('*, tenants(nome_escritorio)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return reply.send({ sugestoes: [], pendenteMigracao: true });
    return reply.send({ sugestoes: data ?? [] });
  });

  app.patch('/admin/sugestoes/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (['recebida', 'em_analise', 'feita', 'descartada'].includes(b.status)) patch.status = b.status;
    if (b.resposta !== undefined) patch.resposta = String(b.resposta).slice(0, 1000) || null;
    const { error } = await db.from('crm_sugestoes').update(patch).eq('id', id);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  // ---------- Radar DataJud: disparo manual (teste/diagnóstico) ----------
  // ---------- Ticks ✓✓: webhook da Evolution precisa mandar MESSAGES_UPDATE ----------
  // GET: mostra a config atual do webhook da instância (conferir antes).
  app.get('/admin/evolution/:instance/webhook', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    try {
      const atual = await webhookFind(instance);
      return reply.send({ atual });
    } catch (err: any) {
      return reply.code(502).send({ error: err?.message ?? 'falha ao consultar a Evolution' });
    }
  });
  // POST: liga MESSAGES_UPDATE preservando a config atual (merge, não substitui).
  app.post('/admin/evolution/:instance/webhook-ticks', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    try {
      const atual = await webhookFind(instance);
      const base = atual?.webhook ?? atual ?? {};
      const url = base?.url;
      if (!url) return reply.code(400).send({ error: 'webhook atual sem URL — confira no GET', atual });
      const eventos: string[] = Array.isArray(base?.events) ? [...base.events] : [];
      for (const ev of ['MESSAGES_UPSERT', 'MESSAGES_UPDATE']) {
        if (!eventos.includes(ev)) eventos.push(ev);
      }
      // Aproveita para assinar o webhook: a URL passa a levar o token ?k=.
      const corpo: any = { webhook: { enabled: true, url: urlWebhook(instance, String(url)), events: eventos } };
      if (base?.webhookByEvents !== undefined) corpo.webhook.byEvents = base.webhookByEvents;
      if (base?.byEvents !== undefined) corpo.webhook.byEvents = base.byEvents;
      if (base?.webhookBase64 !== undefined) corpo.webhook.base64 = base.webhookBase64;
      if (base?.base64 !== undefined) corpo.webhook.base64 = base.base64;
      const resultado = await webhookSet(instance, corpo);
      logger.info({ instance, eventos }, 'Webhook da Evolution atualizado com MESSAGES_UPDATE (ticks)');
      return reply.send({ ok: true, enviado: corpo, resultado });
    } catch (err: any) {
      return reply.code(502).send({ error: err?.message ?? 'falha ao configurar webhook na Evolution' });
    }
  });

  app.post('/admin/radar/rodar', async (_req, reply) => {
    rodarRadar()
      .then((r) => logger.info(r, 'Radar manual concluído'))
      .catch((err) => logger.error({ err }, 'Radar manual falhou'));
    return reply.send({ ok: true, background: true });
  });

  // ---------- Suporte: canal direto com os escritórios (aba Suporte do CRM) ----------
  app.get('/admin/suporte', async (_req, reply) => {
    const { data, error } = await db
      .from('crm_suporte_mensagens')
      .select('tenant_id, autor, autor_nome, texto, created_at, lida_suporte, tenants(nome_escritorio)')
      .order('created_at', { ascending: false })
      .limit(400);
    if (error) return reply.send({ threads: [], pendenteMigracao: true });
    const porTenant = new Map<string, any>();
    for (const m of (data ?? []) as any[]) {
      const t = m.tenant_id as string;
      if (!porTenant.has(t)) {
        porTenant.set(t, {
          tenant_id: t,
          escritorio: m.tenants?.nome_escritorio ?? '—',
          ultima: { autor: m.autor, texto: m.texto, created_at: m.created_at },
          nao_lidas: 0,
        });
      }
      if (m.autor === 'escritorio' && !m.lida_suporte) porTenant.get(t).nao_lidas++;
    }
    return reply.send({ threads: [...porTenant.values()] });
  });

  app.get('/admin/suporte/:tenantId', async (req, reply) => {
    const { tenantId } = req.params as { tenantId: string };
    const { data, error } = await db
      .from('crm_suporte_mensagens')
      .select('id, autor, autor_nome, texto, created_at')
      .eq('tenant_id', tenantId)
      .order('created_at')
      .limit(300);
    if (error) return reply.code(500).send({ error: error.message });
    await db
      .from('crm_suporte_mensagens')
      .update({ lida_suporte: true })
      .eq('tenant_id', tenantId)
      .eq('autor', 'escritorio')
      .eq('lida_suporte', false);
    return reply.send({ mensagens: data ?? [] });
  });

  // Print/áudio/anexo de um "Reportar problema": a agência só baixa o que está na
  // pasta de SUPORTE do escritório — documentos dos clientes continuam só no CRM.
  app.get('/admin/suporte/:tenantId/arquivo', async (req, reply) => {
    const { tenantId } = req.params as { tenantId: string };
    const { path } = req.query as { path?: string };
    if (!/^[0-9a-f-]{36}$/i.test(tenantId) || !path || !new RegExp(`^${tenantId}/suporte/[A-Za-z0-9._-]{1,120}$`).test(path) || path.includes('..'))
      return reply.code(400).send({ error: 'arquivo inválido' });
    const arq = await baixarAnexoStorage(path);
    if (!arq) return reply.code(404).send({ error: 'arquivo não encontrado' });
    return reply
      .header('Content-Type', arq.contentType)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; sandbox")
      .header('Cache-Control', 'private, no-store')
      .send(arq.bytes);
  });

  app.post('/admin/suporte/:tenantId', async (req, reply) => {
    const { tenantId } = req.params as { tenantId: string };
    const texto = String(((req.body ?? {}) as any).texto ?? '').trim();
    if (!texto) return reply.code(400).send({ error: 'escreva a mensagem' });
    if (texto.length > 2000) return reply.code(400).send({ error: 'mensagem longa demais' });
    const { data: tOk } = await db.from('tenants').select('id').eq('id', tenantId).maybeSingle();
    if (!tOk) return reply.code(404).send({ error: 'escritório não encontrado' });
    const { data, error } = await db
      .from('crm_suporte_mensagens')
      .insert({ tenant_id: tenantId, autor: 'henriquecer', autor_nome: 'Suporte HENRIQUECER', texto, lida_suporte: true })
      .select('id, autor, autor_nome, texto, created_at')
      .single();
    if (error) return reply.code(400).send({ error: 'rode a migração v2.4 (chat interno) no Supabase' });
    return reply.send({ mensagem: data });
  });

  // Resumo do CRM do escritório (acompanhamento da entrega pela agência)
  app.get('/admin/tenants/:instance/crm-resumo', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const { dias } = req.query as { dias?: string };
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    const nDias = Math.min(Math.max(Number(dias) || 30, 1), 365);
    return reply.send(await resumoCrmTenant(tenant.id, nDias));
  });

  // Conversa completa de um lead (ficha aberta no painel)
  app.get('/admin/leads/:id/mensagens', async (req, reply) => {
    const { id } = req.params as { id: string };
    const mensagens = await listLeadMessages(id);
    return reply.send({ mensagens });
  });

  // Criar/redefinir acesso ao CRM de um tenant já existente
  app.post('/admin/tenants/:instance/crm-user', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const { email } = (req.body ?? {}) as { email?: string };
    if (!email?.trim()) return reply.code(400).send({ error: 'email é obrigatório' });
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    // Redefinir a senha de quem JÁ tem acesso entrega a conta dessa pessoa (inclusive o financeiro
    // e o Asaas do escritório): só o dono da agência faz. Operador só cria acesso novo.
    const papelPainel = (req as any).papel as string | undefined;
    let papelNovo: string | undefined;
    if (papelPainel !== 'dono') {
      const { data: jaTem, error: eJa } = await db.from('crm_usuarios').select('id').eq('email', email.trim().toLowerCase()).maybeSingle();
      if (eJa) return reply.code(500).send({ error: 'não consegui conferir o e-mail agora — tente de novo' });
      if (jaTem) return reply.code(403).send({ error: 'este e-mail já tem acesso — só o administrador da agência redefine a senha' });
      // escritório que já tem gente: o acesso novo nasce como advogado (o administrador de lá promove)
      try {
        if (await escritorioJaTemUsuario(tenant.id)) papelNovo = 'advogado';
      } catch {
        return reply.code(500).send({ error: 'não consegui conferir a equipe do escritório agora — tente de novo' });
      }
    }
    const senha = gerarSenhaAleatoria();
    try {
      await criarUsuarioCrm(tenant.id, email, senha, tenant.nome_advogado, papelNovo);
      logger.info({ tenant: tenant.id, email: email.trim().toLowerCase(), papelPainel: papelPainel ?? null, papelNovo: papelNovo ?? 'padrão' }, 'Painel: acesso ao CRM criado ou redefinido');
    } catch (e: any) {
      if (e?.code === 'EMAIL_OUTRO_ESCRITORIO') return reply.code(409).send({ error: e.message });
      throw e;
    }
    return reply.send({ crm: { email: email.trim().toLowerCase(), senha } });
  });

  // Link de convite para o advogado criar o próprio acesso ao CRM (válido 7 dias)
  app.get('/admin/tenants/:instance/convite', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    const token = gerarConvite(tenant.id);
    const host = req.headers.host ?? 'juria.henriquecerdigital.com';
    return reply.send({ link: `https://${host}/crm?convite=${token}`, validade_dias: 7 });
  });

  // Reemitir QR Code (caso expire antes de conectar)
  app.get('/admin/tenants/:instance/qrcode', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    const qr = await connectInstance(instance);
    return reply.send({ qrcode: qr });
  });

  // Status da conexão do WhatsApp (open = conectado)
  app.get('/admin/tenants/:instance/status', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const state = await connectionState(instance);
    return reply.send(state);
  });

  // Editar dados cadastrais de um escritório (sem mexer na conexão do WhatsApp).
  app.patch('/admin/tenants/:instance', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const b = (req.body ?? {}) as Partial<CriarTenantBody>;
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    const patch: Record<string, unknown> = {};
    if (b.nome_escritorio?.trim()) patch.nome_escritorio = b.nome_escritorio.trim();
    if (b.nome_advogado?.trim()) patch.nome_advogado = b.nome_advogado.trim();
    if (b.areas !== undefined) patch.areas = b.areas;
    if (b.whatsapp_advogado !== undefined) {
      const novoZap = normalizarWhatsapp(b.whatsapp_advogado);
      // é pra esse número que vai a senha nova do "Esqueci a senha": trocar é com o dono da agência
      if (novoZap !== (tenant.whatsapp_advogado ?? '') && (req as any).papel !== 'dono') {
        return reply.code(403).send({ error: 'só o administrador da agência troca o WhatsApp do advogado' });
      }
      patch.whatsapp_advogado = novoZap;
    }
    if (b.instrucoes_customizadas !== undefined) patch.instrucoes_customizadas = b.instrucoes_customizadas;
    if (b.modo_atendimento !== undefined) {
      if (!['todos', 'so_anuncio'].includes(b.modo_atendimento)) {
        return reply.code(400).send({ error: 'modo_atendimento inválido' });
      }
      patch.modo_atendimento = b.modo_atendimento;
    }
    if (b.apresentacao !== undefined) {
      if (!['advogado', 'escritorio'].includes(b.apresentacao)) {
        return reply.code(400).send({ error: 'apresentacao inválida' });
      }
      patch.apresentacao = b.apresentacao;
    }
    if (b.frases_anuncio !== undefined) patch.frases_anuncio = b.frases_anuncio;
    if (Object.keys(patch).length === 0) return reply.code(400).send({ error: 'nada para atualizar' });
    await updateTenant(tenant.id, patch);
    logger.info({ instance, patch: Object.keys(patch) }, 'Tenant atualizado pelo painel');
    return reply.send({ ok: true });
  });

  // Desconectar o WhatsApp (logout) sem excluir o escritório.
  // Para reconectar, basta gerar um novo QR em "Conectar / QR".
  app.post('/admin/tenants/:instance/disconnect', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    try {
      await logoutInstance(instance);
      return reply.send({ ok: true });
    } catch (err) {
      logger.error({ err, instance }, 'Falha ao desconectar o WhatsApp da instância');
      return reply.code(500).send({ error: 'falha ao desconectar', detalhe: String(err) });
    }
  });

  // Reativar escritório excluído (cliente que voltou): o histórico, o CRM e o
  // login continuam os mesmos. Recria o WhatsApp no Evolution e devolve o QR.
  app.post('/admin/tenants/:instance/reativar', async (req, reply) => {
    if ((req as any).papel !== 'dono') return reply.code(403).send({ error: 'somente o dono' });
    const { instance } = req.params as { instance: string };
    const tenant = await reativarTenant(instance);
    if (!tenant) return reply.code(404).send({ error: 'escritório não encontrado' });
    if (tenant.modo_atendimento === 'somente_crm') return reply.send({ ok: true, instrucao: 'Somente CRM: já pode entrar.' });
    try {
      await createInstance(instance);
    } catch (err) {
      logger.warn({ err, instance }, 'Instância já existia ao reativar (seguindo)');
    }
    const qr = await connectInstance(instance).catch(() => null);
    logger.info({ instance, tenant: tenant.nome_escritorio }, 'Escritório reativado');
    return reply.send({ ok: true, qrcode: qr, instrucao: 'Escaneie o QR (ou use o botão de QR no painel).' });
  });

  // Excluir escritório: desconecta o WhatsApp, apaga a instância no Evolution
  // e desativa o tenant. O histórico (leads/conversas) permanece no banco.
  app.delete('/admin/tenants/:instance', async (req, reply) => {
    const { instance } = req.params as { instance: string };
    const tenant = await getTenantByInstance(instance);
    if (!tenant) return reply.code(404).send({ error: 'tenant não encontrado' });
    try {
      await logoutInstance(instance);
    } catch (err) {
      // Instância pode já estar desconectada — segue a exclusão.
      logger.warn({ err, instance }, 'Logout falhou durante exclusão (seguindo)');
    }
    try {
      await deleteInstance(instance);
    } catch (err) {
      logger.warn({ err, instance }, 'Delete da instância falhou durante exclusão (seguindo)');
    }
    // o 2º número (avisos e cobrança), se existir, sai junto — senão ficaria uma sessão de WhatsApp órfã
    try {
      const { data: asaas } = await db.from('crm_asaas_config').select('instancia_avisos').eq('tenant_id', tenant.id).maybeSingle();
      const avisos = (asaas as any)?.instancia_avisos;
      if (avisos) {
        await logoutInstance(avisos).catch(() => undefined);
        await deleteInstance(avisos).catch(() => undefined);
      }
    } catch {
      // tabela ainda não existe: nada a limpar
    }
    try {
      await esquecerContaDoTenant(tenant.id); // tira o webhook do Asaas e apaga a chave guardada
    } catch (err) {
      logger.error({ err: (err as Error).message, instance }, 'Exclusão: não consegui apagar a chave do Asaas — apague pelo banco (crm_asaas_config)');
    }
    await desativarTenant(tenant.id);
    logger.info({ instance, tenant: tenant.nome_escritorio }, 'Escritório excluído (tenant desativado)');
    return reply.send({ ok: true });
  });
}
