-- v2.8: Marcas no INPI
-- O escritório cadastra os processos de marca que acompanha (e, se quiser, o nome
-- do procurador como aparece na revista). Toda semana o sistema lê a Revista da
-- Propriedade Industrial e guarda aqui os despachos que interessam.
-- Pode rodar mais de uma vez sem problema.

create table if not exists crm_inpi_marcas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  tipo text not null check (tipo in ('processo', 'procurador')),
  valor text not null,          -- número do processo (9 dígitos) ou nome do procurador normalizado
  rotulo text,                  -- apelido do processo, ou o nome do procurador como foi digitado
  criado_por text,
  verificado_ate integer,       -- número da última revista já conferida (vazio = ainda não conferido)
  created_at timestamptz not null default now(),
  unique (tenant_id, tipo, valor)
);

create table if not exists crm_inpi_publicacoes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  processo text not null,
  revista integer not null,
  seq integer not null default 0,   -- posição do despacho dentro do processo, naquela revista
  data date,
  codigo text,
  despacho text,
  texto text,
  marca text,
  apresentacao text,
  titular text,
  procurador text,
  classes text,
  via text not null default 'processo' check (via in ('processo', 'procurador')),
  lida boolean not null default false,
  tratada boolean not null default false,
  tratada_em timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, processo, revista, seq)
);

create index if not exists idx_inpi_pub_tenant
  on crm_inpi_publicacoes (tenant_id, revista desc, created_at desc);
create index if not exists idx_inpi_pub_pendentes
  on crm_inpi_publicacoes (tenant_id) where tratada = false;

-- Mesmo padrão das outras tabelas do CRM: RLS ligado, acesso só pelo servidor.
alter table crm_inpi_marcas enable row level security;
alter table crm_inpi_publicacoes enable row level security;
