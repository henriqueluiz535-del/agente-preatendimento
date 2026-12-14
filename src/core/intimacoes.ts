// ---------------------------------------------------------------------------
// Radar de Intimações — DJEN (Diário de Justiça Eletrônico Nacional / CNJ)
//
// O escritório cadastra a OAB (número + UF) e o sistema consulta a API
// pública do Comunica (comunicaapi.pje.jus.br) 2x por dia. Comunicação nova
// vira registro em crm_intimacoes + push no celular. Da intimação o advogado
// cria demanda com prazo em 1 clique (no CRM).
//
// Atenção: a API é pública e sem chave, mas o CloudFront do CNJ bloqueia IPs
// de fora do Brasil — em produção (VPS no Brasil) funciona; em ambientes de
// desenvolvimento estrangeiros a chamada pode falhar com 403. O código trata
// qualquer falha como "tenta de novo no próximo ciclo".
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { enviarPushTenant } from './push.js';

const BASE = 'https://comunicaapi.pje.jus.br/api/v1/comunicacao';

export interface IntimacaoNormalizada {
  djen_id: string;
  data: string | null;
  tribunal: string | null;
  orgao: string | null;
  processo: string | null;
  classe: string | null;
  tipo: string | null;
  teor: string | null;
  link: string | null;
}

function campo(it: any, ...nomes: string[]): any {
  for (const n of nomes) {
    if (it?.[n] !== undefined && it?.[n] !== null && it?.[n] !== '') return it[n];
  }
  return null;
}

