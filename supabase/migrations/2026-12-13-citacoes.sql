-- v2.6.6: responder mensagens específicas (citação estilo WhatsApp)
-- Snapshot do trecho citado gravado na própria mensagem — simples e
-- suficiente pra renderizar o bloquinho de citação na bolha.
-- Colunas opcionais: nada quebra se rodar antes ou depois do deploy.

alter table messages add column if not exists quote_texto text;
alter table messages add column if not exists quote_role text;
