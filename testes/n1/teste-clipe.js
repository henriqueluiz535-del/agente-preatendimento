const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message));
  const posts = [];
  const J = (r, o, st) => r.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(o) });
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null;
    if (m !== 'GET') posts.push([u, body]);
    if (u === '/api/crm/leads') return J(r, { leads: [{ id: 'l1', nome: 'Maria Souza', etapa: 'qualificado', conversation_id: 'c1', updated_at: new Date().toISOString(), conversations: { contato: '5582999110001', status: 'ativo' } }] });
    if (u === '/api/crm/leads/l1/mensagens') return J(r, { mensagens: [{ role: 'user', content: 'Doutor, me manda a procuração?', created_at: new Date().toISOString() }] });
    if (u === '/api/crm/arquivo') {
      const rot = body.arquivo_mime === 'application/pdf' ? '[documento] ' + body.arquivo_nome : '[imagem]';
      return J(r, { ok: true, registro: rot + (body.legenda ? ' ' + body.legenda : '') + '[arquivo:t1/enviados/1-abc.pdf]' });
    }
    if (u === '/api/crm/whats/status') return J(r, { conectado: true });
    if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true }, catalogo: [] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.10'); localStorage.setItem('crm_nov_visto', '2.7.10'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1000);
  await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(700);
  await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(700);
  const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1 };
  const clip = pg.locator('#wfoot button[title^="Enviar arquivo"]');
  ok(await clip.count() === 1, 'clipe aparece no chat');
  // PDF com legenda
  const [fc] = await Promise.all([pg.waitForEvent('filechooser'), clip.click()]);
  await fc.setFiles(S + '/n1/procuracao.pdf'); await pg.waitForTimeout(400);
  ok(await pg.locator('.modal h3', { hasText: 'Enviar arquivo' }).count() === 1, 'modal de envio abre');
  await pg.fill('#arqLeg', 'Segue a procuração pra assinar');
  await pg.screenshot({ path: S + '/n1/c1-modal.png' });
  await pg.click('#arqBt'); await pg.waitForTimeout(700);
  const p = posts.find(x => x[0] === '/api/crm/arquivo');
  ok(p && p[1].cid === 'c1' && p[1].arquivo_mime === 'application/pdf' && p[1].arquivo_nome === 'procuracao.pdf' && p[1].legenda.startsWith('Segue') && p[1].arquivo.length > 10, 'POST /api/crm/arquivo com cid, mime, nome, legenda e base64');
  ok(await pg.locator('#cchat', { hasText: 'procuracao.pdf' }).count() === 1, 'bolha do documento aparece no chat');
  ok(await pg.locator('#cchat button', { hasText: 'Baixar anexo' }).count() === 1, 'bolha tem botão de baixar');
  // imagem com prévia
  const [fc2] = await Promise.all([pg.waitForEvent('filechooser'), clip.click()]);
  await fc2.setFiles(S + '/n1/foto.png'); await pg.waitForTimeout(400);
  ok(await pg.locator('#arqPrev img').count() === 1, 'foto mostra prévia');
  await pg.click('#arqBt'); await pg.waitForTimeout(700);
  ok(posts.filter(x => x[0] === '/api/crm/arquivo')[1][1].arquivo_mime === 'image/png', 'foto vai como image/png');
  await pg.screenshot({ path: S + '/n1/c2-chat.png' });
  ok(!erros.length, 'sem erro de JS: ' + erros.join(' | '));
  await b.close();
})().catch(e => { console.error('FALHA', e.message); process.exit(1) });
