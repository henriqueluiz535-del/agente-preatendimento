-- ============================================================
-- Migração: CRM v2.2 — caixa de sugestões dos escritórios
-- (aba Sugerir no CRM + gestão no painel da agência)
-- Rode este SQL no editor do Supabase.
-- ============================================================
create table if not exists crm_sugestoes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid,
  autor text,
  tipo text not null default 'outro',
  texto text not null,
  status text not null default 'recebida', -- recebida | em_analise | feita | descartada
  resposta text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_sugestoes_tenant on crm_sugestoes(tenant_id, created_at desc);
