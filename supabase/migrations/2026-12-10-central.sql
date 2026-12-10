-- ============================================================
-- Migração: Central HENRIQUECER (cockpit da agência no painel)
--   - push do time da agência (reunião/venda/marco de qualquer cliente)
--   - meta anual do honorariômetro
--   - visões de radar: pendências de resposta e último acesso ao CRM
-- Rode este SQL no editor do Supabase.
-- ============================================================

-- Aparelhos do time HENRIQUECER inscritos pra receber push da operação
create table if not exists agencia_push_subs (
  id         uuid primary key default gen_random_uuid(),
  email      text default '',
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  prefs      jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Configuração da Central (meta anual do honorariômetro)
create table if not exists central_config (
  id       int primary key default 1,
  ano      int not null default 2027,
  meta_ano numeric not null default 0
);
insert into central_config (id) values (1) on conflict (id) do nothing;

-- Radar: conversas ativas cuja ÚLTIMA mensagem é do lead há mais de 1 hora
create or replace view vw_pendencias as
select c.id as conversation_id, c.tenant_id, c.contato, m.created_at as desde
from conversations c
join lateral (
  select role, created_at
  from messages
  where conversation_id = c.id
  order by created_at desc
  limit 1
) m on true
where c.status = 'ativo'
  and m.role = 'user'
  and m.created_at < now() - interval '1 hour';

-- Radar: último acesso de cada escritório ao CRM
-- (sessões valem 30 dias, então o login foi expira_em - 30 dias)
create or replace view vw_crm_ultimo_acesso as
select u.tenant_id, max(s.expira_em) - interval '30 days' as ultimo_acesso
from crm_sessoes s
join crm_usuarios u on u.id = s.usuario_id
group by u.tenant_id;
