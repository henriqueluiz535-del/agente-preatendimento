// ---------------------------------------------------------------------------
// Papéis e permissões da equipe do escritório.
//
// Regra de ouro: conta sem papel (antiga, ou migração da equipe pendente)
// continua com o acesso total que sempre teve — nada quebra no dia da
// atualização. Só quem o administrador cadastrar com outro papel é limitado.
// ---------------------------------------------------------------------------
import type { CrmUsuario } from './auth.js';

export const PAPEIS = ['admin', 'advogado', 'estagiario', 'comercial', 'financeiro', 'secretaria'] as const;
export type Papel = (typeof PAPEIS)[number];
export const ACESSOS_FIN = ['padrao', 'nao', 've', 'edita'] as const;
export type AcessoFin = 'nao' | 've' | 'edita';

/** O que cada papel vê do Financeiro quando o admin não muda nada. */
export const FIN_PADRAO: Record<Papel, AcessoFin> = {
  admin: 'edita',
  advogado: 've',
  financeiro: 'edita',
  estagiario: 'nao',
  comercial: 'nao',
  secretaria: 'nao',
};

/** Conta interna de suporte da HENRIQUECER (link mágico do painel). */
export function ehSuporteHenriquecer(u: CrmUsuario): boolean {
  return u.email.startsWith('suporte+') && u.email.endsWith('@henriquecer.crm');
}

export function ehAdmin(u: CrmUsuario): boolean {
  return !u.papel || u.papel === 'admin' || ehSuporteHenriquecer(u);
}

export function acessoFinanceiro(u: CrmUsuario): AcessoFin {
  if (ehAdmin(u)) return 'edita';
  const ex = u.acesso_financeiro;
  if (ex === 'nao' || ex === 've' || ex === 'edita') return ex;
  return FIN_PADRAO[(u.papel as Papel) ?? 'admin'] ?? 'nao';
}

export const podeVerFinanceiro = (u: CrmUsuario): boolean => acessoFinanceiro(u) !== 'nao';
export const podeEditarFinanceiro = (u: CrmUsuario): boolean => acessoFinanceiro(u) === 'edita';
