-- ============================================================
-- Migração: CRM v1.9.1 — conversas turbinadas
-- 1) Origem das mensagens do advogado (celular × CRM × agendada)
-- 2) Mensagens rápidas (respostas prontas da equipe)
-- Rode este SQL no editor do Supabase.
-- ============================================================
alter table messages add column if not exists origem text;

create table if not exists crm_respostas_rapidas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  titulo text not null,
  texto text not null,
  criado_por uuid,
  created_at timestamptz not null default now()
);
create index if not exists idx_rapidas_tenant on crm_respostas_rapidas(tenant_id);
