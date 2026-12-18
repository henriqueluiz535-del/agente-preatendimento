-- ============================================================
-- Migração: anexo em comentário de demanda
-- Cada comentário pode levar até 3 arquivos (PDF, imagem, Word
-- ou Excel). O arquivo fica no bucket privado "anexos"; aqui
-- fica só a lista (caminho, nome, tipo e tamanho).
-- Rode no editor do Supabase. Pode rodar mais de uma vez.
-- ============================================================
alter table crm_comentarios add column if not exists anexos jsonb;
