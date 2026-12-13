-- v2.8: auditoria de custo da IA.
-- Cada resposta/follow-up gerado pela IA vira uma linha aqui (tokens, modelo,
-- se caiu no reserva). Sobrevive a reinícios do container — os logs não.
-- Rodar no Supabase: SQL Editor → New query → colar → Run. Pode rodar antes
-- ou depois do deploy: sem a tabela, a Júria só deixa de gravar (nada quebra).

create table if not exists uso_ia (
  id          bigserial primary key,
  criado_em   timestamptz not null default now(),
  tenant_id   uuid,
  instancia   text,
  conversa_id uuid,
  tipo        text not null,          -- resposta | followup | falha_envio
  provedor    text,
  modelo      text,
  chamadas    int not null default 0,
  entrada     int not null default 0,
  cache       int not null default 0,
  saida       int not null default 0,
  raciocinio  int not null default 0,
  reserva     boolean not null default false,  -- Claude cobriu o Gemini
  ok          boolean not null default true
);
create index if not exists idx_uso_ia_criado on uso_ia (criado_em);
create index if not exists idx_uso_ia_conversa on uso_ia (conversa_id, criado_em);
alter table uso_ia enable row level security;  -- só a Júria (service role) acessa

-- Agregado por dia/escritório/tipo/modelo (fuso de Brasília).
create or replace function auditoria_uso(desde timestamptz)
returns table (dia date, instancia text, tipo text, provedor text, modelo text,
  reserva boolean, ok boolean, eventos bigint, chamadas bigint, entrada bigint,
  cache bigint, saida bigint, raciocinio bigint)
language sql stable as $$
  select (criado_em at time zone 'America/Sao_Paulo')::date, instancia, tipo,
    provedor, modelo, reserva, ok, count(*), sum(chamadas), sum(entrada),
    sum(cache), sum(saida), sum(raciocinio)
  from uso_ia where criado_em >= desde
  group by 1, 2, 3, 4, 5, 6, 7
$$;

-- Conversas que mais consumiram (caça a loops).
create or replace function auditoria_conversas(desde timestamptz, limite int default 15)
returns table (conversa_id uuid, instancia text, eventos bigint, followups bigint,
  falhas bigint, tokens bigint, primeiro timestamptz, ultimo timestamptz)
language sql stable as $$
  select conversa_id, max(instancia), count(*),
    count(*) filter (where tipo = 'followup'), count(*) filter (where not ok),
    sum(entrada + saida + raciocinio), min(criado_em), max(criado_em)
  from uso_ia where criado_em >= desde and conversa_id is not null
  group by conversa_id order by 3 desc limit limite
$$;

revoke all on function auditoria_uso(timestamptz) from public, anon, authenticated;
revoke all on function auditoria_conversas(timestamptz, int) from public, anon, authenticated;
