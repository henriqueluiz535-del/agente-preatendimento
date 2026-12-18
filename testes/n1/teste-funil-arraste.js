// Funil: as 8 etapas cabem na tela e o lead pode ser arrastado até qualquer uma — com o mouse e com o dedo
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); if (!c) process.exitCode = 1 };
const L = (n, nome, etapa, extra) => Object.assign({ id: '11111111-1111-4111-8111-00000000000' + n, nome, etapa, area_juridica: 'previdenciário', resumo_caso: 'INSS negou o benefício; quer saber se cabe recurso e quanto tempo leva o processo todo', conversation_id: 'c' + n, updated_at: new Date().toISOString(), conversations: { contato: '558299911000' + n, status: 'ativo', nome_contato: nome } }, extra || {});
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [] };
  pg.on('pageerror', e => st.erros.push(e.message));
  const leads = [L(1, 'Maria Aparecida dos Santos Oliveira Albuquerque', 'novo', { urgencia: 'alta' }), L(2, 'João Pereira', 'novo'), L(3, 'Carla Lima', 'qualificado'), L(4, 'Pedro Santos', 'proposta'), L(5, 'Ana Rocha', 'negociacao')];
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method(); const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: true, papel: 'admin', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/leads' && m === 'GET') return J(r, { leads });
    if (/^\/api\/crm\/leads\/[0-9a-f-]+$/.test(u) && m === 'PATCH') { const l = leads.find(x => u.endsWith(x.id)); if (l && body.etapa) l.etapa = body.etapa; return J(r, { ok: true }); }
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/origens') return J(r, { origens: ['anúncio', 'indicação'] });
    if (u === '/api/crm/time') return J(r, { membros: [], eu: 'u1', d3: true, admin: true });
    if (/\/mensagens$/.test(u)) return J(r, { mensagens: [] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => irPara('funil')); await pg.waitForTimeout(900);
  return { pg, st, ctx, leads };
}
const cols = (pg) => pg.evaluate(() => [...document.querySelectorAll('#vw-funil .col')].map(c => { const r = c.getBoundingClientRect(); return { et: c.dataset.et, l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), n: c.querySelectorAll('.leadc').length } }));
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const card = (pg, nome) => pg.locator('#vw-funil .leadc', { hasText: nome });
const col = (pg, et) => pg.locator('#vw-funil .col[data-et="' + et + '"]');
(async () => {
  const b = await chromium.launch();
  // ===== 1) notebook 1366: tudo à vista e dá pra arrastar até a última coluna =====
  let { pg, st, ctx, leads } = await abrir(b);
  let C = await cols(pg);
  ok(C.length === 8 && C.every(c => c.l >= 0 && c.r <= 1366) && C[7].et === 'perdido', 'notebook (1366): as 8 etapas aparecem inteiras, sem rolar pro lado', C.map(c => [c.et, c.l, c.r]));
  ok(await pg.evaluate(() => { const k = document.querySelector('#vw-funil .kb'); return k.scrollWidth <= k.clientWidth + 1 }) && await semRolagem(pg), 'o quadro não precisa de rolagem lateral');
  ok(C.every(c => c.w >= 120), 'cada coluna tem largura suficiente pra ler o nome do lead', C.map(c => c.w));
  await pg.screenshot({ path: S + '/fh/funil-1-notebook.png' });
  await card(pg, 'João Pereira').dragTo(col(pg, 'negociacao')); await pg.waitForTimeout(600);
  ok(st.posts.some(p => p[0] === 'PATCH' && p[2].etapa === 'negociacao') && (await cols(pg)).find(c => c.et === 'negociacao').n === 2, 'arrastar o lead de Novo até Negociação (que antes ficava fora da tela) funciona', st.posts);
  await card(pg, 'Carla Lima').dragTo(col(pg, 'perdido')); await pg.waitForTimeout(600);
  ok(/perd/i.test(await pg.locator('.modal').innerText().catch(() => '')), 'arrastar até Venda perdida (última coluna) abre o motivo da perda');
  await pg.locator('.modal .fechar').click().catch(() => {}); await pg.waitForTimeout(200);
  await card(pg, 'Pedro Santos').dragTo(col(pg, 'fechado')); await pg.waitForTimeout(600);
  ok(/Venda fechada|fechamento|valor/i.test(await pg.locator('.modal').innerText().catch(() => '')), 'arrastar até Venda fechada abre o formulário de fechamento');
  await pg.locator('.modal .fechar').click().catch(() => {}); await pg.waitForTimeout(200);
  await card(pg, 'Maria Aparecida').click(); await pg.waitForTimeout(500);
  ok(await pg.locator('.modal').count() === 1, 'clicar no card (sem arrastar) continua abrindo o lead');
  ok(st.erros.length === 0, 'notebook: sem erro de JS', st.erros); await ctx.close();

  // ===== 2) tela grande e barra recolhida =====
  ({ pg, st, ctx } = await abrir(b, { w: 1920, h: 1000 }));
  C = await cols(pg); ok(C.every(c => c.r <= 1920) && C[0].w >= 180, 'tela grande (1920): as colunas se abrem pra usar o espaço', C.map(c => c.w)); await ctx.close();

  // ===== 3) celular: segurar o card e levar pra outra coluna =====
  ({ pg, st, ctx, leads } = await abrir(b, { w: 390, h: 844, cel: true }));
  const cdp = await ctx.newCDPSession(pg);
  const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const centro = async (loc) => { const r = await loc.boundingBox(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } };
  C = await cols(pg); ok(C[0].w >= 200 && await semRolagem(pg), 'celular: colunas largas o bastante, e a página em si não rola pro lado', C.slice(0, 2));
  // toque rápido abre o lead
  await card(pg, 'João Pereira').tap(); await pg.waitForTimeout(500);
  ok(await pg.locator('.modal').count() === 1, 'celular: toque rápido no card abre o lead'); await pg.locator('.modal .fechar').tap().catch(() => {}); await pg.waitForTimeout(300);
  // arrastar o dedo sem segurar = rolar o quadro, não move nada
  let a = await centro(card(pg, 'João Pereira'));
  await toque('touchStart', a.x, a.y); await toque('touchMove', a.x - 60, a.y); await toque('touchMove', a.x - 140, a.y); await toque('touchEnd'); await pg.waitForTimeout(400);
  ok(!st.posts.some(p => p[0] === 'PATCH') && await pg.locator('.modal').count() === 0, 'celular: deslizar o dedo sem segurar só rola, não move lead nem abre nada', st.posts);
  await pg.evaluate(() => { document.querySelector('#vw-funil .kb').scrollLeft = 0 }); await pg.waitForTimeout(200);
  // segurar e levar pra coluna do lado
  a = await centro(card(pg, 'João Pereira')); const alvo = await centro(col(pg, 'qualificado'));
  await toque('touchStart', a.x, a.y); await pg.waitForTimeout(450);
  ok(await pg.evaluate(() => document.body.classList.contains('arrastando')), 'celular: segurar o card um instante "pega" o card');
  await toque('touchMove', a.x + 40, a.y + 10); await toque('touchMove', alvo.x, alvo.y); await pg.waitForTimeout(150);
  ok(await col(pg, 'qualificado').evaluate(e => e.classList.contains('drag')), 'a coluna de destino fica destacada enquanto o dedo passa por ela');
  await pg.screenshot({ path: S + '/fh/funil-2-celular-arrastando.png' });
  await toque('touchEnd'); await pg.waitForTimeout(700);
  ok(st.posts.some(p => p[0] === 'PATCH' && p[2].etapa === 'qualificado') && await pg.locator('.modal').count() === 0, 'soltou: o lead muda de etapa e nenhum card abre por engano', st.posts);
  ok(!(await pg.evaluate(() => document.body.classList.contains('arrastando'))) && await pg.locator('body > .leadc').count() === 0, 'nada fica "preso" na tela depois de soltar');
  // segurar um pouco mais e soltar sem arrastar: é um toque — o cartão abre
  a = await centro(card(pg, 'Carla Lima')); const nP = st.posts.length;
  await toque('touchStart', a.x, a.y); await pg.waitForTimeout(400); await toque('touchEnd'); await pg.waitForTimeout(600);
  ok(await pg.locator('.modal').count() === 1 && st.posts.length === nP && !(await pg.evaluate(() => document.body.classList.contains('arrastando'))), 'celular: toque demorado sem arrastar abre o cartão (não "engole" o toque)');
  await pg.locator('.modal .fechar').tap().catch(() => {}); await pg.waitForTimeout(300);
  // cartão arrastável fora do Funil (ex.: Demandas, onde soltar muda prazo): o dedo NÃO arrasta
  await pg.evaluate(() => { const d = document.createElement('div'); d.className = 'leadc'; d.id = 'foraFunil'; d.setAttribute('draggable', 'true'); d.ondragstart = e => e.dataTransfer.setData('text', 'x'); d.textContent = 'demanda'; d.style.cssText = 'position:fixed;left:20px;top:300px;width:200px;height:60px;z-index:9999'; document.body.appendChild(d); });
  await toque('touchStart', 100, 330); await pg.waitForTimeout(450);
  ok(!(await pg.evaluate(() => document.body.classList.contains('arrastando'))), 'celular: fora do Funil o toque não vira arraste (nas Demandas, soltar mudaria o prazo)');
  await toque('touchEnd'); await pg.evaluate(() => document.getElementById('foraFunil').remove()); await pg.waitForTimeout(200);
  // levar até uma coluna fora da tela: o quadro rola sozinho na borda
  a = await centro(card(pg, 'Maria Aparecida'));
  await toque('touchStart', a.x, a.y); await pg.waitForTimeout(450); await toque('touchMove', 380, a.y + 20); await pg.waitForTimeout(1400);
  const rolou = await pg.evaluate(() => document.querySelector('#vw-funil .kb').scrollLeft);
  ok(rolou > 200, 'celular: com o card na borda direita, o quadro rola sozinho pra mostrar as próximas etapas', rolou);
  await toque('touchMove', 200, a.y + 20); await pg.waitForTimeout(200); await toque('touchEnd'); await pg.waitForTimeout(600);
  ok(st.posts.filter(p => p[0] === 'PATCH').length === 2 && st.erros.length === 0, 'e dá pra soltar numa etapa que estava fora da tela, sem erro', [st.posts.slice(-1), st.erros]);
  await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