/** Consulta o DJEN por OAB. Lança erro em falha de rede/HTTP (quem chama decide). */
/** Só guarda link http(s): um javascript:/data: viraria script no clique do advogado. */
function linkSeguro(v: string | null): string | null {
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function consultarDJEN(
  oab: string,
  uf: string,
  desdeISO: string,
  ateISO: string,
): Promise<IntimacaoNormalizada[]> {
  // Pagina até 5 páginas (500 comunicações por janela): advogado de alto
  // volume não pode perder intimação por corte na página 1.
  const brutos: any[] = [];
  for (let pagina = 1; pagina <= 5; pagina++) {
    const url =
      `${BASE}?numeroOab=${encodeURIComponent(oab)}&ufOab=${encodeURIComponent(uf)}` +
      `&dataDisponibilizacaoInicio=${desdeISO}&dataDisponibilizacaoFim=${ateISO}` +
      `&itensPorPagina=100&pagina=${pagina}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`DJEN HTTP ${res.status}`);
    const body: any = await res.json();
    const items: any[] = Array.isArray(body?.items) ? body.items : Array.isArray(body) ? body : [];
    brutos.push(...items);
    if (items.length < 100) break; // página incompleta = acabou
    await new Promise((r) => setTimeout(r, 600));
  }
  return brutos
    .map((it): IntimacaoNormalizada | null => {
      const id = campo(it, 'id', 'hash', 'codigo');
      if (id == null) return null;
      // teor: texto pode vir com HTML — remove tags pro CRM mostrar limpo
      const bruto = String(campo(it, 'texto', 'teor', 'conteudo') ?? '');
      const teor = bruto.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000) || null;
      const dataRaw = String(campo(it, 'data_disponibilizacao', 'dataDisponibilizacao', 'data') ?? '');
      const data = /^\d{4}-\d{2}-\d{2}/.test(dataRaw) ? dataRaw.slice(0, 10) : null;
      return {
        djen_id: String(id),
        data,
        tribunal: campo(it, 'siglaTribunal', 'sigla_tribunal', 'tribunal'),
        orgao: campo(it, 'nomeOrgao', 'nome_orgao', 'orgao'),
        processo: campo(it, 'numeroprocessocommascara', 'numero_processo', 'numeroProcesso', 'processo'),
        classe: campo(it, 'nomeClasse', 'nomeclasse', 'classe'),
        tipo: campo(it, 'tipoComunicacao', 'tipo_comunicacao', 'tipoDocumento', 'tipodocumento', 'tipo'),
        teor,
        link: linkSeguro(campo(it, 'link', 'url')),
      };
    })
    .filter((x): x is IntimacaoNormalizada => x !== null);
}

function diasAtras(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

/**
 * Sincroniza as intimações de um tenant. Retorna quantas NOVAS entraram,
 * ou -1 em erro. Push só depois da primeira sincronização (senão o lote
 * inicial viraria uma rajada de notificações).
 */
export async function sincronizarIntimacoes(tenant: {
  id: string;
  oab_numero?: string | null;
  oab_uf?: string | null;
  nome_escritorio?: string | null;
}): Promise<number> {
  const oab = String(tenant.oab_numero ?? '').replace(/\D/g, '');
  const uf = String(tenant.oab_uf ?? '').toUpperCase();
  if (!oab || !/^[A-Z]{2}$/.test(uf)) return -1;

  const { count } = await db
    .from('crm_intimacoes')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenant.id);
  const primeiraSync = (count ?? 0) === 0;

  // primeira vez pega 30 dias; depois, janela de 7 (cobre indisponibilidades)
  const desde = primeiraSync ? diasAtras(30) : diasAtras(7);
  const ate = new Date().toISOString().slice(0, 10);

  let itens: IntimacaoNormalizada[];
  try {
    itens = await consultarDJEN(oab, uf, desde, ate);
  } catch (err) {
    logger.warn({ err, tenant: tenant.id }, 'DJEN indisponível nesta consulta (tenta no próximo ciclo)');
    return -1;
  }
  if (!itens.length) return 0;

  const linhas = itens.map((i) => ({ tenant_id: tenant.id, ...i }));
  const { data: inseridas, error } = await db
    .from('crm_intimacoes')
    .upsert(linhas, { onConflict: 'tenant_id,djen_id', ignoreDuplicates: true })
    .select('id, processo, tribunal');
  if (error) {
    logger.warn({ error, tenant: tenant.id }, 'Falha ao gravar intimações (migração pendente?)');
    return -2;
  }
  const novas = inseridas?.length ?? 0;

  if (novas > 0 && !primeiraSync) {
    const ex = inseridas![0];
    enviarPushTenant(
      tenant.id,
      'intimacao',
      `⚖️ ${novas > 1 ? novas + ' intimações novas' : 'Intimação nova'} no Diário`,
      `${ex.tribunal ? ex.tribunal + ' · ' : ''}${ex.processo ?? 'veja no CRM'} — aba Casos ▸ Intimações`,
    ).catch(() => {});
  }
  return novas;
}

let rodando = false;

/** Varre todos os escritórios com OAB cadastrada (chamado pelo ciclo e pelo admin). */
export async function rodarIntimacoes(): Promise<void> {
  if (rodando) return;
  rodando = true;
  try {
    const { data: tenants, error } = await db
      .from('tenants')
      .select('id, nome_escritorio, oab_numero, oab_uf')
      .not('oab_numero', 'is', null)
      .limit(300);
    if (error) {
      logger.warn({ error }, 'Intimações: coluna oab_numero ausente? (migração pendente)');
      return;
    }
    for (const t of tenants ?? []) {
      if (!t.oab_numero) continue;
      await sincronizarIntimacoes(t);
      await new Promise((r) => setTimeout(r, 1500)); // educação com a API pública
    }
  } finally {
    rodando = false;
  }
}

/** Liga o ciclo: primeira varredura 5min após o boot, depois a cada 12h. */
/**
 * Cobrador de pendências: publicações dos últimos 7 dias que ninguém
 * tratou (nem viraram demanda, nem foram marcadas "ciente") geram um
 * push de cobrança — a rede de segurança contra o cansaço. Nunca lança.
 */
export async function cobrarPendentes(): Promise<void> {
  try {
    const { data: tenants } = await db
      .from('tenants')
      .select('id, oab_numero')
      .not('oab_numero', 'is', null);
    const corte = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
    for (const t of tenants ?? []) {
      if (!String(t.oab_numero ?? '').trim()) continue;
      const { data: pend, error } = await db
        .from('crm_intimacoes')
        .select('id')
        .eq('tenant_id', t.id)
        .eq('tratada', false)
        .gte('data', corte)
        .limit(50);
      if (error) return; // migração do tratamento ainda não rodou — sai em silêncio
      const n = (pend ?? []).length;
      if (!n) continue;
      await enviarPushTenant(
        t.id,
        'intimacao',
        '⚖️ Publicações aguardando tratamento',
        `${n} publicação(ões) dos últimos dias sem demanda nem "ciente" — abra Casos ▸ Intimações e dê o destino de cada uma.`,
      );
    }
  } catch (err) {
    logger.warn({ err }, 'Falha no cobrador de publicações pendentes (seguindo normalmente)');
  }
}

/** Agenda uma tarefa diária num horário fixo de Brasília (hora:minuto). */
function agendarDiario(horaBRT: number, minuto: number, tarefa: () => Promise<unknown>): void {
  const proxima = (): number => {
    const agora = new Date();
    // Brasília = UTC-3 (sem horário de verão desde 2019)
    const alvo = new Date(agora);
    alvo.setUTCHours(horaBRT + 3, minuto, 0, 0);
    if (alvo.getTime() <= agora.getTime()) alvo.setUTCDate(alvo.getUTCDate() + 1);
    return alvo.getTime() - agora.getTime();
  };
  const marcar = (): void => {
    setTimeout(() => {
      tarefa().catch((err) => logger.error({ err }, 'Falha na tarefa diária de intimações'));
      marcar();
    }, proxima());
  };
  marcar();
}

export function iniciarIntimacoes(): void {
  setTimeout(() => {
    rodarIntimacoes().catch((err) => logger.error({ err }, 'Falha no ciclo de intimações'));
  }, 5 * 60 * 1000);
  setInterval(() => {
    rodarIntimacoes().catch((err) => logger.error({ err }, 'Falha no ciclo de intimações'));
  }, 12 * 60 * 60 * 1000);
  // O diário publica a edição de manhã e os concorrentes entregam o lote ~10h.
  // Varreduras fixas às 7h45 e 9h20 (Brasília) põem a publicação no celular
  // do advogado antes disso — na percepção diária, somos os primeiros.
  // Às 8h10, o cobrador lembra das publicações que ninguém tratou ainda.
  agendarDiario(7, 45, rodarIntimacoes);
  agendarDiario(8, 10, cobrarPendentes);
  agendarDiario(9, 20, rodarIntimacoes);
  logger.info('Radar de intimações (DJEN) ativado — ciclo de 12h + varreduras 7h45/9h20 + cobrador 8h10 BRT');
}
