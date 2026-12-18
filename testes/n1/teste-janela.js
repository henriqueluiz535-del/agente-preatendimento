// Janelas: formulário não fecha ao clicar fora; o X (e o Esc) perguntam antes de descartar o que foi digitado
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); if (!c) process.exitCode = 1 };
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [], dialogos: [], aceitar: true };
  pg.on('pageerror', e => st.erros.push(e.message));
  pg.on('dialog', d => { st.dialogos.push(d.message()); st.aceitar ? d.accept() : d.dismiss(); });
  const J = (r, x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method(); if (m !== 'GET') st.posts.push([m, u]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: true, papel: 'admin', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/leads') return J(r, { leads: [] });
    if (u === '/api/crm/demandas' && m === 'GET') return J(r, { demandas: [], eu: 'u1', admin: true, d3: true });
    if (u === '/api/crm/time') return J(r, { membros: [{ id: 'u1', nome: 'Dr. Francisco' }], eu: 'u1', d3: true, admin: true });
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/origens') return J(r, { origens: ['anúncio'] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
  return { pg, st, ctx };
}
const aberta = (pg) => pg.locator('#modal .modal').count();
const fora = (pg) => pg.mouse.click(12, 400); // canto da tela, em cima do fundo escuro
(async () => {
  const b = await chromium.launch();
  let { pg, st, ctx } = await abrir(b);
  await pg.evaluate(() => irPara('demandas')); await pg.waitForTimeout(700);
  // ===== formulário: nova demanda =====
  await pg.evaluate(() => modalNovaDemanda()); await pg.waitForTimeout(400);
  await fora(pg); await pg.waitForTimeout(300);
  ok(await aberta(pg) === 1, 'formulário aberto: clicar fora NÃO fecha mais');
  await pg.fill('#d_tit', 'Protocolar recurso do João'); await fora(pg); await pg.waitForTimeout(300);
  ok(await aberta(pg) === 1 && await pg.locator('#d_tit').inputValue() === 'Protocolar recurso do João' && st.dialogos.length === 0, 'com texto digitado: clicar fora não fecha, não pergunta nada e não perde o texto');
  st.aceitar = false; await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === 1 && /Fechar sem salvar/.test(st.dialogos[0]) && await aberta(pg) === 1 && await pg.locator('#d_tit').inputValue() === 'Protocolar recurso do João', 'X com texto digitado: pergunta "Fechar sem salvar?"; respondendo não, tudo continua lá', st.dialogos);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  ok(st.dialogos.length === 2 && await aberta(pg) === 1, 'Esc com texto digitado: pergunta também, e não fecha sem confirmar');
  st.aceitar = true; await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === 3 && await aberta(pg) === 0, 'confirmando, fecha');
  // sem mexer em nada: o X fecha direto
  await pg.evaluate(() => modalNovaDemanda()); await pg.waitForTimeout(400);
  await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === 3 && await aberta(pg) === 0, 'formulário sem nada preenchido: o X fecha direto, sem pergunta');
  // salvar não pergunta
  await pg.evaluate(() => modalNovaDemanda()); await pg.waitForTimeout(400);
  await pg.fill('#d_tit', 'Ligar pro cliente'); await pg.locator('#modal .modal button', { hasText: 'Criar demanda' }).click(); await pg.waitForTimeout(700);
  ok(st.posts.some(p => p[1] === '/api/crm/demandas') && st.dialogos.length === 3 && await aberta(pg) === 0, 'salvar fecha a janela sem pergunta nenhuma', st.posts);
  // a próxima janela começa "limpa"
  await pg.evaluate(() => modalNovaDemanda()); await pg.waitForTimeout(400); await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === 3 && await aberta(pg) === 0, 'depois de salvar, a janela seguinte não herda o "tem coisa digitada"');
  // arrastar o mouse de dentro pra fora (selecionando texto) não fecha
  await pg.evaluate(() => modalNovaDemanda()); await pg.waitForTimeout(400);
  const cx = await pg.locator('#d_tit').boundingBox(); await pg.mouse.move(cx.x + 20, cx.y + 10); await pg.mouse.down(); await pg.mouse.move(8, 300, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(300);
  ok(await aberta(pg) === 1, 'selecionar texto arrastando o mouse pra fora da janela não fecha');
  await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(200);
  // ===== janela só de consulta / menu: continua fechando ao clicar fora =====
  await pg.evaluate(() => abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Só leitura</h3><p>Texto</p><input value="123" readonly/>')); await pg.waitForTimeout(300);
  await fora(pg); await pg.waitForTimeout(300);
  ok(await aberta(pg) === 0 && st.dialogos.length === 3, 'janela só de consulta (sem campo pra preencher): clicar fora continua fechando');
  ok(st.erros.length === 0, 'sem erro de JS', st.erros); await ctx.close();
  // celular: menu Mais fecha tocando fora; formulário não
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true }));
  await pg.locator('aside .mmais').tap(); await pg.waitForTimeout(400); await pg.touchscreen.tap(195, 30); await pg.waitForTimeout(400);
  ok(await aberta(pg) === 0, 'celular: o menu Mais fecha ao tocar fora');
  await pg.evaluate(() => modalNovoLead()); await pg.waitForTimeout(400); await pg.touchscreen.tap(195, 8); await pg.waitForTimeout(400);
  ok(await aberta(pg) === 1 && st.erros.length === 0, 'celular: formulário de novo lead não fecha ao tocar fora', st.erros);
  await ctx.close();
  // ===== pergunta só quando há mesmo algo diferente =====
  ({ pg, st, ctx } = await abrir(b));
  await pg.evaluate(() => irPara('demandas')); await pg.waitForTimeout(700);
  await pg.evaluate(() => modalNovaDemanda()); await pg.waitForTimeout(400);
  await pg.fill('#d_tit', 'rascunho'); await pg.fill('#d_tit', ''); await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === 0 && await aberta(pg) === 0, 'digitei e apaguei (ficou como estava): o X fecha sem perguntar', st.dialogos);
  // mudança feita por botão (sem campo) também conta
  await pg.evaluate(() => { abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>x</h3><input id="zz"/><button id="zzb" onclick="MODAL_MEXEU=true">marcar</button>'); }); await pg.waitForTimeout(200);
  st.aceitar = false; await pg.click('#zzb'); await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === 1 && await aberta(pg) === 1, 'mudança feita por botão (ex.: marcar pra quem vai a demanda): o X pergunta antes de descartar');
  st.aceitar = true; await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  // formulário que o sistema já abre preenchido não conta como "mexido"
  await pg.evaluate(() => modalAgendar('', { tipo: 'audiencia', titulo: 'Audiência — Fulano', notas: 'origem' })); await pg.waitForTimeout(300);
  const nd = st.dialogos.length; await pg.fill('#a_hora', '10:00'); await pg.fill('#a_hora', ''); await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === nd && await aberta(pg) === 0 && st.erros.length === 0, 'formulário que já abre preenchido pelo sistema: sem mudança de verdade, fecha sem perguntar', st.erros);
  await ctx.close();
  // celular: o X acompanha a rolagem de um formulário comprido
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 700, cel: true }));
  await pg.evaluate(() => { abrirModal('<button class="fechar" onclick="fecharModal()">×</button><h3>Formulário comprido</h3>' + Array.from({ length: 30 }, (_, i) => '<label>Campo ' + i + '</label><input/>').join('')); }); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const m = document.querySelector('#modal .modal'); m.scrollTop = m.scrollHeight; }); await pg.waitForTimeout(300);
  const xb = await pg.locator('#modal .modal > .fechar').boundingBox();
  ok(xb && xb.y >= 0 && xb.y < 200, 'celular: com o formulário rolado até o fim, o X continua na tela', xb);
  await pg.screenshot({ path: BAT + '/fh/janela-x-celular.png' });
  await pg.locator('#modal .modal > .fechar').tap(); await pg.waitForTimeout(300);
  ok(await aberta(pg) === 0, 'e fecha ao tocar');
  await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
