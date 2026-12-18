// ---------------------------------------------------------------------------
// Atendimento transferido: a conversa de um lead pode ficar com UMA pessoa da
// equipe (leads.atendente_id). Enquanto estiver com ela, só essa pessoa e o
// administrador abrem, respondem ou mexem na conversa; pros outros, o lead
// continua no funil, mas sem a conversa. Quem está com o atendimento (ou o
// administrador) devolve pra equipe quando quiser.
//
// Antes do SQL novo (coluna ainda não existe) nada muda: tudo liberado como hoje.
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import type { CrmUsuario } from './auth.js';
import { ehAdmin } from './permissoes.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const faltando = (e: { code?: string; message?: string } | null): boolean =>
  !!e && (['42703', '42P01', 'PGRST204', 'PGRST205'].includes(String(e.code)) || /does not exist|could not find/i.test(String(e.message ?? '')));

let coluna: { ok: boolean; em: number } | null = null;
/** O banco já tem a coluna do atendente? (resposta positiva fica guardada; negativa é conferida de novo em 1 min) */
export async function temAtendente(): Promise<boolean> {
  if (coluna && (coluna.ok || Date.now() - coluna.em < 60_000)) return coluna.ok;
  const { error } = await db.from('leads').select('atendente_id').limit(1);
  // soluço do banco não pode abrir a conversa de todo mundo: só "coluna não existe" libera
  if (error && !faltando(error)) throw new Error('atendimento: ' + error.message);
  coluna = { ok: !error, em: Date.now() };
  return coluna.ok;
}

/** Este usuário enxerga a conversa de um lead que está com `atendenteId`? */
export const veConversa = (u: CrmUsuario, atendenteId: unknown): boolean => !atendenteId || ehAdmin(u) || atendenteId === u.id;

export type AlvoConversa = { leadId?: string; conversationId?: string };

/** De qual conversa trata esta rota da API do CRM? (null = rota que não abre conversa de lead) */
export function alvoDaRota(rota: string, params: unknown, body: unknown): AlvoConversa | null {
  const r = rota.replace(/^\/api\/crm/, '');
  const p = (params ?? {}) as Record<string, unknown>;
  const b = (body ?? {}) as Record<string, unknown>;
  if (/^\/leads\/:id\/(mensagens|responder|agendar|agendadas|grupo|atendente)$/.test(r)) return { leadId: String(p.id ?? '') };
  if (/^\/conversas\/:cid(\/|$)/.test(r)) return { conversationId: String(p.cid ?? '') };
  if (r === '/arquivo' || r === '/audio') return { conversationId: String(b.cid ?? '') };
  return null;
}

/**
 * A conversa pedida está com outra pessoa? (true = não pode abrir nem mexer)
 * Falha de leitura lança erro: na dúvida, não abre.
 */
export async function conversaComOutro(u: CrmUsuario, alvo: AlvoConversa): Promise<boolean> {
  if (ehAdmin(u)) return false;
  const id = alvo.leadId ?? alvo.conversationId ?? '';
  if (!UUID_RE.test(id)) return false; // id torto: a própria rota responde 400/404
  if (!(await temAtendente())) return false;
  const { data, error } = await db
    .from('leads')
    .select('atendente_id')
    .eq('tenant_id', u.tenant_id)
    .eq(alvo.leadId ? 'id' : 'conversation_id', id)
    .limit(5);
  if (error) throw new Error('atendimento: ' + error.message);
  return ((data ?? []) as { atendente_id: string | null }[]).some((l) => !!l.atendente_id && l.atendente_id !== u.id);
}

/** Conversas (ids) que este usuário NÃO pode ver, pra filtrar listas. Vazio pro administrador e antes do SQL. */
export async function conversasComOutros(u: CrmUsuario): Promise<Set<string>> {
  const fora = new Set<string>();
  if (ehAdmin(u) || !(await temAtendente())) return fora;
  const { data, error } = await db.from('leads').select('conversation_id, atendente_id').eq('tenant_id', u.tenant_id).not('atendente_id', 'is', null).limit(2000);
  if (error) throw new Error('atendimento: ' + error.message);
  for (const l of (data ?? []) as { conversation_id: string | null; atendente_id: string | null }[])
    if (l.conversation_id && l.atendente_id !== u.id) fora.add(l.conversation_id);
  return fora;
}
