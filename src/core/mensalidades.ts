// ---------------------------------------------------------------------------
// Cobrança mensal (mensalidade / taxa de manutenção do processo).
//
// O escritório cadastra um valor que se repete todo mês para um cliente, com ou
// sem data para terminar. Esta rotina lança a parcela de cada mês em Honorários
// alguns dias antes do vencimento e, quando o escritório pediu, gera a cobrança
// no Asaas (Pix ou boleto, nunca cartão) com a mesma função do botão da tela.
//
// Cuidados:
//  - uma parcela por mês em cada cobrança mensal (índice único no banco);
//  - no máximo UMA parcela por cobrança a cada ciclo; parcela que sai com mais de 3 dias
//    de atraso (servidor ou rotina parados) fica em Honorários SEM cobrança automática:
//    nunca sai uma rajada de cobranças vencidas pro cliente;
//  - a cobrança no Asaas só é tentada se o módulo estiver ligado; quando não sai
//    (ex.: falta o CPF do cliente), a parcela fica em Honorários e o motivo
//    aparece na tela pra alguém do escritório resolver;
//  - MENSALIDADES=off no ambiente desliga a rotina inteira.
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { gerarCobranca, hojeBRT, moduloLigado } from '../asaas/servico.js';

export const mensalidadesNoAr = (): boolean => String(process.env.MENSALIDADES ?? '').toLowerCase() !== 'off';
/** Quantos dias antes do vencimento a parcela do mês é lançada (e a cobrança, gerada). */
export const ANTECEDENCIA_DIAS = Math.min(Math.max(Math.floor(Number(process.env.MENSALIDADE_ANTECEDENCIA_DIAS)) || 10, 1), 25);

export const semTabelaMens = (e: { code?: string; message?: string } | null): boolean =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || e.code === 'PGRST204' || /does not exist|could not find the|schema cache/i.test(e.message ?? ''));

export type Mensalidade = {
  id: string;
  tenant_id: string;
  lead_id: string;
  descricao: string;
  valor: number;
  dia: number;
  proximo: string;
  fim: string | null;
  ativo: boolean;
  cobrar_asaas: boolean;
  forma: string | null;
  ultimo_aviso: string | null;
};

export const somaDias = (iso: string, n: number): string => {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Mesmo dia no mês seguinte (dia 31 vira o último dia do mês curto, sem "escorregar" de vez). */
export function mesSeguinte(venc: string, dia: number): string {
  const b = new Date(venc + 'T12:00:00Z');
  const d = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 1, 12));
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(Math.max(dia, 1), ultimo));
  return d.toISOString().slice(0, 10);
}

/** Parcela lançada com mais de 3 dias de atraso (servidor parado, rotina desligada): não cobra sozinho. */
const ATRASO_SEM_COBRAR_DIAS = 3;
const AVISO_GERANDO = 'a cobrança deste mês ainda não foi gerada';
const AVISO_ATRASO = 'parcela lançada com atraso — confira e gere a cobrança';

async function gravarAviso(m: Pick<Mensalidade, 'id' | 'tenant_id'>, aviso: string | null): Promise<void> {
  await db.from('crm_mensalidades').update({ ultimo_aviso: aviso ? aviso.slice(0, 300) : null }).eq('id', m.id).eq('tenant_id', m.tenant_id);
}

/** Quando foi a última tentativa de cobrar cada cobrança mensal (a nova tentativa espera um intervalo). */
const ultimaTentativa = new Map<string, number>();
const REPETIR_COBRANCA_MS = Math.max(Number(process.env.MENSALIDADE_REPETIR_MS) || 6 * 3600_000, 2_000);

