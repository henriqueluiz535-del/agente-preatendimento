// ---------------------------------------------------------------------------
// WhatsApp de avisos e cobrança + régua de lembretes.
//
// • É um SEGUNDO número por escritório (outra instância na Evolution), separado
//   do número em que a Júria atende — cobrança em massa não põe em risco o
//   número principal. A Júria NUNCA responde nele: as mensagens que chegam só
//   são gravadas na conversa do cliente, com a marca "Cobrança".
// • A régua manda textos PRONTOS (sem IA), nos dias que o escritório definiu,
//   devagar, e para de avisar quando a parcela é paga.
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { connectionState, sendText, foiEnviadoPeloCrm } from '../evolution/client.js';
import { parseIncoming } from '../evolution/webhook.js';
import { addMessage, getConversation, marcarEntregaPorWaId , reabrirSeFechada } from '../db/repositories.js';
import { enviarPushTenant } from '../core/push.js';
import { vigiarWebhook } from './vigia.js';
import { type AsaasCfg, PAGO_ASAAS, SEM_LEMBRETE_ASAAS, aplicarCobranca, contaDe, hojeBRT, moduloLigado } from './servico.js';
import { AsaasErro, obterCobranca } from './client.js';

export interface Etapa {
  id: string;
  dias: number; // negativo = antes do vencimento; 0 = no dia; positivo = depois
  on: boolean;
  texto: string;
}
export interface Regua {
  ativa: boolean;
  hora: number; // a partir de que hora manda (Brasília)
  fds: boolean; // manda sábado e domingo?
  etapas: Etapa[];
}

const ASSINA = '\n\n{escritorio}';
export const REGUA_PADRAO: Regua = {
  ativa: false,
  hora: 9,
  fds: false,
  etapas: [
    { id: 'a5', dias: -5, on: true, texto: 'Olá, {nome}! Passando para lembrar que a sua parcela de {valor} vence em {vencimento}.\n{link}\nQualquer dúvida, é só responder por aqui.' + ASSINA },
    { id: 'a1', dias: -1, on: true, texto: 'Olá, {nome}! Lembrete: a parcela de {valor} vence em {vencimento}.\n{link}' + ASSINA },
    { id: 'd0', dias: 0, on: true, texto: 'Olá, {nome}! A parcela de {valor} tem vencimento em {vencimento}.\n{link}\nSe já pagou, pode desconsiderar esta mensagem.' + ASSINA },
    { id: 'p1', dias: 1, on: true, texto: 'Olá, {nome}. Ainda não identificamos o pagamento da parcela de {valor}, vencida em {vencimento}.\n{link}\nSe já pagou, por favor envie o comprovante por aqui.' + ASSINA },
    { id: 'p5', dias: 5, on: true, texto: 'Olá, {nome}. A parcela de {valor}, vencida em {vencimento}, continua em aberto.\n{link}\nPodemos ajudar a regularizar? É só responder esta mensagem.' + ASSINA },
  ],
};

const limpo = (v: unknown, max: number): string =>
  String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);

/** Junta o que o escritório salvou com o padrão e segura os limites. */
export function normalizarRegua(salva: unknown): Regua {
  const s = salva && typeof salva === 'object' ? (salva as any) : {};
  const hora = Number.isInteger(s.hora) && s.hora >= 7 && s.hora <= 19 ? s.hora : REGUA_PADRAO.hora;
  const salvas: any[] = Array.isArray(s.etapas) ? s.etapas : [];
  const etapas = REGUA_PADRAO.etapas.map((p) => {
    const e = salvas.find((x) => x && x.id === p.id) ?? {};
    const antes = p.dias < 0;
    let dias = Number.isInteger(e.dias) ? e.dias : p.dias;
    // cada etapa fica do seu lado do vencimento (antes / no dia / depois)
    if (antes) dias = Math.max(-30, Math.min(-1, dias));
    else if (p.dias === 0) dias = 0;
    else dias = Math.max(1, Math.min(60, dias));
    const texto = limpo(e.texto, 700) || p.texto;
    return { id: p.id, dias, on: typeof e.on === 'boolean' ? e.on : p.on, texto };
  });
  return { ativa: s.ativa === true, hora, fds: s.fds === true, etapas };
}

const somarDias = (iso: string, n: number): string => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400_000).toISOString().slice(0, 10);
const diaSemana = (iso: string): number => new Date(iso + 'T12:00:00Z').getUTCDay();

