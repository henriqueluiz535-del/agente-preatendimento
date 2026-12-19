// Mais de uma OAB no escritório: cadastrar, renomear, remover, filtrar e ver de qual OAB é cada publicação.
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) process.exitCode = 1 };
const PRINC = { id: null, ref: '11111/AL', oab: '11111', uf: 'AL', nome: null, principal: true, buscando: false };
const ANA = { id: 'aaaaaaaa-0000-4000-8000-0000000000a1', ref: '22222/AL', oab: '22222', uf: 'AL', nome: 'Dra. Ana Lima', principal: false, buscando: false };
const pubs = () => [
  { id: 'i1', djen_id: 'P1', data: '2026-12-18', tribunal: 'TJAL', orgao: '1ª Vara Cível', processo: '0700001-11.2026.8.02.0001', tipo: 'Intimação', teor: 'Fica intimado o advogado para se manifestar.', link: 'https://exemplo.jus.br/p1', lida: false, tratada: false, oabs: ['11111/AL'] },
  { id: 'i2', djen_id: 'P2', data: '2026-12-17', tribunal: 'TRT19', orgao: '2ª Vara do Trabalho', processo: '0000222-22.2026.5.19.0002', tipo: 'Intimação', teor: 'Ficam intimados os advogados das partes.', link: null, lida: false, tratada: false, oabs: ['11111/AL', '22222/AL'] },
  { id: 'i3', djen_id: 'P3', data: '2026-12-16', tribunal: 'TJAL', orgao: '3ª Vara de Família', processo: '0700333-33.2026.8.02.0001', tipo: 'Intimação', teor: 'Vista à parte autora.', link: null, lida: true, tratada: true, oabs: ['22222/AL'] },
];
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, admin: true, temOabs: true, oabs: [PRINC], semLista: false, erroAdd: null, hist: null, max: 3 }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [], gets: [], dialogos: [], oabs: o.oabs.slice(), n: 0 };
  pg.on('pageerror', e => st.erros.push(e.message));
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  await pg.route('**/api/**', async r => {
    const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'dono@escritorio.com', admin: o.admin, papel: o.admin ? 'admin' : 'advogado', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/dashboard') return J(r, { periodo_dias: 7, kpis: { leads_novos: 1, em_triagem: 0, reunioes_agendadas: 0, reunioes_realizadas: 0, fechadas: 0, tempo_medio_min: 5 }, serie: [], reunioes_semana: [], honorarios: { inicial_recebido: 0, inicial_total: 0, finais_estimados: 0, contratos: 0 }, origens: {} });
    if (u === '/api/crm/leads') return J(r, { leads: [] });
    if (u === '/api/crm/demandas' && m === 'GET') return J(r, { demandas: [], eu: 'u1', admin: true, d3: true });
    if (u === '/api/crm/intimacoes' && m === 'GET') {
      st.gets.push(url.search);
      const f = url.searchParams.get('oab'); const refs = st.oabs.map(x => x.ref);
      let lista = pubs().filter(p => p.oabs.some(x => refs.includes(x))).map(p => ({ ...p, oabs: p.oabs.filter(x => refs.includes(x)) }));
      if (f && refs.includes(f)) lista = lista.filter(p => p.oabs.includes(f));
      if (!o.temOabs) lista = lista.map(({ oabs, ...p }) => p);
      const resp = { config: { oab: '11111', uf: 'AL' }, intimacoes: lista, total: lista.length, naoLidas: 2, naoTratadas: 2, temTratamento: true, temIgnorar: true, tribunais: ['TJAL', 'TRT19'], historico: o.hist };
      if (!o.semLista) Object.assign(resp, { temOabs: o.temOabs, oabs: o.temOabs ? st.oabs : [PRINC], maxOabs: o.max });
      return J(r, resp);
    }
    if (u === '/api/crm/intimacoes/oabs' && m === 'POST') {
      if (o.erroAdd) return J(r, { error: o.erroAdd }, 409);
      const nova = { id: 'aaaaaaaa-0000-4000-8000-0000000000b' + (++st.n), ref: body.oab + '/' + body.uf, oab: body.oab, uf: body.uf, nome: body.nome || null, principal: false, buscando: true };
      st.oabs.push(nova); return J(r, { ok: true, oab: nova });
    }
    const mm = u.match(/^\/api\/crm\/intimacoes\/oabs\/([^/]+)$/);
    if (mm && m === 'PATCH' && mm[1] === 'principal') { st.oabs[0] = Object.assign({}, st.oabs[0], { nome: body.nome || null }); return J(r, { ok: true }); }
    if (mm && m === 'PATCH') { const x = st.oabs.find(y => y.id === mm[1]); if (x) x.nome = body.nome || null; return J(r, { ok: true }); }
    if (mm && m === 'DELETE') { st.oabs = st.oabs.filter(y => y.id !== mm[1]); return J(r, { ok: true }); }
    return J(r, { ok: true });
  });
  pg.on('dialog', async d => { st.dialogos.push(d.message()); const resp = st.responder; st.responder = undefined; if (resp === false) await d.dismiss(); else await d.accept(typeof resp === 'string' ? resp : undefined); });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.15'); localStorage.setItem('crm_nov_visto', '2.7.15'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_oab_visto_u1', '1'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(2600);
  await pg.evaluate(() => irPara('intimacoes')); await pg.waitForTimeout(900);
  if (await pg.locator('.ipabas button', { hasText: 'Todas' }).count()) { await pg.locator('.ipabas button', { hasText: 'Todas' }).click(); await pg.waitForTimeout(600); }
  return { pg, st, ctx };
}
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const cab = (pg) => pg.locator('#vw-intimacoes h2').innerText();
const linhas = (pg) => pg.locator('.iprow').count();
(async () => {
  const b = await chromium.launch();
  // ===== 1) escritório com uma OAB só: nada muda na lista; o administrador ganha o botão =====
  let { pg, st, ctx } = await abrir(b);
  ok(/OAB 11111\/AL/.test(await cab(pg)) && await linhas(pg) === 2, 'uma OAB só: o cabeçalho mostra a OAB e a lista tem as 2 publicações dela', [await cab(pg), await linhas(pg)]);
  ok(await pg.locator('#ipOab').count() === 0 && await pg.locator('.oabtag').count() === 0, 'uma OAB só: sem filtro por OAB e sem etiqueta nas publicações (nada de poluição)');
  ok(await pg.locator('#ipOabsBt').isVisible() && /OABs do escritório$/.test((await pg.locator('#ipOabsBt').innerText()).trim()) && await pg.locator('button', { hasText: 'Trocar OAB' }).count() === 0, 'administrador vê o botão "OABs do escritório" (no lugar de "Trocar OAB")');
  await pg.click('#ipOabsBt'); await pg.waitForTimeout(300);
  let t = await pg.locator('.modal').innerText();
  ok(/OABs do escritório/.test(t) && /11111\/AL/.test(t) && /principal/.test(t) && /outro advogado/.test(t) && /outro estado/.test(t) && /Adicionar outra OAB/.test(t), 'a janela lista a principal e explica os dois casos (outro advogado, outro estado)', t.slice(0, 260));
  await pg.click('#oxBt'); ok(/Informe o número/.test(await pg.locator('#oxErr').innerText()) && st.posts.length === 0, 'sem número: avisa e não chama o servidor');
  await pg.fill('#oxNum', '22.222'); await pg.click('#oxBt'); ok(/Escolha a UF/.test(await pg.locator('#oxErr').innerText()) && st.posts.length === 0, 'sem UF: avisa e não chama o servidor');
  await pg.selectOption('#oxUf', 'AL'); await pg.fill('#oxNome', 'Dra. Ana Lima'); await pg.click('#oxBt'); await pg.waitForTimeout(600);
  let p = st.posts.find(x => x[1] === '/api/crm/intimacoes/oabs');
  ok(p && p[2].oab === '22222' && p[2].uf === 'AL' && p[2].nome === 'Dra. Ana Lima' && st.posts.length === 1, 'adicionar manda só os dígitos, a UF e o nome (uma chamada só)', st.posts);
  ok(await pg.locator('.oabrow').count() === 2 && /buscando/.test(await pg.locator('.oabrow').nth(1).innerText()) && /Dra\. Ana Lima/.test(await pg.locator('.oabrow').nth(1).innerText()) && await pg.locator('#oxNum').inputValue() === '', 'a OAB nova entra na lista da janela, marcada "buscando…", e o formulário volta vazio');
  ok(/últimos 30 dias/.test(await pg.locator('body').innerText()), 'avisa que está buscando os últimos 30 dias');
  await pg.screenshot({ path: S + '/fh/oabs-1-janela.png' });
  await pg.locator('#modal .fechar').click(); await pg.waitForTimeout(700);
  ok(/2 OABs/.test(await cab(pg)) && /\(2\)/.test(await pg.locator('#ipOabsBt').innerText()), 'com duas OABs: o cabeçalho diz "2 OABs" e o botão mostra (2)', await cab(pg));

  // ===== 2) lista com duas OABs: etiqueta e filtro =====
  await pg.evaluate(() => recarregarIntimPg()); await pg.waitForTimeout(700);
  ok(await linhas(pg) === 3 && await pg.locator('#ipOab option').count() === 3, 'a lista passa a trazer as publicações das duas OABs e ganha o filtro por OAB (Todas + 2)', [await linhas(pg), await pg.locator('#ipOab option').allInnerTexts()]);
  const tags = await pg.locator('.iprow').evaluateAll(rs => rs.map(r => [...r.querySelectorAll('.oabtag')].map(x => x.textContent)));
  ok(tags[0].join('|') === 'OAB 11111/AL' && tags[1].join('|') === 'OAB 11111/AL|Dra. Ana Lima' && tags[2].join('|') === 'Dra. Ana Lima', 'cada publicação mostra de qual OAB é; a que cita os dois advogados mostra as duas', tags);
  await pg.selectOption('#ipOab', '22222/AL'); await pg.waitForTimeout(700);
  ok(/oab=22222%2FAL/.test(st.gets[st.gets.length - 1]) && await linhas(pg) === 2 && await pg.locator('#ipOab').inputValue() === '22222/AL', 'filtrar pela Dra. Ana: pede ao servidor só as dela e mostra 2 (a compartilhada e a exclusiva)', st.gets[st.gets.length - 1]);
  await pg.screenshot({ path: S + '/fh/oabs-2-filtro.png' });
  await pg.locator('button', { hasText: 'Limpar filtros' }).click(); await pg.waitForTimeout(700);
  ok(await linhas(pg) === 3 && await pg.locator('#ipOab').inputValue() === '', '"Limpar filtros" tira também o filtro de OAB');
  await pg.locator('.iprow .ipcorpo').nth(1).click(); await pg.waitForTimeout(400);
  t = await pg.locator('.modal').innerText();
  ok(/Encontrada pelas/.test(t) && /OAB 11111\/AL/.test(t) && /Dra\. Ana Lima/.test(t), 'ao abrir a publicação: diz por quais OABs ela foi encontrada', t.slice(0, 200));
  await pg.locator('#modal .fechar').click(); await pg.waitForTimeout(300);

  // ===== 3) renomear e remover =====
  await pg.click('#ipOabsBt'); await pg.waitForTimeout(300);
  st.responder = 'Dra. Ana'; await pg.locator('.oabrow').nth(1).locator('button', { hasText: 'Renomear' }).click(); await pg.waitForTimeout(500);
  p = st.posts.find(x => x[0] === 'PATCH');
  ok(p && p[2].nome === 'Dra. Ana' && /Dra\. Ana$/m.test(await pg.locator('.oabrow').nth(1).locator('.mini').innerText()), 'renomear: pergunta o nome, grava e a janela já mostra o novo', p);
  // a principal também ganha nome ("de quem é"): é ele que vai na etiqueta e no aviso do celular
  st.responder = 'Dr. Francisco'; await pg.locator('.oabrow').first().locator('button', { hasText: 'Renomear' }).click(); await pg.waitForTimeout(600);
  const pp = st.posts.find(x => x[0] === 'PATCH' && /oabs\/principal$/.test(x[1]));
  ok(pp && pp[2].nome === 'Dr. Francisco' && /Dr\. Francisco · é ela que liga o radar/.test(await pg.locator('.oabrow').first().locator('.mini').innerText()) && await pg.locator('.iprow .oabtag', { hasText: 'Dr. Francisco' }).count() >= 1, 'dar nome à OAB principal: grava, aparece na janela e vira a etiqueta das publicações dela', [pp, await pg.locator('.oabrow').first().locator('.mini').innerText()]);
  st.responder = false; await pg.locator('.oabrow').nth(1).locator('button', { hasText: 'Remover' }).click(); await pg.waitForTimeout(400);
  ok(!st.posts.some(x => x[0] === 'DELETE') && /só ela encontrou/.test(st.dialogos[st.dialogos.length - 1]) && /ficam/.test(st.dialogos[st.dialogos.length - 1]), 'remover pergunta antes, explicando o que sai e o que fica; "Cancelar" não remove nada', st.dialogos[st.dialogos.length - 1]);
  await pg.locator('#modal .fechar').click(); await pg.waitForTimeout(200);
  await pg.selectOption('#ipOab', '22222/AL'); await pg.waitForTimeout(600);
  await pg.click('#ipOabsBt'); await pg.waitForTimeout(300);
  st.responder = true; await pg.locator('.oabrow').nth(1).locator('button', { hasText: 'Remover' }).click(); await pg.waitForTimeout(900);
  ok(st.posts.some(x => x[0] === 'DELETE' && /oabs\/aaaaaaaa-0000-4000-8000-0000000000b1$/.test(x[1])) && await pg.locator('.oabrow').count() === 1, 'confirmando: remove e a janela volta a ter só a principal');
  await pg.locator('#modal .fechar').click(); await pg.waitForTimeout(500);
  ok(/OAB 11111\/AL/.test(await cab(pg)) && await pg.locator('#ipOab').count() === 0 && await linhas(pg) === 2 && await pg.locator('.oabtag').count() === 0, 'depois de remover (com o filtro dela ligado): a lista volta ao normal, sem filtro preso', [await cab(pg), await linhas(pg)]);
  ok(st.erros.length === 0, 'computador: sem erro de JS', st.erros); await ctx.close();

  // ===== 4) erro do servidor ao adicionar =====
  ({ pg, st, ctx } = await abrir(b, { erroAdd: 'essa OAB já está cadastrada no escritório' }));
  await pg.click('#ipOabsBt'); await pg.fill('#oxNum', '22222'); await pg.selectOption('#oxUf', 'AL'); await pg.click('#oxBt'); await pg.waitForTimeout(500);
  ok(/já está cadastrada/.test(await pg.locator('#oxErr').innerText()) && !(await pg.locator('#oxBt').isDisabled()) && await pg.locator('.oabrow').count() === 1 && await pg.locator('#oxNum').inputValue() === '22222', 'servidor recusou: mostra o motivo, mantém o que foi digitado e libera o botão');
  ok(st.erros.length === 0, 'erro ao adicionar: sem erro de JS', st.erros); await ctx.close();

  // ===== 5) "Trocar" a principal continua no mesmo caminho de sempre =====
  ({ pg, st, ctx } = await abrir(b, { oabs: [PRINC, ANA] }));
  await pg.click('#ipOabsBt'); await pg.waitForTimeout(300);
  await pg.locator('.oabrow').first().locator('button', { hasText: 'Trocar' }).click(); await pg.waitForTimeout(400);
  ok(await pg.locator('#modal .modal').count() === 0 && await pg.locator('#oabNumP').isVisible(), '"Trocar" na principal fecha a janela e abre o campo da OAB, como sempre foi');
  await ctx.close();
  // desativar avisa das adicionais
  ({ pg, st, ctx } = await abrir(b, { oabs: [PRINC, ANA] }));
  st.responder = false; await pg.locator('button', { hasText: 'Desativar' }).click(); await pg.waitForTimeout(300);
  ok(/OAB adicional sai do cadastro/.test(st.dialogos[0] || '') && !st.posts.some(x => x[0] === 'DELETE'), '"Desativar" avisa que a OAB adicional também sai; cancelar não faz nada', st.dialogos);
  await ctx.close();

  // ===== 6) quem não é administrador: vê o filtro e as etiquetas, mas não mexe no cadastro =====
  ({ pg, st, ctx } = await abrir(b, { admin: false, oabs: [PRINC, ANA] }));
  ok(await pg.locator('#ipOabsBt').count() === 0 && await pg.locator('button', { hasText: 'Desativar' }).count() === 0 && await pg.locator('#ipOab option').count() === 3 && await pg.locator('.oabtag').count() === 4, 'advogado comum: sem botão de cadastro, mas com o filtro e as etiquetas', [await pg.locator('#ipOab option').count(), await pg.locator('.oabtag').count()]);
  ok(st.erros.length === 0, 'advogado comum: sem erro de JS', st.erros); await ctx.close();

  // ===== 7) ANTES do SQL: tudo como hoje =====
  ({ pg, st, ctx } = await abrir(b, { temOabs: false }));
  ok(await pg.locator('#ipOabsBt').count() === 0 && await pg.locator('button', { hasText: 'Trocar OAB' }).isVisible() && await pg.locator('#ipOab').count() === 0 && await pg.locator('.oabtag').count() === 0 && /OAB 11111\/AL/.test(await cab(pg)) && await linhas(pg) === 2, 'antes do SQL: o botão continua "Trocar OAB", sem filtro nem etiqueta');
  ok(st.erros.length === 0, 'antes do SQL: sem erro de JS', st.erros); await ctx.close();
  ({ pg, st, ctx } = await abrir(b, { semLista: true }));
  ok(await pg.locator('button', { hasText: 'Trocar OAB' }).isVisible() && await linhas(pg) === 2 && st.erros.length === 0, 'servidor antigo (sem a lista de OABs na resposta): a página abre normal, sem erro de JS', st.erros); await ctx.close();

  // ===== 8) limite, nome comprido, nome malicioso, histórico =====
  const muitas = [PRINC].concat(Array.from({ length: 2 }, (_, i) => ({ id: 'aaaaaaaa-0000-4000-8000-0000000000c' + i, ref: (50000 + i) + '/RJ', oab: String(50000 + i), uf: 'RJ', nome: i === 0 ? '<img src=x onerror="window.__x=1">' : 'Dr. Maximiliano Albuquerque de Vasconcelos Cavalcanti Neto', principal: false, buscando: false, semResposta: i === 1 })));
  ({ pg, st, ctx } = await abrir(b, { oabs: muitas, hist: { rodando: true, oabs: 3, janelas: 12, feitas: 6, novas: 3, falhas: 0 } }));
  ok(/6 de 12 buscas \(3 OABs\)/.test(await pg.locator('.iphist').innerText()), 'histórico com várias OABs: o progresso fala em buscas, não em meses', await pg.locator('.iphist').innerText());
  await pg.click('#ipOabsBt'); await pg.waitForTimeout(300);
  ok(await pg.locator('.oabrow').count() === 3 && await pg.locator('#oxBt').count() === 0 && /limite de 3 OABs/.test(await pg.locator('.modal').innerText()) && /menu Suporte/.test(await pg.locator('.modal').innerText()), 'no limite (3 OABs): lista as 3, tira o formulário e manda pro menu Suporte');
  ok(/sem resposta do Diário/.test(await pg.locator('.oabrow').nth(2).innerText()) && !/sem resposta/.test(await pg.locator('.oabrow').nth(1).innerText()), 'OAB cuja primeira busca não concluiu aparece como "sem resposta do Diário" (as outras, não)');
  ok(await pg.evaluate(() => window.__x) === undefined && /<img src=x/.test(await pg.locator('.oabrow').nth(1).innerText()), 'nome com código malicioso aparece como texto, não roda');
  ok(st.erros.length === 0, 'limite: sem erro de JS', st.erros); await ctx.close();

  // ===== 9) celular =====
  const longa = Object.assign({}, ANA, { nome: 'Dr. Maximiliano Albuquerque de Vasconcelos Cavalcanti Neto' });
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true, oabs: [PRINC, longa] }));
  ok(await semRolagem(pg) && await linhas(pg) === 3 && await pg.locator('#ipOab').isVisible(), 'celular (390): a lista com etiquetas e o filtro cabem sem rolagem lateral');
  await pg.screenshot({ path: S + '/fh/oabs-3-celular.png' });
  await pg.click('#ipOabsBt'); await pg.waitForTimeout(400);
  const cabe = await pg.evaluate(() => { const m = document.querySelector('#modal .modal').getBoundingClientRect(); return [...document.querySelectorAll('.oabrow button, #oxBt, #oxNum, #oxUf, #oxNome')].every(e => { const r = e.getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1; }); });
  ok(cabe && await semRolagem(pg), 'celular: janela das OABs com nome comprido — botões e campos dentro da janela, sem rolagem lateral');
  await pg.screenshot({ path: S + '/fh/oabs-4-celular-janela.png' });
  await pg.fill('#oxNum', '33333'); await pg.selectOption('#oxUf', 'SP'); await pg.fill('#oxNome', 'Suplementar SP'); await pg.click('#oxBt'); await pg.waitForTimeout(600);
  ok(st.posts.some(x => x[1] === '/api/crm/intimacoes/oabs' && x[2].oab === '33333' && x[2].uf === 'SP') && await pg.locator('.oabrow').count() === 3, 'celular: adicionar a inscrição de outro estado funciona');
  ok(st.erros.length === 0, 'celular: sem erro de JS', st.erros); await ctx.close();

  await b.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK');
})();
