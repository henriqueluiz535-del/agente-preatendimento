import { db } from './client.js';
import type { Tenant, Conversation, Message, LeadUpdate } from './types.js';

// ---------- Tenants ----------

export async function getTenantByInstance(instance: string): Promise<Tenant | null> {
  const { data, error } = await db
    .from('tenants')
    .select('*')
    .eq('evolution_instance', instance)
    .eq('ativo', true)
    .maybeSingle();
  if (error) throw error;
  return data as Tenant | null;
}

export async function createTenant(input: Partial<Tenant> & { evolution_instance: string }): Promise<Tenant> {
  const { data, error } = await db.from('tenants').insert(input).select('*').single();
  if (error) throw error;
  return data as Tenant;
}

export async function listTenants(): Promise<any[]> {
  const { data, error } = await db
    .from('tenants')
    .select('*')
    .eq('ativo', true)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Atualiza dados cadastrais de um tenant (nome, advogado, áreas, aviso). */
export async function updateTenant(tenantId: string, patch: Partial<Tenant>): Promise<void> {
  const { error } = await db.from('tenants').update(patch).eq('id', tenantId);
  if (error) throw error;
}

/**
 * Desativa (soft delete) um tenant: a Júria para de atender, o escritório
 * some do painel, mas o histórico (leads, conversas) permanece no banco.
 */
/** Reativa um escritório excluído (soft delete). Devolve null se não existir. */
export async function reativarTenant(instance: string): Promise<Tenant | null> {
  const { data, error } = await db
    .from('tenants')
    .update({ ativo: true })
    .eq('evolution_instance', instance)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  return data as Tenant | null;
}

export async function desativarTenant(tenantId: string): Promise<void> {
  const { error } = await db.from('tenants').update({ ativo: false }).eq('id', tenantId);
  if (error) throw error;
}

/** Conversa completa de um lead (para o painel da agência). */
// Enquanto o banco não tem a coluna `canal` (SQL do Asaas ainda não rodou), evita
// tentar o filtro a cada mensagem: lembra por 10 minutos que ela não existe.
let semColunaCanalAte = 0;
/** Enquanto a coluna messages.apagada_em não existir (migração pendente), não tenta filtrar por ela. */
let semColunaApagadaAte = 0;
const filtrarCanal = (): boolean => Date.now() > semColunaCanalAte;
const semColunaCanal = (): void => {
  semColunaCanalAte = Date.now() + 10 * 60_000;
};
/** O erro é "essa coluna não existe" (migração pendente)? Qualquer outro erro NÃO desliga filtro nenhum. */
const colunaInexistente = (e: { code?: string; message?: string } | null): boolean =>
  !!e && (e.code === '42703' || e.code === 'PGRST204' || /column .* does not exist|could not find .* column/i.test(e.message ?? ''));

export async function listLeadMessages(leadId: string): Promise<any[]> {
  const { data: lead, error: e1 } = await db
    .from('leads')
    .select('conversation_id')
    .eq('id', leadId)
    .maybeSingle();
  if (e1) throw e1;
  if (!lead?.conversation_id) return [];
  const consulta = (semAvisos: boolean) => {
    let q = db.from('messages').select('role, content, created_at').eq('conversation_id', lead.conversation_id);
    if (semAvisos) q = q.is('canal', null); // cobrança é assunto do escritório com o cliente, não da agência
    return q.order('created_at', { ascending: true }).limit(200);
  };
  const filtra = filtrarCanal();
  let { data, error } = await consulta(filtra);
  if (error && filtra && colunaInexistente(error)) {
    semColunaCanal();
    ({ data, error } = await consulta(false));
  }
  if (error) throw error;
  return data ?? [];
}

export async function listLeads(tenantId?: string): Promise<any[]> {
  let query = db
    .from('leads')
    .select('*, conversations(contato, nome_contato, status)')
    .order('updated_at', { ascending: false })
    .limit(200);
  if (tenantId) query = query.eq('tenant_id', tenantId);
  const { data, error } = await query;
  if (error) throw error;
  // CPF/CNPJ e o id do pagador no Asaas são do financeiro do escritório: não vão pro painel da agência
  return (data ?? []).map((l: any) => {
    const { cpf_cnpj: _c, asaas_cliente_id: _a, ...resto } = l;
    return resto;
  });
}

/**
 * Engajamento no primeiro contato: para cada conversa, diz se o lead mandou
 * alguma mensagem DEPOIS da primeira resposta da Júria (ou seja, respondeu o
 * gancho em vez de sumir). Retorna mapa conversation_id -> boolean.
 */
export async function engajamentoPorConversa(convIds: string[]): Promise<Record<string, boolean>> {
  const mapa: Record<string, boolean> = {};
  if (!convIds.length) return mapa;
  // Em lotes para não estourar o filtro IN
  for (let i = 0; i < convIds.length; i += 100) {
    const lote = convIds.slice(i, i + 100);
    const { data, error } = await db
      .from('messages')
      .select('conversation_id, role, created_at')
      .in('conversation_id', lote)
      .order('created_at', { ascending: true })
      .limit(10_000);
    if (error) throw error;
    const primeiraIa: Record<string, string> = {};
    for (const m of (data ?? []) as any[]) {
      if (m.role === 'assistant' && !primeiraIa[m.conversation_id]) {
        primeiraIa[m.conversation_id] = m.created_at;
      } else if (
        m.role === 'user' &&
        primeiraIa[m.conversation_id] &&
        m.created_at > primeiraIa[m.conversation_id]
      ) {
        mapa[m.conversation_id] = true;
      }
    }
    for (const id of lote) if (!(id in mapa)) mapa[id] = false;
  }
  return mapa;
}

// ---------- Conversations ----------

/** Busca a conversa de um contato SEM criar (null se nunca conversou). */
/**
 * O WhatsApp identifica o MESMO número brasileiro ora COM o nono dígito,
 * ora SEM (ex.: 5582998182708 ↔ 558298182708). A conversa pode ter sido
 * criada numa forma e a resposta do lead chegar na outra — então toda
 * busca por contato considera as duas variações.
 */
export function variantesContato(contato: string): string[] {
  const v = [contato];
  const com9 = contato.match(/^55(\d{2})9(\d{8})$/);
  if (com9) v.push(`55${com9[1]}${com9[2]}`);
  const sem9 = contato.match(/^55(\d{2})(\d{8})$/);
  if (sem9) v.push(`55${sem9[1]}9${sem9[2]}`);
  return v;
}

export async function getConversation(tenantId: string, contato: string): Promise<Conversation | null> {
  const { data, error } = await db
    .from('conversations')
    .select('*')
    .eq('tenant_id', tenantId)
    .in('contato', variantesContato(contato))
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as Conversation | null;
}

export async function getOrCreateConversation(
  tenantId: string,
  contato: string,
  nomeContato?: string | null,
): Promise<Conversation & { criadaAgora?: boolean }> {
  const { data: existing, error: selErr } = await db
    .from('conversations')
    .select('*')
    .eq('tenant_id', tenantId)
    .in('contato', variantesContato(contato))
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (selErr) throw selErr;
  if (existing) return existing as Conversation;

  const { data, error } = await db
    .from('conversations')
    .insert({ tenant_id: tenantId, contato, nome_contato: nomeContato ?? null })
    .select('*')
    .single();
  if (error) throw error;
  return { ...(data as Conversation), criadaAgora: true };
}

/**
 * Conversa "espelho": contato do WhatsApp fora do funil da Júria (dia a dia,
 * barrado pelo filtro, ou iniciada pelo advogado). Aparece na aba "Outros"
 * do CRM; a Júria NUNCA responde nela até ser promovida a lead.
 */
export async function getOrCreateConversaEspelho(
  tenantId: string,
  contato: string,
  nomeContato?: string | null,
): Promise<Conversation> {
  const existente = await getConversation(tenantId, contato);
  if (existente) return existente;
  const { data, error } = await db
    .from('conversations')
    .insert({ tenant_id: tenantId, contato, nome_contato: nomeContato ?? null, espelho: true, status: 'pausado' })
    .select('*')
    .single();
  if (error) throw error;
  return data as Conversation;
}

/**
 * Promove uma conversa "Outros" a conversa normal (entra no funil).
 * status 'ativo' = a Júria passa a atender (anúncio/#atender);
 * status 'encaminhado' = entra no funil mas a Júria fica em silêncio
 * (promoção manual pelo CRM — cliente antigo não deve receber triagem).
 */
export async function promoverConversaEspelho(
  conversationId: string,
  status: 'ativo' | 'encaminhado' = 'ativo',
): Promise<void> {
  const { error } = await db
    .from('conversations')
    .update({ espelho: false, status, updated_at: new Date().toISOString() })
    .eq('id', conversationId);
  if (error) throw error;
}

/** Atualiza o updated_at da conversa (ordenação da lista de conversas). */
export async function touchConversa(conversationId: string): Promise<void> {
  await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId);
}

