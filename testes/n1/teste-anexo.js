// Anexo em comentário de demanda: clicando como o advogado (escolher arquivo, enviar, baixar)
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) process.exitCode = 1 };
const iso = min => new Date(Date.now() - min * 60000).toISOString();
const PDF = Buffer.from('%PDF-1.4 procuracao assinada %%EOF');
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, anexos: true, falha: false, lento: 0 }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel, locale: 'pt-BR', acceptDownloads: true });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [], dialogos: [], aceitar: true, baixou: [], seq: 0 };
  pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => { st.dialogos.push(d.message()); st.aceitar ? d.accept() : d.dismiss(); });
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  const dems = [{ id: 'd1', titulo: 'Juntar procuração — Saulo', status: 'a_fazer', prazo: null, criado_por: 'u1', criado_por_nome: 'Dr. Francisco', envolvidos: ['u1'], responsavel: 'Francisco', visibilidade: 'todos', created_at: iso(3000) }];
  st.cmts = [{ id: 'c0', autor: 'João Lima', autor_id: 'u2', texto: 'Segue o que o cliente mandou', created_at: iso(120), anexos: [{ path: 'x', nome: '<img src=x onerror=alert(1)>.pdf', mime: 'application/pdf', tamanho: 2300000 }, { path: 'y', nome: 'Comprovante de residência do cliente com um nome de arquivo bem comprido mesmo.png', mime: 'image/png', tamanho: 51200 }] }];
  await pg.route('**/api/**', async r => {
    const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method(); const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: true, papel: 'admin', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/leads') return J(r, { leads: [] });
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/time') return J(r, { membros: [{ id: 'u1', nome: 'Dr. Francisco' }, { id: 'u2', nome: 'João Lima' }], eu: 'u1', d3: true, admin: true });
    if (u === '/api/crm/demandas' && m === 'GET') return J(r, { demandas: dems, eu: 'u1', admin: true, d3: true });
    if (/\/demandas\/d1\/historico$/.test(u)) return J(r, { demanda: dems[0], d3: true, eventos: [], comentarios: st.cmts, anexos: o.anexos });
    if (u === '/api/crm/comentarios' && m === 'POST') {
      if (o.lento) await new Promise(x => setTimeout(x, o.lento));
      if (o.falha) return J(r, { error: 'não consegui guardar o arquivo agora — tente de novo' }, 500);
      const c = { id: 'n' + (++st.seq), autor: 'Dr. Francisco', autor_id: 'u1', texto: body.texto || 'Anexo: ' + (body.anexos || []).map(a => a.nome).join(', '), created_at: new Date().toISOString(), anexos: (body.anexos || []).map(a => ({ path: 'p', nome: a.nome, mime: a.mime, tamanho: Math.floor(a.b64.length * 0.75) })) };
      st.cmts.push(c); return J(r, { comentario: c });
    }
    let mm;
    if ((mm = u.match(/^\/api\/crm\/comentarios\/(\w+)\/anexo\/(\d)$/))) { st.baixou.push([mm[1], mm[2], r.request().headers()['authorization']]); return r.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'Content-Disposition': 'attachment; filename="arquivo.pdf"' }, body: PDF }); }
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_cklok', '1'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => irPara('demandas')); await pg.waitForTimeout(900);
  await pg.evaluate(() => abrirDemanda('d1')); await pg.waitForTimeout(800);
  return { pg, st, ctx };
}
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const arq = (name, mimeType, buffer) => ({ name, mimeType, buffer });
(async () => {
  const b = await chromium.launch();
  // ===== 1) antes do SQL: sem clipe, comentário como sempre =====
  let { pg, st, ctx } = await abrir(b, { anexos: false });
  ok(!(await pg.locator('#cmtClip').isVisible()) && await pg.locator('#cmtTxt').isVisible(), 'antes do SQL: o clipe não aparece; o campo de comentário continua igual');
  await pg.fill('#cmtTxt', 'comentário comum'); await pg.click('#cmtBt'); await pg.waitForTimeout(500);
  ok(st.posts.length === 1 && st.posts[0][2].texto === 'comentário comum' && st.posts[0][2].anexos === undefined && await pg.locator('#cmtTxt').inputValue() === '', 'comentar sem anexo funciona como antes', st.posts[0]);
  ok(st.erros.length === 0, 'antes do SQL: sem erro de JS', st.erros); await ctx.close();

  // ===== 2) com o recurso =====
  ({ pg, st, ctx } = await abrir(b, { lento: 700 }));
  ok(await pg.locator('#cmtClip').isVisible(), 'o clipe aparece ao lado do campo de comentário');
  let t = await pg.locator('#dHist').innerText();
  ok(await pg.locator('#dHist .cmtanx').count() === 2 && /2,2 MB/.test(t) && /50 KB/.test(t), 'comentário antigo com 2 arquivos: aparecem com nome e tamanho', t);
  ok(await pg.locator('#dHist img').count() === 0 && /<img src=x onerror=alert\(1\)>\.pdf/.test(t), 'nome de arquivo com HTML entra como texto');
  // escolher
  await pg.setInputFiles('#cmtFile', [arq('Procuração Saulo.pdf', 'application/pdf', PDF)]); await pg.waitForTimeout(300);
  t = await pg.locator('#cmtArqs').innerText();
  ok(await pg.locator('#cmtArqs .cmtchip').count() === 1 && /Procuração Saulo\.pdf/.test(t) && /1 KB/.test(t), 'escolhi um PDF: aparece o nome e o tamanho antes de enviar', t);
  await pg.locator('#cmtArqs .cmtchip button').click(); await pg.waitForTimeout(150);
  ok(await pg.locator('#cmtArqs .cmtchip').count() === 0 && !(await pg.locator('#cmtArqs').isVisible()), 'o × tira o arquivo da lista');
  // recusas na escolha
  await pg.setInputFiles('#cmtFile', [arq('virus.exe', 'application/x-msdownload', Buffer.from('MZ'))]); await pg.waitForTimeout(300);
  ok(await pg.locator('#cmtArqs .cmtchip').count() === 0 && /tipo não aceito/.test(await pg.locator('body').innerText()), 'arquivo de tipo não aceito (.exe): avisa e não entra');
  await pg.setInputFiles('#cmtFile', [arq('enorme.pdf', 'application/pdf', Buffer.alloc(8 * 1024 * 1024 + 10, 37))]); await pg.waitForTimeout(500);
  ok(await pg.locator('#cmtArqs .cmtchip').count() === 0 && /passa de 8 MB/.test(await pg.locator('body').innerText()), 'arquivo maior que 8 MB: avisa e não entra');
  await pg.setInputFiles('#cmtFile', [arq('1.pdf', 'application/pdf', PDF), arq('2.png', 'image/png', Buffer.from('\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR', 'latin1')), arq('3.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', Buffer.from('PK\x03\x04abc', 'latin1')), arq('4.pdf', 'application/pdf', PDF)]); await pg.waitForTimeout(500);
  ok(await pg.locator('#cmtArqs .cmtchip').count() === 3 && /No máximo 3 arquivos/.test(await pg.locator('body').innerText()), 'escolhi 4 de uma vez: entram 3 e avisa o limite');
  await pg.screenshot({ path: S + '/fh/anexo-1-escolhidos.png' });
  // fechar com arquivo escolhido e não enviado: pergunta
  st.aceitar = false; await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === 1 && /Fechar sem salvar/.test(st.dialogos[0]) && await pg.locator('#modal .modal').count() === 1 && await pg.locator('#cmtArqs .cmtchip').count() === 3, 'arquivo escolhido e não enviado: o X pergunta antes de jogar fora', st.dialogos);
  st.aceitar = true;
  // enviar
  await pg.fill('#cmtTxt', 'Seguem os documentos'); await pg.click('#cmtBt'); await pg.waitForTimeout(250);
  ok(await pg.locator('#cmtBt').isDisabled() && /Enviando/.test(await pg.locator('#cmtBt').innerText()) && await pg.locator('#cmtTxt').inputValue() === 'Seguem os documentos', 'enviando: o botão trava ("Enviando…") e o texto fica no campo até o servidor confirmar');
  await pg.click('#cmtBt', { force: true }).catch(() => {}); await pg.keyboard.press('Enter').catch(() => {}); await pg.waitForTimeout(1200);
  let P = st.posts.filter(p => p[1] === '/api/crm/comentarios');
  ok(P.length === 1 && P[0][2].texto === 'Seguem os documentos' && P[0][2].demanda_id === 'd1' && P[0][2].anexos.length === 3 && P[0][2].anexos[0].nome === '1.pdf' && P[0][2].anexos[0].mime === 'application/pdf' && Buffer.from(P[0][2].anexos[0].b64, 'base64').equals(PDF), 'um envio só (clique repetido não duplica), com o texto e os 3 arquivos inteiros', P.map(p => [p[2].texto, (p[2].anexos || []).length]));
  ok(await pg.locator('#cmtTxt').inputValue() === '' && await pg.locator('#cmtArqs .cmtchip').count() === 0 && await pg.locator('#cmtBt').isEnabled() && /Enviar/.test(await pg.locator('#cmtBt').innerText()), 'depois de enviado: campo e lista de arquivos limpos, botão liberado');
  ok(await pg.locator('#dHist .cmtanx').count() === 5 && /Seguem os documentos/.test(await pg.locator('#dHist').innerText()), 'o comentário novo aparece no histórico com os 3 arquivos');
  await pg.screenshot({ path: S + '/fh/anexo-2-historico.png' });
  // só arquivo, sem texto
  await pg.setInputFiles('#cmtFile', [arq('só arquivo.pdf', 'application/pdf', PDF)]); await pg.waitForTimeout(300); await pg.click('#cmtBt'); await pg.waitForTimeout(1300);
  P = st.posts.filter(p => p[1] === '/api/crm/comentarios');
  ok(P.length === 2 && P[1][2].texto === '' && P[1][2].anexos.length === 1 && /Anexo: só arquivo\.pdf/.test(await pg.locator('#dHist').innerText()), 'dá pra enviar só o arquivo, sem escrever nada', P[1] && P[1][2].texto);
  // baixar
  const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 5000 }).catch(() => null), pg.locator('#dHist .cmtanx', { hasText: '1.pdf' }).click()]);
  ok(st.baixou.length === 1 && st.baixou[0][0] === 'n1' && st.baixou[0][1] === '0' && st.baixou[0][2] === 'Bearer t' && dl && dl.suggestedFilename() === '1.pdf', 'clicar no arquivo baixa pela rota do comentário, com o login, e salva com o nome original', [st.baixou, dl && dl.suggestedFilename()]);
  // fechar sem nada pendente: sem pergunta
  const nd = st.dialogos.length; await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(300);
  ok(st.dialogos.length === nd && await pg.locator('#modal .modal').count() === 0, 'tudo enviado: o X fecha sem perguntar', st.dialogos.slice(nd));
  ok(st.erros.length === 0, 'com o recurso: sem erro de JS', st.erros); await ctx.close();

  // ===== 3) servidor recusou =====
  ({ pg, st, ctx } = await abrir(b, { falha: true }));
  await pg.setInputFiles('#cmtFile', [arq('a.pdf', 'application/pdf', PDF)]); await pg.waitForTimeout(300); await pg.fill('#cmtTxt', 'não pode sumir'); await pg.click('#cmtBt'); await pg.waitForTimeout(700);
  ok(await pg.locator('#cmtTxt').inputValue() === 'não pode sumir' && await pg.locator('#cmtArqs .cmtchip').count() === 1 && await pg.locator('#cmtBt').isEnabled() && /não consegui guardar o arquivo/.test(await pg.locator('body').innerText()), 'falhou no servidor: o texto e o arquivo continuam lá pra tentar de novo, com o motivo na tela');
  ok(st.erros.length === 0, 'falha: sem erro de JS', st.erros); await ctx.close();

  // ===== 4) celular =====
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true }));
  await pg.setInputFiles('#cmtFile', [arq('Comprovante de residência com um nome bem comprido para testar a largura.pdf', 'application/pdf', PDF)]); await pg.waitForTimeout(300);
  const larg = await pg.evaluate(() => { const m = document.querySelector('#modal .modal').getBoundingClientRect(); return [...document.querySelectorAll('#cmtArqs .cmtchip, #dHist .cmtanx, .cmtform')].every(e => { const r = e.getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1 }) });
  ok(larg && await semRolagem(pg) && await pg.locator('#cmtClip').isVisible(), 'celular (390): clipe, arquivos escolhidos e arquivos do histórico cabem na janela');
  await pg.screenshot({ path: S + '/fh/anexo-3-celular.png' });
  ok(st.erros.length === 0, 'celular: sem erro de JS', st.erros); await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
