// ============================================================
// Follow-up automático: reengaja leads que pararam de responder.
//
// Cadência (contada a partir da ÚLTIMA mensagem do lead):
//   1º follow-up: 30 min depois  (ainda no calor da conversa)
//   2º follow-up: 1 dia depois   ┐
//   3º follow-up: 2 dias depois  ├─ um por dia
//   4º follow-up: 3 dias depois  ┘
//   5º follow-up: 4 dias depois  (última tentativa — despede e encerra a conversa)
// Um só no mesmo dia e depois um por dia: insistir várias vezes em poucas horas
// com quem parou de responder é o que mais gera bloqueio e denúncia no WhatsApp.
//
// Regras:
// - Só envia se a última mensagem da conversa for da Júria (lead calado).
// - Só envia dentro do horário comercial (08h–20h, horário de Brasília).
// - Se o lead responder, o ciclo zera (touchLeadActivity no webhook).
// - Se o advogado assumir (conversa pausada), follow-ups param.
// - Após o último follow-up a conversa vira "encerrado"; se o lead voltar
//   a escrever, ela reabre automaticamente.
//
// ⚠️ Cuidado com exagero: mensagens proativas em excesso aumentam o risco
// de bloqueio do número pelo WhatsApp. Ajuste OFFSETS_MIN se necessário.
// ============================================================
import { logger } from '../logger.js';
import {
  conversaDeCliente,
  listFollowupCandidates,
  getLastMessage,
  getRecentMessages,
  getTenantById,
  addMessage,
  registerFollowupSent,
  setConversationStatus,
} from '../db/repositories.js';
import { sendText, connectionState } from '../evolution/client.js';
import { buildSystemPrompt } from '../agent/systemPrompt.js';
import { gerar } from '../agent/llm.js';
import { registrarUso } from './auditoria.js';
import type { Tenant } from '../db/types.js';

// Minutos após o último contato do lead para cada tentativa.
const OFFSETS_MIN = [30, 1440, 2880, 4320, 5760];
// Janela permitida para envio (horário local de Brasília).
const HORA_INICIO = 8;
const HORA_FIM = 20;
const FUSO_BRASILIA = -3; // UTC-3
// Espaçamento mínimo entre dois follow-ups na mesma conversa: 20 horas. Garante "no
// máximo um por dia" mesmo quando o primeiro atrasou por cair fora do horário (ex.: lead
// parou às 19h50, o 1º só sai às 8h do dia seguinte — o 2º não pode sair nesse mesmo dia).
const ESPACO_MINIMO_MIN = 20 * 60;
// Intervalo do verificador.
const TICK_MS = 5 * 60 * 1000;


export function iniciarFollowups(): void {
  setInterval(() => {
    tick().catch((err) => logger.error({ err }, 'Erro no ciclo de follow-ups'));
  }, TICK_MS);
  logger.info('Follow-ups automáticos ativados (verificação a cada 5 min)');
}

function dentroDoHorario(): boolean {
  const horaLocal = (new Date().getUTCHours() + 24 + FUSO_BRASILIA) % 24;
  return horaLocal >= HORA_INICIO && horaLocal < HORA_FIM;
}

// Proteção de custo: se o envio falhar (ex.: WhatsApp do escritório
// desconectado), NÃO tentamos de novo a cada 5 min — cada tentativa gera uma
// mensagem nova com a IA e é cobrada. Espera 3h por conversa.
const ESPERA_APOS_FALHA_MS = 3 * 60 * 60 * 1000;
const falhouAte = new Map<string, number>();

async function instanciaConectada(instance: string, cache: Map<string, boolean>): Promise<boolean> {
  if (cache.has(instance)) return cache.get(instance)!;
  let ok = false;
  try {
    const st = await connectionState(instance);
    ok = (st?.instance?.state ?? st?.state) === 'open';
  } catch {
    ok = false;
  }
  if (!ok) logger.warn({ instance }, 'WhatsApp do escritório desconectado — follow-ups desta instância suspensos');
  cache.set(instance, ok);
  return ok;
}

async function tick(): Promise<void> {
  if (!dentroDoHorario()) return;

  const candidatas = await listFollowupCandidates(OFFSETS_MIN.length);
  const conectadas = new Map<string, boolean>();
  for (const conversa of candidatas) {
    if ((falhouAte.get(conversa.id) ?? 0) > Date.now()) continue;
    try {
      await processar(conversa, conectadas);
    } catch (err) {
      falhouAte.set(conversa.id, Date.now() + ESPERA_APOS_FALHA_MS);
      registrarUso({ tipo: 'falha_envio', tenant_id: conversa.tenant_id, conversa_id: conversa.id, ok: false });
      logger.error({ err, conversa: conversa.id }, 'Falha ao processar follow-up (nova tentativa em 3h)');
    }
  }
}

