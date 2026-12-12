-- ============================================================
-- v2.6 — Radar de processos (DataJud/CNJ, custo zero)
-- O advogado salva o número CNJ na pasta do caso; o servidor
-- consulta a API pública do CNJ 2x por dia e avisa quando o
-- processo se movimentar.
-- Rode no SQL Editor do Supabase. Seguro rodar mais de uma vez.
-- ============================================================

-- Histórico de movimentações por caso (vem do DataJud)
create table if not exists crm_processo_movs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  data timestamptz not null,
  codigo integer,
  nome text not null,
  complemento text,
  created_at timestamptz not null default now(),
  unique (lead_id, data, nome)
);
create index if not exists idx_movs_lead on crm_processo_movs (lead_id, data desc);

-- Estado do radar na pasta do caso
alter table crm_casos add column if not exists radar_status text;
alter table crm_casos add column if not exists radar_checado_em timestamptz;
alter table crm_casos add column if not exists radar_detalhe text;

alter table crm_processo_movs enable row level security;

select 'ok — radar de processos pronto' as resultado;
