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
// ---------------------------------------------------------------------------
import { db } from '../db/client.js';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { AsaasErro, EVENTOS_COBRANCA, criarWebhook, excluirWebhook, listarCobrancas, listarWebhooks, type Conta } from './client.js';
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
  for (const w of await listarWebhooks(conta)) {
    if (w?.url === url && w?.id) await excluirWebhook(conta, String(w.id)).catch(() => undefined); // troca o antigo deste CRM
  }
  const token = novoTokenWebhook();
  const corpo = { name: 'CRM HENRIQUECER', url, email, enabled: true, interrupted: false, apiVersion: 3, authToken: token, sendType: 'SEQUENTIALLY' };
  let w;
  try {
    w = await criarWebhook(conta, { ...corpo, events: EVENTOS_COBRANCA });
  } catch (err) {
    if (!(err instanceof AsaasErro) || err.status !== 400) throw err;
    w = await criarWebhook(conta, { ...corpo, events: EVENTOS_COBRANCA.slice(0, 8) }); // só os eventos básicos
  }
  return { webhookId: w?.id ? String(w.id) : null, tokenCifrado: cifrar(token) };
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

// ---------- Saúde do aviso (em memória; refeita depois de cada reinício) ----------
const saude = new Map<string, { ok: boolean; em: number }>();
/** true = conferido e funcionando · false = parado · null = ainda não conferido desde o último reinício */
export const webhookSaudavel = (tenantId: string): boolean | null => saude.get(tenantId)?.ok ?? null;
/** Conectou ou desconectou: a próxima conferência começa do zero. */
export const esquecerSaudeWebhook = (tenantId: string): void => void saude.delete(tenantId);

export const AVISO_WEBHOOK_PAROU = 'O Asaas parou de avisar os pagamentos e não consegui religar sozinho. Clique em Desconectar e conecte a conta de novo.';
export const AVISO_CHAVE_INVALIDA = 'A chave do Asaas deixou de valer (foi apagada ou trocada no Asaas). Desconecte e conecte de novo com uma chave nova.';

const INTERVALO_MS = Math.max(Number(process.env.VIGIA_WEBHOOK_MS) || 6 * 3600_000, 2_000);

const gravarAviso = async (tenantId: string, msg: string): Promise<void> => {
  await db.from('crm_asaas_config').update({ ultimo_erro: msg }).eq('tenant_id', tenantId);
};

export type ResultadoVigia = 'ok' | 'recriado' | 'cedo' | 'fora' | 'falhou';

/**
 * Confere o aviso de pagamento de UM escritório e conserta se estiver parado.
 * Nunca lança: qualquer erro vira 'falhou' e fica pro próximo ciclo.
 */
