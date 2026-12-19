// Conversas no celular: a lista OU a conversa aberta, nunca uma embaixo da outra (clicando como o advogado)
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); if (!c) process.exitCode = 1 };
const iso = min => new Date(Date.now() - min * 60000).toISOString();
async function abrir(b, o) {
  o = Object.assign({ w: 390, h: 844, cel: true }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel });
  const pg = await ctx.newPage(); const erros = []; pg.on('pageerror', e => erros.push(e.message)); const posts = [];
  const J = (r, x, st) => r.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(x) });
  const leads = Array.from({ length: 14 }, (_, i) => ({ id: 'l' + (i + 1), nome: ['Maria Aparecida dos Santos Oliveira Albuquerque', 'Saulo Pereira', 'Pedro Antigo'][i] || 'Contato ' + (i + 1), etapa: i === 2 ? 'perdido' : (i === 1 ? 'fechado' : 'qualificado'), area_juridica: 'previdenciário', conversation_id: 'c' + (i + 1), updated_at: iso(2 + i * 9), conversations: { contato: '55829991100' + String(i).padStart(2, '0'), status: 'encaminhado' } }));
  const msgs = [{ id: 'm1', role: 'user', content: 'Doutor, quando é a nossa reunião? Preciso me organizar com o trabalho.', created_at: iso(40) }, { id: 'm2', role: 'advogado', origem: 'crm', wa_id: 'WA2', content: 'Pode trazer os contracheques dos últimos 3 meses.', created_at: iso(30) }, { id: 'm3', role: 'advogado', origem: 'crm', wa_id: 'WA3', content: 'Sua reunião é amanhã às 10h.', created_at: iso(3) }];
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: true, papel: 'admin', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/leads') return J(r, { leads });
    if (u === '/api/crm/conversas/fechadas') return J(r, { disponivel: true, mensagens: true, fechadas: [{ id: 'c3', em: iso(200), por: 'Leo', motivo: 'Achou caro' }] });
    if (u === '/api/crm/outros') return J(r, { conversas: [] });
    if (/\/mensagens$/.test(u) && m === 'GET') return J(r, { mensagens: msgs });
    if (/\/responder$/.test(u)) { msgs.push({ id: 'n' + msgs.length, role: 'advogado', origem: 'crm', wa_id: 'W' + msgs.length, content: body.texto, created_at: new Date().toISOString() }); return J(r, { ok: true }); }
    if (u === '/api/crm/casos') return J(r, { casos: [], metaDisponivel: true });
    if (u === '/api/crm/casos/l2') return J(r, { lead: leads[1], metaDisponivel: true, caso: { status: 'ativo' }, parcelas: [], fechamentos: [], compromissos: [], demandas: [], arquivos: [], anotacoes: [], movimentos: [] });
    if (u === '/api/crm/whats/status') return J(r, { conectado: true });
    if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true }, catalogo: [] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.14'); localStorage.setItem('crm_nov_visto', '2.7.14'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1000);
  await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(800);
  return { pg, erros, posts, ctx };
}
const caixa = (pg, s) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), h: Math.round(b.height), vis: getComputedStyle(e).display !== 'none' && b.height > 0 }; }, s);
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
(async () => {
  const b = await chromium.launch();
  // ===== 1) celular =====
  let { pg, erros, posts, ctx } = await abrir(b);
  let lista = await caixa(pg, '.walist'), chat = await caixa(pg, '.wachat'), nav = await caixa(pg, 'aside');
  ok(lista.vis && !chat.vis, 'celular: entra em Conversas vendo só a lista (sem o painel vazio "Selecione uma conversa")', { lista, chat });
  ok(lista.h >= 560 && lista.bottom <= nav.top, 'a lista ocupa a tela, até a barra de baixo', { lista, nav });
  ok(await pg.locator('#wlitens .witem').count() >= 10 && await semRolagem(pg), 'lista com várias conversas, sem rolagem lateral');
  await pg.locator('#wlitens').evaluate(e => { e.scrollTop = 220 }); const posAntes = await pg.locator('#wlitens').evaluate(e => e.scrollTop);
  await pg.locator('#wlitens .witem', { hasText: 'Contato 9' }).tap(); await pg.waitForTimeout(700);
  lista = await caixa(pg, '.walist'); chat = await caixa(pg, '.wachat'); const foot = await caixa(pg, '#wfoot'); const hd = await caixa(pg, '#wahd');
  ok(chat.vis && !lista.vis, 'tocar numa conversa abre a conversa no lugar da lista', { lista, chat });
  ok(chat.top < 120 && chat.bottom <= nav.top && await pg.evaluate(() => scrollY) === 0, 'a conversa aparece na tela na hora, sem precisar rolar', { chat, nav });
  ok(foot.vis && foot.bottom <= nav.top && foot.top > hd.bottom, 'o campo de digitar fica visível, acima da barra de baixo', { foot, nav });
  ok(await pg.locator('.wvoltar').isVisible() && (await caixa(pg, '.wvoltar')).h >= 40, 'tem botão de voltar, com área de toque de pelo menos 40px', await caixa(pg, '.wvoltar'));
  ok((await caixa(pg, '#fechBt')).right <= 390 && (await caixa(pg, '.wagrbt')).right <= 390 && await semRolagem(pg), 'os botões do topo da conversa cabem na tela');
  ok(/quando é a nossa reunião/.test(await pg.locator('#cchat').innerText()), 'as mensagens da conversa aparecem');
  const bolha = await pg.evaluate(() => { const m = document.querySelector('#cchat [data-mid="m3"]'); const bt = m.querySelector('.wreply'); const tx = document.createRange(); tx.selectNodeContents(m.firstChild && m.firstChild.nodeType === 3 ? m.firstChild : m); const r = tx.getBoundingClientRect(), rb = bt.getBoundingClientRect(); return { textoDir: Math.round(r.right), botaoEsq: Math.round(rb.left), pr: getComputedStyle(m).paddingRight }; });
  ok(parseInt(bolha.pr, 10) >= 30, 'na tela de toque, a mensagem abre espaço pros botões (não ficam por cima do texto)', bolha);
  await pg.screenshot({ path: S + '/n1/cc1-conversa.png' });
  await pg.locator('#wmsg').fill('Combinado, até amanhã.'); await pg.locator('#wsendBt').tap(); await pg.waitForTimeout(700);
  ok(posts.some(p => /\/responder$/.test(p[1]) && p[2].texto === 'Combinado, até amanhã.') && (await caixa(pg, '.wachat')).vis, 'envia mensagem e continua na conversa');
  await pg.locator('.wvoltar').tap(); await pg.waitForTimeout(600);
  lista = await caixa(pg, '.walist'); chat = await caixa(pg, '.wachat');
  ok(lista.vis && !chat.vis && await pg.evaluate(() => CHAT_ATUAL === null), 'voltar devolve a lista e fecha a conversa de verdade (mensagem nova volta a contar como não vista)', { lista, chat });
  ok(Math.abs(await pg.locator('#wlitens').evaluate(e => e.scrollTop) - posAntes) <= 4, 'a lista volta no mesmo ponto em que estava', [posAntes, await pg.locator('#wlitens').evaluate(e => e.scrollTop)]);
  await pg.screenshot({ path: S + '/n1/cc2-lista.png' });
  // nome comprido
  await pg.locator('#wlitens').evaluate(e => { e.scrollTop = 0 }); await pg.locator('#wlitens .witem', { hasText: 'Maria Aparecida' }).tap(); await pg.waitForTimeout(600);
  ok(await semRolagem(pg) && (await caixa(pg, '#fechBt')).right <= 390 && (await caixa(pg, '#wahd')).h <= 76, 'nome comprido: o topo da conversa não estoura a tela', await caixa(pg, '#wahd'));
  await pg.locator('.wvoltar').tap(); await pg.waitForTimeout(500);
  // conversa fechada
  await pg.locator('#wchips .wchip', { hasText: 'Fechadas' }).tap(); await pg.waitForTimeout(500);
  await pg.locator('#wlitens .witem', { hasText: 'Pedro Antigo' }).tap(); await pg.waitForTimeout(600);
  ok((await caixa(pg, '.wachat')).vis && await pg.locator('#reabBt').isVisible() && (await caixa(pg, '#reabBt')).right <= 390, 'conversa fechada abre do mesmo jeito, com o botão Reabrir à vista');
  await pg.locator('.wvoltar').tap(); await pg.waitForTimeout(500);
  ok((await pg.locator('#wchips .wchip.on').innerText()).includes('Fechadas') && (await caixa(pg, '.walist')).vis, 'voltar mantém a aba Fechadas escolhida');
  // vindo da pasta do caso
  await pg.evaluate(() => verConversaDoCaso('l2')); await pg.waitForTimeout(900);
  ok((await caixa(pg, '.wachat')).vis && !(await caixa(pg, '.walist')).vis && /Saulo Pereira/.test(await pg.locator('#wahd').innerText()), 'vindo da pasta do caso (botão Conversa), abre direto na conversa do cliente');
  ok(erros.length === 0, 'celular: sem erro de JS', erros); await ctx.close();

  // ===== 2) celular deitado / tablet pequeno (800px) =====
  ({ pg, erros, posts, ctx } = await abrir(b, { w: 800, h: 700, cel: true }));
  ok((await caixa(pg, '.walist')).vis && !(await caixa(pg, '.wachat')).vis, 'até 800px de largura: mesma regra, só a lista');
  await pg.locator('#wlitens .witem').first().tap(); await pg.waitForTimeout(600);
  ok((await caixa(pg, '.wachat')).vis && !(await caixa(pg, '.walist')).vis && await semRolagem(pg), 'e a conversa no lugar da lista');
  ok(erros.length === 0, '800px: sem erro de JS', erros); await ctx.close();

  // ===== 3) computador: nada muda =====
  ({ pg, erros, posts, ctx } = await abrir(b, { w: 1366, h: 768, cel: false }));
  ok((await caixa(pg, '.walist')).vis && (await caixa(pg, '.wachat')).vis, 'computador: lista e painel da conversa lado a lado, como sempre');
  await pg.locator('#wlitens .witem', { hasText: 'Saulo Pereira' }).click(); await pg.waitForTimeout(600);
  lista = await caixa(pg, '.walist'); chat = await caixa(pg, '.wachat');
  ok(lista.vis && chat.vis && chat.left >= lista.right - 2 && !(await pg.locator('.wvoltar').isVisible()), 'computador: abrir conversa mantém a lista ao lado e não mostra botão de voltar', { lista, chat });
  ok(/Agendar reunião/.test(await pg.locator('.wagrbt:not(.wfechbt)').first().innerText()), 'computador: o botão Agendar reunião continua com o texto');
  ok(erros.length === 0, 'computador: sem erro de JS', erros); await ctx.close();
  await b.close(); console.log(process.exitCode ? 'FALHOU' : 'TUDO OK');
})();
