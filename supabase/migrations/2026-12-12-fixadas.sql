-- ============================================================
-- Migração: CRM v1.9.3 — fixar conversas no topo (máx. 3, por usuário)
-- Rode este SQL no editor do Supabase.
-- ============================================================
create table if not exists crm_fixadas (
  user_id uuid not null,
  conversation_id uuid not null references conversations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);
