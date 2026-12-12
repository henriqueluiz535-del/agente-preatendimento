-- v2.7: ticks de visualização (✓ enviada / ✓✓ entregue / ✓✓ azul lida)
-- Guarda o id da mensagem no WhatsApp e o status de entrega reportado
-- pela Evolution (MESSAGES_UPDATE). Colunas novas são opcionais: nada
-- quebra se esta migração rodar antes ou depois do deploy.

alter table messages add column if not exists wa_id text;
alter table messages add column if not exists entrega text
  check (entrega in ('enviada', 'entregue', 'lida'));

-- O webhook atualiza por wa_id a cada confirmação de entrega/leitura.
create index if not exists idx_messages_wa_id
  on messages (wa_id) where wa_id is not null;
