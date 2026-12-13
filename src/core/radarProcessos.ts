// ============================================================
// Radar de processos — API pública do DataJud (CNJ), custo zero.
//
// O advogado salva o número CNJ na pasta do caso (aba Casos).
// Este serviço consulta a base pública do CNJ 2x por dia, guarda
// as movimentações e avisa por push quando o processo anda.
//
// Transparência (também dita na tela): o DataJud recebe os dados
// dos tribunais em lotes — pode haver atraso de dias; não substitui
// a intimação oficial. Fonte citada: DataJud/CNJ.
// ============================================================
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { config } from '../config.js';
import { enviarPushTenant } from './push.js';

// TR → UF na numeração única (J=8 estadual, J=6 eleitoral, J=9 militar)
const UFS: Record<string, string> = {
  '01': 'ac', '02': 'al', '03': 'ap', '04': 'am', '05': 'ba', '06': 'ce',
  '07': 'df', '08': 'es', '09': 'go', '10': 'ma', '11': 'mt', '12': 'ms',
  '13': 'mg', '14': 'pa', '15': 'pb', '16': 'pr', '17': 'pe', '18': 'pi',
  '19': 'rj', '20': 'rn', '21': 'rs', '22': 'ro', '23': 'rr', '24': 'sc',
  '25': 'se', '26': 'sp', '27': 'to',
};

/** Alias do tribunal na API pública a partir do número CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO). */
export function aliasTribunal(numero: string): string | null {
  const d = numero.replace(/\D/g, '');
  if (d.length !== 20) return null;
  const j = d[13];
  const tr = d.slice(14, 16);
  if (j === '8') {
    const uf = UFS[tr];
    return uf ? (uf === 'df' ? 'tjdft' : `tj${uf}`) : null;
  }
  if (j === '5') {
    if (tr === '00') return 'tst';
    const n = Number(tr);
    return n >= 1 && n <= 24 ? `trt${n}` : null;
  }
  if (j === '4') {
    const n = Number(tr);
    return n >= 1 && n <= 6 ? `trf${n}` : null;
  }
  if (j === '6') {
    if (tr === '00') return 'tse';
    const uf = UFS[tr];
    return uf ? `tre-${uf}` : null;
  }
  if (j === '3') return 'stj';
  if (j === '7') return 'stm';
  if (j === '9') {
    const uf = UFS[tr];
    return uf && ['mg', 'rs', 'sp'].includes(uf) ? `tjm${uf}` : null;
  }
  return null;
}

export interface Movimento {
  data: string;
  codigo: number | null;
  nome: string;
  complemento: string | null;
}

