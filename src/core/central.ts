// ============================================================
// Central HENRIQUECER — o cockpit da agência no painel.
//
// Agrega os dados de TODOS os escritórios: honorariômetro (soma dos
// honorários gerados), feed de eventos, radar de problemas, lançamento
// manual (pra cliente que não preenche o CRM) e push do time da agência.
//
// Custo zero de IA: tudo aqui é consulta a dados que já existem.
// ============================================================
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { getVapid } from './push.js';
import { sendNotification, setVapidDetails } from 'web-push';

const SUBJECT = 'mailto:contato@henriquecerdigital.com';
const MARCO = 50_000; // push de marco a cada R$ 50 mil no ano

// ---------- push do time da agência ----------
export async function enviarPushAgencia(tipo: string, titulo: string, corpo: string): Promise<void> {
  try {
    const chaves = await getVapid();
    if (!chaves) return;
    setVapidDetails(SUBJECT, chaves.publicKey, chaves.privateKey);
    const { data: subs } = await db
      .from('agencia_push_subs')
      .select('id, endpoint, p256dh, auth, prefs')
      .limit(100);
    for (const s of subs ?? []) {
      const prefs = (s.prefs ?? {}) as Record<string, unknown>;
      if (prefs[tipo] === false) continue;
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ titulo, corpo, tipo }),
          { TTL: 3600 },
        );
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await db.from('agencia_push_subs').delete().eq('id', s.id);
        }
      }
    }
  } catch (err) {
    logger.warn({ err }, 'Falha no push da agência (seguindo normalmente)');
  }
}

async function nomeEscritorio(tenantId: string): Promise<string> {
  const { data } = await db.from('tenants').select('nome_escritorio').eq('id', tenantId).maybeSingle();
  return data?.nome_escritorio ?? 'Escritório';
}

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Soma dos honorários iniciais do ano corrente (pro marco). */
async function totalAno(): Promise<number> {
  const ini = new Date(new Date().getFullYear(), 0, 1).toISOString();
  const { data } = await db.from('crm_fechamentos').select('honorario_inicial').gte('created_at', ini).limit(10000);
  return (data ?? []).reduce((a, f) => a + (Number(f.honorario_inicial) || 0), 0);
}

/** Avisa o time: reunião marcada em qualquer escritório. */
export async function avisarAgenciaReuniao(tenantId: string, titulo: string, inicio: string): Promise<void> {
  const nome = await nomeEscritorio(tenantId);
  const quando = new Date(inicio).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio',
  });
  enviarPushAgencia('reuniao', `📅 ${nome}`, `Reunião agendada: ${titulo} — ${quando}`).catch(() => {});
}

/** Avisa o time: venda fechada em qualquer escritório (+ marco do honorariômetro). */
export async function avisarAgenciaVenda(tenantId: string, leadNome: string, valor: number): Promise<void> {
  const nome = await nomeEscritorio(tenantId);
  const tkt = valor > 0 ? ` — ${brl(valor)}` : '';
  enviarPushAgencia('venda', `💰 ${nome} fechou!`, `${leadNome || 'Cliente'}${tkt} no honorariômetro 🎉`).catch(() => {});
  try {
    const total = await totalAno();
    const antes = total - valor;
    if (valor > 0 && Math.floor(total / MARCO) > Math.floor(Math.max(antes, 0) / MARCO)) {
      const marco = Math.floor(total / MARCO) * MARCO;
      enviarPushAgencia('marco', '🏆 MARCO DO ANO!', `O honorariômetro passou de ${brl(marco)} gerados pelos clientes HENRIQUECER!`).catch(() => {});
    }
  } catch { /* marco é cereja — nunca quebra o fluxo */ }
}

