-- ============================================================
-- Migração v2.7 (CRM): página de Intimações + "não é meu" + Módulos
-- Rode este SQL no editor do Supabase. Pode rodar mais de uma vez.
-- O sistema funciona antes dela (só sem esses recursos).
-- ============================================================

-- 1) "Não é meu": processos que o escritório mandou ignorar
--    (homônimo, número de OAB parecido num texto qualquer…)
create table if not exists crm_processos_ignorados (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  processo text not null,
  processo_digitos text not null,
  motivo text,
  criado_por text,
  created_at timestamptz not null default now(),
  unique (tenant_id, processo_digitos)
);
alter table crm_processos_ignorados enable row level security;

-- publicação de processo ignorado fica guardada (dá pra desfazer), só não aparece
alter table crm_intimacoes
  add column if not exists ignorada boolean not null default false;

-- índices da página de Intimações (filtros por status, sem destino, novas)
create index if not exists idx_intimacoes_tenant_ign_data
  on crm_intimacoes (tenant_id, ignorada, data desc);
create index if not exists idx_intimacoes_tenant_naolidas
  on crm_intimacoes (tenant_id) where lida = false;

-- 2) Módulos do escritório (liga/desliga itens do menu)
alter table tenants
  add column if not exists modulos jsonb not null default '{}'::jsonb;

select 'ok 1 de 4 — intimações e módulos prontos' as resultado;
