import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import {
  sincronizarIntimacoes,
  sincronizarEscritorio,
  temColunaIgnorada,
  iniciarHistorico,
  statusHistorico,
  temOabsExtras,
  estadoOabs,
  oabsExtras,
  oabsExtrasEstrito,
  refOab,
  refOabValida,
  removerPublicacoesDaOabNaFila,
  naFilaDoEscritorio,
  esquecerConferidas,
  nomeDaPrincipal,
  MAX_OABS_EXTRAS,
  UFS_OAB,
} from '../core/intimacoes.js';
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { inpiNoAr } from '../core/inpi.js';
import { podeVerFinanceiro, podeEditarFinanceiro, podeNaRota, ehAdmin, acessoArea, ehSuporteHenriquecer } from '../crm/permissoes.js';
import { login, usuarioPorToken, criarUsuarioCrm, escritorioJaTemUsuario, criarSessaoPorEmail, hashSenha, gerarSenhaAleatoria, encerrarSessoesDoUsuario, type CrmUsuario } from '../crm/auth.js';
import { validarConvite, validarAcessoDireto } from '../crm/convite.js';
import { baixarAnexoStorage, uploadAnexo, removerAnexoStorage, extensaoDoMime } from '../db/storage.js';
import { alvoDaRota, conversaComOutro, conversasComOutros, temAtendente, veConversa } from '../crm/atendimento.js';
import { ensureLead, addMessage, chipSistema, fecharConversa, reabrirConversa } from '../db/repositories.js';
import { fetchProfilePicture, sendText, sendMedia, sendAudio, criarGrupo, conviteGrupo, connectionState } from '../evolution/client.js';
import { getVapid, enviarPushTenant, endpointPushValido } from '../core/push.js';
import { verificarCaso } from '../core/radarProcessos.js';
import { avisarAgenciaReuniao, avisarAgenciaVenda, enviarPushAgencia } from '../core/central.js';
import { aoMarcarPaga, aoReabrir, aoExcluir, aoEditar, lerCfg as lerCfgAsaas, moduloLigado as moduloAsaasLigado } from '../asaas/servico.js';
import { estadoAvisos } from '../asaas/regua.js';

/** Financeiro: 403 educado pra quem o escritório não liberou (true = bloqueou). */
function semFinanceiro(u: CrmUsuario, reply: FastifyReply, editar = false): boolean {
  const ok = editar ? podeEditarFinanceiro(u) : podeVerFinanceiro(u);
  if (ok) return false;
  reply.code(403).send({ error: editar ? 'seu acesso ao Financeiro é só de consulta' : 'seu acesso não inclui o Financeiro', semAcesso: true });
  return true;
}

/**
 * Por qual número a resposta do CRM sai: o principal, ou o de avisos e
 * cobrança quando o cliente escreveu por lá (a tela manda canal: 'avisos').
 */
async function instanciaDeResposta(
  u: CrmUsuario,
  canalPedido: unknown,
): Promise<{ instancia: string; canal: 'avisos' | null } | { erro: string }> {
  const tenantId = u.tenant_id;
  if (canalPedido === 'avisos') {
    // o número de cobrança é do Financeiro: só quem vê o Financeiro fala por ele, e só com o módulo ligado
    if (!podeVerFinanceiro(u)) return { erro: 'responder pelo número de cobrança exige acesso ao Financeiro' };
    let inst: string | null = null;
    try {
      if (await moduloAsaasLigado(tenantId)) inst = (await lerCfgAsaas(tenantId)).cfg?.instancia_avisos ?? null;
    } catch {
      inst = null;
    }
    if (!inst || (await estadoAvisos(inst)) !== true) return { erro: 'o WhatsApp de avisos e cobrança está desconectado' };
    return { instancia: inst, canal: 'avisos' };
  }
  const { data: tenant } = await db.from('tenants').select('evolution_instance, modo_atendimento').eq('id', tenantId).maybeSingle();
  if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') return { erro: 'este escritório não tem WhatsApp conectado' };
  return { instancia: tenant.evolution_instance, canal: null };
}

/** Quantas mensagens devolver (as mais recentes). A tela pede poucas quando só está conferindo se chegou algo. */
function limiteMsgs(req: FastifyRequest): number {
  const n = parseInt(String((req.query as any)?.ultimas ?? ''), 10);
  return Number.isFinite(n) && n >= 1 && n <= 500 ? n : 500;
}

// Etapas válidas do funil
const ETAPAS = ['novo', 'qualificado', 'reuniao', 'followup', 'proposta', 'negociacao', 'fechado', 'perdido'];

async function auth(req: FastifyRequest, reply: FastifyReply): Promise<CrmUsuario | null> {
  const header = req.headers.authorization ?? '';
  const token = header.replace(/^Bearer\s+/i, '');
  const usuario = await usuarioPorToken(token);
  if (!usuario) {
    reply.code(401).send({ error: 'não autorizado' });
    return null;
  }
  // Permissão por área (Funil, Conversas, Casos, Intimações, Agenda, Demandas, Financeiro)
  const rota = req.routeOptions?.url ?? '';
  const perm = podeNaRota(usuario, rota, req.method);
  if (!perm.ok) {
    reply.code(403).send({
      error: perm.area === 'admin' ? 'só o administrador do escritório muda isso' : req.method === 'GET' ? 'seu acesso não inclui esta área' : 'seu acesso a esta área é só de consulta',
      semAcesso: true,
      area: perm.area,
    });
    return null;
  }
  // Atendimento transferido: conversa que está com outra pessoa não abre nem aceita ação
  const alvo = alvoDaRota(rota, req.params, req.body);
  if (alvo) {
    try {
      if (await conversaComOutro(usuario, alvo)) {
        reply.code(403).send({ error: 'este atendimento está com outra pessoa da equipe', comOutro: true });
        return null;
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message, tenant: usuario.tenant_id }, 'Atendimento: não consegui conferir de quem é a conversa');
      reply.code(503).send({ error: 'não consegui conferir de quem é este atendimento — tente de novo' });
      return null;
    }
  }
  return usuario;
}

// ---------- Freio de força bruta no login (por e-mail, em memória) ----------
const falhasLogin = new Map<string, { n: number; ate: number }>();
const MAX_FALHAS = 8;
const JANELA_MS = 15 * 60_000;
export function loginBloqueado(chave: string): boolean {
  const f = falhasLogin.get(chave);
  if (!f) return false;
  if (Date.now() > f.ate) {
    falhasLogin.delete(chave);
    return false;
  }
  return f.n >= MAX_FALHAS;
}
export function registrarFalhaLogin(chave: string): void {
  const f = falhasLogin.get(chave);
  if (!f || Date.now() > f.ate) falhasLogin.set(chave, { n: 1, ate: Date.now() + JANELA_MS });
  else f.n++;
}
export function limparFalhasLogin(chave: string): void {
  falhasLogin.delete(chave);
}