// ---------- honorariômetro + meta ----------
export async function resumoCentral(): Promise<any> {
  const agora = new Date();
  const iniAno = new Date(agora.getFullYear(), 0, 1).toISOString();
  const iniMes = new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString();
  const { data: fechs } = await db
    .from('crm_fechamentos')
    .select('honorario_inicial, inicial_recebido, honorario_final_estimado, created_at')
    .limit(10000);
  const todos = fechs ?? [];
  const soma = (lista: any[], campo: string) => lista.reduce((a, f) => a + (Number(f[campo]) || 0), 0);
  const doAno = todos.filter((f) => f.created_at >= iniAno);
  const doMes = todos.filter((f) => f.created_at >= iniMes);
  const { data: cfg } = await db.from('central_config').select('*').eq('id', 1).maybeSingle();
  return {
    honorarios: {
      ano: soma(doAno, 'honorario_inicial'),
      mes: soma(doMes, 'honorario_inicial'),
      total: soma(todos, 'honorario_inicial'),
      recebido_ano: soma(doAno, 'inicial_recebido'),
      finais_estimados_ano: soma(doAno, 'honorario_final_estimado'),
      contratos_ano: doAno.length,
      contratos_total: todos.length,
    },
    meta: { ano: cfg?.ano ?? agora.getFullYear() + 1, valor: Number(cfg?.meta_ano) || 0 },
  };
}

export async function salvarMeta(valor: number, ano: number): Promise<void> {
  await db.from('central_config').upsert({ id: 1, meta_ano: valor, ano }, { onConflict: 'id' });
}

// ---------- feed de eventos ----------
export async function feedCentral(): Promise<any[]> {
  const [fechs, evs, novos] = await Promise.all([
    db.from('crm_fechamentos').select('created_at, honorario_inicial, tenants(nome_escritorio), leads(nome)').order('created_at', { ascending: false }).limit(15),
    db.from('crm_eventos').select('created_at, titulo, inicio, tipo, tenants(nome_escritorio)').eq('tipo', 'reuniao').order('created_at', { ascending: false }).limit(15),
    db.from('leads').select('created_at, nome, area_juridica, etapa, qualificado, tenants(nome_escritorio)').order('created_at', { ascending: false }).limit(15),
  ]);
  const itens: any[] = [];
  for (const f of fechs.data ?? []) {
    itens.push({ t: f.created_at, tipo: 'venda', esc: (f as any).tenants?.nome_escritorio, texto: `${(f as any).leads?.nome ?? 'Cliente'} fechou — ${brl(Number(f.honorario_inicial) || 0)}` });
  }
  for (const e of evs.data ?? []) {
    const quando = new Date(e.inicio).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' });
    itens.push({ t: e.created_at, tipo: 'reuniao', esc: (e as any).tenants?.nome_escritorio, texto: `Reunião: ${e.titulo} — ${quando}` });
  }
  for (const l of novos.data ?? []) {
    const quali = l.qualificado || !['novo'].includes(l.etapa ?? 'novo');
    itens.push({ t: l.created_at, tipo: quali ? 'qualificado' : 'lead', esc: (l as any).tenants?.nome_escritorio, texto: `${l.nome ?? 'Lead'}${l.area_juridica ? ` · ${l.area_juridica}` : ''}${quali ? ' (qualificado)' : ' chegou'}` });
  }
  itens.sort((a, b) => String(b.t).localeCompare(String(a.t)));
  return itens.slice(0, 30);
}

// ---------- radar de problemas ----------
export async function radarCentral(): Promise<any> {
  const seteDias = new Date(Date.now() - 7 * 86400_000).toISOString();
  const [pend, bloq, acesso, tenants] = await Promise.all([
    db.from('vw_pendencias').select('*').limit(100),
    db.from('bloqueados_anuncio').select('tenant_id').gte('created_at', seteDias).limit(2000),
    db.from('vw_crm_ultimo_acesso').select('*'),
    db.from('tenants').select('id, nome_escritorio, modo_atendimento').eq('ativo', true),
  ]);
  const nomes = new Map((tenants.data ?? []).map((t) => [t.id, t.nome_escritorio]));
  const pendencias = (pend.data ?? []).map((p: any) => ({
    esc: nomes.get(p.tenant_id) ?? '—', contato: p.contato, desde: p.desde,
  }));
  const porTenant = new Map<string, number>();
  for (const b of bloq.data ?? []) porTenant.set(b.tenant_id, (porTenant.get(b.tenant_id) ?? 0) + 1);
  const barrados = [...porTenant.entries()]
    .map(([id, n]) => ({ esc: nomes.get(id) ?? '—', total: n }))
    .sort((a, b) => b.total - a.total);
  const corte = Date.now() - 14 * 86400_000;
  const acessos = new Map((acesso.data ?? []).map((a: any) => [a.tenant_id, a.ultimo_acesso]));
  const inativos = (tenants.data ?? [])
    .map((t) => ({ esc: t.nome_escritorio, ultimo: acessos.get(t.id) ?? null }))
    .filter((x) => !x.ultimo || new Date(x.ultimo as string).getTime() < corte);
  return { pendencias, barrados, inativos, erro_views: pend.error || acesso.error ? 'migração pendente' : null };
}