async function processar(conversa: any, conectadas: Map<string, boolean>): Promise<void> {
  const n = conversa.followups_enviados as number; // próximos = n+1
  const base = new Date(conversa.ultimo_contato_lead ?? conversa.created_at).getTime();
  const devidoEm = base + OFFSETS_MIN[n] * 60_000;
  if (Date.now() < devidoEm) return;

  // Espaçamento mínimo entre follow-ups
  if (conversa.ultimo_followup) {
    const ultimo = new Date(conversa.ultimo_followup).getTime();
    if (Date.now() - ultimo < ESPACO_MINIMO_MIN * 60_000) return;
  }

  // Só reengaja se o lead está de fato calado (última msg é da Júria)
  const ultima = await getLastMessage(conversa.id);
  if (!ultima || ultima.role !== 'assistant') return;

  // Cliente fechado não recebe follow-up de triagem. Na dúvida (banco não
  // respondeu), pula esta rodada — a próxima confere de novo.
  if (await conversaDeCliente(conversa.tenant_id, conversa.id, true)) return;

  const tenant = await getTenantById(conversa.tenant_id);
  if (!tenant) return;
  // Só gasta IA se o WhatsApp do escritório estiver conectado.
  if (!(await instanciaConectada(tenant.evolution_instance, conectadas))) return;

  const ehUltimo = n + 1 >= OFFSETS_MIN.length;
  const texto = await gerarMensagem(tenant, conversa.id, n + 1, OFFSETS_MIN.length, ehUltimo);

  const waIdFu = await sendText(tenant.evolution_instance, conversa.contato, texto);
  await addMessage(conversa.id, 'assistant', texto, null, { waId: waIdFu });
  await registerFollowupSent(conversa.id, n + 1);
  if (ehUltimo) await setConversationStatus(conversa.id, 'encerrado');

  logger.info(
    { conversa: conversa.id, tentativa: n + 1, encerrou: ehUltimo },
    'Follow-up enviado',
  );
}

async function gerarMensagem(
  tenant: Tenant,
  conversationId: string,
  tentativa: number,
  total: number,
  ehUltimo: boolean,
): Promise<string> {
  const bruto = await getRecentMessages(conversationId, 20);
  // Mensagens manuais do advogado (via CRM) viram 'assistant' para a IA.
  const historico = bruto.filter((m) => m.role !== 'sistema').map((m) => ({
    role: (m.role === 'advogado' ? 'assistant' : m.role) as 'user' | 'assistant',
    // caminho de arquivo/áudio guardado não vai pra IA
    content: String(m.content ?? '').replace(/\[(arquivo|audio):[^\]]+\]/g, '').trim() || '[anexo]',
  }));
  const instrucao = ehUltimo
    ? 'O cliente está sem responder há bastante tempo. Escreva UMA mensagem curta (máx. 2 frases) e cordial de DESPEDIDA: diga que vai encerrar o atendimento por enquanto para não incomodar, e que ele pode chamar a qualquer momento para retomar. Não use ferramentas. Responda apenas com a mensagem.'
    : `O cliente está sem responder há algum tempo (tentativa ${tentativa} de ${total} de reengajamento). Escreva UMA mensagem curta (máx. 2 frases), cordial e leve, retomando o assunto da conversa e convidando a pessoa a continuar. Varie a abordagem em relação às mensagens anteriores. Não use ferramentas. Responda apenas com a mensagem.`;

  try {
    const r = await gerar({
      system: buildSystemPrompt(tenant),
      historico: [
        ...historico,
        { role: 'user' as const, content: `[instrução interna da plataforma — o cliente NÃO enviou mensagem] ${instrucao}` },
      ],
      usarFerramenta: false,
      maxTokens: 1024,
      rotulo: tenant.evolution_instance,
      auditoria: { tipo: 'followup', tenantId: tenant.id, conversaId: conversationId },
    });
    const texto = r.texto;
    if (texto) return texto;
  } catch (err) {
    logger.error({ err }, 'Falha ao gerar follow-up com IA — usando fallback');
  }

  // Fallback simples caso a IA falhe
  return ehUltimo
    ? 'Para não te incomodar, vou encerrar nosso atendimento por enquanto. Quando quiser retomar, é só me chamar por aqui! 😊'
    : 'Oi! Passando para saber se você ainda tem interesse em continuar nosso atendimento. Estou por aqui! 😊';
}
