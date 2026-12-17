// ---------------------------------------------------------------------------
// Vigia da baixa automática.
//
// A baixa automática depende de o Asaas avisar este servidor a cada pagamento
// (webhook). Esse aviso pode parar sem ninguém perceber: o Asaas interrompe a
// fila depois de várias falhas seguidas, alguém apaga o webhook no painel de
// lá, ou a chave é revogada. A tela continuaria dizendo "ligada" e as parcelas
// ficariam pendentes mesmo com o cliente tendo pago.
//
// De tempos em tempos (6 horas por escritório) o vigia pergunta ao Asaas se o
// aviso deste CRM continua lá e funcionando. Se não estiver, recria e busca as
// cobranças dos últimos 90 dias pra repor o que ficou pra trás. Se não
// conseguir, a tela passa a mostrar "Baixa automática desligada" com o motivo.
//
// Regras de cuidado:
//  • só é "saudável" o aviso cujo id E cujo token este CRM tem guardados;
//  • aviso nosso apontando pra OUTRO endereço não é apagado (pode ser outra
//    instalação usando o mesmo banco): só avisa na tela;
//  • Asaas fora do ar não vira "parado": tenta de novo mais tarde, com folga;
//  • toda gravação confere que a conexão ainda é a mesma de quando o vigia leu.
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { AsaasErro, EVENTOS_COBRANCA, criarWebhook, excluirWebhook, listarCobrancas, listarWebhooks, listarWebhooksEstrito, type Conta } from './client.js';
import { cifrar, novoTokenWebhook } from './cofre.js';
import { type AsaasCfg, aplicarCobranca, contaDe, hojeBRT, lerCfg, moduloLigado } from './servico.js';

/** Endereço público onde o Asaas avisa os pagamentos deste escritório (null = servidor sem endereço público). */
export const urlWebhookAsaas = (tenantId: string): string | null =>
  config.urlExterna ? `${config.urlExterna}/webhook/asaas/${tenantId}` : null;

/**
 * Cria o aviso de pagamento deste CRM na conta do Asaas, apagando antes o que já
 * existir com o mesmo endereço. Lança AsaasErro se o Asaas recusar.
 */
export async function registrarWebhook(conta: Conta, url: string, email: string): Promise<{ webhookId: string | null; tokenCifrado: string }> {
  // o token é sorteado e cifrado ANTES de o aviso existir: nunca sobra aviso criado sem token guardável
  const token = novoTokenWebhook();
  const tokenCifrado = cifrar(token);
  for (const w of await listarWebhooks(conta)) {
    if (w?.url === url && w?.id) await excluirWebhook(conta, String(w.id)).catch(() => undefined); // troca o antigo deste CRM
  }
  const corpo = { name: 'CRM HENRIQUECER', url, email, enabled: true, interrupted: false, apiVersion: 3, authToken: token, sendType: 'SEQUENTIALLY' };
  let w;
  try {
    w = await criarWebhook(conta, { ...corpo, events: EVENTOS_COBRANCA });
  } catch (err) {
    if (!(err instanceof AsaasErro) || err.status !== 400) throw err;
    w = await criarWebhook(conta, { ...corpo, events: EVENTOS_COBRANCA.slice(0, 8) }); // só os eventos básicos
  }
  return { webhookId: w?.id ? String(w.id) : null, tokenCifrado };
}

export interface ResumoSinc {
  criada: number;
  atualizada: number;
  removida: number;
  ignorada: number;
  incompleta: boolean;
}

/** Busca no Asaas as cobranças dos últimos 90 dias e aplica cada uma (o botão "Sincronizar agora"). */
export async function sincronizarCobrancas(tenantId: string, cfg: AsaasCfg, conta: Conta, cont: ResumoSinc = { criada: 0, atualizada: 0, removida: 0, ignorada: 0, incompleta: false }): Promise<ResumoSinc> {
  const desde = new Date(Date.parse(hojeBRT()) - 90 * 86400_000).toISOString().slice(0, 10);
  for (let offset = 0; ; offset += 100) {
    if (offset >= 1000) {
      cont.incompleta = true; // conta grande: o resto entra pelos avisos do Asaas
      break;
    }
    const pagina = await listarCobrancas(conta, offset, desde);
    for (const p of pagina?.data ?? []) cont[await aplicarCobranca(tenantId, cfg, 'SYNC', p)]++;
    if (!pagina?.hasMore) break;
  }
  return cont;
}

