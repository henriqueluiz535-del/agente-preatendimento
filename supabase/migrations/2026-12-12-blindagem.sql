-- ============================================================
-- Migração: BLINDAGEM do banco (auditoria de segurança v2.2)
-- Versão tolerante: cria o que faltar e só liga RLS no que existir.
-- Seguro rodar em produção: a Júria usa a service_role key,
-- que NÃO é afetada pelo RLS. Pode rodar mais de uma vez.
-- ============================================================

-- ------------------------------------------------------------
-- 0) Conserto: a migração v1.7 (mensagens agendadas) nunca rodou
--    neste banco — o recurso "agendar mensagem 🕐" estava quebrado.
-- ------------------------------------------------------------
create table if not exists crm_agendadas (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references tenants(id) on delete cascade,
  lead_id         uuid references leads(id) on delete cascade,
  conversation_id uuid references conversations(id) on delete cascade,
  contato         text not null,
  texto           text not null,
  enviar_em       timestamptz not null,
  status          text not null default 'pendente', -- pendente | enviada | cancelada | erro
  enviado_em      timestamptz,
  criado_por      text default '',
  created_at      timestamptz not null default now()
);
create index if not exists idx_crm_agendadas_pend on crm_agendadas(status, enviar_em);
create index if not exists idx_crm_agendadas_lead on crm_agendadas(tenant_id, lead_id, status);

-- ------------------------------------------------------------
-- 1) RLS em TODAS as tabelas que existirem (sem policies = nega tudo
--    pra chave pública; o backend com service_role segue normal).
-- ------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'tenants','conversations','messages','leads',
    'crm_usuarios','crm_sessoes','crm_origens','crm_eventos','crm_fechamentos',
    'admin_usuarios','crm_demandas','crm_comentarios','crm_agendadas',
    'crm_push_keys','crm_push_subs','crm_parcelas','bloqueados_anuncio',
    'agencia_push_subs','central_config','crm_respostas_rapidas',
    'crm_fixadas','crm_sugestoes','criativo_apelidos'
  ] loop
    if to_regclass('public.'||t) is not null then
      execute format('alter table %I enable row level security', t);
    end if;
  end loop;
end $$;

-- Views da Central rodam com os direitos de quem consulta (se existirem)
do $$
begin
  if to_regclass('public.vw_pendencias') is not null then
    execute 'alter view vw_pendencias set (security_invoker = true)';
  end if;
  if to_regclass('public.vw_crm_ultimo_acesso') is not null then
    execute 'alter view vw_crm_ultimo_acesso set (security_invoker = true)';
  end if;
end $$;

-- ------------------------------------------------------------
-- 2) Integridade: um lead só pode ter UM fechamento
-- ------------------------------------------------------------
create unique index if not exists uq_fechamento_lead on crm_fechamentos(lead_id);

-- ------------------------------------------------------------
-- 3) Desempenho: índices dos caminhos mais quentes
-- ------------------------------------------------------------
create index if not exists idx_conv_tenant_upd on conversations(tenant_id, updated_at desc);
create index if not exists idx_messages_conv_desc on messages(conversation_id, created_at desc);
create index if not exists idx_sessoes_usuario on crm_sessoes(usuario_id);
create index if not exists idx_leads_tenant_upd on leads(tenant_id, updated_at desc);

-- ------------------------------------------------------------
-- 4) Higiene: sessões expiradas fora
-- ------------------------------------------------------------
delete from crm_sessoes where expira_em < now();

-- ------------------------------------------------------------
-- 5) Relatório: o que ficou com RLS ligado (confira a lista)
-- ------------------------------------------------------------
select tablename, rowsecurity as rls_ligado
from pg_tables where schemaname = 'public' order by tablename;
