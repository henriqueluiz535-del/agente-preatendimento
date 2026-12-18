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
//  - no máximo UMA parcela por cobrança a cada ciclo, mesmo que o servidor tenha
//    ficado parado: nunca sai uma rajada de cobranças de uma vez;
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

/**
 * Lança a parcela do próximo mês de UMA cobrança mensal, se já estiver na hora.
 * 'nada' = ainda não é hora · 'lancada' · 'encerrada' = passou da data final · 'erro'.
 */
export async function lancarProxima(m: Mensalidade, hoje = hojeBRT()): Promise<'nada' | 'lancada' | 'encerrada' | 'erro'> {
  if (!m.ativo) return 'nada';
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
  const ins = await db
    .from('crm_parcelas')
    .insert({ tenant_id: m.tenant_id, lead_id: m.lead_id, descricao: `${String(m.descricao).slice(0, 180)} — ${mm}/${aaaa}`, valor, vencimento: venc, mensalidade_id: m.id })
    .select('id, status, asaas_id')
    .maybeSingle();
  if (ins.error) {
    if (ins.error.code !== '23505') {
      logger.warn({ err: ins.error.message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: não consegui lançar a parcela do mês');
      return 'erro';
    }
    // a parcela deste mês já existe (o ciclo anterior caiu no meio): segue dali, sem duplicar
    const ja = await db.from('crm_parcelas').select('id, status, asaas_id').eq('tenant_id', m.tenant_id).eq('mensalidade_id', m.id).eq('vencimento', venc).maybeSingle();
    parcela = (ja.data as any) ?? null;
  } else parcela = (ins.data as any) ?? null;

  // anda pro mês seguinte — só se ninguém andou antes (dois ciclos ao mesmo tempo não pulam mês)
  const prox = mesSeguinte(venc, Number(m.dia));
  const acabou = !!fim && prox > fim;
  const av = await db
    .from('crm_mensalidades')
    .update({ proximo: prox, ...(acabou ? { ativo: false, encerrada_em: new Date().toISOString() } : {}) })
    .eq('id', m.id)
    .eq('tenant_id', m.tenant_id)
    .eq('proximo', venc);
  if (av.error) logger.warn({ err: av.error.message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: parcela lançada, mas não consegui avançar o mês');

  // cobrança no Asaas (a função é a mesma do botão da tela e nunca cria a mesma cobrança duas vezes)
  if (m.cobrar_asaas && parcela && parcela.status === 'pendente' && !parcela.asaas_id) {
    let aviso: string | null = null;
    try {
      if (!(await moduloLigado(m.tenant_id))) aviso = 'o módulo Cobrança Asaas está desligado neste escritório';
      else {
        const r = await gerarCobranca(m.tenant_id, parcela.id, { forma: m.forma });
        if (!r.ok) aviso = r.erro;
      }
    } catch (err) {
      aviso = 'não consegui gerar a cobrança agora';
      logger.warn({ err: (err as Error).message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: falha ao gerar a cobrança no Asaas');
    }
    if ((aviso ?? null) !== (m.ultimo_aviso ?? null))
      await db.from('crm_mensalidades').update({ ultimo_aviso: aviso ? aviso.slice(0, 300) : null }).eq('id', m.id).eq('tenant_id', m.tenant_id);
  }
  logger.info({ tenant: m.tenant_id, mensalidade: m.id, vencimento: venc, asaas: m.cobrar_asaas }, 'Cobrança mensal: parcela do mês lançada');
  return 'lancada';
}

let rodando = false;
export async function rodarMensalidades(): Promise<void> {
  if (!mensalidadesNoAr() || rodando) return;
  rodando = true;
  try {
    const limite = somaDias(hojeBRT(), ANTECEDENCIA_DIAS);
    const { data, error } = await db.from('crm_mensalidades').select('*').eq('ativo', true).lte('proximo', limite).order('proximo', { ascending: true }).limit(300);
    if (error) {
      if (!semTabelaMens(error)) logger.warn({ err: error.message }, 'Cobrança mensal: falha ao ler as cobranças');
      return; // antes do SQL novo: nada a fazer
    }
    for (const m of (data ?? []) as Mensalidade[]) {
      try {
        await lancarProxima(m);
      } catch (err) {
        logger.warn({ err: (err as Error).message, tenant: m.tenant_id, mensalidade: m.id }, 'Cobrança mensal: falha no ciclo');
      }
    }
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
