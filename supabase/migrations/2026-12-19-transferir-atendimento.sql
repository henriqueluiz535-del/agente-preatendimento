-- ============================================================
-- Migração: transferir o atendimento de um lead
-- A conversa de um lead pode ficar com UMA pessoa da equipe.
-- Enquanto estiver com ela, só essa pessoa e o administrador
-- abrem e respondem a conversa; os outros continuam vendo o
-- lead no funil, sem a conversa. Quem está com o atendimento
-- (ou o administrador) devolve pra equipe quando quiser.
-- Rode no editor do Supabase. Pode rodar mais de uma vez.
-- ============================================================
alter table leads add column if not exists atendente_id uuid references crm_usuarios(id) on delete set null;
alter table leads add column if not exists atendente_desde timestamptz;
alter table leads add column if not exists atendente_por text;
create index if not exists idx_leads_atendente on leads (tenant_id, atendente_id) where atendente_id is not null;
