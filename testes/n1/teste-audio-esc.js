const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message)); const gets = [];
  const J = (r, o, st) => r.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(o) });
  const agora = Date.now(); const iso = d => new Date(agora - d * 60000).toISOString();
  await pg.route('**/api/**', async r => {
    const url = new URL(r.request().url()); const u = url.pathname; gets.push(u + url.search);
    if (u === '/api/crm/leads') return J(r, { leads: [{ id: 'l1', nome: 'Carla Lima', etapa: 'fechado', conversation_id: 'c1', updated_at: iso(1), conversations: { contato: '5582966665555', status: 'encaminhado' } }] });
    if (u === '/api/crm/leads/l1/mensagens') return J(r, { mensagens: [
      { id: 'm1', role: 'user', content: '🎙 Doutor, queria saber do processo[audio:t1/anexos/1-aaa.oggcod]', created_at: iso(9) },
      { id: 'm2', role: 'advogado', origem: 'celular', content: '[áudio][audio:t1/anexos/2-bbb.oggcod]', created_at: iso(6) },
      { id: 'm3', role: 'advogado', origem: 'celular', content: global.FASE2 ? '[áudio][audio:t1/anexos/9-zzz.oggcod]' : '[áudio]', created_at: iso(4) },
      { id: 'm4', role: 'advogado', origem: 'crm', content: '[áudio][audio:t1/anexos/3-ccc.webm]', created_at: iso(2) }] });
    if (u === '/api/crm/anexo') return r.fulfill({ status: 200, contentType: 'audio/ogg', body: Buffer.from('OggS') });
    if (u === '/api/crm/whats/status') return J(r, { conectado: true });
    if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true }, catalogo: [] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.12'); localStorage.setItem('crm_nov_visto', '2.7.12'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1000);
  await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(600);
  await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(800);
  const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1 };
  const bts = pg.locator('#cchat .waudbt');
  ok(await bts.count() === 3, 'três áudios com botão Ouvir áudio: o do cliente, o do celular do escritório e o do microfone (' + await bts.count() + ')');
  const bolhas = await pg.evaluate(() => [...document.querySelectorAll('#cchat [data-mid]')].map(e => [e.getAttribute('data-mid'), !!e.querySelector('.waudbt'), e.textContent.includes('[audio:')]));
  ok(bolhas.find(x => x[0] === 'm2')[1], 'o áudio do celular do escritório tem o botão de ouvir');
  ok(!bolhas.find(x => x[0] === 'm3')[1], 'áudio antigo (sem arquivo) continua só como [áudio], sem botão quebrado');
  ok(!bolhas.some(x => x[2]), 'o caminho do arquivo não aparece escrito na bolha');
  await bts.nth(1).click(); await pg.waitForTimeout(600);
  ok(gets.some(g => g.startsWith('/api/crm/anexo') && decodeURIComponent(g).includes('t1/anexos/2-bbb.oggcod')), 'clicar busca o arquivo certo no servidor');
  await pg.screenshot({ path: BAT + '/n1/aud-esc.png' });
  // o servidor terminou de guardar o áudio: a bolha ganha o botão sem reabrir a conversa
  global.FASE2 = true;
  await pg.evaluate(() => atualizarChatAberto()); await pg.waitForTimeout(700);
  ok(await pg.locator('#cchat [data-mid="m3"] .waudbt').count() === 1, 'áudio que acabou de ser guardado ganha o botão de ouvir na conversa aberta');
  ok(await pg.locator('#cchat .waudbt').count() === 4 && await pg.locator('#cchat [data-mid]').count() === 4, 'as outras bolhas não duplicam nem somem');
  const reais = erros.filter(e => !/no supported source/.test(e)); // o arquivo de áudio do teste é falso
  ok(!reais.length, 'sem erro de JS: ' + reais.join(' | '));
  await b.close();
})().catch(e => { console.error('FALHA', e.message); process.exit(1) });
