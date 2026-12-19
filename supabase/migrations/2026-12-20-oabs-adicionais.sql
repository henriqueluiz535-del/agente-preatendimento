-- v2.7.15: mais de uma OAB por escritório no radar de Intimações.
-- A OAB principal continua em tenants.oab_numero / oab_uf. As outras (outro advogado do
-- escritório, ou a inscrição suplementar em outro estado) ficam em crm_oabs.
-- Cada publicação guarda em "oabs" todas as OABs do escritório que a encontraram ("12345/AL").
-- Pode rodar mais de uma vez sem problema.

create table if not exists crm_oabs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  numero text not null check (numero ~ '^[0-9]{2,8}$'),
  uf text not null check (uf ~ '^[A-Z]{2}$'),
  nome text,
  sincronizada_em timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, numero, uf)
);

-- Mesmo padrão das outras tabelas do CRM: RLS ligado, acesso só pelo servidor (service role).
alter table crm_oabs enable row level security;

alter table crm_intimacoes add column if not exists oabs text[];

-- As publicações que já existem são todas da OAB principal de cada escritório.
update crm_intimacoes i
   set oabs = array[regexp_replace(t.oab_numero, '\D', '', 'g') || '/' || upper(t.oab_uf)]
  from tenants t
 where t.id = i.tenant_id
   and i.oabs is null
   and regexp_replace(t.oab_numero, '\D', '', 'g') ~ '^[0-9]{2,8}$'
   and upper(t.oab_uf) ~ '^[A-Z]{2}$';

-- "De quem é" a OAB principal (ex.: "Dr. Francisco"): aparece na etiqueta e no aviso do celular.
alter table tenants add column if not exists oab_nome text;