export async function vigiarWebhook(cfgDoCiclo: AsaasCfg): Promise<ResultadoVigia> {
  const tenantId = cfgDoCiclo.tenant_id;
  const ult = saude.get(tenantId);
  if (ult && Date.now() - ult.em < INTERVALO_MS) return 'cedo';
  try {
    const url = urlWebhookAsaas(tenantId);
    const conta = contaDe(cfgDoCiclo);
    if (!conta || !url || !(await moduloLigado(tenantId))) return 'fora';
    let lista: any[];
    try {
      lista = await listarWebhooks(conta);
    } catch (err) {
      if (err instanceof AsaasErro && err.status === 401) {
        saude.set(tenantId, { ok: false, em: Date.now() });
        await gravarAviso(tenantId, AVISO_CHAVE_INVALIDA);
        logger.warn({ tenant: tenantId }, 'Vigia do Asaas: a chave do escritório deixou de valer');
      }
      return 'falhou'; // Asaas fora do ar: tenta de novo no próximo ciclo, sem marcar o horário
    }
    const meu = lista.find((w) => cfgDoCiclo.webhook_id && String(w?.id) === cfgDoCiclo.webhook_id) ?? lista.find((w) => w?.url === url);
    if (meu && meu.url === url && meu.enabled !== false && meu.interrupted !== true) {
      saude.set(tenantId, { ok: true, em: Date.now() });
      if (cfgDoCiclo.ultimo_erro === AVISO_WEBHOOK_PAROU || cfgDoCiclo.ultimo_erro === AVISO_CHAVE_INVALIDA) {
        // só apaga se o aviso na tela ainda for o do vigia (não passa por cima de outro assunto)
        await db.from('crm_asaas_config').update({ ultimo_erro: null }).eq('tenant_id', tenantId).eq('ultimo_erro', cfgDoCiclo.ultimo_erro);
      }
      return 'ok';
    }
    // Sumiu, foi desligado, aponta pra outro endereço ou o Asaas interrompeu a fila: recria.
    // Antes, relê a configuração: se alguém reconectou a conta neste meio-tempo, não mexe.
    const { cfg } = await lerCfg(tenantId);
    if (!cfg || cfg.webhook_id !== cfgDoCiclo.webhook_id || cfg.chave_cifrada !== cfgDoCiclo.chave_cifrada) return 'fora';
    try {
      if (meu?.id) await excluirWebhook(conta, String(meu.id)).catch(() => undefined);
      let email = String((cfg as any).conectado_por ?? '');
      if (!email || email.endsWith('@henriquecer.crm')) {
        const { data: us } = await db.from('crm_usuarios').select('email').eq('tenant_id', tenantId).order('created_at').limit(20);
        email = (us ?? []).map((x: any) => String(x.email)).find((e) => !e.endsWith('@henriquecer.crm')) ?? email;
      }
      const novo = await registrarWebhook(conta, url, email);
      if (!novo.webhookId) throw new Error('o Asaas não devolveu o id do aviso');
      const patch: Record<string, unknown> = { webhook_id: novo.webhookId, webhook_token: novo.tokenCifrado };
      if (cfg.ultimo_erro === AVISO_WEBHOOK_PAROU || cfg.ultimo_erro === AVISO_CHAVE_INVALIDA) patch.ultimo_erro = null;
      // só grava se a conexão ainda é a mesma de quando comecei (ninguém reconectou no meio)
      let q = db.from('crm_asaas_config').update(patch).eq('tenant_id', tenantId).eq('chave_cifrada', cfg.chave_cifrada as string);
      q = cfg.webhook_id ? q.eq('webhook_id', cfg.webhook_id) : q.is('webhook_id', null);
      const { data: gravou, error } = await q.select('tenant_id');
      if (error) throw new Error('vigia_gravar: ' + error.message);
      if (!gravou?.length) {
        await excluirWebhook(conta, novo.webhookId).catch(() => undefined); // reconectaram no meio: o meu sobra, apago
        return 'fora';
      }
      saude.set(tenantId, { ok: true, em: Date.now() });
      logger.warn({ tenant: tenantId, motivo: !meu ? 'sumiu' : meu.interrupted === true ? 'interrompido' : meu.enabled === false ? 'desligado' : 'endereço antigo' }, 'Vigia do Asaas: aviso de pagamento estava parado e foi recriado');
      // repõe o que ficou pra trás enquanto o aviso esteve parado
      try {
        const r = await sincronizarCobrancas(tenantId, { ...cfg, webhook_id: novo.webhookId, webhook_token: novo.tokenCifrado }, conta);
        logger.info({ tenant: tenantId, novas: r.criada, atualizadas: r.atualizada }, 'Vigia do Asaas: cobranças sincronizadas depois de recriar o aviso');
      } catch (err) {
        logger.warn({ tenant: tenantId, err: (err as Error).message }, 'Vigia do Asaas: recriei o aviso, mas a sincronização falhou');
      }
      return 'recriado';
    } catch (err) {
      saude.set(tenantId, { ok: false, em: Date.now() });
      await gravarAviso(tenantId, AVISO_WEBHOOK_PAROU);
      logger.warn({ tenant: tenantId, err: err instanceof AsaasErro ? err.descricao : (err as Error).message }, 'Vigia do Asaas: aviso de pagamento parado e não consegui recriar');
      return 'falhou';
    }
  } catch (err) {
    logger.warn({ tenant: tenantId, err: (err as Error).message }, 'Vigia do Asaas: falha na conferência');
    return 'falhou';
  }
}
