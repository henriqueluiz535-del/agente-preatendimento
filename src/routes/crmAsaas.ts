// ---------------------------------------------------------------------------
// Asaas no CRM — rotas da tela (Financeiro › Asaas) e o webhook que o Asaas
// chama quando uma cobrança muda.
//
// Quem pode: ver exige Financeiro "vê"; gerar/vincular exige "vê e edita";
// conectar a conta, o WhatsApp de avisos e mexer na régua é só do
// administrador do escritório. Tudo fecha quando o módulo está desligado.
// A chave da API nunca volta pra tela (só os 4 últimos caracteres).
// ---------------------------------------------------------------------------
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { usuarioPorToken, type CrmUsuario } from '../crm/auth.js';
import { podeVerFinanceiro, podeEditarFinanceiro, ehAdmin, ehSuporteHenriquecer } from '../crm/permissoes.js';
import { createInstance, connectInstance, logoutInstance } from '../evolution/client.js';
import { cifrar, decifrar, iguais } from '../asaas/cofre.js';
import {
  AsaasErro,
  atualizarCliente,
  obterCobranca,
  excluirWebhook,
  validarChave,
} from '../asaas/client.js';
import { UUID_RE, aplicarCobranca, contaEhOutra, soltarVinculosDaContaAntiga, contaDe, gerarCobranca, lerCfg, moduloLigado, type AsaasCfg } from '../asaas/servico.js';
import { enviarPushTenant } from '../core/push.js';
import {
  AVISO_CHAVE_INVALIDA,
  AVISO_CONEXAO_SEM_WEBHOOK,
  diagnosticoWebhook,
  esquecerSaudeWebhook,
  geracaoAsaas,
  pedirConferenciaWebhook,
  registrarWebhook,
  sincronizando,
  sincronizarCobrancas,
  sincronizarEmSegundoPlano,
  urlWebhookAsaas,
  vigiaConserta,
  vigiarWebhook,
  webhookSaudavel,
} from '../asaas/vigia.js';
import { canalDeEnvio, chavesDesconhecidas, estadoAvisos, nomeInstanciaAvisos, normalizarRegua, pendenciasDeHoje } from '../asaas/regua.js';

type Nivel = 've' | 'edita' | 'admin';

/** Devolve o usuário se ele pode; senão já respondeu (401/403) e devolve null. */
async function auth(req: FastifyRequest, reply: FastifyReply, nivel: Nivel): Promise<CrmUsuario | null> {
  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const u = await usuarioPorToken(token);
  if (!u) {
    reply.code(401).send({ error: 'não autorizado' });
    return null;
  }
  if (!podeVerFinanceiro(u)) {
    reply.code(403).send({ error: 'seu acesso não inclui o Financeiro', semAcesso: true });
    return null;
  }
  // A conta de suporte da agência só CONSULTA o Asaas do escritório. Conectar a conta, gerar
  // cobrança, vincular e configurar são atos do próprio escritório: o dinheiro é dele.
  if (nivel !== 've' && ehSuporteHenriquecer(u)) {
    reply.code(403).send({ error: 'o suporte só consulta o Asaas — quem conecta e cobra é o administrador do escritório' });
    return null;
  }
  if (nivel !== 've' && !podeEditarFinanceiro(u)) {
    reply.code(403).send({ error: 'seu acesso ao Financeiro é só de consulta', semAcesso: true });
    return null;
  }
  if (nivel === 'admin' && !ehAdmin(u)) {
    reply.code(403).send({ error: 'só o administrador do escritório configura o Asaas' });
    return null;
  }
  return u;
}

/** Módulo desligado = rota fechada (true = já respondeu). */
async function fechado(u: CrmUsuario, reply: FastifyReply): Promise<boolean> {
  let ligado: boolean;
  try {
    ligado = await moduloLigado(u.tenant_id);
  } catch {
    reply.code(500).send({ error: 'não consegui concluir agora — tente de novo em instantes' });
    return true;
  }
  if (ligado) return false;
  reply.code(403).send({ error: 'o módulo Asaas está desligado neste escritório', moduloDesligado: true });
  return true;
}

