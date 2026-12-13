-- ============================================================
-- Migração: tratamento de publicações (controle de prazos)
-- Nenhuma publicação sossega sem um "ok" humano: ou vira demanda
-- com prazo, ou alguém marca "ciente — sem prazo". O sistema
-- cobra as pendentes todo dia de manhã.
-- Rode este SQL no editor do Supabase.
-- ============================================================

alter table crm_intimacoes
  add column if not exists tratada boolean not null default false;
alter table crm_intimacoes
  add column if not exists tratada_em timestamptz;

create index if not exists idx_intimacoes_pendentes
  on crm_intimacoes (tenant_id, tratada) where tratada = false;