export async function crmApiRoutes(app: FastifyInstance): Promise<void> {
  // ---------- Login ----------
  app.post('/api/crm/login', async (req, reply) => {
    const { email, senha } = (req.body ?? {}) as { email?: string; senha?: string };
    if (!email || !senha) return reply.code(400).send({ error: 'informe e-mail e senha' });
    const chaveRl = `crm|${email.trim().toLowerCase()}`;
    if (loginBloqueado(chaveRl)) {
      return reply.code(429).send({ error: 'muitas tentativas — aguarde 15 minutos e tente de novo' });
    }
    try {
      const result = await login(email, senha);
      if (!result) {
        registrarFalhaLogin(chaveRl);
        return reply.code(401).send({ error: 'e-mail ou senha inválidos' });
      }
      limparFalhasLogin(chaveRl);
      const { data: tenant } = await db
        .from('tenants')
        .select('nome_escritorio, nome_advogado')
        .eq('id', result.usuario.tenant_id)
        .maybeSingle();
      return reply.send({
        token: result.token,
        nome: result.usuario.nome ?? tenant?.nome_advogado ?? '',
        escritorio: tenant?.nome_escritorio ?? '',
      });
    } catch (err) {
      logger.error({ err }, 'Erro no login do CRM');
      return reply.code(500).send({ error: 'erro interno' });
    }
  });

  // ---------- Sair (mata a sessão no servidor, não só no navegador) ----------
  app.post('/api/crm/sair', async (req, reply) => {
    const header = req.headers.authorization ?? '';
    const token = header.replace(/^Bearer\s+/i, '');
    if (token) await db.from('crm_sessoes').delete().eq('token', token);
    return reply.send({ ok: true });
  });

  // Vínculos entre registros só valem dentro do próprio escritório
  const leadDoTenant = async (u: CrmUsuario, leadId: unknown): Promise<boolean> => {
    if (!leadId) return true; // sem vínculo é permitido
    const { data } = await db.from('leads').select('id').eq('id', leadId).eq('tenant_id', u.tenant_id).maybeSingle();
    return !!data;
  };
  const demandaDoTenant = async (u: CrmUsuario, demandaId: unknown): Promise<boolean> => {
    if (!demandaId) return true;
    const { data } = await db.from('crm_demandas').select('id').eq('id', demandaId).eq('tenant_id', u.tenant_id).maybeSingle();
    return !!data;
  };

  // ---------- Acesso direto (link mágico, sem senha) ----------
  app.post('/api/crm/acesso', async (req, reply) => {
    const { token } = (req.body ?? {}) as { token?: string };
    if (!token) return reply.code(400).send({ error: 'token ausente' });
    const email = validarAcessoDireto(token);
    if (!email) return reply.code(401).send({ error: 'link inválido ou expirado' });
    try {
      const result = await criarSessaoPorEmail(email);
      if (!result) return reply.code(401).send({ error: 'acesso não encontrado' });
      const { data: tenant } = await db
        .from('tenants')
        .select('nome_escritorio, nome_advogado')
        .eq('id', result.usuario.tenant_id)
        .maybeSingle();
      return reply.send({
        token: result.token,
        nome: result.usuario.nome ?? tenant?.nome_advogado ?? '',
        escritorio: tenant?.nome_escritorio ?? '',
      });
    } catch (err) {
      logger.error({ err }, 'Erro no acesso direto do CRM');
      return reply.code(500).send({ error: 'erro interno' });
    }
  });

  // ---------- Esqueci minha senha (sem e-mail) ----------
  // Gera uma senha nova e envia pro WhatsApp do ADVOGADO cadastrado no card
  // (o mesmo número dos avisos de lead) — canal já verificado, custo zero.
  // Quem digitar e-mail alheio só faz a senha chegar ao dono verdadeiro.
  const resetRecentes = new Map<string, number>();
  app.post('/api/crm/esqueci', async (req, reply) => {
    const { email } = (req.body ?? {}) as { email?: string };
    const chave = (email ?? '').trim().toLowerCase();
    if (!chave) return reply.code(400).send({ error: 'informe o e-mail' });
    if (chave.endsWith('@henriquecer.crm')) return reply.send({ ok: true }); // conta de suporte não redefine senha por aqui
    // No máximo 1 pedido a cada 10 minutos por e-mail
    const ultimo = resetRecentes.get(chave) ?? 0;
    if (Date.now() - ultimo < 10 * 60_000) return reply.send({ ok: true });
    resetRecentes.set(chave, Date.now());
    try {
      const { data: usuario } = await db
        .from('crm_usuarios')
        .select('id, tenant_id, email')
        .eq('email', chave)
        .maybeSingle();
      if (!usuario) return reply.send({ ok: true }); // resposta idêntica — sem vazar cadastro
      const { data: tenant } = await db
        .from('tenants')
        .select('evolution_instance, whatsapp_advogado, modo_atendimento, nome_escritorio')
        .eq('id', usuario.tenant_id)
        .maybeSingle();
      if (!tenant?.whatsapp_advogado || !tenant.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
        return reply.send({ ok: true });
      }
      const senha = gerarSenhaAleatoria();
      const { error } = await db.from('crm_usuarios').update({ senha_hash: hashSenha(senha) }).eq('id', usuario.id);
      if (error) throw error;
      await encerrarSessoesDoUsuario(usuario.id);
      await sendText(
        tenant.evolution_instance,
        tenant.whatsapp_advogado,
        `🔐 CRM HENRIQUECER — redefinição de senha\n\nSua nova senha de acesso é: *${senha}*\n\nEntre com o e-mail ${usuario.email} em juria.henriquecerdigital.com/crm\n\nSe não foi você que pediu, fale com a HENRIQUECER.`,
      );
      logger.info({ email: chave }, 'Senha do CRM redefinida e enviada ao WhatsApp do advogado');
    } catch (err) {
      logger.error({ err }, 'Falha no esqueci-senha do CRM');
    }
    return reply.send({ ok: true });
  });

  // ---------- Cadastro por convite (o advogado cria o próprio acesso) ----------
  app.post('/api/crm/registrar', async (req, reply) => {
    const { convite, email, senha } = (req.body ?? {}) as {
      convite?: string;
      email?: string;
      senha?: string;
    };
    if (!convite || !email?.trim() || !senha) {
      return reply.code(400).send({ error: 'informe e-mail e senha' });
    }
    if (senha.length < 6) {
      return reply.code(400).send({ error: 'a senha precisa ter pelo menos 6 caracteres' });
    }
    const tenantId = validarConvite(convite);
    if (!tenantId) {
      return reply.code(400).send({ error: 'convite inválido ou expirado — peça um novo link' });
    }
    const emailNorm = email.trim().toLowerCase();
    if (emailNorm.endsWith('@henriquecer.crm')) return reply.code(400).send({ error: 'e-mail reservado — use outro' });
    {
      // convite cria acesso NOVO; quem já tem conta entra com a própria senha (ou "Esqueci a senha")
      const { data: jaExiste, error: eChk } = await db.from('crm_usuarios').select('id').eq('email', emailNorm).maybeSingle();
      if (eChk) return reply.code(500).send({ error: 'não consegui conferir o e-mail agora — tente de novo' });
      if (jaExiste) return reply.code(409).send({ error: 'este e-mail já tem acesso — entre com a sua senha ou use "Esqueci a senha"' });
    }
    try {
      const { data: tenant } = await db
        .from('tenants')
        .select('nome_escritorio, nome_advogado, ativo')
        .eq('id', tenantId)
        .maybeSingle();
      if (!tenant?.ativo) return reply.code(400).send({ error: 'escritório não encontrado' });
      try {
        // o primeiro acesso do escritório é o administrador; quem entra depois pelo mesmo
        // convite (link repassado) entra como advogado, e o administrador promove se for o caso
        const papelNovo = (await escritorioJaTemUsuario(tenantId)) ? 'advogado' : undefined;
        await criarUsuarioCrm(tenantId, email, senha, tenant.nome_advogado, papelNovo);
      } catch (e: any) {
        if (e?.code === 'EMAIL_OUTRO_ESCRITORIO') {
          return reply.code(409).send({ error: 'este e-mail já tem acesso em outro escritório — use outro e-mail' });
        }
        throw e;
      }
      const result = await login(email, senha);
      if (!result) return reply.code(500).send({ error: 'erro ao criar o acesso' });
      return reply.send({
        token: result.token,
        nome: result.usuario.nome ?? tenant.nome_advogado ?? '',
        escritorio: tenant.nome_escritorio ?? '',
      });
    } catch (err) {
      logger.error({ err }, 'Erro no cadastro por convite');
      return reply.code(500).send({ error: 'erro interno' });
    }
  });

  // ---------- Leads ----------
  app.get('/api/crm/leads', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const consulta = (campos: string) =>
      db.from('leads').select(campos).eq('tenant_id', u.tenant_id).order('updated_at', { ascending: false }).limit(500);
    // nº do processo vem junto pra busca de cliente achar pelo processo também
    const comProcesso = ehAdmin(u) || acessoArea(u, 'casos') !== 'nao';
    let { data, error } = await consulta(
      comProcesso ? '*, conversations(contato, nome_contato, status), crm_casos(numero_processo)' : '*, conversations(contato, nome_contato, status)',
    );
    if (error && comProcesso) ({ data, error } = await consulta('*, conversations(contato, nome_contato, status)'));
    if (error) return reply.code(500).send({ error: error.message });
    // CPF/CNPJ e o id do pagador no Asaas são dado do Financeiro: quem não vê o Financeiro não recebe
    let leads = podeVerFinanceiro(u) && !ehSuporteHenriquecer(u)
      ? ((data ?? []) as any[])
      : ((data ?? []) as any[]).map((l) => {
          const { cpf_cnpj: _c, asaas_cliente_id: _a, ...resto } = l;
          return resto;
        });
    // Atendimento transferido: o lead continua no funil pra todos, mas a conversa (e o telefone)
    // só vai pra quem está com o atendimento e pro administrador.
    const comAtendente = leads.filter((l) => l.atendente_id);
    if (comAtendente.length) {
      const { data: us } = await db.from('crm_usuarios').select('id, nome, email').eq('tenant_id', u.tenant_id).limit(500);
      const nomes = new Map(((us ?? []) as any[]).map((x) => [x.id, String(x.nome || x.email || '').trim()]));
      leads = leads.map((l) => {
        if (!l.atendente_id) return l;
        const base = { ...l, atendente_nome: nomes.get(l.atendente_id) || 'outra pessoa' };
        // (o resumo do caso fica: é a ficha do lead no funil; as anotações que a Júria tirou da conversa, não)
        return veConversa(u, l.atendente_id) ? base : { ...base, conversation_id: null, conversations: null, primeira_msg: null, dados: {}, atendimento_com_outro: true };
      });
    }
    return reply.send({ leads, transferir: await temAtendente().catch(() => false) });
  });

  app.post('/api/crm/leads', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    if (!b.nome) return reply.code(400).send({ error: 'nome é obrigatório' });
    const registro: Record<string, unknown> = {
      tenant_id: u.tenant_id,
      nome: b.nome,
      area_juridica: b.area_juridica ?? null,
      resumo_caso: b.resumo_caso ?? null,
      origem: b.origem ?? 'indicação',
      etapa: 'qualificado',
      qualificado: true,
      dados: b.contato ? { contato_manual: b.contato } : {},
    };
    // Data de chegada retroativa (opcional) — para registrar com atraso um
    // contato que chegou dias antes.
    if (b.data_chegada && !Number.isNaN(Date.parse(b.data_chegada))) {
      registro.created_at = new Date(b.data_chegada).toISOString();
    }
    const { data, error } = await db
      .from('leads')
      .insert(registro)
      .select('*')
      .single();
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ lead: data });
  });

  app.patch('/api/crm/leads/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.etapa !== undefined) {
      if (!ETAPAS.includes(b.etapa)) return reply.code(400).send({ error: 'etapa inválida' });
      patch.etapa = b.etapa;
    }
    for (const campo of ['notas', 'origem', 'nome', 'area_juridica', 'urgencia', 'motivo_perda'] as const) {
      if (b[campo] !== undefined) patch[campo] = b[campo];
    }
    // Funil ↔ Conversas: lead que VAI pra "Venda perdida" tem a conversa fechada; lead que SAI
    // de lá tem a conversa reaberta. Lê a etapa de antes pra só agir na mudança.
    let antesEtapa: { etapa?: string | null; conversation_id?: string | null } | null = null;
    if (patch.etapa !== undefined) {
      const { data: ant } = await db.from('leads').select('etapa, conversation_id').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
      antesEtapa = ant ?? null;
      // entrar em "Venda perdida" fecha a conversa (e sair reabre): quem não está com o atendimento não faz isso
      if (antesEtapa?.conversation_id && antesEtapa.etapa !== patch.etapa && (patch.etapa === 'perdido' || antesEtapa.etapa === 'perdido')) {
        try {
          if (await conversaComOutro(u, { conversationId: String(antesEtapa.conversation_id) }))
            return reply.code(403).send({ error: 'este atendimento está com outra pessoa da equipe: só ela (ou o administrador) marca ou desfaz a venda perdida, porque isso fecha ou reabre a conversa', comOutro: true });
        } catch {
          return reply.code(503).send({ error: 'não consegui conferir de quem é este atendimento — tente de novo' });
        }
      }
    }
    // Pra avisar no push quando o lead VIRA fechado (sem repetir)
    let eraFechado = false;
    if (patch.etapa === 'fechado') {
      const { data: antes } = await db.from('leads').select('etapa, nome').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
      eraFechado = antes?.etapa === 'fechado';
      if (!eraFechado) {
        enviarPushTenant(u.tenant_id, 'fechado', '💰 Novo cliente fechado!', `${antes?.nome ?? 'Lead'} agora é cliente do escritório. Parabéns! 🎉`).catch(() => {});
        avisarAgenciaVenda(u.tenant_id, antes?.nome ?? 'Cliente', 0).catch(() => {});
      }
    }
    const { error } = await db.from('leads').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    if (antesEtapa?.conversation_id && antesEtapa.etapa !== patch.etapa) {
      const quemMoveu = String(u.nome || u.email || 'alguém do escritório').slice(0, 80);
      try {
        if (patch.etapa === 'perdido') {
          const motivo = typeof patch.motivo_perda === 'string' ? patch.motivo_perda.slice(0, 300) : null;
          if (await fecharConversa(u.tenant_id, antesEtapa.conversation_id, quemMoveu, motivo)) {
            await chipSistema(antesEtapa.conversation_id, `Lead marcado como Venda perdida por ${quemMoveu} — conversa fechada${motivo ? ` (${motivo})` : ''}`);
          }
        } else if (antesEtapa.etapa === 'perdido') {
          const reab = await reabrirConversa(u.tenant_id, antesEtapa.conversation_id, true);
          if (reab) {
            await chipSistema(
              antesEtapa.conversation_id,
              `Lead saiu de Venda perdida — conversa reaberta por ${quemMoveu}${reab.juriaVolta ? '. A Júria volta a atender esta conversa' : ''}`,
            );
          }
        }
      } catch (err) {
        logger.warn({ err, lead: id }, 'Lead movido no funil, mas não consegui fechar/reabrir a conversa');
      }
    }
    return reply.send({ ok: true });
  });

  // Conversa completa de um lead (mensagens da Júria)
  app.get('/api/crm/leads/:id/mensagens', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { data: lead, error: e1 } = await db
      .from('leads')
      .select('conversation_id')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (e1) return reply.code(500).send({ error: e1.message });
    if (!lead?.conversation_id) return reply.send({ mensagens: [] });
    const { data, error } = await db
      .from('messages')
      .select('*')
      .eq('conversation_id', lead.conversation_id)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }) // desempate fixo: a conferência (40) e a carga (500) têm que ver a mesma ordem
      .limit(limiteMsgs(req));
    if (error) return reply.code(500).send({ error: error.message });
    // as 500 mais recentes, em ordem de conversa (conversa longa não pode esconder o que acabou de chegar)
    return reply.send({ mensagens: (data ?? []).reverse() });
  });

  // ---------- Anexos das conversas (arquivos que o lead enviou) ----------
  app.get('/api/crm/anexo', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { path } = req.query as { path?: string };
    // Autorização: o caminho sempre começa com o tenant_id do dono.
    if (!path || path.includes('..') || path.includes('%') || path.includes('\\') || !path.startsWith(`${u.tenant_id}/`)) {
      return reply.code(400).send({ error: 'anexo inválido' });
    }
    // anexo de comentário de demanda tem regra própria de quem vê: só sai pela rota do comentário
    if (path.startsWith(`${u.tenant_id}/demandas/`)) return reply.code(400).send({ error: 'anexo inválido' });
    const arq = await baixarAnexoStorage(path);
    if (!arq) return reply.code(404).send({ error: 'anexo não encontrado' });
    return reply
      .header('Content-Type', arq.contentType)
      .header('Content-Disposition', `attachment; filename="${path.split('/').pop()}"`)
      .send(arq.bytes);
  });

  // ---------- Foto de perfil do lead (WhatsApp) ----------
  // Custo zero de IA: consulta a Evolution e guarda em cache por 6h.
  const fotoCache = new Map<string, { url: string | null; ate: number }>();
  app.get('/api/crm/leads/:id/foto', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const hit = fotoCache.get(`${u.tenant_id}:${id}`);
    if (hit && hit.ate > Date.now()) return reply.send({ url: hit.url });
    const { data: lead } = await db
      .from('leads')
      .select('conversation_id, conversations(contato)')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    const contato = (lead as any)?.conversations?.contato;
    if (!contato) return reply.send({ url: null });
    const { data: tenant } = await db
      .from('tenants')
      .select('evolution_instance, modo_atendimento')
      .eq('id', u.tenant_id)
      .maybeSingle();
    let url: string | null = null;
    if (tenant?.evolution_instance && tenant.modo_atendimento !== 'somente_crm') {
      url = await fetchProfilePicture(tenant.evolution_instance, contato);
    }
    fotoCache.set(`${u.tenant_id}:${id}`, { url, ate: Date.now() + 6 * 3600_000 });
    return reply.send({ url });
  });

  // ---------- Responder o lead direto pelo CRM ----------
  // A mensagem sai pelo WhatsApp do escritório (Evolution) como envio MANUAL:
  // o webhook reconhece e pausa a Júria por 24h naquela conversa (takeover),
  // igual a responder pelo celular. Custo zero de IA.
  app.post('/api/crm/leads/:id/responder', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const texto = String(b.texto ?? '').trim();
    if (!texto) return reply.code(400).send({ error: 'escreva a mensagem' });
    if (texto.length > 4000) return reply.code(400).send({ error: 'mensagem longa demais' });
    const { data: lead } = await db
      .from('leads')
      .select('conversation_id, conversations(contato)')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    const contato = (lead as any)?.conversations?.contato;
    if (!lead?.conversation_id || !contato) {
      return reply.code(400).send({ error: 'este lead não tem conversa no WhatsApp' });
    }
    const saida = await instanciaDeResposta(u, b.canal);
    if ('erro' in saida) return reply.code(400).send({ error: saida.erro });
    // Responder mensagem específica (citação estilo WhatsApp)
    const citacao = await buscarCitacao(String(b.reply_to ?? ''), lead.conversation_id);
    let waId: string | null = null;
    try {
      waId = await sendText(saida.instancia, contato, texto, {
        manual: true,
        quotedId: citacao?.waId ?? null,
        quotedText: citacao?.texto ?? null,
      });
    } catch (err) {
      logger.error({ err }, 'Falha ao enviar resposta manual pelo CRM');
      return reply.code(502).send({ error: 'não consegui enviar — o WhatsApp do escritório está conectado?' });
    }
    await addMessage(lead.conversation_id, 'advogado', texto, 'crm', {
      waId,
      quoteTexto: citacao?.texto ?? null,
      quoteRole: citacao?.role ?? null,
      canal: saida.canal,
    });
    return reply.send({ ok: true, quote_texto: citacao?.texto ?? null, quote_role: citacao?.role ?? null });
  });

  // Busca a mensagem citada (reply_to) dentro da MESMA conversa e devolve o
  // snapshot pro bloquinho de citação + o id do WhatsApp pro envio citado.
  async function buscarCitacao(
    replyTo: string,
    conversationId: string,
  ): Promise<{ waId: string | null; texto: string; role: string } | null> {
    if (!replyTo) return null;
    try {
      const { data: m } = await db
        .from('messages')
        .select('*')
        .eq('id', replyTo)
        .eq('conversation_id', conversationId)
        .maybeSingle();
      if (!m) return null;
      const texto = String(m.content ?? '')
        .replace(/\[(arquivo|audio):[^\]]+\]/g, '')
        .replace(/^🎙 /, '')
        .trim()
        .slice(0, 300);
      return { waId: (m as any).wa_id ?? null, texto: texto || '[mensagem]', role: String(m.role) };
    } catch {
      return null;
    }
  }

  // ---------- Status do WhatsApp do escritório (banner na aba Conversas) ----------
  app.get('/api/crm/whats/status', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data: tenant } = await db
      .from('tenants')
      .select('evolution_instance, modo_atendimento')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
      return reply.send({ conectado: null }); // sem WhatsApp — banner não se aplica
    }
    try {
      const st = await connectionState(tenant.evolution_instance);
      return reply.send({ conectado: st?.instance?.state === 'open' });
    } catch {
      return reply.send({ conectado: null }); // Evolution fora do ar ≠ WhatsApp desconectado
    }
  });

  // ---------- Mensagens rápidas (respostas prontas da equipe) ----------
  app.get('/api/crm/rapidas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    let { data, error } = (await db
      .from('crm_respostas_rapidas')
      .select('id, titulo, texto, tipo, arquivo_nome, arquivo_path')
      .eq('tenant_id', u.tenant_id)
      .order('titulo')) as { data: any[] | null; error: any };
    if (error) {
      // colunas de mídia podem não existir ainda (migração pendente)
      ({ data, error } = await db
        .from('crm_respostas_rapidas')
        .select('id, titulo, texto')
        .eq('tenant_id', u.tenant_id)
        .order('titulo'));
    }
    if (error) return reply.send({ rapidas: [], pendenteMigracao: true });
    return reply.send({ rapidas: data ?? [] });
  });

  const MIMES_RAPIDA: Record<string, { mediatype: 'image' | 'video' | 'document'; max: number }> = {
    'image/jpeg': { mediatype: 'image', max: 5 * 1024 * 1024 },
    'image/png': { mediatype: 'image', max: 5 * 1024 * 1024 },
    'image/webp': { mediatype: 'image', max: 5 * 1024 * 1024 },
    'video/mp4': { mediatype: 'video', max: 16 * 1024 * 1024 },
    'video/quicktime': { mediatype: 'video', max: 16 * 1024 * 1024 },
    'application/pdf': { mediatype: 'document', max: 10 * 1024 * 1024 },
  };
  const MIMES_AUDIO = ['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/webm', 'audio/x-m4a', 'audio/aac'];

  app.post('/api/crm/rapidas', { bodyLimit: 26 * 1024 * 1024 }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const titulo = String(b.titulo ?? '').trim().slice(0, 60);
    const texto = String(b.texto ?? '').trim();
    const tipo = ['texto', 'imagem', 'video', 'audio', 'documento'].includes(b.tipo) ? b.tipo : 'texto';
    if (!titulo) return reply.code(400).send({ error: 'dê um nome pro atalho' });
    if (tipo === 'texto' && !texto) return reply.code(400).send({ error: 'escreva a mensagem' });
    if (texto.length > 4000) return reply.code(400).send({ error: 'mensagem longa demais' });

    let arquivo_path: string | null = null;
    let arquivo_mime: string | null = null;
    let arquivo_nome: string | null = null;
    if (tipo !== 'texto') {
      const base64 = String(b.arquivo ?? '');
      arquivo_mime = String(b.arquivo_mime ?? '');
      arquivo_nome = String(b.arquivo_nome ?? 'arquivo').slice(0, 120);
      if (!base64) return reply.code(400).send({ error: 'anexe o arquivo' });
      const tamanho = Math.floor(base64.length * 0.75);
      const ehAudio = tipo === 'audio';
      if (ehAudio) {
        if (!MIMES_AUDIO.includes(arquivo_mime)) return reply.code(400).send({ error: 'formato de áudio não aceito (use mp3, m4a ou ogg)' });
        if (tamanho > 16 * 1024 * 1024) return reply.code(400).send({ error: 'áudio grande demais (máx. 16MB)' });
      } else {
        const regra = MIMES_RAPIDA[arquivo_mime];
        if (!regra) return reply.code(400).send({ error: 'formato não aceito (jpg, png, webp, mp4, mov ou pdf)' });
        if (tamanho > regra.max) return reply.code(400).send({ error: 'arquivo grande demais' });
      }
      arquivo_path = `${u.tenant_id}/rapidas/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensaoDoMime(arquivo_mime)}`;
      try {
        await uploadAnexo(arquivo_path, base64, arquivo_mime);
      } catch (err: any) {
        logger.error({ err }, 'Falha no upload da mensagem rápida');
        return reply.code(502).send({ error: 'não consegui guardar o arquivo — tenta de novo' });
      }
    }

    const { data, error } = await db
      .from('crm_respostas_rapidas')
      .insert({ tenant_id: u.tenant_id, titulo, texto, criado_por: u.id, tipo, arquivo_path, arquivo_mime, arquivo_nome })
      .select('id, titulo, texto, tipo, arquivo_nome')
      .single();
    if (error) {
      if (tipo !== 'texto') return reply.code(400).send({ error: 'rode a migração v1.9.2 no Supabase pra ativar mídia nas mensagens rápidas' });
      return reply.code(500).send({ error: error.message });
    }
    return reply.send({ rapida: data });
  });

  // Envia uma mensagem rápida de MÍDIA numa conversa (lead ou "Outros")
  app.post('/api/crm/rapidas/:id/enviar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (ehSuporteInterno(u)) return reply.code(403).send({ error: 'sem acesso' });
    const { id } = req.params as { id: string };
    const cid = String(((req.body ?? {}) as any).cid ?? '');
    if (!cid) return reply.code(400).send({ error: 'conversa não informada' });
    const { data: rap } = await db
      .from('crm_respostas_rapidas')
      .select('*')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!rap) return reply.code(404).send({ error: 'mensagem rápida não encontrada' });
    const { data: conv } = await db
      .from('conversations')
      .select('id, contato')
      .eq('id', cid)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    const { data: tenant } = await db
      .from('tenants')
      .select('evolution_instance, modo_atendimento')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
      return reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado' });
    }

    const caption = String(rap.texto ?? '').trim();
    let registro = '';
    let waIdRap: string | null = null;
    try {
      if (rap.tipo === 'texto') {
        waIdRap = await sendText(tenant.evolution_instance, conv.contato, caption, { manual: true });
        registro = caption;
      } else {
        if (!rap.arquivo_path || !rap.arquivo_mime) return reply.code(400).send({ error: 'arquivo da mensagem rápida não encontrado' });
        const arq = await baixarAnexoStorage(rap.arquivo_path);
        if (!arq) return reply.code(502).send({ error: 'não consegui ler o arquivo guardado' });
        const base64 = arq.bytes.toString('base64');
        if (rap.tipo === 'audio') {
          waIdRap = await sendAudio(tenant.evolution_instance, conv.contato, base64);
          registro = `[áudio] ${rap.titulo}[audio:${rap.arquivo_path}]`;
        } else {
          const mediatype = rap.tipo === 'imagem' ? 'image' : rap.tipo === 'video' ? 'video' : 'document';
          waIdRap = await sendMedia(tenant.evolution_instance, conv.contato, {
            mediatype,
            mimetype: rap.arquivo_mime,
            base64,
            fileName: rap.arquivo_nome ?? 'arquivo',
            caption: caption || undefined,
          });
          const rotulo = rap.tipo === 'imagem' ? '[imagem]' : rap.tipo === 'video' ? '[vídeo]' : '[documento]';
          registro = caption ? `${rotulo} ${caption}` : `${rotulo} ${rap.titulo}`;
        }
      }
    } catch (err) {
      logger.error({ err, rapida: id }, 'Falha ao enviar mensagem rápida');
      return reply.code(502).send({ error: 'não consegui enviar — o WhatsApp está conectado?' });
    }
    await addMessage(cid, 'advogado', registro, 'crm', { waId: waIdRap });
    await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', cid);
    return reply.send({ ok: true, registro });
  });

  // ---------- Arquivo avulso pelo chat (📎): foto, vídeo, PDF, Word, Excel, áudio ----------
  const MIMES_CHAT: Record<string, { mediatype: 'image' | 'video' | 'document'; max: number }> = {
    ...MIMES_RAPIDA,
    'application/pdf': { mediatype: 'document', max: 16 * 1024 * 1024 },
    'application/msword': { mediatype: 'document', max: 16 * 1024 * 1024 },
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { mediatype: 'document', max: 16 * 1024 * 1024 },
    'application/vnd.ms-excel': { mediatype: 'document', max: 16 * 1024 * 1024 },
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { mediatype: 'document', max: 16 * 1024 * 1024 },
  };
  app.post('/api/crm/arquivo', { bodyLimit: 26 * 1024 * 1024 }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const cid = String(b.cid ?? '');
    const base64 = String(b.arquivo ?? '');
    const mime = String(b.arquivo_mime ?? '');
    // nome limpo: sem caracteres de controle nem barras (vai pro WhatsApp do cliente)
    const nome =
      String(b.arquivo_nome ?? 'arquivo')
        .replace(/[\u0000-\u001f\u007f/\\]/g, '')
        .trim()
        .slice(0, 120) || 'arquivo';
    const legenda = String(b.legenda ?? '').trim().slice(0, 1000);
    if (!cid || !base64) return reply.code(400).send({ error: 'arquivo vazio' });
    const ehAudio = MIMES_AUDIO.includes(mime);
    const regra = MIMES_CHAT[mime];
    if (!ehAudio && !regra)
      return reply.code(400).send({ error: 'formato não aceito (foto, vídeo, PDF, Word, Excel ou áudio)' });
    const tamanho = Math.floor(base64.length * 0.75);
    if (tamanho > (ehAudio ? 16 * 1024 * 1024 : regra!.max))
      return reply.code(400).send({ error: 'arquivo grande demais (máx. 16MB; foto 5MB)' });
    const { data: conv } = await db
      .from('conversations')
      .select('id, contato, espelho')
      .eq('id', cid)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    if (conv.espelho && ehSuporteInterno(u)) return reply.code(403).send({ error: 'sem acesso' });
    const { data: tenant } = await db
      .from('tenants')
      .select('evolution_instance, modo_atendimento')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm')
      return reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado' });

    let waId: string | null = null;
    try {
      if (ehAudio) waId = await sendAudio(tenant.evolution_instance, conv.contato, base64);
      else
        waId = await sendMedia(tenant.evolution_instance, conv.contato, {
          mediatype: regra!.mediatype,
          mimetype: mime,
          base64,
          fileName: nome,
          caption: legenda || undefined,
        });
    } catch (err) {
      logger.error({ err, cid }, 'Falha ao enviar arquivo pelo chat do CRM');
      return reply.code(502).send({ error: 'não consegui enviar — o WhatsApp está conectado?' });
    }
    // Guarda uma cópia no Storage pra ficar baixável/tocável no chat e na pasta do caso (melhor esforço)
    const path = `${u.tenant_id}/enviados/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensaoDoMime(mime)}`;
    let guardado = true;
    try {
      await uploadAnexo(path, base64, mime);
    } catch (err) {
      guardado = false;
      logger.warn({ err, cid }, 'Arquivo enviado, mas não guardado no Storage');
    }
    const rotulo = ehAudio
      ? '[áudio]'
      : regra!.mediatype === 'image'
        ? '[imagem]'
        : regra!.mediatype === 'video'
          ? '[vídeo]'
          : `[documento] ${nome}`;
    const marcador = guardado ? (ehAudio ? `[audio:${path}]` : `[arquivo:${path}]`) : '';
    const registro = `${rotulo}${legenda ? ' ' + legenda : ''}${marcador}`;
    await addMessage(cid, 'advogado', registro, 'crm', { waId });
    await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', cid);
    return reply.send({ ok: true, registro });
  });

  // ---------- Áudio gravado no CRM (microfone) ----------
  app.post('/api/crm/audio', { bodyLimit: 24 * 1024 * 1024 }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const cid = String(b.cid ?? '');
    const audio = String(b.audio ?? '');
    if (!cid || !audio) return reply.code(400).send({ error: 'áudio vazio' });
    if (audio.length * 0.75 > 16 * 1024 * 1024) return reply.code(400).send({ error: 'áudio grande demais (máx. 16MB)' });
    const { data: conv } = await db
      .from('conversations')
      .select('id, contato, espelho')
      .eq('id', cid)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    if (conv.espelho && ehSuporteInterno(u)) return reply.code(403).send({ error: 'sem acesso' });
    const { data: tenant } = await db
      .from('tenants')
      .select('evolution_instance, modo_atendimento')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
      return reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado' });
    }
    let waIdMic: string | null = null;
    try {
      waIdMic = await sendAudio(tenant.evolution_instance, conv.contato, audio);
    } catch (err) {
      logger.error({ err, cid }, 'Falha ao enviar áudio gravado no CRM');
      return reply.code(502).send({ error: 'não consegui enviar o áudio — o WhatsApp está conectado?' });
    }
    // Guarda o áudio no Storage pra ficar tocável no chat (melhor esforço)
    let registroMic = '[áudio]';
    try {
      const mimeMic = String(b.mime ?? 'audio/webm');
      const pathMic = `${u.tenant_id}/anexos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensaoDoMime(mimeMic)}`;
      await uploadAnexo(pathMic, audio, mimeMic);
      registroMic = `[áudio][audio:${pathMic}]`;
    } catch (err) {
      logger.warn({ err, cid }, 'Falha ao guardar áudio do mic no Storage (registro sem player)');
    }
    await addMessage(cid, 'advogado', registroMic, 'crm', { waId: waIdMic });
    await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', cid);
    return reply.send({ ok: true });
  });

  // ---------- Radar de Intimações (DJEN/CNJ por OAB) ----------
  app.get('/api/crm/intimacoes', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data: t, error: eT } = await db
      .from('tenants')
      .select('oab_numero, oab_uf')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (eT) return reply.send({ pendenteMigracao: true, config: null, intimacoes: [], naoLidas: 0 });
    const config = t?.oab_numero ? { oab: t.oab_numero, uf: t.oab_uf } : null;
    if (!config) return reply.send({ config: null, intimacoes: [], naoLidas: 0 });

    // Filtros da página de Intimações (a caixinha da aba Casos não manda nada)
    const qs = (req.query ?? {}) as Record<string, string | undefined>;
    const STATUS = ['todas', 'sem_destino', 'novas', 'tratadas', 'ignoradas'];
    const status = STATUS.includes(String(qs.status)) ? String(qs.status) : 'todas';
    const limite = Math.min(200, Math.max(1, parseInt(String(qs.limite ?? '60'), 10) || 60));
    const offset = Math.min(100_000, Math.max(0, parseInt(String(qs.offset ?? '0'), 10) || 0));
    const dataOk = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null);
    const de = dataOk(qs.de);
    const ate = dataOk(qs.ate);
    const tribunal = String(qs.tribunal ?? '').trim().slice(0, 30);
    // busca: só letras, números e pontuação de processo — vira ilike seguro no PostgREST
    const q = String(qs.q ?? '')
      .replace(/[^\p{L}\p{N} .\-/]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);

    const comIgn = await temColunaIgnorada();
    // mais de uma OAB no escritório: a lista, o filtro e a marca em cada publicação
    const comOabs = await temOabsExtras();
    const extras = comOabs ? await oabsExtras(u.tenant_id) : [];
    const refPrincipal = refOab(config.oab, config.uf);
    const oabs = [{ id: null as string | null, ref: refPrincipal, oab: String(config.oab), uf: String(config.uf ?? ''), nome: comOabs ? await nomeDaPrincipal(u.tenant_id) : null, principal: true, buscando: false, semResposta: false }].concat(
      extras.map((e) => {
        // a primeira busca leva segundos; se passou de 10 min sem concluir, o Diário não respondeu pra essa OAB
        const recente = Date.now() - (Date.parse(String(e.created_at ?? '')) || 0) < 10 * 60_000;
        return { id: e.id, ref: refOab(e.numero, e.uf), oab: e.numero, uf: e.uf, nome: e.nome ?? null, principal: false, buscando: !e.sincronizada_em && recente, semResposta: !e.sincronizada_em && !recente };
      }),
    );
    // só filtra por OAB que é do escritório (o que vier diferente disso é ignorado)
    const oabFiltro = comOabs && refOabValida(qs.oab) && oabs.some((o) => o.ref === qs.oab) ? String(qs.oab) : null;
    const COLS = 'id, djen_id, data, tribunal, orgao, processo, classe, tipo, teor, link, lida, tratada' + (comOabs ? ', oabs' : '');
    const montar = (cols: string, comTrat: boolean) => {
      let qb = db
        .from('crm_intimacoes')
        .select(cols, { count: 'exact' })
        .eq('tenant_id', u.tenant_id);
      if (comIgn) qb = status === 'ignoradas' ? qb.eq('ignorada', true) : qb.eq('ignorada', false);
      if (status === 'sem_destino' && comTrat) qb = qb.eq('tratada', false);
      if (status === 'tratadas' && comTrat) qb = qb.eq('tratada', true);
      if (status === 'novas') qb = qb.eq('lida', false);
      if (de) qb = qb.gte('data', de);
      if (ate) qb = qb.lte('data', ate);
      if (tribunal) qb = qb.eq('tribunal', tribunal);
      if (oabFiltro) qb = qb.contains('oabs', [oabFiltro]);
      if (q) {
        const dig = q.replace(/\D/g, '');
        // nº de processo digitado sem máscara: casa pelos dígitos com curingas
        const proc = dig.length >= 7 ? dig.split('').join('%') : q;
        qb = qb.or(`processo.ilike.%${proc}%,teor.ilike.%${q}%,orgao.ilike.%${q}%`);
      }
      return qb
        .order('data', { ascending: false })
        .order('created_at', { ascending: false })
        .range(offset, offset + limite - 1);
    };
    let r: any = await montar(COLS, true);
    let temTratamento = true;
    if (r.error && /tratada|column/i.test(r.error.message)) {
      // migração do tratamento ainda não rodou — segue sem o recurso
      temTratamento = false;
      r = await montar(COLS.replace(', tratada', ''), false);
    }
    if (r.error) return reply.send({ pendenteMigracao: true, config, intimacoes: [], naoLidas: 0 });
    const ints = r.data ?? [];

    // Contadores do escritório inteiro (não só da página carregada)
    const contar = async (campo: 'lida' | 'tratada') => {
      let qc = db
        .from('crm_intimacoes')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', u.tenant_id)
        .eq(campo, false);
      if (comIgn) qc = qc.eq('ignorada', false);
      const { count } = await qc;
      return count ?? 0;
    };
    const [naoLidas, naoTratadas] = await Promise.all([
      contar('lida'),
      temTratamento ? contar('tratada') : Promise.resolve(0),
    ]);

    // lista de tribunais pro filtro (só quando a página pede)
    let tribunais: string[] | undefined;
    if (qs.tribunais === '1') {
      const vistos = new Set<string>();
      for (let de = 0; de < 10_000; de += 1000) {
        const { data: tr } = await db
          .from('crm_intimacoes')
          .select('tribunal')
          .eq('tenant_id', u.tenant_id)
          .not('tribunal', 'is', null)
          .order('id')
          .range(de, de + 999);
        (tr ?? []).forEach((x: any) => vistos.add(String(x.tribunal)));
        if ((tr ?? []).length < 1000) break;
      }
      tribunais = [...vistos].sort();
    }
    const hist = statusHistorico(u.tenant_id);
    return reply.send({
      config,
      intimacoes: ints,
      total: r.count ?? ints.length,
      naoLidas,
      naoTratadas,
      temTratamento,
      temIgnorar: comIgn,
      tribunais,
      historico: hist,
      temOabs: comOabs,
      oabs,
      maxOabs: MAX_OABS_EXTRAS + 1,
    });
  });

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  /** Ações em lote na página de Intimações: "ciente" ou "lida" em várias de uma vez. */
  app.post('/api/crm/intimacoes/lote', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const ids: string[] = (Array.isArray(b.ids) ? b.ids : [])
      .map((x: unknown) => String(x))
      .filter((x: string) => UUID_RE.test(x))
      .slice(0, 500);
    if (!ids.length) return reply.code(400).send({ error: 'escolha pelo menos uma publicação' });
    const acao = String(b.acao ?? '');
    let patch: Record<string, unknown>;
    if (acao === 'ciente') patch = { tratada: true, tratada_em: new Date().toISOString(), lida: true };
    else if (acao === 'lida') patch = { lida: true };
    else if (acao === 'nao_lida') patch = { lida: false };
    else return reply.code(400).send({ error: 'ação inválida' });
    const { data, error } = await db
      .from('crm_intimacoes')
      .update(patch)
      .eq('tenant_id', u.tenant_id)
      .in('id', ids)
      .select('id');
    if (error) {
      if (/tratada|column/i.test(error.message))
        return reply.code(400).send({ error: 'rode a migração do tratamento de publicações no Supabase' });
      return reply.code(500).send({ error: error.message });
    }
    return reply.send({ ok: true, alteradas: data?.length ?? 0 });
  });

  // ---------- "Não é meu": ignorar um processo (homônimo, número parecido…) ----------
  app.get('/api/crm/intimacoes/ignorados', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('crm_processos_ignorados')
      .select('id, processo, motivo, created_at')
      .eq('tenant_id', u.tenant_id)
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error) return reply.send({ pendenteMigracao: true, ignorados: [] });
    return reply.send({ ignorados: data ?? [] });
  });

  app.post('/api/crm/intimacoes/ignorar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const processo = String(b.processo ?? '').trim().slice(0, 40);
    const dig = processo.replace(/\D/g, '');
    if (dig.length < 7) return reply.code(400).send({ error: 'publicação sem número de processo — use "Ciente"' });
    const motivo = String(b.motivo ?? '').trim().slice(0, 200) || null;
    if (!(await temColunaIgnorada()))
      return reply.code(400).send({ error: 'peça pra HENRIQUECER rodar a migração da página de Intimações' });
    const { error } = await db
      .from('crm_processos_ignorados')
      .upsert(
        { tenant_id: u.tenant_id, processo, processo_digitos: dig, motivo, criado_por: u.email ?? null },
        { onConflict: 'tenant_id,processo_digitos' },
      );
    if (error) return reply.code(500).send({ error: error.message });
    // marca as publicações já recebidas desse processo (mesmos dígitos, qualquer máscara)
    const { data: alvo } = await db
      .from('crm_intimacoes')
      .select('id, processo')
      .eq('tenant_id', u.tenant_id)
      .ilike('processo', `%${dig.split('').join('%')}%`)
      .limit(2000);
    const ids = (alvo ?? []).filter((x: any) => String(x.processo ?? '').replace(/\D/g, '') === dig).map((x: any) => x.id);
    if (ids.length) await db.from('crm_intimacoes').update({ ignorada: true }).eq('tenant_id', u.tenant_id).in('id', ids);
    logger.info({ tenant: u.tenant_id, processo, n: ids.length }, 'Processo ignorado nas intimações');
    return reply.send({ ok: true, ocultadas: ids.length });
  });

  app.delete('/api/crm/intimacoes/ignorados/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'id inválido' });
    const { data: row } = await db
      .from('crm_processos_ignorados')
      .select('processo_digitos')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!row) return reply.code(404).send({ error: 'não encontrado' });
    await db.from('crm_processos_ignorados').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    const dig = String(row.processo_digitos);
    const { data: alvo } = await db
      .from('crm_intimacoes')
      .select('id, processo')
      .eq('tenant_id', u.tenant_id)
      .eq('ignorada', true)
      .ilike('processo', `%${dig.split('').join('%')}%`)
      .limit(2000);
    const ids = (alvo ?? []).filter((x: any) => String(x.processo ?? '').replace(/\D/g, '') === dig).map((x: any) => x.id);
    if (ids.length) await db.from('crm_intimacoes').update({ ignorada: false }).eq('tenant_id', u.tenant_id).in('id', ids);
    return reply.send({ ok: true, voltaram: ids.length });
  });

  // ---------- Histórico do Diário (migração de uma vez só) ----------
  app.post('/api/crm/intimacoes/historico', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data: t } = await db
      .from('tenants')
      .select('id, oab_numero, oab_uf')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!t?.oab_numero) return reply.code(400).send({ error: 'cadastre a OAB primeiro' });
    if (!(await temColunaIgnorada()))
      return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar a página de Intimações (migração) antes de buscar o histórico' });
    const anterior = statusHistorico(u.tenant_id);
    if (anterior && !anterior.rodando && anterior.fim && Date.now() - Date.parse(anterior.fim) < 10 * 60_000)
      return reply.code(429).send({ error: 'o histórico acabou de ser importado — aguarde alguns minutos pra repetir' });
    // o escritório escolhe o período (o Diário nacional é recente: mais antigo que isso volta vazio)
    const meses = [3, 6, 12, 24, 36].includes(Number((req.body as any)?.meses)) ? Number((req.body as any).meses) : 12;
    const comOabsH = await temOabsExtras();
    const extrasH = comOabsH ? await oabsExtrasEstrito(u.tenant_id) : [];
    if (!extrasH) return reply.code(503).send({ error: 'não consegui conferir as OABs do escritório agora — tente de novo em instantes' });
    const st = iniciarHistorico({ ...t, id: u.tenant_id }, meses, extrasH, comOabsH);
    if (!st) return reply.code(400).send({ error: 'OAB inválida' });
    return reply.send({ ok: true, historico: st });
  });

  app.get('/api/crm/intimacoes/historico', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return reply.send({ historico: statusHistorico(u.tenant_id) });
  });

  /** Dá destino a uma publicação: virou demanda ou o advogado está ciente (sem prazo). */
  app.post('/api/crm/intimacoes/:id/tratar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { error } = await db
      .from('crm_intimacoes')
      .update({ tratada: true, tratada_em: new Date().toISOString(), lida: true })
      .eq('id', id)
      .eq('tenant_id', u.tenant_id);
    if (error) {
      if (/tratada|column/i.test(error.message))
        return reply.code(400).send({ error: 'rode a migração do tratamento de publicações no Supabase' });
      return reply.code(500).send({ error: error.message });
    }
    return reply.send({ ok: true });
  });

  app.post('/api/crm/intimacoes/config', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const oab = String(b.oab ?? '').replace(/\D/g, '');
    const uf = String(b.uf ?? '').toUpperCase().trim();
    if (!oab || oab.length < 2 || oab.length > 8)
      return reply.code(400).send({ error: 'número de OAB inválido' });
    if (!/^[A-Z]{2}$/.test(uf)) return reply.code(400).send({ error: 'escolha a UF da OAB' });
    // OAB mudou? Limpa as comunicações da anterior — senão os diários misturam.
    const faltaNoBanco = (e: any): boolean => ['42703', 'PGRST204', 'PGRST205', '42P01'].includes(String(e?.code));
    const { data: antesFora, error: eAntes } = await db
      .from('tenants')
      .select('oab_numero, oab_uf')
      .eq('id', u.tenant_id)
      .maybeSingle();
    // sem saber qual é a OAB de hoje, não troca nada (trocaria sem limpar as publicações da anterior)
    if (eAntes)
      return faltaNoBanco(eAntes)
        ? reply.code(400).send({ error: 'rode a migração das intimações no Supabase primeiro' })
        : reply.code(503).send({ error: 'não consegui conferir a OAB atual agora — tente de novo em instantes' });
    if (!!antesFora && (antesFora.oab_numero !== oab || antesFora.oab_uf !== uf) && statusHistorico(u.tenant_id)?.rodando)
      return reply.code(409).send({ error: 'a busca do histórico está em andamento — espere terminar pra trocar a OAB' });
    // tudo na fila do escritório: nenhuma conferência grava publicação no meio da troca
    const troca = await naFilaDoEscritorio(u.tenant_id, async (): Promise<{ code: number; error?: string }> => {
      let promovida: { id: string; nome?: string | null } | null = null;
      // relê a OAB atual já dentro da fila: outra troca pode ter acontecido enquanto este pedido esperava
      const { data: antes, error: eAgora } = await db.from('tenants').select('oab_numero, oab_uf').eq('id', u.tenant_id).maybeSingle();
      if (eAgora) return { code: 503, error: 'não consegui conferir a OAB atual agora — tente de novo em instantes' };
      const mudou = !!antes && (antes.oab_numero !== oab || antes.oab_uf !== uf);
      if (antes && mudou) {
        // sem saber se o escritório tem outras OABs, não apaga nada (o banco pode só ter oscilado)
        const est = await estadoOabs();
        const extrasC = est === 'sim' ? await oabsExtrasEstrito(u.tenant_id) : [];
        if (est === 'incerto' || !extrasC)
          return { code: 503, error: 'não consegui conferir as OABs do escritório agora — tente de novo em instantes' };
        // a nova principal já era uma adicional: ela só muda de lugar, as publicações dela ficam como estão
        promovida = extrasC.find((e) => refOab(e.numero, e.uf) === refOab(oab, uf)) ?? null;
        const refAntiga = antes.oab_numero ? refOab(antes.oab_numero, antes.oab_uf) : null;
        if (refAntiga && extrasC.length) {
          // com outras OABs no escritório, só as publicações da principal antiga saem (as das outras ficam).
          // Se a antiga também está na lista de adicionais, ela continua no escritório: não apaga nada dela.
          if (!extrasC.some((e) => refOab(e.numero, e.uf) === refAntiga)) {
            const okLimpa = await removerPublicacoesDaOabNaFila(u.tenant_id, refAntiga, true);
            if (!okLimpa) return { code: 500, error: 'não consegui limpar as publicações da OAB anterior — tente de novo em instantes' };
          }
        } else {
          // escritório de uma OAB só: saem todas. Se o banco recusar, a troca não segue (ficaria publicação
          // da OAB antiga misturada com as da nova)
          const { error: eTudo } = await db.from('crm_intimacoes').delete().eq('tenant_id', u.tenant_id);
          if (eTudo && !faltaNoBanco(eTudo)) return { code: 500, error: 'não consegui limpar as publicações da OAB anterior — tente de novo em instantes' };
          esquecerConferidas(u.tenant_id);
        }
      }
      // número, UF e nome ("de quem é") numa gravação só: o nome acompanha a OAB — a promovida leva o dela, uma
      // OAB nova começa sem nome, e reenviar a mesma OAB não mexe no nome. Se a coluna do nome ainda não existe
      // (antes da atualização do banco), grava sem ela, como sempre foi.
      const novo: Record<string, unknown> = { oab_numero: oab, oab_uf: uf };
      if (mudou) novo.oab_nome = promovida?.nome ?? null;
      let { error } = await db.from('tenants').update(novo).eq('id', u.tenant_id);
      if (error && 'oab_nome' in novo && faltaNoBanco(error)) {
        ({ error } = await db.from('tenants').update({ oab_numero: oab, oab_uf: uf }).eq('id', u.tenant_id));
      }
      if (error)
        return faltaNoBanco(error)
          ? { code: 400, error: 'rode a migração das intimações no Supabase primeiro' }
          : { code: 500, error: 'não consegui salvar a OAB nova — tente de novo em instantes' };
      if (promovida) {
        const { error: eP } = await db.from('crm_oabs').delete().eq('id', promovida.id).eq('tenant_id', u.tenant_id);
        if (eP) logger.warn({ error: eP, tenant: u.tenant_id }, 'OAB promovida a principal continuou também como adicional (remover depois não apaga publicação)');
      }
      return { code: 200 };
    });
    if (troca.code !== 200) return reply.code(troca.code).send({ error: troca.error });
    // primeira sincronização em background — a tela mostra "buscando"
    const { data: t } = await db
      .from('tenants')
      .select('id, nome_escritorio, oab_numero, oab_uf')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (t) sincronizarIntimacoes(t).catch(() => {});
    return reply.send({ ok: true });
  });

  app.delete('/api/crm/intimacoes/config', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (statusHistorico(u.tenant_id)?.rodando)
      return reply.code(409).send({ error: 'a busca do histórico está em andamento — espere terminar pra desativar o radar' });
    // desligar o radar tira também as OABs adicionais (senão voltariam a buscar sozinhas ao religar).
    // Primeiro o cadastro delas, pra rotina parar de buscar; se o banco não responder, nada é apagado.
    const fim = await naFilaDoEscritorio(u.tenant_id, async (): Promise<{ code: number; error?: string }> => {
      const estD = await estadoOabs();
      if (estD === 'incerto') return { code: 503, error: 'não consegui conferir as OABs do escritório agora — tente de novo em instantes' };
      if (estD === 'sim') {
        const { error: eX } = await db.from('crm_oabs').delete().eq('tenant_id', u.tenant_id);
        if (eX) return { code: 500, error: 'não consegui remover as OABs adicionais — tente de novo em instantes' };
      }
      await db.from('crm_intimacoes').delete().eq('tenant_id', u.tenant_id);
      esquecerConferidas(u.tenant_id);
      const { error } = await db
        .from('tenants')
        .update({ oab_numero: null, oab_uf: null })
        .eq('id', u.tenant_id);
      if (!error) await db.from('tenants').update({ oab_nome: null }).eq('id', u.tenant_id); // coluna opcional
      return error ? { code: 500, error: error.message } : { code: 200 };
    });
    if (fim.code !== 200) return reply.code(fim.code).send({ error: fim.error });
    return reply.send({ ok: true });
  });

  // ---------- OABs adicionais do escritório (outro advogado ou inscrição em outro estado) ----------
  // Só o administrador cadastra, renomeia e remove (a rota é "admin" em permissoes.ts).
  const nomeOab = (v: unknown): string =>
    String(v ?? '')
      .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  // corta por caractere inteiro (um emoji cortado ao meio faria o banco recusar a gravação)
  const nomeOabCurto = (v: unknown): string | null => Array.from(nomeOab(v) ?? '').slice(0, 60).join('').trim() || null;

  app.post('/api/crm/intimacoes/oabs', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const numero = String(b.oab ?? '').replace(/\D/g, '');
    const uf = String(b.uf ?? '').toUpperCase().trim();
    if (numero.length < 2 || numero.length > 8) return reply.code(400).send({ error: 'número de OAB inválido' });
    if (!UFS_OAB.includes(uf)) return reply.code(400).send({ error: 'escolha a UF da OAB' });
    if (!(await temOabsExtras()))
      return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar o cadastro de mais de uma OAB (atualização do banco)', pendenteMigracao: true });
    const { data: t, error: eT } = await db
      .from('tenants')
      .select('id, nome_escritorio, oab_numero, oab_uf')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (eT) return reply.code(503).send({ error: 'não consegui conferir agora — tente de novo em instantes' });
    if (!t?.oab_numero) return reply.code(400).send({ error: 'cadastre primeiro a OAB principal do escritório' });
    const ref = refOab(numero, uf);
    if (ref === refOab(t.oab_numero, t.oab_uf)) return reply.code(409).send({ error: 'essa já é a OAB principal do escritório' });
    const { count, error: eC } = await db
      .from('crm_oabs')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', u.tenant_id);
    if (eC) return reply.code(503).send({ error: 'não consegui conferir agora — tente de novo em instantes' });
    if ((count ?? 0) >= MAX_OABS_EXTRAS)
      return reply.code(400).send({ error: `o escritório já tem ${MAX_OABS_EXTRAS + 1} OABs cadastradas, que é o limite — fale com a HENRIQUECER se precisar de mais` });
    const { data: nova, error } = await db
      .from('crm_oabs')
      .insert({ tenant_id: u.tenant_id, numero, uf, nome: nomeOabCurto(b.nome) })
      .select('id, numero, uf, nome, sincronizada_em')
      .maybeSingle();
    if (error) {
      if ((error as any).code === '23505' || /duplicate|unique/i.test(error.message))
        return reply.code(409).send({ error: 'essa OAB já está cadastrada no escritório' });
      return reply.code(500).send({ error: 'não consegui cadastrar a OAB — tente de novo em instantes' });
    }
    // dois cadastros no mesmo instante passariam os dois pela contagem lá de cima: confere de novo e desfaz o excedente
    const { count: depois } = await db
      .from('crm_oabs')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', u.tenant_id);
    if (nova && (depois ?? 0) > MAX_OABS_EXTRAS) {
      await db.from('crm_oabs').delete().eq('id', (nova as any).id).eq('tenant_id', u.tenant_id);
      return reply.code(400).send({ error: `o escritório já tem ${MAX_OABS_EXTRAS + 1} OABs cadastradas, que é o limite — fale com a HENRIQUECER se precisar de mais` });
    }
    // primeira busca em segundo plano (30 dias, sem aviso no celular) — a tela mostra "buscando"
    if (nova) sincronizarIntimacoes({ ...t, id: u.tenant_id }, nova as any, true).catch(() => {});
    return reply.send({ ok: true, oab: nova ? { id: (nova as any).id, ref, oab: numero, uf, nome: (nova as any).nome ?? null, principal: false, buscando: true } : null });
  });

  // "De quem é" a OAB principal (ex.: "Dr. Francisco") — aparece na etiqueta das publicações e no aviso do celular
  app.patch('/api/crm/intimacoes/oabs/principal', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!(await temOabsExtras())) return reply.code(400).send({ error: 'cadastro de mais de uma OAB ainda não ativado' });
    const { data, error } = await db
      .from('tenants')
      .update({ oab_nome: nomeOabCurto(((req.body ?? {}) as any).nome) })
      .eq('id', u.tenant_id)
      .not('oab_numero', 'is', null)
      .select('id');
    if (error)
      return ['42703', 'PGRST204'].includes(String((error as any).code))
        ? reply.code(400).send({ error: 'falta uma atualização do banco pra dar nome à OAB principal — peça pra HENRIQUECER' })
        : reply.code(500).send({ error: 'não consegui salvar — tente de novo em instantes' });
    if (!(data ?? []).length) return reply.code(400).send({ error: 'cadastre primeiro a OAB principal do escritório' });
    return reply.send({ ok: true });
  });

  app.patch('/api/crm/intimacoes/oabs/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'OAB inválida' });
    if (!(await temOabsExtras())) return reply.code(400).send({ error: 'cadastro de mais de uma OAB ainda não ativado' });
    const { data, error } = await db
      .from('crm_oabs')
      .update({ nome: nomeOabCurto(((req.body ?? {}) as any).nome) })
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .select('id');
    if (error) return reply.code(500).send({ error: 'não consegui salvar — tente de novo em instantes' });
    if (!(data ?? []).length) return reply.code(404).send({ error: 'OAB não encontrada' });
    return reply.send({ ok: true });
  });

  app.delete('/api/crm/intimacoes/oabs/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'OAB inválida' });
    if (!(await temOabsExtras())) return reply.code(400).send({ error: 'cadastro de mais de uma OAB ainda não ativado' });
    const { data: o, error: eO } = await db
      .from('crm_oabs')
      .select('id, numero, uf')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (eO) return reply.code(503).send({ error: 'não consegui conferir agora — tente de novo em instantes' });
    if (!o) return reply.code(404).send({ error: 'OAB não encontrada' });
    if (statusHistorico(u.tenant_id)?.rodando)
      return reply.code(409).send({ error: 'a busca do histórico está em andamento — espere terminar pra remover a OAB' });
    const refDela = refOab((o as any).numero, (o as any).uf);
    // na fila do escritório: primeiro o cadastro (pra rotina parar de buscar), depois as publicações que só ela encontrou
    const fimR = await naFilaDoEscritorio(u.tenant_id, async (): Promise<{ code: number; limpou?: boolean }> => {
      // lido já dentro da fila: a OAB pode ter virado a principal enquanto este pedido esperava
      const { data: tn, error: eTn } = await db.from('tenants').select('oab_numero, oab_uf').eq('id', u.tenant_id).maybeSingle();
      if (eTn) return { code: 503 };
      const { data: saiu, error: eD } = await db.from('crm_oabs').delete().eq('id', id).eq('tenant_id', u.tenant_id).select('id');
      if (eD) return { code: 500 };
      if (!(saiu ?? []).length) return { code: 404 }; // já não estava mais no cadastro: não apaga publicação nenhuma
      // se por acaso ela também é a principal do escritório, as publicações continuam valendo: não apaga nada
      const limpou = tn?.oab_numero && refOab(tn.oab_numero, tn.oab_uf) === refDela ? true : await removerPublicacoesDaOabNaFila(u.tenant_id, refDela);
      return { code: 200, limpou };
    });
    if (fimR.code === 404) return reply.code(404).send({ error: 'OAB não encontrada' });
    if (fimR.code !== 200) return reply.code(fimR.code).send({ error: 'não consegui remover a OAB — tente de novo em instantes' });
    return reply.send({ ok: true, ...(fimR.limpou ? {} : { aviso: 'A OAB foi removida, mas algumas publicações dela podem ter ficado na lista.' }) });
  });

  // Conferência manual ("Verificar agora"): uma por vez por escritório e com intervalo mínimo — cada clique
  // consulta o Diário pra todas as OABs do escritório, e o servidor inteiro sai pelo mesmo endereço.
  const syncManual = new Map<string, { rodando: boolean; fim: number }>();
  const syncBruto = String(process.env.DJEN_SYNC_MIN_MS ?? '').trim(); // só os testes mexem nisso
  const SYNC_MIN_MS = process.env.NODE_ENV !== 'production' && syncBruto !== '' && Number.isFinite(Number(syncBruto)) ? Math.max(0, Number(syncBruto)) : 60_000;
  app.post('/api/crm/intimacoes/sync', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data: t } = await db
      .from('tenants')
      .select('id, nome_escritorio, oab_numero, oab_uf')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!t?.oab_numero) return reply.code(400).send({ error: 'cadastre a OAB primeiro' });
    const sm = syncManual.get(u.tenant_id);
    if (sm?.rodando) return reply.code(429).send({ error: 'já tem uma conferência do Diário em andamento — aguarde ela terminar' });
    if (sm && Date.now() - sm.fim < SYNC_MIN_MS)
      return reply.code(429).send({ error: 'o Diário acabou de ser conferido — aguarde um minuto pra conferir de novo' });
    syncManual.set(u.tenant_id, { rodando: true, fim: 0 });
    let r: { novas: number; principal: number; falharam: string[] };
    try {
      // confere a principal e as adicionais; se alguma falhar, diz qual (as que responderam já entraram)
      r = await sincronizarEscritorio(t);
    } finally {
      syncManual.set(u.tenant_id, { rodando: false, fim: Date.now() });
    }
    if (r.principal === -2)
      return reply.code(400).send({ error: (await temOabsExtras()) ? 'não consegui gravar as publicações agora — tente de novo em instantes' : 'rode a migração das intimações no Supabase primeiro' });
    if (r.principal < 0)
      return reply
        .code(502)
        .send({ error: 'o DJEN não respondeu agora — o radar tenta de novo sozinho no próximo ciclo', novas: r.novas });
    const aviso = !r.falharam.length
      ? undefined
      : r.falharam.includes('?')
        ? 'Conferi a OAB principal, mas não consegui conferir as outras agora. O radar tenta de novo sozinho.'
        : `O Diário não respondeu pra OAB ${r.falharam.join(', ')}. As outras foram conferidas; o radar tenta de novo sozinho.`;
    return reply.send({ ok: true, novas: r.novas, ...(aviso ? { aviso } : {}) });
  });

  app.post('/api/crm/intimacoes/:id/lida', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const lida = ((req.body ?? {}) as any).lida !== false;
    await db.from('crm_intimacoes').update({ lida }).eq('id', id).eq('tenant_id', u.tenant_id);
    return reply.send({ ok: true });
  });

  // ---------- Importar carteira: processos citados nas intimações da OAB ----------
  const soDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '');

  /** Processos que apareceram nas intimações e ainda não têm pasta/radar. */
  app.get('/api/crm/intimacoes/processos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    // O Supabase devolve no máximo 1000 linhas por chamada: pagina até 10 mil
    // (um ano de publicações de escritório grande cabe folgado).
    const comIgnP = await temColunaIgnorada();
    const ints: any[] = [];
    let error: { message: string } | null = null;
    for (let de = 0; de < 10_000; de += 1000) {
      let qi = db
        .from('crm_intimacoes')
        .select('processo, tribunal, data')
        .eq('tenant_id', u.tenant_id)
        .not('processo', 'is', null);
      if (comIgnP) qi = qi.eq('ignorada', false); // "não é meu" não vira caso
      const pg = await qi.order('data', { ascending: false }).order('id').range(de, de + 999);
      if (pg.error) {
        error = pg.error;
        break;
      }
      ints.push(...(pg.data ?? []));
      if ((pg.data ?? []).length < 1000) break;
    }
    if (error) return reply.code(500).send({ error: error.message });
    const { data: casos } = await db
      .from('crm_casos')
      .select('numero_processo')
      .eq('tenant_id', u.tenant_id)
      .not('numero_processo', 'is', null);
    const vigiados = new Set((casos ?? []).map((c) => soDigitos(c.numero_processo)).filter(Boolean));
    const mapa = new Map<string, { processo: string; tribunal: string | null; qtd: number; ultima: string }>();
    for (const i of (ints ?? []) as any[]) {
      const dig = soDigitos(i.processo);
      if (dig.length < 15 || vigiados.has(dig)) continue;
      const m = mapa.get(dig) ?? { processo: String(i.processo), tribunal: i.tribunal ?? null, qtd: 0, ultima: '' };
      m.qtd++;
      const dt = String(i.data ?? '');
      if (dt > m.ultima) {
        m.ultima = dt;
        if (i.tribunal) m.tribunal = i.tribunal;
      }
      mapa.set(dig, m);
    }
    const processos = [...mapa.values()].sort((a, b) => b.ultima.localeCompare(a.ultima)).slice(0, 500);
    return reply.send({ processos });
  });

  /** Cria um caso (cliente fechado + nº do processo) pra cada item escolhido — o radar assume. */
  app.post('/api/crm/intimacoes/processos/importar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const itens = Array.isArray(b.itens) ? b.itens.slice(0, 50) : [];
    if (!itens.length) return reply.code(400).send({ error: 'escolha pelo menos um processo' });
    let criados = 0;
    let falhaCaso = false;
    for (const it of itens) {
      const numero = String(it?.processo ?? '').trim().slice(0, 40);
      if (soDigitos(numero).length < 15) continue;
      const nome = String(it?.nome ?? '').trim().slice(0, 120) || `Cliente · processo ${numero}`;
      const { data: lead, error: eLead } = await db
        .from('leads')
        .insert({
          tenant_id: u.tenant_id,
          nome,
          origem: 'importado das intimações',
          etapa: 'fechado',
          qualificado: true,
          dados: {},
        })
        .select('id')
        .single();
      if (eLead || !lead) continue;
      const { error: eCaso } = await db
        .from('crm_casos')
        .upsert({ tenant_id: u.tenant_id, lead_id: lead.id, numero_processo: numero }, { onConflict: 'lead_id' });
      if (eCaso) {
        falhaCaso = true;
        // desfaz o cliente órfão pra não poluir a lista
        await db.from('leads').delete().eq('id', lead.id).eq('tenant_id', u.tenant_id);
        continue;
      }
      criados++;
    }
    if (!criados && falhaCaso)
      return reply.code(400).send({ error: 'rode a migração do radar (crm_casos) no Supabase primeiro' });
    logger.info({ tenant: u.tenant_id, criados }, 'Importação de processos das intimações');
    return reply.send({ ok: true, criados });
  });

  // ---------- Contratos fechados (fechamentos registrados no funil) ----------
  app.get('/api/crm/fechamentos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (semFinanceiro(u, reply)) return;
    const { data, error } = await db
      .from('crm_fechamentos')
      .select('*, leads(nome)')
      .eq('tenant_id', u.tenant_id)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return reply.send({ fechamentos: [] });
    return reply.send({ fechamentos: data ?? [] });
  });

  // ---------- Caixa de sugestões (feedback dos escritórios) ----------
  app.post('/api/crm/sugestoes', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const tipo = ['crm', 'juria', 'nova_funcao', 'outro'].includes(b.tipo) ? b.tipo : 'outro';
    const texto = String(b.texto ?? '').trim();
    if (texto.length < 10) return reply.code(400).send({ error: 'conte um pouco mais — mínimo de 10 caracteres' });
    if (texto.length > 2000) return reply.code(400).send({ error: 'sugestão longa demais (máx. 2000 caracteres)' });
    const { data, error } = await db
      .from('crm_sugestoes')
      .insert({ tenant_id: u.tenant_id, user_id: u.id, autor: u.nome ?? u.email, tipo, texto })
      .select('id, tipo, texto, status, created_at')
      .single();
    if (error) return reply.code(400).send({ error: 'a caixa de sugestões ainda não foi ativada — avise a HENRIQUECER' });
    logger.info({ tenant: u.tenant_id, sugestao: data.id }, 'Nova sugestão de escritório recebida');
    // avisa o time HENRIQUECER no celular (push da agência, custo zero)
    db.from('tenants').select('nome_escritorio').eq('id', u.tenant_id).maybeSingle().then(({ data: t }) => {
      enviarPushAgencia('sugestao', `💡 Sugestão nova — ${t?.nome_escritorio ?? 'escritório'}`, texto.slice(0, 120)).catch(() => {});
    });
    return reply.send({ sugestao: data });
  });

  app.get('/api/crm/sugestoes', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('crm_sugestoes')
      .select('id, tipo, texto, status, resposta, created_at')
      .eq('tenant_id', u.tenant_id)
      .eq('user_id', u.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) return reply.send({ sugestoes: [], pendenteMigracao: true });
    return reply.send({ sugestoes: data ?? [] });
  });

  // ---------- Conversas fixadas no topo (máx. 3, por usuário) ----------
  app.get('/api/crm/fixadas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('crm_fixadas')
      .select('conversation_id, created_at')
      .eq('user_id', u.id)
      .order('created_at');
    if (error) return reply.send({ fixadas: [], pendenteMigracao: true });
    return reply.send({ fixadas: (data ?? []).map((f: any) => f.conversation_id) });
  });

  app.post('/api/crm/fixadas/:cid', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { cid } = req.params as { cid: string };
    const { data: conv } = await db
      .from('conversations')
      .select('id')
      .eq('id', cid)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    // Já fixada (outro aparelho/aba antiga)? Confirma sem reclamar do limite.
    const { data: ja } = await db
      .from('crm_fixadas')
      .select('conversation_id')
      .eq('user_id', u.id)
      .eq('conversation_id', cid)
      .maybeSingle();
    if (ja) return reply.send({ ok: true });
    const { count } = await db
      .from('crm_fixadas')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', u.id);
    if ((count ?? 0) >= 3) {
      return reply.code(400).send({ error: 'máximo de 3 conversas fixadas — desafixe uma primeiro' });
    }
    const { error } = await db.from('crm_fixadas').upsert({ user_id: u.id, conversation_id: cid });
    if (error) return reply.code(400).send({ error: 'rode a migração v1.9.3 no Supabase pra ativar o fixar' });
    return reply.send({ ok: true });
  });

  app.delete('/api/crm/fixadas/:cid', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { cid } = req.params as { cid: string };
    await db.from('crm_fixadas').delete().eq('user_id', u.id).eq('conversation_id', cid);
    return reply.send({ ok: true });
  });

  // ---------- Prévia da lista de conversas (última mensagem + não lidas) ----------
  app.get('/api/crm/conversas-previa', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    // Janela por ATIVIDADE (updated_at), não por criação — senão conversas
    // antigas que voltaram a falar hoje ficam sem prévia/badge. Fallback por
    // created_at enquanto a migração do updated_at não rodou.
    let { data: convs, error: eConv } = (await db
      .from('conversations')
      .select('id')
      .eq('tenant_id', u.tenant_id)
      .order('updated_at', { ascending: false })
      .limit(300)) as { data: any[] | null; error: any };
    if (eConv) {
      ({ data: convs } = (await db
        .from('conversations')
        .select('id')
        .eq('tenant_id', u.tenant_id)
        .order('created_at', { ascending: false })
        .limit(300)) as { data: any[] | null; error: any });
    }
    let foraPrevia: Set<string>;
    try {
      foraPrevia = await conversasComOutros(u);
    } catch {
      return reply.code(503).send({ error: 'não consegui carregar as prévias agora — tente de novo' });
    }
    const ids = (convs ?? []).map((c: any) => c.id).filter((id: string) => !foraPrevia.has(id));
    if (!ids.length) return reply.send({ previas: {} });
    const buscar = (cols: string) =>
      db.from('messages').select(cols).in('conversation_id', ids).neq('role', 'sistema').order('created_at', { ascending: false }).limit(900);
    let { data: msgs, error } = (await buscar('conversation_id, role, content, created_at, entrega')) as { data: any[] | null; error: any };
    if (error) ({ data: msgs, error } = (await buscar('conversation_id, role, content, created_at')) as { data: any[] | null; error: any }); // banco sem a coluna dos vistos
    if (error) return reply.send({ previas: {} });
    const previas: Record<string, { role: string; content: string; em: string; novas: number; entrega?: string | null; novasEm: string[] }> = {};
    const contando: Record<string, boolean> = {};
    for (const m of msgs ?? []) {
      const cid2 = (m as any).conversation_id as string;
      if (!previas[cid2]) {
        previas[cid2] = {
          role: (m as any).role,
          content: String((m as any).content ?? '').slice(0, 90),
          em: (m as any).created_at,
          novas: 0,
          entrega: (m as any).entrega ?? null,
          novasEm: [],
        };
        contando[cid2] = true;
      }
      if (contando[cid2]) {
        if ((m as any).role === 'user') {
          previas[cid2].novas++;
          if (previas[cid2].novasEm.length < 30) previas[cid2].novasEm.push((m as any).created_at); // a tela desconta o que já foi visto
        }
        else contando[cid2] = false; // achou resposta — para de contar
      }
    }
    return reply.send({ previas });
  });

  app.delete('/api/crm/rapidas/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { data: rap } = await db
      .from('crm_respostas_rapidas')
      .select('arquivo_path')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    await db.from('crm_respostas_rapidas').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    if (rap?.arquivo_path) {
      try {
        await removerAnexoStorage(rap.arquivo_path); // não deixa arquivo órfão
      } catch {
        // limpeza é melhor-esforço
      }
    }
    return reply.send({ ok: true });
  });

  // Edita o nome e o texto/legenda de uma mensagem rápida.
  // O arquivo de mídia não troca por aqui: pra substituir, exclui e recria.
  app.patch('/api/crm/rapidas/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const titulo = String(b.titulo ?? '').trim().slice(0, 60);
    const texto = String(b.texto ?? '').trim();
    if (!titulo) return reply.code(400).send({ error: 'dê um nome pro atalho' });
    if (texto.length > 4000) return reply.code(400).send({ error: 'mensagem longa demais' });
    const { data: atual } = await db
      .from('crm_respostas_rapidas')
      .select('*')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!atual) return reply.code(404).send({ error: 'mensagem rápida não encontrada' });
    if ((atual.tipo ?? 'texto') === 'texto' && !texto)
      return reply.code(400).send({ error: 'escreva a mensagem' });
    const { data, error } = await db
      .from('crm_respostas_rapidas')
      .update({ titulo, texto })
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .select('*')
      .single();
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({
      rapida: {
        id: data.id,
        titulo: data.titulo,
        texto: data.texto,
        tipo: data.tipo ?? 'texto',
        arquivo_nome: data.arquivo_nome ?? null,
      },
    });
  });

  // ---------- Caixa completa: conversas "Outros" (fora do funil da Júria) ----------
  // Privacidade (LGPD + sigilo profissional): a conta interna de suporte da
  // agência vê a LISTA de contatos (necessário pra operar/diagnosticar), mas
  // NUNCA o conteúdo das conversas — esse é só do escritório.
  const ehSuporteInterno = (u: CrmUsuario) =>
    u.email.startsWith('suporte+') && u.email.endsWith('@henriquecer.crm');

  app.get('/api/crm/outros', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('conversations')
      .select('id, contato, nome_contato, updated_at')
      .eq('tenant_id', u.tenant_id)
      .eq('espelho', true)
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error) return reply.send({ conversas: [], pendenteMigracao: true });
    return reply.send({ conversas: data ?? [], soLista: ehSuporteInterno(u) });
  });

  // Conversa espelho: valida tenant + bloqueia a conta de suporte
  const conversaEspelhoDoTenant = async (u: CrmUsuario, cid: string) => {
    const { data } = await db
      .from('conversations')
      .select('id, contato, espelho, nome_contato')
      .eq('id', cid)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    return data && data.espelho ? data : null;
  };

  app.get('/api/crm/outros/:cid/mensagens', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (ehSuporteInterno(u)) return reply.code(403).send({ error: 'sem acesso' });
    const { cid } = req.params as { cid: string };
    const conv = await conversaEspelhoDoTenant(u, cid);
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    const { data, error } = await db
      .from('messages')
      .select('*')
      .eq('conversation_id', cid)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }) // desempate fixo: a conferência (40) e a carga (500) têm que ver a mesma ordem
      .limit(limiteMsgs(req));
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ contato: conv.contato, nome: conv.nome_contato, mensagens: (data ?? []).reverse() });
  });

  app.post('/api/crm/outros/:cid/responder', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (ehSuporteInterno(u)) return reply.code(403).send({ error: 'sem acesso' });
    const { cid } = req.params as { cid: string };
    const bo = (req.body ?? {}) as any;
    const texto = String(bo.texto ?? '').trim();
    if (!texto) return reply.code(400).send({ error: 'escreva a mensagem' });
    if (texto.length > 4000) return reply.code(400).send({ error: 'mensagem longa demais' });
    const conv = await conversaEspelhoDoTenant(u, cid);
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    const saidaO = await instanciaDeResposta(u, bo.canal);
    if ('erro' in saidaO) return reply.code(400).send({ error: saidaO.erro });
    const citacaoO = await buscarCitacao(String(bo.reply_to ?? ''), cid);
    let waIdO: string | null = null;
    try {
      waIdO = await sendText(saidaO.instancia, conv.contato, texto, {
        manual: true,
        quotedId: citacaoO?.waId ?? null,
        quotedText: citacaoO?.texto ?? null,
      });
    } catch {
      return reply.code(502).send({ error: 'não consegui enviar — o WhatsApp está conectado?' });
    }
    await addMessage(cid, 'advogado', texto, 'crm', {
      waId: waIdO,
      quoteTexto: citacaoO?.texto ?? null,
      quoteRole: citacaoO?.role ?? null,
      canal: saidaO.canal,
    });
    await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', cid);
    return reply.send({ ok: true });
  });

  app.post('/api/crm/outros/:cid/promover', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (ehSuporteInterno(u)) return reply.code(403).send({ error: 'sem acesso' });
    const { cid } = req.params as { cid: string };
    const conv = await conversaEspelhoDoTenant(u, cid);
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    // Entra no funil mas a Júria fica em SILÊNCIO ('encaminhado') — cliente
    // antigo promovido não deve receber script de triagem do nada. Pra ligar
    // a Júria neste contato: #atender no WhatsApp.
    await db
      .from('conversations')
      .update({ espelho: false, status: 'encaminhado', updated_at: new Date().toISOString() })
      .eq('id', cid);
    await ensureLead(cid, u.tenant_id, conv.nome_contato ?? null);
    logger.info({ tenant: u.tenant_id, conversa: cid }, 'Conversa "Outros" promovida a lead pelo CRM');
    return reply.send({ ok: true });
  });

  // ---------- Criar grupo do caso no WhatsApp (manual, pelo SDR/advogado) ----------
  app.post('/api/crm/leads/:id/grupo', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const normaliza = (s: string): string | null => {
      const d = String(s ?? '').replace(/\D/g, '');
      if (d.length < 10) return null;
      return d.length <= 11 ? `55${d}` : d;
    };
    const { data: lead } = await db
      .from('leads')
      .select('nome, conversation_id, conversations(contato)')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    const contato = (lead as any)?.conversations?.contato;
    if (!contato) return reply.code(400).send({ error: 'este lead não tem conversa no WhatsApp' });
    const { data: tenant } = await db
      .from('tenants')
      .select('evolution_instance, modo_atendimento, whatsapp_advogado, nome_escritorio')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
      return reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado' });
    }
    const nomeGrupo = String(b.nome ?? '').trim().slice(0, 90) || `Caso — ${lead?.nome ?? 'Cliente'}`;
    const participantes = new Set<string>();
    participantes.add(String(contato));
    const adv = normaliza(tenant.whatsapp_advogado ?? '');
    if (adv) participantes.add(adv);
    for (const extra of String(b.extras ?? '').split(/[,;\n]/)) {
      const n = normaliza(extra);
      if (n) participantes.add(n);
    }
    // Colaboradores marcados: o número vem do cadastro de cada um (nunca do navegador)
    const semWhats: string[] = [];
    const marcados = idsDe(b.membros);
    if (marcados.length) {
      const equipe = await membrosDoEscritorio(u.tenant_id);
      for (const m of equipe.filter((x) => marcados.includes(x.id))) {
        const n = normaliza(m.telefone);
        if (n) participantes.add(n);
        else semWhats.push(m.nome.split(/\s+/)[0]);
      }
    }
    try {
      const grupo = await criarGrupo(tenant.evolution_instance, nomeGrupo, [...participantes]);
      const groupJid = grupo?.id ?? grupo?.groupJid ?? grupo?.gid ?? null;
      // Boas-vindas no grupo + link de convite na conversa 1-a-1 (garantia de acesso)
      if (groupJid) {
        const boasVindas = String(b.mensagem ?? '').trim() ||
          `Olá! Criamos este grupo para acompanhar seu caso de pertinho. 💛 — ${tenant.nome_escritorio}`;
        sendText(tenant.evolution_instance, groupJid, boasVindas, { manual: true }).catch(() => {});
        const link = await conviteGrupo(tenant.evolution_instance, groupJid);
        if (link) {
          sendText(
            tenant.evolution_instance,
            contato,
            `Criamos o grupo "${nomeGrupo}" pra acompanhar seu caso! Se ele não apareceu aí, entra por este link: ${link}`,
            { manual: true },
          ).catch(() => {});
        }
      }
      logger.info({ tenant: u.tenant_id, lead: id, grupo: groupJid }, 'Grupo do caso criado pelo CRM');
      return reply.send({ ok: true, grupo: nomeGrupo, semWhats });
    } catch (err: any) {
      logger.error({ err }, 'Falha ao criar grupo do caso');
      return reply.code(502).send({ error: 'não consegui criar o grupo — o WhatsApp do escritório está conectado?' });
    }
  });

  // ---------- Mensagens agendadas (custo zero de IA) ----------
  // O texto fica guardado e o servidor envia na hora marcada pelo WhatsApp
  // do escritório, como envio MANUAL — ao disparar, a Júria pausa 24h.
  app.post('/api/crm/leads/:id/agendar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const texto = String(b.texto ?? '').trim();
    const enviarEm = new Date(String(b.enviar_em ?? ''));
    if (!texto) return reply.code(400).send({ error: 'escreva a mensagem' });
    if (texto.length > 4000) return reply.code(400).send({ error: 'mensagem longa demais' });
    if (Number.isNaN(enviarEm.getTime()) || enviarEm.getTime() < Date.now() - 60_000) {
      return reply.code(400).send({ error: 'escolha uma data/hora no futuro' });
    }
    if (enviarEm.getTime() > Date.now() + 90 * 86_400_000) {
      return reply.code(400).send({ error: 'agendamento de até 90 dias' });
    }
    const { data: lead } = await db
      .from('leads')
      .select('conversation_id, conversations(contato)')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    const contato = (lead as any)?.conversations?.contato;
    if (!lead?.conversation_id || !contato) {
      return reply.code(400).send({ error: 'este lead não tem conversa no WhatsApp' });
    }
    const { data: tenant } = await db
      .from('tenants')
      .select('evolution_instance, modo_atendimento')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
      return reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado' });
    }
    const { data, error } = await db
      .from('crm_agendadas')
      .insert({
        tenant_id: u.tenant_id,
        lead_id: id,
        conversation_id: lead.conversation_id,
        contato,
        texto,
        enviar_em: enviarEm.toISOString(),
        criado_por: (u as any).email ?? '',
      })
      .select()
      .maybeSingle();
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true, agendada: data });
  });

  app.get('/api/crm/leads/:id/agendadas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { data, error } = await db
      .from('crm_agendadas')
      .select('id, texto, enviar_em, status')
      .eq('tenant_id', u.tenant_id)
      .eq('lead_id', id)
      .eq('status', 'pendente')
      .order('enviar_em')
      .limit(50);
    if (error) return reply.send({ agendadas: [] }); // migração pendente — não quebra a tela
    return reply.send({ agendadas: data ?? [] });
  });

  app.delete('/api/crm/agendadas/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { data: ag, error: eAg } = await db.from('crm_agendadas').select('lead_id').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (eAg) return reply.code(503).send({ error: 'não consegui conferir esta mensagem agendada — tente de novo' });
    if ((ag as any)?.lead_id) {
      try {
        if (await conversaComOutro(u, { leadId: String((ag as any).lead_id) })) return reply.code(403).send({ error: 'este atendimento está com outra pessoa da equipe', comOutro: true });
      } catch {
        return reply.code(503).send({ error: 'não consegui conferir de quem é este atendimento — tente de novo' });
      }
    }
    const { error } = await db
      .from('crm_agendadas')
      .update({ status: 'cancelada' })
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .eq('status', 'pendente');
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  // ---------- Notificações push (Web Push, custo zero) ----------
  app.get('/api/crm/push/chave', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const chaves = await getVapid();
    if (!chaves) return reply.code(503).send({ error: 'push indisponível (migração pendente)' });
    return reply.send({ publicKey: chaves.publicKey });
  });

  app.post('/api/crm/push/sub', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const endpoint = String(b.endpoint ?? '');
    const p256dh = String(b.keys?.p256dh ?? '');
    const authKey = String(b.keys?.auth ?? '');
    if (!endpointPushValido(endpoint) || !p256dh || !authKey) {
      return reply.code(400).send({ error: 'inscrição inválida' });
    }
    const prefs = typeof b.prefs === 'object' && b.prefs ? b.prefs : {};
    const { error } = await db
      .from('crm_push_subs')
      .upsert(
        { tenant_id: u.tenant_id, email: u.email ?? '', endpoint, p256dh, auth: authKey, prefs },
        { onConflict: 'endpoint' },
      );
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  app.patch('/api/crm/push/sub', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const endpoint = String(b.endpoint ?? '');
    if (!endpoint) return reply.code(400).send({ error: 'endpoint é obrigatório' });
    const prefs = typeof b.prefs === 'object' && b.prefs ? b.prefs : {};
    const { error } = await db
      .from('crm_push_subs')
      .update({ prefs })
      .eq('endpoint', endpoint)
      .eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  app.delete('/api/crm/push/sub', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const endpoint = String(((req.body ?? {}) as any).endpoint ?? '');
    if (endpoint) await db.from('crm_push_subs').delete().eq('endpoint', endpoint).eq('tenant_id', u.tenant_id);
    return reply.send({ ok: true });
  });

  // Teste: dispara uma notificação de verdade pro próprio escritório
  app.post('/api/crm/push/teste', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    await enviarPushTenant(u.tenant_id, 'teste', '🔔 Notificações ativadas!', 'Tudo certo — os avisos do CRM vão chegar assim.');
    return reply.send({ ok: true });
  });

  // ---------- Financeiro: parcelas (pago | pendente | atrasado) ----------
  app.get('/api/crm/parcelas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (semFinanceiro(u, reply)) return;
    const { data, error } = await db
      .from('crm_parcelas')
      .select('*, leads(nome)')
      .eq('tenant_id', u.tenant_id)
      .order('vencimento')
      .limit(1000);
    if (error) return reply.send({ parcelas: [], pendenteMigracao: true });
    return reply.send({ parcelas: data ?? [] });
  });

  /** Data de calendário de verdade, entre 2000 e 2100 (2025-13-45 e 0050-01-15 não passam). */
  const dataDeParcela = (v: unknown): v is string => {
    if (typeof v !== 'string' || !/^(20\d{2}|2100)-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + 'T12:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  };
  app.post('/api/crm/parcelas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (semFinanceiro(u, reply, true)) return;
    const b = (req.body ?? {}) as any;
    const valor = Math.round((Number(b.valor ?? 0) || 0) * 100) / 100;
    const venc = String(b.vencimento ?? '');
    if (!(valor > 0) || valor > 100_000_000) return reply.code(400).send({ error: 'informe o valor' });
    if (!dataDeParcela(venc)) return reply.code(400).send({ error: 'informe o vencimento' });
    if (!(await leadDoTenant(u, b.lead_id))) return reply.code(400).send({ error: 'cliente inválido' });
    // repetir: gera N parcelas mensais a partir do vencimento (ex.: 12x)
    const repetir = Math.min(Math.max(Math.floor(Number(b.repetir ?? 1)) || 1, 1), 48);
    // entrada recebida no ato do fechamento: nasce paga num passo só (nunca fica "pendente
    // vencendo hoje" à mercê da régua de lembretes). Só vale pra parcela única.
    const jaPaga = b.status === 'pago' && repetir === 1;
    // soma (opcional): quanto as N parcelas têm de somar. Divisão que não fecha (ex.: 1.000 em 3x)
    // deixa os centavos na última parcela. Só aceita ajuste de centavos — nunca um valor diferente.
    let ultima = valor;
    if (b.soma !== undefined && b.soma !== null && repetir > 1) {
      const soma = Math.round((Number(b.soma) || 0) * 100) / 100;
      const resto = Math.round((soma - valor * (repetir - 1)) * 100) / 100;
      if (!(resto > 0) || resto > 100_000_000 || Math.abs(resto - valor) > 0.5) return reply.code(400).send({ error: 'o valor das parcelas não fecha com o total — confira os números' });
      ultima = resto;
    }
    const linhas = [];
    const base = new Date(venc + 'T12:00:00Z');
    for (let i = 0; i < repetir; i++) {
      // mês a mês sem pular: dia 31 vira o último dia do mês curto
      const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + i, 1, 12));
      const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      d.setUTCDate(Math.min(base.getUTCDate(), ultimo));
      linhas.push({
        tenant_id: u.tenant_id,
        lead_id: b.lead_id || null,
        descricao: String(b.descricao ?? '').slice(0, 200) + (repetir > 1 ? ` (${i + 1}/${repetir})` : ''),
        valor: i === repetir - 1 ? ultima : valor,
        vencimento: d.toISOString().slice(0, 10),
        ...(jaPaga ? { status: 'pago', pago_em: new Date().toISOString() } : {}),
      });
    }
    const { data, error } = await db.from('crm_parcelas').insert(linhas).select('*');
    if (error) {
      logger.error({ err: error.message, tenant: u.tenant_id }, 'Parcelas: falha ao criar');
      return reply.code(500).send({ error: 'não consegui criar as parcelas agora — tente de novo' });
    }
    logger.info({ tenant: u.tenant_id, por: u.email, qtd: linhas.length, valor, ultima, jaPaga }, 'Parcelas criadas');
    return reply.send({ ok: true, parcelas: data });
  });

  app.patch('/api/crm/parcelas/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (semFinanceiro(u, reply, true)) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'parcela inválida' });
    const b = (req.body ?? {}) as any;
    const { data: atual, error: eAtual } = await db.from('crm_parcelas').select('*').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (eAtual) return reply.code(500).send({ error: 'não consegui abrir a parcela agora — tente de novo' });
    // parcela com cobrança no Asaas mexe na conta do escritório: o suporte da agência não faz isso
    if (atual?.asaas_id && ehSuporteHenriquecer(u)) return reply.code(403).send({ error: 'parcela com cobrança no Asaas só é alterada por alguém do escritório' });
    if (!atual) return reply.code(404).send({ error: 'parcela não encontrada' });
    const patch: Record<string, unknown> = {};
    const edicao: { valor?: number; vencimento?: string; descricao?: string } = {};
    if (b.valor !== undefined) {
      const v = Math.round((Number(b.valor) || 0) * 100) / 100;
      if (!(v > 0) || v > 100_000_000) return reply.code(400).send({ error: 'informe o valor' });
      patch.valor = edicao.valor = v;
    }
    if (b.vencimento !== undefined) {
      if (!dataDeParcela(b.vencimento)) return reply.code(400).send({ error: 'vencimento inválido' });
      patch.vencimento = edicao.vencimento = b.vencimento;
    }
    if (b.descricao !== undefined) patch.descricao = edicao.descricao = String(b.descricao).slice(0, 200);
    // parcela com cobrança no Asaas: a mudança vale lá primeiro (senão o boleto fica diferente do CRM)
    if (Object.keys(edicao).length) {
      const g = await aoEditar(u.tenant_id, atual, edicao);
      if (g.bloqueia) return reply.code(409).send({ error: g.bloqueia });
    }
    const marcarPaga = b.status === 'pago' && atual.status !== 'pago';
    if (b.status === 'pago') {
      patch.status = 'pago';
      if (marcarPaga) patch.pago_em = new Date().toISOString();
    } else if (b.status === 'pendente') {
      if (atual.status === 'pago') {
        const g = await aoReabrir(u.tenant_id, atual);
        if (g.bloqueia) return reply.code(409).send({ error: g.bloqueia });
      }
      patch.status = 'pendente';
      patch.pago_em = null;
    }
    if (!Object.keys(patch).length) return reply.code(400).send({ error: 'nada pra atualizar' });
    const { error } = await db.from('crm_parcelas').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) {
      logger.error({ err: error.message, tenant: u.tenant_id }, 'Parcelas: falha ao alterar');
      return reply.code(500).send({ error: 'não consegui salvar a parcela agora — tente de novo' });
    }
    logger.info({ tenant: u.tenant_id, por: u.email, parcela: id, campos: Object.keys(patch), comAsaas: !!atual.asaas_id }, 'Parcela alterada');
    let aviso: string | undefined;
    if (marcarPaga) aviso = (await aoMarcarPaga(u.tenant_id, { ...atual, ...edicao })).aviso;
    return reply.send({ ok: true, aviso });
  });

  app.delete('/api/crm/parcelas/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (semFinanceiro(u, reply, true)) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'parcela inválida' });
    const { data: atual, error: eAtual } = await db.from('crm_parcelas').select('*').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    // sem conseguir ler, não apaga: a parcela pode ter um boleto vivo no Asaas
    if (eAtual) return reply.code(500).send({ error: 'não consegui abrir a parcela agora — tente de novo' });
    let aviso: string | undefined;
    if (atual) {
      if (atual.asaas_id && ehSuporteHenriquecer(u)) return reply.code(403).send({ error: 'parcela com cobrança no Asaas só é apagada por alguém do escritório' });
      // com cobrança no Asaas, apaga lá primeiro — boleto órfão continuaria cobrando o cliente
      const g = await aoExcluir(u.tenant_id, atual);
      if (g.bloqueia) return reply.code(409).send({ error: g.bloqueia });
      aviso = g.aviso;
    }
    const { error } = await db.from('crm_parcelas').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) {
      logger.error({ err: error.message, tenant: u.tenant_id }, 'Parcelas: falha ao apagar');
      return reply.code(500).send({ error: 'não consegui apagar a parcela agora — tente de novo' });
    }
    if (atual) logger.info({ tenant: u.tenant_id, por: u.email, parcela: id, valor: atual.valor, comAsaas: !!atual.asaas_id }, 'Parcela apagada');
    return reply.send({ ok: true, aviso });
  });

  // ---------- Cobrança pelo WhatsApp (parcela pendente/atrasada) ----------
  // A mensagem (editável no CRM) sai pelo WhatsApp do escritório como envio
  // MANUAL — a Júria pausa 24h na conversa pra resposta ficar com o escritório.
  app.post('/api/crm/parcelas/:id/cobrar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (semFinanceiro(u, reply, true)) return;
    const { id } = req.params as { id: string };
    const texto = String(((req.body ?? {}) as any).texto ?? '').trim();
    if (!texto) return reply.code(400).send({ error: 'escreva a mensagem de cobrança' });
    if (texto.length > 2000) return reply.code(400).send({ error: 'mensagem longa demais' });
    const { data: parc } = await db
      .from('crm_parcelas')
      .select('id, status, lead_id')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!parc) return reply.code(404).send({ error: 'parcela não encontrada' });
    if (parc.status === 'pago') return reply.code(400).send({ error: 'esta parcela já está paga' });
    if (!parc.lead_id) return reply.code(400).send({ error: 'parcela sem cliente vinculado' });
    // a mensagem de cobrança sai na conversa do cliente: se o atendimento está com outra pessoa, é ela quem manda
    try {
      if (await conversaComOutro(u, { leadId: String(parc.lead_id) }))
        return reply.code(403).send({ error: 'o atendimento deste cliente está com outra pessoa da equipe — peça a ela (ou ao administrador) pra mandar a cobrança', comOutro: true });
    } catch {
      return reply.code(503).send({ error: 'não consegui conferir de quem é este atendimento — tente de novo' });
    }
    const { data: lead } = await db
      .from('leads')
      .select('conversation_id, conversations(contato)')
      .eq('id', parc.lead_id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    const contato = (lead as any)?.conversations?.contato;
    if (!lead?.conversation_id || !contato) {
      return reply.code(400).send({ error: 'este cliente não tem conversa no WhatsApp' });
    }
    const { data: tenant } = await db
      .from('tenants')
      .select('evolution_instance, modo_atendimento')
      .eq('id', u.tenant_id)
      .maybeSingle();
    if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
      return reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado' });
    }
    try {
      var waIdCob: string | null = null;
      waIdCob = await sendText(tenant.evolution_instance, contato, texto, { manual: true });
    } catch (err) {
      logger.error({ err, parcela: id }, 'Falha ao enviar cobrança pelo CRM');
      return reply.code(502).send({ error: 'não consegui enviar — o WhatsApp está conectado?' });
    }
    await addMessage(lead.conversation_id, 'advogado', texto, 'crm', { waId: waIdCob });
    await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', lead.conversation_id);
    logger.info({ tenant: u.tenant_id, parcela: id }, 'Cobrança de parcela enviada pelo CRM');
    return reply.send({ ok: true });
  });

  // ---------- Eventos (agenda) ----------
  app.get('/api/crm/eventos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { de, ate } = req.query as { de?: string; ate?: string };
    let q = db.from('crm_eventos').select('*, leads(nome)').eq('tenant_id', u.tenant_id).order('inicio');
    if (de) q = q.gte('inicio', de);
    if (ate) q = q.lte('inicio', ate);
    const { data, error } = await q.limit(500);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ eventos: data });
  });

  app.post('/api/crm/eventos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    if (!b.titulo || !b.inicio) return reply.code(400).send({ error: 'título e início são obrigatórios' });
    if (!(await leadDoTenant(u, b.lead_id))) return reply.code(400).send({ error: 'lead inválido' });
    const { data, error } = await db
      .from('crm_eventos')
      .insert({
        tenant_id: u.tenant_id,
        lead_id: b.lead_id ?? null,
        tipo: b.tipo === 'followup' ? 'followup' : b.tipo === 'audiencia' ? 'audiencia' : 'reuniao',
        titulo: b.titulo,
        inicio: b.inicio,
        local: b.local ?? 'Meet',
        notas: b.notas ?? '',
      })
      .select('*')
      .single();
    if (error) return reply.code(500).send({ error: error.message });
    // Se veio de um lead, avança a etapa para "reuniao" (sem regredir)
    if (b.lead_id && b.tipo !== 'followup') {
      await db
        .from('leads')
        .update({ etapa: 'reuniao', updated_at: new Date().toISOString() })
        .eq('id', b.lead_id)
        .eq('tenant_id', u.tenant_id)
        .in('etapa', ['novo', 'qualificado']);
    }
    if (b.tipo !== 'followup') {
      const quando = new Date(b.inicio).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio',
      });
      const titulo = b.tipo === 'audiencia' ? '⚖️ Audiência marcada' : '📅 Reunião agendada';
      enviarPushTenant(u.tenant_id, 'reuniao', titulo, `${b.titulo} — ${quando}${b.local ? ` · ${b.local}` : ''}`).catch(() => {});
      avisarAgenciaReuniao(u.tenant_id, String(b.titulo), String(b.inicio)).catch(() => {});
    }
    return reply.send({ evento: data });
  });

  app.patch('/api/crm/eventos/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const patch: Record<string, unknown> = {};
    for (const c of ['titulo', 'inicio', 'local', 'notas', 'tipo', 'concluido', 'status'] as const) {
      if (b[c] !== undefined) patch[c] = b[c];
    }
    const { error } = await db.from('crm_eventos').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  app.delete('/api/crm/eventos/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { error } = await db.from('crm_eventos').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  // ---------- Módulos do escritório (liga/desliga o que aparece no menu) ----------
  // Cada escritório escolhe o que usa: desligado, o módulo some do menu e
  // não incomoda quem não precisa. `pronto: false` = chega em breve (só vitrine).
  const MODULOS: { id: string; padrao: boolean; pronto: boolean }[] = [
    { id: 'aviso_cliente', padrao: false, pronto: false },
    // Marcas no INPI: INPI_MODULO=off no .env tira o módulo do ar (volta a "em breve" e para tudo)
    { id: 'inpi', padrao: false, pronto: inpiNoAr() },
    { id: 'asaas', padrao: false, pronto: true },
  ];
  /**
   * Quem pode LIGAR o módulo do Asaas (desligar, qualquer admin pode). Liberado pra todos os
   * escritórios desde a 2.7.10; ASAAS_LIBERADO=piloto no .env volta a fechar (só o suporte liga).
   */
  const asaasLiberado = (u: CrmUsuario): boolean => process.env.ASAAS_LIBERADO !== 'piloto' || ehSuporteHenriquecer(u);
  const lerModulos = (salvo: unknown): Record<string, boolean> => {
    const obj = salvo && typeof salvo === 'object' ? (salvo as Record<string, unknown>) : {};
    const out: Record<string, boolean> = {};
    for (const m of MODULOS) out[m.id] = m.pronto ? (typeof obj[m.id] === 'boolean' ? (obj[m.id] as boolean) : m.padrao) : false;
    return out;
  };

  app.get('/api/crm/modulos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db.from('tenants').select('modulos').eq('id', u.tenant_id).maybeSingle();
    return reply.send({
      modulos: lerModulos(error ? null : (data as any)?.modulos),
      // Asaas está em piloto: aparece como "em breve" pra quem não pode ligar e ainda não tem
      catalogo: MODULOS.map((m) => ({ id: m.id, pronto: m.id === 'asaas' ? asaasLiberado(u) || lerModulos(error ? null : (data as any)?.modulos).asaas === true : m.pronto })),
      pendenteMigracao: !!error,
    });
  });

  app.patch('/api/crm/modulos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const id = String(b.id ?? '');
    const mod = MODULOS.find((m) => m.id === id);
    if (!mod) return reply.code(400).send({ error: 'módulo desconhecido' });
    if (!mod.pronto) return reply.code(400).send({ error: 'esse módulo chega em breve' });
    if (id === 'asaas' && b.ligado === true && !asaasLiberado(u)) return reply.code(400).send({ error: 'esse módulo chega em breve' });
    if (id === 'asaas' && ehSuporteHenriquecer(u) && process.env.ASAAS_LIBERADO !== 'piloto') {
      return reply.code(403).send({ error: 'quem liga e desliga a Cobrança Asaas é o administrador do escritório' });
    }
    const { data, error } = await db.from('tenants').select('modulos').eq('id', u.tenant_id).maybeSingle();
    if (error) return reply.code(400).send({ error: 'peça pra HENRIQUECER rodar a migração dos módulos' });
    const atual = lerModulos((data as any)?.modulos);
    atual[id] = b.ligado === true;
    const { error: e2 } = await db.from('tenants').update({ modulos: atual }).eq('id', u.tenant_id);
    if (e2) return reply.code(500).send({ error: e2.message });
    logger.info({ tenant: u.tenant_id, modulo: id, ligado: atual[id], por: u.email }, 'Módulo do CRM alterado');
    return reply.send({ ok: true, modulos: atual });
  });

  // ---------- Perfil (nome e foto do usuário) ----------
  app.get('/api/crm/perfil', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    try {
      let r: any = await db.from('crm_usuarios').select('nome, email, foto, telefone').eq('id', u.id).maybeSingle();
      if (r.error) r = await db.from('crm_usuarios').select('nome, email, foto').eq('id', u.id).maybeSingle();
      const { data, error } = r;
      if (error) throw error;
      return reply.send({ nome: data?.nome ?? u.nome, email: data?.email ?? u.email, foto: data?.foto ?? null, telefone: data?.telefone ?? '' });
    } catch {
      // Coluna foto ainda sem migração — devolve o básico sem quebrar.
      return reply.send({ nome: u.nome, email: u.email, foto: null });
    }
  });

  app.patch('/api/crm/perfil', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as { nome?: string; foto?: string | null; telefone?: string | null };
    const patch: Record<string, unknown> = {};
    if (b.nome !== undefined && b.nome.trim()) patch.nome = b.nome.trim();
    if (b.telefone !== undefined) {
      const dig = String(b.telefone ?? '').replace(/\D/g, '');
      if (dig && (dig.length < 10 || dig.length > 13)) return reply.code(400).send({ error: 'WhatsApp inválido — informe com DDD' });
      patch.telefone = dig || null;
    }
    if (b.foto !== undefined) {
      if (b.foto === null || b.foto === '') patch.foto = null;
      else if (/^data:image\/(jpeg|png|webp);base64,/.test(b.foto) && b.foto.length <= 200_000) patch.foto = b.foto;
      else return reply.code(400).send({ error: 'imagem inválida ou grande demais' });
    }
    if (Object.keys(patch).length === 0) return reply.code(400).send({ error: 'nada para atualizar' });
    let { error } = await db.from('crm_usuarios').update(patch).eq('id', u.id);
    let telefoneSalvo = 'telefone' in patch;
    if (error && 'telefone' in patch && /telefone|column/i.test(error.message ?? '')) {
      // banco ainda sem a coluna do telefone: salva o resto e avisa que o WhatsApp não foi gravado
      delete patch.telefone;
      telefoneSalvo = false;
      error = Object.keys(patch).length ? (await db.from('crm_usuarios').update(patch).eq('id', u.id)).error : null;
      if (!error) return reply.send({ ok: true, telefoneSalvo: false });
    }
    if (error) {
      logger.error({ err: error }, 'Falha ao salvar perfil do CRM');
      return reply.code(500).send({ error: 'não consegui salvar — a migração v1.4 já foi rodada no Supabase?' });
    }
    return reply.send({ ok: true });
  });

  // ---------- Comentários (em demandas e leads) ----------
  app.get('/api/crm/comentarios', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { demanda_id, lead_id } = req.query as { demanda_id?: string; lead_id?: string };
    if (!demanda_id && !lead_id) return reply.code(400).send({ error: 'informe demanda_id ou lead_id' });
    if (demanda_id) {
      const { data: dm } = await db.from('crm_demandas').select('*').eq('id', demanda_id).eq('tenant_id', u.tenant_id).maybeSingle();
      if (!dm || !podeVerDemanda(u, dm)) return reply.code(404).send({ error: 'demanda não encontrada' });
    }
    let q = db.from('crm_comentarios').select('*').eq('tenant_id', u.tenant_id).order('created_at');
    q = demanda_id ? q.eq('demanda_id', demanda_id) : q.eq('lead_id', lead_id);
    const { data, error } = await q.limit(200);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ comentarios: data });
  });

  // Menção @nome num comentário: avisa o colega citado no sininho do CRM.
  // Melhor-esforço — se a tabela ainda não existir (migração pendente), ignora.
  const notificarMencoes = async (
    u: CrmUsuario,
    texto: string,
    leadId: string | null,
    demandaId: string | null,
  ): Promise<string[]> => {
    if (!texto.includes('@')) return [];
    const { data: equipe } = await db.from('crm_usuarios').select('id, nome, email').eq('tenant_id', u.tenant_id);
    if (!equipe?.length) return [];
    const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const alvo = norm(texto);
    let linkTipo: string | null = null;
    let linkId: string | null = null;
    let contexto = '';
    if (leadId) {
      linkTipo = 'lead';
      linkId = leadId;
      const { data: l } = await db.from('leads').select('nome').eq('id', leadId).maybeSingle();
      contexto = l?.nome ? ` no lead ${l.nome}` : ' num lead';
    } else if (demandaId) {
      linkTipo = 'demanda';
      linkId = demandaId;
      const { data: dm } = await db.from('crm_demandas').select('titulo').eq('id', demandaId).maybeSingle();
      contexto = dm?.titulo ? ` na demanda "${dm.titulo}"` : ' numa demanda';
    }
    const linhas: Record<string, unknown>[] = [];
    for (const membro of equipe) {
      if (membro.id === u.id) continue; // mencionar a si mesmo não gera aviso
      const primeiro = norm(String(membro.nome ?? '').trim().split(/\s+/)[0] ?? '');
      // fronteira de palavra: "@ana" não pode casar com "@anabela"
      const escapado = primeiro.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const reMencao = new RegExp('@' + escapado + '(?![a-z0-9])');
      if (primeiro.length >= 3 && reMencao.test(alvo)) {
        linhas.push({
          tenant_id: u.tenant_id,
          user_id: membro.id,
          tipo: 'mencao',
          autor: u.nome || u.email,
          texto: `${u.nome || u.email} mencionou você${contexto}: "${texto.slice(0, 160)}"`,
          link_tipo: linkTipo,
          link_id: linkId,
        });
      }
    }
    if (linhas.length) await db.from('crm_notificacoes').insert(linhas);
    return linhas.map((l) => String(l.user_id));
  };

  // ---------- Anexo em comentário de demanda ----------
  // Até 3 arquivos por comentário, 8 MB cada. O arquivo fica no bucket privado, embaixo do
  // escritório e da demanda, e só sai pela rota do comentário (que confere quem vê a demanda).
  const MIMES_CMT: Record<string, RegExp> = {
    'image/jpeg': /^\/9j\//, // FF D8 FF
    'image/png': /^iVBORw0KGg/, // 89 50 4E 47 0D 0A 1A
    'image/webp': /^UklGR/, // RIFF
    'application/pdf': /^JVBERi/, // %PDF
    'application/msword': /^0M8R4KGx/, // D0 CF 11 E0
    'application/vnd.ms-excel': /^0M8R4KGx/,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': /^UEsDB/, // PK..
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': /^UEsDB/,
  };
  const MAX_ANEXO_CMT = 8 * 1024 * 1024;
  const MAX_CMT_COM_ANEXO = 60;
  let anexosCmtCache: { ok: boolean; em: number } | null = null;
  /** O banco já tem a coluna dos anexos de comentário? (antes do SQL novo: tudo segue como era) */
  async function temAnexosCmt(): Promise<boolean> {
    if (anexosCmtCache && (anexosCmtCache.ok || Date.now() - anexosCmtCache.em < 60_000)) return anexosCmtCache.ok;
    const { error } = await db.from('crm_comentarios').select('anexos').limit(1);
    anexosCmtCache = { ok: !error, em: Date.now() };
    return !error;
  }
  const nomeDeArquivo = (v: unknown): string =>
    ((String(v ?? '') as any).toWellFormed?.() ?? String(v ?? ''))
      // sem controles, sem sinais de caminho e sem os marcadores invisíveis que invertem o texto (disfarçam a extensão)
      .replace(/[\u0000-\u001f\u007f"\\/<>:|?*\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 110)
      .replace(/[\ud800-\udbff]$/, '') || 'arquivo';
  /** O nome sempre termina com a extensão do tipo que o servidor conferiu (nunca "contrato.pdf.html"). */
  const nomeComExtensao = (v: unknown, mime: string): string => {
    const nome = nomeDeArquivo(v);
    const ext = extensaoDoMime(mime);
    const aceitas = ext === 'jpg' ? ['jpg', 'jpeg'] : [ext];
    return aceitas.some((e) => nome.toLowerCase().endsWith('.' + e)) ? nome : `${nome}.${ext}`;
  };
  const apagarArquivosCmt = async (anexos: unknown, tenantId: string): Promise<void> => {
    for (const a of Array.isArray(anexos) ? anexos : []) {
      const p = String((a as any)?.path ?? '');
      if (p.startsWith(`${tenantId}/demandas/`)) await removerAnexoStorage(p).catch(() => undefined);
    }
  };

  app.post('/api/crm/comentarios', { bodyLimit: 36 * 1024 * 1024 }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const arquivos: any[] = Array.isArray(b.anexos) ? b.anexos : [];
    if (!b.texto?.trim() && !arquivos.length) return reply.code(400).send({ error: 'escreva o comentário' });
    if (!b.demanda_id && !b.lead_id) return reply.code(400).send({ error: 'informe demanda_id ou lead_id' });
    if (!(await leadDoTenant(u, b.lead_id)) || !(await demandaDoTenant(u, b.demanda_id))) {
      return reply.code(400).send({ error: 'vínculo inválido' });
    }
    let demanda: any = null;
    if (b.demanda_id) {
      ({ data: demanda } = await db.from('crm_demandas').select('*').eq('id', b.demanda_id).eq('tenant_id', u.tenant_id).maybeSingle());
      if (!podeVerDemanda(u, demanda)) return reply.code(404).send({ error: 'demanda não encontrada' });
    }
    // anexos: só em comentário de demanda, e só depois do SQL novo
    const anexos: { path: string; nome: string; mime: string; tamanho: number }[] = [];
    if (arquivos.length) {
      if (!demanda) return reply.code(400).send({ error: 'anexo só em comentário de demanda' });
      if (!ehAdmin(u) && acessoArea(u, 'demandas') === 'nao') return reply.code(403).send({ error: 'seu acesso não inclui Demandas', semAcesso: true });
      if (!(await temAnexosCmt())) return reply.code(409).send({ error: 'anexo em comentário ainda está sendo preparado neste escritório — avise o suporte' });
      if (arquivos.length > 3) return reply.code(400).send({ error: 'no máximo 3 arquivos por comentário' });
      // freio de espaço: uma demanda não vira depósito de arquivos
      const jaTem = await db.from('crm_comentarios').select('id').eq('tenant_id', u.tenant_id).eq('demanda_id', demanda.id).not('anexos', 'is', null).limit(MAX_CMT_COM_ANEXO + 1);
      if ((jaTem.data ?? []).length >= MAX_CMT_COM_ANEXO) return reply.code(400).send({ error: 'esta demanda já tem muitos anexos — apague algum comentário com arquivo antes' });
      const prontos: { b64: string; mime: string; nome: string; tamanho: number }[] = [];
      for (const a of arquivos) {
        const mime = String(a?.mime ?? '');
        const b64 = typeof a?.b64 === 'string' ? a.b64 : '';
        const assinatura = Object.hasOwn(MIMES_CMT, mime) ? MIMES_CMT[mime] : null;
        if (!assinatura) return reply.code(400).send({ error: 'tipo de arquivo não aceito — envie PDF, imagem, Word ou Excel' });
        const tamanho = Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
        if (!b64 || tamanho > MAX_ANEXO_CMT) return reply.code(400).send({ error: 'arquivo vazio ou maior que 8 MB' });
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || !assinatura.test(b64)) return reply.code(400).send({ error: 'o arquivo não confere com o tipo informado' });
        prontos.push({ b64, mime, nome: nomeComExtensao(a?.nome, mime), tamanho });
      }
      const base = `${u.tenant_id}/demandas/${demanda.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      try {
        for (let i = 0; i < prontos.length; i++) {
          const path = `${base}-${i}.${extensaoDoMime(prontos[i].mime)}`;
          await uploadAnexo(path, prontos[i].b64, prontos[i].mime);
          anexos.push({ path, nome: prontos[i].nome, mime: prontos[i].mime, tamanho: prontos[i].tamanho });
        }
      } catch (err) {
        await apagarArquivosCmt(anexos, u.tenant_id);
        logger.error({ err: (err as Error).message, tenant: u.tenant_id }, 'Comentário: falha ao guardar o anexo');
        return reply.code(500).send({ error: 'não consegui guardar o arquivo agora — tente de novo' });
      }
    }
    const texto = (String(b.texto ?? '').trim() || `Anexo: ${anexos.map((a) => a.nome).join(', ')}`).slice(0, 2000);
    const linha = {
      tenant_id: u.tenant_id,
      demanda_id: b.demanda_id || null,
      lead_id: b.lead_id || null,
      autor: u.nome || u.email,
      texto,
      ...(anexos.length ? { anexos } : {}),
    };
    // autor_id permite apagar só o próprio comentário (migração da equipe); sem ela, grava como antes
    let { data, error } = await db.from('crm_comentarios').insert({ ...linha, autor_id: u.id }).select('*').single();
    if (error && !anexos.length && /autor_id|column/i.test(error.message)) {
      ({ data, error } = await db.from('crm_comentarios').insert(linha).select('*').single());
    }
    if (error) {
      await apagarArquivosCmt(anexos, u.tenant_id); // não deixa arquivo órfão
      return reply.code(500).send({ error: anexos.length ? 'não consegui gravar o comentário com o anexo — tente de novo' : error.message });
    }
    const posComentario = async () => {
      const citados = await notificarMencoes(u, texto, b.lead_id || null, b.demanda_id || null);
      if (!demanda || !(await temDemandas3())) return;
      // Na demanda, todo mundo que está nela fica sabendo (com ou sem @).
      const envolvidos = idsDe(demanda.envolvidos);
      const outros = [...envolvidos, demanda.criado_por].filter((i) => i && i !== u.id && !citados.includes(i));
      if (outros.length) {
        await avisarPessoas(u, outros, 'Comentário na demanda', `${u.nome || u.email} em "${demanda.titulo}": ${texto.slice(0, 140)}`, demanda.id);
      }
      // Quem foi citado com @ numa demanda só dos envolvidos passa a ver a demanda.
      const novos = citados.filter((i) => !envolvidos.includes(i) && i !== demanda.criado_por);
      if (novos.length && demanda.visibilidade === 'envolvidos') {
        await db.from('crm_demandas').update({ envolvidos: [...envolvidos, ...novos] }).eq('id', demanda.id).eq('tenant_id', u.tenant_id);
      }
    };
    posComentario().catch(() => {});
    return reply.send({ comentario: data });
  });

  // ---------- Avisos (sininho): menções + resposta do suporte ----------
  app.get('/api/crm/notificacoes', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('crm_notificacoes')
      .select('id, tipo, autor, texto, link_tipo, link_id, lida, created_at')
      .eq('user_id', u.id)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) return reply.send({ notificacoes: [], novas: 0, suporte_novas: 0, pendenteMigracao: true });
    const novas = (data ?? []).filter((n: any) => !n.lida).length;
    let suporteNovas = 0;
    const sup = await db
      .from('crm_suporte_mensagens')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', u.tenant_id)
      .eq('autor', 'henriquecer')
      .eq('lida_escritorio', false);
    if (!sup.error) suporteNovas = sup.count ?? 0;
    return reply.send({ notificacoes: data ?? [], novas, suporte_novas: suporteNovas });
  });

  app.post('/api/crm/notificacoes/lidas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    await db.from('crm_notificacoes').update({ lida: true }).eq('user_id', u.id).eq('lida', false);
    return reply.send({ ok: true });
  });

  // ---------- Suporte: canal direto escritório ↔ HENRIQUECER ----------
  app.get('/api/crm/suporte', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('crm_suporte_mensagens')
      .select('id, autor, autor_nome, texto, created_at')
      .eq('tenant_id', u.tenant_id)
      .order('created_at')
      .limit(300);
    if (error) return reply.send({ mensagens: [], pendenteMigracao: true });
    await db
      .from('crm_suporte_mensagens')
      .update({ lida_escritorio: true })
      .eq('tenant_id', u.tenant_id)
      .eq('autor', 'henriquecer')
      .eq('lida_escritorio', false);
    return reply.send({ mensagens: data ?? [] });
  });

  app.post('/api/crm/suporte', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const texto = String(((req.body ?? {}) as any).texto ?? '').trim();
    if (!texto) return reply.code(400).send({ error: 'escreva a mensagem' });
    if (texto.length > 2000) return reply.code(400).send({ error: 'mensagem longa demais' });
    const { data, error } = await db
      .from('crm_suporte_mensagens')
      .insert({ tenant_id: u.tenant_id, autor: 'escritorio', autor_nome: u.nome || u.email, texto, lida_escritorio: true })
      .select('id, autor, autor_nome, texto, created_at')
      .single();
    if (error) {
      return reply.code(400).send({ error: 'o canal de suporte ainda está sendo preparado — por enquanto, fale com a HENRIQUECER pelo WhatsApp' });
    }
    logger.info({ tenant: u.tenant_id }, 'Mensagem de suporte enviada pelo CRM');
    // avisa o time HENRIQUECER no celular (push da agência, custo zero)
    db.from('tenants').select('nome_escritorio').eq('id', u.tenant_id).maybeSingle().then(({ data: t }) => {
      enviarPushAgencia('suporte', `🆘 Suporte — ${t?.nome_escritorio ?? 'escritório'}`, texto.slice(0, 120)).catch(() => {});
    });
    return reply.send({ mensagem: data });
  });

  // ---------- Reportar problema: descrição ou áudio + print da tela + anexos → Suporte ----------
  const MIMES_REPORTE: Record<string, number> = {
    'image/jpeg': 6 * 1024 * 1024,
    'image/png': 6 * 1024 * 1024,
    'image/webp': 6 * 1024 * 1024,
    'video/mp4': 20 * 1024 * 1024,
    'video/webm': 20 * 1024 * 1024,
    'video/quicktime': 20 * 1024 * 1024,
    'application/pdf': 6 * 1024 * 1024,
  };
  app.post('/api/crm/suporte/reporte', { bodyLimit: 45 * 1024 * 1024 }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const texto = String(b.texto ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 2000);
    const tela = String(b.tela ?? '').replace(/[^\p{L}\p{N} ()·\-]/gu, '').slice(0, 40);
    const audio = b.audio && typeof b.audio === 'object' ? b.audio : null;
    if (!texto && !audio) return reply.code(400).send({ error: 'descreva o problema ou grave um áudio' });
    const anexos: any[] = Array.isArray(b.anexos) ? b.anexos.slice(0, 5) : [];
    const base = `${u.tenant_id}/suporte/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const subir = async (b64: unknown, mime: string, sufixo: string, max: number): Promise<string | null> => {
      const s64 = String(b64 ?? '');
      if (!s64 || s64.length * 0.75 > max) return null;
      const path = `${base}-${sufixo}.${extensaoDoMime(mime)}`;
      await uploadAnexo(path, s64, mime);
      return path;
    };
    let printPath: string | null = null;
    let audioPath: string | null = null;
    const extras: { path: string; nome: string }[] = [];
    try {
      if (b.print) printPath = await subir(b.print, 'image/jpeg', 'print', 6 * 1024 * 1024);
      if (audio) {
        const mime = MIMES_AUDIO.includes(String(audio.mime)) ? String(audio.mime) : 'audio/webm';
        audioPath = await subir(audio.b64, mime, 'audio', 16 * 1024 * 1024);
      }
      for (let i = 0; i < anexos.length; i++) {
        const mime = String(anexos[i]?.mime ?? '');
        if (!MIMES_REPORTE[mime]) continue;
        const pth = await subir(anexos[i].b64, mime, `anexo${i + 1}`, MIMES_REPORTE[mime]);
        if (pth) extras.push({ path: pth, nome: String(anexos[i].nome ?? `anexo ${i + 1}`).replace(/[\u0000-\u001f\u007f/\\[\]]/g, '').slice(0, 80) });
      }
    } catch (err) {
      logger.warn({ err, tenant: u.tenant_id }, 'Reportar problema: falha ao guardar arquivo');
      return reply.code(502).send({ error: 'não consegui guardar o print/arquivos — tenta de novo' });
    }
    const corpo =
      `🐞 Problema reportado${tela ? ` (tela: ${tela})` : ''}\n` +
      (texto || '(descrição em áudio)') +
      (printPath ? `[arquivo:${printPath}]` : '') +
      (audioPath ? `[audio:${audioPath}]` : '');
    const linhas = [
      { tenant_id: u.tenant_id, autor: 'escritorio', autor_nome: u.nome || u.email, texto: corpo, lida_escritorio: true },
      ...extras.map((x) => ({
        tenant_id: u.tenant_id,
        autor: 'escritorio',
        autor_nome: u.nome || u.email,
        texto: `📎 Anexo do reporte: ${x.nome}[arquivo:${x.path}]`,
        lida_escritorio: true,
      })),
    ];
    const { error } = await db.from('crm_suporte_mensagens').insert(linhas);
    if (error) return reply.code(400).send({ error: 'o canal de suporte ainda está sendo preparado — fale com a HENRIQUECER pelo WhatsApp' });
    logger.info({ tenant: u.tenant_id, print: !!printPath, audio: !!audioPath, anexos: extras.length }, 'Problema reportado pelo CRM');
    db.from('tenants').select('nome_escritorio').eq('id', u.tenant_id).maybeSingle().then(({ data: t }) => {
      enviarPushAgencia('suporte', `🐞 Problema reportado — ${t?.nome_escritorio ?? 'escritório'}`, (texto || 'descrição em áudio').slice(0, 120)).catch(() => {});
    });
    return reply.send({ ok: true });
  });

  app.get('/api/crm/comentarios/:id/anexo/:n', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id, n } = req.params as { id: string; n: string };
    if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-2]$/.test(n)) return reply.code(400).send({ error: 'anexo inválido' });
    const { data: c } = await db.from('crm_comentarios').select('*').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    const a = c && Array.isArray((c as any).anexos) ? (c as any).anexos[Number(n)] : null;
    if (!c || !a || !(c as any).demanda_id) return reply.code(404).send({ error: 'anexo não encontrado' });
    if (!ehAdmin(u) && acessoArea(u, 'demandas') === 'nao') return reply.code(403).send({ error: 'seu acesso não inclui Demandas', semAcesso: true });
    const { data: dem } = await db.from('crm_demandas').select('*').eq('id', (c as any).demanda_id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (!podeVerDemanda(u, dem)) return reply.code(404).send({ error: 'anexo não encontrado' });
    const path = String(a.path ?? '');
    if (!path.startsWith(`${u.tenant_id}/demandas/${(c as any).demanda_id}/`) || path.includes('..')) return reply.code(404).send({ error: 'anexo não encontrado' });
    const arq = await baixarAnexoStorage(path);
    if (!arq) return reply.code(404).send({ error: 'anexo não encontrado' });
    const mime = Object.hasOwn(MIMES_CMT, String(a.mime)) ? String(a.mime) : 'application/octet-stream';
    // sempre como download, com o tipo que o servidor conferiu na entrada (nunca abre como página)
    return reply
      .header('Content-Type', mime)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Disposition', `attachment; filename="arquivo.${extensaoDoMime(mime)}"; filename*=UTF-8''${encodeURIComponent(nomeComExtensao(a.nome, mime))}`)
      .header('Cache-Control', 'private, no-store')
      .send(arq.bytes);
  });

  app.delete('/api/crm/comentarios/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    // cada um apaga o próprio comentário; o administrador apaga qualquer um
    const { data: c } = await db.from('crm_comentarios').select('*').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (!c) return reply.code(404).send({ error: 'comentário não encontrado' });
    const meu = !!(c as any).autor_id && (c as any).autor_id === u.id; // antigo (sem autor_id): só o admin
    if (!meu && !ehAdmin(u)) return reply.code(403).send({ error: 'só quem escreveu (ou o administrador) apaga este comentário' });
    const { error } = await db.from('crm_comentarios').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    await apagarArquivosCmt((c as any).anexos, u.tenant_id); // o arquivo vai junto com o comentário
    return reply.send({ ok: true });
  });

  // ---------- Demandas (Kanban de tarefas com prazos) ----------
  const STATUS_DEMANDA = ['a_fazer', 'em_andamento', 'concluida'];
  const PRIORIDADES = ['baixa', 'normal', 'alta', 'urgente'];
  const normNome = (s: unknown) =>
    String(s ?? '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();

  /** Sanitiza o checklist vindo do cliente: até 30 itens {t, ok}. */
  function limparChecklist(x: unknown): { t: string; ok: boolean }[] | null {
    if (!Array.isArray(x)) return null;
    return x
      .slice(0, 30)
      .map((i: any) => ({ t: String(i?.t ?? '').slice(0, 200), ok: !!i?.ok }))
      .filter((i) => i.t.trim());
  }

  /** Push só pros aparelhos do responsável (match por nome na equipe). Nunca lança. */
  async function avisarResponsavel(
    u: { tenant_id: string; email?: string | null },
    responsavel: string,
    titulo: string,
    prazo: string | null,
  ): Promise<void> {
    try {
      const nome = String(responsavel ?? '').trim();
      if (!nome) return;
      const { data: membros } = await db.from('crm_usuarios').select('email, nome').eq('tenant_id', u.tenant_id);
      const alvo = (membros ?? []).find((m) => normNome(m.nome) === normNome(nome));
      if (!alvo?.email || alvo.email === u.email) return; // quem atribui a si mesmo já sabe
      const p = prazo ? String(prazo).slice(0, 10) : '';
      const quando = p ? ` · prazo ${p.slice(8, 10)}/${p.slice(5, 7)}` : '';
      await enviarPushTenant(u.tenant_id, 'demanda', 'Demanda pra você', `${titulo}${quando}`, alvo.email);
    } catch {
      /* aviso é cortesia — nunca derruba a rota */
    }
  }

  // ---------- Demandas com dono (quem passou, pra quem, quem vê, feita → conferida, histórico) ----------
  // Tudo cai no comportamento antigo enquanto a migração 2026-12-15-demandas-equipe.sql não roda.
  let d3Cache: { ok: boolean; em: number } | null = null;
  async function temDemandas3(): Promise<boolean> {
    if (d3Cache && (d3Cache.ok || Date.now() - d3Cache.em < 60_000)) return d3Cache.ok;
    const [a, b2] = await Promise.all([
      db.from('crm_demandas').select('criado_por, envolvidos, visibilidade').limit(1),
      db.from('crm_demanda_eventos').select('id').limit(1),
    ]);
    const faltando = (e: any) =>
      !!e && (['42703', '42P01', 'PGRST204', 'PGRST205'].includes(String(e.code)) || /does not exist|could not find/i.test(String(e.message ?? '')));
    for (const e of [a.error, b2.error]) {
      // soluço do banco não pode desligar as regras de quem vê e quem encerra
      if (e && !faltando(e)) throw new Error('não consegui consultar as demandas agora — tente de novo');
    }
    const ok = !a.error && !b2.error;
    d3Cache = { ok, em: Date.now() };
    return ok;
  }
  function idsDe(x: unknown): string[] {
    if (!Array.isArray(x)) return [];
    return [...new Set(x.map((i) => String(i)).filter((i) => UUID_RE.test(i)))].slice(0, 30);
  }
  function envolvidoNa(u: CrmUsuario, d: any): boolean {
    return d?.criado_por === u.id || (Array.isArray(d?.envolvidos) && d.envolvidos.includes(u.id));
  }
  /** Demanda "só dos envolvidos": quem passou, quem recebeu e o administrador. */
  function podeVerDemanda(u: CrmUsuario, d: any): boolean {
    if (!d) return false;
    if (ehAdmin(u) || d.visibilidade !== 'envolvidos') return true;
    return envolvidoNa(u, d);
  }
  async function membrosDoEscritorio(tenantId: string): Promise<{ id: string; nome: string; email: string; telefone: string }[]> {
    let r: any = await db.from('crm_usuarios').select('id, nome, email, ativo, telefone').eq('tenant_id', tenantId).limit(100);
    // sem a coluna do telefone ainda dá pra manter o filtro de quem está ativo
    if (r.error) r = await db.from('crm_usuarios').select('id, nome, email, ativo').eq('tenant_id', tenantId).limit(100);
    if (r.error) r = await db.from('crm_usuarios').select('id, nome, email').eq('tenant_id', tenantId).limit(100);
    return ((r.data ?? []) as any[])
      .filter((m) => m.ativo !== false && !String(m.email ?? '').endsWith('@henriquecer.crm'))
      .map((m) => ({
        id: m.id,
        nome: String(m.nome || m.email || ''),
        email: String(m.email ?? ''),
        telefone: String(m.telefone ?? '').replace(/\D/g, ''),
      }));
  }
  const dataBR = (iso: unknown) => {
    const s = String(iso ?? '').slice(0, 10);
    return s.length === 10 ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '';
  };
  const juntarNomes = (nomes: string[]) =>
    nomes.length <= 1 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
  async function registrarEvento(u: CrmUsuario, demandaId: string, tipo: string, texto: string): Promise<void> {
    try {
      if (!(await temDemandas3())) return;
      await db.from('crm_demanda_eventos').insert({
        tenant_id: u.tenant_id,
        demanda_id: demandaId,
        autor_id: u.id,
        autor_nome: u.nome || u.email,
        tipo,
        texto: texto.slice(0, 600),
      });
    } catch {
      /* histórico é melhor-esforço */
    }
  }
  /** Sininho + push pra uma lista de pessoas da equipe (nunca pra quem fez a ação). */
  async function avisarPessoas(u: CrmUsuario, ids: string[], titulo: string, texto: string, demandaId: string): Promise<void> {
    try {
      const alvo = [...new Set(ids)].filter((i) => i && i !== u.id);
      if (!alvo.length) return;
      const membros = await membrosDoEscritorio(u.tenant_id);
      const pessoas = membros.filter((m) => alvo.includes(m.id));
      if (!pessoas.length) return;
      await db.from('crm_notificacoes').insert(
        pessoas.map((p) => ({
          tenant_id: u.tenant_id,
          user_id: p.id,
          tipo: 'demanda',
          autor: u.nome || u.email,
          texto: texto.slice(0, 300),
          link_tipo: 'demanda',
          link_id: demandaId,
        })),
      );
      for (const p of pessoas) {
        if (p.email) enviarPushTenant(u.tenant_id, 'demanda', titulo, texto.slice(0, 160), p.email).catch(() => {});
      }
    } catch {
      /* aviso é cortesia — nunca derruba a rota */
    }
  }

  // ---------- Transferir o atendimento de um lead pra uma pessoa da equipe (ou devolver) ----------
  // Enquanto estiver com alguém, só essa pessoa e o administrador abrem e respondem a conversa.
  // Quem pode mexer: quem responde em Conversas e enxerga a conversa hoje (o porteiro do auth()
  // já barra quem não é o responsável nem o administrador). Corpo: { usuario_id } — null devolve.
  app.post('/api/crm/leads/:id/atendente', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'lead inválido' });
    let pronto = false;
    try {
      pronto = await temAtendente();
    } catch {
      return reply.code(503).send({ error: 'não consegui conferir agora — tente de novo' });
    }
    if (!pronto) return reply.code(409).send({ error: 'transferir atendimento ainda está sendo preparado neste escritório — avise o suporte' });
    const b = (req.body ?? {}) as any;
    const paraId = b.usuario_id === null || b.usuario_id === undefined || b.usuario_id === '' ? null : String(b.usuario_id);
    if (paraId && !UUID_RE.test(paraId)) return reply.code(400).send({ error: 'pessoa inválida' });
    const { data: lead, error: eLead } = await db.from('leads').select('id, nome, conversation_id, atendente_id').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (eLead) return reply.code(500).send({ error: 'não consegui abrir o lead agora' });
    if (!lead) return reply.code(404).send({ error: 'lead não encontrado' });
    if (!(lead as any).conversation_id) return reply.code(400).send({ error: 'este lead não tem conversa no WhatsApp pra transferir' });
    let para: any = null;
    if (paraId) {
      const { data: us } = await db
        .from('crm_usuarios')
        .select('id, tenant_id, email, nome, papel, acesso_financeiro, permissoes, ativo')
        .eq('id', paraId)
        .eq('tenant_id', u.tenant_id)
        .maybeSingle();
      if (!us || (us as any).ativo === false || ehSuporteHenriquecer(us as any)) return reply.code(400).send({ error: 'pessoa inválida' });
      if (!ehAdmin(us as any) && acessoArea(us as any, 'conversas') !== 'edita')
        return reply.code(400).send({ error: 'essa pessoa não responde em Conversas — libere o acesso dela em Equipe antes de transferir' });
      para = us;
    }
    if (((lead as any).atendente_id ?? null) === paraId) return reply.send({ ok: true, atendente_id: paraId, atendente_nome: para ? String(para.nome || para.email) : null });
    let gravar = db
      .from('leads')
      .update({ atendente_id: paraId, atendente_desde: paraId ? new Date().toISOString() : null, atendente_por: paraId ? String(u.nome || u.email).slice(0, 120) : null })
      .eq('id', id)
      .eq('tenant_id', u.tenant_id);
    // dois pedidos ao mesmo tempo: o segundo não passa por cima do que o primeiro acabou de gravar
    const antesId = (lead as any).atendente_id ?? null;
    gravar = antesId ? gravar.eq('atendente_id', antesId) : gravar.is('atendente_id', null);
    const { data: mudou, error } = await gravar.select('id');
    if (error) {
      logger.error({ err: error.message, tenant: u.tenant_id }, 'Atendimento: falha ao transferir');
      return reply.code(500).send({ error: 'não consegui transferir agora — tente de novo' });
    }
    if (!(mudou ?? []).length) return reply.code(409).send({ error: 'alguém acabou de mexer neste atendimento — atualize a tela e confira com quem ele está' });
    logger.info({ tenant: u.tenant_id, por: u.email, lead: id, para: paraId }, paraId ? 'Atendimento transferido' : 'Atendimento devolvido pra equipe');
    const quemFez = String(u.nome || u.email);
    const nomeLead = String((lead as any).nome || 'lead');
    const nomePara = para ? String(para.nome || para.email) : '';
    // fica registrado nos comentários do lead (histórico da equipe) — cortesia, não derruba a rota
    try {
      await db.from('crm_comentarios').insert({
        tenant_id: u.tenant_id,
        lead_id: id,
        autor: quemFez,
        texto: paraId
          ? `Atendimento transferido para ${nomePara}. A conversa fica só com ${nomePara} (e o administrador) até ser devolvida.`
          : 'Atendimento devolvido para a equipe. A conversa voltou a aparecer para todos.',
      });
      if (para && para.id !== u.id) {
        await db.from('crm_notificacoes').insert({
          tenant_id: u.tenant_id,
          user_id: para.id,
          tipo: 'mencao',
          autor: quemFez,
          texto: `${quemFez} passou o atendimento de ${nomeLead} pra você. A conversa agora é só sua.`.slice(0, 300),
          link_tipo: 'lead',
          link_id: id,
        });
        if (para.email) enviarPushTenant(u.tenant_id, 'demanda', 'Atendimento pra você', `${quemFez} passou o atendimento de ${nomeLead} pra você.`.slice(0, 160), para.email).catch(() => {});
      }
    } catch {
      /* aviso é cortesia */
    }
    return reply.send({ ok: true, atendente_id: paraId, atendente_nome: para ? nomePara : null });
  });

  // Lista enxuta da equipe (pra escolher pra quem vai a demanda). Qualquer pessoa logada vê.
  app.get('/api/crm/time', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const membros = await membrosDoEscritorio(u.tenant_id);
    return reply.send({ membros: membros.map((m) => ({ id: m.id, nome: m.nome, tel: m.telefone.length >= 10 })), eu: u.id, d3: await temDemandas3(), admin: ehAdmin(u) });
  });

  // ---------- Grupos de trabalho ----------
  app.get('/api/crm/grupos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db.from('crm_grupos_equipe').select('*').eq('tenant_id', u.tenant_id).order('nome').limit(100);
    if (error) return reply.send({ grupos: [], pendente: true });
    return reply.send({ grupos: data ?? [] });
  });
  app.post('/api/crm/grupos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const nome = String(b.nome ?? '').trim().slice(0, 60);
    if (!nome) return reply.code(400).send({ error: 'dê um nome ao grupo' });
    const validos = new Set((await membrosDoEscritorio(u.tenant_id)).map((m) => m.id));
    const membros = idsDe(b.membros).filter((i) => validos.has(i));
    if (!membros.length) return reply.code(400).send({ error: 'escolha pelo menos uma pessoa' });
    const { data, error } = await db.from('crm_grupos_equipe').insert({ tenant_id: u.tenant_id, nome, membros }).select('*').single();
    if (error) return reply.code(400).send({ error: 'falta rodar a atualização do banco (demandas-equipe) no Supabase' });
    return reply.send({ grupo: data });
  });
  app.patch('/api/crm/grupos/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const patch: Record<string, unknown> = {};
    if (b.nome !== undefined) {
      const nome = String(b.nome).trim().slice(0, 60);
      if (!nome) return reply.code(400).send({ error: 'dê um nome ao grupo' });
      patch.nome = nome;
    }
    if (b.membros !== undefined) {
      const validos = new Set((await membrosDoEscritorio(u.tenant_id)).map((m) => m.id));
      const membros = idsDe(b.membros).filter((i) => validos.has(i));
      if (!membros.length) return reply.code(400).send({ error: 'escolha pelo menos uma pessoa' });
      patch.membros = membros;
    }
    if (!UUID_RE.test(id)) return reply.code(404).send({ error: 'grupo não encontrado' });
    if (!Object.keys(patch).length) return reply.code(400).send({ error: 'nada pra atualizar' });
    const { error } = await db.from('crm_grupos_equipe').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });
  app.delete('/api/crm/grupos/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(404).send({ error: 'grupo não encontrado' });
    const { error } = await db.from('crm_grupos_equipe').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  app.get('/api/crm/demandas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('crm_demandas')
      .select('*, leads(nome)')
      .eq('tenant_id', u.tenant_id)
      .order('prazo', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) return reply.code(500).send({ error: error.message });
    const d3 = await temDemandas3();
    const lista = (data ?? []).filter((d: any) => podeVerDemanda(u, d));
    return reply.send({ demandas: lista, d3, eu: u.id, admin: ehAdmin(u) });
  });

  /** Valida "pra quem" (ids da equipe) e monta o texto do responsável a partir dos nomes. */
  async function resolverEnvolvidos(
    u: CrmUsuario,
    b: any,
  ): Promise<{ envolvidos: string[]; nomes: string[]; grupoId: string | null; grupoNome: string }> {
    const membros = await membrosDoEscritorio(u.tenant_id);
    const porId = new Map(membros.map((m) => [m.id, m]));
    let envolvidos = idsDe(b.envolvidos).filter((i) => porId.has(i));
    let grupoId: string | null = null;
    let grupoNome = '';
    if (b.grupo_id && UUID_RE.test(String(b.grupo_id))) {
      const { data: g } = await db.from('crm_grupos_equipe').select('id, nome, membros').eq('id', b.grupo_id).eq('tenant_id', u.tenant_id).maybeSingle();
      if (g) {
        grupoId = g.id;
        grupoNome = g.nome;
        envolvidos = [...new Set([...envolvidos, ...idsDe(g.membros).filter((i) => porId.has(i))])];
      }
    }
    const nomes = envolvidos.map((i) => String(porId.get(i)?.nome ?? '').split(/\s+/)[0]).filter(Boolean);
    return { envolvidos, nomes, grupoId, grupoNome };
  }

  app.post('/api/crm/demandas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    if (!b.titulo?.trim()) return reply.code(400).send({ error: 'título é obrigatório' });
    if (!(await leadDoTenant(u, b.lead_id))) return reply.code(400).send({ error: 'lead inválido' });
    const d3 = await temDemandas3();
    const env = d3 ? await resolverEnvolvidos(u, b) : { envolvidos: [], nomes: [], grupoId: null, grupoNome: '' };
    const responsavel = String(b.responsavel ?? '').trim() || (env.grupoNome ? env.grupoNome : juntarNomes(env.nomes));
    const registro: Record<string, unknown> = {
      tenant_id: u.tenant_id,
      lead_id: b.lead_id || null,
      titulo: b.titulo.trim(),
      descricao: b.descricao ?? '',
      responsavel,
      prazo: b.prazo || null,
      status: ['a_fazer', 'em_andamento'].includes(b.status) ? b.status : 'a_fazer',
      ...(['semanal', 'mensal'].includes(b.recorrencia) ? { recorrencia: b.recorrencia } : {}),
      ...(PRIORIDADES.includes(b.prioridade) ? { prioridade: b.prioridade } : {}),
      ...(limparChecklist(b.checklist) ? { checklist: limparChecklist(b.checklist) } : {}),
    };
    if (d3) {
      registro.criado_por = u.id;
      registro.criado_por_nome = u.nome || u.email;
      registro.envolvidos = env.envolvidos;
      registro.grupo_id = env.grupoId;
      registro.visibilidade = b.visibilidade === 'envolvidos' && env.envolvidos.length ? 'envolvidos' : 'todos';
    }
    let r = await db.from('crm_demandas').insert(registro).select('*').single();
    if (r.error && /prioridade|checklist|column/i.test(r.error.message)) {
      // migração Demandas 2.0 ainda não rodada — salva sem os campos novos
      delete registro.prioridade;
      delete registro.checklist;
      r = await db.from('crm_demandas').insert(registro).select('*').single();
    }
    if (r.error) return reply.code(500).send({ error: r.error.message });
    const nova = r.data as any;
    if (d3) {
      const pra = env.grupoNome ? `o grupo ${env.grupoNome} (${juntarNomes(env.nomes)})` : juntarNomes(env.nomes);
      const partes = [pra ? `Criou e passou pra ${pra}` : 'Criou a demanda'];
      if (registro.prazo) partes.push(`prazo ${dataBR(registro.prazo)}`);
      if (b.origem === 'intimacao') partes.push('a partir de uma intimação');
      await registrarEvento(u, nova.id, 'criada', partes.join(' · '));
      const quando = registro.prazo ? ` · prazo ${dataBR(registro.prazo)}` : '';
      await avisarPessoas(u, env.envolvidos, 'Demanda pra você', `${u.nome || u.email} te passou: ${registro.titulo}${quando}`, nova.id);
    } else if (registro.responsavel) {
      await avisarResponsavel(u, String(registro.responsavel), String(registro.titulo), (registro.prazo as string) || null);
    }
    return reply.send({ demanda: nova });
  });

  // Linha do tempo: eventos + comentários, na ordem em que aconteceram.
  app.get('/api/crm/demandas/:id/historico', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { data: d } = await db.from('crm_demandas').select('*').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (!d || !podeVerDemanda(u, d)) return reply.code(404).send({ error: 'demanda não encontrada' });
    const [ev, cm] = await Promise.all([
      db.from('crm_demanda_eventos').select('*').eq('tenant_id', u.tenant_id).eq('demanda_id', id).order('created_at').limit(300),
      db.from('crm_comentarios').select('*').eq('tenant_id', u.tenant_id).eq('demanda_id', id).order('created_at').limit(300),
    ]);
    return reply.send({ demanda: d, eventos: ev.error ? [] : ev.data ?? [], comentarios: cm.data ?? [], d3: !ev.error, anexos: await temAnexosCmt().catch(() => false) });
  });

  /** Próximo prazo de uma demanda recorrente (a partir do prazo atual ou de hoje). */
  function proximoPrazo(prazoAtual: string | null, recorrencia: string): string {
    const base = prazoAtual ? new Date(`${String(prazoAtual).slice(0, 10)}T12:00:00`) : new Date();
    if (recorrencia === 'semanal') base.setDate(base.getDate() + 7);
    else base.setMonth(base.getMonth() + 1);
    return base.toISOString().slice(0, 10);
  }

  const ROTULO_ST: Record<string, string> = {
    a_fazer: 'A fazer',
    em_andamento: 'Em andamento',
    feita: 'Feita (aguardando conferência)',
    concluida: 'Concluída',
  };

  app.patch('/api/crm/demandas/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const { data: atual } = await db.from('crm_demandas').select('*').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (!atual || !podeVerDemanda(u, atual)) return reply.code(404).send({ error: 'demanda não encontrada' });
    const d3 = await temDemandas3();

    // Quem só "vê" Demandas pode mexer no que é dele: andamento, checklist e marcar feita.
    if (acessoArea(u, 'demandas') !== 'edita') {
      const campos = Object.keys(b).filter((k) => !['status', 'checklist', 'motivo'].includes(k));
      if (!envolvidoNa(u, atual) || campos.length) {
        return reply.code(403).send({ error: 'seu acesso a Demandas é só de leitura — peça ao administrador', semAcesso: true, area: 'demandas' });
      }
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const agora = new Date().toISOString();
    const eventos: { tipo: string; texto: string }[] = [];
    let avisos: { ids: string[]; titulo: string; texto: string } | null = null;
    let statusFinal: string = atual.status;

    if (b.status !== undefined) {
      let st = String(b.status);
      if (![...STATUS_DEMANDA, 'feita'].includes(st)) return reply.code(400).send({ error: 'status inválido' });
      const dono = atual.criado_por ? String(atual.criado_por) : '';
      const souDono = !dono || dono === u.id;
      // Quem recebeu marca "feita"; só quem passou (ou o administrador, se já estiver feita) encerra.
      if ((st === 'concluida' || st === 'feita') && !souDono && !(ehAdmin(u) && atual.status === 'feita')) st = 'feita';
      if (st === 'feita' && souDono) st = 'concluida';
      if (st !== atual.status) {
        patch.status = st;
        patch.concluida_em = st === 'concluida' ? agora : null;
        if (st === 'feita' && d3) {
          patch.feita_em = agora;
          patch.feita_por_nome = u.nome || u.email;
          const atraso = atual.prazo && agora.slice(0, 10) > String(atual.prazo).slice(0, 10) ? ` (prazo era ${dataBR(atual.prazo)})` : '';
          eventos.push({ tipo: 'feita', texto: `Marcou como feita${atraso}` });
          avisos = {
            ids: [dono],
            titulo: 'Demanda feita — falta você conferir',
            texto: `${u.nome || u.email} marcou como feita: ${atual.titulo}`,
          };
        } else if (st === 'concluida') {
          if (atual.status === 'feita') {
            eventos.push({ tipo: 'conferida', texto: 'Conferiu e encerrou' });
            avisos = { ids: idsDe(atual.envolvidos), titulo: 'Demanda encerrada', texto: `${u.nome || u.email} conferiu e encerrou: ${atual.titulo}` };
          } else {
            eventos.push({ tipo: 'concluida', texto: 'Concluiu' });
          }
          if (d3 && !atual.feita_em) {
            patch.feita_em = agora;
            patch.feita_por_nome = u.nome || u.email;
          }
        } else if (atual.status === 'feita' && st !== 'concluida' && (souDono || ehAdmin(u))) {
          const motivo = String(b.motivo ?? '').trim().slice(0, 500);
          eventos.push({ tipo: 'devolvida', texto: `Devolveu pra ajustar${motivo ? `: ${motivo}` : ''}` });
          patch.feita_em = null;
          avisos = {
            ids: idsDe(atual.envolvidos),
            titulo: 'Demanda devolvida',
            texto: `${u.nome || u.email} devolveu: ${atual.titulo}${motivo ? ` — ${motivo}` : ''}`,
          };
        } else if (atual.status === 'feita' && st !== 'concluida') {
          eventos.push({ tipo: 'status', texto: `Desfez o "feita" e voltou pra ${ROTULO_ST[st] ?? st}` });
          patch.feita_em = null;
          avisos = { ids: [dono], titulo: 'Demanda voltou a andamento', texto: `${u.nome || u.email} desfez o "feita": ${atual.titulo}` };
        } else if (atual.status === 'concluida' && !souDono) {
          eventos.push({ tipo: 'reaberta', texto: `Reabriu (${ROTULO_ST[st] ?? st})` });
          if (d3) patch.feita_em = null;
          avisos = { ids: [dono], titulo: 'Demanda reaberta', texto: `${u.nome || u.email} reabriu: ${atual.titulo}` };
        } else if (atual.status === 'concluida') {
          eventos.push({ tipo: 'reaberta', texto: `Reabriu (${ROTULO_ST[st] ?? st})` });
          if (d3) patch.feita_em = null;
        } else {
          eventos.push({ tipo: 'status', texto: `Moveu pra ${ROTULO_ST[st] ?? st}` });
        }
        if (!d3) {
          delete patch.feita_em;
          delete patch.feita_por_nome;
        }
        statusFinal = st;
      }
    }
    if (b.lead_id && !(await leadDoTenant(u, b.lead_id))) return reply.code(400).send({ error: 'lead inválido' });
    for (const c of ['titulo', 'descricao', 'responsavel', 'lead_id'] as const) {
      if (b[c] !== undefined) patch[c] = b[c] || null;
    }
    if (b.titulo !== undefined && !String(b.titulo).trim()) delete patch.titulo;
    if (b.prazo !== undefined) {
      patch.prazo = b.prazo || null;
      const antes = atual.prazo ? String(atual.prazo).slice(0, 10) : '';
      const depois = b.prazo ? String(b.prazo).slice(0, 10) : '';
      if (antes !== depois) {
        eventos.push({
          tipo: 'prazo',
          texto: depois ? (antes ? `Mudou o prazo de ${dataBR(antes)} pra ${dataBR(depois)}` : `Definiu o prazo: ${dataBR(depois)}`) : 'Tirou o prazo',
        });
      }
    }
    if (b.recorrencia !== undefined) patch.recorrencia = ['semanal', 'mensal'].includes(b.recorrencia) ? b.recorrencia : '';
    if (b.prioridade !== undefined && PRIORIDADES.includes(b.prioridade)) patch.prioridade = b.prioridade;
    if (b.checklist !== undefined) {
      const ck = limparChecklist(b.checklist);
      if (ck) patch.checklist = ck;
    }
    let novosEnvolvidos: string[] = [];
    // Só quem passou a demanda (ou o administrador) muda pra quem ela vai e quem vê.
    const mandaNela = !atual.criado_por || atual.criado_por === u.id || ehAdmin(u);
    if (d3 && mandaNela && (b.envolvidos !== undefined || b.grupo_id !== undefined)) {
      const env = await resolverEnvolvidos(u, b);
      const antes = idsDe(atual.envolvidos);
      patch.envolvidos = env.envolvidos;
      patch.grupo_id = env.grupoId;
      if (b.responsavel !== undefined && String(b.responsavel).trim()) {
        patch.responsavel = String(b.responsavel).trim();
      } else if (env.envolvidos.length || antes.length) {
        patch.responsavel = env.grupoNome || juntarNomes(env.nomes) || null;
      } else {
        // demanda antiga, com o responsável só em texto: salvar outra coisa não apaga o nome
        delete patch.responsavel;
      }
      novosEnvolvidos = env.envolvidos.filter((i) => !antes.includes(i));
      const mudou = antes.length !== env.envolvidos.length || novosEnvolvidos.length > 0;
      if (mudou) {
        const pra = env.grupoNome ? `o grupo ${env.grupoNome} (${juntarNomes(env.nomes)})` : juntarNomes(env.nomes);
        eventos.push({ tipo: 'responsavel', texto: pra ? `Passou pra ${pra}` : 'Tirou os responsáveis' });
        // demanda sem dono (antiga ou de rotina): quem passa vira quem confere
        if (!atual.criado_por && env.envolvidos.length) {
          patch.criado_por = u.id;
          patch.criado_por_nome = u.nome || u.email;
        }
      }
    }
    if (d3 && mandaNela && b.visibilidade !== undefined) {
      const envFinal = (patch.envolvidos as string[] | undefined) ?? idsDe(atual.envolvidos);
      const vis = b.visibilidade === 'envolvidos' && envFinal.length ? 'envolvidos' : 'todos';
      patch.visibilidade = vis;
      if (vis !== (atual.visibilidade ?? 'todos')) {
        eventos.push({ tipo: 'visibilidade', texto: vis === 'envolvidos' ? 'Deixou visível só pra quem está nela' : 'Abriu pra todo o escritório' });
        if (vis === 'envolvidos' && !atual.criado_por) {
          patch.criado_por = u.id;
          patch.criado_por_nome = u.nome || u.email;
        }
      }
    }

    let r = await db.from('crm_demandas').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    if (r.error && /prioridade|checklist|column/i.test(r.error.message)) {
      for (const k of ['prioridade', 'checklist', 'envolvidos', 'grupo_id', 'visibilidade', 'feita_em', 'feita_por_nome', 'criado_por', 'criado_por_nome']) delete patch[k];
      r = await db.from('crm_demandas').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    }
    const { error } = r;
    if (error) return reply.code(500).send({ error: error.message });

    for (const ev of eventos) await registrarEvento(u, id, ev.tipo, ev.texto);
    if (avisos) await avisarPessoas(u, avisos.ids, avisos.titulo, avisos.texto, id);
    if (novosEnvolvidos.length) {
      const prazo = (patch.prazo as string | undefined) ?? atual.prazo;
      await avisarPessoas(
        u,
        novosEnvolvidos,
        'Demanda pra você',
        `${u.nome || u.email} te passou: ${String(patch.titulo ?? atual.titulo)}${prazo ? ` · prazo ${dataBR(prazo)}` : ''}`,
        id,
      );
    } else if (!d3 && b.responsavel !== undefined && normNome(b.responsavel) && normNome(b.responsavel) !== normNome(atual.responsavel)) {
      // sem a migração: aviso pelo nome digitado, como antes
      await avisarResponsavel(u, String(b.responsavel), String(patch.titulo ?? atual.titulo ?? ''), (patch.prazo as string) ?? atual.prazo ?? null);
    }

    const rec = (b.recorrencia !== undefined ? patch.recorrencia : atual?.recorrencia) as string | undefined;
    if (statusFinal === 'concluida' && patch.status === 'concluida' && rec && ['semanal', 'mensal'].includes(rec)) {
      const proxima: Record<string, unknown> = {
        tenant_id: u.tenant_id,
        lead_id: atual.lead_id,
        titulo: atual.titulo,
        descricao: atual.descricao,
        responsavel: atual.responsavel,
        prazo: proximoPrazo(atual.prazo, rec),
        status: 'a_fazer',
        recorrencia: rec,
      };
      if (d3) {
        Object.assign(proxima, {
          criado_por: atual.criado_por,
          criado_por_nome: atual.criado_por_nome,
          envolvidos: atual.envolvidos,
          grupo_id: atual.grupo_id,
          visibilidade: atual.visibilidade,
        });
      }
      const { error: e2 } = await db.from('crm_demandas').insert(proxima);
      if (e2) logger.warn({ err: e2 }, 'Falha ao criar a próxima ocorrência da demanda recorrente');
      return reply.send({ ok: true, status: statusFinal, proxima_criada: !e2 });
    }
    return reply.send({ ok: true, status: statusFinal });
  });

  app.delete('/api/crm/demandas/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { data: atual } = await db.from('crm_demandas').select('*').eq('id', id).eq('tenant_id', u.tenant_id).maybeSingle();
    if (!atual || !podeVerDemanda(u, atual)) return reply.code(404).send({ error: 'demanda não encontrada' });
    // Demanda com dono: só quem criou (ou o administrador) apaga — o histórico é a prova do prazo.
    if (atual.criado_por && atual.criado_por !== u.id && !ehAdmin(u)) {
      return reply.code(403).send({ error: 'só quem passou a demanda (ou o administrador) pode excluir' });
    }
    // os arquivos anexados nos comentários saem do Storage junto (lidos antes: os comentários somem com a demanda)
    const cmAnx = (await temAnexosCmt().catch(() => false))
      ? await db.from('crm_comentarios').select('anexos').eq('tenant_id', u.tenant_id).eq('demanda_id', id).not('anexos', 'is', null).limit(1000)
      : { data: [] as any[] };
    const { error } = await db.from('crm_demandas').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    for (const c of (cmAnx.data ?? []) as any[]) await apagarArquivosCmt(c.anexos, u.tenant_id);
    return reply.send({ ok: true });
  });

  // ---------- Rotinas (modelos de checklist que viram demandas) ----------
  /** Sanitiza os passos de uma rotina: até 40 itens {titulo, prazo_dias, prioridade}. */
  function limparPassos(x: unknown): { titulo: string; prazo_dias: number | null; prioridade: string }[] {
    if (!Array.isArray(x)) return [];
    return x
      .slice(0, 40)
      .map((i: any) => {
        const dias = Number(i?.prazo_dias);
        return {
          titulo: String(i?.titulo ?? '').trim().slice(0, 200),
          prazo_dias: Number.isFinite(dias) && dias >= 0 && dias <= 365 ? Math.round(dias) : null,
          prioridade: PRIORIDADES.includes(i?.prioridade) ? i.prioridade : 'normal',
        };
      })
      .filter((i) => i.titulo);
  }

  app.get('/api/crm/workflows', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('crm_workflows')
      .select('*')
      .eq('tenant_id', u.tenant_id)
      .order('created_at', { ascending: true })
      .limit(100);
    if (error) {
      if (/crm_workflows|relation|schema cache/i.test(error.message)) {
        return reply.send({ workflows: [], pendenteMigracao: true });
      }
      return reply.code(500).send({ error: error.message });
    }
    return reply.send({ workflows: data ?? [] });
  });

  app.post('/api/crm/workflows', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const nome = String(b.nome ?? '').trim().slice(0, 120);
    const itens = limparPassos(b.itens);
    if (!nome) return reply.code(400).send({ error: 'dê um nome pra rotina' });
    if (!itens.length) return reply.code(400).send({ error: 'adicione pelo menos um passo' });
    const { data, error } = await db
      .from('crm_workflows')
      .insert({ tenant_id: u.tenant_id, nome, itens })
      .select('*')
      .single();
    if (error) {
      if (/crm_workflows|relation|schema cache/i.test(error.message)) {
        return reply.code(400).send({ error: 'rode a migração 2026-12-13-demandas2.sql no Supabase' });
      }
      return reply.code(500).send({ error: error.message });
    }
    return reply.send({ workflow: data });
  });

  app.patch('/api/crm/workflows/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    const patch: Record<string, unknown> = {};
    if (b.nome !== undefined) {
      const nome = String(b.nome).trim().slice(0, 120);
      if (!nome) return reply.code(400).send({ error: 'dê um nome pra rotina' });
      patch.nome = nome;
    }
    if (b.itens !== undefined) {
      const itens = limparPassos(b.itens);
      if (!itens.length) return reply.code(400).send({ error: 'adicione pelo menos um passo' });
      patch.itens = itens;
    }
    const { error } = await db.from('crm_workflows').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  app.delete('/api/crm/workflows/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const { error } = await db.from('crm_workflows').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  /** Aplica a rotina num lead/cliente: cada passo vira uma demanda com prazo contado de hoje. */
  app.post('/api/crm/workflows/:id/aplicar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as any;
    if (!b.lead_id) return reply.code(400).send({ error: 'escolha o cliente' });
    if (!(await leadDoTenant(u, b.lead_id))) return reply.code(400).send({ error: 'lead inválido' });
    const { data: wf, error: e1 } = await db
      .from('crm_workflows')
      .select('*')
      .eq('id', id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (e1) return reply.code(500).send({ error: e1.message });
    if (!wf) return reply.code(404).send({ error: 'rotina não encontrada' });
    const passos = limparPassos(wf.itens);
    if (!passos.length) return reply.code(400).send({ error: 'a rotina está vazia' });
    const responsavel = String(b.responsavel ?? '').trim().slice(0, 80);
    const hoje = Date.now();
    const linhas = passos.map((p) => ({
      tenant_id: u.tenant_id,
      lead_id: b.lead_id,
      titulo: p.titulo,
      descricao: `Rotina: ${wf.nome}`,
      responsavel,
      prazo: p.prazo_dias === null ? null : new Date(hoje + p.prazo_dias * 86400_000).toISOString().slice(0, 10),
      status: 'a_fazer',
      prioridade: p.prioridade,
    }));
    let r = await db.from('crm_demandas').insert(linhas);
    if (r.error && /prioridade|column/i.test(r.error.message)) {
      r = await db.from('crm_demandas').insert(linhas.map(({ prioridade: _p, ...resto }) => resto));
    }
    if (r.error) return reply.code(500).send({ error: r.error.message });
    if (responsavel) {
      await avisarResponsavel(u, responsavel, `Rotina "${wf.nome}": ${passos.length} demanda(s) pra você`, null);
    }
    return reply.send({ ok: true, criadas: passos.length });
  });

  // ---------- Fechamentos (honorários) ----------
  app.post('/api/crm/fechamentos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    if (!b.lead_id) return reply.code(400).send({ error: 'lead_id é obrigatório' });
    if (!(await leadDoTenant(u, b.lead_id))) return reply.code(400).send({ error: 'lead inválido' });
    const { data, error } = await db
      .from('crm_fechamentos')
      .insert({
        tenant_id: u.tenant_id,
        lead_id: b.lead_id,
        honorario_inicial: Number(b.honorario_inicial ?? 0) || 0,
        inicial_recebido: Number(b.inicial_recebido ?? 0) || 0,
        parcelas: b.parcelas ?? '',
        honorario_final_estimado: Number(b.honorario_final_estimado ?? 0) || 0,
        origem: b.origem ?? 'anúncio',
      })
      .select('*')
      .single();
    if (error) return reply.code(500).send({ error: error.message });
    const { data: leadF } = await db
      .from('leads')
      .select('nome, etapa')
      .eq('id', b.lead_id)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    await db
      .from('leads')
      .update({ etapa: 'fechado', origem: b.origem ?? 'anúncio', updated_at: new Date().toISOString() })
      .eq('id', b.lead_id)
      .eq('tenant_id', u.tenant_id);
    if (leadF && leadF.etapa !== 'fechado') {
      const vlr = Number(b.honorario_inicial ?? 0) || 0;
      const tkt = vlr > 0 ? ` Ticket ${vlr.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.` : '';
      enviarPushTenant(u.tenant_id, 'fechado', '💰 Novo cliente fechado!', `${leadF.nome ?? 'Lead'} agora é cliente do escritório.${tkt} 🎉`).catch(() => {});
      avisarAgenciaVenda(u.tenant_id, leadF.nome ?? 'Cliente', vlr).catch(() => {});
    }
    return reply.send(podeVerFinanceiro(u) ? { fechamento: data } : { ok: true }); // sem Financeiro: não devolve valores
  });

  // ---------- Origens personalizadas ----------
  app.get('/api/crm/origens', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db.from('crm_origens').select('nome').eq('tenant_id', u.tenant_id).order('nome');
    if (error) return reply.code(500).send({ error: error.message });
    const custom = (data ?? []).map((o: any) => o.nome);
    return reply.send({ origens: ['anúncio', 'indicação', ...custom] });
  });

  app.post('/api/crm/origens', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { nome } = (req.body ?? {}) as { nome?: string };
    if (!nome?.trim()) return reply.code(400).send({ error: 'nome é obrigatório' });
    const { error } = await db
      .from('crm_origens')
      .upsert({ tenant_id: u.tenant_id, nome: nome.trim().toLowerCase() }, { onConflict: 'tenant_id,nome' });
    if (error) return reply.code(500).send({ error: error.message });
    return reply.send({ ok: true });
  });

  // ---------- Casos: a pasta viva do cliente fechado ----------
  // Lista: leads fechados + contrato + saúde das parcelas + meta do caso.
  app.get('/api/crm/casos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    try {
      const [leadsQ, fechQ, parcQ, casosQ] = await Promise.all([
        db
          .from('leads')
          .select('id, nome, area_juridica, origem, created_at, updated_at, conversation_id, conversations(contato, nome_contato)')
          .eq('tenant_id', u.tenant_id)
          .eq('etapa', 'fechado')
          .order('updated_at', { ascending: false })
          .limit(300),
        db.from('crm_fechamentos').select('lead_id, honorario_inicial, inicial_recebido, honorario_final_estimado, parcelas, origem, created_at').eq('tenant_id', u.tenant_id).order('created_at', { ascending: false }),
        db.from('crm_parcelas').select('lead_id, valor, vencimento, status').eq('tenant_id', u.tenant_id).limit(2000),
        db.from('crm_casos').select('lead_id, status, numero_processo').eq('tenant_id', u.tenant_id),
      ]);
      // atendimento com outra pessoa: o cliente continua na lista de casos, sem o telefone nem a conversa
      const foraCasos = await conversasComOutros(u);
      if (foraCasos.size)
        for (const l of ((leadsQ as any).data ?? []) as any[])
          if (l.conversation_id && foraCasos.has(l.conversation_id)) {
            l.conversation_id = null;
            l.conversations = null;
          }
      const hojeStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Maceio' });
      const fechPorLead = new Map<string, any>();
      for (const f of fechQ.data ?? []) if (!fechPorLead.has((f as any).lead_id)) fechPorLead.set((f as any).lead_id, f);
      const parcPorLead = new Map<string, { pagas: number; pendentes: number; atrasadas: number }>();
      for (const p of parcQ.data ?? []) {
        const k = (p as any).lead_id;
        if (!k) continue;
        if (!parcPorLead.has(k)) parcPorLead.set(k, { pagas: 0, pendentes: 0, atrasadas: 0 });
        const resumo = parcPorLead.get(k)!;
        if ((p as any).status === 'pago') resumo.pagas++;
        else if (String((p as any).vencimento).slice(0, 10) < hojeStr) resumo.atrasadas++;
        else resumo.pendentes++;
      }
      const casoPorLead = new Map<string, any>();
      for (const c of casosQ.data ?? []) casoPorLead.set((c as any).lead_id, c);
      const verFin = podeVerFinanceiro(u);
      const casos = (leadsQ.data ?? []).map((l: any) => ({
        lead: l,
        fechamento: verFin ? fechPorLead.get(l.id) ?? null : null,
        parcelas: verFin ? parcPorLead.get(l.id) ?? { pagas: 0, pendentes: 0, atrasadas: 0 } : { pagas: 0, pendentes: 0, atrasadas: 0 },
        caso: casoPorLead.get(l.id) ?? null,
      }));
      return reply.send({ casos, metaDisponivel: !casosQ.error });
    } catch (err) {
      logger.error({ err }, 'Erro ao listar casos');
      return reply.code(500).send({ error: 'erro interno' });
    }
  });

  // Dossiê completo de um caso (a pasta aberta)
  app.get('/api/crm/casos/:leadId', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { leadId } = req.params as { leadId: string };
    const { data: lead } = await db
      .from('leads')
      .select('id, nome, area_juridica, origem, resumo_caso, notas, etapa, created_at, conversation_id, conversations(contato, nome_contato)')
      .eq('id', leadId)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!lead) return reply.code(404).send({ error: 'caso não encontrado' });
    // atendimento com outra pessoa: a pasta abre (contrato, parcelas, prazos), mas sem telefone, conversa nem os arquivos dela
    let semConversa = false;
    try {
      semConversa = await conversaComOutro(u, { leadId: String((lead as any).id) });
    } catch {
      return reply.code(503).send({ error: 'não consegui conferir de quem é este atendimento — tente de novo' });
    }
    if (semConversa) {
      (lead as any).conversation_id = null;
      (lead as any).conversations = null;
      (lead as any).atendimento_com_outro = true;
    }
    const [fechQ, parcQ, evQ, demQ, casoQ, movsQ] = await Promise.all([
      db.from('crm_fechamentos').select('*').eq('tenant_id', u.tenant_id).eq('lead_id', leadId).order('created_at', { ascending: false }).limit(5),
      db.from('crm_parcelas').select('*').eq('tenant_id', u.tenant_id).eq('lead_id', leadId).order('vencimento').limit(100),
      db.from('crm_eventos').select('id, titulo, inicio, tipo, local, status, concluido, notas').eq('tenant_id', u.tenant_id).eq('lead_id', leadId).order('inicio', { ascending: false }).limit(50),
      db.from('crm_demandas').select('*').eq('tenant_id', u.tenant_id).eq('lead_id', leadId).order('created_at', { ascending: false }).limit(50),
      db.from('crm_casos').select('*').eq('tenant_id', u.tenant_id).eq('lead_id', leadId).maybeSingle(),
      db.from('crm_processo_movs').select('data, nome, complemento').eq('tenant_id', u.tenant_id).eq('lead_id', leadId).order('data', { ascending: false }).limit(15),
    ]);
    // demanda "só de quem está nela" não aparece na pasta do caso pra quem está de fora
    (demQ as any).data = ((demQ.data ?? []) as any[])
      .filter((d) => podeVerDemanda(u, d))
      .map((d) => ({ id: d.id, titulo: d.titulo, status: d.status, prazo: d.prazo, responsavel: d.responsavel }));
    if (!podeVerFinanceiro(u)) {
      // pasta do caso sem contrato e parcelas pra quem o escritório não liberou o Financeiro
      (fechQ as any).data = [];
      (parcQ as any).data = [];
    }
    // Documentos do caso: anexos que circularam na conversa do WhatsApp
    const documentos: { path: string; em: string; de: string }[] = [];
    if ((lead as any).conversation_id && !semConversa) {
      const { data: msgs } = await db
        .from('messages')
        .select('content, created_at, role')
        .eq('conversation_id', (lead as any).conversation_id)
        .like('content', '%[arquivo:%')
        .order('created_at', { ascending: false })
        .limit(100);
      for (const m of msgs ?? []) {
        const match = String((m as any).content ?? '').match(/\[arquivo:([A-Za-z0-9._\/-]{1,200})\]/);
        if (match) documentos.push({ path: match[1], em: (m as any).created_at, de: (m as any).role });
      }
    }
    return reply.send({
      lead,
      fechamentos: fechQ.data ?? [],
      parcelas: parcQ.data ?? [],
      eventos: evQ.data ?? [],
      demandas: demQ.data ?? [],
      caso: casoQ.data ?? null,
      metaDisponivel: !casoQ.error,
      movimentos: movsQ.data ?? [],
      documentos,
    });
  });

  // ---------- Novo caso manual (cliente antigo entra direto como caso) ----------
  app.post('/api/crm/casos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const nome = String(b.nome ?? '').trim();
    if (!nome) return reply.code(400).send({ error: 'informe o nome do cliente' });
    const { data: lead, error: eLead } = await db
      .from('leads')
      .insert({
        tenant_id: u.tenant_id,
        nome,
        area_juridica: String(b.area_juridica ?? '').trim() || null,
        origem: String(b.origem ?? '').trim() || 'indicação',
        etapa: 'fechado',
        qualificado: true,
        dados: b.contato ? { contato_manual: String(b.contato).trim() } : {},
      })
      .select('id')
      .single();
    if (eLead) return reply.code(500).send({ error: eLead.message });
    const honorario = Number(b.honorario_inicial ?? 0) || 0;
    const recebido = Number(b.inicial_recebido ?? 0) || 0;
    if (honorario > 0 || recebido > 0) {
      await db.from('crm_fechamentos').insert({
        tenant_id: u.tenant_id,
        lead_id: lead.id,
        honorario_inicial: honorario,
        inicial_recebido: recebido,
        parcelas: String(b.parcelas ?? '').slice(0, 200),
        honorario_final_estimado: Number(b.honorario_final_estimado ?? 0) || 0,
        origem: String(b.origem ?? '').trim() || 'indicação',
      });
    }
    const numero = String(b.numero_processo ?? '').trim().slice(0, 40);
    const responsavel = String(b.responsavel ?? '').trim().slice(0, 80);
    const valorCausa = Number(b.valor_causa ?? 0) || 0;
    const protocolo = String(b.protocolo ?? '').trim().slice(0, 60);
    if (numero || responsavel || valorCausa || protocolo) {
      const casoRow: Record<string, unknown> = { tenant_id: u.tenant_id, lead_id: lead.id };
      if (numero) casoRow.numero_processo = numero;
      if (responsavel) casoRow.responsavel = responsavel;
      if (valorCausa) casoRow.valor_causa = valorCausa;
      if (protocolo) casoRow.protocolo = protocolo;
      const { error: eCaso } = await db.from('crm_casos').upsert(casoRow, { onConflict: 'lead_id' });
      if (eCaso && numero) {
        // migração dos detalhes pendente — garante pelo menos o radar
        await db
          .from('crm_casos')
          .upsert({ tenant_id: u.tenant_id, lead_id: lead.id, numero_processo: numero }, { onConflict: 'lead_id' });
      }
    }
    logger.info({ tenant: u.tenant_id, lead: lead.id }, 'Caso manual cadastrado pelo CRM');
    return reply.send({ ok: true, lead_id: lead.id });
  });

  // ---------- Radar DataJud: verificar um caso agora (clique do advogado) ----------
  app.post('/api/crm/casos/:leadId/radar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { leadId } = req.params as { leadId: string };
    if (!(await leadDoTenant(u, leadId))) return reply.code(404).send({ error: 'caso não encontrado' });
    const { data: caso } = await db
      .from('crm_casos')
      .select('tenant_id, lead_id, numero_processo')
      .eq('lead_id', leadId)
      .eq('tenant_id', u.tenant_id)
      .maybeSingle();
    if (!caso?.numero_processo) return reply.code(400).send({ error: 'salve o número do processo primeiro' });
    const r = await verificarCaso(caso as any);
    const msgs: Record<string, string> = {
      ok: 'consulta feita',
      nao_encontrado: 'processo não encontrado na base pública do CNJ (pode levar um tempo até aparecer, ou estar em segredo de justiça)',
      numero_invalido: 'número inválido ou tribunal ainda não suportado — confira o número CNJ',
      erro: 'a base do CNJ não respondeu agora — tenta de novo em instantes',
    };
    return reply.send({ ok: r.status === 'ok', status: r.status, novas: r.novas, msg: msgs[r.status] ?? r.status });
  });

  // Meta do caso: status, número do processo e notas (upsert por lead)
  app.patch('/api/crm/casos/:leadId', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { leadId } = req.params as { leadId: string };
    if (!(await leadDoTenant(u, leadId))) return reply.code(404).send({ error: 'caso não encontrado' });
    const b = (req.body ?? {}) as any;
    const registro: Record<string, unknown> = { tenant_id: u.tenant_id, lead_id: leadId, updated_at: new Date().toISOString() };
    if (b.status !== undefined) {
      if (!['ativo', 'concluido', 'arquivado'].includes(b.status)) return reply.code(400).send({ error: 'status inválido' });
      registro.status = b.status;
    }
    if (b.numero_processo !== undefined) {
      const novo = String(b.numero_processo).trim().slice(0, 40) || null;
      registro.numero_processo = novo;
      // número trocou? zera o radar — as movimentações antigas eram de outro processo
      const { data: atual } = await db
        .from('crm_casos')
        .select('numero_processo')
        .eq('lead_id', leadId)
        .eq('tenant_id', u.tenant_id)
        .maybeSingle();
      if ((atual?.numero_processo ?? null) !== novo) {
        await db.from('crm_processo_movs').delete().eq('lead_id', leadId).eq('tenant_id', u.tenant_id);
        registro.radar_status = null;
        registro.radar_checado_em = null;
        registro.radar_detalhe = null;
      }
    }
    if (b.notas !== undefined) registro.notas = String(b.notas).slice(0, 4000) || null;
    if (b.responsavel !== undefined) registro.responsavel = String(b.responsavel).trim().slice(0, 80) || null;
    if (b.valor_causa !== undefined) registro.valor_causa = Number(b.valor_causa) || null;
    if (b.protocolo !== undefined) registro.protocolo = String(b.protocolo).trim().slice(0, 60) || null;
    let { error } = await db.from('crm_casos').upsert(registro, { onConflict: 'lead_id' });
    let camposDescartados = false;
    if (error) {
      // alguma migração mais nova pode não ter rodado — tenta sem os campos opcionais
      const opcionais = ['radar_status', 'radar_checado_em', 'radar_detalhe', 'responsavel', 'valor_causa', 'protocolo'];
      const tinha = opcionais.some((c) => c in registro);
      if (tinha) {
        camposDescartados = ['responsavel', 'valor_causa', 'protocolo'].some((c) => c in registro);
        for (const c of opcionais) delete registro[c];
        ({ error } = await db.from('crm_casos').upsert(registro, { onConflict: 'lead_id' }));
      }
    }
    if (error) return reply.code(400).send({ error: 'rode a migração v2.5 (casos) no Supabase pra ativar a pasta do caso' });
    // avisa o CRM que parte dos campos não foi salva (migração v2.6.1 pendente)
    return reply.send({ ok: true, pendenteMigracao: camposDescartados || undefined });
  });

  // ---------- Resumo do dia (o Painel recebe o advogado com o que importa hoje) ----------
  app.get('/api/crm/resumo-dia', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    try {
      // Dia "de hoje" no fuso do escritório (Brasil/Nordeste), não no UTC do servidor
      const hojeStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Maceio' });
      const ini = new Date(`${hojeStr}T00:00:00-03:00`);
      const fim = new Date(ini.getTime() + 86_400_000);
      const em7 = new Date(ini.getTime() + 7 * 86_400_000).toISOString().slice(0, 10);

      const [eventosQ, parcelasQ0, demandasQ] = await Promise.all([
        db
          .from('crm_eventos')
          .select('id, titulo, inicio, tipo, local, status, concluido')
          .eq('tenant_id', u.tenant_id)
          .gte('inicio', ini.toISOString())
          .lt('inicio', fim.toISOString())
          .order('inicio')
          .limit(30),
        db
          .from('crm_parcelas')
          .select('valor, vencimento')
          .eq('tenant_id', u.tenant_id)
          .neq('status', 'pago')
          .lte('vencimento', em7)
          .limit(500),
        db
          .from('crm_demandas')
          .select('prazo')
          .eq('tenant_id', u.tenant_id)
          .not('status', 'in', '(concluida,feita)')
          .not('prazo', 'is', null)
          .lte('prazo', hojeStr)
          .limit(500),
      ]);
      // resumo do dia não mostra parcelas pra quem não tem acesso ao Financeiro
      const parcelasQ = podeVerFinanceiro(u) ? parcelasQ0 : { ...parcelasQ0, data: [] as any[] };

      // Conversas que precisam do escritório (mesmo critério do filtro da aba Conversas)
      // conversa fechada (aba Fechadas) não conta como "precisa de você"
      let convQ = await db
        .from('conversations')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', u.tenant_id)
        .in('status', ['encaminhado', 'pausado'])
        .not('espelho', 'is', true)
        .is('fechada_em', null);
      if (convQ.error) {
        convQ = await db
          .from('conversations')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', u.tenant_id)
          .in('status', ['encaminhado', 'pausado'])
          .not('espelho', 'is', true);
      }
      if (convQ.error) {
        convQ = await db
          .from('conversations')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', u.tenant_id)
          .in('status', ['encaminhado', 'pausado']);
      }

      const parcelas = { atrasadas: 0, atrasado_valor: 0, hoje: 0, hoje_valor: 0, semana: 0 };
      for (const p of parcelasQ.data ?? []) {
        const venc = String((p as any).vencimento).slice(0, 10);
        const v = Number((p as any).valor) || 0;
        if (venc < hojeStr) {
          parcelas.atrasadas++;
          parcelas.atrasado_valor += v;
        } else if (venc === hojeStr) {
          parcelas.hoje++;
          parcelas.hoje_valor += v;
        } else parcelas.semana++;
      }
      const demandas = { vencidas: 0, hoje: 0 };
      for (const d of demandasQ.data ?? []) {
        const pr = String((d as any).prazo).slice(0, 10);
        if (pr < hojeStr) demandas.vencidas++;
        else demandas.hoje++;
      }
      return reply.send({
        hoje: hojeStr,
        eventos: eventosQ.data ?? [],
        parcelas,
        demandas,
        precisam: convQ.count ?? 0,
      });
    } catch (err) {
      logger.error({ err }, 'Erro no resumo do dia do CRM');
      return reply.send({ eventos: [], parcelas: null, demandas: null, precisam: 0 });
    }
  });

  // ---------- Dashboard ----------
  app.get('/api/crm/dashboard', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { dias, de: deQ, ate: ateQ } = req.query as { dias?: string; de?: string; ate?: string };
    const reData = /^\d{4}-\d{2}-\d{2}$/;
    const custom = !!(deQ && ateQ && reData.test(deQ) && reData.test(ateQ) && deQ <= ateQ);
    let nDias: number;
    let de: Date;
    let fim: Date;
    const agora = new Date();
    if (custom) {
      de = new Date(`${deQ}T00:00:00-03:00`);
      fim = new Date(`${ateQ}T23:59:59-03:00`);
      nDias = Math.min(Math.floor((fim.getTime() - de.getTime()) / 86400_000) + 1, 366);
    } else {
      nDias = Math.min(Math.max(Number(dias) || 7, 1), 90);
      de = new Date(Date.now() - nDias * 86400_000);
      fim = agora;
    }
    const deISO = de.toISOString();
    const fimISO = fim.toISOString();
    // chaves (YYYY-MM-DD) dos dias da série
    const chaves: string[] = [];
    if (custom) {
      for (let k = 0; k < nDias; k++) chaves.push(new Date(de.getTime() + k * 86400_000 + 12 * 3600_000).toISOString().slice(0, 10));
    } else {
      for (let i = nDias - 1; i >= 0; i--) chaves.push(new Date(agora.getTime() - i * 86400_000).toISOString().slice(0, 10));
    }

    try {
      const [leadsQ, eventosQ, fechQ, conversasQ] = await Promise.all([
        db.from('leads').select('id, etapa, created_at, origem').eq('tenant_id', u.tenant_id).gte('created_at', deISO).lte('created_at', fimISO),
        db.from('crm_eventos').select('*, leads(nome)').eq('tenant_id', u.tenant_id),
        db.from('crm_fechamentos').select('*').eq('tenant_id', u.tenant_id).gte('created_at', deISO).lte('created_at', fimISO),
        db
          .from('conversations')
          .select('created_at, ultimo_contato_lead')
          .eq('tenant_id', u.tenant_id)
          .gte('created_at', deISO)
          .lte('created_at', fimISO),
      ]);
      const leads = leadsQ.data ?? [];
      const eventos = eventosQ.data ?? [];
      const fech = fechQ.data ?? [];
      const conversas = conversasQ.data ?? [];

      // Série de leads por dia
      const serie: { dia: string; total: number }[] = chaves.map((chave) => ({
        dia: chave,
        total: leads.filter((l: any) => (l.created_at ?? '').slice(0, 10) === chave).length,
      }));

      // Status efetivo de um evento (compatível com registros antigos sem coluna status)
      const statusEv = (e: any): string => e.status ?? (e.concluido ? 'realizada' : 'pendente');
      const soReunioes = eventos.filter((e: any) => e.tipo !== 'followup');

      // Próximos eventos (7 dias) — inclui follow-ups para os lembretes do painel
      const emSeteDias = new Date(agora.getTime() + 7 * 86400_000);
      const reunioesFuturas = eventos
        .filter((e: any) => statusEv(e) === 'pendente' && new Date(e.inicio) >= agora && new Date(e.inicio) <= emSeteDias)
        .sort((a: any, b: any) => a.inicio.localeCompare(b.inicio))
        .slice(0, 12);
      const reunioesAgendadas = soReunioes.filter(
        (e: any) => statusEv(e) === 'pendente' && new Date(e.inicio) >= agora,
      ).length;
      const reuniaoRealizada = (e: any): boolean =>
        statusEv(e) !== 'nao_compareceu' && (e.concluido || statusEv(e) === 'realizada' || new Date(e.inicio) < agora);
      const reunioesRealizadas = soReunioes.filter(
        (e: any) => reuniaoRealizada(e) && new Date(e.inicio) >= de && new Date(e.inicio) <= fim,
      ).length;

      // Tempo médio de triagem (1º ao último contato do lead)
      const duracoes = conversas
        .map((c: any) => new Date(c.ultimo_contato_lead ?? c.created_at).getTime() - new Date(c.created_at).getTime())
        .filter((ms: number) => ms > 0 && ms < 6 * 3600_000);
      const tempoMedioMin = duracoes.length
        ? Math.round(duracoes.reduce((a: number, b: number) => a + b, 0) / duracoes.length / 60000)
        : 0;

      // Séries diárias: vendas (R$ de honorários iniciais fechados) e reuniões realizadas
      const serieVendas: { dia: string; total: number }[] = chaves.map((chave) => ({
        dia: chave,
        total: fech
          .filter((f: any) => (f.created_at ?? '').slice(0, 10) === chave)
          .reduce((acc: number, f: any) => acc + Number(f.honorario_inicial ?? 0), 0),
      }));
      const serieReunioes: { dia: string; total: number }[] = chaves.map((chave) => ({
        dia: chave,
        total: soReunioes.filter((e: any) => reuniaoRealizada(e) && (e.inicio ?? '').slice(0, 10) === chave).length,
      }));

      // Honorários
      const soma = (campo: string) => fech.reduce((acc: number, f: any) => acc + Number(f[campo] ?? 0), 0);
      // Origem dos fechamentos
      const origemCont: Record<string, number> = {};
      for (const f of fech as any[]) origemCont[f.origem ?? 'anúncio'] = (origemCont[f.origem ?? 'anúncio'] ?? 0) + 1;

      return reply.send({
        periodo_dias: nDias,
        kpis: {
          leads_novos: leads.length,
          em_triagem: leads.filter((l: any) => l.etapa === 'novo').length,
          reunioes_agendadas: reunioesAgendadas,
          reunioes_realizadas: reunioesRealizadas,
          fechadas: fech.length,
          tempo_medio_min: tempoMedioMin,
        },
        serie,
        serie_vendas: podeVerFinanceiro(u) ? serieVendas : serieVendas.map((x) => ({ ...x, total: 0 })),
        serie_reunioes: serieReunioes,
        reunioes_semana: reunioesFuturas,
        honorarios: podeVerFinanceiro(u)
          ? {
              inicial_total: soma('honorario_inicial'),
              inicial_recebido: soma('inicial_recebido'),
              finais_estimados: soma('honorario_final_estimado'),
              contratos: fech.length,
            }
          : { inicial_total: 0, inicial_recebido: 0, finais_estimados: 0, contratos: fech.length, oculto: true },
        origens: origemCont,
      });
    } catch (err) {
      logger.error({ err }, 'Erro no dashboard do CRM');
      return reply.code(500).send({ error: 'erro interno' });
    }
  });
}
