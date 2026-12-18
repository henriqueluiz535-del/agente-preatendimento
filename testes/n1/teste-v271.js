// 2.7.1: menu lateral em tela baixa, painel do escritório
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const F = '11111111-1111-4111-8111-00000000000f', J = '11111111-1111-4111-8111-00000000000a';
const dia = n => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
async function abrir(b, vp, eu) {
  const pg = await (await b.newContext({ viewport: vp })).newPage(); const erros = []; pg.on('pageerror', e => erros.push(e.message));
  const posts = []; pg.posts = posts;
  await pg.route('**/api/**', r => { const u = new URL(r.request().url()).pathname; let o = { ok: true }; if (r.request().method() !== 'GET') { let bd = null; try { bd = JSON.parse(r.request().postData()) } catch (e) {} posts.push([r.request().method(), u, bd]); }
    if (u === '/api/crm/time') o = { membros: [{ id: F, nome: 'Francisco Mendes', tel: true }, { id: J, nome: 'João Lima', tel: true }, { id: 'fa', nome: 'Fábia Rocha', tel: false }], eu: F, d3: true, admin: true };
    if (u === '/api/crm/perfil' && r.request().method() === 'GET') o = { nome: 'Francisco Mendes', email: 'f@x.com', foto: null, telefone: '82911110000' };
    if (u.endsWith('/grupo')) o = { ok: true, grupo: 'Caso', semWhats: [] };
    if (u === '/api/crm/eu') o = eu;
    if (u === '/api/crm/dashboard') o = { kpis: { leads_novos: 14, em_triagem: 8, reunioes_agendadas: 2, reunioes_realizadas: 1, fechadas: 1, tempo_medio_min: 14 }, serie: [{ dia: dia(-1), total: 5 }, { dia: dia(0), total: 1 }], reunioes_semana: [], honorarios: { iniciais: 0, a_receber: 0, estimativa_finais: 0, contratos: 0 }, origens: {} };
    if (u === '/api/crm/demandas') o = { d3: true, eu: eu.id, admin: eu.admin, demandas: [
      { id: 'a', titulo: 'atrasada', status: 'a_fazer', prazo: dia(-2), criado_por: F, envolvidos: [J] }, { id: 'b', titulo: 'perto', status: 'em_andamento', prazo: dia(2), criado_por: F, envolvidos: [J] },
      { id: 'c', titulo: 'longe', status: 'a_fazer', prazo: dia(20), criado_por: F, envolvidos: [J] }, { id: 'd', titulo: 'sem prazo', status: 'a_fazer', criado_por: F, envolvidos: [J] },
      { id: 'e', titulo: 'conferir', status: 'feita', prazo: dia(-1), criado_por: F, envolvidos: [J] }, { id: 'f', titulo: 'ok', status: 'concluida', prazo: dia(-5), criado_por: F, envolvidos: [J] }] };
    if (u === '/api/crm/intimacoes') o = { config: { oab: '1', uf: 'AL' }, intimacoes: [], total: 0, naoLidas: 3, naoTratadas: 7, temTratamento: true };
    if (u === '/api/crm/modulos') o = { modulos: { intimacoes: true }, catalogo: [] };
    if (u === '/api/crm/leads') o = { leads: [] };
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }) });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_nome', 'Francisco Mendes'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1500);
  return { pg, erros };
}
(async () => {
  const b = await chromium.launch(); const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 };
  const adm = { id: F, admin: true, papel: 'admin', financeiro: 'edita' };
  for (const [w, h] of [[1366, 768], [1600, 870], [1280, 640], [1280, 520]]) {
    const { pg, erros } = await abrir(b, { width: w, height: h }, adm);
    const r = await pg.evaluate(() => { const f = document.querySelector('aside .rodape').getBoundingClientRect(); const a = document.querySelector('aside'); const mi = [...document.querySelectorAll('aside .mi')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect().height); return { topo: f.top, fim: f.bottom, vh: innerHeight, rola: a.scrollHeight > a.clientHeight + 1, alt: Math.round(mi[0]) } });
    ok(r.fim <= r.vh + 1 && r.topo > 0, w + 'x' + h + ': perfil visível no pé do menu (fim ' + Math.round(r.fim) + ' de ' + r.vh + (r.rola ? ', menu rola' : ', sem rolagem') + ', item ' + r.alt + 'px)');
    if (h === 768) { ok(!r.rola, '1366x768: cabe tudo sem rolar o menu'); await pg.screenshot({ path: S + '/n1/v271-menu-768.png' }); }
    if (h === 520) { await pg.evaluate(() => { document.querySelector('aside').scrollTop = 9999 }); await pg.waitForTimeout(100); ok(await pg.locator('aside .mi[data-v="novidades"]').isVisible(), '1280x520: rolando o menu chega no último item'); }
    ok(!erros.length, w + 'x' + h + ' sem erro de JS: ' + erros.join(' | '));
    await pg.context().close();
  }
  // barra recolhida: o botão de recolher não muda de altura
  { const { pg, erros } = await abrir(b, { width: 1366, height: 768 }, adm);
    const ys = () => pg.evaluate(() => ({ rec: Math.round(document.querySelector('aside .mrecolhe').getBoundingClientRect().top), fin: Math.round(document.querySelector('aside .mi[data-v="financeiro"]').getBoundingClientRect().top), w: Math.round(document.querySelector('aside').getBoundingClientRect().width) }));
    await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(300); const a1 = await ys(); await pg.locator('aside .mrecolhe').click(); await pg.waitForTimeout(350); const a2 = await ys();
    ok(a2.w < 80 && Math.abs(a1.rec - a2.rec) <= 1 && Math.abs(a1.fin - a2.fin) <= 1, 'recolher a barra não mexe na altura dos itens (botão em ' + a1.rec + ' → ' + a2.rec + ')');
    await pg.screenshot({ path: S + '/n1/v272-recolhida.png' });
    await pg.locator('aside .mrecolhe').click(); await pg.waitForTimeout(350); const a3 = await ys();
    ok(a3.w > 200 && a3.rec === a1.rec, 'clicar de novo abre, no mesmo lugar');
    await pg.hover('#bugBt'); await pg.waitForTimeout(150);
    const tip = await pg.evaluate(() => { const c = getComputedStyle(document.getElementById('bugBt'), '::after'); return c.content + '|' + c.display });
    ok(tip.includes('Reportar problema') && !tip.includes('none'), 'passar o mouse no inseto mostra "Reportar problema" na hora');
    await pg.screenshot({ path: S + '/n1/v272-dica.png', clip: { x: 1000, y: 0, width: 366, height: 110 } });
    await pg.mouse.move(600, 400);
    // engrenagem inteira dentro do menu, com folga
    const g = await pg.evaluate(() => { const r = document.querySelector('aside .pfgear').getBoundingClientRect(); const a = document.querySelector('aside').getBoundingClientRect(); return { folga: Math.round(a.right - r.right), vis: r.width > 0 } });
    ok(g.vis && g.folga >= 12, 'engrenagem do perfil inteira, com ' + g.folga + 'px de folga da borda');
    // quadro de demandas vazio com corpo
    await pg.route('**/api/crm/demandas', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ demandas: [], d3: true, eu: F, admin: true }) }));
    await pg.evaluate(() => irPara('demandas')); await pg.waitForTimeout(700);
    const hs = await pg.evaluate(() => [...document.querySelectorAll('#vw-demandas .kb .col')].map(c => Math.round(c.getBoundingClientRect().height)));
    ok(hs.length === 3 && hs.every(h => h >= 300) && await pg.locator('#vw-demandas .colvz').count() === 3, 'quadro vazio: 3 colunas com corpo (' + hs.join(', ') + 'px) e dica do que vai ali');
    await pg.screenshot({ path: S + '/n1/v272-demandas-vazio.png' });
    ok(!erros.length, 'ajustes sem erro de JS: ' + erros.join(' | '));
    await pg.context().close(); }
  // grupo do caso: marcar colaboradores
  { const { pg, erros } = await abrir(b, { width: 1366, height: 768 }, adm);
    await pg.evaluate(() => { LEADS = [{ id: 'l1', nome: 'Saulo Pereira', conversations: { contato: '5582988887777' } }]; modalGrupo('l1') }); await pg.waitForTimeout(300);
    ok(await pg.locator('#gp_pq .pq').count() === 3 && await pg.locator('#gp_pq .pq.off', { hasText: 'Fábia' }).count() === 1, 'grupo do caso mostra a equipe; quem não tem WhatsApp aparece apagado');
    await pg.locator('#gp_pq .pq', { hasText: 'João' }).click(); await pg.locator('#gp_pq .pq.off').click(); await pg.waitForTimeout(200);
    ok(await pg.locator('#gp_pq .pq.on').count() === 1, 'só o João fica marcado (Fábia sem WhatsApp não marca)');
    await pg.screenshot({ path: S + '/n1/v273-grupo.png' });
    await pg.click('#gp_bt'); await pg.waitForTimeout(400);
    const pgp = pg.posts.find(p => p[1].endsWith('/grupo'));
    ok(pgp && pgp[2].membros.length === 1 && pgp[2].membros[0] === J && JSON.stringify(pgp[2]).indexOf('telefone') === -1, 'POST do grupo manda só o id do João (o número fica no servidor)');
    await pg.waitForTimeout(1300);
    // perfil: WhatsApp próprio
    await pg.evaluate(() => modalPerfil()); await pg.waitForTimeout(500);
    ok(await pg.inputValue('#pf_tel') === '82911110000', 'Meu perfil carrega o WhatsApp cadastrado');
    await pg.fill('#pf_tel', '(82) 98888-7777'); await pg.locator('.modal button', { hasText: 'Salvar' }).click(); await pg.waitForTimeout(400);
    ok(pg.posts.some(p => p[0] === 'PATCH' && p[1] === '/api/crm/perfil' && p[2].telefone === '(82) 98888-7777'), 'salvar o perfil manda o WhatsApp novo');
    ok(!erros.length, 'grupo e perfil sem erro de JS: ' + erros.join(' | '));
    await pg.context().close(); }
  // nome comprido não empurra a engrenagem pra fora
  { const pg = await (await b.newContext({ viewport: { width: 1366, height: 700 } })).newPage();
    await pg.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(new URL(r.request().url()).pathname === '/api/crm/eu' ? { admin: true, papel: 'admin' } : { ok: true }) }));
    await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_nome', 'HENRIQUECER Assessoria Digital'); localStorage.setItem('crm_esc', 'HENRIQUECER Assessoria Digital para Advogados'); });
    await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
    const g = await pg.evaluate(() => { const r = document.querySelector('aside .pfgear').getBoundingClientRect(); const a = document.querySelector('aside').getBoundingClientRect(); return Math.round(a.right - r.right) });
    ok(g >= 12, 'nome comprido: engrenagem inteira, com ' + g + 'px de folga');
    await pg.context().close(); }
  // painel do escritório (admin)
  let { pg, erros } = await abrir(b, { width: 1366, height: 768 }, adm);
  const txt = async l => (await pg.locator('#opBox .kpi', { hasText: l }).locator('.n').textContent()).trim();
  ok(await pg.locator('.pnlsec', { hasText: 'Comercial' }).count() === 1 && await pg.locator('.pnlsec', { hasText: 'Escritório' }).count() === 1, 'painel separa Comercial e Escritório');
  ok(await txt('Demandas abertas') === '5' && await txt('Atrasadas') === '1' && await txt('Vencem em 3 dias') === '1' && await txt('Em dia') === '3' && await txt('Pra você conferir') === '1' && await txt('Intimações sem destino') === '7', 'números do escritório: 5 abertas, 1 atrasada, 1 vence em 3 dias, 3 em dia, 1 pra conferir, 7 intimações');
  await pg.screenshot({ path: S + '/n1/v271-painel.png', fullPage: true });
  await pg.locator('#opBox .kpi', { hasText: 'Atrasadas' }).click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#vw-demandas').isVisible() && await pg.locator('#vw-demandas .col[data-dia="atrasadas"]').count() === 1, 'clicar em Atrasadas abre Demandas na visão por dia');
  ok(!erros.length, 'painel sem erro de JS: ' + erros.join(' | '));
  // quem não vê demandas nem intimações não vê a linha
  ({ pg, erros } = await abrir(b, { width: 1366, height: 768 }, { id: J, admin: false, papel: 'comercial', financeiro: 'nao', acessos: { comercial: 'edita', conversas: 'edita', casos: 've', intimacoes: 'nao', agenda: 'edita', demandas: 'nao', financeiro: 'nao' } }));
  ok(await pg.locator('#opBox .kpi').count() === 0, 'sem acesso a Demandas e Intimações: linha do Escritório não aparece');
  // celular
  ({ pg, erros } = await abrir(b, { width: 390, height: 844 }, adm));
  ok(await pg.evaluate(() => document.documentElement.scrollWidth) <= 392 && await pg.locator('#opBox .kpi').count() === 6, 'celular: linha do Escritório cabe sem rolagem lateral');
  await pg.screenshot({ path: S + '/n1/v271-painel-cel.png', fullPage: true });
  await b.close();
})().catch(e => { console.log('FALHA ' + e.message); process.exitCode = 1 });
