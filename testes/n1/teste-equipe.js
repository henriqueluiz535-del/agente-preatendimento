const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
async function abrir(b, eu) {
  const pg = await (await b.newContext({ viewport: { width: 1320, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message)); pg.on('dialog', d => d.accept());
  const posts = []; const PAD={admin:{comercial:'edita',conversas:'edita',casos:'edita',intimacoes:'edita',agenda:'edita',demandas:'edita',financeiro:'edita'},advogado:{comercial:'edita',conversas:'edita',casos:'edita',intimacoes:'edita',agenda:'edita',demandas:'edita',financeiro:'ve'},estagiario:{comercial:'nao',conversas:'ve',casos:'edita',intimacoes:'edita',agenda:'edita',demandas:'edita',financeiro:'nao'},comercial:{comercial:'edita',conversas:'edita',casos:'ve',intimacoes:'nao',agenda:'edita',demandas:'ve',financeiro:'nao'},financeiro:{comercial:'ve',conversas:'edita',casos:'ve',intimacoes:'nao',agenda:'ve',demandas:'ve',financeiro:'edita'},secretaria:{comercial:'edita',conversas:'edita',casos:'ve',intimacoes:'ve',agenda:'edita',demandas:'edita',financeiro:'nao'}}; eu.padroes=PAD; eu.acessos=eu.acessos||PAD[eu.papel];
  let M = [
    { id: '11111111-1111-4111-8111-000000000001', nome: 'Francisco Mendes', email: 'francisco@x.com', papel: 'admin', acesso_financeiro: 'padrao', ativo: true, voce: true, financeiro: 'edita', acessos: {comercial:'edita',conversas:'edita',casos:'edita',intimacoes:'edita',agenda:'edita',demandas:'edita',financeiro:'edita'} },
    { id: '11111111-1111-4111-8111-000000000002', nome: 'Leo Comercial', email: 'leo@x.com', papel: 'comercial', acesso_financeiro: 'padrao', ativo: true, financeiro: 'nao', telefone: '82999990000' },
    { id: '11111111-1111-4111-8111-000000000003', nome: 'Ana Estagiária', email: 'ana@x.com', papel: 'estagiario', acesso_financeiro: 'padrao', ativo: false, financeiro: 'nao' }];
  await pg.route('**/api/**', r => { const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method(); const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; let o = { ok: true };
    if (m !== 'GET') posts.push([m, u, body]);
    if (u === '/api/crm/eu') o = eu;
    if (u === '/api/crm/equipe' && m === 'GET') o = { membros: M, limite: 20, ativos: 2, admin: eu.admin };
    if (u === '/api/crm/escritorio' && m === 'GET') o = { escritorio: { nome_escritorio: 'Mendes Advocacia', oab_numero: '15754', oab_uf: 'AL', documento: '12345678000199' }, podeEditar: eu.admin };
    if (u === '/api/crm/modulos') o = { modulos: { intimacoes: true }, catalogo: [] };
    if (u === '/api/crm/leads') o = { leads: [] }; if (u === '/api/crm/parcelas') o = { parcelas: [] };
    if (u === '/api/crm/fin/relatorio') o = { hoje: '2026-12-14', temLancamentos: true, mesAMes: [], totais: { entrou: 0, saiu: 0, resultado: 0 }, categoriasDespesa: [], categoriasReceita: [], inadimplencia: { total: 0, parcelas: 0, clientes: 0, taxaMesAtual: 0, lista: [], idade: [] }, fluxo: { semanas: [], atrasadoReceber: 0, atrasadoPagar: 0 } };
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }) });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.14'); localStorage.setItem('crm_nov_visto', '2.7.14'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1000);
  return { pg, erros, posts };
}
(async () => {
  const b = await chromium.launch();
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 };
  // admin
  let { pg, erros, posts } = await abrir(b, { admin: true, financeiro: 'edita', papel: 'admin' });
  ok(await pg.locator('aside .mi[data-v="equipe"]').isVisible() && await pg.locator('aside .mi[data-v="financeiro"]').isVisible(), 'admin vê Equipe e Financeiro');
  await pg.evaluate(() => irPara('equipe')); await pg.waitForTimeout(600);
  ok(await pg.locator('.eqtab tbody tr').count() === 3 && await pg.locator('.eqvagas', { hasText: '2 de 20' }).count() === 1, 'lista e vagas do plano');
  await pg.screenshot({ path: S + '/n1/e1-equipe.png' });
  await pg.locator('button', { hasText: '+ Convidar pessoa' }).click(); await pg.waitForTimeout(400);
  ok(await pg.locator('.drawer').isVisible(), 'convidar abre painel lateral');
  await pg.fill('#mb_nome', 'Maria Secretária'); await pg.fill('#mb_mail', 'maria@x.com'); await pg.fill('#mb_tel', '(82) 99999-1111'); await pg.fill('#mb_senha', 'curta');
  await pg.click('#mb_bt'); await pg.waitForTimeout(200);
  ok((await pg.locator('#mb_err').textContent()).includes('8 caracteres'), 'valida senha curta');
  await pg.fill('#mb_senha', 'senhaforte123'); await pg.selectOption('#mb_papel', 'secretaria'); await pg.waitForTimeout(150);
  ok(await pg.locator('#mb_acc .eqrow').count() === 7, 'quadro com 7 áreas');
  await pg.locator('#mb_acc .eqrow', { hasText: 'Casos e processos' }).locator('button', { hasText: 'Não vê' }).click();
  await pg.locator('#mb_acc .eqrow', { hasText: 'Financeiro' }).locator('button', { hasText: 'Só vê' }).click();
  await pg.screenshot({ path: S + '/n1/e2-convidar.png' });
  await pg.click('#mb_bt'); await pg.waitForTimeout(500);
  const pc = posts.find(p => p[1] === '/api/crm/equipe' && p[0] === 'POST');
  ok(pc && pc[2].papel === 'secretaria' && pc[2].permissoes.financeiro === 've' && pc[2].permissoes.casos === 'nao' && pc[2].permissoes.agenda === 'edita' && pc[2].email === 'maria@x.com', 'POST convite com papel e quadro de acesso (padrão + ajustes)');
  ok(await pg.locator('#ac_tx').isVisible() && (await pg.inputValue('#ac_tx')).includes('maria@x.com') && (await pg.inputValue('#ac_tx')).includes('senhaforte123') && (await pg.inputValue('#ac_tx')).includes('/crm'), 'acesso criado: mensagem pronta com link, e-mail e senha');
  await pg.evaluate(() => { window.__wa = null; window.open = (u) => { window.__wa = u; return null } });
  await pg.locator('button', { hasText: 'Mandar pelo WhatsApp' }).click(); await pg.waitForTimeout(150);
  const wa = await pg.evaluate(() => window.__wa);
  ok(wa && wa.startsWith('https://wa.me/5582999991111?text=') && decodeURIComponent(wa).includes('senhaforte123'), 'botão abre o WhatsApp no número da pessoa');
  await pg.screenshot({ path: S + '/n1/e2b-acesso.png' });
  await pg.evaluate(() => fecharModal());
  // lápis do próprio admin: papel travado
  await pg.locator('.eqtab tbody tr').first().locator('.bico').first().click(); await pg.waitForTimeout(300);
  ok(await pg.locator('#mb_papel').isDisabled() && await pg.locator('#mb_acc button').first().isDisabled(), 'ninguém muda o próprio papel nem acesso');
  await pg.evaluate(() => fecharDrawer());
  // sino
  await pg.locator('.eqtab tbody tr').nth(1).locator('.bico[title^="Mandar"]').click(); await pg.waitForTimeout(300);
  await pg.fill('#av_m', 'Ligar pro cliente João'); await pg.click('#av_b'); await pg.waitForTimeout(300);
  ok(posts.some(p => p[1].endsWith('/avisar') && p[2].mensagem === 'Ligar pro cliente João'), 'sino manda aviso');
  // ⋯ desativar
  await pg.locator('.eqtab tbody tr').nth(1).locator('.bico[title="Mais ações"]').click(); await pg.waitForTimeout(200);
  await pg.screenshot({ path: S + '/n1/e3-menu.png' });
  await pg.locator('#popMb button', { hasText: 'Desativar' }).click(); await pg.waitForTimeout(300);
  ok(posts.some(p => p[0] === 'PATCH' && p[2].ativo === false), '⋯ desativar envia ativo=false');
  // dados do escritório
  await pg.fill('#es_end', 'Rua do Sol, 10, Maceió/AL'); await pg.click('#es_bt'); await pg.waitForTimeout(300);
  ok(posts.some(p => p[1] === '/api/crm/escritorio' && p[2].endereco.includes('Rua do Sol')), 'salva dados do escritório');
  ok(!erros.length, 'admin sem erro de JS: ' + erros.join(' | '));
  // comercial: sem Financeiro, sem Equipe
  ({ pg, erros } = await abrir(b, { admin: false, financeiro: 'nao', papel: 'comercial' }));
  ok(await pg.locator('aside .mi[data-v="financeiro"]').isHidden() && await pg.locator('aside .mi[data-v="equipe"]').isHidden() && await pg.locator('aside .mi[data-v="intimacoes"]').isHidden() && await pg.locator('aside .mi[data-v="casos"]').isVisible(), 'comercial: sem Financeiro, Equipe e Intimações; vê Casos');
  // advogado só consulta
  ({ pg, erros } = await abrir(b, { admin: false, financeiro: 've', papel: 'advogado' }));
  await pg.evaluate(() => irPara('financeiro')); await pg.waitForTimeout(700);
  ok(await pg.locator('#vw-financeiro > .row .btn').first().isHidden(), 'só consulta: sem botão de lançar');
  ok(!erros.length, 'sem erro de JS: ' + erros.join(' | '));
  await b.close();
})().catch(e => { console.error('FALHA', e.message); process.exit(1) });
