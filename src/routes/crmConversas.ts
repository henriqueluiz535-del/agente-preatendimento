// CRM › Conversas: fechar/reabrir conversa (aba "Fechadas") e editar/apagar
// mensagem enviada pelo número do escritório.
//
// - Fechar tira a conversa das listas e, se o escritório quiser, leva o lead
//   pra "Venda perdida" no funil com o mesmo motivo. Reabre sozinha quando o
//   contato escreve de novo (ver reabrirSeFechada).
// - Apagar apaga PARA TODOS no WhatsApp, mas a mensagem continua visível no
//   CRM, marcada com a data. Editar troca o texto e guarda o original.
// - Tudo funciona antes da migração: as rotas respondem "ainda não disponível".
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db } from '../db/client.js';
import { logger } from '../logger.js';
import { usuarioPorToken, type CrmUsuario } from '../crm/auth.js';
import { acessoArea, ehAdmin, ehSuporteHenriquecer, podeNaRota } from '../crm/permissoes.js';
import { alvoDaRota, conversaComOutro, conversasComOutros } from '../crm/atendimento.js';
import { chipSistema, fecharConversa, reabrirConversa } from '../db/repositories.js';
import { apagarMensagemParaTodos, editarMensagem, jidDaMensagem } from '../evolution/client.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** O WhatsApp só deixa editar até 15 minutos depois do envio (14 aqui: a hora gravada é a do fim do envio). */
const PRAZO_EDITAR_MS = 14 * 60_000;
/** E apagar pra todos até cerca de 2 dias depois. */
const PRAZO_APAGAR_MS = 48 * 3600_000;

const colunaInexistente = (e: { code?: string; message?: string } | null): boolean =>
  !!e && (e.code === '42703' || e.code === 'PGRST204' || /column .* does not exist|could not find .* column/i.test(e.message ?? ''));

async function auth(req: FastifyRequest, reply: FastifyReply): Promise<CrmUsuario | null> {
  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const u = await usuarioPorToken(token);
  if (!u) {
    reply.code(401).send({ error: 'não autorizado' });
    return null;
  }
  const perm = podeNaRota(u, req.routeOptions?.url ?? '', req.method);
  if (!perm.ok) {
    reply.code(403).send({
      error: req.method === 'GET' ? 'seu acesso não inclui esta área' : 'seu acesso a esta área é só de consulta',
      semAcesso: true,
      area: perm.area,
    });
    return null;
  }
  // Atendimento transferido: conversa que está com outra pessoa não aceita ação de quem não é o responsável
  const alvo = alvoDaRota(req.routeOptions?.url ?? '', req.params, req.body);
  if (alvo) {
    try {
      if (await conversaComOutro(u, alvo)) {
        reply.code(403).send({ error: 'este atendimento está com outra pessoa da equipe', comOutro: true });
        return null;
      }
    } catch {
      reply.code(503).send({ error: 'não consegui conferir de quem é este atendimento — tente de novo' });
      return null;
    }
  }
  return u;
}

const limpa = (v: unknown, max: number): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const quem = (u: CrmUsuario): string => limpa(u.nome || u.email || 'alguém do escritório', 80);

