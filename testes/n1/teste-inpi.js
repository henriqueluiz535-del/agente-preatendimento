// Marcas no INPI: a tela do módulo, clicando como o advogado (computador, celular, só leitura, antes do SQL)
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) process.exitCode = 1 };
const REF9 = 'Pedido publicado: abre o prazo de 60 dias para oposição de terceiros (art. 158). Para o titular, em regra, não há providência agora.';
const REF24 = 'Pedido indeferido: cabe recurso em 60 dias (art. 212).';
const PUBS = () => [
  { id: 'aaaaaaaa-0000-4000-8000-000000000001', processo: '946011230', revista: 2919, seq: 0, data: '2026-12-15', codigo: 'IPAS009', despacho: 'Publicação de pedido de registro para oposição (exame formal concluído)', texto: 'Realizada a alteração do elemento nominativo, de acordo com a imagem da marca anexada no formulário.', marca: 'ECOMUNICAÇÃO MÍDIA EXTERIOR E MARKETING', apresentacao: 'Mista', titular: 'CECOL COMÉRCIO E REPRESENTAÇÕES LTDA', procurador: null, classes: '35', via: 'processo', lida: false, tratada: false, referencia: REF9 },
  { id: 'aaaaaaaa-0000-4000-8000-000000000002', processo: '939951614', revista: 2919, seq: 0, data: '2026-12-15', codigo: 'IPAS024', despacho: 'Indeferimento do pedido', texto: 'A marca reproduz ou imita os seguintes registros de terceiros, sendo, portanto, irregistrável de acordo com o inciso XIX do Art. 124 da LPI: Processo 914489143 (FLORES DE GAIA).', marca: null, apresentacao: null, titular: '60.448.088 ISABELA FAVARO MASSARO SOCIEDADE INDIVIDUAL DE ADVOCACIA E CONSULTORIA EMPRESARIAL DE NOME MUITO COMPRIDO MESMO LTDA', procurador: 'FAROL MARCAS E PATENTES EIRELI - ME', classes: '35, 41, 42', via: 'procurador', lida: false, tratada: false, referencia: REF24 },
  { id: 'aaaaaaaa-0000-4000-8000-000000000003', processo: '940032074', revista: 2918, seq: 0, data: '2026-12-08', codigo: 'IPAS999', despacho: 'Despacho <img src=x onerror=window.__xss=1> sem referência', texto: null, marca: '<img src=x onerror=window.__xss=2>MARCA', apresentacao: 'Nominativa', titular: 'Titular <b>negrito</b>', procurador: null, classes: '25', via: 'processo', lida: true, tratada: false, referencia: null },
  { id: 'aaaaaaaa-0000-4000-8000-000000000004', processo: '939716879', revista: 2917, seq: 0, data: '2026-12-01', codigo: 'IPAS158', despacho: 'Concessão de registro', texto: null, marca: 'I LOVE SCRUBS', apresentacao: 'Mista', titular: 'FULANO', procurador: null, classes: '25', via: 'processo', lida: true, tratada: true, referencia: 'Registro concedido: vale por 10 anos a partir da concessão.' },
];
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, modulo: true, acesso: 'edita', admin: true, pend: false, vazio: false, claro: false, falha: null }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [], gets: [], dialogos: [], prompt: 'Cecol — renovação', pubs: o.vazio ? [] : PUBS(), marcas: o.vazio ? [] : [{ id: 'bbbbbbbb-0000-4000-8000-000000000001', tipo: 'processo', valor: '946011230', rotulo: 'Marca Cecol — cliente de nome bem comprido pra testar a quebra de linha na lista de acompanhados', verificado_ate: 2919 }, { id: 'bbbbbbbb-0000-4000-8000-000000000002', tipo: 'procurador', valor: 'FAROL MARCAS E PATENTES EIRELI ME', rotulo: 'Farol Marcas e Patentes EIRELI - ME', verificado_ate: 2919 }], voltasVerif: 0 };
  pg.on('pageerror', e => st.erros.push(e.message));
  pg.on('dialog', d => { st.dialogos.push([d.type(), d.message()]); d.type() === 'prompt' ? d.accept(st.prompt) : d.accept(); });
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  await pg.route('**/api/**', async r => {
    const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method(); const q = url.searchParams;
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]); else st.gets.push(u + url.search);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: o.admin, papel: o.admin ? 'admin' : 'secretaria', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: o.acesso, agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true, inpi: o.modulo }, catalogo: [{ id: 'inpi', pronto: true }, { id: 'asaas', pronto: true }] });
    if (u === '/api/crm/leads') return J(r, { leads: [] });
    if (u === '/api/crm/demandas' && m === 'GET') return J(r, { demandas: [], eu: 'u1', admin: true, d3: true });
    if (u === '/api/crm/inpi' && m === 'GET') {
      if (!o.modulo) return J(r, { ligado: false });
      if (o.pend) return J(r, { ligado: true, pendenteMigracao: true });
      // cadastro novo: o servidor "termina de procurar" depois de 2 consultas
      const novos = st.marcas.filter(x => x.verificado_ate == null); if (novos.length && ++st.voltasVerif >= 2) { novos.forEach(x => x.verificado_ate = 2919); st.voltasVerif = 0; }
      const status = q.get('status') || 'sem_destino'; const busca = (q.get('q') || '').toLowerCase();
      let l = st.pubs.filter(p => status === 'todas' || (status === 'tratadas' ? p.tratada : !p.tratada));
      if (busca) l = l.filter(p => (p.processo + ' ' + (p.marca || '') + ' ' + (p.titular || '') + ' ' + p.despacho).toLowerCase().includes(busca));
      return J(r, { ligado: true, marcas: st.marcas, publicacoes: l, total: l.length, naoTratadas: st.pubs.filter(p => !p.tratada).length, verificando: st.marcas.some(x => x.verificado_ate == null), conferidoAte: st.marcas.reduce((a, x) => Math.max(a, x.verificado_ate || 0), 0) || null, ultimaRevista: null, revistaComFalha: o.falha, janela: 6, limites: { processos: 300, procuradores: 5 } });
    }
    if (u === '/api/crm/inpi/marcas' && m === 'POST') { const dig = String(body.valor).replace(/\D/g, '');
      if (body.tipo !== 'procurador' && st.marcas.some(x => x.valor === dig)) return J(r, { error: 'esse processo já está na lista' }, 409);
      const nv = { id: 'bbbbbbbb-0000-4000-8000-0000000000' + (10 + st.marcas.length), tipo: body.tipo, valor: body.tipo === 'procurador' ? String(body.valor).toUpperCase() : dig.padStart(9, '0'), rotulo: body.tipo === 'procurador' ? body.valor : (body.rotulo || null), verificado_ate: null }; st.marcas.unshift(nv); return J(r, { ok: true, marca: nv }); }
    if (/^\/api\/crm\/inpi\/marcas\//.test(u) && m === 'DELETE') { st.marcas = st.marcas.filter(x => x.id !== u.split('/').pop()); return J(r, { ok: true }); }
    if (/^\/api\/crm\/inpi\/marcas\//.test(u) && m === 'PATCH') { const x = st.marcas.find(x => x.id === u.split('/').pop()); if (x) x.rotulo = body.rotulo; return J(r, { ok: true }); }
    if (u === '/api/crm/inpi/publicacoes/lote') { let n = 0; st.pubs.forEach(p => { if (body.ids.includes(p.id)) { n++; if (body.acao === 'tratar') { p.tratada = true; p.lida = true; } if (body.acao === 'reabrir') p.tratada = false; if (body.acao === 'lida') p.lida = true; } }); return J(r, { ok: true, alteradas: n }); }
    return J(r, { ok: true });
  });
  await pg.addInitScript((claro) => { localStorage.setItem('crm_tour_visto', '2.7.15'); localStorage.setItem('crm_nov_visto', '2.7.15'); localStorage.setItem('crm_token', 't'); if (claro) localStorage.setItem('crm_tema', 'claro'); }, o.claro);
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
  return { pg, st, ctx };
}
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const txt = (pg) => pg.locator('#vw-inpi').innerText();
const menu = (pg) => pg.locator('aside .mi[data-v="inpi"]');
(async () => {
  const b = await chromium.launch(); let r;
  // ===== 1) módulo desligado / sem acesso: nem aparece =====
  let { pg, st, ctx } = await abrir(b, { modulo: false });
  ok(await menu(pg).isHidden(), 'módulo desligado: Marcas (INPI) não aparece no menu');
  ok(!st.gets.some(g => g.startsWith('/api/crm/inpi')), 'módulo desligado: a tela nem consulta o servidor do INPI', st.gets.filter(g => /inpi/.test(g)));
  ok(st.erros.length === 0, 'módulo desligado: sem erro de JS', st.erros); await ctx.close();
  ({ pg, st, ctx } = await abrir(b, { admin: false, acesso: 'nao' }));
  ok(await menu(pg).isHidden(), 'quem não tem acesso a Intimações: Marcas (INPI) não aparece no menu'); await ctx.close();

  // ===== 2) escritório começando: cadastro do primeiro processo =====
  ({ pg, st, ctx } = await abrir(b, { vazio: true }));
  ok(await menu(pg).isVisible() && await pg.locator('#inpiN').isHidden(), 'módulo ligado: item no menu, sem número enquanto não há despacho');
  await menu(pg).click(); await pg.waitForTimeout(700);
  let t = await txt(pg);
  ok(/Acompanhe as marcas dos seus clientes/.test(t) && /toda terça-feira/.test(t) && await pg.locator('#mk_num').isVisible() && await pg.locator('#mk_proc').isVisible(), 'tela vazia: explica o que é e já mostra onde cadastrar', t.slice(0, 160));
  await pg.screenshot({ path: S + '/fh/inpi-1-vazio.png' });
  await pg.fill('#mk_num', '1234'); await pg.click('#mk_bt'); ok(/9 dígitos/.test(await pg.locator('#mk_err').innerText()) && st.posts.length === 0, 'número curto: avisa sem chamar o servidor');
  await pg.fill('#mk_num', '946.011.230'); await pg.fill('#mk_rot', 'Marca Cecol'); await pg.press('#mk_rot', 'Enter'); await pg.waitForTimeout(600);
  r = st.posts.find(p => p[1] === '/api/crm/inpi/marcas'); ok(r && r[2].tipo === 'processo' && r[2].valor === '946.011.230' && r[2].rotulo === 'Marca Cecol', 'Enter no apelido cadastra o processo', r);
  t = await txt(pg); ok(/946011230/.test(t) && /Marca Cecol/.test(t) && /procurando nas últimas 6 revistas/.test(t) && /Procurando nas últimas 6 revistas… a lista atualiza sozinha/.test(t), 'processo aparece na lista como "procurando nas últimas 6 revistas"', t.slice(0, 300));
  // digitando outro número enquanto a tela se atualiza sozinha: o que foi digitado não some
  await pg.fill('#mk_num', '93995'); await pg.waitForTimeout(5200);
  ok(await pg.locator('#mk_num').inputValue() === '93995', 'a atualização automática não apaga o que a pessoa está digitando');
  await pg.fill('#mk_num', ''); await pg.locator('h2').first().click(); await pg.waitForTimeout(9500);
  t = await txt(pg); ok(/conferido até a RPI 2919/.test(t) && /Revista conferida até a nº 2919/.test(t) && !/Procurando nas últimas/.test(t), 'quando o servidor termina, a tela mostra "conferido até a RPI 2919" sozinha', t.slice(0, 260));
  await pg.fill('#mk_num', '946011230'); await pg.click('#mk_bt'); await pg.waitForTimeout(500); ok(/já está na lista/.test(await pg.locator('#mk_err').innerText()), 'processo repetido: mostra o motivo do servidor');
  await pg.fill('#mk_proc', 'Farol Marcas e Patentes EIRELI - ME'); await pg.click('#mk_bt2'); await pg.waitForTimeout(600);
  r = st.posts.filter(p => p[1] === '/api/crm/inpi/marcas').pop(); ok(r && r[2].tipo === 'procurador' && r[2].valor === 'Farol Marcas e Patentes EIRELI - ME', 'cadastra o nome do procurador', r);
  ok(st.erros.length === 0, 'cadastro: sem erro de JS', st.erros); await ctx.close();

  // ===== 3) dia a dia: despachos esperando destino =====
  ({ pg, st, ctx } = await abrir(b));
  ok(await pg.locator('#inpiN').innerText() === '3', 'o menu mostra quantos despachos esperam destino (3)', await pg.locator('#inpiN').innerText());
  await menu(pg).click(); await pg.waitForTimeout(700);
  t = await txt(pg);
  ok(await pg.locator('#vw-inpi .iprow').count() === 3 && /Marca Cecol — cliente de nome bem comprido/.test(t) && /Publicação de pedido de registro para oposição/.test(t) && /15\/12/.test(t) && /RPI 2919/.test(t) && /60 dias para oposição/.test(t), 'lista: apelido do processo, despacho, data, revista e a referência da lei', t.slice(0, 400));
  ok(/Processo 939951614/.test(t) && /procurador/.test(await pg.locator('#vw-inpi .iprow').nth(1).innerText()) && /classe 35, 41, 42/.test(t), 'despacho que entrou pelo procurador vem marcado; sem nome de marca, mostra o número do processo');
  ok(await pg.locator('#vw-inpi img').count() === 0 && !(await pg.evaluate(() => window.__xss)) && /<img src=x onerror=window.__xss=2>MARCA/.test(t), 'nome de marca e despacho com HTML entram como texto (nada é executado)');
  ok(await semRolagem(pg), 'notebook 1366: lista sem rolagem lateral, mesmo com titular de nome enorme');
  await pg.screenshot({ path: S + '/fh/inpi-2-lista.png', fullPage: true });
  // abre o despacho
  await pg.locator('#vw-inpi .ipcorpo').first().click(); await pg.waitForTimeout(400);
  let mt = await pg.locator('.modal').innerText();
  ok(/Revista 2919 · 15\/12\/2026 · IPAS009/.test(mt) && /ECOMUNICAÇÃO MÍDIA EXTERIOR E MARKETING \(Mista\)/.test(mt) && /CECOL/.test(mt) && /Referência da lei: Pedido publicado/.test(mt) && /não é preenchida sozinha/.test(mt), 'abrir o despacho: revista, data, marca, titular e a referência com o aviso de conferir', mt.slice(0, 300));
  ok(await pg.locator('.modal input[readonly]').inputValue() === '946011230' && await pg.locator('.modal textarea').inputValue() === PUBS()[0].texto, 'número do processo e texto do despacho prontos pra copiar');
  const lk = pg.locator('.modal a', { hasText: 'Abrir a revista' }); ok(await lk.getAttribute('href') === 'https://revistas.inpi.gov.br/rpi/' && await lk.getAttribute('target') === '_blank' && /noopener/.test(await lk.getAttribute('rel')), 'link pra revista oficial abre em outra aba, com noopener');
  ok(st.posts.some(p => p[1] === '/api/crm/inpi/publicacoes/lote' && p[2].acao === 'lida' && p[2].ids[0] === PUBS()[0].id), 'abrir marca o despacho como lido');
  await pg.screenshot({ path: S + '/fh/inpi-3-despacho.png' });
  // vira demanda
  await pg.locator('.modal button', { hasText: 'Criar demanda' }).click(); await pg.waitForTimeout(500);
  ok(/^INPI · Marca Cecol/.test(await pg.locator('#d_tit').inputValue()) && /Publicação de pedido/.test(await pg.locator('#d_tit').inputValue()) && (await pg.locator('#d_tit').inputValue()).length <= 140, 'criar demanda: título já vem com a marca e o despacho', await pg.locator('#d_tit').inputValue());
  const det = await pg.locator('#d_desc').inputValue();
  ok(/Processo de marca nº 946011230/.test(det) && /Revista da Propriedade Industrial 2919 de 15\/12\/2026/.test(det) && /Referência da lei: Pedido publicado/.test(det) && /Confira o prazo e a contagem/.test(det), 'detalhes da demanda: processo, revista, referência e o lembrete de conferir', det);
  ok(await pg.locator('#d_prazo').inputValue() === '', 'o prazo da demanda fica EM BRANCO (o sistema não inventa data)');
  await pg.locator('.modal button', { hasText: 'Criar demanda' }).click(); await pg.waitForTimeout(900);
  ok(st.posts.some(p => p[1] === '/api/crm/demandas' && p[0] === 'POST') && st.posts.some(p => p[1] === '/api/crm/inpi/publicacoes/lote' && p[2].acao === 'tratar' && p[2].ids[0] === PUBS()[0].id), 'demanda criada: o despacho ganha destino sozinho');
  ok(await pg.locator('#vw-inpi .iprow').count() === 2 && await pg.locator('#inpiN').innerText() === '2', 'sai da lista "sem destino" e o número do menu cai pra 2', await pg.locator('#inpiN').innerText());
  // ciente direto na linha
  await pg.locator('#vw-inpi .iprow').first().locator('button', { hasText: 'Ciente' }).click(); await pg.waitForTimeout(700);
  ok(await pg.locator('#vw-inpi .iprow').count() === 1 && await pg.locator('#inpiN').innerText() === '1', 'botão Ciente na linha: tratado sem abrir');
  // em lote
  await pg.locator('#vw-inpi .iprow input[type=checkbox]').first().check(); await pg.waitForTimeout(200);
  ok(await pg.locator('#mkLote').isVisible() && /1 selecionado/.test(await pg.locator('#mkLoteN').innerText()), 'marcar a caixinha abre a barra de ações em lote');
  await pg.locator('#mkLote button', { hasText: 'Ciente' }).click(); await pg.waitForTimeout(700);
  t = await txt(pg); ok(/Tudo com destino/.test(t) && await pg.locator('#inpiN').isHidden(), 'tudo tratado: mensagem de lista vazia e o número some do menu', t.slice(0, 200));
  // tratados → volta
  await pg.locator('#vw-inpi .ipabas button', { hasText: 'Tratados' }).click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#vw-inpi .iprow').count() === 4, 'aba Tratados mostra os 4');
  await pg.locator('#vw-inpi .ipcorpo').last().click(); await pg.waitForTimeout(300); await pg.locator('.modal button', { hasText: 'Voltar pra sem destino' }).click(); await pg.waitForTimeout(700);
  ok(st.posts.some(p => p[2] && p[2].acao === 'reabrir') && await pg.locator('#inpiN').innerText() === '1', 'reabrir um despacho devolve pra "sem destino"');
  // busca
  await pg.locator('#vw-inpi .ipabas button', { hasText: 'Todos' }).click(); await pg.waitForTimeout(500);
  await pg.fill('#mkQ', 'scrubs'); await pg.waitForTimeout(1300);
  ok(st.gets.some(g => /q=scrubs/.test(g)) && await pg.locator('#vw-inpi .iprow').count() === 1 && await pg.locator('#mkQ').inputValue() === 'scrubs', 'busca pelo nome da marca filtra a lista e mantém o que foi digitado');
  await pg.fill('#mkQ', 'nadaaver'); await pg.waitForTimeout(1300); ok(/Nada encontrado/.test(await txt(pg)), 'busca sem resultado: mensagem clara');
  // acompanhados: apelido e remover
  await pg.locator('#vw-inpi .ipabas button', { hasText: 'Acompanhados' }).click(); await pg.waitForTimeout(600);
  t = await txt(pg); ok(/Processos de marca\s*1 de 300/.test(t.replace(/\n/g, ' ')) && /Pelo nome do procurador/.test(t) && /Farol Marcas e Patentes EIRELI - ME/.test(t) && await semRolagem(pg), 'aba Acompanhados: processos, procurador e limite, sem rolagem lateral', t.slice(0, 200));
  await pg.locator('.mkrow button', { hasText: 'Apelido' }).first().click(); await pg.waitForTimeout(500);
  ok(st.dialogos.some(d => d[0] === 'prompt') && st.posts.some(p => p[0] === 'PATCH' && p[2].rotulo === 'Cecol — renovação') && /Cecol — renovação/.test(await txt(pg)), 'trocar o apelido do processo');
  await pg.locator('.mkrow button', { hasText: 'Remover' }).first().click(); await pg.waitForTimeout(700);
  ok(st.dialogos.some(d => d[0] === 'confirm' && /já recebidos continuam/.test(d[1])) && st.posts.some(p => p[0] === 'DELETE' && /\/inpi\/marcas\/bbbbbbbb/.test(p[1])) && !/946011230/.test(await txt(pg)), 'remover pede confirmação, avisa que o histórico fica, e tira da lista');
  ok(st.erros.length === 0, 'dia a dia: sem erro de JS', st.erros); await ctx.close();

  // ===== 4) quem só consulta =====
  ({ pg, st, ctx } = await abrir(b, { admin: false, acesso: 've' }));
  await menu(pg).click(); await pg.waitForTimeout(700);
  ok(await pg.locator('#vw-inpi .iprow').count() === 3 && await pg.locator('#vw-inpi .iprow input[type=checkbox]').count() === 0 && await pg.locator('#vw-inpi .ipbts').count() === 0 && await pg.locator('#vw-inpi button', { hasText: 'Acompanhar processo' }).count() === 0, 'só consulta: vê os despachos, sem caixinha, sem botão de demanda, sem cadastro');
  await pg.locator('#vw-inpi .ipcorpo').first().click(); await pg.waitForTimeout(300);
  ok(await pg.locator('.modal button', { hasText: 'Criar demanda' }).count() === 0 && await pg.locator('.modal button', { hasText: 'Ciente' }).count() === 0 && st.posts.length === 0, 'só consulta: abre o despacho sem botões de ação e sem gravar nada', st.posts);
  await pg.keyboard.press('Escape'); await pg.locator('.modal .fechar').click().catch(() => {});
  await pg.locator('#vw-inpi .ipabas button', { hasText: 'Acompanhados' }).click(); await pg.waitForTimeout(500);
  ok(await pg.locator('#mk_num').count() === 0 && await pg.locator('.mkrow button').count() === 0 && /946011230/.test(await txt(pg)), 'só consulta: vê o que é acompanhado, sem cadastrar nem remover');
  ok(st.erros.length === 0, 'só consulta: sem erro de JS', st.erros); await ctx.close();

  // ===== 5) antes do SQL novo =====
  ({ pg, st, ctx } = await abrir(b, { pend: true }));
  await menu(pg).click(); await pg.waitForTimeout(600);
  ok(/ainda está sendo preparado/.test(await txt(pg)) && await pg.locator('#mk_num').count() === 0 && st.erros.length === 0, 'antes do SQL: aviso de "sendo preparado", sem formulário e sem erro', st.erros); await ctx.close();

  // ===== 6) celular =====
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true }));
  await pg.locator('aside .mmais').tap(); await pg.waitForTimeout(400);
  ok(await pg.locator('.maisgrid button', { hasText: 'Marcas (INPI)' }).count() === 1, 'celular: Marcas (INPI) fica no botão Mais');
  await pg.locator('.maisgrid button', { hasText: 'Marcas (INPI)' }).tap(); await pg.waitForTimeout(800);
  ok(await pg.locator('#vw-inpi .iprow').count() === 3 && await semRolagem(pg), 'celular (390): lista de despachos sem rolagem lateral');
  await pg.screenshot({ path: S + '/fh/inpi-4-celular.png', fullPage: true });
  await pg.locator('#vw-inpi .ipcorpo').nth(1).tap(); await pg.waitForTimeout(400);
  ok(await semRolagem(pg) && await pg.locator('.modal button', { hasText: 'Criar demanda' }).isVisible(), 'celular: despacho aberto cabe na tela, com os botões');
  await pg.screenshot({ path: S + '/fh/inpi-5-celular-despacho.png' });
  await pg.locator('.modal .fechar').tap(); await pg.waitForTimeout(300);
  await pg.locator('#vw-inpi .ipabas button', { hasText: 'Acompanhados' }).tap(); await pg.waitForTimeout(600);
  const cx = await pg.evaluate(() => { const a = document.getElementById('mk_num').getBoundingClientRect(), bt = document.getElementById('mk_bt').getBoundingClientRect(); return { inp: Math.round(a.width), bt: Math.round(bt.width), alt: Math.round(bt.height) } });
  ok(await semRolagem(pg) && cx.inp > 280 && cx.bt > 280 && cx.alt >= 36, 'celular: formulário de cadastro em coluna, campos e botão largos', cx);
  await pg.screenshot({ path: S + '/fh/inpi-6-celular-acomp.png', fullPage: true });
  ok(st.erros.length === 0, 'celular: sem erro de JS', st.erros); await ctx.close();

  // ===== 7) tema claro =====
  ({ pg, st, ctx } = await abrir(b, { claro: true, w: 1280, h: 720, falha: 2920 }));
  await menu(pg).click(); await pg.waitForTimeout(700);
  ok(/Não estou conseguindo ler a revista nº 2920/.test(await pg.locator('#mkfalha').innerText()) && /noopener/.test(await pg.locator('#mkfalha a').getAttribute('rel')) && await pg.locator('#vw-inpi .iprow').count() === 3, 'revista que o servidor não consegue ler: aviso claro na tela, com o link do INPI, e a lista segue funcionando');
  await pg.screenshot({ path: S + '/fh/inpi-7-claro.png', fullPage: true });
  ok(await semRolagem(pg) && st.erros.length === 0, 'tema claro em 1280x720: sem rolagem lateral e sem erro', st.erros); await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
