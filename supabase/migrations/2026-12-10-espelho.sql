-- ============================================================
-- Migração: CRM v1.9 — caixa completa ("Outros")
-- Conversas do WhatsApp fora do funil da Júria (contatos do dia a dia,
-- barrados pelo filtro, conversas iniciadas pelo advogado) passam a ser
-- espelhadas no CRM, numa aba própria — sem virar lead e sem IA.
-- Rode este SQL no editor do Supabase.
-- ============================================================
alter table conversations add column if not exists espelho boolean not null default false;
alter table conversations add column if not exists updated_at timestamptz not null default now();
create index if not exists idx_conv_espelho on conversations(tenant_id, espelho, updated_at desc);
