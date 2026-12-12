-- ============================================================
-- v2.4 — Equipe conectada: menções @ nos comentários + canal
--         Suporte HENRIQUECER dentro do CRM
-- Rode no SQL Editor do Supabase. Seguro rodar mais de uma vez.
-- ============================================================

-- Avisos pro sininho do CRM (menções @nome em comentários)
create table if not exists crm_notificacoes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null references crm_usuarios(id) on delete cascade,
  tipo text not null default 'mencao',
  autor text,
  texto text not null,
  link_tipo text,          -- 'lead' | 'demanda'
  link_id uuid,
  lida boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notif_user on crm_notificacoes (user_id, lida, created_at desc);

-- Canal direto escritório ↔ HENRIQUECER (aba Suporte do CRM + aba Suporte do painel)
create table if not exists crm_suporte_mensagens (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  autor text not null check (autor in ('escritorio','henriquecer')),
  autor_nome text,
  texto text not null,
  lida_escritorio boolean not null default false,
  lida_suporte boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_sup_tenant on crm_suporte_mensagens (tenant_id, created_at desc);

-- Blindagem: RLS ligado (o servidor usa service_role, que passa; anon é barrado)
alter table crm_notificacoes enable row level security;
alter table crm_suporte_mensagens enable row level security;

select 'ok — menções e canal de suporte prontos' as resultado;