// ---------- lançamento manual (cliente que não preenche o CRM) ----------
export async function lancarVendaManual(tenantId: string, b: any): Promise<any> {
  const quando = b.data && !Number.isNaN(Date.parse(b.data)) ? new Date(b.data + 'T12:00:00').toISOString() : new Date().toISOString();
  const { data: lead, error: e1 } = await db
    .from('leads')
    .insert({
      tenant_id: tenantId,
      nome: String(b.nome_lead ?? '').trim() || 'Cliente (lançamento manual)',
      etapa: 'fechado',
      qualificado: true,
      origem: b.origem || 'anúncio',
      created_at: quando,
    })
    .select('id, nome')
    .single();
  if (e1) throw new Error(e1.message);
  const valor = Number(b.honorario_inicial) || 0;
  const { error: e2 } = await db.from('crm_fechamentos').insert({
    tenant_id: tenantId,
    lead_id: lead.id,
    honorario_inicial: valor,
    inicial_recebido: Number(b.inicial_recebido) || 0,
    parcelas: String(b.parcelas ?? ''),
    honorario_final_estimado: Number(b.honorario_final_estimado) || 0,
    origem: b.origem || 'anúncio',
    created_at: quando,
  });
  if (e2) throw new Error(e2.message);
  avisarAgenciaVenda(tenantId, lead.nome, valor).catch(() => {});
  return { lead_id: lead.id, valor };
}

export async function lancarReuniaoManual(tenantId: string, b: any): Promise<void> {
  const inicio = new Date(b.inicio);
  if (Number.isNaN(inicio.getTime())) throw new Error('informe data/hora da reunião');
  const passada = inicio.getTime() < Date.now();
  const { error } = await db.from('crm_eventos').insert({
    tenant_id: tenantId,
    tipo: 'reuniao',
    titulo: String(b.titulo ?? '').trim() || 'Reunião (lançamento manual)',
    inicio: inicio.toISOString(),
    local: b.local || 'Meet',
    status: passada ? 'realizada' : 'pendente',
    concluido: passada,
    lembrete_enviado: passada, // reunião retroativa não dispara lembrete
  });
  if (error) throw new Error(error.message);
  if (!passada) avisarAgenciaReuniao(tenantId, String(b.titulo ?? 'Reunião'), inicio.toISOString()).catch(() => {});
}

// ---------- relatório por escritório (semana/mês, pro grupo de sexta) ----------
export async function relatorioTenant(tenantId: string, deISO: string, ateISO: string): Promise<any> {
  const [leads, evs, fechs] = await Promise.all([
    db.from('leads').select('etapa, qualificado, created_at').eq('tenant_id', tenantId).gte('created_at', deISO).lte('created_at', ateISO).limit(5000),
    db.from('crm_eventos').select('status, tipo, inicio').eq('tenant_id', tenantId).eq('tipo', 'reuniao').gte('inicio', deISO).lte('inicio', ateISO).limit(2000),
    db.from('crm_fechamentos').select('honorario_inicial, created_at').eq('tenant_id', tenantId).gte('created_at', deISO).lte('created_at', ateISO).limit(2000),
  ]);
  const ls = leads.data ?? [];
  const rs = evs.data ?? [];
  const fs = fechs.data ?? [];
  return {
    leads: ls.length,
    qualificados: ls.filter((l) => l.qualificado || (l.etapa && l.etapa !== 'novo')).length,
    reunioes: rs.length,
    realizadas: rs.filter((r) => r.status === 'realizada').length,
    vendas: fs.length,
    honorarios: fs.reduce((a, f) => a + (Number(f.honorario_inicial) || 0), 0),
  };
}
