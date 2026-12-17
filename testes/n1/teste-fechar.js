const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1 };
const agora = Date.now(); const iso = min => new Date(agora - min * 60000).toISOString();
async function abrir(b, o) {
  o = o || {};
  const pg = await (await b.newContext({ viewport: o.vp || { width: 1366, height: 768 } })).newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message)); const posts = [];
  const J = (r, x, st) => r.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(x) });
  const est = { fechadas: o.fechadas || [], leads: [
    { id: 'l1', nome: o.nomeLongo || 'Maria Souza', etapa: 'qualificado', conversation_id: 'c1', updated_at: iso(2), conversations: { contato: '5582999110001', status: 'encaminhado' } },
    { id: 'l2', nome: 'Saulo Cliente', etapa: 'fechado', conversation_id: 'c2', updated_at: iso(30), conversations: { contato: '5582999110002', status: 'encaminhado' } },
    { id: 'l3', nome: 'Pedro Antigo', etapa: 'perdido', conversation_id: 'c3', updated_at: iso(300), conversations: { contato: '5582999110003', status: 'encaminhado' } }],
    msgs: [
      { id: 'm1', role: 'user', content: 'Doutor, meu contrato é de consórcio', created_at: iso(40) },
      { id: 'm2', role: 'advogado', origem: 'crm', wa_id: 'WA2', content: 'Entendi, Maria. Vou analisar.', created_at: iso(30), apagada_em: null, editada_em: null },
      { id: 'm3', role: 'advogado', origem: 'crm', wa_id: 'WA3', content: 'Sua reunião é amanhã às 10h.', created_at: iso(3), apagada_em: null, editada_em: null },
      { id: 'm4', role: 'advogado', origem: 'crm', wa_id: 'WA4', content: '[áudio][audio:t1/anexos/9-z.ogg]', created_at: iso(2), apagada_em: null, editada_em: null },
      { id: 'm5', role: 'advogado', origem: 'crm', wa_id: 'WA5', content: 'Mensagem de três dias atrás', created_at: iso(60 * 80), apagada_em: null, editada_em: null }] };
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null;
    if (m !== 'GET') posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, o.eu || { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: true, papel: 'admin', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/leads') return J(r, { leads: est.leads });
    if (u === '/api/crm/conversas/fechadas') return J(r, o.semSql ? { disponivel: false, mensagens: false, fechadas: [] } : { disponivel: true, mensagens: true, fechadas: est.fechadas });
    if (u === '/api/crm/outros') return J(r, { conversas: [{ id: 'o1', contato: '5582988880000', nome_contato: 'Fornecedor Zé', updated_at: iso(500) }] });
    if (/\/mensagens$/.test(u) && m === 'GET') return J(r, { mensagens: o.semSql ? est.msgs.map(x => ({ id: x.id, role: x.role, origem: x.origem, wa_id: x.wa_id, content: x.content, created_at: x.created_at })) : est.msgs });
    if (/\/conversas\/c1\/fechar$/.test(u)) { if (o.falhaFechar && posts.filter(p => p[1] === u).length === 1) return J(r, { error: 'não consegui fechar a conversa — tente de novo em instantes' }, 500); est.fechadas.push({ id: 'c1', em: new Date().toISOString(), por: 'Dr. Francisco', motivo: body.motivo }); if (body.perdido) est.leads[0].etapa = 'perdido'; return J(r, { ok: true, perdido: !!body.perdido, aviso: null }); }
    if (/\/conversas\/[^/]+\/reabrir$/.test(u)) { const cid = u.split('/')[4]; est.fechadas = est.fechadas.filter(f => f.id !== cid); return J(r, { ok: true, leadPerdido: cid === 'c3' || cid === 'c1' }); }
    if (/\/conversas\/c1\/mensagens\/m3$/.test(u) && m === 'PATCH') { if (o.falhaEdit && posts.filter(p => p[0] === 'PATCH').length === 1) return J(r, { error: 'o WhatsApp não aceitou a edição — a mensagem continua como estava. Confira se o WhatsApp está conectado.' }, 502); est.msgs[2].content = body.texto; est.msgs[2].editada_em = new Date().toISOString(); return J(r, { ok: true, editada_em: est.msgs[2].editada_em }); }
    if (/\/conversas\/c1\/mensagens\/m2$/.test(u) && m === 'DELETE') { est.msgs[1].apagada_em = new Date().toISOString(); est.msgs[1].apagada_por = 'Dr. Francisco'; return J(r, { ok: true, apagada_em: est.msgs[1].apagada_em, apagada_por: 'Dr. Francisco' }); }
    if (u === '/api/crm/whats/status') return J(r, { conectado: true });
    if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true }, catalogo: [] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.12'); localStorage.setItem('crm_nov_visto', '2.7.12'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1000);
  await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(800);
  return { pg, erros, posts, est };
}
const itens = pg => pg.locator('#wlitens .witem b').allTextContents();
(async () => {
  const b = await chromium.launch();
  // ===== 1) computador, administrador =====
  let { pg, erros, posts, est } = await abrir(b, { fechadas: [{ id: 'c3', em: iso(200), por: 'Leo', motivo: 'Achou caro' }], falhaFechar: true, falhaEdit: true });
  ok((await pg.locator('#wchips .wchip').allTextContents()).join('|') === 'Todas|Precisam de você|Com a IA|Do celular|Fechadas', 'aba Fechadas aparece no fim dos filtros');
  ok((await itens(pg)).join('|') === 'Maria Souza|Saulo Cliente', 'conversa fechada não aparece em Todas (' + (await itens(pg)).join('|') + ')');
  await pg.locator('#wchips .wchip', { hasText: 'Fechadas' }).click(); await pg.waitForTimeout(500);
  ok((await itens(pg)).join('|') === 'Pedro Antigo' && (await pg.locator('#wlitens .witem small').first().textContent()).includes('Achou caro'), 'aba Fechadas lista a conversa com o motivo');
  await pg.locator('#wchips .wchip', { hasText: 'Todas' }).click(); await pg.waitForTimeout(400);
  await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(700);
  ok(await pg.locator('#fechBt').isVisible() && await pg.locator('#reabBt').count() === 0, 'conversa aberta tem o botão Fechar no topo');
  await pg.screenshot({ path: S + '/n1/f1-chat.png' });
  await pg.click('#fechBt'); await pg.waitForTimeout(300);
  ok(await pg.locator('.modal h3', { hasText: 'Fechar conversa' }).count() === 1 && await pg.isChecked('#fc_perd'), 'janela de fechar abre com "Venda perdida" marcado pra lead em negociação');
  await pg.click('#fc_bt'); await pg.waitForTimeout(200);
  ok((await pg.textContent('#fc_err')).includes('motivo') && posts.length === 0, 'sem motivo não fecha quando vai pra Venda perdida');
  await pg.selectOption('#fc_mot', 'Outro'); await pg.click('#fc_bt'); await pg.waitForTimeout(150);
  ok((await pg.textContent('#fc_err')).includes('Detalhes'), '"Outro" pede o detalhe');
  await pg.selectOption('#fc_mot', 'Não se encaixa na tese'); await pg.fill('#fc_obs', 'contrato de consórcio');
  await pg.screenshot({ path: S + '/n1/f2-modal.png' });
  await pg.click('#fc_bt'); await pg.waitForTimeout(500);
  ok((await pg.textContent('#fc_err')).includes('não consegui fechar') && !(await pg.isDisabled('#fc_bt')), 'erro do servidor aparece e deixa tentar de novo');
  await pg.click('#fc_bt'); await pg.waitForTimeout(700);
  const pf = posts.filter(p => p[1] === '/api/crm/conversas/c1/fechar');
  ok(pf.length === 2 && pf[1][2].motivo === 'Não se encaixa na tese — contrato de consórcio' && pf[1][2].perdido === true, 'envia motivo e a opção de Venda perdida');
  ok((await itens(pg)).join('|') === 'Saulo Cliente' && await pg.locator('#wahd b', { hasText: 'Selecione uma conversa' }).count() === 1, 'a conversa sai da lista e o painel volta pro "Selecione uma conversa"');
  ok(await pg.evaluate(() => LEADS.find(l => l.id === 'l1').etapa) === 'perdido', 'o lead já aparece como Venda perdida na tela');
  await pg.locator('#wchips .wchip', { hasText: 'Precisam de você' }).click(); await pg.waitForTimeout(300);
  ok(!(await itens(pg)).includes('Maria Souza'), 'fechada também some de "Precisam de você"');
  await pg.locator('#wchips .wchip', { hasText: 'Fechadas' }).click(); await pg.waitForTimeout(400);
  ok((await itens(pg)).join('|') === 'Maria Souza|Pedro Antigo', 'aparece na aba Fechadas, a mais recente primeiro (' + (await itens(pg)).join('|') + ')');
  await pg.screenshot({ path: S + '/n1/f3-fechadas.png' });
  // reabrir
  await pg.locator('#wlitens .witem', { hasText: 'Maria Souza' }).click(); await pg.waitForTimeout(700);
  ok(await pg.locator('#reabBt').isVisible() && await pg.locator('#fechBt').count() === 0, 'conversa fechada mostra Reabrir no lugar de Fechar');
  await pg.click('#reabBt'); await pg.waitForTimeout(900);
  ok(posts.some(p => p[1] === '/api/crm/conversas/c1/reabrir') && await pg.locator('#wchips .wchip.on', { hasText: 'Todas' }).count() === 1 && (await itens(pg)).includes('Maria Souza'), 'reabrir devolve a conversa pra lista Todas');
  ok(await pg.locator('#fechBt').isVisible(), 'e a conversa reaberta continua aberta na tela, com o Fechar de volta');
  // cliente: sem opção de Venda perdida
  await pg.evaluate(() => abrirChat('l2')); await pg.waitForTimeout(600);
  await pg.click('#fechBt'); await pg.waitForTimeout(300);
  ok(await pg.locator('#fc_perd').count() === 0 && (await pg.locator('.modal').first().textContent()).includes('Funil não muda'), 'cliente (Venda fechada): não oferece Venda perdida e explica');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  // ===== editar / apagar =====
  await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(700);
  const mais = await pg.evaluate(() => [...document.querySelectorAll('#cchat [data-mid]')].map(e => [e.getAttribute('data-mid'), !!e.querySelector('.wmais')]));
  ok(JSON.stringify(mais) === JSON.stringify([['m1', false], ['m2', true], ['m3', true], ['m4', true], ['m5', false]]), 'o ⋯ só aparece em mensagem do escritório, recente (cliente e antiga ficam sem): ' + JSON.stringify(mais));
  await pg.locator('#cchat [data-mid="m3"]').hover(); await pg.locator('#cchat [data-mid="m3"] .wmais').click(); await pg.waitForTimeout(300);
  ok(!(await pg.isDisabled('#mm_ed')), 'mensagem de 3 minutos pode ser editada');
  await pg.click('#mm_ed'); await pg.waitForTimeout(300);
  ok(await pg.inputValue('#ed_tx') === 'Sua reunião é amanhã às 10h.', 'janela de edição vem com o texto atual');
  await pg.click('#ed_bt'); await pg.waitForTimeout(150);
  ok((await pg.textContent('#ed_err')).includes('igual'), 'texto igual não é enviado');
  await pg.fill('#ed_tx', 'Sua reunião é amanhã às 11h.'); await pg.click('#ed_bt'); await pg.waitForTimeout(500);
  ok((await pg.textContent('#ed_err')).includes('não aceitou a edição') && (await pg.locator('#cchat [data-mid="m3"]').textContent()).includes('10h'), 'WhatsApp recusou: o erro aparece e a bolha não muda');
  await pg.click('#ed_bt'); await pg.waitForTimeout(600);
  const b3 = await pg.locator('#cchat [data-mid="m3"]').textContent();
  ok(b3.includes('11h') && b3.includes('editada') && !b3.includes('10h'), 'depois de editar, a bolha mostra o texto novo e "editada"');
  await pg.locator('#cchat [data-mid="m4"]').hover(); await pg.locator('#cchat [data-mid="m4"] .wmais').click(); await pg.waitForTimeout(300);
  ok(await pg.isDisabled('#mm_ed') && (await pg.locator('.modal').first().textContent()).includes('Só mensagem de texto'), 'áudio não pode ser editado, e explica');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  await pg.locator('#cchat [data-mid="m2"]').hover(); await pg.locator('#cchat [data-mid="m2"] .wmais').click(); await pg.waitForTimeout(300);
  ok(await pg.isDisabled('#mm_ed') && (await pg.locator('.modal').first().textContent()).includes('15 minutos'), 'mensagem de 30 minutos não edita mais, e explica');
  await pg.click('#mm_ap'); await pg.waitForTimeout(300);
  ok((await pg.locator('.modal').first().textContent()).includes('continua aparecendo'), 'confirmação explica que no CRM a mensagem continua visível');
  await pg.screenshot({ path: S + '/n1/f4-apagar.png' });
  await pg.click('#ap_bt'); await pg.waitForTimeout(600);
  const b2 = pg.locator('#cchat [data-mid="m2"]');
  ok((await b2.textContent()).includes('Mensagem apagada em ' + new Date().toLocaleDateString('pt-BR')) && (await b2.textContent()).includes('Vou analisar'), 'bolha fica "Mensagem apagada em <data>" e o texto continua visível');
  ok(await b2.locator('.wmais').count() === 0 && await b2.locator('.wreply').count() === 0, 'mensagem apagada não oferece mais editar, apagar nem responder');
  ok(posts.filter(p => p[0] === 'DELETE').length === 1 && posts.filter(p => p[0] === 'PATCH').length === 2, 'uma chamada de apagar e duas de editar (a recusada e a aceita)');
  await pg.screenshot({ path: S + '/n1/f5-bolhas.png' });
  // atualização ao vivo traz a marca feita em outro computador
  est.msgs[2].apagada_em = new Date().toISOString();
  await pg.evaluate(() => atualizarChatAberto()); await pg.waitForTimeout(700);
  ok((await pg.locator('#cchat [data-mid="m3"]').textContent()).includes('Mensagem apagada em'), 'apagou em outro computador: a bolha atualiza sozinha');
  ok(!erros.length, 'computador: sem erro de JS: ' + erros.join(' | '));
  // ===== 2) celular, nome comprido =====
  ({ pg, erros, posts } = await abrir(b, { vp: { width: 390, height: 844 }, nomeLongo: 'Construtora e Incorporadora Horizonte Azul do Nordeste Ltda' }));
  const larg = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  ok(larg[0] <= larg[1], 'celular: a tela não rola pro lado (' + larg.join('/') + ')');
  await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(700);
  const cx = await pg.locator('#fechBt').boundingBox();
  ok(cx && cx.x >= 0 && cx.x + cx.width <= 390 && cx.width >= 30, 'celular: botão Fechar inteiro na tela, mesmo com nome comprido ' + JSON.stringify(cx));
  await pg.screenshot({ path: S + '/n1/f6-cel.png' });
  await pg.click('#fechBt'); await pg.waitForTimeout(300);
  const mx = await pg.locator('.modal').first().boundingBox();
  ok(mx && mx.x >= 0 && mx.x + mx.width <= 390, 'celular: janela de fechar cabe na tela');
  await pg.screenshot({ path: S + '/n1/f7-cel-modal.png' });
  ok(!erros.length, 'celular: sem erro de JS: ' + erros.join(' | '));
  // ===== 3) quem só vê Conversas =====
  ({ pg, erros } = await abrir(b, { fechadas: [{ id: 'c3', em: iso(200), por: 'Leo', motivo: 'Achou caro' }], eu: { id: 'u2', nome: 'Edu', email: 'e@x.com', admin: false, papel: 'estagiario', financeiro: 'nao', acessos: { comercial: 'nao', conversas: 've', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } } }));
  ok((await pg.locator('#wchips .wchip').allTextContents()).includes('Fechadas'), 'só leitura: vê a aba Fechadas');
  await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(700);
  ok(await pg.locator('#fechBt').count() === 0 && await pg.locator('#cchat .wmais').count() === 0, 'só leitura: sem botão Fechar e sem ⋯ nas mensagens');
  // ===== 4) antes do SQL =====
  ({ pg, erros } = await abrir(b, { semSql: true }));
  ok(!(await pg.locator('#wchips .wchip').allTextContents()).includes('Fechadas'), 'antes do SQL: a aba Fechadas não aparece');
  await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(700);
  ok(await pg.locator('#fechBt').count() === 0 && await pg.locator('#cchat .wmais').count() === 0 && await pg.locator('#cchat [data-mid]').count() === 5, 'antes do SQL: chat igual a hoje, sem botões novos');
  ok(!erros.length, 'antes do SQL: sem erro de JS: ' + erros.join(' | '));
  // ===== 5) "Do celular" =====
  ({ pg, erros, posts } = await abrir(b, {}));
  await pg.locator('#wchips .wchip', { hasText: 'Do celular' }).click(); await pg.waitForTimeout(600);
  await pg.locator('#wlitens .witem', { hasText: 'Fornecedor Zé' }).click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#fechBt').isVisible(), 'conversa "Do celular" também tem o botão Fechar');
  await pg.click('#fechBt'); await pg.waitForTimeout(300);
  ok(await pg.locator('#fc_perd').count() === 0, '"Do celular" não tem lead: sem opção de Venda perdida');
  ok(!erros.length, 'do celular: sem erro de JS: ' + erros.join(' | '));
  await b.close();
})().catch(e => { console.error('FALHA', e.message); process.exit(1) });