/** Consulta a base pública. null = número inválido/tribunal não suportado. */
export async function consultarProcesso(
  numero: string,
): Promise<{ movimentos: Movimento[]; detalhe: string } | 'nao_encontrado' | null> {
  const alias = aliasTribunal(numero);
  if (!alias) return null;
  const digits = numero.replace(/\D/g, '');
  const r = await fetch(`https://api-publica.datajud.cnj.jus.br/api_publica_${alias}/_search`, {
    method: 'POST',
    headers: {
      Authorization: `APIKey ${config.datajud.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: { match: { numeroProcesso: digits } }, size: 10 }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!r.ok) throw new Error(`DataJud ${alias}: HTTP ${r.status}`);
  const j: any = await r.json();
  const hits: any[] = j?.hits?.hits ?? [];
  if (!hits.length) return 'nao_encontrado';
  // Pode vir mais de um registro (graus/instâncias) — juntamos tudo sem repetir
  const vistos = new Set<string>();
  const movimentos: Movimento[] = [];
  let detalhe = '';
  for (const h of hits) {
    const x = h._source ?? {};
    if (!detalhe) {
      detalhe = [x.classe?.nome, x.orgaoJulgador?.nome, x.tribunal].filter(Boolean).join(' · ');
    }
    for (const m of x.movimentos ?? []) {
      const nome = String(m?.nome ?? '').trim();
      const data = String(m?.dataHora ?? '').trim();
      if (!nome || !data) continue;
      const chave = `${data}|${nome}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      const comps = (m?.complementosTabelados ?? [])
        .map((c: any) => c?.nome)
        .filter(Boolean)
        .join(', ');
      movimentos.push({ data, codigo: Number(m?.codigo) || null, nome, complemento: comps || null });
    }
  }
  movimentos.sort((a, b) => b.data.localeCompare(a.data));
  return { movimentos: movimentos.slice(0, 200), detalhe: detalhe.slice(0, 300) };
}

async function marcar(leadId: string, status: string, detalhe: string | null): Promise<void> {
  const patch: Record<string, unknown> = { radar_status: status, radar_checado_em: new Date().toISOString() };
  if (detalhe !== null) patch.radar_detalhe = detalhe;
  await db.from('crm_casos').update(patch).eq('lead_id', leadId);
}

/** Verifica UM caso: grava movimentações novas e avisa (menos na 1ª sincronização). */
export async function verificarCaso(caso: {
  tenant_id: string;
  lead_id: string;
  numero_processo: string;
}): Promise<{ status: string; novas: number }> {
  let resultado: Awaited<ReturnType<typeof consultarProcesso>>;
  try {
    resultado = await consultarProcesso(caso.numero_processo);
  } catch (err) {
    logger.warn({ err, lead: caso.lead_id }, 'Radar: falha na consulta ao DataJud');
    await marcar(caso.lead_id, 'erro', null);
    return { status: 'erro', novas: 0 };
  }
  if (resultado === null) {
    await marcar(caso.lead_id, 'numero_invalido', null);
    return { status: 'numero_invalido', novas: 0 };
  }
  if (resultado === 'nao_encontrado') {
    await marcar(caso.lead_id, 'nao_encontrado', null);
    return { status: 'nao_encontrado', novas: 0 };
  }

  const { count, error: eCount } = await db
    .from('crm_processo_movs')
    .select('*', { count: 'exact', head: true })
    .eq('lead_id', caso.lead_id);
  if (eCount) {
    // tabela do radar ainda não existe — sem onde guardar, não é 'ok'
    await marcar(caso.lead_id, 'erro', resultado.detalhe);
    return { status: 'erro', novas: 0 };
  }
  const primeiraSync = (count ?? 0) === 0;

  let novas = 0;
  let novasLista: { data: string; nome: string }[] = [];
  if (resultado.movimentos.length) {
    const linhas = resultado.movimentos.map((m) => ({
      tenant_id: caso.tenant_id,
      lead_id: caso.lead_id,
      data: m.data,
      codigo: m.codigo,
      nome: m.nome.slice(0, 300),
      complemento: m.complemento ? m.complemento.slice(0, 300) : null,
    }));
    const { data: inseridas, error: eIns } = await db
      .from('crm_processo_movs')
      .upsert(linhas, { onConflict: 'lead_id,data,nome', ignoreDuplicates: true })
      .select('id, data, nome');
    if (eIns) {
      await marcar(caso.lead_id, 'erro', resultado.detalhe);
      return { status: 'erro', novas: 0 };
    }
    novasLista = (inseridas ?? []) as any[];
    novas = novasLista.length;
  }
  await marcar(caso.lead_id, 'ok', resultado.detalhe);

  if (!primeiraSync && novas > 0) {
    const { data: lead } = await db.from('leads').select('nome').eq('id', caso.lead_id).maybeSingle();
    // anuncia a mais recente DENTRE AS NOVAS (não a mais recente do processo,
    // que pode ser uma antiga que o advogado já conhecia)
    const ultimaNova = novasLista.slice().sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
    // Dupla verificação: movimento com cara de prazo ganha alerta reforçado.
    const podeGerarPrazo = /senten|decis|despach|intima|cita|ac[oó]rd|julgament|embargos|publica/i.test(
      String(ultimaNova?.nome ?? ''),
    );
    enviarPushTenant(
      caso.tenant_id,
      'radar',
      podeGerarPrazo ? '⚖️ Movimentação que pode gerar prazo' : '⚖️ Movimentação no processo',
      `${lead?.nome ?? 'Caso'}: ${ultimaNova?.nome ?? 'andamento novo'}${podeGerarPrazo ? ' — confira a publicação e o prazo' : ' — veja na pasta do caso'}`,
    ).catch(() => {});
    logger.info({ lead: caso.lead_id, novas }, 'Radar: movimentação nova detectada');
  }
  return { status: 'ok', novas: primeiraSync ? 0 : novas };
}

let rodando = false;

/** Ciclo completo: todos os casos com número salvo (exceto arquivados). */
export async function rodarRadar(): Promise<{ verificados: number }> {
  if (rodando) return { verificados: 0 };
  rodando = true;
  try {
    const { data: casos, error } = await db
      .from('crm_casos')
      .select('tenant_id, lead_id, numero_processo, status')
      .not('numero_processo', 'is', null)
      .neq('status', 'arquivado')
      .limit(300);
    if (error) return { verificados: 0 }; // migração do radar ainda não rodou
    let n = 0;
    for (const c of (casos ?? []) as any[]) {
      if (!String(c.numero_processo ?? '').trim()) continue;
      await verificarCaso(c);
      n++;
      // educado com a API pública do CNJ (os termos permitem limitar requisições)
      await new Promise((r) => setTimeout(r, 1200));
    }
    if (n) logger.info({ casos: n }, 'Radar DataJud: ciclo concluído');
    return { verificados: n };
  } finally {
    rodando = false;
  }
}

export function iniciarRadar(): void {
  // primeira passada 3 min depois de subir; depois, 2x por dia
  setTimeout(() => {
    rodarRadar().catch((err) => logger.error({ err }, 'Erro no radar DataJud'));
  }, 3 * 60_000);
  setInterval(() => {
    rodarRadar().catch((err) => logger.error({ err }, 'Erro no radar DataJud'));
  }, 12 * 3600_000);
  logger.info('Radar de processos (DataJud/CNJ) ativado — verificação 2x por dia');
}