/** Conversa DESTE escritório (ou null). A conta de suporte não mexe em conversa "Do celular". */
async function conversaDoTenant(u: CrmUsuario, cid: string): Promise<{ id: string; contato: string; espelho: boolean; status: string } | null | 'sem_acesso'> {
  if (!UUID.test(cid)) return null;
  const { data, error } = await db
    .from('conversations')
    .select('id, contato, espelho, status')
    .eq('id', cid)
    .eq('tenant_id', u.tenant_id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if ((data as any).espelho && ehSuporteHenriquecer(u)) return 'sem_acesso';
  return { id: data.id, contato: String((data as any).contato ?? ''), espelho: !!(data as any).espelho, status: String((data as any).status ?? '') };
}

export async function crmConversasRoutes(app: FastifyInstance): Promise<void> {
  // Quais conversas estão fechadas + se os recursos já estão ligados no banco.
  app.get('/api/crm/conversas/fechadas', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { data, error } = await db
      .from('conversations')
      .select('id, espelho, fechada_em, fechada_por, fechada_motivo')
      .eq('tenant_id', u.tenant_id)
      .not('fechada_em', 'is', null)
      .order('fechada_em', { ascending: false })
      .limit(1000);
    if (error) {
      if (colunaInexistente(error)) return reply.send({ disponivel: false, mensagens: false, fechadas: [] });
      return reply.code(500).send({ error: 'não consegui carregar as conversas fechadas' });
    }
    let foraFech: Set<string>;
    try {
      foraFech = await conversasComOutros(u);
    } catch {
      return reply.code(503).send({ error: 'não consegui carregar as conversas fechadas' });
    }
    // editar/apagar mensagem depende de outra coluna da mesma migração
    const { error: eMsg } = await db.from('messages').select('apagada_em').limit(1);
    return reply.send({
      disponivel: true,
      mensagens: !eMsg,
      // conversa "Do celular" é privada do escritório: a conta de suporte não lê quem fechou nem o motivo
      fechadas: (data ?? []).filter((c: any) => !foraFech.has(c.id)).map((c: any) => {
        const oculta = !!c.espelho && ehSuporteHenriquecer(u);
        return { id: c.id, em: c.fechada_em, por: oculta ? null : (c.fechada_por ?? null), motivo: oculta ? null : (c.fechada_motivo ?? null) };
      }),
    });
  });

  // Fechar a conversa. Corpo: { motivo?, perdido? } — perdido=true leva o lead pra "Venda perdida".
  app.post('/api/crm/conversas/:cid/fechar', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { cid } = req.params as { cid: string };
    const b = (req.body ?? {}) as any;
    const motivo = limpa(b.motivo, 300);
    const querPerdido = b.perdido === true;
    if (querPerdido && !motivo) return reply.code(400).send({ error: 'escreva o motivo — é ele que vai pro funil como motivo da perda' });
    let conv;
    try {
      conv = await conversaDoTenant(u, cid);
    } catch {
      return reply.code(500).send({ error: 'não consegui concluir agora — tente de novo em instantes' });
    }
    if (conv === 'sem_acesso') return reply.code(403).send({ error: 'sem acesso' });
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    let fechou: boolean;
    try {
      fechou = await fecharConversa(u.tenant_id, conv.id, quem(u), motivo || null);
    } catch (err) {
      logger.error({ err, cid }, 'Falha ao fechar conversa');
      return reply.code(500).send({ error: 'não consegui fechar a conversa — tente de novo em instantes' });
    }
    if (!fechou) {
      // já estava fechada (ok, segue) ou a migração ainda não rodou
      const { data: chk, error: eCol } = await db
        .from('conversations')
        .select('fechada_em, fechada_status')
        .eq('id', conv.id)
        .eq('tenant_id', u.tenant_id)
        .maybeSingle();
      if (eCol) return reply.code(409).send({ error: 'fechar conversa ainda não está disponível neste escritório — avise a HENRIQUECER' });
      // não fechou e não estava fechada: nada de seguir e mexer no funil
      if (!(chk as any)?.fechada_em) return reply.code(500).send({ error: 'não consegui fechar a conversa — tente de novo em instantes' });
    } else {
      await chipSistema(conv.id, `Conversa fechada por ${quem(u)}${motivo ? ` — ${motivo}` : ''}`);
    }
    // Liga com o funil: lead em etapa de venda vai pra "Venda perdida" com o mesmo motivo.
    let perdido = false;
    let aviso: string | null = null;
    if (querPerdido && !conv.espelho) {
      const podeFunil = ehAdmin(u) || acessoArea(u, 'comercial') === 'edita' || acessoArea(u, 'casos') === 'edita';
      const { data: lead, error: eLead } = await db
        .from('leads')
        .select('id, etapa')
        .eq('tenant_id', u.tenant_id)
        .eq('conversation_id', conv.id)
        .maybeSingle();
      if (eLead) aviso = 'A conversa foi fechada, mas não consegui mover o lead no funil. Mova por lá.';
      else if (lead && lead.etapa !== 'fechado' && lead.etapa !== 'perdido') {
        if (!podeFunil) aviso = 'A conversa foi fechada, mas o seu acesso não permite mover o lead no funil.';
        else {
          const { error: eUp } = await db
            .from('leads')
            .update({ etapa: 'perdido', motivo_perda: motivo, updated_at: new Date().toISOString() })
            .eq('id', lead.id)
            .eq('tenant_id', u.tenant_id);
          if (eUp) aviso = 'A conversa foi fechada, mas não consegui mover o lead no funil. Mova por lá.';
          else perdido = true;
        }
      }
    }
    return reply.send({ ok: true, perdido, aviso });
  });

  // Reabrir (volta pras listas). O lead fica onde está no funil.
  app.post('/api/crm/conversas/:cid/reabrir', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { cid } = req.params as { cid: string };
    let conv;
    try {
      conv = await conversaDoTenant(u, cid);
    } catch {
      return reply.code(500).send({ error: 'não consegui concluir agora — tente de novo em instantes' });
    }
    if (conv === 'sem_acesso') return reply.code(403).send({ error: 'sem acesso' });
    if (!conv) return reply.code(404).send({ error: 'conversa não encontrada' });
    let juriaVolta = false;
    try {
      const reab = await reabrirConversa(u.tenant_id, conv.id, true);
      if (reab) {
        juriaVolta = reab.juriaVolta;
        await chipSistema(conv.id, `Conversa reaberta por ${quem(u)}${juriaVolta ? '. A Júria volta a atender esta conversa' : ''}`);
      }
    } catch (err) {
      logger.error({ err, cid }, 'Falha ao reabrir conversa');
      return reply.code(500).send({ error: 'não consegui reabrir a conversa — tente de novo em instantes' });
    }
    let leadPerdido = false;
    if (!conv.espelho) {
      const { data: lead } = await db.from('leads').select('etapa').eq('tenant_id', u.tenant_id).eq('conversation_id', conv.id).maybeSingle();
      leadPerdido = lead?.etapa === 'perdido';
    }
    return reply.send({ ok: true, leadPerdido, juriaVolta });
  });

  // ---------- editar / apagar mensagem enviada pelo escritório ----------

  /** Carrega e confere a mensagem; devolve o que falta pra agir ou já responde o erro (null). */
  const prepararMensagem = async (
    u: CrmUsuario,
    reply: FastifyReply,
    cid: string,
    mid: string,
    prazoMs: number,
    msgPrazo: string,
  ): Promise<{ conv: { id: string; contato: string }; msg: any; instancia: string; jid: string; confirmado: boolean } | null> => {
    let conv;
    try {
      conv = await conversaDoTenant(u, cid);
    } catch {
      reply.code(500).send({ error: 'não consegui concluir agora — tente de novo em instantes' });
      return null;
    }
    if (conv === 'sem_acesso') {
      reply.code(403).send({ error: 'sem acesso' });
      return null;
    }
    if (!conv || !UUID.test(mid)) {
      reply.code(404).send({ error: 'mensagem não encontrada' });
      return null;
    }
    const { data: msg, error } = await db.from('messages').select('*').eq('id', mid).eq('conversation_id', conv.id).maybeSingle();
    if (error) {
      reply.code(500).send({ error: 'não consegui concluir agora — tente de novo em instantes' });
      return null;
    }
    if (!msg) {
      reply.code(404).send({ error: 'mensagem não encontrada' });
      return null;
    }
    if (!('apagada_em' in msg)) {
      reply.code(409).send({ error: 'editar e apagar mensagem ainda não está disponível neste escritório — avise a HENRIQUECER' });
      return null;
    }
    if (msg.role !== 'advogado' && msg.role !== 'assistant') {
      reply.code(400).send({ error: 'só dá pra mexer em mensagem enviada pelo escritório' });
      return null;
    }
    if (msg.apagada_em) {
      reply.code(400).send({ error: 'esta mensagem já foi apagada' });
      return null;
    }
    if (msg.canal === 'avisos') {
      reply.code(400).send({ error: 'mensagem do número de avisos e cobrança não pode ser alterada por aqui' });
      return null;
    }
    if (!msg.wa_id) {
      reply.code(400).send({ error: 'esta mensagem não tem registro no WhatsApp (é antiga ou não chegou a sair)' });
      return null;
    }
    if (Date.now() - new Date(msg.created_at).getTime() > prazoMs) {
      reply.code(400).send({ error: msgPrazo });
      return null;
    }
    const { data: tenant } = await db.from('tenants').select('evolution_instance, modo_atendimento').eq('id', u.tenant_id).maybeSingle();
    if (!tenant?.evolution_instance || tenant.modo_atendimento === 'somente_crm') {
      reply.code(400).send({ error: 'este escritório não tem WhatsApp conectado' });
      return null;
    }
    // o chat real da mensagem (nono dígito, @lid…); sem ele, vai pelo número salvo
    const achado = await jidDaMensagem(tenant.evolution_instance, String(msg.wa_id));
    const jid = achado ?? (conv.contato.includes('@') ? conv.contato : `${conv.contato}@s.whatsapp.net`);
    return { conv, msg, instancia: tenant.evolution_instance, jid, confirmado: !!achado };
  };

  app.patch('/api/crm/conversas/:cid/mensagens/:mid', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { cid, mid } = req.params as { cid: string; mid: string };
    const texto = String(((req.body ?? {}) as any).texto ?? '').trim();
    if (!texto) return reply.code(400).send({ error: 'escreva a mensagem' });
    if (texto.length > 4000) return reply.code(400).send({ error: 'mensagem longa demais' });
    const p = await prepararMensagem(u, reply, cid, mid, PRAZO_EDITAR_MS, 'o WhatsApp só deixa editar até 15 minutos depois do envio');
    if (!p) return;
    const atual = String(p.msg.content ?? '');
    if (/\[(arquivo|audio):[^\]]+\]/.test(atual) || /^\[(áudio|imagem|vídeo|documento)\]/.test(atual)) {
      return reply.code(400).send({ error: 'só mensagem de texto pode ser editada' });
    }
    if (texto === atual.trim()) return reply.code(400).send({ error: 'o texto está igual ao que já foi enviado' });
    try {
      // o destino vai como o MESMO chat da chave: versões novas da Evolution recusam quando os dois diferem
      // (sem confirmação do chat, o destino vai como o número salvo, que a Evolution normaliza)
      await editarMensagem(p.instancia, p.confirmado ? p.jid : p.conv.contato, p.jid, String(p.msg.wa_id), texto);
    } catch (err) {
      logger.error({ err, mid }, 'WhatsApp recusou a edição da mensagem');
      return reply.code(502).send({ error: 'o WhatsApp não aceitou a edição — a mensagem continua como estava. Confira se o WhatsApp está conectado.' });
    }
    const agora = new Date().toISOString();
    const { error } = await db
      .from('messages')
      .update({ content: texto, editada_em: agora, conteudo_antes: p.msg.conteudo_antes ?? atual })
      .eq('id', mid)
      .eq('conversation_id', p.conv.id);
    if (error) {
      logger.error({ err: error, mid }, 'Mensagem editada no WhatsApp, mas o registro no CRM falhou');
      return reply.code(500).send({ error: 'a mensagem foi editada no WhatsApp, mas não consegui atualizar aqui — recarregue a conversa' });
    }
    logger.info({ tenant: u.tenant_id, mid }, 'Mensagem editada pelo CRM');
    // confirmado=false: o WhatsApp aceitou, mas não deu pra conferir em qual chat a mensagem está
    return reply.send({ ok: true, editada_em: agora, confirmado: p.confirmado });
  });

  app.delete('/api/crm/conversas/:cid/mensagens/:mid', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const { cid, mid } = req.params as { cid: string; mid: string };
    const p = await prepararMensagem(u, reply, cid, mid, PRAZO_APAGAR_MS, 'o WhatsApp só deixa apagar pra todos até 2 dias depois do envio');
    if (!p) return;
    try {
      await apagarMensagemParaTodos(p.instancia, p.jid, String(p.msg.wa_id));
    } catch (err) {
      logger.error({ err, mid }, 'WhatsApp recusou apagar a mensagem');
      return reply.code(502).send({ error: 'o WhatsApp não aceitou apagar — a mensagem continua lá. Confira se o WhatsApp está conectado.' });
    }
    const agora = new Date().toISOString();
    const { error } = await db
      .from('messages')
      .update({ apagada_em: agora, apagada_por: quem(u) })
      .eq('id', mid)
      .eq('conversation_id', p.conv.id);
    if (error) {
      logger.error({ err: error, mid }, 'Mensagem apagada no WhatsApp, mas o registro no CRM falhou');
      return reply.code(500).send({ error: 'a mensagem foi apagada no WhatsApp, mas não consegui marcar aqui — recarregue a conversa' });
    }
    logger.info({ tenant: u.tenant_id, mid }, 'Mensagem apagada pra todos pelo CRM');
    return reply.send({ ok: true, apagada_em: agora, apagada_por: quem(u), confirmado: p.confirmado });
  });
}
