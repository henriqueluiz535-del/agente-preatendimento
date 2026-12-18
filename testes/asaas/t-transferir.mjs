// Transferir o atendimento de um lead: servidor de verdade + banco e WhatsApp de mentira.
// uso: node t-transferir.mjs migrado|sematend
const B = 'http://127.0.0.1:3998', API = B + '/api/crm', PG = 'http://127.0.0.1:54331', EVO = 'http://127.0.0.1:54410';
const T = '9d5c0c0e-0000-4000-8000-000000000001';
const UID = { fran: 'aaaaaaaa-0000-4000-8000-00000000000f', leo: 'aaaaaaaa-0000-4000-8000-00000000000c', vera: 'aaaaaaaa-0000-4000-8000-00000000000d', edu: 'aaaaaaaa-0000-4000-8000-000000000009', intruso: 'aaaaaaaa-0000-4000-8000-00000000000e', suporte: 'aaaaaaaa-0000-4000-8000-00000000000b', fina: 'aaaaaaaa-0000-4000-8000-00000000000a' };
const L1 = 'cccccccc-0000-4000-8000-000000000001', L2 = 'cccccccc-0000-4000-8000-000000000002', LALHEIO = 'cccccccc-0000-4000-8000-000000000009';
const C1 = 'bbbbbbbb-0000-4000-8000-000000000001', C2 = 'bbbbbbbb-0000-4000-8000-000000000002';
const modo = process.argv[2] || 'migrado';
let falhas = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) falhas++; };
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(API + rota, { method: metodo, headers: { ...(quem ? { Authorization: 'Bearer ' + quem } : {}), 'Content-Type': 'application/json' }, body: metodo === 'GET' ? undefined : JSON.stringify(corpo || {}) }); let j = null; try { j = await r.json() } catch {} return { st: r.status, j: j || {} }; };
const db = async () => (await fetch(PG + '/_db')).json();
const evo = async () => (await fetch(EVO + '/_estado')).json();
const lead = async (id) => (await db()).leads.find(l => l.id === id);
const msgs = async (c) => (await db()).messages.filter(m => m.conversation_id === c);
const doLead = (r, id) => (r.j.leads || []).find(l => l.id === id);
const R = (id) => '/leads/' + id + '/atendente';
let r;
// quem é quem: fran = administrador · leo = comercial (responde em Conversas) · vefin (Vera) = advogada · edu = estagiário (só vê Conversas)
r = await call('fran', 'POST', '/leads/' + L1 + '/responder', { texto: 'Olá, Saulo. Segredo do caso: valor do acordo 80 mil.' }); ok(r.st === 200, '(prepara) o administrador manda uma mensagem na conversa do Saulo', r);
const M0 = (await msgs(C1)).find(m => /Segredo/.test(m.content));

if (modo !== 'migrado') {
  r = await call('leo', 'GET', '/leads'); ok(r.st === 200 && r.j.transferir === false && doLead(r, L1).conversation_id === C1, 'antes do SQL: a lista de leads vem como sempre, e a tela sabe que ainda não tem transferência', r.j.transferir);
  r = await call('leo', 'POST', R(L1), { usuario_id: UID.vera }); ok(r.st === 409 && /preparado/.test(r.j.error), 'antes do SQL: transferir responde 409, sem erro 500', r);
  r = await call('leo', 'GET', '/leads/' + L1 + '/mensagens'); ok(r.st === 200 && r.j.mensagens.length >= 1, 'antes do SQL: abrir a conversa continua funcionando pra todos', r.st);
  r = await call('vefin', 'POST', '/leads/' + L1 + '/responder', { texto: 'tudo certo' }); ok(r.st === 200, 'antes do SQL: responder continua funcionando', r);
  r = await call('leo', 'GET', '/conversas-previa'); ok(r.st === 200 && !!r.j.previas[C1], 'antes do SQL: as prévias continuam vindo', r.st);
  r = await call('leo', 'GET', '/conversas/fechadas'); ok(r.st === 200, 'antes do SQL: a aba Fechadas continua abrindo', r.st);
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK (' + modo + ')'); process.exit(falhas ? 1 : 0);
}

