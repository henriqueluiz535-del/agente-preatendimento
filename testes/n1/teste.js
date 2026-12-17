const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1320, height: 860 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message));
  // ---- base falsa ----
  const TRIBS = ['TJAL', 'TRT19', 'TRF5', 'TJSP'];
  let INTS = [];
  for (let k = 0; k < 130; k++) {
    const d = new Date(Date.UTC(2026, 11, 14) - k * 2.3 * 86400000).toISOString().slice(0, 10);
    INTS.push({ id: '00000000-0000-4000-8000-' + String(k).padStart(12, '0'), data: d, tribunal: TRIBS[k % 4], orgao: 'Vara Cível ' + (k % 7 + 1),
      processo: '07' + String(10000 + (k % 40)).padStart(5, '0') + '-12.2025.8.02.0001'.replace('0001', String(k % 40).padStart(4, '0')),
      tipo: k % 3 ? 'Intimação' : 'Edital', teor: 'Fica a parte intimada para, no prazo de 15 (quinze) dias úteis, manifestar-se sobre o laudo. Banco Exemplo S/A x Fulano ' + k,
      link: 'https://comunica.pje.jus.br/x', lida: k > 20, tratada: k > 35, ignorada: false });
  }
  let IGN = []; let MODS = { aviso_cliente: false, inpi: false, asaas: false };
  let HIST = null; const posts = [];
  const J = (r, o, st) => r.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(o) });
  await pg.route('**/api/**', async r => {
    const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null;
    if (m !== 'GET') posts.push([m, u, body]);
    if (u === '/api/crm/intimacoes' && m === 'GET') {
      const q = url.searchParams; const st = q.get('status') || 'todas';
      let L = INTS.filter(i => !i.ignorada);
      if (st === 'sem_destino') L = L.filter(i => !i.tratada);
      if (st === 'tratadas') L = L.filter(i => i.tratada);
      if (st === 'novas') L = L.filter(i => !i.lida);
      if (q.get('tribunal')) L = L.filter(i => i.tribunal === q.get('tribunal'));
      if (q.get('q')) L = L.filter(i => (i.teor + i.processo).toLowerCase().includes(q.get('q').toLowerCase()));
      const off = +(q.get('offset') || 0), lim = +(q.get('limite') || 60);
      const vis = INTS.filter(i => !i.ignorada);
      return J(r, { config: { oab: '15754', uf: 'AL' }, intimacoes: L.slice(off, off + lim), total: L.length, naoLidas: vis.filter(i => !i.lida).length,
        naoTratadas: vis.filter(i => !i.tratada).length, temTratamento: true, temIgnorar: true, tribunais: q.get('tribunais') ? TRIBS.slice().sort() : undefined, historico: HIST });
    }
    if (u === '/api/crm/intimacoes/lote') { let n = 0; INTS.forEach(i => { if (body.ids.includes(i.id)) { n++; if (body.acao === 'ciente') { i.tratada = true; i.lida = true } else i.lida = true } }); return J(r, { ok: true, alteradas: n }) }
    if (u === '/api/crm/intimacoes/ignorar') { const dig = body.processo.replace(/\D/g, ''); IGN.push({ id: '11111111-1111-4111-8111-' + String(IGN.length).padStart(12, '0'), processo: body.processo, motivo: body.motivo, created_at: new Date().toISOString(), dig }); let n = 0; INTS.forEach(i => { if (i.processo.replace(/\D/g, '') === dig) { i.ignorada = true; n++ } }); return J(r, { ok: true, ocultadas: n }) }
    if (u === '/api/crm/intimacoes/ignorados') return J(r, { ignorados: IGN });
    if (u.startsWith('/api/crm/intimacoes/ignorados/') && m === 'DELETE') { const id = u.split('/').pop(); const g = IGN.find(x => x.id === id); IGN = IGN.filter(x => x.id !== id); let n = 0; INTS.forEach(i => { if (g && i.processo.replace(/\D/g, '') === g.dig) { i.ignorada = false; n++ } }); return J(r, { ok: true, voltaram: n }) }
    if (u === '/api/crm/intimacoes/historico') {
      if (m === 'POST') { HIST = { rodando: true, janelas: 13, feitas: 0, novas: 0, falhas: 0 }; return J(r, { ok: true, historico: HIST }) }
      if (HIST && HIST.rodando) { HIST.feitas += 7; HIST.novas += 140; if (HIST.feitas >= 13) { HIST.feitas = 13; HIST.rodando = false } }
      return J(r, { historico: HIST });
    }
    if (u.match(/^\/api\/crm\/intimacoes\/[^/]+\/(tratar|lida)$/)) { const id = u.split('/')[4]; const i = INTS.find(x => x.id === id); if (i) { if (u.endsWith('tratar')) i.tratada = true; i.lida = true } return J(r, { ok: true }) }
    if (u === '/api/crm/intimacoes/processos') return J(r, { processos: Array.from({ length: 120 }, (_, k) => ({ processo: '0800' + k + '-11.2025.8.02.0001', tribunal: 'TJAL', qtd: 2, ultima: '2026-12-10' })) });
    if (u === '/api/crm/intimacoes/processos/importar') return J(r, { ok: true, criados: body.itens.length });
    if (u === '/api/crm/modulos') { if (m === 'PATCH') MODS[body.id] = body.ligado; return J(r, { modulos: MODS, catalogo: [{ id: 'aviso_cliente', pronto: false }, { id: 'inpi', pronto: false }, { id: 'asaas', pronto: false }] }) }
    if (u === '/api/crm/eu') return J(r, { id: 'u1', admin: true, papel: 'admin', financeiro: 'edita' });
    if (u === '/api/crm/casos') return J(r, { casos: [] });
    if (u === '/api/crm/leads') return J(r, { leads: [] });
    if (u === '/api/crm/notificacoes') return J(r, { notificacoes: [], novas: 0 });
    if (u === '/api/crm/demandas' && m === 'POST') return J(r, { ok: true, id: 'd9' });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.10'); localStorage.setItem('crm_nov_visto', '2.7.10'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_nome', 'Dr. Francisco'); });
  await pg.goto('http://localhost:8099/crm-43.html');
  await pg.waitForTimeout(1200);
  const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1 };
  ok(await pg.locator('#intN').textContent() === '36', 'badge no menu = 36 sem destino');
  await pg.evaluate(() => irPara('intimacoes')); await pg.waitForTimeout(700);
  await pg.screenshot({ path: S + '/n1/p1-semdestino.png' });
  ok(await pg.locator('.iprow').count() === 36, 'aba Sem destino lista as 36');
  // lote: selecionar 3 e ciente
  pg.on('dialog', d => d.accept());
  const cks = pg.locator('.iprow input[type=checkbox]');
  for (let k = 0; k < 3; k++) await cks.nth(k).check();
  ok(await pg.locator('#ipLote').isVisible(), 'barra de lote aparece');
  await pg.screenshot({ path: S + '/n1/p2-lote.png' });
  await pg.locator('#ipLote .btn', { hasText: 'Ciente' }).click(); await pg.waitForTimeout(700);
  const pl = posts.find(p => p[1] === '/api/crm/intimacoes/lote');
  ok(pl && pl[2].ids.length === 3 && pl[2].acao === 'ciente', 'POST lote ciente com 3 ids');
  ok(await pg.locator('.iprow').count() === 33 && (await pg.locator('#intN').textContent()) === '33', 'lista e badge caem pra 33');
  // aba todas + carregar mais
  await pg.evaluate(() => mudarAbaIntim('todas')); await pg.waitForTimeout(600);
  ok(await pg.locator('.iprow').count() === 50, 'Todas: 50 na primeira página');
  await pg.locator('button', { hasText: 'Carregar mais' }).click(); await pg.waitForTimeout(600);
  ok(await pg.locator('.iprow').count() === 100, 'Carregar mais: 100');
  // filtro tribunal
  await pg.locator('.ipfiltros select').selectOption('TRT19'); await pg.waitForTimeout(600);
  ok(await pg.locator('.iprow').count() === 33, 'filtro TRT19 = 33');
  // busca
  await pg.locator('#ipQ').fill('Fulano 7'); await pg.waitForTimeout(1200);
  const nb = await pg.locator('.iprow').count();
  ok(nb >= 1, 'busca "Fulano 7" acha ' + nb);
  await pg.evaluate(() => limparFiltrosIntim()); await pg.waitForTimeout(600);
  // + prazo a partir da página
  await pg.evaluate(() => mudarAbaIntim('sem_destino')); await pg.waitForTimeout(600);
  await pg.locator('.iprow .btn', { hasText: '+ prazo' }).first().click(); await pg.waitForTimeout(400);
  const det = await pg.locator('#d_desc').inputValue().catch(() => '');
  ok(/15 dia/.test(det), '+ prazo pré-preenche 15 dias úteis');
  await pg.evaluate(() => fecharModal());
  // abrir teor pelo corpo da linha
  await pg.locator('.ipcorpo').first().click(); await pg.waitForTimeout(400);
  ok(await pg.locator('.modal', { hasText: 'Teor da comunicação' }).count() === 1, 'clique abre o teor');
  ok(await pg.locator('.modal button', { hasText: 'Não é meu' }).count() === 1, 'modal tem "Não é meu"');
  await pg.evaluate(() => fecharModal());
  // não é meu
  const proc = await pg.locator('.iprow .mini').first().textContent();
  await pg.locator('.iprow .btn', { hasText: 'Não é meu' }).first().click(); await pg.waitForTimeout(300);
  await pg.screenshot({ path: S + '/n1/p3-naoemeu.png' });
  await pg.fill('#nmMot', 'homônimo'); await pg.click('#nmBt'); await pg.waitForTimeout(800);
  const pi = posts.find(p => p[1] === '/api/crm/intimacoes/ignorar');
  ok(pi && proc.startsWith(pi[2].processo) && pi[2].motivo === 'homônimo', 'POST ignorar com processo e motivo');
  await pg.evaluate(() => mudarAbaIntim('ignorados')); await pg.waitForTimeout(600);
  ok(await pg.locator('#ipIgn .iprow').count() === 1, 'aba Não é meu lista o processo');
  await pg.screenshot({ path: S + '/n1/p4-ignorados.png' });
  await pg.locator('#ipIgn .btn', { hasText: 'Desfazer' }).click(); await pg.waitForTimeout(700);
  ok(posts.some(p => p[0] === 'DELETE'), 'Desfazer chama DELETE');
  ok(await pg.locator('#ipIgn .iprow').count() === 0, 'lista de ignorados esvazia');
  // histórico
  await pg.evaluate(() => mudarAbaIntim('todas')); await pg.waitForTimeout(500);
  await pg.locator('button', { hasText: 'Buscar histórico' }).click(); await pg.waitForTimeout(300);
  await pg.screenshot({ path: S + '/n1/p5-historico-modal.png' });
  await pg.selectOption('#hiMeses','24'); await pg.click('#hiBt'); await pg.waitForTimeout(600);
  ok(await pg.locator('.iphist').count() === 1, 'barra de progresso do histórico'); ok(posts.some(p => p[1] === '/api/crm/intimacoes/historico' && p[2] && p[2].meses === 24), 'período escolhido (24 meses) vai pro servidor');
  await pg.waitForTimeout(4600);
  await pg.screenshot({ path: S + '/n1/p6-historico-prog.png' });
  await pg.waitForTimeout(4600);
  ok(await pg.locator('.iphist').count() === 0, 'histórico termina e some a barra');
  // importar processos em lotes
  await pg.locator('button', { hasText: 'Importar processos' }).click(); await pg.waitForTimeout(500);
  await pg.click('#impBt'); await pg.waitForTimeout(1200);
  const imps = posts.filter(p => p[1] === '/api/crm/intimacoes/processos/importar');
  ok(imps.length === 3 && imps[0][2].itens.length === 50 && imps[2][2].itens.length === 20, 'importação de 120 em 3 lotes (50/50/20)');
  // módulos
  await pg.evaluate(() => irPara('modulos')); await pg.waitForTimeout(600);
  await pg.screenshot({ path: S + '/n1/p7-modulos.png' });
  ok(await pg.locator('.modc').count() === 3 && await pg.locator('.modc', { hasText: 'Intimações' }).count() === 0 && await pg.locator('.modc .sw').count() === 0, 'Módulos: 3 em breve, sem Intimações e sem o contrato');
  ok(await pg.locator('aside .mi[data-v="intimacoes"]').isVisible(), 'Intimações é fixa no menu');
  // casos: botão ver todas
  await pg.evaluate(() => irPara('casos')); await pg.waitForTimeout(900);
  ok(await pg.locator('#intimBox').count() === 0 && await pg.locator('#vw-casos input#oabNum').count() === 0, 'Casos não repete mais o bloco de intimações');
  ok(await pg.locator('#vw-casos .casoint').count() === 1, 'Casos só avisa quantas estão sem destino');
  await pg.locator('#vw-casos .casoint').click(); await pg.waitForTimeout(700);
  ok(await pg.locator('#vw-intimacoes .iprow').count() > 0, 'o aviso leva pra página Intimações');
  ok(await pg.locator('#vw-intimacoes button', { hasText: 'Trocar OAB' }).count() === 1 && await pg.locator('#vw-intimacoes button', { hasText: 'Desativar' }).count() === 1, 'Intimações tem Trocar OAB e Desativar (admin)');
  await pg.locator('#vw-intimacoes button', { hasText: 'Trocar OAB' }).click(); await pg.waitForTimeout(300);
  ok(await pg.locator('#oabNumP').isVisible() && await pg.locator('#vw-intimacoes button', { hasText: 'Cancelar' }).count() === 1, 'Trocar OAB abre o cadastro, com Cancelar');
  await pg.locator('#vw-intimacoes button', { hasText: 'Cancelar' }).click(); await pg.waitForTimeout(700);
  ok(await pg.locator('#vw-intimacoes .iprow').count() > 0, 'Cancelar volta pra lista');
  // mobile
  await pg.setViewportSize({ width: 390, height: 844 });
  await pg.evaluate(() => irPara('intimacoes')); await pg.waitForTimeout(800);
  await pg.screenshot({ path: S + '/n1/p8-mobile.png' });
  const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 392, 'sem rolagem horizontal no celular (' + sw + ')');
  ok(!erros.length, 'sem erro de JS: ' + erros.join(' | '));
  await b.close();
})().catch(e => { console.error('FALHA', e.message); process.exit(1) });
