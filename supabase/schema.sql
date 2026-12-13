-- ============================================================
-- Schema do Agente de Pré-atendimento (multi-tenant)
-- Rode este SQL no editor SQL do Supabase.
-- ============================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- tenants = cada advogado/escritório atendido pela sua agência
-- ------------------------------------------------------------
create table if not exists tenants (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),
  ativo                 boolean not null default true,

  nome_escritorio       text not null,
  nome_advogado         text not null,
  -- Nome da assistente virtual (a "personagem" que conversa com o lead).
  nome_assistente       text not null default 'Júria',
  -- Áreas de atuação (ex: {"previdenciario","trabalhista"}).
  -- Se vazio, o agente atende qualquer área.
  areas                 text[] not null default '{}',
  tom                   text not null default 'cordial, profissional e acolhedor',
  instrucoes_customizadas text default '',
  criterios_qualificacao  text default '',
  horario_atendimento     text default 'Segunda a sexta, das 9h às 18h',

  -- Número (com DDI+DDD, ex: 5511999998888) que recebe o aviso de lead qualificado.
  whatsapp_advogado     text,

  -- Nome da instância no Evolution API (1 instância = 1 WhatsApp = 1 tenant).
  evolution_instance    text unique not null
);

-- ------------------------------------------------------------
-- conversations = uma conversa com um lead (contato do WhatsApp)
-- ------------------------------------------------------------
create table if not exists conversations (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  contato      text not null,               -- JID/numero do lead
  nome_contato text,
  status       text not null default 'ativo', -- ativo | qualificado | encaminhado | encerrado | pausado
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- Follow-up automático (reengajamento de leads que pararam de responder)
  followups_enviados  int not null default 0,
  ultimo_contato_lead timestamptz not null default now(),
  ultimo_followup     timestamptz,

  -- Takeover humano: até quando a pausa vale (null = pausa sem prazo).
  -- Renovada a cada mensagem manual do advogado; expirou e o lead escreveu,
  -- a Júria reassume sozinha.
  pausado_ate         timestamptz,

  unique (tenant_id, contato)
);

-- ------------------------------------------------------------
-- messages = histórico de mensagens de cada conversa
-- ------------------------------------------------------------
create table if not exists messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  role            text not null,   -- 'user' (lead) | 'assistant' (IA)
  content         text not null,
  created_at      timestamptz not null default now()
);

create index if not exists idx_messages_conversation on messages(conversation_id, created_at);

-- ------------------------------------------------------------
-- leads = dados estruturados extraídos pela IA (a "ficha" da triagem)
-- ------------------------------------------------------------
create table if not exists leads (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null unique references conversations(id) on delete cascade,
  tenant_id       uuid not null references tenants(id) on delete cascade,
  nome            text,
  area_juridica   text,
  resumo_caso     text,
  urgencia        text,            -- baixa | media | alta
  qualificado     boolean not null default false,
  encaminhado     boolean not null default false,
  dados           jsonb not null default '{}',  -- campos extras da triagem
  updated_at      timestamptz not null default now()
);

create index if not exists idx_leads_tenant on leads(tenant_id, qualificado);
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
