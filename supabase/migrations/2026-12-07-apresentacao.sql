-- ============================================================
-- Migração: como a Júria se apresenta
--   'advogado'  (padrão) -> "assistente de Dr. Fulano"
--   'escritorio'         -> "assistente do escritório X Advogados";
--                           o advogado só é citado no encaminhamento
-- Rode este SQL no editor do Supabase.
-- ============================================================
alter table tenants add column if not exists apresentacao text not null default 'advogado';
