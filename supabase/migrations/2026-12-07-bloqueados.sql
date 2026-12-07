-- ============================================================
-- Migração: registro de contatos barrados pelo modo "só anúncios"
-- Antes isso só ia pro log do servidor (invisível). Agora fica
-- guardado: quem foi barrado, quando e O QUE escreveu — pra revisar,
-- resgatar e ajustar as frases do filtro.
-- Rode este SQL no editor do Supabase.
-- ============================================================
create table if not exists bloqueados_anuncio (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  contato    text not null,
  texto      text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_bloq_tenant on bloqueados_anuncio(tenant_id, created_at desc);