export async function setConversationStatus(conversationId: string, status: string): Promise<void> {
  const { error } = await db
    .from('conversations')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', conversationId);
  if (error) throw error;
}

/** Marca atividade do lead: zera o ciclo de follow-ups e atualiza o timestamp. */
export async function touchLeadActivity(conversationId: string): Promise<void> {
  const { error } = await db
    .from('conversations')
    .update({
      ultimo_contato_lead: new Date().toISOString(),
      followups_enviados: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conversationId);
  if (error) throw error;
}

/**
 * A conversa é de um CLIENTE FECHADO (lead na etapa "Venda fechada")?
 * Cliente não é mais atendido pela Júria: ela não responde, não faz follow-up
 * e o escritório não precisa "pausar" nada. Na dúvida (erro de banco) devolve
 * `naDuvida`: por padrão false — vale o comportamento de sempre, pra nenhum
 * lead novo ficar sem resposta. Quem DISPARA mensagem sozinho (follow-up)
 * passa true: pular uma rodada não custa nada, mandar pra cliente custa.
 */
export async function conversaDeCliente(
  tenantId: string,
  conversationId: string,
  naDuvida = false,
): Promise<boolean> {
  const { data, error } = await db
    .from('leads')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('conversation_id', conversationId)
    .eq('etapa', 'fechado')
    .limit(1);
  if (error) return naDuvida;
  return (data ?? []).length > 0;
}

/**
 * Fecha a conversa (aba "Fechadas" do CRM). Conversa do funil sai da fila da
 * Júria de vez (status 'encaminhado'): fechada não recebe resposta automática
 * nem follow-up. Devolve false se a migração ainda não rodou ou se já estava fechada.
 */
export async function fecharConversa(
  tenantId: string,
  conversationId: string,
  por: string | null,
  motivo: string | null,
): Promise<boolean> {
  const { data: conv, error: e1 } = await db
    .from('conversations')
    .select('id, status, espelho, fechada_em')
    .eq('id', conversationId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (e1) {
    if (colunaInexistente(e1)) return false;
    throw e1;
  }
  if (!conv || (conv as any).fechada_em) return false;
  const patch: Record<string, unknown> = {
    fechada_em: new Date().toISOString(),
    fechada_por: por ? por.slice(0, 80) : null,
    fechada_motivo: motivo ? motivo.slice(0, 300) : null,
    fechada_status: (conv as any).espelho ? null : ((conv as any).status ?? null), // pra reabrir do jeito que estava
  };
  if (!(conv as any).espelho && (conv as any).status !== 'encaminhado') patch.status = 'encaminhado';
  const { error } = await db.from('conversations').update(patch).eq('id', conversationId).eq('tenant_id', tenantId);
  if (error) {
    if (colunaInexistente(error)) return false;
    throw error;
  }
  return true;
}

/**
 * Reabre a conversa (sai da aba "Fechadas"). Devolve false se não estava fechada
 * ou sem a migração.
 * restaurar=true (alguém do escritório reabriu, ou o lead saiu de "Venda perdida"):
 * a conversa volta ao estado de antes de fechar — se a Júria estava atendendo,
 * ela volta a atender. restaurar=false (o contato escreveu ou o escritório mandou
 * mensagem): fica com o escritório, a Júria não reassume sozinha.
 */
export async function reabrirConversa(
  tenantId: string,
  conversationId: string,
  restaurar = false,
): Promise<false | { juriaVolta: boolean }> {
  const { data: conv, error: e1 } = await db
    .from('conversations')
    .select('id, status, espelho, fechada_em, fechada_status')
    .eq('id', conversationId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (e1) {
    if (colunaInexistente(e1)) return false;
    throw e1;
  }
  if (!conv || !(conv as any).fechada_em) return false;
  const patch: Record<string, unknown> = { fechada_em: null, fechada_por: null, fechada_motivo: null, fechada_status: null };
  const antes = String((conv as any).fechada_status ?? '');
  // Só devolve pra Júria quando o fechamento foi um engano recente (até 24h) e o contato
  // não virou cliente. Reabrir uma conversa fechada há dias é gesto do escritório: fica
  // com ele, sem a Júria mandar mensagem sozinha pra quem já tinha sido dispensado.
  const recente = Date.now() - new Date(String((conv as any).fechada_em)).getTime() < 24 * 3600_000;
  let volta = restaurar && recente && !(conv as any).espelho && ['ativo', 'pausado', 'encerrado'].includes(antes);
  if (volta && (await conversaDeCliente(tenantId, conversationId, true))) volta = false;
  if (volta) {
    patch.status = antes;
    // a contagem de follow-up recomeça a partir de agora (senão sairia um em minutos)
    if (antes === 'ativo') patch.ultimo_contato_lead = new Date().toISOString();
  }
  const { data, error } = await db
    .from('conversations')
    .update(patch)
    .eq('id', conversationId)
    .eq('tenant_id', tenantId)
    .not('fechada_em', 'is', null)
    .select('id');
  if (error) {
    if (colunaInexistente(error)) return false;
    throw error;
  }
  if ((data ?? []).length === 0) return false;
  return { juriaVolta: volta && antes !== 'pausado' };
}

/**
 * O contato (ou o escritório) voltou a falar numa conversa fechada: ela reabre
 * sozinha, pra ninguém perder mensagem escondida na aba "Fechadas". A Júria NÃO
 * reassume por conta própria — quem fechou foi o escritório, é ele que decide.
 * Devolve true se reabriu. Nunca derruba o atendimento: falha aqui só é ignorada.
 */
export async function reabrirSeFechada(conv: Conversation | null | undefined, quem: 'contato' | 'escritorio'): Promise<boolean> {
  if (!conv || !conv.fechada_em) return false;
  try {
    if (await reabrirConversa(conv.tenant_id, conv.id, false)) {
      conv.fechada_em = null;
      await chipSistema(
        conv.id,
        quem === 'contato'
          ? 'O contato escreveu de novo — conversa reaberta. A Júria não responde aqui: é com o escritório'
          : 'O escritório voltou a falar — conversa reaberta',
      );
      return true;
    }
  } catch {
    // segue o jogo
  }
  return false;
}

/**
 * Pausa a conversa de um contato (advogado assumiu o atendimento manualmente).
 * pausadoAte: até quando a pausa vale (ISO) — null = pausa sem prazo (#pausar).
 * Se já estiver pausada, apenas renova a janela.
 * Retorna o id da conversa afetada, ou null se não existe conversa.
 */
export async function pauseConversationByContact(
  tenantId: string,
  contato: string,
  pausadoAte: string | null,
): Promise<string | null> {
  const { data, error } = await db
    .from('conversations')
    .select('id, status')
    .eq('tenant_id', tenantId)
    .in('contato', variantesContato(contato))
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { error: updErr } = await db
    .from('conversations')
    .update({ status: 'pausado', pausado_ate: pausadoAte, updated_at: new Date().toISOString() })
    .eq('id', data.id);
  if (updErr) throw updErr;
  return data.id;
}

/** Devolve a conversa para a Júria (#voltar). Retorna o id, ou null se não existe. */
export async function resumeConversationByContact(tenantId: string, contato: string): Promise<string | null> {
  const { data, error } = await db
    .from('conversations')
    .select('id')
    .eq('tenant_id', tenantId)
    .in('contato', variantesContato(contato))
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { error: updErr } = await db
    .from('conversations')
    .update({ status: 'ativo', pausado_ate: null, updated_at: new Date().toISOString() })
    .eq('id', data.id);
  if (updErr) throw updErr;
  return data.id;
}

/**
 * Conversas candidatas a follow-up: apenas as AINDA em triagem (ativas).
 * Leads já encaminhados são responsabilidade do escritório — a Júria não
 * manda mais mensagens proativas depois do encaminhamento.
 */
export async function listFollowupCandidates(maxFollowups: number): Promise<any[]> {
  const { data, error } = await db
    .from('conversations')
    .select('*')
    .eq('status', 'ativo')
    .lt('followups_enviados', maxFollowups)
    .limit(200);
  if (error) throw error;
  return data ?? [];
}

/** Última mensagem de uma conversa (para saber se o lead está sem responder). */
export async function getLastMessage(conversationId: string): Promise<Message | null> {
  const consulta = (semAvisos: boolean) => {
    let q = db
      .from('messages')
      .select('role, content')
      .eq('conversation_id', conversationId)
      .neq('role', 'sistema'); // chips de evento não contam como turno da conversa
    // lembrete de cobrança e resposta no número de avisos não são turno do atendimento da Júria
    if (semAvisos) q = q.is('canal', null);
    return q.order('created_at', { ascending: false }).limit(1).maybeSingle();
  };
  const filtra = filtrarCanal();
  let { data, error } = await consulta(filtra);
  if (error && filtra && colunaInexistente(error)) {
    semColunaCanal(); // banco ainda sem a coluna canal
    ({ data, error } = await consulta(false));
  }
  if (error) throw error;
  return (data as Message) ?? null;
}

/** Registra que o follow-up de número N foi enviado. */
export async function registerFollowupSent(conversationId: string, n: number): Promise<void> {
  const { error } = await db
    .from('conversations')
    .update({
      followups_enviados: n,
      ultimo_followup: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', conversationId);
  if (error) throw error;
}

/** Resumo do CRM de um escritório (para o painel da agência). Custo zero de IA. */
export async function resumoCrmTenant(tenantId: string, dias: number): Promise<any> {
  const de = new Date(Date.now() - dias * 86_400_000).toISOString();
  const agora = new Date().toISOString();
  const [leadsQ, eventosQ, fechQ] = await Promise.all([
    db.from('leads').select('id, etapa, qualificado, created_at').eq('tenant_id', tenantId).gte('created_at', de),
    db.from('crm_eventos').select('tipo, inicio, concluido, status').eq('tenant_id', tenantId),
    db
      .from('crm_fechamentos')
      .select('honorario_inicial, inicial_recebido, honorario_final_estimado, created_at')
      .eq('tenant_id', tenantId)
      .gte('created_at', de),
  ]);
  const leads = leadsQ.data ?? [];
  const evs = (eventosQ.data ?? []).filter((e: any) => e.tipo !== 'followup');
  const fech = fechQ.data ?? [];
  const stEv = (e: any) => e.status ?? (e.concluido ? 'realizada' : 'pendente');
  const soma = (c: string) => fech.reduce((a: number, f: any) => a + Number(f[c] ?? 0), 0);
  return {
    periodo_dias: dias,
    leads: leads.length,
    qualificados: leads.filter(
      (l: any) =>
        l.qualificado === true ||
        ['qualificado', 'reuniao', 'followup', 'proposta', 'negociacao', 'fechado'].includes(l.etapa),
    ).length,
    reunioes_agendadas: evs.filter((e: any) => stEv(e) === 'pendente' && e.inicio >= agora).length,
    reunioes_realizadas: evs.filter(
      (e: any) =>
        stEv(e) !== 'nao_compareceu' &&
        (e.concluido || stEv(e) === 'realizada' || e.inicio < agora) &&
        e.inicio >= de,
    ).length,
    fechamentos: fech.length,
    honorarios_iniciais: soma('honorario_inicial'),
    honorarios_recebidos: soma('inicial_recebido'),
    honorarios_finais_estimados: soma('honorario_final_estimado'),
  };
}

export async function getTenantById(tenantId: string): Promise<Tenant | null> {
  const { data, error } = await db
    .from('tenants')
    .select('*')
    .eq('id', tenantId)
    .eq('ativo', true)
    .maybeSingle();
  if (error) throw error;
  return data as Tenant | null;
}

// ---------- Messages ----------

export async function addMessage(
  conversationId: string,
  role: 'user' | 'assistant' | 'advogado' | 'sistema',
  content: string,
  origem?: 'celular' | 'crm' | 'agendada' | null,
  extra?: { waId?: string | null; quoteTexto?: string | null; quoteRole?: string | null; canal?: 'avisos' | null },
): Promise<void> {
  const base: Record<string, unknown> = { conversation_id: conversationId, role, content };
  const comOrigem = origem ? { ...base, origem } : base;
  // Colunas novas (migrações ticks/citações): se ainda não existirem, cai
  // nos caminhos antigos sem perder a mensagem.
  const extras: Record<string, unknown> = {};
  if (extra?.waId) extras.wa_id = String(extra.waId);
  if (extra?.canal) extras.canal = extra.canal; // saiu/chegou pelo WhatsApp de avisos e cobrança
  if (extra?.quoteTexto) {
    extras.quote_texto = String(extra.quoteTexto).slice(0, 500);
    extras.quote_role = extra.quoteRole ?? 'advogado';
  }
  if (Object.keys(extras).length > 0) {
    const { error } = await db.from('messages').insert({ ...comOrigem, ...extras });
    if (!error) return;
    // mensagem do número de cobrança nunca é gravada SEM a marca (a Júria leria): só
    // cai pro caminho antigo se o problema for coluna que ainda não existe
    if (extras.canal && !colunaInexistente(error)) throw error;
  }
  if (origem) {
    const { error } = await db
      .from('messages')
      .insert(comOrigem);
    if (!error) return;
  }
  const { error } = await db.from('messages').insert(base);
  if (error) throw error;
}

/**
 * Ticks ✓✓: atualiza o status de entrega de uma mensagem enviada, a partir
 * do evento messages.update da Evolution. Nunca rebaixa 'lida'. Silencioso
 * se a migração dos ticks ainda não rodou.
 */
export async function marcarEntregaPorWaId(waId: string, status: 'entregue' | 'lida', tenantId: string): Promise<void> {
  // Só mensagens de conversas DESTE escritório: o wa_id vem do webhook.
  const { data: alvo } = await db
    .from('messages')
    .select('id, conversations!inner(tenant_id)')
    .eq('wa_id', waId)
    .eq('conversations.tenant_id', tenantId)
    .limit(5);
  const ids = (alvo ?? []).map((m: any) => m.id);
  if (!ids.length) return;
  const q = db.from('messages').update({ entrega: status }).in('id', ids);
  if (status === 'lida') await q.or('entrega.is.null,entrega.neq.lida');
  else await q.or('entrega.is.null,entrega.eq.enviada');
}

/**
 * Chip de evento na conversa ("Entrou pelo WhatsApp", "Você assumiu", ...).
 * Nunca lança erro — é cosmético, não pode derrubar o atendimento.
 */
export async function chipSistema(conversationId: string, texto: string): Promise<void> {
  try {
    await addMessage(conversationId, 'sistema', texto);
  } catch {
    // segue o jogo
  }
}

export async function getRecentMessages(conversationId: string, limit = 30): Promise<Message[]> {
  // É o que a Júria lê pra responder. Cobrança (canal 'avisos') fica de fora: a IA
  // nunca vê nem comenta dívida do cliente. Mensagem que o escritório APAGOU também
  // fica de fora: a IA não pode se apoiar no que foi retirado.
  const consulta = (semAvisos: boolean, semApagadas: boolean) => {
    let q = db.from('messages').select('role, content').eq('conversation_id', conversationId);
    if (semAvisos) q = q.is('canal', null);
    if (semApagadas) q = q.is('apagada_em', null);
    return q.order('created_at', { ascending: false }).limit(limit);
  };
  let filtraCanal = filtrarCanal();
  let filtraApagada = Date.now() > semColunaApagadaAte;
  let { data, error } = await consulta(filtraCanal, filtraApagada);
  // banco ainda sem alguma das colunas novas: desliga só o filtro da coluna que falta
  for (let i = 0; i < 2 && error && colunaInexistente(error) && (filtraCanal || filtraApagada); i++) {
    const faltaApagada = filtraApagada && /apagada_em/i.test(error.message ?? '');
    if (faltaApagada || !filtraCanal) {
      filtraApagada = false;
      semColunaApagadaAte = Date.now() + 10 * 60_000;
    } else {
      filtraCanal = false;
      semColunaCanal();
    }
    ({ data, error } = await consulta(filtraCanal, filtraApagada));
  }
  if (error) throw error; // soluço do banco: melhor a Júria não responder agora do que ler cobrança
  return (data as Message[]).reverse();
}
// ---------- Leads ----------

export async function upsertLead(
  conversationId: string,
  tenantId: string,
  update: LeadUpdate,
): Promise<void> {
  const { error } = await db
    .from('leads')
    .upsert(
      {
        conversation_id: conversationId,
        tenant_id: tenantId,
        ...update,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'conversation_id' },
    );
  if (error) throw error;
}

/**
 * Anota na ficha que o contato já é cliente e o que pediu — SÓ se a ficha
 * ainda não tem resumo. Nunca sobrescreve a triagem de um lead já atendido.
 */
export async function anotarContatoJaCliente(
  conversationId: string,
  tenantId: string,
  nome: string | undefined,
  pedido: string | undefined,
): Promise<void> {
  const { data, error } = await db
    .from('leads')
    .select('resumo_caso')
    .eq('tenant_id', tenantId)
    .eq('conversation_id', conversationId)
    .limit(1);
  if (error) throw error;
  if (((data ?? [])[0] as { resumo_caso?: string | null } | undefined)?.resumo_caso) return;
  await upsertLead(conversationId, tenantId, {
    nome,
    resumo_caso: pedido ?? 'Já é cliente do escritório — pediu notícia do processo',
  });
}

/** Garante que existe uma linha de lead para a conversa (etapa "novo" no funil). */
export async function ensureLead(conversationId: string, tenantId: string, nome?: string | null): Promise<void> {
  const { error } = await db
    .from('leads')
    .upsert(
      { conversation_id: conversationId, tenant_id: tenantId, ...(nome ? { nome } : {}) },
      { onConflict: 'conversation_id', ignoreDuplicates: true },
    );
  if (error) throw error;
}

/**
 * Grava a atribuição do lead (criativo + primeira mensagem) UMA única vez —
 * só escreve enquanto primeira_msg estiver vazia. Tolerante à ausência das
 * colunas (migração ainda não aplicada): loga e segue sem quebrar o fluxo.
 */
/**
 * Guarda um contato barrado pelo modo "só anúncios" (quem, quando e o que
 * escreveu) — pra fila de revisão e ajuste das frases. Nunca lança erro:
 * se a migração ainda não rodou, o atendimento segue normal.
 */
export async function registrarBloqueado(tenantId: string, contato: string, texto: string): Promise<void> {
  try {
    await db.from('bloqueados_anuncio').insert({
      tenant_id: tenantId,
      contato,
      texto: (texto ?? '').slice(0, 500),
    });
  } catch {
    // migração pendente — só o log do servidor continua registrando
  }
}

export async function registrarAtribuicao(
  conversationId: string,
  criativoId: string | null,
  criativoTitulo: string | null,
  primeiraMsg: string,
): Promise<void> {
  const { error } = await db
    .from('leads')
    .update({
      criativo: criativoId,
      criativo_titulo: criativoTitulo,
      primeira_msg: primeiraMsg.slice(0, 160),
    })
    .eq('conversation_id', conversationId)
    .is('primeira_msg', null);
  if (error) throw error;
}

// ---------- Apelidos de criativo (relatório "Desempenho dos anúncios") ----------

/** Mapa chave -> apelido dado pelo gestor de tráfego. */
export async function listApelidosCriativo(): Promise<Record<string, string>> {
  const { data, error } = await db.from('criativo_apelidos').select('chave, apelido');
  if (error) throw error;
  const mapa: Record<string, string> = {};
  (data ?? []).forEach((r: any) => (mapa[r.chave] = r.apelido));
  return mapa;
}

/** Define/atualiza o apelido de um criativo; apelido vazio remove. */
export async function setApelidoCriativo(chave: string, apelido: string): Promise<void> {
  if (!apelido.trim()) {
    const { error } = await db.from('criativo_apelidos').delete().eq('chave', chave);
    if (error) throw error;
    return;
  }
  const { error } = await db
    .from('criativo_apelidos')
    .upsert(
      { chave, apelido: apelido.trim(), updated_at: new Date().toISOString() },
      { onConflict: 'chave' },
    );
  if (error) throw error;
}

/** Avança a etapa do funil para "qualificado" (sem regredir etapas movidas pelo advogado). */
export async function marcarEtapaQualificado(conversationId: string): Promise<void> {
  const { error } = await db
    .from('leads')
    .update({ etapa: 'qualificado', updated_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('etapa', 'novo');
  if (error) throw error;
}

export async function markLeadEncaminhado(conversationId: string): Promise<void> {
  const { error } = await db
    .from('leads')
    .update({ encaminhado: true, updated_at: new Date().toISOString() })
    .eq('conversation_id', conversationId);
  if (error) throw error;
}
