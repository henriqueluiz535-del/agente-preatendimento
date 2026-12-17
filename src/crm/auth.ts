import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { db } from '../db/client.js';

// ---------- Senhas (scrypt, sem dependências externas) ----------

export function hashSenha(senha: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(senha, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verificarSenha(senha: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const calc = scryptSync(senha, salt, 64);
  const orig = Buffer.from(hash, 'hex');
  return calc.length === orig.length && timingSafeEqual(calc, orig);
}

export function gerarSenhaAleatoria(): string {
  // 8 caracteres fáceis de digitar (sem ambíguos como 0/O, 1/l)
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(randomBytes(8), (b) => chars[b % chars.length]).join('');
}

// ---------- Usuários ----------

export interface CrmUsuario {
  id: string;
  tenant_id: string;
  email: string;
  nome: string | null;
  /** Papel no escritório (admin, advogado, estagiario, comercial, financeiro, secretaria).
   *  Ausente = conta antiga ou migração pendente → tratada como admin (acesso de antes). */
  papel?: string | null;
  /** Acesso ao Financeiro: padrao (segue o papel) | nao | ve | edita. */
  acesso_financeiro?: string | null;
  /** Ajustes por área ({casos:'ve', financeiro:'nao'…}); o que faltar segue o papel. */
  permissoes?: Record<string, string> | null;
}

export async function criarUsuarioCrm(
  tenantId: string,
  email: string,
  senha: string,
  nome?: string,
  /** Só vale pra acesso NOVO. Sem isto, o banco aplica o padrão (administrador). */
  papel?: string,
): Promise<void> {
  const emailNorm = email.trim().toLowerCase();
  // O e-mail é único no sistema inteiro: nunca deixar um convite (ou o painel)
  // de um escritório reescrever a conta que pertence a outro escritório.
  const { data: existente, error: eBusca } = await db
    .from('crm_usuarios')
    .select('id, tenant_id')
    .eq('email', emailNorm)
    .maybeSingle();
  if (eBusca) throw eBusca;
  if (existente && existente.tenant_id !== tenantId) {
    const e = new Error('este e-mail já tem acesso em outro escritório');
    (e as any).code = 'EMAIL_OUTRO_ESCRITORIO';
    throw e;
  }
  if (existente) {
    const { error } = await db
      .from('crm_usuarios')
      .update({ senha_hash: hashSenha(senha), ...(nome ? { nome } : {}) })
      .eq('id', existente.id);
    if (error) throw error;
    await encerrarSessoesDoUsuario(existente.id);
    return;
  }
  const { error } = await db
    .from('crm_usuarios')
    .insert({ tenant_id: tenantId, email: emailNorm, senha_hash: hashSenha(senha), nome: nome ?? null, ...(papel ? { papel } : {}) });
  if (error) throw error;
}

/**
 * O escritório já tem alguém de verdade com acesso? (a conta de suporte da agência não conta)
 * O primeiro acesso de um escritório nasce administrador; os seguintes, criados por convite
 * ou pelo painel da agência, nascem como advogado — quem promove é o administrador do escritório.
 */
export async function escritorioJaTemUsuario(tenantId: string): Promise<boolean> {
  const { data, error } = await db.from('crm_usuarios').select('email').eq('tenant_id', tenantId).limit(200);
  if (error) throw error;
  return (data ?? []).some((x: any) => !String(x.email ?? '').endsWith('@henriquecer.crm'));
}

/** Derruba todas as sessões de um usuário (troca de senha, conta comprometida). */
export async function encerrarSessoesDoUsuario(usuarioId: string): Promise<void> {
  await db.from('crm_sessoes').delete().eq('usuario_id', usuarioId);
}

// ---------- Sessões ----------

const SESSAO_DIAS = 30;
const HASH_FICTICIO = hashSenha(randomBytes(16).toString('hex'));

export async function login(email: string, senha: string): Promise<{ token: string; usuario: CrmUsuario } | null> {
  const { data, error } = await db
    .from('crm_usuarios')
    .select('*')
    .eq('email', email.trim().toLowerCase())
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    verificarSenha(senha, HASH_FICTICIO); // mesmo custo de tempo: não revela se o e-mail existe
    return null;
  }
  if (!verificarSenha(senha, data.senha_hash)) return null;
  if (data.ativo === false) return null; // desativado pelo escritório

  const token = randomBytes(24).toString('hex');
  const expira = new Date(Date.now() + SESSAO_DIAS * 86400_000).toISOString();
  const { error: sesErr } = await db.from('crm_sessoes').insert({ token, usuario_id: data.id, expira_em: expira });
  if (sesErr) throw sesErr;

  return {
    token,
    usuario: { id: data.id, tenant_id: data.tenant_id, email: data.email, nome: data.nome, papel: data.papel ?? null, acesso_financeiro: data.acesso_financeiro ?? null, permissoes: data.permissoes ?? null },
  };
}

/**
 * Cria uma sessão SEM senha para um usuário existente (link mágico de
 * acesso direto — o token do link já foi validado por assinatura antes).
 */
export async function criarSessaoPorEmail(
  email: string,
): Promise<{ token: string; usuario: CrmUsuario } | null> {
  const { data, error } = await db
    .from('crm_usuarios')
    .select('*')
    .eq('email', email.trim().toLowerCase())
    .maybeSingle();
  if (error) throw error;
  if (!data || data.ativo === false) return null;
  const token = randomBytes(24).toString('hex');
  const expira = new Date(Date.now() + SESSAO_DIAS * 86400_000).toISOString();
  const { error: sesErr } = await db.from('crm_sessoes').insert({ token, usuario_id: data.id, expira_em: expira });
  if (sesErr) throw sesErr;
  return { token, usuario: { id: data.id, tenant_id: data.tenant_id, email: data.email, nome: data.nome } };
}

let equipeMigrada = false;
const colunaInexistente = (e: { code?: string; message?: string }): boolean =>
  e.code === '42703' || e.code === 'PGRST204' || /column .* does not exist|could not find .* column/i.test(e.message ?? '');

export async function usuarioPorToken(token: string): Promise<CrmUsuario | null> {
  if (!token) return null;
  // Com papel/ativo (equipe). Só cai na consulta antiga se a COLUNA não existir
  // (migração pendente). Qualquer outro erro — ou se a equipe já foi vista
  // funcionando — é erro de verdade: nunca degrada pra "admin" num soluço do banco.
  let { data, error } = await db
    .from('crm_sessoes')
    .select('expira_em, crm_usuarios(id, tenant_id, email, nome, papel, acesso_financeiro, permissoes, ativo, tenants(ativo))')
    .eq('token', token)
    .maybeSingle();
  if (!error) equipeMigrada = true;
  else if (equipeMigrada || !colunaInexistente(error)) throw new Error('não consegui validar a sessão agora — tente de novo');
  if (error) {
    ({ data, error } = await db
      .from('crm_sessoes')
      .select('expira_em, crm_usuarios(id, tenant_id, email, nome, tenants(ativo))')
      .eq('token', token)
      .maybeSingle());
  }
  if (error) {
    // Reserva: se a consulta com o escritório falhar, não derruba o login de todos.
    ({ data, error } = await db
      .from('crm_sessoes')
      .select('expira_em, crm_usuarios(id, tenant_id, email, nome)')
      .eq('token', token)
      .maybeSingle());
  }
  if (error) throw new Error('não consegui validar a sessão agora — tente de novo');
  if (!data || new Date(data.expira_em).getTime() < Date.now()) return null;
  const u = (data as any).crm_usuarios;
  if (!u) return null;
  // Escritório excluído (ativo=false) perde o acesso na hora, inclusive sessões abertas.
  if (u.tenants && u.tenants.ativo === false) return null;
  // Membro desativado pelo escritório perde o acesso na hora.
  if (u.ativo === false) return null;
  return { id: u.id, tenant_id: u.tenant_id, email: u.email, nome: u.nome, papel: u.papel ?? null, acesso_financeiro: u.acesso_financeiro ?? null, permissoes: u.permissoes ?? null };
}
