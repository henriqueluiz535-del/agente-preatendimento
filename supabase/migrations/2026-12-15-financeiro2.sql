-- ============================================================
-- Migração: Financeiro 2.0 do CRM
-- Despesas e receitas avulsas, categorias próprias e recorrência
-- (conta que se lança sozinha todo mês). As parcelas de honorários
-- continuam em crm_parcelas — o relatório junta as duas fontes.
-- Rode no editor do Supabase. Pode rodar mais de uma vez.
-- ============================================================

create table if not exists crm_lancamentos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  tipo text not null check (tipo in ('despesa', 'receita')),
  descricao text not null,
  contraparte text,                       -- fornecedor (despesa) ou pagador (receita)
  lead_id uuid references leads(id) on delete set null,
  categoria text,
  forma text,                             -- pix, boleto, cartao, dinheiro, transferencia…
  valor numeric(14,2) not null check (valor > 0),
  vencimento date not null,
  status text not null default 'pendente' check (status in ('pendente', 'pago', 'cancelado')),
  pago_em date,
  serie_id uuid,                          -- parcelado ou recorrente: agrupa os meses
  parcela_n int,
  parcelas_total int,
  recorrente boolean not null default false,
  observacao text,
  criado_por text,
  created_at timestamptz not null default now()
);
create index if not exists idx_lanc_tenant_venc on crm_lancamentos (tenant_id, vencimento);
create index if not exists idx_lanc_tenant_status on crm_lancamentos (tenant_id, status);
create index if not exists idx_lanc_serie on crm_lancamentos (serie_id) where serie_id is not null;
-- um lançamento por mês em cada série (a conta fixa nunca duplica o mês)
create unique index if not exists uq_lanc_serie_venc on crm_lancamentos (serie_id, vencimento);
alter table crm_lancamentos enable row level security;

create table if not exists crm_fin_categorias (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  tipo text not null check (tipo in ('despesa', 'receita')),
  nome text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists uq_fin_cat on crm_fin_categorias (tenant_id, tipo, lower(nome));
alter table crm_fin_categorias enable row level security;

-- Recorrência: o modelo da conta + o próximo vencimento a lançar.
-- O servidor mantém sempre 12 meses lançados à frente.
create table if not exists crm_recorrencias (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  modelo jsonb not null,
  dia int not null check (dia between 1 and 31),
  proximo date not null,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_rec_ativas on crm_recorrencias (ativo, proximo) where ativo;
alter table crm_recorrencias enable row level security;

select 'ok 2 de 4 — financeiro 2.0 pronto' as resultado;
