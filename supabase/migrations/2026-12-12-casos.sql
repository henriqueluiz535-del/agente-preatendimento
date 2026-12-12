-- ============================================================
-- v2.5 — Aba Casos: a pasta viva do cliente fechado
-- Guarda o que a pasta tem além do que já existe no banco:
-- status do caso e número do processo (base do futuro radar
-- de movimentação via DataJud/CNJ, custo zero).
-- Rode no SQL Editor do Supabase. Seguro rodar mais de uma vez.
-- ============================================================

create table if not exists crm_casos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  status text not null default 'ativo' check (status in ('ativo','concluido','arquivado')),
  numero_processo text,
  notas text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id)
);
create index if not exists idx_casos_tenant on crm_casos (tenant_id, status);

alter table crm_casos enable row level security;

select 'ok — aba Casos pronta' as resultado;
