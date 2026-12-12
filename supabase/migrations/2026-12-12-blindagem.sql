-- ============================================================
-- Migração: BLINDAGEM do banco (auditoria de segurança v2.2)
-- Rode este SQL no editor do Supabase. Seguro rodar em produção:
-- a Júria usa a service_role key, que NÃO é afetada pelo RLS.
-- ============================================================

-- ------------------------------------------------------------
-- 1) RLS ligado em TODAS as tabelas (sem policies = nega tudo).
--    Hoje as tabelas estão SEM RLS: qualquer pessoa que obtenha a
--    anon key do projeto (que o Supabase trata como "publicável")
--    leria o banco inteiro pela API REST. Com RLS ligado e nenhuma
--    policy criada, a anon key não lê nem escreve NADA, e o backend
--    (service_role) continua funcionando exatamente igual.
-- ------------------------------------------------------------
alter table tenants                enable row level security;
alter table conversations         enable row level security;
alter table messages              enable row level security;
alter table leads                 enable row level security;
alter table crm_usuarios          enable row level security;
alter table crm_sessoes           enable row level security;
alter table crm_origens           enable row level security;
alter table crm_eventos           enable row level security;
alter table crm_fechamentos       enable row level security;
alter table admin_usuarios        enable row level security;
alter table crm_demandas          enable row level security;
alter table crm_comentarios       enable row level security;
alter table crm_agendadas         enable row level security;
alter table crm_push_keys         enable row level security;
alter table crm_push_subs         enable row level security;
alter table crm_parcelas          enable row level security;
alter table bloqueados_anuncio    enable row level security;
alter table agencia_push_subs     enable row level security;
alter table central_config        enable row level security;
alter table crm_respostas_rapidas enable row level security;
alter table crm_fixadas           enable row level security;
alter table crm_sugestoes         enable row level security;
alter table criativo_apelidos     enable row level security;

-- As views da Central passam a rodar com os direitos de quem consulta
-- (a service_role), e não do dono da view — fecha furo equivalente nas views.
alter view vw_pendencias        set (security_invoker = true);
alter view vw_crm_ultimo_acesso set (security_invoker = true);

-- ------------------------------------------------------------
-- 2) Integridade: um lead só pode ter UM fechamento (hoje dá pra
--    registrar dois e inflar o honorariômetro da Central).
--    Se este comando falhar, já existem duplicados — me avise que
--    eu te passo o SQL de limpeza antes.
-- ------------------------------------------------------------
create unique index if not exists uq_fechamento_lead on crm_fechamentos(lead_id);

-- ------------------------------------------------------------
-- 3) Desempenho: índices que faltavam pros caminhos mais quentes
-- ------------------------------------------------------------
-- prévias da lista de conversas (ordena por atividade por tenant)
create index if not exists idx_conv_tenant_upd on conversations(tenant_id, updated_at desc);
-- mensagens mais recentes por conversa (lista de prévias busca desc)
create index if not exists idx_messages_conv_desc on messages(conversation_id, created_at desc);
-- sessões: lookup por usuário (hoje só tem a PK do token)
create index if not exists idx_sessoes_usuario on crm_sessoes(usuario_id);
-- funil/lista do CRM ordena por updated_at
create index if not exists idx_leads_tenant_upd on leads(tenant_id, updated_at desc);

-- ------------------------------------------------------------
-- 4) Higiene: sessões expiradas não servem pra nada
-- ------------------------------------------------------------
delete from crm_sessoes where expira_em < now();