/** Escritórios com uma sincronização rodando agora (botão da tela ou vigia): uma por vez. */
export const sincronizando = new Set<string>();

/** Sincroniza sem segurar quem chamou. Se já tem uma rodando pro escritório, não faz nada. */
export function sincronizarEmSegundoPlano(tenantId: string, cfg: AsaasCfg, conta: Conta, motivo: string): void {
  if (sincronizando.has(tenantId)) return;
  sincronizando.add(tenantId);
  void sincronizarCobrancas(tenantId, cfg, conta)
    .then((r) => logger.info({ tenant: tenantId, motivo, novas: r.criada, atualizadas: r.atualizada, incompleta: r.incompleta }, 'Asaas: cobranças sincronizadas em segundo plano'))
    .catch((err) => logger.warn({ tenant: tenantId, motivo, err: err instanceof AsaasErro ? err.descricao : (err as Error)?.message }, 'Asaas: sincronização em segundo plano falhou'))
    .finally(() => sincronizando.delete(tenantId));
}

// ---------- Estado em memória (refeito depois de cada reinício) ----------
const saude = new Map<string, boolean>();
/** quando cada escritório pode ser conferido de novo */
const proxima = new Map<string, number>();
/** Asaas sem responder: depois de 2 falhas seguidas, ninguém é conferido por um tempo */
const disjuntor = { seguidas: 0, ate: 0 };

/** true = conferido e funcionando · false = parado · null = ainda não conferido desde o último reinício */
export const webhookSaudavel = (tenantId: string): boolean | null => saude.get(tenantId) ?? null;
/** Conectou ou desconectou: a próxima conferência começa do zero. */
export function esquecerSaudeWebhook(tenantId: string): void {
  saude.delete(tenantId);
  proxima.delete(tenantId);
}
/** Algo estranho aconteceu (ex.: o Asaas recusou a chave ao processar um evento): confere no próximo ciclo. */
export const pedirConferenciaWebhook = (tenantId: string): void => void proxima.delete(tenantId);

export const AVISO_WEBHOOK_PAROU = 'O Asaas parou de avisar os pagamentos e não consegui religar sozinho. Clique em Desconectar e conecte a conta de novo.';
export const AVISO_CHAVE_INVALIDA = 'A chave do Asaas deixou de valer (foi apagada ou trocada no Asaas). Desconecte e conecte de novo com uma chave nova.';
/** Avisos gravados na hora de conectar, quando o aviso de pagamento não pôde ser criado (o vigia cria depois e limpa). */
export const AVISO_CONEXAO_SEM_WEBHOOK = 'conectei, mas não consegui criar o aviso automático no Asaas';

const INTERVALO_MS = Math.max(Number(process.env.VIGIA_WEBHOOK_MS) || 6 * 3600_000, 2_000);
/** Folga pra tentar de novo quando não deu pra conferir ou consertar (Asaas fora do ar, módulo desligado…). */
const RETENTATIVA_MS = Math.min(INTERVALO_MS, 20 * 60_000);

/** O aviso que está na tela é um dos que o vigia pode limpar quando tudo volta ao normal? */
const avisoDoVigia = (msg: string | null | undefined): boolean =>
  !!msg && (msg === AVISO_WEBHOOK_PAROU || msg === AVISO_CHAVE_INVALIDA || msg.startsWith(AVISO_CONEXAO_SEM_WEBHOOK));

/** Grava o motivo na tela e marca como parado — só se a conexão ainda é a mesma que o vigia leu. */
async function marcarParado(cfg: AsaasCfg, msg: string): Promise<void> {
  const { data, error } = await db
    .from('crm_asaas_config')
    .update({ ultimo_erro: msg })
    .eq('tenant_id', cfg.tenant_id)
    .eq('chave_cifrada', cfg.chave_cifrada as string)
    .select('tenant_id');
  if (!error && data?.length) saude.set(cfg.tenant_id, false);
}

