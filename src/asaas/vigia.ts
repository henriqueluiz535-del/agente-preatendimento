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
// MODOS (variável VIGIA_WEBHOOK no .env):
//  • observar (padrão): só confere e guarda o que viu pra mostrar na tela. Não altera nada
//    no Asaas nem no banco. É o modo da primeira publicação, porque o formato da resposta
//    do Asaas ainda não foi conferido numa conta real;
//  • consertar: recria o aviso parado e repõe os pagamentos, como descrito acima;
//  • off: desligado.
//
// ANTES DE LIGAR O MODO CONSERTAR em produção (pontos da terceira revisão, ainda em aberto):
//  1. conferir numa conta real o formato de GET /webhooks (código na tela, modo observar);
//  2. aviso interrompido: preferir reativar (enabled/interrupted) a apagar e recriar — apagar
//     pode descartar os eventos que o Asaas tem na fila daquele aviso;
//  3. conserto rodando ao mesmo tempo que uma conexão/desconexão: pode apagar o aviso recém-criado
//     ou deixar um sobrando — conferir a geração antes de apagar e depois de criar;
//  4. um 401 no meio do conserto marca "chave sem valer" na primeira vez (a regra dos dois seguidos
//     só vale pra listagem); a régua, ao limpar o erro dela, apaga também o aviso do vigia.
//
// Regras de cuidado:
//  • só é "saudável" o aviso cujo id E cujo token este CRM tem guardados;
//  • aviso nosso apontando pra OUTRO endereço não é apagado nem trocado (pode ser
//    outra instalação usando o mesmo banco): só fica registrado;
//  • um 401 sozinho não vira "chave sem valer": só o segundo seguido;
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
export async function sincronizarCobrancas(
  tenantId: string,
  cfg: AsaasCfg,
  conta: Conta,
  cont: ResumoSinc = { criada: 0, atualizada: 0, removida: 0, ignorada: 0, incompleta: false },
  /** REPARO = só atualiza o que já existe no CRM (não importa cobrança nova). continuar() falso = para no meio. */
  opcoes: { evento?: 'SYNC' | 'REPARO'; continuar?: () => boolean } = {},
): Promise<ResumoSinc> {
  const desde = new Date(Date.parse(hojeBRT()) - 90 * 86400_000).toISOString().slice(0, 10);
  for (let offset = 0; ; offset += 100) {
    if (offset >= 1000) {
      cont.incompleta = true; // conta grande: o resto entra pelos avisos do Asaas
      break;
    }
    const pagina = await listarCobrancas(conta, offset, desde);
    for (const p of pagina?.data ?? []) {
      if (opcoes.continuar && !opcoes.continuar()) return cont; // desconectaram ou trocaram a conta no meio
      cont[await aplicarCobranca(tenantId, cfg, opcoes.evento ?? 'SYNC', p)]++;
    }
    if (!pagina?.hasMore) break;
  }
  return cont;
}

/** Escritórios com uma sincronização rodando agora (botão da tela ou vigia): uma por vez. */
export const sincronizando = new Set<string>();

/** Muda toda vez que o escritório conecta ou desconecta: sincronização antiga em andamento percebe e para. */
const geracao = new Map<string, number>();
export const geracaoAsaas = (tenantId: string): number => geracao.get(tenantId) ?? 0;

/**
 * Repõe, sem segurar quem chamou, as baixas que se perderam (aviso parado, chave sem valer,
 * conta desconectada). Só ATUALIZA parcelas que já existem no CRM — não importa cobrança nova.
 * Se já tem uma sincronização rodando pro escritório, não faz nada.
 */
export function sincronizarEmSegundoPlano(tenantId: string, cfg: AsaasCfg, conta: Conta, motivo: string): void {
  if (sincronizando.has(tenantId)) return;
  sincronizando.add(tenantId);
  const g = geracao.get(tenantId) ?? 0;
  void sincronizarCobrancas(tenantId, cfg, conta, undefined, { evento: 'REPARO', continuar: () => (geracao.get(tenantId) ?? 0) === g })
    .then((r) => logger.info({ tenant: tenantId, motivo, novas: r.criada, atualizadas: r.atualizada, incompleta: r.incompleta }, 'Asaas: cobranças sincronizadas em segundo plano'))
    .catch((err) => logger.warn({ tenant: tenantId, motivo, err: err instanceof AsaasErro ? err.descricao : (err as Error)?.message }, 'Asaas: sincronização em segundo plano falhou'))
    .finally(() => sincronizando.delete(tenantId));
}