r = await call('leo', 'GET', '/leads'); ok(r.st === 200 && r.j.transferir === true && doLead(r, L1).conversation_id === C1 && !doLead(r, L1).atendimento_com_outro, 'sem ninguém responsável: todos veem a conversa (como hoje)');
// ---------- quem pode transferir, e pra quem ----------
r = await call(null, 'POST', R(L1), { usuario_id: UID.vera }); ok(r.st === 401, 'sem login: 401');
r = await call('edu', 'POST', R(L1), { usuario_id: UID.vera }); ok(r.st === 403, 'quem só consulta Conversas (estagiário) não transfere', r);
r = await call('intruso', 'POST', R(L1), { usuario_id: UID.intruso }); ok(r.st === 404 && !(await lead(L1)).atendente_id, 'outro escritório não transfere lead daqui (404)', r);
r = await call('leo', 'POST', R(LALHEIO), { usuario_id: UID.vera }); ok(r.st === 404, 'lead de outro escritório: 404', r);
for (const [alvo, nome] of [[UID.intruso, 'pessoa de outro escritório'], [UID.edu, 'pessoa que não responde em Conversas'], [UID.suporte, 'a conta de suporte da agência'], ['aaaaaaaa-0000-4000-8000-0000000000ff', 'pessoa que não existe'], ['xyz', 'id torto']]) {
  r = await call('leo', 'POST', R(L1), { usuario_id: alvo }); ok(r.st === 400 && !(await lead(L1)).atendente_id, 'não transfere pra ' + nome, r);
}
// ---------- Leo passa o atendimento do Saulo pra Vera ----------
r = await call('leo', 'POST', R(L1), { usuario_id: UID.vera }); let l = await lead(L1);
ok(r.st === 200 && r.j.atendente_id === UID.vera && l.atendente_id === UID.vera && l.atendente_por === 'Leo Souza' && !!l.atendente_desde, 'Leo transfere pra Vera: fica gravado com quem está, desde quando e quem passou', [r.j, l.atendente_por]);
ok((await db()).crm_comentarios.some(c => c.lead_id === L1 && /transferido para Vera/.test(c.texto) && c.autor === 'Leo Souza'), 'fica registrado nos comentários do lead');
// o que o Leo (que passou) e os outros enxergam agora
r = await call('leo', 'GET', '/leads'); let x = doLead(r, L1);
ok(x && x.nome === 'Saulo Pereira' && x.etapa === 'fechado' && x.conversation_id === null && x.conversations === null && x.atendimento_com_outro === true && /Vera/.test(x.atendente_nome), 'pro Leo: o lead continua no funil, mas sem a conversa nem o telefone, e com o nome de quem está atendendo', x);
ok(!JSON.stringify(x).includes('5582988887777') && doLead(r, L2).conversation_id === C2, 'o telefone do cliente não vai junto; os outros leads não mudam');
const tenta = async (quem, metodo, rota, corpo, nome) => { r = await call(quem, metodo, rota, corpo); ok(r.st === 403 && r.j.comOutro === true, quem + ' NÃO ' + nome, r); };
const nMsg = (await msgs(C1)).length, nEnv = JSON.stringify(await evo()).length;
await tenta('leo', 'GET', '/leads/' + L1 + '/mensagens', null, 'lê as mensagens');
await tenta('leo', 'POST', '/leads/' + L1 + '/responder', { texto: 'oi' }, 'responde');
await tenta('leo', 'POST', '/leads/' + L1 + '/agendar', { texto: 'depois', enviar_em: new Date(Date.now() + 864e5).toISOString() }, 'agenda mensagem');
await tenta('leo', 'GET', '/leads/' + L1 + '/agendadas', null, 'vê as agendadas');
await tenta('leo', 'POST', '/leads/' + L1 + '/grupo', { nome: 'G' }, 'cria grupo com o cliente');
await tenta('leo', 'POST', '/arquivo', { cid: C1, arquivo: 'JVBERi0x', arquivo_mime: 'application/pdf', arquivo_nome: 'a.pdf' }, 'manda arquivo');
await tenta('leo', 'POST', '/audio', { cid: C1, audio: 'AAAA' }, 'manda áudio');
await tenta('leo', 'POST', '/conversas/' + C1 + '/fechar', { motivo: 'x' }, 'fecha a conversa');
await tenta('leo', 'POST', '/conversas/' + C1 + '/reabrir', {}, 'reabre a conversa');
await tenta('leo', 'PATCH', '/conversas/' + C1 + '/mensagens/' + M0.id, { texto: 'mudei' }, 'edita mensagem');
await tenta('leo', 'DELETE', '/conversas/' + C1 + '/mensagens/' + M0.id, {}, 'apaga mensagem');
await tenta('leo', 'POST', R(L1), { usuario_id: UID.leo }, 'pega o atendimento de volta sozinho');
await tenta('leo', 'POST', R(L1), { usuario_id: null }, 'devolve o que não está com ele');
await tenta('fina', 'GET', '/leads/' + L1 + '/mensagens', null, 'lê as mensagens (outra pessoa da equipe)');
// o banco de verdade aceita o mesmo id escrito sem hífens ou entre chaves: tem de barrar também
const semHifen = L1.replace(/-/g, ''), chaves = '{' + L1 + '}', C1sem = C1.replace(/-/g, '');
await tenta('leo', 'GET', '/leads/' + semHifen + '/mensagens', null, 'lê as mensagens escrevendo o id sem hífens');
await tenta('leo', 'GET', '/leads/' + encodeURIComponent(chaves) + '/mensagens', null, 'lê as mensagens escrevendo o id entre chaves');
await tenta('leo', 'POST', '/leads/' + semHifen + '/responder', { texto: 'oi' }, 'responde com o id sem hífens');
await tenta('leo', 'POST', '/leads/' + semHifen + '/agendar', { texto: 'x', enviar_em: new Date(Date.now() + 864e5).toISOString() }, 'agenda com o id sem hífens');
await tenta('leo', 'POST', '/arquivo', { cid: C1sem, arquivo: 'JVBERi0x', arquivo_mime: 'application/pdf', arquivo_nome: 'a.pdf' }, 'manda arquivo com o id da conversa sem hífens');
await tenta('leo', 'POST', '/audio', { cid: C1sem, audio: 'AAAA' }, 'manda áudio com o id da conversa sem hífens');
// outros caminhos que mandam ou mostram coisa da conversa
await tenta('leo', 'POST', '/rapidas/dddddddd-0000-4000-8000-000000000001/enviar', { cid: C1 }, 'manda mensagem rápida na conversa');
await tenta('leo', 'POST', '/rapidas/dddddddd-0000-4000-8000-000000000001/enviar', { cid: C1sem }, 'manda mensagem rápida (id sem hífens)');
await tenta('leo', 'GET', '/leads/' + L1 + '/foto', null, 'pega a foto do WhatsApp do cliente');
r = await call('fran', 'POST', '/parcelas', { lead_id: L1, vencimento: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), valor: 300, descricao: 'Honorários' }); const PARC = r.j.parcelas[0].id;
await tenta('fina', 'POST', '/parcelas/' + PARC + '/cobrar', { texto: 'Olá, sua parcela vence dia 10.' }, 'manda cobrança pelo WhatsApp na conversa (financeiro)');
await tenta('leo', 'PATCH', '/leads/' + L1, { etapa: 'perdido', motivo_perda: 'desistiu' }, 'marca venda perdida (isso fecharia a conversa)');
ok((await lead(L1)).etapa === 'fechado' && !(await db()).conversations.find(c => c.id === C1).fechada_em, 'o lead não mudou de etapa e a conversa não foi fechada');
r = await call('leo', 'PATCH', '/leads/' + L1, { notas: 'anotação do funil' }); ok(r.st === 200 && (await lead(L1)).notas === 'anotação do funil', 'mas anotar e mover o lead entre as outras etapas do funil continua liberado', r);
ok((await msgs(C1)).length === nMsg && JSON.stringify(await evo()).length === nEnv && (await msgs(C1)).find(m => m.id === M0.id).content === M0.content, 'nenhuma tentativa barrada mexeu na conversa nem mandou nada pro WhatsApp');
r = await call('leo', 'GET', '/conversas-previa'); ok(r.st === 200 && !r.j.previas[C1] && !JSON.stringify(r.j).includes('Segredo'), 'a prévia da conversa (última mensagem) não vai pro Leo', Object.keys(r.j.previas || {}));
r = await call('leo', 'GET', '/casos/' + L1);
ok(r.st === 200 && r.j.lead && r.j.lead.conversation_id === null && r.j.lead.conversations === null && r.j.lead.atendimento_com_outro === true && (r.j.documentos || []).length === 0 && !JSON.stringify(r.j).includes('5582988887777'), 'a pasta do caso abre pro Leo, mas sem telefone, sem a conversa e sem os arquivos dela', r.j.lead);
r = await call('leo', 'GET', '/casos'); const cs = (r.j.casos || []).find(c => c.id === L1 || c.lead_id === L1 || (c.lead && c.lead.id === L1));
ok(r.st === 200 && !JSON.stringify(r.j).includes('5582988887777') && !JSON.stringify(r.j).includes(C1) && JSON.stringify(r.j).includes('558299990000'), 'a lista de casos não traz o telefone nem o id da conversa transferida (os outros clientes continuam completos)', cs);
r = await call('vefin', 'GET', '/casos/' + L1); ok(r.st === 200 && r.j.lead.conversation_id === C1 && r.j.lead.conversations.contato === '5582988887777', 'pra Vera a pasta vem completa');
r = await call('leo', 'GET', '/leads'); ok(doLead(r, L1).primeira_msg == null && JSON.stringify(doLead(r, L1).dados) === '{}', 'nem a primeira mensagem do cliente nem as anotações que a Júria tirou da conversa vão na lista de leads do Leo', doLead(r, L1).dados);
r = await call('leo', 'GET', '/leads/' + L2 + '/mensagens'); ok(r.st === 200, 'as outras conversas do Leo continuam normais');
// ---------- a Vera (responsável) e o administrador ----------
r = await call('vefin', 'GET', '/leads'); x = doLead(r, L1); ok(x.conversation_id === C1 && !x.atendimento_com_outro && x.conversations && x.conversations.contato === '5582988887777', 'pra Vera: a conversa está lá, inteira');
r = await call('vefin', 'GET', '/leads/' + L1 + '/mensagens'); ok(r.st === 200 && r.j.mensagens.some(m => /Segredo/.test(m.content)), 'Vera lê as mensagens');
r = await call('vefin', 'POST', '/leads/' + L1 + '/responder', { texto: 'Assumi seu atendimento, Saulo.' }); ok(r.st === 200, 'Vera responde', r);
r = await call('vefin', 'GET', '/conversas-previa'); ok(!!r.j.previas[C1], 'Vera recebe a prévia');
r = await call('vefin', 'POST', '/leads/' + L1 + '/agendar', { texto: 'Lembrete de amanhã', enviar_em: new Date(Date.now() + 864e5).toISOString() }); const AG = r.j.agendada && r.j.agendada.id || (r.j.id) || ((await db()).crm_agendadas[0] || {}).id;
ok(r.st === 200 && !!AG, 'Vera agenda uma mensagem', r);
r = await call('leo', 'DELETE', '/agendadas/' + AG); ok(r.st === 403 && (await db()).crm_agendadas.find(a => a.id === AG).status !== 'cancelada', 'Leo não cancela a mensagem agendada de uma conversa que não é dele', r);
r = await call('fran', 'GET', '/leads'); x = doLead(r, L1); ok(x.conversation_id === C1 && !x.atendimento_com_outro && /Vera/.test(x.atendente_nome), 'o administrador continua vendo a conversa, e sabe com quem está');
r = await call('fran', 'GET', '/leads/' + L1 + '/mensagens'); ok(r.st === 200, 'o administrador lê');
r = await call('suporte', 'GET', '/leads/' + L1 + '/mensagens'); ok(r.st === 200, 'a conta de suporte (que entra como administrador) também');
// fechar a conversa: a Vera pode; some da aba Fechadas dos outros
r = await call('vefin', 'POST', '/conversas/' + C1 + '/fechar', { motivo: 'Resolvido' }); ok(r.st === 200, 'Vera fecha a conversa', r);
r = await call('leo', 'GET', '/conversas/fechadas'); ok(r.st === 200 && !(r.j.fechadas || []).some(f => f.id === C1), 'a conversa fechada da Vera não aparece na aba Fechadas do Leo', (r.j.fechadas || []).map(f => f.id));
r = await call('vefin', 'GET', '/conversas/fechadas'); ok((r.j.fechadas || []).some(f => f.id === C1), 'aparece na da Vera');
r = await call('vefin', 'POST', '/conversas/' + C1 + '/reabrir', {}); ok(r.st === 200, 'Vera reabre', r);
// ---------- o administrador passa pra outra pessoa; depois é devolvido ----------
r = await call('fran', 'POST', R(L1), { usuario_id: UID.leo }); ok(r.st === 200 && (await lead(L1)).atendente_id === UID.leo, 'o administrador passa o atendimento da Vera pro Leo', r);
r = await call('vefin', 'GET', '/leads/' + L1 + '/mensagens'); ok(r.st === 403, 'agora é a Vera que não lê');
r = await call('leo', 'GET', '/leads/' + L1 + '/mensagens'); ok(r.st === 200, 'e o Leo lê');
r = await call('leo', 'DELETE', '/agendadas/' + AG); ok(r.st === 200, 'e cancela a agendada');
r = await call('leo', 'POST', R(L1), { usuario_id: UID.leo }); ok(r.st === 200, 'transferir pra quem já está: não dá erro');
r = await call('leo', 'POST', R(L1), { usuario_id: null }); l = await lead(L1);
ok(r.st === 200 && !l.atendente_id && !l.atendente_por && (await db()).crm_comentarios.some(c => /devolvido para a equipe/.test(c.texto)), 'Leo devolve pra equipe: fica sem responsável e registrado', l);
r = await call('vefin', 'GET', '/leads/' + L1 + '/mensagens'); ok(r.st === 200, 'devolvido: a Vera volta a ler');
r = await call('fina', 'GET', '/leads'); ok(doLead(r, L1).conversation_id === C1 && !doLead(r, L1).atendimento_com_outro, 'e todos voltam a ver a conversa na lista');
// pegar pra si
r = await call('vefin', 'POST', R(L2), { usuario_id: UID.vera }); ok(r.st === 200 && (await lead(L2)).atendente_id === UID.vera, 'dá pra pegar um atendimento pra si mesma');
r = await call('leo', 'PATCH', '/leads/' + L2, { atendente_id: UID.leo, notas: 'x' }); ok((await lead(L2)).atendente_id === UID.vera, 'editar o lead pelo funil não muda o responsável (campo não aceito)', r.st);
// a pessoa que está com o atendimento é desativada: as conversas dela voltam pra equipe
r = await call('fran', 'PATCH', '/equipe/' + UID.vera, { ativo: false });
ok(r.st === 200 && !(await lead(L2)).atendente_id, 'administrador desativou a Vera: o atendimento que estava só com ela volta pra todos', [r, (await lead(L2)).atendente_id]);
r = await call('leo', 'GET', '/leads/' + L2 + '/mensagens'); ok(r.st === 200, 'e o Leo volta a abrir aquela conversa');
r = await fetch(B + '/health'); ok(r.status === 200, 'servidor no ar no fim');
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