/** Gera no Asaas a cobrança de uma parcela da cobrança mensal e deixa o motivo na tela quando não sai. */
async function cobrarParcela(m: Mensalidade, parcelaId: string): Promise<void> {
  ultimaTentativa.set(m.id, Date.now());
  // o aviso entra ANTES: se o servidor cair no meio, a tela mostra que falta cobrar e o próximo ciclo tenta de novo
  await gravarAviso(m, AVISO_GERANDO);
  let aviso: string | null = null;
  try {
    if (!(await moduloLigado(m.tenant_id))) aviso = 'o módulo Cobrança Asaas está desligado neste escritório';
    else {
      const r = await gerarCobranca(m.tenant_id, parcelaId, { forma: m.forma });
      if (!r.ok) aviso = r.erro;
    }
  } catch (err) {
    aviso = 'não consegui gerar a cobrança agora';
    logger.warn({ err: (err as Error).message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: falha ao gerar a cobrança no Asaas');
  }
  await gravarAviso(m, aviso);
}

/**
 * Lança a parcela do próximo mês de UMA cobrança mensal, se já estiver na hora.
 * 'nada' = ainda não é hora · 'lancada' · 'encerrada' = passou da data final · 'erro'.
 */
export async function lancarProxima(antiga: Pick<Mensalidade, 'id' | 'tenant_id'>, hoje = hojeBRT()): Promise<'nada' | 'lancada' | 'encerrada' | 'erro'> {
  // sempre a linha de AGORA: quem encerrou, mudou o valor ou desligou o Asaas um minuto atrás tem de ser respeitado
  const atual = await db.from('crm_mensalidades').select('*').eq('id', antiga.id).eq('tenant_id', antiga.tenant_id).eq('ativo', true).maybeSingle();
  if (atual.error || !atual.data) return atual.error ? 'erro' : 'nada';
  const m = atual.data as Mensalidade;
  const venc = String(m.proximo).slice(0, 10);
  const fim = m.fim ? String(m.fim).slice(0, 10) : null;
  if (fim && venc > fim) {
    await db.from('crm_mensalidades').update({ ativo: false, encerrada_em: new Date().toISOString() }).eq('id', m.id).eq('tenant_id', m.tenant_id).eq('ativo', true);
    return 'encerrada';
  }
  if (venc > somaDias(hoje, ANTECEDENCIA_DIAS)) return 'nada';

  const valor = Math.round(Number(m.valor) * 100) / 100;
  if (!(valor > 0)) return 'erro';
  const [aaaa, mm] = venc.split('-');
  let parcela: { id: string; status: string; asaas_id: string | null } | null = null;
  // mensalidade_ref = o mês a que a parcela se refere. Não muda nunca (o vencimento pode ser adiado pelo
  // escritório ou pelo Asaas), e é ele que garante uma parcela só por mês.
  const ins = await db
    .from('crm_parcelas')
    .insert({ tenant_id: m.tenant_id, lead_id: m.lead_id, descricao: `${String(m.descricao).slice(0, 180)} — ${mm}/${aaaa}`, valor, vencimento: venc, mensalidade_id: m.id, mensalidade_ref: venc })
    .select('id, status, asaas_id')
    .maybeSingle();
  if (ins.error) {
    if (ins.error.code !== '23505') {
      logger.warn({ err: ins.error.message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: não consegui lançar a parcela do mês');
      return 'erro';
    }
    // a parcela deste mês já existe (o ciclo anterior caiu no meio): segue dali, sem duplicar
    const ja = await db.from('crm_parcelas').select('id, status, asaas_id').eq('tenant_id', m.tenant_id).eq('mensalidade_id', m.id).eq('mensalidade_ref', venc).maybeSingle();
    parcela = (ja.data as any) ?? null;
    // não achei a parcela que o banco disse que existe: não avança o mês às cegas (o próximo ciclo tenta de novo)
    if (!parcela) return 'erro';
  } else parcela = (ins.data as any) ?? null;

  // anda pro mês seguinte — só se ninguém andou antes (dois ciclos ao mesmo tempo não pulam mês)
  const prox = mesSeguinte(venc, Number(m.dia));
  const acabou = !!fim && prox > fim;
  const cobrar = !!m.cobrar_asaas && !!parcela && parcela.status === 'pendente' && !parcela.asaas_id;
  const av = await db
    .from('crm_mensalidades')
    // o aviso de "falta cobrar" entra no MESMO passo que avança o mês: se o servidor cair logo depois,
    // a tela mostra e o próximo ciclo retoma a cobrança
    .update({ proximo: prox, ...(cobrar ? { ultimo_aviso: AVISO_GERANDO } : {}), ...(acabou ? { ativo: false, encerrada_em: new Date().toISOString() } : {}) })
    .eq('id', m.id)
    .eq('tenant_id', m.tenant_id)
    .eq('ativo', true)
    .eq('proximo', venc)
    .select('id');
  if (av.error) {
    logger.warn({ err: av.error.message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: parcela lançada, mas não consegui avançar o mês');
    return 'erro';
  }
  // outro ciclo (ou outro servidor) avançou este mês antes: a cobrança é dele, aqui não se cobra de novo
  if (!(av.data ?? []).length) return 'nada';

  if (cobrar && parcela) {
    // parcela que saiu muito depois do vencimento (rotina ficou parada): fica em Honorários, mas a cobrança
    // não vai pro cliente sem alguém do escritório olhar
    if (venc < somaDias(hoje, -ATRASO_SEM_COBRAR_DIAS)) await gravarAviso(m, AVISO_ATRASO);
    else await cobrarParcela(m, parcela.id);
  }
  logger.info({ tenant: m.tenant_id, mensalidade: m.id, vencimento: venc, asaas: m.cobrar_asaas }, 'Cobrança mensal: parcela do mês lançada');
  return 'lancada';
}

/**
 * A cobrança do ÚLTIMO mês lançado não saiu (Asaas fora do ar, falta de CPF, servidor reiniciado no
 * meio): tenta de novo de tempos em tempos e limpa o aviso quando não há mais o que cobrar.
 * Só o último mês, e só se ainda não venceu: parcela mais antiga sem cobrança pode ter ficado assim
 * de propósito (o escritório tinha desligado o Asaas) e a vencida fica pra alguém do escritório decidir.
 */
async function retomarCobrancas(hoje: string): Promise<void> {
  const { data, error } = await db.from('crm_mensalidades').select('*').eq('cobrar_asaas', true).not('ultimo_aviso', 'is', null).order('proximo', { ascending: false }).limit(200);
  if (error) return;
  for (const m of (data ?? []) as Mensalidade[]) {
    try {
      const ult = await db
        .from('crm_parcelas')
        .select('id, vencimento, status, asaas_id, mensalidade_ref')
        .eq('tenant_id', m.tenant_id)
        .eq('mensalidade_id', m.id)
        .order('created_at', { ascending: false }) // a última que a rotina lançou
        .limit(1);
      if (ult.error) continue;
      const p = ((ult.data ?? []) as { id: string; vencimento: string; status: string; asaas_id: string | null; mensalidade_ref: string | null }[])[0];
      if (!p || p.status !== 'pendente' || p.asaas_id) {
        await gravarAviso(m, null); // já cobraram à mão, deram baixa ou apagaram: não há o que avisar
        continue;
      }
      // parcela que saiu com atraso fica pra alguém do escritório conferir — mesmo que mudem o vencimento dela
      // depois. Quem decide é o mês de referência (que não muda), nunca a data editável.
      if (m.ultimo_aviso === AVISO_ATRASO || String(p.mensalidade_ref ?? p.vencimento).slice(0, 10) < hoje || String(p.vencimento).slice(0, 10) < hoje) continue;
      // encerrada à mão não cobra mais; a que só chegou na data final ainda tem a última parcela pra cobrar
      const acabouNoFim = !m.ativo && !!m.fim && String(m.proximo).slice(0, 10) > String(m.fim).slice(0, 10);
      if (!m.ativo && !acabouNoFim) continue;
      if (Date.now() - (ultimaTentativa.get(m.id) ?? 0) < REPETIR_COBRANCA_MS) continue;
      await cobrarParcela(m, p.id);
    } catch (err) {
      logger.warn({ err: (err as Error).message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: falha ao retomar a cobrança');
    }
  }
}

let rodando = false;
export async function rodarMensalidades(): Promise<void> {
  if (!mensalidadesNoAr() || rodando) return;
  rodando = true;
  try {
    const hoje = hojeBRT();
    const limite = somaDias(hoje, ANTECEDENCIA_DIAS);
    const { data, error } = await db.from('crm_mensalidades').select('id, tenant_id').eq('ativo', true).lte('proximo', limite).order('proximo', { ascending: true }).limit(300);
    if (error) {
      if (!semTabelaMens(error)) logger.warn({ err: error.message }, 'Cobrança mensal: falha ao ler as cobranças');
      return; // antes do SQL novo: nada a fazer
    }
    const linhas = (data ?? []) as { id: string; tenant_id: string }[];
    // escritório desativado não recebe parcela nova
    const parados = new Set<string>();
    const ids = [...new Set(linhas.map((l) => l.tenant_id))];
    if (ids.length) {
      const t = await db.from('tenants').select('id, ativo').in('id', ids);
      for (const x of (t.data ?? []) as { id: string; ativo: boolean | null }[]) if (x.ativo === false) parados.add(x.id);
    }
    for (const m of linhas) {
      if (parados.has(m.tenant_id)) continue;
      try {
        await lancarProxima(m, hoje);
      } catch (err) {
        logger.warn({ err: (err as Error).message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: falha no ciclo');
      }
    }
    await retomarCobrancas(hoje);
  } finally {
    rodando = false;
  }
}

export function iniciarMensalidades(): void {
  if (!mensalidadesNoAr()) return;
  const ciclo = Math.max(Number(process.env.MENSALIDADES_CICLO_MS) || 30 * 60_000, 2_000);
  const rodar = () => rodarMensalidades().catch((err) => logger.warn({ err }, 'Cobrança mensal: falha geral'));
  setTimeout(rodar, Math.min(ciclo, 120_000));
  setInterval(rodar, ciclo);
}
