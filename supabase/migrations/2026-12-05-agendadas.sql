-- ============================================================
-- Migração: CRM v1.7 — mensagens agendadas
-- Rode este SQL no editor do Supabase.
-- ============================================================

-- Mensagem escrita pelo advogado no CRM para sair em data/hora marcada.
-- O servidor verifica a cada minuto e envia pelo WhatsApp do escritório
-- como envio manual (a Júria pausa 24h na conversa ao disparar).
create table if not exists crm_agendadas (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references tenants(id) on delete cascade,
  lead_id         uuid references leads(id) on delete cascade,
  conversation_id uuid references conversations(id) on delete cascade,
  contato         text not null,
  texto           text not null,
  enviar_em       timestamptz not null,
  status          text not null default 'pendente', -- pendente | enviada | cancelada | erro
  enviado_em      timestamptz,
  criado_por      text default '',
  created_at      timestamptz not null default now()
);
create index if not exists idx_crm_agendadas_pend on crm_agendadas(status, enviar_em);
create index if not exists idx_crm_agendadas_lead on crm_agendadas(tenant_id, lead_id, status);