// o Asaas chama de fora: tem que ser o endereço público (https), nunca o interno do Docker
// trava simples por escritório pra ações pesadas (sincronizar, conectar)
const ultimaVez = new Map<string, number>();
/** Escritórios com um lote de cobranças ou uma sincronização rodando agora (um de cada por vez). */
const gerando = new Set<string>();
function cedoDemais(chave: string, ms: number): boolean {
  const agora = Date.now();
  if ((ultimaVez.get(chave) ?? 0) > agora - ms) return true;
  ultimaVez.set(chave, agora);
  if (ultimaVez.size > 5000) for (const [k, t] of ultimaVez) if (t < agora - 3600_000) ultimaVez.delete(k);
  return false;
}

/** Nome curto + e-mail (o e-mail ninguém edita) pra dizer quem mexeu na conta do Asaas. */
const quemFez = (u: CrmUsuario): string => {
  const nome = String(u.nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return nome ? `${nome} (${u.email})` : u.email;
};

async function salvarCfg(tenantId: string, patch: Record<string, unknown>): Promise<string | null> {
  const { error } = await db
    .from('crm_asaas_config')
    .upsert({ tenant_id: tenantId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' });
  return error ? error.message : null;
}

/** Desliga (ou religa) os avisos pagos do Asaas nos clientes já ligados — em segundo plano, sem pressa. */
async function propagarNotificacoes(tenantId: string, cfg: AsaasCfg, desligar: boolean): Promise<void> {
  const conta = contaDe(cfg);
  if (!conta) return;
  const { data } = await db.from('leads').select('asaas_cliente_id').eq('tenant_id', tenantId).not('asaas_cliente_id', 'is', null).limit(1000);
  const ids = [...new Set((data ?? []).map((l: any) => String(l.asaas_cliente_id)))];
  for (const id of ids) {
    try {
      await atualizarCliente(conta, id, { notificationDisabled: desligar });
    } catch (err) {
      if (err instanceof AsaasErro && err.status === 401) return;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  logger.info({ tenant: tenantId, clientes: ids.length, desligar }, 'Asaas: notificações dos clientes ajustadas');
}

// evento que falha SEMPRE não pode travar a fila do Asaas pra sempre (ela é em ordem).
// Mas queda passageira (banco, Asaas fora) não pode fazer um pagamento se perder: só
// desiste de um evento que vem falhando há mais de 30 minutos e pelo menos 4 vezes.
const falhasEvento = new Map<string, { n: number; desde: number }>();

export async function crmAsaasRoutes(app: FastifyInstance): Promise<void> {
  // Erro inesperado nestas rotas: resposta genérica (o detalhe do banco fica só no log)
  app.setErrorHandler((err, req, reply) => {
    const e = err as { message?: string; statusCode?: number };
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: 'pedido inválido' });
    logger.error({ err: e.message, rota: req.routeOptions?.url }, 'Asaas: erro inesperado');
    return reply.code(500).send({ error: 'não consegui concluir agora — tente de novo em instantes' });
  });

  // ---------- Situação (o que a tela precisa pra se desenhar) ----------
  app.get('/api/crm/asaas', async (req, reply) => {
    const u = await auth(req, reply, 've');
    if (!u) return;
    const ligado = await moduloLigado(u.tenant_id);
    const suporte = ehSuporteHenriquecer(u);
    const podeConfigurar = !suporte && ehAdmin(u) && podeEditarFinanceiro(u);
    if (!ligado) return reply.send({ ligado: false, podeConfigurar });
    const { cfg, migrado } = await lerCfg(u.tenant_id);
    if (!migrado) return reply.send({ ligado: true, pendenteMigracao: true, podeConfigurar });
    const conta = contaDe(cfg);
    const avisosConectado = await estadoAvisos(cfg?.instancia_avisos);
    // ainda não conferi este escritório desde o último reinício (ou reconexão): confere já, sem segurar a tela
    if (conta && cfg && !diagnosticoWebhook(u.tenant_id)) void vigiarWebhook(cfg).catch(() => undefined);
    return reply.send({
      ligado: true,
      podeConfigurar,
      podeEditar: !suporte && podeEditarFinanceiro(u),
      conectado: !!conta,
      // chave gravada mas ilegível = o segredo do servidor mudou: precisa colar de novo
      reconectar: !!cfg?.chave_cifrada && !conta,
      ambiente: conta ? cfg?.ambiente : null,
      chaveFinal: conta ? cfg?.chave_final : null,
      contaNome: conta ? cfg?.conta_nome : null,
      conectadoEm: conta ? cfg?.conectado_em : null,
      webhookOk: !!(conta && cfg?.webhook_id) && webhookSaudavel(u.tenant_id) !== false,
      // o que a conferência automática viu por último (só pra quem administra a conta ou pro suporte)
      vigia: conta && (podeConfigurar || suporte) ? diagnosticoWebhook(u.tenant_id) : null,
      ultimoWebhookEm: cfg?.ultimo_webhook_em ?? null,
      desligarNotif: cfg?.desligar_notif === true,
      avisos: { temNumero: !!cfg?.instancia_avisos, conectado: avisosConectado },
      regua: normalizarRegua(cfg?.regua),
      ultimoErro: cfg?.ultimo_erro ?? null,
    });
  });

  // ---------- Conectar a conta (cola a chave da API) ----------
  app.post('/api/crm/asaas/conectar', async (req, reply) => {
    const u = await auth(req, reply, 'admin');
    if (!u || (await fechado(u, reply))) return;
    const chave = String(((req.body ?? {}) as any).chave ?? '').trim();
    if (!/^[\x21-\x7e]{20,400}$/.test(chave)) {
      return reply.code(400).send({ error: 'cole a chave da API do Asaas inteira (ela começa com $aact_)' });
    }
    if (cedoDemais('con:' + u.tenant_id, 5_000)) return reply.code(429).send({ error: 'aguarde alguns segundos e tente de novo' });
    const { cfg: antes, migrado } = await lerCfg(u.tenant_id);
    if (!migrado) return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar o Asaas (migração)' });
    let info;
    try {
      info = await validarChave(chave);
    } catch (err) {
      const d = err instanceof AsaasErro ? err.descricao : 'não consegui falar com o Asaas';
      return reply.code(400).send({ error: d });
    }
    const conta = { chave, ambiente: info.ambiente };
    let trocouDeConta = false;
    try {
      trocouDeConta = await contaEhOutra(u.tenant_id, conta);
    } catch {
      return reply.code(502).send({ error: 'não consegui conferir a conta agora — tente de novo em instantes' });
    }

    // webhook: o Asaas avisa aqui quando alguém paga, vence, é excluído…
    const url = urlWebhookAsaas(u.tenant_id);
    let webhookId: string | null = null;
    let tokenCifrado: string | null = null;
    let avisoWebhook: string | null = null;
    if (!url) avisoWebhook = 'o servidor está sem endereço público configurado — as baixas automáticas não vão chegar';
    else {
      try {
        const { data: adm } = await db.from('crm_usuarios').select('email').eq('tenant_id', u.tenant_id).order('created_at').limit(20);
        const email = ehSuporteHenriquecer(u)
          ? ((adm ?? []).map((a: any) => String(a.email)).find((e) => !ehSuporteHenriquecer({ email: e })) ?? u.email)
          : u.email;
        const novoWh = await registrarWebhook(conta, url, email);
        webhookId = novoWh.webhookId;
        tokenCifrado = novoWh.tokenCifrado;
      } catch (err) {
        avisoWebhook = AVISO_CONEXAO_SEM_WEBHOOK + ': ' + (err instanceof AsaasErro ? err.descricao : 'falha de comunicação');
      }
    }
    const erro = await salvarCfg(u.tenant_id, {
      chave_cifrada: cifrar(chave),
      chave_final: chave.slice(-4),
      ambiente: info.ambiente,
      conta_nome: info.contaNome,
      webhook_id: webhookId,
      webhook_token: tokenCifrado,
      conectado_em: new Date().toISOString(),
      conectado_por: u.email,
      ultimo_erro: avisoWebhook,
    });
    if (erro) {
      logger.error({ tenant: u.tenant_id }, 'Asaas: falha ao gravar a conexão');
      return reply.code(500).send({ error: 'não consegui salvar a conexão' });
    }
    esquecerSaudeWebhook(u.tenant_id); // conexão nova gravada: sincronização antiga em andamento para aqui
    if (trocouDeConta) {
      try {
        await soltarVinculosDaContaAntiga(u.tenant_id); // só depois de a conexão nova estar gravada
      } catch {
        await db.from('crm_asaas_config').update({ ultimo_erro: 'A conta mudou, mas não consegui soltar os links da conta antiga. Desconecte e conecte de novo.' }).eq('tenant_id', u.tenant_id);
      }
    }
    // a conta antiga (se era outra) fica com um webhook órfão — limpa
    const contaAntes = contaDe(antes);
    if (contaAntes && antes?.webhook_id && antes.webhook_id !== webhookId) await excluirWebhook(contaAntes, antes.webhook_id).catch(() => undefined);
    // Reconectou a MESMA conta: o que foi pago enquanto ela esteve desconectada (ou com a chave sem
    // valer) não deu baixa. Se há cobrança em aberto aqui, busca no Asaas o que mudou — sem segurar a tela.
    if (!trocouDeConta) {
      try {
        const { data: abertas } = await db.from('crm_parcelas').select('id').eq('tenant_id', u.tenant_id).eq('status', 'pendente').not('asaas_id', 'is', null).limit(1);
        const cfgNova = abertas?.length ? (await lerCfg(u.tenant_id)).cfg : null;
        if (cfgNova) sincronizarEmSegundoPlano(u.tenant_id, cfgNova, conta, 'reconexão');
      } catch {
        // não deu pra conferir agora: o botão Sincronizar agora continua na tela
      }
    }
    logger.info({ tenant: u.tenant_id, ambiente: info.ambiente, por: u.email }, 'Asaas: conta conectada');
    // todo mundo que cuida do financeiro fica sabendo: trocar a conta muda pra onde o dinheiro vai
    void enviarPushTenant(u.tenant_id, 'parcela', 'Conta do Asaas conectada', `${quemFez(u)} conectou a conta ${String(info.contaNome ?? '').replace(/\s+/g, ' ').slice(0, 60)} ao CRM. Se não foi combinado, confira em Financeiro, Cobrança Asaas.`).catch(() => undefined);
    return reply.send({ ok: true, ambiente: info.ambiente, contaNome: info.contaNome, aviso: avisoWebhook, trocouDeConta });
  });

  app.post('/api/crm/asaas/desconectar', async (req, reply) => {
    const u = await auth(req, reply, 'admin');
    if (!u) return; // desconectar funciona mesmo com o módulo desligado
    const { cfg, migrado } = await lerCfg(u.tenant_id);
    if (!migrado || !cfg) return reply.send({ ok: true });
    const conta = contaDe(cfg);
    if (conta && cfg.webhook_id) await excluirWebhook(conta, cfg.webhook_id).catch(() => undefined);
    const erro = await salvarCfg(u.tenant_id, {
      chave_cifrada: null,
      chave_final: null,
      ambiente: null,
      conta_nome: null,
      webhook_id: null,
      webhook_token: null,
      conectado_em: null,
      ultimo_erro: null,
    });
    if (erro) return reply.code(500).send({ error: 'não consegui desconectar' });
    esquecerSaudeWebhook(u.tenant_id);
    logger.info({ tenant: u.tenant_id, por: u.email }, 'Asaas: conta desconectada');
    void enviarPushTenant(u.tenant_id, 'parcela', 'Conta do Asaas desconectada', `${quemFez(u)} desconectou a conta do Asaas. A baixa automática das parcelas parou.`).catch(() => undefined);
    return reply.send({ ok: true });
  });

  // ---------- Preferências e régua ----------
  app.patch('/api/crm/asaas/config', async (req, reply) => {
    const u = await auth(req, reply, 'admin');
    if (!u || (await fechado(u, reply))) return;
    const b = (req.body ?? {}) as any;
    const { cfg, migrado } = await lerCfg(u.tenant_id);
    if (!migrado) return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar o Asaas (migração)' });
    const patch: Record<string, unknown> = {};
    if (typeof b.desligar_notif === 'boolean') patch.desligar_notif = b.desligar_notif;
    if (b.regua !== undefined) {
      // chave que a régua não sabe preencher iria crua pro cliente ("Olá, {cliente}!"): recusa antes de salvar
      // Confere o texto já limpo (o que de fato seria salvo e enviado). Desligar a régua nunca é barrado.
      const nova = normalizarRegua(b.regua);
      const fora = nova.ativa ? nova.etapas.flatMap((e) => chavesDesconhecidas(e.texto)) : [];
      if (fora.length) {
        return reply.code(400).send({ error: `não conheço ${[...new Set(fora)].slice(0, 3).join(', ')} — use só {nome}, {valor}, {vencimento}, {link} e {escritorio}` });
      }
      patch.regua = nova;
    }
    if (!Object.keys(patch).length) return reply.code(400).send({ error: 'nada pra atualizar' });
    const erro = await salvarCfg(u.tenant_id, patch);
    if (erro) return reply.code(500).send({ error: 'não consegui salvar' });
    if (cfg && typeof patch.desligar_notif === 'boolean' && patch.desligar_notif !== (cfg.desligar_notif === true)) {
      void propagarNotificacoes(u.tenant_id, cfg, patch.desligar_notif as boolean).catch(() => undefined);
    }
    logger.info({ tenant: u.tenant_id, por: u.email, campos: Object.keys(patch) }, 'Asaas: preferências alteradas');
    return reply.send({ ok: true, regua: normalizarRegua(patch.regua ?? cfg?.regua) });
  });

  /** O que a régua mandaria hoje (sem enviar nada). */
  app.get('/api/crm/asaas/regua/previa', async (req, reply) => {
    const u = await auth(req, reply, 've');
    if (!u || (await fechado(u, reply))) return;
    const { cfg, migrado } = await lerCfg(u.tenant_id);
    if (!migrado) return reply.send({ hoje: [], pendenteMigracao: true });
    const regua = normalizarRegua(cfg?.regua);
    const pend = (await pendenciasDeHoje(u.tenant_id, regua)).filter((p) => !p.repetida); // um lembrete por cliente por dia
    const canal = cfg ? await canalDeEnvio(u.tenant_id, cfg) : { erro: 'conecte o WhatsApp de avisos e cobrança' };
    return reply.send({
      ativa: regua.ativa,
      canal: 'erro' in canal ? null : canal.canal,
      motivoParado: 'erro' in canal ? canal.erro : null,
      hoje: pend.slice(0, 100).map((p) => ({ parcela: p.parcelaId, etapa: p.etapa, cliente: p.cliente, valor: p.valor, vencimento: p.vencimento, texto: p.texto, temLink: p.temLink })),
      total: pend.length,
    });
  });

  /** Lembretes já enviados (de uma parcela, ou os últimos do escritório). */
  app.get('/api/crm/asaas/avisos', async (req, reply) => {
    const u = await auth(req, reply, 've');
    if (!u || (await fechado(u, reply))) return;
    const parcela = String((req.query as any)?.parcela ?? '');
    let q = db.from('crm_cobranca_avisos').select('id, parcela_id, etapa, status, canal, texto, erro, created_at').eq('tenant_id', u.tenant_id);
    if (parcela) {
      if (!UUID_RE.test(parcela)) return reply.code(400).send({ error: 'parcela inválida' });
      q = q.eq('parcela_id', parcela);
    }
    const { data, error } = await q.order('created_at', { ascending: false }).limit(parcela ? 20 : 60);
    if (error) return reply.send({ avisos: [], pendenteMigracao: true });
    return reply.send({ avisos: data ?? [] });
  });

  // ---------- Cobranças ----------
  /** Gera no Asaas a cobrança de uma ou várias parcelas (até 48 de uma vez). */
  app.post('/api/crm/asaas/cobrancas', async (req, reply) => {
    const u = await auth(req, reply, 'edita');
    if (!u || (await fechado(u, reply))) return;
    const b = (req.body ?? {}) as any;
    const ids: string[] = (Array.isArray(b.parcelas) ? b.parcelas : [b.parcela]).filter((x: unknown) => typeof x === 'string').slice(0, 48);
    if (!ids.length || ids.some((id) => !UUID_RE.test(id))) return reply.code(400).send({ error: 'parcela inválida' });
    if (gerando.has(u.tenant_id)) return reply.code(429).send({ error: 'já tem cobranças sendo geradas — espere terminar' });
    gerando.add(u.tenant_id);
    try {
    if (b.cpf && ids.length > 1) {
      const { data: donos, error: eD } = await db.from('crm_parcelas').select('lead_id').eq('tenant_id', u.tenant_id).in('id', ids);
      if (eD) return reply.code(500).send({ error: 'não consegui conferir as parcelas' });
      if (new Set((donos ?? []).map((d: any) => d.lead_id)).size > 1) return reply.code(400).send({ error: 'um CPF só vale pra parcelas do mesmo cliente' });
    }
    const feitas: any[] = [];
    const falhas: { parcela: string; erro: string }[] = [];
    for (const id of [...new Set(ids)]) {
      const r = await gerarCobranca(u.tenant_id, id, { cpf: b.cpf, forma: b.forma });
      if (r.ok) {
        feitas.push({ id: r.parcela.id, asaas_url: r.parcela.asaas_url, asaas_status: r.parcela.asaas_status });
        continue;
      }
      // falta de CPF (ou conta fora do ar) vale pra todas: para na primeira e a tela pergunta
      if (r.precisaCpf) return reply.code(400).send({ error: r.erro, precisaCpf: true, feitas });
      if (ids.length === 1) return reply.code(r.status).send({ error: r.erro });
      falhas.push({ parcela: id, erro: r.erro });
      if (r.status === 400 && /conecte a conta/.test(r.erro)) break;
    }
    return reply.send({ ok: falhas.length === 0, feitas, falhas });
    } finally {
      gerando.delete(u.tenant_id);
    }
  });

  /** Puxa do Asaas as cobranças dos últimos 90 dias em diante (conserta o que o webhook tenha perdido). */
  app.post('/api/crm/asaas/sincronizar', async (req, reply) => {
    const u = await auth(req, reply, 'edita');
    if (!u || (await fechado(u, reply))) return;
    const { cfg } = await lerCfg(u.tenant_id);
    const conta = contaDe(cfg);
    if (!cfg || !conta) return reply.code(400).send({ error: 'conecte a conta do Asaas primeiro' });
    if (sincronizando.has(u.tenant_id)) return reply.code(429).send({ error: 'a sincronização ainda está rodando — espere terminar' });
    if (cedoDemais('sinc:' + u.tenant_id, 60_000)) return reply.code(429).send({ error: 'a sincronização acabou de rodar — espere um minuto' });
    const cont = { criada: 0, atualizada: 0, removida: 0, ignorada: 0, incompleta: false };
    try {
      sincronizando.add(u.tenant_id);
      const g = geracaoAsaas(u.tenant_id); // desconectaram ou trocaram a conta no meio: para
      await sincronizarCobrancas(u.tenant_id, cfg, conta, cont, { continuar: () => geracaoAsaas(u.tenant_id) === g }); // vai somando em `cont`: se parar no meio, o parcial vale
    } catch (err) {
      const d = err instanceof AsaasErro ? err.descricao : 'falha ao sincronizar';
      return reply.code(502).send({ error: d, parcial: cont });
    } finally {
      sincronizando.delete(u.tenant_id);
    }
    return reply.send({ ok: true, novas: cont.criada, atualizadas: cont.atualizada, incompleta: cont.incompleta });
  });

  /** Cobranças que vieram do Asaas e ainda não têm cliente do CRM ligado. */
  app.get('/api/crm/asaas/sem-vinculo', async (req, reply) => {
    const u = await auth(req, reply, 've');
    if (!u || (await fechado(u, reply))) return;
    const { data, error } = await db
      .from('crm_parcelas')
      .select('id, descricao, valor, vencimento, status, asaas_cliente_id, asaas_cliente_nome')
      .eq('tenant_id', u.tenant_id)
      .eq('origem', 'asaas')
      .is('lead_id', null)
      .order('vencimento', { ascending: false })
      .limit(200);
    if (error) return reply.send({ parcelas: [], pendenteMigracao: true });
    return reply.send({ parcelas: data ?? [] });
  });

  /** Liga uma cobrança do Asaas a um cliente do CRM (e as outras do mesmo pagador vão junto). */
  app.post('/api/crm/asaas/vincular', async (req, reply) => {
    const u = await auth(req, reply, 'edita');
    if (!u || (await fechado(u, reply))) return;
    const b = (req.body ?? {}) as any;
    const parcela = String(b.parcela ?? '');
    const leadId = String(b.lead_id ?? '');
    if (!UUID_RE.test(parcela) || !UUID_RE.test(leadId)) return reply.code(400).send({ error: 'dados inválidos' });
    const [{ data: parc }, { data: lead }] = await Promise.all([
      db.from('crm_parcelas').select('id, asaas_cliente_id, lead_id, origem').eq('id', parcela).eq('tenant_id', u.tenant_id).maybeSingle(),
      db.from('leads').select('id, asaas_cliente_id').eq('id', leadId).eq('tenant_id', u.tenant_id).maybeSingle(),
    ]);
    if (!parc || parc.origem !== 'asaas') return reply.code(404).send({ error: 'cobrança não encontrada' });
    if (!lead) return reply.code(404).send({ error: 'cliente não encontrado' });
    if (parc.lead_id) return reply.code(409).send({ error: 'essa cobrança já está ligada a um cliente' });
    if (parc.asaas_cliente_id) {
      // um pagador do Asaas pertence a UM cliente do CRM
      const { data: dono, error: eDono } = await db.from('leads').select('id').eq('tenant_id', u.tenant_id).eq('asaas_cliente_id', parc.asaas_cliente_id).neq('id', leadId).limit(1);
      if (eDono) return reply.code(500).send({ error: 'não consegui conferir o vínculo' });
      if (dono?.length) return reply.code(409).send({ error: 'esse pagador do Asaas já está ligado a outro cliente' });
    }
    if (parc.asaas_cliente_id && lead.asaas_cliente_id && lead.asaas_cliente_id !== parc.asaas_cliente_id) {
      return reply.code(409).send({ error: 'esse cliente já está ligado a outro pagador do Asaas' });
    }
    let ligadas = 1;
    if (parc.asaas_cliente_id) {
      const { data: outras } = await db
        .from('crm_parcelas')
        .update({ lead_id: leadId })
        .eq('tenant_id', u.tenant_id)
        .eq('origem', 'asaas')
        .eq('asaas_cliente_id', parc.asaas_cliente_id)
        .is('lead_id', null)
        .select('id');
      ligadas = outras?.length ?? 0;
      // só grava o pagador no cliente se ESTA chamada ligou alguma cobrança (dois cliques ao mesmo tempo: o segundo não liga nada)
      if (!ligadas) return reply.code(409).send({ error: 'essa cobrança já está ligada a um cliente' });
      await db.from('leads').update({ asaas_cliente_id: parc.asaas_cliente_id }).eq('id', leadId).eq('tenant_id', u.tenant_id);
    } else {
      await db.from('crm_parcelas').update({ lead_id: leadId }).eq('id', parcela).eq('tenant_id', u.tenant_id);
    }
    return reply.send({ ok: true, ligadas });
  });

  // ---------- WhatsApp de avisos e cobrança (2º número) ----------
  app.post('/api/crm/asaas/whatsapp/conectar', async (req, reply) => {
    const u = await auth(req, reply, 'admin');
    if (!u || (await fechado(u, reply))) return;
    const { cfg, migrado } = await lerCfg(u.tenant_id);
    if (!migrado) return reply.code(400).send({ error: 'peça pra HENRIQUECER ativar o Asaas (migração)' });
    if (cedoDemais('qr:' + u.tenant_id, 4_000)) return reply.code(429).send({ error: 'aguarde alguns segundos' });
    const nome = cfg?.instancia_avisos || nomeInstanciaAvisos(u.tenant_id);
    if ((await estadoAvisos(nome)) === true) return reply.send({ conectado: true });
    let r: any = null;
    try {
      r = await connectInstance(nome); // já existe: só pede outro QR
    } catch {
      try {
        r = await createInstance(nome); // primeira vez: cria apontando o webhook pra cá
        if (!(r?.qrcode?.base64 ?? r?.base64)) r = await connectInstance(nome).catch(() => r);
      } catch (err) {
        logger.error({ err: (err as Error).message, tenant: u.tenant_id }, 'Avisos: falha ao criar a instância');
        return reply.code(502).send({ error: 'não consegui preparar o WhatsApp agora — tente de novo em instantes' });
      }
    }
    if (!cfg?.instancia_avisos) {
      const erro = await salvarCfg(u.tenant_id, { instancia_avisos: nome });
      if (erro) return reply.code(500).send({ error: 'não consegui salvar o número de avisos' });
    }
    const qr = String(r?.qrcode?.base64 ?? r?.base64 ?? '');
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(qr)) return reply.code(502).send({ error: 'o QR Code não veio — clique de novo' });
    logger.info({ tenant: u.tenant_id, por: u.email }, 'Avisos: QR Code gerado');
    return reply.send({ conectado: false, qr });
  });

  app.post('/api/crm/asaas/whatsapp/desconectar', async (req, reply) => {
    const u = await auth(req, reply, 'admin');
    if (!u) return;
    const { cfg } = await lerCfg(u.tenant_id);
    if (cfg?.instancia_avisos) await logoutInstance(cfg.instancia_avisos).catch(() => undefined);
    logger.info({ tenant: u.tenant_id, por: u.email }, 'Avisos: WhatsApp desconectado');
    return reply.send({ ok: true });
  });

  // ---------- Webhook do Asaas ----------
  // O Asaas chama com o cabeçalho asaas-access-token (o token que criamos na
  // conexão, único por escritório). Sem token certo, nada é lido nem gravado.
  app.post('/webhook/asaas/:tenant', { bodyLimit: 256 * 1024 }, async (req, reply) => {
    const { tenant } = req.params as { tenant: string };
    const recebido = req.headers['asaas-access-token'];
    if (!UUID_RE.test(tenant) || typeof recebido !== 'string' || recebido.length < 20 || recebido.length > 300) {
      return reply.code(401).send({ error: 'não autorizado' });
    }
    let cfg: AsaasCfg | null = null;
    try {
      cfg = (await lerCfg(tenant)).cfg;
    } catch {
      return reply.code(503).send({ error: 'tente de novo' }); // banco fora: o Asaas reenvia
    }
    const esperado = cfg?.webhook_token ? decifrar(cfg.webhook_token) : null;
    if (!cfg || !esperado || !iguais(recebido, esperado)) return reply.code(401).send({ error: 'não autorizado' });
    const ev = (req.body ?? {}) as any;
    const evento = String(ev?.event ?? '').slice(0, 60);
    const idCob = typeof ev?.payment?.id === 'string' ? ev.payment.id.slice(0, 80) : '';
    if (!evento.startsWith('PAYMENT_') || !/^[A-Za-z0-9_-]{4,80}$/.test(idCob)) return reply.send({ ok: true }); // outros eventos: recebido, nada a fazer
    const chaveEv = `${tenant}:${idCob}`;
    try {
      // módulo desligado ou conta desconectada: recebido e ignorado ("Sincronizar agora" repõe depois)
      const conta = contaDe(cfg);
      if (!conta || !(await moduloLigado(tenant))) return reply.send({ ok: true });
      // O corpo do webhook só diz QUAL cobrança mudou. O estado vem do próprio Asaas:
      // evento antigo reenviado ou corpo adulterado não mudam nada aqui.
      let real;
      try {
        real = await obterCobranca(conta, idCob);
      } catch (err) {
        if (!(err instanceof AsaasErro) || err.status !== 404) throw err;
        if (evento !== 'PAYMENT_DELETED') return reply.send({ ok: true }); // não existe nesta conta
        real = { id: idCob, deleted: true } as any;
      }
      const r = await aplicarCobranca(tenant, cfg, evento, real);
      falhasEvento.delete(chaveEv);
      if (webhookSaudavel(tenant) === false) pedirConferenciaWebhook(tenant); // chegou evento e a chave valeu: a tela dizia "desligada" — confere já
      logger.info({ tenant, evento, resultado: r }, 'Asaas: evento aplicado');
      await db.from('crm_asaas_config').update({ ultimo_webhook_em: new Date().toISOString() }).eq('tenant_id', tenant);
      return reply.send({ ok: true });
    } catch (err) {
      // o Asaas recusou a chave do escritório: pode ser passageiro (o evento é reenviado, regra abaixo)
      // ou a chave foi revogada — o vigia confere no próximo ciclo e, se for o caso, avisa na tela
      const chaveRecusada = err instanceof AsaasErro && err.status === 401;
      if (chaveRecusada) pedirConferenciaWebhook(tenant);
      // erro nosso ou do Asaas: 500 faz o Asaas reenviar. Mas a fila dele é em ordem —
      // um evento que falha sempre travaria todos os outros. Depois de 30 minutos e 4
      // falhas da mesma cobrança, aceita (200), deixa o aviso na tela e segue.
      let f = falhasEvento.get(chaveEv) ?? { n: 0, desde: Date.now() };
      if (Date.now() - f.desde > 24 * 3600_000) f = { n: 0, desde: Date.now() }; // contagem velha não vale pra uma falha nova
      f.n++;
      falhasEvento.set(chaveEv, f);
      if (falhasEvento.size > 2000) falhasEvento.clear();
      logger.error({ err: (err as Error).message, tenant, evento, tentativa: f.n }, 'Asaas: falha ao aplicar evento');
      if (f.n < 4 || Date.now() - f.desde < 30 * 60_000) return reply.code(500).send({ error: 'falha ao processar' });
      falhasEvento.delete(chaveEv);
      await db
        .from('crm_asaas_config')
        .update({ ultimo_erro: chaveRecusada && vigiaConserta() ? AVISO_CHAVE_INVALIDA : 'Um aviso do Asaas não pôde ser aplicado. Clique em "Sincronizar agora" para conferir as cobranças.' })
        .eq('tenant_id', tenant);
      return reply.send({ ok: true });
    }
  });
}
