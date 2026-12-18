// ---------------------------------------------------------------------------
// Equipe do escritório (CRM): quem é quem, papéis, acesso ao Financeiro,
// convite, desativar/excluir e aviso direto pro celular do membro.
// Também os dados do escritório (documento, endereço, contato) usados em
// contratos e cobranças.
//
// Segurança: tudo que muda a equipe exige ADMIN do escritório; ninguém muda
// o próprio papel/acesso nem se desativa; o escritório nunca fica sem admin.
// ---------------------------------------------------------------------------
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { usuarioPorToken, hashSenha, encerrarSessoesDoUsuario, type CrmUsuario } from '../crm/auth.js';
import { PAPEIS, ACESSOS_FIN, AREAS, PADRAO_PAPEL, ehAdmin, acessoArea, acessoFinanceiro, acessosDe, limparPermissoes, ehSuporteHenriquecer } from '../crm/permissoes.js';
import { enviarPushTenant } from '../core/push.js';
import { temAtendente } from '../crm/atendimento.js';

async function auth(req: FastifyRequest, reply: FastifyReply): Promise<CrmUsuario | null> {
  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const u = await usuarioPorToken(token);
  if (!u) {
    reply.code(401).send({ error: 'não autorizado' });
    return null;
  }
  return u;
}
async function authAdmin(req: FastifyRequest, reply: FastifyReply): Promise<CrmUsuario | null> {
  const u = await auth(req, reply);
  if (!u) return null;
  if (!ehAdmin(u)) {
    reply.code(403).send({ error: 'só o administrador do escritório mexe na equipe' });
    return null;
  }
  return u;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const limpa = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const soDig = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const LIMITE_PADRAO = 20;

const COLS = 'id, nome, email, telefone, papel, acesso_financeiro, permissoes, ativo, foto, created_at';

/** Membros do escritório (sem a conta interna de suporte da HENRIQUECER). */
async function membros(tenantId: string): Promise<{ lista: any[]; pendente: boolean }> {
  let r: any = await db.from('crm_usuarios').select(COLS).eq('tenant_id', tenantId).order('created_at').limit(500);
  let pendente = false;
  if (r.error) {
    pendente = true; // migração da equipe ainda não rodou
    r = await db.from('crm_usuarios').select('id, nome, email, created_at').eq('tenant_id', tenantId).order('created_at').limit(500);
  }
  const lista = (r.data ?? []).filter((m: any) => !ehSuporteHenriquecer(m as CrmUsuario));
  return { lista, pendente };
}

async function limiteDoEscritorio(tenantId: string): Promise<number> {
  const { data, error } = await db.from('tenants').select('limite_usuarios').eq('id', tenantId).maybeSingle();
  if (error || !data) return LIMITE_PADRAO;
  return Number((data as any).limite_usuarios) || LIMITE_PADRAO;
}

const ehAdminRow = (m: any) => !m.papel || m.papel === 'admin';
/**
 * A conta de suporte da agência ajuda com os acessos comuns, mas não cria, não altera e não
 * apaga quem manda no escritório ou no dinheiro dele (administrador e quem edita o Financeiro):
 * com a senha de um deles daria pra trocar a conta do Asaas do escritório.
 */
const mandaNoDinheiro = (m: any): boolean => ehAdminRow(m) || acessoFinanceiro({ ...m, email: String(m?.email ?? '') } as CrmUsuario) === 'edita';
const NEGADO_SUPORTE = 'o suporte não cria nem altera acesso de administrador ou de quem edita o Financeiro — isso é com o administrador do escritório';

export async function crmEquipeRoutes(app: FastifyInstance): Promise<void> {
  /** Quem sou eu: o front usa pra mostrar/esconder menus. O servidor confere de novo em cada rota. */
  app.get('/api/crm/eu', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return reply.send({ id: u.id, nome: u.nome, email: u.email, papel: u.papel ?? 'admin', admin: ehAdmin(u), financeiro: acessoFinanceiro(u), acessos: acessosDe(u), areas: AREAS, padroes: PADRAO_PAPEL });
  });

  app.get('/api/crm/equipe', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { lista, pendente } = await membros(u.tenant_id);
    const limite = await limiteDoEscritorio(u.tenant_id);
    const ativos = lista.filter((m) => m.ativo !== false).length;
    // quem não é admin vê só nome e papel (pra escolher responsável, mencionar…)
    const visivel = ehAdmin(u)
      ? lista.map((m) => ({ ...m, voce: m.id === u.id, financeiro: acessoFinanceiro(m as CrmUsuario), acessos: acessosDe(m as CrmUsuario) }))
      : lista.filter((m) => m.ativo !== false).map((m) => ({ id: m.id, nome: m.nome, papel: m.papel ?? 'admin', foto: m.foto ?? null, voce: m.id === u.id }));
    return reply.send({ membros: visivel, limite, ativos, admin: ehAdmin(u), pendenteMigracao: pendente });
  });

  app.post('/api/crm/equipe', async (req, reply) => {
    const u = await authAdmin(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const nome = limpa(b.nome, 80);
    const email = limpa(b.email, 254).toLowerCase();
    const senha = String(b.senha ?? '');
    const papel = PAPEIS.includes(b.papel) ? b.papel : 'advogado';
    const fin = ACESSOS_FIN.includes(b.acesso_financeiro) ? b.acesso_financeiro : 'padrao';
    const telefone = soDig(b.telefone).slice(0, 15) || null;
    if (!nome) return reply.code(400).send({ error: 'informe o nome' });
    if (!EMAIL_RE.test(email)) return reply.code(400).send({ error: 'e-mail inválido' });
    if (email.endsWith('@henriquecer.crm')) return reply.code(400).send({ error: 'e-mail reservado' });
    if (senha.length < 8) return reply.code(400).send({ error: 'a senha precisa ter pelo menos 8 caracteres' });
    if (ehSuporteHenriquecer(u) && mandaNoDinheiro({ email, papel, acesso_financeiro: fin, permissoes: limparPermissoes(b.permissoes) })) return reply.code(403).send({ error: NEGADO_SUPORTE });
    const { lista, pendente } = await membros(u.tenant_id);
    if (pendente) return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar a Equipe (migração)' });
    const limite = await limiteDoEscritorio(u.tenant_id);
    if (lista.filter((m) => m.ativo !== false).length >= limite)
      return reply.code(400).send({ error: `o plano do escritório comporta ${limite} pessoas ativas — desative alguém ou fale com a HENRIQUECER` });
    // e-mail é único no sistema inteiro
    const { data: existe } = await db.from('crm_usuarios').select('id, tenant_id').eq('email', email).maybeSingle();
    if (existe)
      return reply.code(409).send({ error: existe.tenant_id === u.tenant_id ? 'essa pessoa já está na equipe' : 'este e-mail já tem acesso em outro escritório' });
    const { data, error } = await db
      .from('crm_usuarios')
      .insert({ tenant_id: u.tenant_id, email, senha_hash: hashSenha(senha), nome, telefone, papel, acesso_financeiro: fin, permissoes: limparPermissoes(b.permissoes), ativo: true })
      .select('id')
      .single();
    if (error) {
      logger.warn({ error }, 'Falha ao convidar membro da equipe');
      return reply.code(500).send({ error: 'não consegui criar o acesso — tenta de novo' });
    }
    logger.info({ tenant: u.tenant_id, por: u.email, novo: data.id, papel }, 'Membro adicionado à equipe');
    return reply.send({ ok: true, id: data.id });
  });

  app.patch('/api/crm/equipe/:id', async (req, reply) => {
    const u = await authAdmin(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'id inválido' });
    const b = (req.body ?? {}) as any;
    const { lista, pendente } = await membros(u.tenant_id);
    if (pendente) return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar a Equipe (migração)' });
    const alvo = lista.find((m) => m.id === id);
    if (!alvo) return reply.code(404).send({ error: 'pessoa não encontrada na equipe' });
    if (ehSuporteHenriquecer(u) && mandaNoDinheiro(alvo)) return reply.code(403).send({ error: NEGADO_SUPORTE });
    const ehVoce = id === u.id;
    const patch: Record<string, unknown> = {};
    if (b.nome !== undefined) {
      const n = limpa(b.nome, 80);
      if (!n) return reply.code(400).send({ error: 'informe o nome' });
      patch.nome = n;
    }
    if (b.telefone !== undefined) patch.telefone = soDig(b.telefone).slice(0, 15) || null;
    if (b.papel !== undefined) {
      if (!PAPEIS.includes(b.papel)) return reply.code(400).send({ error: 'papel inválido' });
      if (ehVoce && b.papel !== (alvo.papel ?? 'admin')) return reply.code(400).send({ error: 'ninguém muda o próprio papel — peça a outro administrador' });
      patch.papel = b.papel;
    }
    if (b.acesso_financeiro !== undefined) {
      if (!ACESSOS_FIN.includes(b.acesso_financeiro)) return reply.code(400).send({ error: 'acesso inválido' });
      if (ehVoce) return reply.code(400).send({ error: 'ninguém muda o próprio acesso' });
      patch.acesso_financeiro = b.acesso_financeiro;
    }
    if (b.permissoes !== undefined) {
      if (ehVoce) return reply.code(400).send({ error: 'ninguém muda o próprio acesso' });
      patch.permissoes = limparPermissoes(b.permissoes);
    }
    if (b.ativo !== undefined) {
      if (ehVoce) return reply.code(400).send({ error: 'você não pode desativar o próprio acesso' });
      patch.ativo = b.ativo === true;
      if (patch.ativo === true && alvo.ativo === false) {
        const limite = await limiteDoEscritorio(u.tenant_id);
        if (lista.filter((m) => m.ativo !== false).length >= limite)
          return reply.code(400).send({ error: `o plano comporta ${limite} pessoas ativas` });
      }
    }
    let trocouSenha = false;
    if (b.senha !== undefined && String(b.senha) !== '') {
      if (String(b.senha).length < 8) return reply.code(400).send({ error: 'a senha precisa ter pelo menos 8 caracteres' });
      patch.senha_hash = hashSenha(String(b.senha));
      trocouSenha = true;
    }
    if (!Object.keys(patch).length) return reply.code(400).send({ error: 'nada pra atualizar' });
    if (ehSuporteHenriquecer(u) && mandaNoDinheiro({ ...alvo, ...patch })) return reply.code(403).send({ error: NEGADO_SUPORTE });
    // o escritório nunca fica sem administrador ativo
    const viraNaoAdmin = (patch.papel !== undefined && patch.papel !== 'admin') || patch.ativo === false;
    if (viraNaoAdmin && ehAdminRow(alvo) && alvo.ativo !== false) {
      const outrosAdmins = lista.filter((m) => m.id !== id && ehAdminRow(m) && m.ativo !== false).length;
      if (!outrosAdmins) return reply.code(400).send({ error: 'o escritório precisa de pelo menos um administrador ativo' });
    }
    const { error } = await db.from('crm_usuarios').update(patch).eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) return reply.code(500).send({ error: error.message });
    // Atendimentos transferidos: se a pessoa foi desativada ou deixou de responder em Conversas, as conversas
    // que estavam só com ela voltam pra equipe (senão ficariam escondidas de todo mundo, menos do administrador)
    try {
      const depois = { ...(alvo as any), ...patch } as any;
      const respondeConversas = ehAdminRow(depois) || acessoArea(depois, 'conversas') === 'edita';
      if ((depois.ativo === false || !respondeConversas) && (await temAtendente())) {
        const { data: soltos, error: eSolta } = await db.from('leads').update({ atendente_id: null, atendente_desde: null, atendente_por: null }).eq('tenant_id', u.tenant_id).eq('atendente_id', id).select('id');
        if (eSolta) logger.warn({ err: eSolta.message, tenant: u.tenant_id, alvo: id }, 'Equipe: não consegui devolver os atendimentos da pessoa');
        if ((soltos ?? []).length) logger.info({ tenant: u.tenant_id, alvo: id, qtd: (soltos ?? []).length }, 'Atendimentos devolvidos pra equipe (pessoa desativada ou sem acesso a Conversas)');
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message, tenant: u.tenant_id }, 'Equipe: não consegui devolver os atendimentos da pessoa');
    }
    // desativou, mudou papel/acesso ou trocou senha: derruba as sessões abertas dele
    if (patch.ativo === false || trocouSenha || patch.papel !== undefined || patch.acesso_financeiro !== undefined || patch.permissoes !== undefined) {
      if (!ehVoce) await encerrarSessoesDoUsuario(id);
    }
    logger.info({ tenant: u.tenant_id, por: u.email, alvo: id, campos: Object.keys(patch).filter((k) => k !== 'senha_hash') }, 'Equipe alterada');
    return reply.send({ ok: true });
  });

  app.delete('/api/crm/equipe/:id', async (req, reply) => {
    const u = await authAdmin(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'id inválido' });
    if (id === u.id) return reply.code(400).send({ error: 'você não pode excluir o próprio acesso' });
    const { lista, pendente } = await membros(u.tenant_id);
    if (pendente) return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar a Equipe (migração)' });
    const alvo = lista.find((m) => m.id === id);
    if (!alvo) return reply.code(404).send({ error: 'pessoa não encontrada na equipe' });
    if (ehSuporteHenriquecer(u) && mandaNoDinheiro(alvo)) return reply.code(403).send({ error: NEGADO_SUPORTE });
    if (ehAdminRow(alvo) && alvo.ativo !== false && !lista.some((m) => m.id !== id && ehAdminRow(m) && m.ativo !== false))
      return reply.code(400).send({ error: 'o escritório precisa de pelo menos um administrador ativo' });
    await encerrarSessoesDoUsuario(id);
    await db.from('crm_push_subs').delete().eq('tenant_id', u.tenant_id).eq('email', alvo.email);
    const { error } = await db.from('crm_usuarios').delete().eq('id', id).eq('tenant_id', u.tenant_id);
    if (error) {
      // já tem histórico ligado à conta: o certo é desativar
      return reply.code(409).send({ error: 'essa pessoa já tem histórico no sistema — use "Desativar" (o acesso é cortado e o histórico fica)' });
    }
    logger.info({ tenant: u.tenant_id, por: u.email, alvo: id }, 'Membro excluído da equipe');
    return reply.send({ ok: true });
  });

  /** Sino: aviso direto pro membro (sininho do CRM + celular, se ele ativou). */
  app.post('/api/crm/equipe/:id/avisar', async (req, reply) => {
    const u = await authAdmin(req, reply);
    if (!u) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(400).send({ error: 'id inválido' });
    const b = (req.body ?? {}) as any;
    const titulo = limpa(b.titulo, 80) || 'Aviso do escritório';
    const mensagem = limpa(b.mensagem, 500);
    if (!mensagem) return reply.code(400).send({ error: 'escreva a mensagem' });
    const { lista } = await membros(u.tenant_id);
    const alvo = lista.find((m) => m.id === id);
    if (!alvo) return reply.code(404).send({ error: 'pessoa não encontrada na equipe' });
    await db
      .from('crm_notificacoes')
      .insert({ tenant_id: u.tenant_id, user_id: id, tipo: 'aviso', autor: u.nome || u.email, texto: `${titulo}: ${mensagem}` })
      .then(({ error }) => error && logger.warn({ error }, 'Aviso: falha no sininho'));
    enviarPushTenant(u.tenant_id, 'demanda', titulo, mensagem, alvo.email).catch(() => {});
    return reply.send({ ok: true });
  });

  // ---------- Dados do escritório ----------
  app.get('/api/crm/escritorio', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    let r: any = await db
      .from('tenants')
      .select('nome_escritorio, oab_numero, oab_uf, documento, endereco, email_contato, telefone_contato')
      .eq('id', u.tenant_id)
      .maybeSingle();
    let pendente = false;
    if (r.error) {
      pendente = true;
      r = await db.from('tenants').select('nome_escritorio, oab_numero, oab_uf').eq('id', u.tenant_id).maybeSingle();
    }
    return reply.send({ escritorio: r.data ?? {}, pendenteMigracao: pendente, podeEditar: ehAdmin(u) });
  });

  app.patch('/api/crm/escritorio', async (req, reply) => {
    const u = await authAdmin(req, reply);
    if (!u) return;
    const b = (req.body ?? {}) as any;
    const patch: Record<string, unknown> = {};
    if (b.documento !== undefined) {
      const d = soDig(b.documento);
      if (d && d.length !== 11 && d.length !== 14) return reply.code(400).send({ error: 'CPF (11 dígitos) ou CNPJ (14 dígitos)' });
      patch.documento = d || null;
    }
    if (b.endereco !== undefined) patch.endereco = limpa(b.endereco, 300) || null;
    if (b.email_contato !== undefined) {
      const e = limpa(b.email_contato, 254).toLowerCase();
      if (e && !EMAIL_RE.test(e)) return reply.code(400).send({ error: 'e-mail inválido' });
      patch.email_contato = e || null;
    }
    if (b.telefone_contato !== undefined) patch.telefone_contato = soDig(b.telefone_contato).slice(0, 15) || null;
    if (!Object.keys(patch).length) return reply.code(400).send({ error: 'nada pra atualizar' });
    const { error } = await db.from('tenants').update(patch).eq('id', u.tenant_id);
    if (error) return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar os dados do escritório (migração)' });
    return reply.send({ ok: true });
  });
}
