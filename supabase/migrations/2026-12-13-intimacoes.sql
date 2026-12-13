-- v2.6.9: Radar de Intimações (DJEN/CNJ) — busca por OAB
-- O escritório cadastra a OAB e o sistema vigia o Diário de Justiça
-- Eletrônico Nacional 2x por dia, com push quando chega comunicação nova.

alter table tenants add column if not exists oab_numero text;
alter table tenants add column if not exists oab_uf text;

create table if not exists crm_intimacoes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  djen_id text not null,
  data date,
  tribunal text,
  orgao text,
  processo text,
  classe text,
  tipo text,
  teor text,
  link text,
  lida boolean not null default false,
  created_at timestamptz not null default now(),
  unique (tenant_id, djen_id)
);

create index if not exists idx_intimacoes_tenant_data
  on crm_intimacoes (tenant_id, data desc);

-- Mesmo padrão das outras tabelas do CRM: RLS ligado, acesso só pelo
-- servidor (service role).
alter table crm_intimacoes enable row level security;