// ---------- Estado em memória (refeito depois de cada reinício) ----------
const saude = new Map<string, boolean>();
/** quando cada escritório pode ser conferido de novo */
const proxima = new Map<string, number>();
/** Asaas sem responder: depois de 2 falhas seguidas, ninguém daquele ambiente é conferido por um tempo */
const disjuntor: Record<string, { seguidas: number; ate: number }> = {};
const disj = (ambiente: string | null | undefined): { seguidas: number; ate: number } => (disjuntor[ambiente || '?'] ??= { seguidas: 0, ate: 0 });

/** O que o vigia viu na última conferência (sem segredo nenhum) — a tela mostra pra quem administra. */
export interface DiagnosticoWebhook {
  em: string;
  modo: 'observar' | 'consertar';
  ok: boolean;
  motivo: 'ok' | 'campos diferentes' | 'outro endereço' | 'sumiu' | 'sem token' | 'interrompido' | 'desligado' | 'chave recusada' | 'formato inesperado' | 'erro do Asaas' | 'sem resposta';
  faria: 'nada' | 'recriar' | 'reconectar';
  /** resumo técnico curto, pra conferir o formato da resposta do Asaas numa conta de verdade */
  codigo: string;
}
const diagnosticos = new Map<string, DiagnosticoWebhook>();
export const diagnosticoWebhook = (tenantId: string): DiagnosticoWebhook | null => diagnosticos.get(tenantId) ?? null;
/** O conserto automático está ligado neste servidor? (o padrão é só observar) */
export const vigiaConserta = (): boolean => modoVigia() === 'consertar';
const modoVigia = (): 'off' | 'observar' | 'consertar' => {
  const m = String(process.env.VIGIA_WEBHOOK ?? '').trim().toLowerCase();
  return m === 'off' ? 'off' : m === 'consertar' ? 'consertar' : 'observar';
};

