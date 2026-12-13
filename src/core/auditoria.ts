// ============================================================
// Auditoria de custo da IA.
// - registrarUso(): grava cada geração na tabela uso_ia (sem travar o fluxo).
// - relatorioAuditoria(): consolida custo por dia/escritório, caça loops,
//   conta quantas vezes o Claude cobriu o Gemini e confere quais WhatsApps
//   de escritórios ativos estão desconectados.
// Exposto em GET /admin/auditoria (chave só-leitura AUDITORIA_API_KEY).
// ============================================================
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { config } from '../config.js';
import { listTenants } from '../db/repositories.js';
import { connectionState } from '../evolution/client.js';

export interface UsoIA {
  tenant_id?: string | null;
  instancia?: string | null;
  conversa_id?: string | null;
  tipo: 'resposta' | 'followup' | 'falha_envio';
  provedor?: string;
  modelo?: string;
  chamadas?: number;
  entrada?: number;
  cache?: number;
  saida?: number;
  raciocinio?: number;
  reserva?: boolean;
  ok?: boolean;
}

// Cópia em memória (desde o último reinício) — vale mesmo sem a tabela.
const memoria: (UsoIA & { criado_em: string })[] = [];
const MAX_MEMORIA = 20_000;
let avisouTabela = false;

export function registrarUso(u: UsoIA): void {
  memoria.push({ ...u, criado_em: new Date().toISOString() });
  if (memoria.length > MAX_MEMORIA) memoria.splice(0, memoria.length - MAX_MEMORIA);
  db.from('uso_ia')
    .insert(u)
    .then(({ error }) => {
      if (error && !avisouTabela) {
        avisouTabela = true;
        logger.warn({ err: error.message }, 'Auditoria: tabela uso_ia indisponível (rodar migração 2026-12-13-uso-ia.sql)');
      }
    });
}

// Preço por milhão de tokens em US$ [entrada, entrada em cache, saída].
// Raciocínio é cobrado como saída. Prefixo mais longo vence.
function precoUSD(modelo: string, dia: string): [number, number, number] | null {
  const m = modelo.toLowerCase();
  if (m.startsWith('gemini-3.8-flash')) return dia < '2027-01-01' ? [0.75, 0.075, 3.75] : [1.5, 0.15, 7.5];
  if (m.startsWith('gemini-3.5-flash-lite')) return [0.3, 0.03, 2.5];
  if (m.startsWith('gemini-3.1-flash-lite')) return [0.25, 0.025, 1.5];
  if (m.startsWith('claude-haiku-4-5')) return [1, 0.1, 5];
  if (m.startsWith('claude-sonnet-4-5')) return [3, 0.3, 15];
  return null;
}

