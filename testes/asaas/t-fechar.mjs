// Fechar/reabrir conversa (aba Fechadas), ligação com o funil, editar e apagar mensagem
const REPO = process.env.REPO_DIR || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
process.env.ADMIN_API_KEY='adminkey-de-teste-0123456789'; process.env.SUPABASE_URL='http://127.0.0.1:54331'; process.env.SUPABASE_SERVICE_ROLE_KEY='srk'; process.env.EVOLUTION_API_URL='http://127.0.0.1:54410'; process.env.EVOLUTION_API_KEY='evo'; process.env.ANTHROPIC_API_KEY='x';
const modo = process.argv[2] || 'migrado';
const R = await import(REPO + '/dist/db/repositories.js');
const B = 'http://127.0.0.1:3998', PG = 'http://127.0.0.1:54331', EVO = 'http://127.0.0.1:54410';
const T = '9d5c0c0e-0000-4000-8000-000000000001';
const C = n => 'bbbbbbbb-0000-4000-8000-00000000000' + n, L = n => 'cccccccc-0000-4000-8000-00000000000' + n;
let f = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) f++; };
const dorme = ms => new Promise(r => setTimeout(r, ms));
const db = async () => (await fetch(PG + '/rest/v1/_db')).json();
const set = (tab, id, patch) => fetch(PG + '/rest/v1/_set', { method: 'POST', body: JSON.stringify({ tab, id, patch }) });
const evo = async () => (await fetch(EVO + '/_estado')).json();
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(B + '/api/crm' + rota, { method: metodo, headers: { Authorization: 'Bearer ' + quem, ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); let j = null; try { j = await r.json(); } catch {} return { st: r.status, j: j || {} }; };
const conv = async c => (await db()).conversations.find(x => x.id === c);
const lead = async l => (await db()).leads.find(x => x.id === l);
const msgs = async c => (await db()).messages.filter(m => m.conversation_id === c);
let seq = 0;
const wh = async (num, fromMe, texto) => { await fetch(B + '/webhook/inst1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'messages.upsert', instance: 'inst1', data: { key: { remoteJid: num + '@s.whatsapp.net', fromMe, id: 'F' + (++seq) }, message: { conversation: texto }, pushName: 'Fulano' } }) }); await dorme(900); };
const SAULO = '5582988887777', MARIA = '558299990000', CARLA = '5582966665555';
let r;

if (modo === 'pendente') {
  r = await call('fran', 'GET', '/conversas/fechadas'); ok(r.st === 200 && r.j.disponivel === false && r.j.fechadas.length === 0, 'antes do SQL: a tela recebe "ainda não disponível" e segue normal', r);
  r = await call('fran', 'POST', '/conversas/' + C(1) + '/fechar', { motivo: 'x' }); ok(r.st === 409, 'antes do SQL: fechar responde que ainda não está disponível', r);
  r = await call('fran', 'POST', '/leads/' + L(1) + '/responder', { texto: 'Olá' }); ok(r.st === 200, 'antes do SQL: responder pelo CRM continua funcionando', r);
  const m0 = (await msgs(C(1))).find(m => m.role === 'advogado');
  r = await call('fran', 'DELETE', '/conversas/' + C(1) + '/mensagens/' + m0.id); ok(r.st === 409 && (await evo()).apagadas.length === 0, 'antes do SQL: apagar mensagem não chama o WhatsApp e avisa que não está disponível', r);
  r = await call('fran', 'PATCH', '/leads/' + L(2), { etapa: 'perdido', motivo_perda: 'Desistiu' }); ok(r.st === 200 && (await lead(L(2))).etapa === 'perdido', 'antes do SQL: mover pra Venda perdida no funil continua funcionando', r);
  const h = await R.getRecentMessages(C(1)); ok(Array.isArray(h) && h.length >= 1, 'antes do SQL: a Júria continua lendo o histórico');
  await wh(SAULO, false, 'Oi'); ok((await msgs(C(1))).some(m => m.role === 'user' && m.content === 'Oi'), 'antes do SQL: mensagem do contato entra normalmente');
  console.log(f ? f + ' FALHA(S)' : 'TUDO PASSOU'); process.exit(f ? 1 : 0);
}

// preparo: Maria é lead em negociação com a Júria ativa; Carla em proposta; Saulo é cliente
await set('leads', L(2), { etapa: 'qualificado' }); await set('conversations', C(2), { status: 'ativo' });
await set('leads', L(3), { etapa: 'proposta' });
r = await call('fran', 'GET', '/conversas/fechadas'); ok(r.st === 200 && r.j.disponivel === true && r.j.mensagens === true && r.j.fechadas.length === 0, 'lista de fechadas começa vazia e os recursos estão ligados', r);

// ---- fechar com Venda perdida
r = await call('leo', 'POST', '/conversas/' + C(2) + '/fechar', { perdido: true }); ok(r.st === 400, 'mover pra Venda perdida exige motivo', r);
r = await call('leo', 'POST', '/conversas/' + C(2) + '/fechar', { motivo: 'Não se encaixa na tese — contrato de consórcio', perdido: true });
let c2 = await conv(C(2)); let l2 = await lead(L(2));
ok(r.st === 200 && r.j.perdido === true && !r.j.aviso, 'fechar com "Venda perdida" responde ok', r);
ok(c2.fechada_em && c2.fechada_por === 'Leo Souza' && /consórcio/.test(c2.fechada_motivo), 'a conversa fica fechada, com quem fechou e o motivo', c2);
ok(c2.status === 'encaminhado', 'conversa fechada sai da fila da Júria (sem resposta automática nem follow-up)', c2.status);
ok(l2.etapa === 'perdido' && /consórcio/.test(l2.motivo_perda), 'o lead vai pra Venda perdida no funil com o mesmo motivo', l2);
ok((await msgs(C(2))).some(m => m.role === 'sistema' && /Conversa fechada por Leo Souza/.test(m.content)), 'fica o registro na conversa de quem fechou');
r = await call('leo', 'POST', '/conversas/' + C(2) + '/fechar', { motivo: 'de novo' }); ok(r.st === 200 && (await msgs(C(2))).filter(m => /Conversa fechada por/.test(m.content)).length === 1, 'fechar duas vezes não duplica nada');
// ---- cliente: só arquiva
r = await call('fran', 'POST', '/conversas/' + C(1) + '/fechar', { motivo: 'Assunto resolvido', perdido: true });
ok(r.st === 200 && r.j.perdido === false && (await lead(L(1))).etapa === 'fechado' && (await conv(C(1))).fechada_em, 'cliente (Venda fechada): a conversa fecha e o funil não muda', r);
// ---- permissões e isolamento
r = await call('edu', 'POST', '/conversas/' + C(4) + '/fechar', { motivo: 'x' }); ok(r.st === 403 && !(await conv(C(4))).fechada_em, 'quem só vê Conversas não fecha', r);
r = await call('edu', 'GET', '/conversas/fechadas'); ok(r.st === 200 && r.j.fechadas.length === 2, 'mas enxerga a aba Fechadas', r);
r = await call('intruso', 'POST', '/conversas/' + C(4) + '/fechar', { motivo: 'x' }); ok(r.st === 404 && !(await conv(C(4))).fechada_em, 'outro escritório não fecha conversa alheia', r);
r = await call('intruso', 'GET', '/conversas/fechadas'); ok(r.st === 200 && r.j.fechadas.length === 0, 'outro escritório não vê as fechadas daqui', r);
r = await call('fran', 'POST', '/conversas/nao-e-id/fechar', { motivo: 'x' }); ok(r.st === 404, 'id inválido é recusado');
r = await fetch(B + '/api/crm/conversas/fechadas'); ok(r.status === 401, 'sem login não entra');
// ---- reabrir
r = await call('fran', 'POST', '/conversas/' + C(2) + '/reabrir'); c2 = await conv(C(2));
ok(r.st === 200 && r.j.leadPerdido === true && !c2.fechada_em && !c2.fechada_motivo, 'reabrir tira da aba Fechadas e avisa que o lead segue em Venda perdida', [r, c2.fechada_em]);
ok((await lead(L(2))).etapa === 'perdido', 'reabrir não mexe no funil');
ok(c2.status === 'ativo' && r.j.juriaVolta === true && (await msgs(C(2))).some(m => /A Júria volta a atender/.test(m.content)), 'reabrir pelo botão devolve a conversa como estava antes: a Júria volta a atender (e isso fica registrado)', [c2.status, r.j]);
// ---- funil → conversa
r = await call('fran', 'PATCH', '/leads/' + L(3), { etapa: 'perdido', motivo_perda: 'Achou caro' }); let c3 = await conv(C(3));
ok(r.st === 200 && c3.fechada_em && c3.fechada_motivo === 'Achou caro' && c3.fechada_por === 'Francisco Mendes', 'lead movido pra Venda perdida no funil: a conversa dele fecha com o motivo', c3);
r = await call('fran', 'PATCH', '/leads/' + L(3), { etapa: 'negociacao' }); c3 = await conv(C(3));
ok(r.st === 200 && !c3.fechada_em && c3.status === 'encaminhado', 'lead tirado de Venda perdida: a conversa reabre, do jeito que estava (com o escritório)', [c3.fechada_em, c3.status]);
// engano no funil com lead em triagem: arrasta pra perdido e volta = a Júria continua atendendo
await set('leads', L(4), { etapa: 'novo' }); await set('conversations', C(4), { status: 'ativo' });
await call('fran', 'PATCH', '/leads/' + L(4), { etapa: 'perdido', motivo_perda: 'Outro — engano' });
ok((await conv(C(4))).fechada_em && (await conv(C(4))).status === 'encaminhado', 'lead em triagem arrastado pra Venda perdida: conversa fecha e a Júria para');
await call('fran', 'PATCH', '/leads/' + L(4), { etapa: 'novo' });
ok(!(await conv(C(4))).fechada_em && (await conv(C(4))).status === 'ativo', 'arrastado de volta: a conversa reabre e a Júria volta a atender (engano não cala lead de verdade)', (await conv(C(4))).status);
ok(Date.now() - new Date((await conv(C(4))).ultimo_contato_lead).getTime() < 60000, 'e a contagem de follow-up recomeça de agora (não sai mensagem automática em minutos)', (await conv(C(4))).ultimo_contato_lead);
// fechada há dias: reabrir é gesto do escritório, a Júria NÃO volta sozinha
await call('fran', 'POST', '/conversas/' + C(4) + '/fechar', { motivo: 'Sem retorno / sumiu' });
await set('conversations', C(4), { fechada_em: new Date(Date.now() - 3 * 24 * 3600e3).toISOString() });
r = await call('fran', 'POST', '/conversas/' + C(4) + '/reabrir');
ok(r.st === 200 && r.j.juriaVolta === false && (await conv(C(4))).status === 'encaminhado' && !(await conv(C(4))).fechada_em, 'conversa fechada há 3 dias: reabre com o escritório, sem devolver pra Júria', [r.j, (await conv(C(4))).status]);
// contato que virou cliente: nunca devolve pra Júria, mesmo em reabertura recente
await set('conversations', C(4), { status: 'ativo' });
await call('fran', 'POST', '/conversas/' + C(4) + '/fechar', { motivo: 'Assunto resolvido' });
await set('leads', L(4), { etapa: 'fechado' });
r = await call('fran', 'POST', '/conversas/' + C(4) + '/reabrir');
ok(r.st === 200 && r.j.juriaVolta === false && (await conv(C(4))).status === 'encaminhado', 'cliente (Venda fechada): reabrir nunca devolve a conversa pra Júria', [r.j, (await conv(C(4))).status]);
await set('leads', L(4), { etapa: 'fechado' }); await set('conversations', C(4), { status: 'encaminhado' });
r = await call('fran', 'PATCH', '/leads/' + L(3), { notas: 'só uma anotação' }); ok(r.st === 200 && !(await conv(C(3))).fechada_em, 'editar outra coisa do lead não fecha nem reabre conversa');
// ---- reabre sozinha quando alguém fala
await call('fran', 'POST', '/conversas/' + C(2) + '/fechar', { motivo: 'Sem retorno / sumiu' });
const env0 = (await evo()).envios.length;
await wh(MARIA, false, 'Oi, ainda dá tempo?'); c2 = await conv(C(2));
ok(!c2.fechada_em && (await msgs(C(2))).some(m => /O contato escreveu de novo/.test(m.content)), 'o contato escreveu: a conversa reabre sozinha, com o registro', c2.fechada_em);
ok(c2.status === 'encaminhado' && (await evo()).envios.length === env0, 'e a Júria continua calada: quem responde é o escritório', [c2.status, (await evo()).envios.length - env0]);
await call('fran', 'POST', '/conversas/' + C(3) + '/fechar', { motivo: 'Desistiu' });
await wh(CARLA, true, 'Carla, lembrei de você, segue o orçamento.'); c3 = await conv(C(3));
ok(!c3.fechada_em && (await msgs(C(3))).some(m => /O escritório voltou a falar/.test(m.content)), 'o escritório voltou a falar pelo celular: a conversa reabre', c3.fechada_em);

// ---- editar e apagar mensagem
r = await call('fran', 'POST', '/leads/' + L(4) + '/responder', { texto: 'Pedro, sua audiência é dia 20.' }); await dorme(200);
let m4 = (await msgs(C(4))).find(m => m.role === 'advogado' && /audiência/.test(m.content));
ok(r.st === 200 && m4 && m4.wa_id, 'mensagem enviada pelo CRM fica com o registro do WhatsApp', m4);
r = await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + m4.id, { texto: 'Pedro, sua audiência é dia 21.' });
let e = await evo(); let m4b = (await msgs(C(4))).find(m => m.id === m4.id);
ok(r.st === 200 && r.j.editada_em, 'editar responde ok', r);
ok(e.edicoes.length === 1 && e.edicoes[0].key.id === m4.wa_id && e.edicoes[0].key.fromMe === true && e.edicoes[0].text === 'Pedro, sua audiência é dia 21.' && e.edicoes[0].inst === 'inst1', 'o WhatsApp recebe a edição da mensagem certa', e.edicoes);
ok(e.edicoes[0].key.remoteJid === '558255554444@s.whatsapp.net' && e.edicoes[0].number === e.edicoes[0].key.remoteJid && r.j.confirmado === true, 'usa o chat real da mensagem (sem o nono dígito) como destino e como chave, e responde que confirmou', [e.edicoes[0].number, e.edicoes[0].key.remoteJid, r.j.confirmado]);
ok(m4b.content === 'Pedro, sua audiência é dia 21.' && m4b.editada_em && m4b.conteudo_antes === 'Pedro, sua audiência é dia 20.', 'no CRM fica o texto novo, a marca de editada e o original guardado', m4b);
await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + m4.id, { texto: 'Pedro, sua audiência é dia 22.' });
ok((await msgs(C(4))).find(m => m.id === m4.id).conteudo_antes === 'Pedro, sua audiência é dia 20.', 'editar de novo mantém o primeiro texto como original');
r = await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + m4.id, { texto: 'Pedro, sua audiência é dia 22.' }); ok(r.st === 400, 'texto igual é recusado', r);
r = await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + m4.id, { texto: '   ' }); ok(r.st === 400, 'texto vazio é recusado');
await wh('5582955554444', false, 'Obrigado doutor'); const mu = (await msgs(C(4))).find(m => m.role === 'user');
r = await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + mu.id, { texto: 'x' }); ok(r.st === 400 && /enviada pelo escritório/.test(r.j.error), 'mensagem do cliente não pode ser editada', r);
r = await call('fran', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + mu.id); ok(r.st === 400, 'nem apagada');
r = await call('edu', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + m4.id, { texto: 'y' }); ok(r.st === 403, 'quem só vê Conversas não edita', r);
r = await call('edu', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + m4.id); ok(r.st === 403, 'nem apaga');
r = await call('intruso', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + m4.id); ok(r.st === 404, 'outro escritório não alcança a mensagem', r);
r = await call('intruso', 'PATCH', '/conversas/' + C(9) + '/mensagens/' + m4.id, { texto: 'z' }); ok(r.st === 404, 'nem passando a conversa dele com a mensagem daqui', r);
r = await call('fran', 'DELETE', '/conversas/' + C(1) + '/mensagens/' + m4.id); ok(r.st === 404, 'mensagem de outra conversa não casa', r);
ok((await evo()).edicoes.length === 2 && (await evo()).apagadas.length === 0, 'nenhuma das tentativas recusadas chegou ao WhatsApp');
// WhatsApp fora do ar: nada é marcado
await fetch(EVO + '/_falhar/1');
r = await call('fran', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + m4.id); ok(r.st === 502 && !(await msgs(C(4))).find(m => m.id === m4.id).apagada_em, 'WhatsApp recusou apagar: o CRM NÃO marca como apagada', r);
r = await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + m4.id, { texto: 'outro texto' }); ok(r.st === 502 && (await msgs(C(4))).find(m => m.id === m4.id).content === 'Pedro, sua audiência é dia 22.', 'WhatsApp recusou editar: o texto no CRM não muda', r);
await fetch(EVO + '/_falhar/0');
// apagar pra todos
r = await call('leo', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + m4.id); e = await evo(); m4b = (await msgs(C(4))).find(m => m.id === m4.id);
ok(r.st === 200 && r.j.apagada_em && r.j.apagada_por === 'Leo Souza', 'apagar responde ok', r);
ok(e.apagadas.length === 1 && e.apagadas[0].id === m4.wa_id && e.apagadas[0].fromMe === true && e.apagadas[0].remoteJid === '558255554444@s.whatsapp.net', 'o WhatsApp recebe o pedido de apagar a mensagem certa, no chat certo', e.apagadas);
ok(m4b.apagada_em && m4b.apagada_por === 'Leo Souza' && m4b.content === 'Pedro, sua audiência é dia 22.', 'no CRM a mensagem continua com o texto, marcada como apagada', m4b);
r = await call('fran', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + m4.id); ok(r.st === 400 && (await evo()).apagadas.length === 1, 'apagar de novo é recusado e não chama o WhatsApp');
r = await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + m4.id, { texto: 'voltei' }); ok(r.st === 400, 'mensagem apagada não pode ser editada');
const hist = await R.getRecentMessages(C(4)); ok(!hist.some(m => /audiência/.test(m.content)) && hist.some(m => m.content === 'Obrigado doutor'), 'a Júria não lê a mensagem apagada (o resto do histórico continua)', hist.map(m => m.content));
// WhatsApp não soube dizer em qual chat a mensagem está: segue pelo número salvo, mas AVISA que não confirmou
await call('fran', 'POST', '/leads/' + L(4) + '/responder', { texto: 'Mensagem sem rastro' }); await dorme(200);
const ms = (await msgs(C(4))).find(m => m.content === 'Mensagem sem rastro');
await set('messages', ms.id, { wa_id: 'NAO-EXISTE-NA-EVOLUTION' });
r = await call('fran', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + ms.id); e = await evo();
ok(r.st === 200 && r.j.confirmado === false && e.apagadas[e.apagadas.length - 1].remoteJid === '5582955554444@s.whatsapp.net', 'sem confirmação do chat: usa o número salvo e responde confirmado=false (a tela avisa pra conferir no celular)', [r.j, e.apagadas[e.apagadas.length - 1]]);
// prazos
await call('fran', 'POST', '/leads/' + L(4) + '/responder', { texto: 'Mensagem antiga' }); await dorme(200);
const mv = (await msgs(C(4))).find(m => m.content === 'Mensagem antiga');
await set('messages', mv.id, { created_at: new Date(Date.now() - 20 * 60000).toISOString() });
r = await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + mv.id, { texto: 'nova' }); ok(r.st === 400 && /15 minutos/.test(r.j.error), 'passou de 15 minutos: não edita, e explica por quê', r);
await set('messages', mv.id, { created_at: new Date(Date.now() - 50 * 3600000).toISOString() });
r = await call('fran', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + mv.id); ok(r.st === 400 && /2 dias/.test(r.j.error), 'passou de 2 dias: não apaga, e explica por quê', r);
// áudio/arquivo não edita; conversa "Do celular" é protegida da conta de suporte
await set('messages', mv.id, { created_at: new Date().toISOString(), content: '[áudio][audio:' + T + '/anexos/1-a.ogg]' });
r = await call('fran', 'PATCH', '/conversas/' + C(4) + '/mensagens/' + mv.id, { texto: 'nova' }); ok(r.st === 400 && /texto/.test(r.j.error), 'áudio não pode ser editado', r);
await set('conversations', C(4), { espelho: true });
r = await call('suporte', 'DELETE', '/conversas/' + C(4) + '/mensagens/' + mv.id); ok(r.st === 403, 'conta de suporte não mexe em conversa "Do celular"', r);
r = await call('suporte', 'POST', '/conversas/' + C(4) + '/fechar', { motivo: 'x' }); ok(r.st === 403, 'nem fecha');
r = await call('fran', 'POST', '/conversas/' + C(4) + '/fechar', { motivo: 'Assunto resolvido' }); ok(r.st === 200 && (await conv(C(4))).fechada_em, 'o escritório fecha conversa "Do celular" normalmente', r);
r = await call('suporte', 'GET', '/conversas/fechadas'); const f4 = r.j.fechadas.find(x => x.id === C(4));
ok(f4 && f4.motivo === null && f4.por === null, 'conta de suporte não lê o motivo nem quem fechou conversa "Do celular"', f4);
r = await call('fran', 'GET', '/conversas/fechadas'); ok(r.j.fechadas.find(x => x.id === C(4)).motivo === 'Assunto resolvido', 'o escritório lê normalmente');
console.log(f ? f + ' FALHA(S)' : 'TUDO PASSOU'); process.exit(f ? 1 : 0);
