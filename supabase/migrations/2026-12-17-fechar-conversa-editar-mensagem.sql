-- ============================================================
-- Migração (CRM): fechar conversa + editar e apagar mensagem
-- Rode este SQL no editor do Supabase. Pode rodar mais de uma vez.
-- O sistema funciona antes dela (só sem esses recursos).
-- ============================================================

-- 1) Conversa fechada: sai das listas e vai pra aba "Fechadas".
--    Reabre sozinha quando o contato escreve de novo.
alter table conversations
  add column if not exists fechada_em      timestamptz,
  add column if not exists fechada_por     text,
  add column if not exists fechada_motivo  text,
  add column if not exists fechada_status  text;   -- como a conversa estava antes de fechar (pra voltar igual ao reabrir)
create index if not exists idx_conv_fechadas
  on conversations (tenant_id, fechada_em) where fechada_em is not null;

-- 2) Mensagem editada ou apagada pelo CRM. A apagada some do WhatsApp do
--    cliente, mas continua visível no CRM (com a marca e a data).
alter table messages
  add column if not exists apagada_em      timestamptz,
  add column if not exists apagada_por     text,
  add column if not exists editada_em      timestamptz,
  add column if not exists conteudo_antes  text;   -- texto original, antes da primeira edição

select 'ok — fechar conversa, editar e apagar mensagem prontos' as resultado;