function custoBRL(modelo: string | null, dia: string, entrada: number, cache: number, saida: number, raciocinio: number): number | null {
  const p = modelo ? precoUSD(modelo, dia) : null;
  if (!p) return null;
  const usd = ((entrada - cache) * p[0] + cache * p[1] + (saida + raciocinio) * p[2]) / 1e6;
  return usd * config.auditoria.cotacaoDolar;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function relatorioAuditoria(dias: number) {
  const desde = new Date(Date.now() - dias * 86_400_000);
  const alertas: string[] = [];

  // 1) Agregados do banco (ou da memória, se a tabela não existir).
  let linhas: any[] = [];
  let fonte = 'banco';
  const { data, error } = await db.rpc('auditoria_uso', { desde: desde.toISOString() });
  if (error) {
    fonte = 'memoria (desde o último reinício — rode a migração uso_ia)';
    const mapa = new Map<string, any>();
    for (const u of memoria.filter((x) => x.criado_em >= desde.toISOString())) {
      const dia = new Date(new Date(u.criado_em).getTime() - 3 * 3600_000).toISOString().slice(0, 10);
      const k = [dia, u.instancia, u.tipo, u.provedor, u.modelo, !!u.reserva, u.ok !== false].join('|');
      const l = mapa.get(k) ?? { dia, instancia: u.instancia, tipo: u.tipo, provedor: u.provedor, modelo: u.modelo,
        reserva: !!u.reserva, ok: u.ok !== false, eventos: 0, chamadas: 0, entrada: 0, cache: 0, saida: 0, raciocinio: 0 };
      l.eventos++; l.chamadas += u.chamadas ?? 0; l.entrada += u.entrada ?? 0; l.cache += u.cache ?? 0;
      l.saida += u.saida ?? 0; l.raciocinio += u.raciocinio ?? 0;
      mapa.set(k, l);
    }
    linhas = [...mapa.values()];
  } else linhas = data ?? [];

  const porDia: Record<string, any> = {};
  const porEscritorio: Record<string, any> = {};
  const porModelo: Record<string, any> = {};
  let total = 0, reservas = 0, falhasEnvio = 0, semPreco = new Set<string>();
  for (const l of linhas) {
    const dia = String(l.dia);
    const n = (k: string) => Number(l[k] ?? 0);
    const custo = custoBRL(l.modelo, dia, n('entrada'), n('cache'), n('saida'), n('raciocinio'));
    if (custo === null && l.modelo) semPreco.add(l.modelo);
    const c = custo ?? 0;
    total += c;
    if (l.reserva) reservas += n('eventos');
    if (l.tipo === 'falha_envio') falhasEnvio += n('eventos');
    const d = (porDia[dia] ??= { custo: 0, respostas: 0, followups: 0, falhas_envio: 0 });
    d.custo += c;
    if (l.tipo === 'resposta') d.respostas += n('eventos');
    if (l.tipo === 'followup') d.followups += n('eventos');
    if (l.tipo === 'falha_envio') d.falhas_envio += n('eventos');
    const e = (porEscritorio[l.instancia ?? '?'] ??= { custo: 0, respostas: 0, followups: 0, falhas_envio: 0 });
    e.custo += c;
    if (l.tipo === 'resposta') e.respostas += n('eventos');
    if (l.tipo === 'followup') e.followups += n('eventos');
    if (l.tipo === 'falha_envio') e.falhas_envio += n('eventos');
    if (!l.modelo) continue;
    const mo = (porModelo[l.modelo] ??= { custo: 0, eventos: 0, tokens_por_evento: 0, _tok: 0 });
    mo.custo += c; mo.eventos += n('eventos'); mo._tok += n('entrada') + n('saida') + n('raciocinio');
  }
  for (const o of [...Object.values(porDia), ...Object.values(porEscritorio)]) o.custo = r2(o.custo);
  for (const o of Object.values(porModelo)) { o.custo = r2(o.custo); o.tokens_por_evento = o.eventos ? Math.round(o._tok / o.eventos) : 0; delete o._tok; }

  // 2) Conversas que mais gastaram — loop = muitos eventos no período.
  let conversas: any[] = [];
  const rc = await db.rpc('auditoria_conversas', { desde: desde.toISOString(), limite: 15 });
  if (!rc.error) conversas = rc.data ?? [];
  for (const c of conversas) {
    if (Number(c.falhas) >= 3) alertas.push(`Conversa ${c.conversa_id} (${c.instancia}) teve ${c.falhas} falhas — possível loop.`);
    if (Number(c.followups) > 5 * Math.max(1, dias)) alertas.push(`Conversa ${c.conversa_id} (${c.instancia}) recebeu ${c.followups} follow-ups em ${dias} dia(s).`);
  }

  // 3) Escritórios ativos com WhatsApp desconectado (pagando sem atender).
  const desconectados: string[] = [];
  try {
    const tenants = (await listTenants()).filter((t: any) => t.ativo && t.modo_atendimento !== 'somente_crm');
    for (const t of tenants) {
      try {
        const st = await connectionState(t.evolution_instance);
        if ((st?.instance?.state ?? st?.state) !== 'open') desconectados.push(`${t.nome_escritorio} (${t.evolution_instance})`);
      } catch { desconectados.push(`${t.nome_escritorio} (${t.evolution_instance}) — sem resposta da Evolution`); }
    }
  } catch (err) { alertas.push(`Não consegui listar escritórios: ${String((err as any)?.message ?? err).slice(0, 120)}`); }
  if (desconectados.length) alertas.push(`${desconectados.length} escritório(s) ativo(s) com WhatsApp desconectado.`);

  const diasComDado = Math.max(1, Object.keys(porDia).length);
  if (reservas > 0) alertas.push(`Claude cobriu o Gemini ${reservas} vez(es) — ver logs "IA principal falhou".`);
  if (falhasEnvio > 0) alertas.push(`${falhasEnvio} falha(s) de envio de follow-up.`);
  if (semPreco.size) alertas.push(`Modelo(s) sem preço na tabela: ${[...semPreco].join(', ')} — custo não somado.`);

  return {
    gerado_em: new Date().toISOString(),
    periodo_dias: dias,
    fonte,
    config: {
      ia_principal: config.llm.provider,
      modelo_gemini: config.gemini.model,
      raciocinio: config.gemini.thinking,
      modo: config.gemini.modo,
      reserva_claude: config.llm.fallback,
      modelo_claude: config.anthropic.model,
      cotacao_dolar: config.auditoria.cotacaoDolar,
    },
    custo_total_brl: r2(total),
    projecao_mes_brl: r2((total / diasComDado) * 30),
    alertas,
    por_dia: porDia,
    por_escritorio: porEscritorio,
    por_modelo: porModelo,
    conversas_mais_caras: conversas,
    whatsapp_desconectados: desconectados,
  };
}
