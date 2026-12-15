-- ============================================================
-- Migração (CRM): Asaas + WhatsApp de avisos e cobrança + régua de lembretes
-- Rode este SQL no editor do Supabase. Pode rodar mais de uma vez.
-- O sistema funciona antes dela (só sem esses recursos).
-- ============================================================

-- 1) Conexão do escritório com o Asaas (uma linha por escritório).
--    A chave da API fica CIFRADA (AES-256-GCM) — nunca em texto puro.
create table if not exists crm_asaas_config (
  tenant_id          uuid primary key references tenants(id) on delete cascade,
  chave_cifrada      text,                 -- chave da API do Asaas, cifrada
  chave_final        text,                 -- 4 últimos caracteres, só pra mostrar "•••• abcd"
  ambiente           text check (ambiente in ('producao', 'sandbox')),
  conta_nome         text,                 -- nome da conta, pra confirmar na tela
  webhook_id         text,                 -- id do webhook criado no Asaas
  webhook_token      text,                 -- token do webhook, cifrado
  conectado_em       timestamptz,
  conectado_por      text,
  desligar_notif     boolean not null default false, -- desliga os avisos pagos do próprio Asaas
  instancia_avisos   text unique,          -- 2º número (WhatsApp de avisos e cobrança)
  usar_principal     boolean not null default false, -- mandar pelo número principal (por conta do escritório)
  regua              jsonb not null default '{}'::jsonb,
  ultimo_erro        text,
  ultimo_webhook_em  timestamptz,
  updated_at         timestamptz not null default now()
);
alter table crm_asaas_config enable row level security;

-- 2) Parcelas: vínculo com a cobrança do Asaas
alter table crm_parcelas
  add column if not exists asaas_id            text,
  add column if not exists asaas_url           text,
  add column if not exists asaas_status        text,
  add column if not exists asaas_cliente_id    text,
  add column if not exists asaas_cliente_nome  text,
  add column if not exists origem              text not null default 'crm',
  add column if not exists forma               text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'crm_parcelas_origem_chk') then
    alter table crm_parcelas add constraint crm_parcelas_origem_chk check (origem in ('crm', 'asaas'));
  end if;
end $$;
-- a mesma cobrança do Asaas nunca vira duas parcelas no mesmo escritório
create unique index if not exists uq_crm_parc_asaas
  on crm_parcelas (tenant_id, asaas_id) where asaas_id is not null;

-- 3) Cliente: CPF/CNPJ (o Asaas exige) e o id dele no Asaas
alter table leads
  add column if not exists cpf_cnpj          text,
  add column if not exists asaas_cliente_id  text;
create index if not exists idx_leads_asaas_cliente
  on leads (tenant_id, asaas_cliente_id) where asaas_cliente_id is not null;
create index if not exists idx_leads_cpf
  on leads (tenant_id, cpf_cnpj) where cpf_cnpj is not null;

-- 4) Lembretes enviados (histórico por parcela; único por etapa = nunca repete)
create table if not exists crm_cobranca_avisos (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  parcela_id  uuid not null references crm_parcelas(id) on delete cascade,
  etapa       text not null,              -- a5 | a1 | d0 | p1 | p5
  status      text not null default 'enviado' check (status in ('enviado', 'falhou', 'pulado')),
  canal       text,                       -- avisos | principal
  texto       text,
  erro        text,
  created_at  timestamptz not null default now(),
  unique (parcela_id, etapa)
);
alter table crm_cobranca_avisos enable row level security;
create index if not exists idx_cob_avisos_tenant on crm_cobranca_avisos (tenant_id, created_at desc);

-- 5) Conversas: o que veio/saiu pelo WhatsApp de avisos
alter table messages      add column if not exists canal text;        -- null = número principal | 'avisos'
alter table conversations add column if not exists cobranca_em timestamptz;

select 'ok — Asaas, WhatsApp de avisos e régua de lembretes prontos' as resultado;