/**
 * Em que dia a etapa sai. Sem fim de semana: lembrete de antes/no dia que
 * cairia no sábado ou domingo é ADIANTADO pra sexta; o de depois vai pra segunda.
 */
export function diaDeEnvio(vencimento: string, dias: number, mandaFds: boolean): string {
  const d = somarDias(vencimento, dias);
  if (mandaFds) return d;
  const dow = diaSemana(d);
  if (dow === 6) return somarDias(d, dias <= 0 ? -1 : 2);
  if (dow === 0) return somarDias(d, dias <= 0 ? -2 : 1);
  return d;
}

const brl = (v: unknown): string => 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBR = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export const CHAVES_REGUA = ['nome', 'valor', 'vencimento', 'link', 'escritorio'] as const;
// {Nome}, { nome } e {escritório} valem igual a {nome} e {escritorio}: quem escreve o texto é o advogado
const CHAVE_RE = /\{\s*([A-Za-zÀ-ÿ_]{1,30})\s*\}/g;
const chaveNorm = (k: string): string => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Chaves entre { } que a régua não sabe preencher (iriam cruas pro cliente). */
export function chavesDesconhecidas(texto: unknown): string[] {
  const fora = new Set<string>();
  for (const m of String(texto ?? '').normalize('NFC').matchAll(CHAVE_RE)) {
    if (!(CHAVES_REGUA as readonly string[]).includes(chaveNorm(m[1]))) fora.add(`{${m[1]}}`);
  }
  return [...fora];
}

export function montarTexto(modelo: string, d: { nome: string; valor: unknown; vencimento: string; link: string | null; escritorio: string }): string {
  const bruto = ((d.nome || '').normalize('NFC').trim().split(/\s+/)[0] || '').replace(/[.,;:!?]+$/, '');
  // só letras do nosso alfabeto: nome com número, link, outro alfabeto ou caractere invisível
  // não entra no texto da cobrança (quem edita nome de cliente nem sempre é do financeiro)
  const primeiro = /^\p{Script=Latin}[\p{Script=Latin}'’-]{0,29}$/u.test(bruto) ? bruto : 'tudo bem';
  let t = String(modelo ?? '').normalize('NFC');
  if (!d.link) t = t.split('\n').filter((l) => !/\{\s*link\s*\}/i.test(l)).join('\n'); // sem cobrança no Asaas: a linha do link some
  const troca: Record<string, string> = { nome: primeiro, valor: brl(d.valor), vencimento: dataBR(d.vencimento), link: d.link ?? '', escritorio: d.escritorio };
  t = t.replace(CHAVE_RE, (m, k: string) => {
    const c = chaveNorm(k);
    return Object.prototype.hasOwnProperty.call(troca, c) ? troca[c] : m;
  });
  return t.replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
}

// ---------- O número de avisos ----------
export const nomeInstanciaAvisos = (tenantId: string): string => 'avisos-' + tenantId.replace(/-/g, '');

/** true = conectado · false = desconectado · null = sem número de avisos / Evolution fora do ar */
export async function estadoAvisos(instancia: string | null | undefined): Promise<boolean | null> {
  if (!instancia) return null;
  try {
    const st = await connectionState(instancia);
    return st?.instance?.state === 'open';
  } catch {
    return null;
  }
}

/**
 * Por onde a cobrança sai: só pelo número de avisos. O número em que a Júria atende
 * nunca é usado pela régua (cobrança em volume pode levar o WhatsApp a restringi-lo).
 */
export async function canalDeEnvio(
  tenantId: string,
  cfg: AsaasCfg,
): Promise<{ instancia: string; canal: 'avisos' | 'principal' } | { erro: string }> {
  if (cfg.instancia_avisos && (await estadoAvisos(cfg.instancia_avisos)) === true) {
    return { instancia: cfg.instancia_avisos, canal: 'avisos' };
  }
  return { erro: cfg.instancia_avisos ? 'o WhatsApp de avisos está desconectado' : 'conecte o WhatsApp de avisos e cobrança' };
}

// ---------- A régua ----------
export interface Pendencia {
  parcelaId: string;
  etapa: string;
  dias: number;
  cliente: string;
  contato: string;
  conversaId: string;
  valor: number;
  vencimento: string;
  texto: string;
  temLink: boolean;
  asaasId: string | null;
  /** o mesmo cliente já recebe (ou já recebeu) outro lembrete hoje: este não é enviado */
  repetida: boolean;
  /** repetida porque o cliente JÁ recebeu um lembrete hoje (envio gravado) */
  jaEnviadoHoje: boolean;
}

async function emLotes<T>(ids: string[], buscar: (lote: string[]) => PromiseLike<{ data: T[] | null; error: any }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await buscar(ids.slice(i, i + 150));
    if (error) throw new Error('regua: ' + error.message);
    out.push(...(data ?? []));
  }
  return out;
}

