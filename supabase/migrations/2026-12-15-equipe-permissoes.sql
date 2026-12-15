-- ============================================================
-- Migração: Equipe do escritório (papéis e permissões) + dados do escritório
-- Contas que já existem viram "admin" (continuam com acesso total).
-- Rode no editor do Supabase. Pode rodar mais de uma vez.
-- ============================================================

alter table crm_usuarios add column if not exists papel text not null default 'admin';
alter table crm_usuarios add column if not exists acesso_financeiro text not null default 'padrao';
alter table crm_usuarios add column if not exists ativo boolean not null default true;
alter table crm_usuarios add column if not exists telefone text;
-- acesso por área: {"casos":"ve","financeiro":"nao",…}; o que faltar segue o papel
alter table crm_usuarios add column if not exists permissoes jsonb not null default '{}'::jsonb;

do $$ begin
  alter table crm_usuarios add constraint crm_usuarios_papel_ck
    check (papel in ('admin','advogado','estagiario','comercial','financeiro','secretaria'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table crm_usuarios add constraint crm_usuarios_fin_ck
    check (acesso_financeiro in ('padrao','nao','ve','edita'));
exception when duplicate_object then null; end $$;

-- vagas do plano (pessoas ativas por escritório)
alter table tenants add column if not exists limite_usuarios int not null default 20;

-- dados do escritório (contratos, cobranças, assinatura)
alter table tenants add column if not exists documento text;        -- CPF ou CNPJ (só dígitos)
alter table tenants add column if not exists endereco text;
alter table tenants add column if not exists email_contato text;
alter table tenants add column if not exists telefone_contato text;

-- comentários guardam quem escreveu (cada um apaga só o próprio; admin apaga qualquer um)
alter table crm_comentarios add column if not exists autor_id uuid;

select 'ok 3 de 4 — equipe e permissões prontas' as resultado;
