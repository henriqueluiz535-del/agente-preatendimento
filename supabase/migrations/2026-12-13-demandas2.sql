-- ============================================================
-- Migração: Demandas 2.0 — prioridade, checklist e rotinas
-- Rode este SQL no editor do Supabase.
-- ============================================================

-- Prioridade da demanda: baixa | normal | alta | urgente
alter table crm_demandas
  add column if not exists prioridade text not null default 'normal';

-- Checklist (subtarefas) da demanda: [{"t":"texto","ok":false}, ...]
alter table crm_demandas
  add column if not exists checklist jsonb not null default '[]'::jsonb;

-- Rotinas (modelos de checklist por tipo de caso):
-- cada item vira uma demanda ao aplicar no cliente.
-- itens: [{"titulo":"...","prazo_dias":3,"prioridade":"alta"}, ...]
create table if not exists crm_workflows (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  nome       text not null,
  itens      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_crm_workflows_tenant on crm_workflows(tenant_id);
alter table crm_workflows enable row level security;
