-- Demandas com dono: quem passou, pra quem, quem vê, "feita" em duas etapas e histórico.
-- Pedido do Francisco: passo a tarefa pro João, só eu e ele vemos, ele marca feita,
-- sai do quadro dele e fica no meu até eu conferir; e depois consigo ver a linha do tempo
-- (dia que passei, dia que ele perguntou, dia que respondi, dia que ele fez).
-- Rodar DEPOIS de 2026-12-15-equipe-permissoes.sql. Pode rodar mais de uma vez.

alter table crm_demandas
  add column if not exists criado_por uuid references crm_usuarios(id) on delete set null,
  add column if not exists criado_por_nome text not null default '',
  add column if not exists envolvidos jsonb not null default '[]'::jsonb,
  add column if not exists visibilidade text not null default 'todos',
  add column if not exists grupo_id uuid,
  add column if not exists feita_em timestamptz,
  add column if not exists feita_por_nome text not null default '';

do $$ begin
  alter table crm_demandas add constraint crm_demandas_visibilidade_chk check (visibilidade in ('todos','envolvidos'));
exception when duplicate_object then null; end $$;

-- Linha do tempo da demanda (criada, passada, prazo mudou, feita, conferida, devolvida…)
create table if not exists crm_demanda_eventos (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  demanda_id  uuid not null references crm_demandas(id) on delete cascade,
  autor_id    uuid references crm_usuarios(id) on delete set null,
  autor_nome  text not null default '',
  tipo        text not null,
  texto       text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists idx_dem_eventos on crm_demanda_eventos (tenant_id, demanda_id, created_at);
alter table crm_demanda_eventos enable row level security;

-- Grupos de trabalho (ex.: "Superendividamento" = João + Fábia)
create table if not exists crm_grupos_equipe (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  nome        text not null,
  membros     jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists idx_grupos_equipe on crm_grupos_equipe (tenant_id);
alter table crm_grupos_equipe enable row level security;

select 'ok 4 de 4 — demandas com dono, histórico e grupos prontos' as resultado;
