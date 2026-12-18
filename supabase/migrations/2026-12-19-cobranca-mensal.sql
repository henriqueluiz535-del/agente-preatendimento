-- ============================================================
-- Migração: cobrança mensal (mensalidade / taxa de manutenção)
-- O escritório cadastra um valor que se repete todo mês para um
-- cliente, com ou sem data para terminar. O servidor lança a
-- parcela de cada mês em Honorários alguns dias antes do
-- vencimento e, se o escritório pediu, gera a cobrança no Asaas.
-- Rode no editor do Supabase. Pode rodar mais de uma vez.
-- ============================================================

create table if not exists crm_mensalidades (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  descricao text not null,
  valor numeric(14,2) not null check (valor > 0),
  dia int not null check (dia between 1 and 31),
  proximo date not null,                  -- vencimento da próxima parcela a lançar
  fim date,                               -- último vencimento (vazio = até o escritório encerrar)
  ativo boolean not null default true,
  cobrar_asaas boolean not null default false,
  forma text check (forma is null or forma in ('BOLETO', 'PIX')),  -- BOLETO (Pix ou boleto) | PIX
  ultimo_aviso text,                      -- por que a cobrança do mês não saiu sozinha (ex.: falta o CPF)
  criado_por text,
  encerrada_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_mens_tenant on crm_mensalidades (tenant_id, ativo);
create index if not exists idx_mens_ativas on crm_mensalidades (proximo) where ativo;
alter table crm_mensalidades enable row level security;

-- a parcela sabe de qual cobrança mensal veio e a que mês se refere. O mês de referência nunca muda
-- (o vencimento pode ser adiado depois), e é ele que garante uma parcela só por mês em cada cobrança.
alter table crm_parcelas add column if not exists mensalidade_id uuid references crm_mensalidades(id) on delete set null;
alter table crm_parcelas add column if not exists mensalidade_ref date;
drop index if exists uq_parc_mensalidade_venc;
create unique index if not exists uq_parc_mensalidade_ref on crm_parcelas (mensalidade_id, mensalidade_ref) where mensalidade_id is not null;
