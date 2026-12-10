-- ============================================================
-- Migração: CRM v1.9.2 — mídia nas mensagens rápidas
-- (imagem, vídeo, áudio e documento como resposta pronta)
-- Rode este SQL no editor do Supabase.
-- ============================================================
alter table crm_respostas_rapidas add column if not exists tipo text not null default 'texto';
alter table crm_respostas_rapidas add column if not exists arquivo_path text;
alter table crm_respostas_rapidas add column if not exists arquivo_mime text;
alter table crm_respostas_rapidas add column if not exists arquivo_nome text;
