// Auditoria do sistema no ar (sem login): páginas, portas fechadas e erros de JS
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname);
const { chromium } = require('playwright');
const H = 'https://juria.henriquecerdigital.com';
(async () => {
  let falhas = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) falhas++; };
  const st = async (p, o) => { try { const r = await fetch(H + p, o); return r.status } catch (e) { return 'ERRO ' + e.message } };
  const html = await (await fetch(H + '/crm')).text();
  // a versão esperada é a que está no código deste repositório
  const VER = (require('fs').readFileSync(require('path').resolve(__dirname, '..', 'src/routes/crmApp.ts'), 'utf8').match(/var VERSAO='([0-9.]+)'/) || [])[1] || '?';
  ok(html.includes("VERSAO='" + VER + "'"), 'versão ' + VER + ' no ar');
  ok(html.includes('modalAcessoCriado') && html.includes('paraConferir') && html.includes('renderIntimPg'), 'código novo presente (equipe, demandas, intimações)');
  ok(await st('/crm/print.js') === 200, 'print da tela (Reportar problema) carrega');
  ok(await st('/health') === 200, 'servidor saudável (/health)');
  for (const p of ['/api/crm/eu', '/api/crm/fin/relatorio', '/api/crm/time', '/api/crm/demandas', '/api/crm/equipe', '/api/crm/grupos', '/api/crm/intimacoes', '/api/crm/leads', '/api/crm/inpi', '/api/crm/asaas', '/api/crm/fin/mensalidades'])
    ok(await st(p) === 401, 'sem login não entra: ' + p);
  ok(await st('/api/crm/demandas', { headers: { Authorization: 'Bearer token-invalido-123' } }) === 401, 'token inventado não entra');
  ok(await st('/api/crm/leads/00000000-0000-4000-8000-000000000000/atendente', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"usuario_id":null}' }) === 401, 'sem login não transfere atendimento');
  ok(await st('/api/crm/comentarios/00000000-0000-4000-8000-000000000000/anexo/0') === 401, 'sem login não baixa anexo de comentário');
  ok(await st('/api/crm/fin/mensalidades', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"valor":150}' }) === 401, 'sem login não cria cobrança mensal');
  ok(await st('/api/crm/inpi/marcas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"valor":"946011230"}' }) === 401, 'sem login não cadastra marca no INPI');
  ok(await st('/admin/tenants') === 401, 'painel admin fechado sem chave');
  ok(await st('/admin/suporte/x/arquivo?path=../../etc/passwd') === 401, 'download do suporte fechado sem chave');
  const r = await fetch(H + '/api/crm/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ninguem@exemplo.com', senha: 'errada12345' }) });
  ok(r.status === 401 || r.status === 400 || r.status === 429, 'login errado é recusado (' + r.status + ')');
  const b = await chromium.launch();
  for (const [nome, vp] of [['computador', { width: 1320, height: 860 }], ['celular', { width: 390, height: 844 }]]) {
    const pg = await (await b.newContext({ viewport: vp })).newPage(); const erros = [];
    pg.on('pageerror', e => erros.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/401|Failed to load resource/.test(m.text())) erros.push(m.text()) });
    await pg.goto(H + '/crm'); await pg.waitForTimeout(2500);
    ok(await pg.locator('#telaLogin').isVisible(), nome + ': tela de login aparece');
    ok(!erros.length, nome + ': nenhum erro de JS' + (erros.length ? ' — ' + erros.join(' | ').slice(0, 300) : ''));
    await pg.screenshot({ path: BAT + '/noar-' + nome + '.png' });
  }
  await b.close();
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK NO AR');
})().catch(e => { console.log('FALHA ' + e.message); process.exitCode = 1 });