/** Quem aparece como contato do aviso no Asaas: quem conectou, ou o primeiro usuário de verdade do escritório. */
async function emailDoEscritorio(cfg: AsaasCfg): Promise<string> {
  const email = String(cfg.conectado_por ?? '');
  if (email && !email.endsWith('@henriquecer.crm')) return email;
  const { data } = await db.from('crm_usuarios').select('email').eq('tenant_id', cfg.tenant_id).order('created_at').limit(20);
  return (data ?? []).map((x: any) => String(x.email ?? '')).find((e) => e && !e.endsWith('@henriquecer.crm')) ?? email;
}

export type ResultadoVigia = 'ok' | 'recriado' | 'cedo' | 'fora' | 'falhou';

/**
 * Confere o aviso de pagamento de UM escritório e conserta se estiver parado.
 * Nunca lança: qualquer erro vira 'falhou' e fica pra uma próxima vez.
 */
export async function vigiarWebhook(cfgDoCiclo: AsaasCfg): Promise<ResultadoVigia> {
  const tenantId = cfgDoCiclo.tenant_id;
  if (process.env.VIGIA_WEBHOOK === 'off') return 'fora';
  const agora = Date.now();
  if ((proxima.get(tenantId) ?? 0) > agora || disjuntor.ate > agora) return 'cedo';
  proxima.set(tenantId, agora + RETENTATIVA_MS); // qualquer saída sem resultado definitivo tenta de novo depois desta folga
  let novoId: string | null = null;
  let conta: Conta | null = null;
  let cfg: AsaasCfg | null = null;
  let recriando = false; // já comecei a mexer no aviso do escritório?
  try {
    const url = urlWebhookAsaas(tenantId);
    // relê a configuração: o ciclo pode ter começado minutos atrás e o escritório reconectado nesse meio-tempo
    cfg = (await lerCfg(tenantId)).cfg;
    conta = contaDe(cfg);
    if (!cfg || !conta || !url || !(await moduloLigado(tenantId))) return 'fora';

    let lista: any[] | null;
    try {
      lista = await listarWebhooksEstrito(conta);
      disjuntor.seguidas = 0;
    } catch (err) {
      if (err instanceof AsaasErro && err.status === 401) {
        await marcarParado(cfg, AVISO_CHAVE_INVALIDA);
        proxima.set(tenantId, agora + INTERVALO_MS);
        logger.warn({ tenant: tenantId }, 'Vigia do Asaas: a chave do escritório deixou de valer');
        return 'falhou';
      }
      // Asaas sem responder: depois de 2 seguidas, dá um tempo pra todo mundo (não segura o ciclo dos lembretes)
      if (err instanceof AsaasErro && err.status === 0 && ++disjuntor.seguidas >= 2) {
        disjuntor.ate = agora + RETENTATIVA_MS;
        disjuntor.seguidas = 0;
      }
      return 'falhou';
    }
    if (!lista) {
      logger.warn({ tenant: tenantId }, 'Vigia do Asaas: a lista de avisos veio num formato inesperado — não mexi em nada');
      return 'falhou';
    }

    const meu = cfg.webhook_id ? lista.find((w) => String(w?.id) === cfg!.webhook_id) : undefined;
    if (meu && meu.url && meu.url !== url) {
      // Nosso aviso aponta pra outro endereço (o domínio mudou, ou outra instalação usa este banco).
      // Não apago nem troco: quem resolve é reconectar, de propósito.
      await marcarParado(cfg, AVISO_WEBHOOK_PAROU);
      proxima.set(tenantId, agora + INTERVALO_MS);
      logger.warn({ tenant: tenantId }, 'Vigia do Asaas: o aviso deste escritório aponta pra outro endereço — não mexi');
      return 'falhou';
    }
    if (meu && cfg.webhook_token && meu.enabled !== false && meu.interrupted !== true) {
      saude.set(tenantId, true);
      proxima.set(tenantId, agora + INTERVALO_MS);
      // sobras com o nosso endereço e token que ninguém tem (criação que caiu no meio): só geram erro, apago
      for (const w of lista) {
        if (w?.url === url && w?.id && String(w.id) !== cfg.webhook_id) await excluirWebhook(conta, String(w.id)).catch(() => undefined);
      }
      if (avisoDoVigia(cfg.ultimo_erro)) {
        // só apaga se o aviso na tela ainda for esse (não passa por cima de outro assunto)
        await db.from('crm_asaas_config').update({ ultimo_erro: null }).eq('tenant_id', tenantId).eq('ultimo_erro', cfg.ultimo_erro as string);
        // a chave tinha deixado de valer: os eventos desse período se perderam — repõe
        if (cfg.ultimo_erro === AVISO_CHAVE_INVALIDA) sincronizarEmSegundoPlano(tenantId, cfg, conta, 'chave voltou a valer');
      }
      return 'ok';
    }

    // Sumiu, foi desligado, o Asaas interrompeu a fila, ou o token guardado não confere: recria.
    recriando = true;
    if (meu?.id) await excluirWebhook(conta, String(meu.id)).catch(() => undefined);
    const novo = await registrarWebhook(conta, url, await emailDoEscritorio(cfg));
    novoId = novo.webhookId;
    if (!novoId) throw new Error('o Asaas não devolveu o id do aviso');
    const patch: Record<string, unknown> = { webhook_id: novoId, webhook_token: novo.tokenCifrado };
    if (avisoDoVigia(cfg.ultimo_erro)) patch.ultimo_erro = null;
    // só grava se a conexão ainda é a mesma de quando li (ninguém reconectou no meio)
    let q = db.from('crm_asaas_config').update(patch).eq('tenant_id', tenantId).eq('chave_cifrada', cfg.chave_cifrada as string);
    q = cfg.webhook_id ? q.eq('webhook_id', cfg.webhook_id) : q.is('webhook_id', null);
    const { data: gravou, error } = await q.select('tenant_id');
    if (error) throw new Error('vigia_gravar: ' + error.message);
    if (!gravou?.length) {
      await excluirWebhook(conta, novoId).catch(() => undefined); // reconectaram no meio: o meu sobra, apago
      return 'fora';
    }
    novoId = null; // já está guardado: daqui pra frente não é mais sobra
    saude.set(tenantId, true);
    proxima.set(tenantId, agora + INTERVALO_MS);
    logger.warn(
      { tenant: tenantId, motivo: !meu ? 'sumiu' : meu.interrupted === true ? 'interrompido' : meu.enabled === false ? 'desligado' : 'token não confere' },
      'Vigia do Asaas: aviso de pagamento estava parado e foi recriado',
    );
    // repõe o que ficou pra trás enquanto o aviso esteve parado (sem segurar o ciclo)
    sincronizarEmSegundoPlano(tenantId, { ...cfg, webhook_id: String(patch.webhook_id), webhook_token: novo.tokenCifrado }, conta, 'aviso recriado');
    return 'recriado';
  } catch (err) {
    // criei um aviso no Asaas e não consegui guardar: apago, senão fica um aviso com token que ninguém tem
    if (novoId && conta) await excluirWebhook(conta, novoId).catch(() => undefined);
    const chaveMorta = err instanceof AsaasErro && err.status === 401;
    if (cfg?.chave_cifrada && (recriando || chaveMorta)) {
      // parei no meio de recriar: o escritório pode estar sem aviso nenhum — a tela não pode dizer "ligada"
      saude.set(tenantId, false);
      const semResposta = err instanceof AsaasErro && err.status === 0; // Asaas fora do ar: tento de novo logo, sem assustar na tela
      if (!semResposta) await marcarParado(cfg, chaveMorta ? AVISO_CHAVE_INVALIDA : AVISO_WEBHOOK_PAROU).catch(() => undefined);
    }
    logger.warn({ tenant: tenantId, err: err instanceof AsaasErro ? err.descricao : (err as Error)?.message }, 'Vigia do Asaas: não consegui conferir ou recriar o aviso de pagamento');
    return 'falhou';
  }
}
