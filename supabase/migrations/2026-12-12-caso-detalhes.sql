-- ============================================================
-- v2.6.1 — Detalhes do caso: responsável, valor da causa e
--           nº do protocolo/requerimento (útil no previdenciário,
--           quando o caso ainda é administrativo no INSS)
-- Rode no SQL Editor do Supabase. Seguro rodar mais de uma vez.
-- ============================================================

alter table crm_casos add column if not exists responsavel text;
alter table crm_casos add column if not exists valor_causa numeric;
alter table crm_casos add column if not exists protocolo text;

select 'ok — detalhes do caso prontos' as resultado;