/** O que a régua mandaria HOJE neste escritório (é o que a prévia mostra e o que o ciclo envia). */
export async function pendenciasDeHoje(tenantId: string, regua: Regua, hoje = hojeBRT()): Promise<Pendencia[]> {
  const ativas = regua.etapas.filter((e) => e.on);
  if (!ativas.length) return [];
  const { data: parcelas, error } = await db
    .from('crm_parcelas')
    .select('id, lead_id, valor, vencimento, status, asaas_id, asaas_url, asaas_status, asaas_cliente_id, origem')
    .eq('tenant_id', tenantId)
    .eq('status', 'pendente')
    .gte('vencimento', somarDias(hoje, -64))
    .lte('vencimento', somarDias(hoje, 34))
    .not('lead_id', 'is', null)
    .order('vencimento')
    .limit(1000);
  if (error) throw new Error('regua: ' + error.message);
  // de cada parcela, a etapa que cai hoje (se duas caírem no mesmo dia, vale a mais próxima do vencimento/atraso)
  const alvo: { p: any; e: Etapa }[] = [];
  for (const p of parcelas ?? []) {
    if (SEM_LEMBRETE_ASAAS.includes(String(p.asaas_status))) continue;
    const venc = String(p.vencimento).slice(0, 10);
    const hojeDela = ativas.filter((e) => diaDeEnvio(venc, e.dias, regua.fds) === hoje).sort((a, b) => b.dias - a.dias)[0];
    if (hojeDela) alvo.push({ p, e: hojeDela });
  }
  if (!alvo.length) return [];
  const jaForam = await emLotes<any>(alvo.map((a) => a.p.id), (l) => db.from('crm_cobranca_avisos').select('parcela_id, etapa').eq('tenant_id', tenantId).in('parcela_id', l));
  const feito = new Set(jaForam.map((a) => `${a.parcela_id}:${a.etapa}`));
  const faltam = alvo.filter((a) => !feito.has(`${a.p.id}:${a.e.id}`));
  if (!faltam.length) return [];
  const leadIds = [...new Set(faltam.map((a) => String(a.p.lead_id)))];
  const leads = await emLotes<any>(leadIds, (l) => db.from('leads').select('id, nome, conversation_id, asaas_cliente_id').eq('tenant_id', tenantId).in('id', l));
  const convs = await emLotes<any>(
    leads.map((l) => l.conversation_id).filter(Boolean),
    (l) => db.from('conversations').select('id, contato, nome_contato').eq('tenant_id', tenantId).in('id', l),
  );
  const { data: t } = await db.from('tenants').select('nome_escritorio').eq('id', tenantId).maybeSingle();
  const escritorio = String((t as any)?.nome_escritorio ?? '').trim();
  const leadPorId = new Map(leads.map((l) => [l.id, l]));
  const convPorId = new Map(convs.map((c) => [c.id, c]));
  // quem já recebeu lembrete hoje (de outra parcela) não recebe outro no mesmo dia
  const { data: deHoje, error: eHoje } = await db
    .from('crm_cobranca_avisos')
    .select('parcela_id')
    .eq('tenant_id', tenantId)
    .eq('status', 'enviado')
    .gte('created_at', `${hoje}T00:00:00-03:00`)
    .limit(1000);
  if (eHoje) throw new Error('regua: ' + eHoje.message);
  const parcsDeHoje = await emLotes<any>([...new Set((deHoje ?? []).map((a: any) => String(a.parcela_id)))], (l) =>
    db.from('crm_parcelas').select('lead_id').eq('tenant_id', tenantId).in('id', l),
  );
  const enviadosHoje = new Set(parcsDeHoje.map((x) => String(x.lead_id)));
  const jaAvisados = new Set(enviadosHoje);
  const out: Pendencia[] = [];
  faltam.sort((a, b) => b.e.dias - a.e.dias); // do mesmo cliente, vale o mais atrasado
  for (const { p, e } of faltam) {
    const lead = leadPorId.get(p.lead_id);
    const conv = lead ? convPorId.get(lead.conversation_id) : null;
    // cobrança que nasceu no Asaas só entra na régua se o pagador é CONFIRMADO deste cliente
    if (p.origem === 'asaas' && (!lead?.asaas_cliente_id || lead.asaas_cliente_id !== p.asaas_cliente_id)) continue;
    // só número de WhatsApp de verdade (grupo e contato importado sem número ficam de fora)
    if (!lead || !conv?.contato || !/^\d{10,15}$/.test(String(conv.contato))) continue;
    const nome = String(lead.nome || conv.nome_contato || '').trim();
    const venc = String(p.vencimento).slice(0, 10);
    out.push({
      parcelaId: p.id,
      etapa: e.id,
      dias: e.dias,
      cliente: nome || 'Cliente',
      contato: String(conv.contato),
      conversaId: conv.id,
      valor: Number(p.valor) || 0,
      vencimento: venc,
      texto: montarTexto(e.texto, { nome, valor: p.valor, vencimento: venc, link: p.asaas_url ?? null, escritorio }),
      temLink: !!p.asaas_url,
      asaasId: p.asaas_id ?? null,
      repetida: jaAvisados.has(String(lead.id)),
      jaEnviadoHoje: enviadosHoje.has(String(lead.id)),
    });
    jaAvisados.add(String(lead.id));
  }
  return out;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const POR_CICLO = 6; // mensagens por escritório a cada ciclo (devagar de propósito)
const TETO_DIA = 200;

async function marcarErro(tenantId: string, msg: string | null): Promise<void> {
  await db.from('crm_asaas_config').update({ ultimo_erro: msg }).eq('tenant_id', tenantId);
}

async function rodarDoEscritorio(cfg: AsaasCfg): Promise<void> {
  const tenantId = cfg.tenant_id;
  const regua = normalizarRegua(cfg.regua);
  if (!regua.ativa || !(await moduloLigado(tenantId))) return;
  const agora = new Date(Date.now() - 3 * 3600_000);
  const hora = agora.getUTCHours();
  const dow = agora.getUTCDay();
  const qualquerHora = process.env.REGUA_QUALQUER_HORA === 'true';
  if (!qualquerHora) {
    if (hora < regua.hora || hora >= 20) return;
    if (!regua.fds && (dow === 0 || dow === 6)) return;
  }
  const hoje = hojeBRT();
  const todas = await pendenciasDeHoje(tenantId, regua, hoje);
  // Um lembrete por cliente por dia. O excedente só é registrado como "pulado" DEPOIS que o
  // lembrete principal daquele cliente saiu de verdade — se o principal falhar ou for
  // descartado (já estava pago), o seguinte assume no próximo ciclo.
  const pular = async (lista: Pendencia[]) => {
    for (const r of lista) {
      await db.from('crm_cobranca_avisos').insert({ tenant_id: tenantId, parcela_id: r.parcelaId, etapa: r.etapa, status: 'pulado', texto: r.texto });
    }
  };
  await pular(todas.filter((x) => x.repetida && x.jaEnviadoHoje));
  const pend = todas.filter((x) => !x.repetida);
  if (!pend.length) return;
  const conta = contaDe(cfg);
  const canal = await canalDeEnvio(tenantId, cfg);
  if ('erro' in canal) {
    await marcarErro(tenantId, `Lembretes parados: ${canal.erro}.`);
    return;
  }
  const { data: hojeEnviados } = await db
    .from('crm_cobranca_avisos')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('status', 'enviado')
    .gte('created_at', `${hoje}T00:00:00-03:00`)
    .limit(TETO_DIA + 1);
  let restam = TETO_DIA - (hojeEnviados?.length ?? 0);
  let enviados = 0;
  let asaasFalhou = 0; // Asaas fora do ar: depois de 2 falhas seguidas, não insiste neste ciclo
  let semContaAsaas = false;
  // percorre a lista toda (um item travado não segura a fila), até mandar POR_CICLO
  for (const p of pend) {
    if (enviados >= POR_CICLO || restam <= 0) break;
    // a parcela pode ter sido paga entre a lista e o envio
    const { data: fresca } = await db.from('crm_parcelas').select('status').eq('id', p.parcelaId).eq('tenant_id', tenantId).maybeSingle();
    if (fresca?.status !== 'pendente') continue;
    // tem cobrança no Asaas: confere LÁ se já foi paga (o aviso de pagamento pode ter se perdido)
    if (p.asaasId && !conta) {
      semContaAsaas = true; // sem a conta não dá pra conferir se já foi paga: não manda
      continue;
    }
    if (p.asaasId && conta) {
      if (asaasFalhou >= 2) continue; // sem conferir no Asaas não manda; os sem cobrança seguem
      try {
        const real = await obterCobranca(conta, p.asaasId);
        asaasFalhou = 0;
        if (PAGO_ASAAS.includes(String(real?.status)) || real?.deleted === true) {
          await aplicarCobranca(tenantId, cfg, 'SYNC', real);
          continue;
        }
      } catch (err) {
        if (err instanceof AsaasErro && err.status === 401) {
          await marcarErro(tenantId, 'Lembretes parados: o Asaas recusou a chave da conta. Conecte a conta de novo.');
          return;
        }
        if (err instanceof AsaasErro && err.status === 404) {
          // a cobrança não existe nesta conta: o link estaria morto. Fica registrado e não volta.
          await db
            .from('crm_cobranca_avisos')
            .insert({ tenant_id: tenantId, parcela_id: p.parcelaId, etapa: p.etapa, status: 'falhou', erro: 'cobrança não encontrada no Asaas', texto: p.texto });
        }
        else asaasFalhou++;
        continue; // falha passageira: este fica pro próximo ciclo; os outros seguem
      }
    }
    // reserva a etapa ANTES de mandar: o índice único garante que o mesmo lembrete nunca sai duas vezes
    const { error: eRes } = await db
      .from('crm_cobranca_avisos')
      .insert({ tenant_id: tenantId, parcela_id: p.parcelaId, etapa: p.etapa, status: 'enviado', canal: canal.canal, texto: p.texto });
    if (eRes) continue;
    let waId: string | null = null;
    try {
      if (enviados > 0) await espera(Number(process.env.REGUA_INTERVALO_MS) || 20_000 + Math.floor(Math.random() * 15_000));
      waId = await sendText(canal.instancia, p.contato, p.texto, { manual: true });
    } catch (err) {
      await db
        .from('crm_cobranca_avisos')
        .update({ status: 'falhou', erro: String((err as Error)?.message ?? err).slice(0, 200) })
        .eq('tenant_id', tenantId)
        .eq('parcela_id', p.parcelaId)
        .eq('etapa', p.etapa);
      logger.warn({ tenant: tenantId, parcela: p.parcelaId }, 'Régua: falha ao enviar lembrete');
      continue;
    }
    enviados++;
    restam--;
    // a mensagem JÁ saiu: daqui pra frente é só registro — falha aqui não vira "não enviado"
    try {
      await pular(todas.filter((x) => x.repetida && !x.jaEnviadoHoje && x.conversaId === p.conversaId));
      await addMessage(p.conversaId, 'advogado', p.texto, 'agendada', { waId, canal: canal.canal === 'avisos' ? 'avisos' : null });
      await db.from('conversations').update({ cobranca_em: new Date().toISOString() }).eq('id', p.conversaId).eq('tenant_id', tenantId);
    } catch (err) {
      logger.warn({ tenant: tenantId, parcela: p.parcelaId, err: (err as Error).message }, 'Régua: lembrete enviado, mas não consegui registrar na conversa');
    }
  }
  if (enviados) {
    if (!semContaAsaas) await marcarErro(tenantId, null);
    logger.info({ tenant: tenantId, enviados, canal: canal.canal }, 'Régua: lembretes enviados');
  }
  if (semContaAsaas) {
    await marcarErro(tenantId, 'Lembretes das parcelas com cobrança parados: a conta do Asaas está desconectada, e sem ela não dá pra conferir se o cliente já pagou.');
  }
}

let rodando = false;
export async function rodarRegua(): Promise<void> {
  if (rodando) return;
  rodando = true;
  try {
    const { data, error } = await db.from('crm_asaas_config').select('*').limit(2000);
    if (error) return; // migração pendente: nada a fazer
    let gastoVigia = 0; // o vigia não pode atrasar os lembretes: passou de 40 s no ciclo, o resto fica pro próximo
    for (const cfg of (data ?? []) as AsaasCfg[]) {
      // a cada 6 horas, confere se o Asaas continua avisando os pagamentos deste escritório
      if (cfg.chave_cifrada && gastoVigia < 40_000) {
        const t0 = Date.now();
        await vigiarWebhook(cfg).catch(() => undefined); // o vigia não lança; o catch é só garantia pro resto do ciclo
        gastoVigia += Date.now() - t0;
      }
      if (!(cfg.regua as any)?.ativa) continue;
      try {
        await rodarDoEscritorio(cfg);
      } catch (err) {
        logger.warn({ err: (err as Error).message, tenant: cfg.tenant_id }, 'Régua: falha no ciclo do escritório');
      }
    }
  } finally {
    rodando = false;
  }
}

export function iniciarRegua(): void {
  const ciclo = Math.max(Number(process.env.REGUA_CICLO_MS) || 5 * 60_000, 2_000);
  const rodar = () => rodarRegua().catch((err) => logger.warn({ err }, 'Régua: falha geral'));
  setTimeout(rodar, Math.min(ciclo, 90_000));
  setInterval(rodar, ciclo);
}

// ---------- O que chega no número de avisos ----------
const tenantDaInstancia = new Map<string, { id: string | null; ate: number }>();

async function tenantPorInstanciaAvisos(instancia: string): Promise<string | null> {
  const c = tenantDaInstancia.get(instancia);
  if (c && c.ate > Date.now()) return c.id;
  const { data, error } = await db.from('crm_asaas_config').select('tenant_id').eq('instancia_avisos', instancia).maybeSingle();
  if (error) return null;
  const id = (data as any)?.tenant_id ?? null;
  tenantDaInstancia.set(instancia, { id, ate: Date.now() + 60_000 });
  return id;
}

/**
 * Webhook da instância de avisos. Só GRAVA: a resposta do cliente entra na
 * conversa dele com a marca "Cobrança" e o escritório responde pelo CRM.
 * Nada aqui chama a IA.
 */
export async function tratarWebhookAvisos(instancia: string, payload: any): Promise<void> {
  const tenantId = await tenantPorInstanciaAvisos(instancia);
  if (!tenantId) return;
  const evento = String(payload?.event ?? '').toLowerCase().replace(/_/g, '.');
  if (evento === 'messages.update') {
    const itens = Array.isArray(payload?.data) ? payload.data : [payload?.data].filter(Boolean);
    for (const it of itens) {
      const waId = it?.keyId ?? it?.key?.id ?? it?.messageId ?? null;
      const st = String(it?.status ?? it?.update?.status ?? it?.ack ?? '').toUpperCase();
      if (!waId || !st) continue;
      if (st === 'READ' || st === 'PLAYED' || st === '4' || st === '5') await marcarEntregaPorWaId(String(waId), 'lida', tenantId);
      else if (st === 'DELIVERY_ACK' || st === '3') await marcarEntregaPorWaId(String(waId), 'entregue', tenantId);
    }
    return;
  }
  const msg = parseIncoming(payload);
  if (!msg || msg.isGroup) return;
  const texto = (msg.texto ?? (msg.isAudio ? '[áudio]' : msg.anexo ?? '')).slice(0, 4000);
  if (!texto) return;
  if (msg.fromMe) {
    // o que o próprio sistema mandou já está gravado; aqui entra só o que alguém digitou no aparelho
    if (foiEnviadoPeloCrm(instancia, msg.contato, texto)) return;
    const conv = await getConversation(tenantId, msg.contato);
    if (!conv) return;
    await addMessage(conv.id, 'advogado', texto, 'celular', { waId: msg.messageId, canal: 'avisos' });
    await db.from('conversations').update({ cobranca_em: new Date().toISOString() }).eq('id', conv.id).eq('tenant_id', tenantId);
    return;
  }
  // Só cliente que o escritório já conhece. Número desconhecido não vira conversa:
  // se virasse, a Júria deixaria de atender esse contato quando ele chamasse no número principal.
  const conv = await getConversation(tenantId, msg.contato);
  if (!conv) {
    logger.info({ tenant: tenantId }, 'Avisos: mensagem de número desconhecido — não registrada');
    return;
  }
  await reabrirSeFechada(conv, 'contato'); // respondeu a cobrança: a conversa não pode ficar escondida em Fechadas
  await addMessage(conv.id, 'user', texto, null, { waId: msg.messageId, canal: 'avisos' });
  const agora = new Date().toISOString();
  await db.from('conversations').update({ cobranca_em: agora, updated_at: agora }).eq('id', conv.id).eq('tenant_id', tenantId);
  void enviarPushTenant(tenantId, 'parcela', 'Resposta no WhatsApp de cobrança', 'Um cliente respondeu. Abra Conversas para ver.');
}

