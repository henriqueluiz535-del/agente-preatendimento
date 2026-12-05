-- ============================================================
-- Migração: CRM v1.8 — notificações push + financeiro (parcelas)
-- Rode este SQL no editor do Supabase.
-- ============================================================

-- Chaves VAPID do Web Push (geradas sozinhas pelo servidor na 1ª vez)
create table if not exists crm_push_keys (
  id          int primary key default 1,
  public_key  text not null,
  private_key text not null,
  created_at  timestamptz not null default now()
);

-- Aparelhos inscritos pra receber notificações (1 linha por aparelho)
create table if not exists crm_push_subs (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  email      text default '',
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  prefs      jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_crm_push_tenant on crm_push_subs(tenant_id);

-- Financeiro: parcelas de honorários (pago | pendente; atrasado = pendente vencida)
create table if not exists crm_parcelas (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references tenants(id) on delete cascade,
  lead_id       uuid references leads(id) on delete set null,
  descricao     text not null default '',
  valor         numeric not null default 0,
  vencimento    date not null,
  status        text not null default 'pendente', -- pendente | pago
  pago_em       timestamptz,
  notificado_em date,
  created_at    timestamptz not null default now()
);
create index if not exists idx_crm_parc_tenant on crm_parcelas(tenant_id, status, vencimento);

-- Lembrete de reunião (30 min antes) — marca pra não repetir
alter table crm_eventos add column if not exists lembrete_enviado boolean not null default false;
