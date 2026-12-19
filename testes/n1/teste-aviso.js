const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1 };
async function abrir(b, opts) {
  const pg = await (await b.newContext({ viewport: opts.vp })).newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message));
  const posts = [];
  const J = (r, o, st) => r.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(o) });
  const lead = { id: 'l1', nome: opts.nome || 'Maria Aparecida de Souza', etapa: 'fechado', area_juridica: 'Previdenciário', origem: 'anúncio', conversation_id: opts.semConversa ? null : 'c1', updated_at: new Date().toISOString(), conversations: opts.semConversa ? null : { contato: '5582999110001', status: 'ativa' } };
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null;
    if (m !== 'GET') posts.push([u, body]);
    if (u === '/api/crm/eu') return J(r, opts.eu || { id: 'u1', nome: 'Dra. Ana', email: 'ana@x.com', admin: true, papel: 'admin', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/leads') return J(r, { leads: [lead] });
    if (u === '/api/crm/casos') return J(r, { casos: [lead] });
    if (u === '/api/crm/casos/l1') return J(r, { lead, metaDisponivel: true, caso: { status: 'ativo', numero_processo: '0001234-56.2024.8.02.0001', radar_status: 'ok', radar_checado_em: new Date().toISOString() }, parcelas: [], fechamentos: [], compromissos: [], demandas: [], arquivos: [], anotacoes: [],
      movimentos: [{ data: '2026-12-10T12:00:00Z', nome: 'Conclusos para julgamento', complemento: '' }, { data: '2026-12-02T12:00:00Z', nome: 'Juntada de petição', complemento: 'contestação <b>x</b>' }, { data: 'lixo', nome: 'Expedição de documento' }] });
    if (u === '/api/crm/leads/l1/responder') { if (opts.falha && posts.filter(x => x[0] === u).length === 1) return J(r, { error: 'não consegui enviar — o WhatsApp do escritório está conectado?' }, 502); return J(r, { ok: true }); }
    if (u === '/api/crm/whats/status') return J(r, { conectado: true });
    if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true }, catalogo: [] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.15'); localStorage.setItem('crm_nov_visto', '2.7.15'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1000);
  await pg.evaluate(() => irPara('casos')); await pg.waitForTimeout(500);
  await pg.evaluate(() => abrirCaso('l1')); await pg.waitForTimeout(700);
  return { pg, erros, posts };
}
(async () => {
  const b = await chromium.launch();
  // 1) computador, administrador
  let { pg, erros, posts } = await abrir(b, { vp: { width: 1366, height: 768 }, falha: true });
  const bts = pg.locator('#vw-casos button', { hasText: 'Avisar cliente' });
  ok(await bts.count() === 3, 'cada movimentação tem o botão Avisar cliente (3)');
  ok(await pg.locator('#vw-casos button', { hasText: '+ prazo' }).count() === 3, 'o + prazo continua em cada linha');
  await bts.nth(1).click(); await pg.waitForTimeout(300);
  ok(await pg.locator('.modal h3', { hasText: 'Avisar o cliente do andamento' }).count() === 1, 'abre a janela de aviso');
  const tx = await pg.inputValue('#av_tx');
  ok(tx.startsWith('Olá, Maria!'), 'texto começa com o primeiro nome do cliente');
  ok(tx.includes('em 02/12: Juntada de petição (contestação <b>x</b>).'), 'texto traz data, nome e complemento da movimentação, sem interpretar HTML');
  ok(!/ganh|procedente|vit[óo]ria|favor[aá]vel/i.test(tx), 'texto pronto não fala em resultado');
  ok(await pg.locator('.modal b').count() === 0, 'complemento do tribunal não vira HTML na janela');
  await pg.screenshot({ path: S + '/n1/av1-modal.png' });
  // falha de envio: mostra o erro e deixa tentar de novo
  await pg.click('#av_bt'); await pg.waitForTimeout(500);
  ok((await pg.textContent('#av_err')).includes('WhatsApp do escritório'), 'erro do envio aparece na janela');
  ok(!(await pg.isDisabled('#av_bt')), 'botão volta a ficar clicável depois do erro');
  ok(await bts.count() === 3, 'nada é marcado como avisado quando o envio falha');
  await pg.fill('#av_tx', 'Olá, Maria! A outra parte apresentou a defesa. Seguimos acompanhando.');
  await pg.click('#av_bt'); await pg.waitForTimeout(600);
  const env = posts.filter(x => x[0] === '/api/crm/leads/l1/responder');
  ok(env.length === 2 && env[1][1].texto.startsWith('Olá, Maria! A outra parte') && !('canal' in env[1][1]), 'envia o texto editado pela rota de resposta do lead, sem canal');
  ok(await pg.locator('.modal').count() === 0 || !(await pg.locator('.modal').first().isVisible()), 'janela fecha depois de enviar');
  ok(await pg.locator('#avmov1', { hasText: 'Avisado ✓' }).count() === 1, 'a linha enviada vira "Avisado ✓"');
  ok(await pg.locator('#avmov0', { hasText: 'Avisar cliente' }).count() === 1, 'as outras linhas continuam "Avisar cliente"');
  // data inválida não aparece como "Invalid Date"
  await pg.locator('#avmov2').click(); await pg.waitForTimeout(300);
  const tx2 = await pg.inputValue('#av_tx');
  ok(!tx2.includes('Invalid') && tx2.includes('uma movimentação: Expedição de documento.'), 'data inválida some do texto em vez de sair "Invalid Date"');
  // mensagem vazia
  await pg.fill('#av_tx', '   '); await pg.click('#av_bt'); await pg.waitForTimeout(200);
  ok((await pg.textContent('#av_err')).includes('Escreva'), 'não envia mensagem vazia');
  ok(posts.filter(x => x[0] === '/api/crm/leads/l1/responder').length === 2, 'nenhum envio a mais');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  // reabrir a pasta mantém o "Avisado ✓" na sessão
  await pg.evaluate(() => abrirCaso('l1')); await pg.waitForTimeout(600);
  ok(await pg.locator('#avmov1', { hasText: 'Avisado ✓' }).count() === 1, 'reabrindo a pasta, a linha continua marcada na sessão');
  await pg.screenshot({ path: S + '/n1/av2-pasta.png' });
  ok(!erros.length, 'computador: sem erro de JS: ' + erros.join(' | '));
  // 2) celular, nome comprido
  ({ pg, erros, posts } = await abrir(b, { vp: { width: 390, height: 844 }, nome: 'Construtora e Incorporadora Horizonte Azul Ltda' }));
  ok(await pg.locator('#vw-casos button', { hasText: 'Avisar cliente' }).count() === 3, 'celular: botões aparecem');
  const larg = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  ok(larg[0] <= larg[1], 'celular: a pasta não rola pro lado (' + larg.join('/') + ')');
  const cx = await pg.locator('#avmov0').boundingBox();
  ok(cx && cx.x >= 0 && cx.x + cx.width <= 390, 'celular: botão inteiro dentro da tela');
  await pg.locator('#avmov0').click(); await pg.waitForTimeout(300);
  ok((await pg.inputValue('#av_tx')).startsWith('Olá, Construtora!'), 'celular: janela abre com o texto');
  await pg.screenshot({ path: S + '/n1/av3-cel.png' });
  ok(!erros.length, 'celular: sem erro de JS: ' + erros.join(' | '));
  // 3) quem só vê Conversas não tem o botão
  ({ pg, erros } = await abrir(b, { vp: { width: 1366, height: 768 }, eu: { id: 'u2', nome: 'João', email: 'j@x.com', admin: false, papel: 'estagiario', financeiro: 'nao', acessos: { comercial: 'nao', conversas: 've', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } } }));
  ok(await pg.locator('#vw-casos button', { hasText: 'Avisar cliente' }).count() === 0, 'quem só vê Conversas não tem o botão');
  ok(await pg.locator('#vw-casos button', { hasText: '+ prazo' }).count() === 3, 'mas continua com o + prazo');
  // 4) caso sem conversa no WhatsApp (importado) não tem o botão
  ({ pg, erros } = await abrir(b, { vp: { width: 1366, height: 768 }, semConversa: true }));
  ok(await pg.locator('#vw-casos button', { hasText: 'Avisar cliente' }).count() === 0, 'caso sem WhatsApp não mostra o botão');
  ok(!erros.length, 'sem conversa: sem erro de JS: ' + erros.join(' | '));
  await b.close();
})().catch(e => { console.error('FALHA', e.message); process.exit(1) });