/** true = conferido e funcionando · false = parado · null = ainda não conferido desde o último reinício */
export const webhookSaudavel = (tenantId: string): boolean | null => saude.get(tenantId) ?? null;
/** Conectou ou desconectou: a próxima conferência começa do zero. */
export function esquecerSaudeWebhook(tenantId: string): void {
  saude.delete(tenantId);
  proxima.delete(tenantId);
  diagnosticos.delete(tenantId);
  recusas.delete(tenantId);
  geracao.set(tenantId, (geracao.get(tenantId) ?? 0) + 1);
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

/** Dois endereços são o mesmo, tirando diferença de escrita (maiúsculas no domínio, barra no fim)? */
function mesmoEndereco(a: string, b: string): boolean {
  if (a === b) return true;
  try {
    const x = new URL(a);
    const y = new URL(b);
    const cam = (u: URL): string => decodeURIComponent(u.pathname).replace(/\/+$/, '');
    return x.protocol === y.protocol && x.host.toLowerCase() === y.host.toLowerCase() && cam(x) === cam(y);
  } catch {
    return false;
  }
}

export type ResultadoVigia = 'ok' | 'recriado' | 'observado' | 'cedo' | 'fora' | 'falhou';

/** 401 seguidos na conferência, por escritório: um só pode ser passageiro, não vira "chave sem valer" */
const recusas = new Map<string, number>();
const tem = (o: any, campo: string): string => (o && typeof o === 'object' && campo in o ? '1' : '0');
const sn = (v: unknown): string => (v === true ? '1' : v === false ? '0' : '-');

function anotar(tenantId: string, modo: 'observar' | 'consertar', d: Omit<DiagnosticoWebhook, 'em' | 'modo'>): void {
  diagnosticos.set(tenantId, { em: new Date().toISOString(), modo, ...d });
}

/**
 * Confere o aviso de pagamento de UM escritório. No modo "consertar", recria o que estiver parado;
 * no modo "observar" (padrão), só guarda o que viu. Nunca lança: qualquer erro vira 'falhou'.
 */
export async function vigiarWebhook(cfgDoCiclo: AsaasCfg): Promise<ResultadoVigia> {
  const tenantId = cfgDoCiclo.tenant_id;
  const modo = modoVigia();
  if (modo === 'off') return 'fora';
  const agora = Date.now();
  if ((proxima.get(tenantId) ?? 0) > agora || disj(cfgDoCiclo.ambiente).ate > agora) return 'cedo';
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
    const dj = disj(cfg.ambiente);
    // estava parado antes desta conferência? (se voltar a funcionar, repõe as baixas perdidas)
    const estavaParado = saude.get(tenantId) === false || avisoDoVigia(cfg.ultimo_erro);

    let lista: any[] | null;
    let forma = '';
    try {
      ({ lista, forma } = await listarWebhooksEstrito(conta));
      dj.seguidas = 0;
    } catch (err) {
      const status = err instanceof AsaasErro ? err.status : -1;
      if (status > 0) dj.seguidas = 0; // o Asaas respondeu: não está fora do ar
      if (status !== 401) {
        // recusa de verdade (403, 404…) sempre fica registrada; queda passageira só se ainda não havia nada pra mostrar
        const passageiro = status <= 0 || status === 429 || status >= 500;
        if (!passageiro || !diagnosticos.has(tenantId)) {
          anotar(tenantId, modo, { ok: false, motivo: status > 0 ? 'erro do Asaas' : 'sem resposta', faria: 'nada', codigo: 'H' + (status > 0 ? status : 0) });
        }
        logger.warn({ tenant: tenantId, modo, status }, 'Vigia do Asaas: não consegui listar os avisos de pagamento');
      }
      if (status === 401) {
        // Um 401 sozinho pode ser passageiro: só vira "chave sem valer" no segundo seguido, e a
        // conferência continua na folga curta — quando a chave voltar a valer, a tela se corrige logo.
        const n = (recusas.get(tenantId) ?? 0) + 1;
        recusas.set(tenantId, n);
        anotar(tenantId, modo, { ok: false, motivo: 'chave recusada', faria: 'reconectar', codigo: 'K' + n });
        logger.warn({ tenant: tenantId, seguidas: n, modo }, 'Vigia do Asaas: o Asaas recusou a chave do escritório');
        if (modo === 'consertar' && n >= 2) await marcarParado(cfg, AVISO_CHAVE_INVALIDA);
        return 'falhou';
      }
      // Asaas sem responder: depois de 2 seguidas, dá um tempo pra quem usa esse ambiente (não segura o ciclo dos lembretes)
      if (status <= 0 && ++dj.seguidas >= 2) {
        dj.ate = agora + RETENTATIVA_MS;
        dj.seguidas = 0;
      }
      return 'falhou';
    }
    recusas.delete(tenantId);
    if (!lista) {
      anotar(tenantId, modo, { ok: false, motivo: 'formato inesperado', faria: 'nada', codigo: ('F ' + forma).slice(0, 60) });
      logger.warn({ tenant: tenantId, modo, forma }, 'Vigia do Asaas: a lista de avisos veio num formato inesperado — não mexi em nada');
      return 'falhou';
    }

    const meu = cfg.webhook_id ? lista.find((w) => String(w?.id) === cfg!.webhook_id) : undefined;
    // O aviso guardado aqui aparece lá com OUTRO endereço? Pode ser o Asaas escrevendo o endereço de
    // outro jeito, o domínio ter mudado, ou outra instalação usando este banco. Em nenhum desses casos
    // o vigia deve apagar ou trocar o aviso: só registra, e segue olhando se ele está ligado.
    const outroEndereco = !!(meu && meu.url && !mesmoEndereco(String(meu.url), url));
    const saudavel = !!(meu && cfg.webhook_token && ((meu.enabled !== false && meu.interrupted !== true) || outroEndereco));
    // "ok" de verdade só com o Asaas DIZENDO ligado e não interrompido. Se esses campos não vierem
    // (nome diferente do que eu espero), não afirmo nada na tela: fica "a confirmar", com o código.
    const confirmado = !!meu && meu.enabled === true && meu.interrupted === false;
    const motivo: DiagnosticoWebhook['motivo'] = saudavel
      ? outroEndereco
        ? 'outro endereço'
        : confirmado
          ? 'ok'
          : 'campos diferentes'
      : !meu
        ? 'sumiu'
        : !cfg.webhook_token
          ? 'sem token'
          : meu.interrupted === true
            ? 'interrompido'
            : 'desligado';
    // N itens · A achei o meu · U mesmo endereço · L ligado · I interrompido · T token guardado ·
    // C quais campos existem no primeiro item (id, url, enabled, interrupted)
    const p0 = lista[0];
    const codigo =
      `N${lista.length} A${meu ? 1 : 0} U${meu ? (outroEndereco ? 0 : meu.url ? 1 : '-') : '-'} L${sn(meu?.enabled)} I${sn(meu?.interrupted)} T${cfg.webhook_token ? 1 : 0}` +
      ` C${tem(p0, 'id')}${tem(p0, 'url')}${tem(p0, 'enabled')}${tem(p0, 'interrupted')}`;
    anotar(tenantId, modo, { ok: saudavel, motivo, faria: saudavel ? 'nada' : 'recriar', codigo });
    if (!saudavel || outroEndereco || modo === 'observar') {
      logger[saudavel && !outroEndereco ? 'info' : 'warn'](
        { tenant: tenantId, modo, motivo, codigo, campos: p0 && typeof p0 === 'object' ? Object.keys(p0).slice(0, 30) : [] },
        'Vigia do Asaas: conferência do aviso de pagamento',
      );
    }

    if (modo === 'observar') {
      // primeira fase: só olha. Não apaga, não recria, não grava nada, não muda o que a tela diz.
      proxima.set(tenantId, agora + INTERVALO_MS);
      return saudavel ? 'ok' : 'observado';
    }

    if (saudavel) {
      saude.set(tenantId, true);
      proxima.set(tenantId, agora + INTERVALO_MS);
      // sobras com o nosso endereço e token que ninguém tem (criação que caiu no meio): só geram erro, apago
      for (const w of lista) {
        if (!outroEndereco && w?.url === url && w?.id && String(w.id) !== cfg.webhook_id) await excluirWebhook(conta, String(w.id)).catch(() => undefined);
      }
      if (avisoDoVigia(cfg.ultimo_erro)) {
        // só apaga se o aviso na tela ainda for esse (não passa por cima de outro assunto)
        await db.from('crm_asaas_config').update({ ultimo_erro: null }).eq('tenant_id', tenantId).eq('ultimo_erro', cfg.ultimo_erro as string);
      }
      // esteve parado (chave sem valer, aviso que não pôde ser recriado): os eventos desse período se perderam — repõe
      if (estavaParado) sincronizarEmSegundoPlano(tenantId, cfg, conta, 'voltou a funcionar');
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
    logger.warn({ tenant: tenantId, motivo }, 'Vigia do Asaas: aviso de pagamento estava parado e foi recriado');
    // repõe o que ficou pra trás enquanto o aviso esteve parado (sem segurar o ciclo)
    sincronizarEmSegundoPlano(tenantId, { ...cfg, webhook_id: String(patch.webhook_id), webhook_token: novo.tokenCifrado }, conta, 'aviso recriado');
    return 'recriado';
  } catch (err) {
    // criei um aviso no Asaas e não consegui guardar: apago, senão fica um aviso com token que ninguém tem
    if (novoId && conta) await excluirWebhook(conta, novoId).catch(() => undefined);
    const status = err instanceof AsaasErro ? err.status : -1;
    const chaveMorta = status === 401;
    if (modo === 'consertar' && cfg?.chave_cifrada && (recriando || chaveMorta)) {
      // parei no meio de recriar: o escritório pode estar sem aviso nenhum — a tela não pode dizer "ligada"
      saude.set(tenantId, false);
      const semResposta = status === 0; // Asaas fora do ar: tento de novo logo, sem assustar na tela
      if (!semResposta) await marcarParado(cfg, chaveMorta ? AVISO_CHAVE_INVALIDA : AVISO_WEBHOOK_PAROU).catch(() => undefined);
      // o Asaas recusou o pedido em si (dado inválido, sem permissão): insistir a cada 20 minutos não muda nada
      if (status >= 400 && status < 500 && status !== 401 && status !== 429) proxima.set(tenantId, agora + INTERVALO_MS);
    }
    logger.warn({ tenant: tenantId, err: err instanceof AsaasErro ? err.descricao : (err as Error)?.message }, 'Vigia do Asaas: não consegui conferir ou recriar o aviso de pagamento');
    return 'falhou';
  }
}
