// Teste de uso: o caso do Francisco (passa pro João, João comenta, marca feita, Francisco confere)
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const F = '11111111-1111-4111-8111-00000000000f', J = '11111111-1111-4111-8111-00000000000a', FA = '11111111-1111-4111-8111-00000000000b';
const G1 = '22222222-2222-4222-8222-000000000001';
const LEADS = [
  { id: 'l1', nome: 'Saulo Pereira', notas: 'Empresa Onix — superendividamento', conversations: { contato: '5582988887777', nome_contato: 'Saulo' }, crm_casos: { numero_processo: '0701234-55.2025.8.02.0001' } },
  { id: 'l2', nome: 'Maria Souza', conversations: { contato: '5582911112222' } }];
function dems() { return [
  { id: 'd1', titulo: 'Cumprimento de sentença — Saulo', status: 'feita', prazo: '2026-01-20', criado_por: F, criado_por_nome: 'Francisco Mendes', envolvidos: [J], responsavel: 'João', visibilidade: 'envolvidos', lead_id: 'l1', leads: { nome: 'Saulo Pereira' }, created_at: '2026-01-10T13:00:00Z', feita_em: '2026-01-30T15:00:00Z', feita_por_nome: 'João Lima' },
  { id: 'd2', titulo: 'Manifestação em 5 dias', status: 'em_andamento', prazo: '2026-12-10', criado_por: F, criado_por_nome: 'Francisco Mendes', envolvidos: [J], responsavel: 'João', visibilidade: 'envolvidos', created_at: '2026-12-05T13:00:00Z' },
  { id: 'd3', titulo: 'Tarefa antiga', status: 'a_fazer', responsavel: 'Leo', created_at: '2026-11-01T13:00:00Z' }]; }
const HIST = { d3: true, demanda: dems()[0], eventos: [
  { created_at: '2026-01-10T13:00:00Z', tipo: 'criada', autor_nome: 'Francisco Mendes', texto: 'Criou e passou pra João · prazo 20/01 · a partir de uma intimação' },
  { created_at: '2026-01-30T15:00:00Z', tipo: 'feita', autor_nome: 'João Lima', texto: 'Marcou como feita (prazo era 20/01)' }],
  comentarios: [
  { id: 'c1', created_at: '2026-01-15T12:00:00Z', autor: 'João Lima', autor_id: J, texto: 'Não achei pelo nome Onix, achei por Saulo. É esse contato mesmo?' },
  { id: 'c2', created_at: '2026-01-19T12:00:00Z', autor: 'Francisco Mendes', autor_id: F, texto: 'Sim, pode dar prosseguimento.' }] };
async function abrir(b, quem, vp) {
  const pg = await (await b.newContext({ viewport: vp || { width: 1320, height: 900 } })).newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message)); pg.on('dialog', d => d.accept('Faltou o cálculo atualizado'));
  const posts = [];
  const eu = quem === 'F' ? { id: F, admin: true, papel: 'admin', financeiro: 'edita' } : { id: J, admin: false, papel: 'advogado', financeiro: 've', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita', financeiro: 've' } };
  await pg.route('**/api/**', r => { const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method(); const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; let o = { ok: true };
    if (m !== 'GET') posts.push([m, u, body]);
    if (u === '/api/crm/eu') o = eu;
    if (u === '/api/crm/time') o = { membros: [{ id: F, nome: 'Francisco Mendes' }, { id: J, nome: 'João Lima' }, { id: FA, nome: 'Fábia Rocha' }], eu: eu.id, d3: true, admin: eu.admin };
    if (u === '/api/crm/grupos' && m === 'GET') o = { grupos: [{ id: G1, nome: 'Superendividamento', membros: [J, FA] }] };
    if (u === '/api/crm/demandas' && m === 'GET') o = { demandas: dems(), d3: true, eu: eu.id, admin: eu.admin };
    if (u === '/api/crm/demandas/d1/historico') o = HIST;
    if (u === '/api/crm/demandas/d2/historico') o = { d3: true, demanda: dems()[1], eventos: [], comentarios: [] };
    if (u.startsWith('/api/crm/demandas/') && m === 'PATCH') o = { ok: true, status: quem === 'J' && body.status === 'concluida' ? 'feita' : body.status };
    if (u === '/api/crm/leads') o = { leads: LEADS };
    if (u === '/api/crm/modulos') o = { modulos: { intimacoes: true }, catalogo: [] };
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }) });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(900);
  await pg.evaluate(() => irPara('demandas')); await pg.waitForTimeout(700);
  return { pg, erros, posts };
}
(async () => {
  const b = await chromium.launch();
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1 };
  // ===== Francisco (quem passou)
  let { pg, erros, posts } = await abrir(b, 'F');
  const colConf = pg.locator('.kb .col[data-st="conferir"]');
  ok(await colConf.count() === 1 && await colConf.locator('.leadc', { hasText: 'Cumprimento de sentença' }).count() === 1, 'Francisco: feita do João aparece em "Para conferir"');
  ok(await pg.locator('.chip', { hasText: '1 pra você conferir' }).count() === 1, 'Francisco: aviso "1 pra você conferir"');
  ok(await pg.locator('.lockb').count() >= 1, 'cadeado nas demandas só dos envolvidos');
  await pg.screenshot({ path: S + '/n1/dm1-quadro-francisco.png' });
  await colConf.locator('.leadc').first().click(); await pg.waitForTimeout(700);
  ok(await pg.locator('button', { hasText: 'Conferir e encerrar' }).count() === 1 && await pg.locator('button', { hasText: 'Devolver' }).count() === 1, 'Francisco: botões Conferir e encerrar + Devolver');
  const hist = await pg.locator('#dHist').innerText();
  const ordem = ['Criou e passou pra João', 'Não achei pelo nome Onix', 'Sim, pode dar prosseguimento', 'Prazo venceu (20/01)', 'Marcou como feita'].map(t => hist.indexOf(t));
  ok(ordem.every(i => i > -1) && ordem.every((v, i) => i === 0 || v > ordem[i - 1]), 'histórico na ordem: passou 10/01 → João pergunta 15/01 → Francisco responde 19/01 → prazo venceu 20/01 → feita 30/01');
  ok(hist.includes('Feita 10 dias depois do prazo'), 'histórico mostra "Feita 10 dias depois do prazo"');
  ok(await pg.locator('#d_pq .pq.on', { hasText: 'João' }).count() === 1, 'Pra quem: João marcado');
  await pg.screenshot({ path: S + '/n1/dm2-historico.png' });
  await pg.fill('#cmtTxt', '@João ficou bom'); await pg.click('.cmtform button:not(.cmtclip)'); await pg.waitForTimeout(300);
  ok(posts.some(p => p[1] === '/api/crm/comentarios' && p[2].demanda_id === 'd1' && p[2].texto === '@João ficou bom'), 'comentário na demanda');
  await pg.locator('button', { hasText: 'Devolver' }).click(); await pg.waitForTimeout(300);
  ok(posts.some(p => p[0] === 'PATCH' && p[1] === '/api/crm/demandas/d1' && p[2].status === 'em_andamento' && p[2].motivo === 'Faltou o cálculo atualizado'), 'Devolver manda o recado');
  await pg.waitForTimeout(500);
  await pg.locator('.kb .col[data-st="conferir"] .leadc').first().click(); await pg.waitForTimeout(500);
  await pg.locator('button', { hasText: 'Conferir e encerrar' }).click(); await pg.waitForTimeout(300);
  ok(posts.some(p => p[0] === 'PATCH' && p[1] === '/api/crm/demandas/d1' && p[2].status === 'concluida'), 'Conferir e encerrar');
  await pg.waitForTimeout(500);
  // nova demanda: pra quem + grupo + busca do cliente
  await pg.locator('button', { hasText: '+ Nova demanda' }).click(); await pg.waitForTimeout(400);
  await pg.fill('#d_tit', 'Cumprimento de sentença nos termos combinados');
  ok(await pg.inputValue('#d_vis') === 'envolvidos', 'nova demanda já vem "Só quem está nela"');
  await pg.locator('#d_pq .pq', { hasText: 'João' }).click();
  await pg.fill('#d_leadq', 'onix'); await pg.waitForTimeout(150);
  ok(await pg.locator('#d_leadr button', { hasText: 'Saulo Pereira' }).count() === 1, 'busca "onix" acha o Saulo (pela observação)');
  await pg.fill('#d_leadq', '0701234'); await pg.waitForTimeout(150);
  ok(await pg.locator('#d_leadr button', { hasText: 'Saulo Pereira' }).count() === 1, 'busca pelo nº do processo acha o Saulo');
  await pg.fill('#d_leadq', '88887777'); await pg.waitForTimeout(150);
  ok(await pg.locator('#d_leadr button', { hasText: 'Saulo Pereira' }).count() === 1, 'busca pelo telefone acha o Saulo');
  await pg.locator('#d_leadr button', { hasText: 'Saulo Pereira' }).click();
  await pg.screenshot({ path: S + '/n1/dm3-nova.png' });
  await pg.locator('button', { hasText: 'Criar demanda' }).click(); await pg.waitForTimeout(300);
  const pc = posts.find(p => p[0] === 'POST' && p[1] === '/api/crm/demandas');
  ok(pc && pc[2].envolvidos.length === 1 && pc[2].envolvidos[0] === J && pc[2].visibilidade === 'envolvidos' && pc[2].lead_id === 'l1' && !pc[2].responsavel, 'POST: pra João, só envolvidos, cliente Saulo');
  await pg.waitForTimeout(400);
  await pg.locator('button', { hasText: '+ Nova demanda' }).click(); await pg.waitForTimeout(300);
  await pg.fill('#d_tit', 'Revisar superendividamento'); await pg.selectOption('#d_grp', G1); await pg.waitForTimeout(100);
  ok(await pg.locator('#d_pq .pq.on').count() === 2, 'grupo marca João e Fábia');
  await pg.locator('button', { hasText: 'Criar demanda' }).click(); await pg.waitForTimeout(300);
  ok(posts.some(p => p[0] === 'POST' && p[1] === '/api/crm/demandas' && p[2].grupo_id === G1), 'POST com grupo');
  await pg.waitForTimeout(400);
  await pg.locator('button', { hasText: 'Grupos' }).click(); await pg.waitForTimeout(300);
  ok(await pg.locator('.grrow', { hasText: 'Superendividamento' }).count() === 1, 'tela de grupos lista o grupo');
  await pg.fill('#gr_nome', 'Previdenciário'); await pg.locator('#gr_pq .pq', { hasText: 'Fábia' }).click();
  await pg.locator('button', { hasText: 'Criar grupo' }).click(); await pg.waitForTimeout(300);
  ok(posts.some(p => p[0] === 'POST' && p[1] === '/api/crm/grupos' && p[2].nome === 'Previdenciário' && p[2].membros[0] === FA), 'criar grupo');
  await pg.waitForTimeout(300);
  await pg.locator('.grrow', { hasText: 'Superendividamento' }).locator('.bico[title="Editar grupo"]').click(); await pg.waitForTimeout(150);
  ok(await pg.inputValue('#gr_nome') === 'Superendividamento' && await pg.locator('#gr_pq .pq.on').count() === 2, 'lápis carrega o grupo pra editar');
  await pg.locator('#gr_pq .pq', { hasText: 'Francisco' }).click(); await pg.locator('#gr_bt').click(); await pg.waitForTimeout(300);
  ok(posts.some(p => p[0] === 'PATCH' && p[1] === '/api/crm/grupos/' + G1 && p[2].membros.length === 3), 'editar grupo salva (PATCH)');
  ok(!erros.length, 'Francisco sem erro de JS: ' + erros.join(' | '));
  // ===== João (quem recebeu)
  ({ pg, erros, posts } = await abrir(b, 'J'));
  ok(await pg.locator('.kb .col[data-st="conferir"]').count() === 0, 'João: não tem coluna "Para conferir"');
  ok(await pg.locator('.kb .col[data-st="concluida"] .leadc', { hasText: 'Cumprimento de sentença' }).count() === 1 && await pg.locator('.prib.ag').count() === 1, 'João: a feita saiu do quadro dele (Concluídas, aguardando conferência)');
  ok(await pg.locator('.leadc', { hasText: 'Manifestação' }).locator('.deb', { hasText: 'de Francisco' }).count() === 1, 'João vê "de Francisco" no cartão');
  await pg.screenshot({ path: S + '/n1/dm4-quadro-joao.png' });
  await pg.locator('.leadc', { hasText: 'Manifestação' }).click(); await pg.waitForTimeout(500);
  ok(await pg.locator('button', { hasText: 'Marcar como feita' }).count() === 1 && await pg.locator('.modal button', { hasText: 'Excluir' }).count() === 0, 'João: "Marcar como feita" e sem Excluir');
  ok(await pg.locator('.pqro', { hasText: 'só quem está nela vê' }).count() === 1 && await pg.locator('#d_pq').count() === 0 && await pg.locator('#d_vis').count() === 0, 'João não consegue mudar pra quem vai nem quem vê (só leitura)');
  await pg.locator('.modal button', { hasText: 'Salvar' }).click(); await pg.waitForTimeout(300);
  const pj = posts.find(p => p[0] === 'PATCH' && p[1] === '/api/crm/demandas/d2' && p[2].titulo);
  ok(pj && pj[2].envolvidos === undefined && pj[2].visibilidade === undefined, 'Salvar do João não manda envolvidos nem visibilidade');
  await pg.waitForTimeout(400); await pg.locator('.leadc', { hasText: 'Manifestação' }).click(); await pg.waitForTimeout(500);
  await pg.locator('button', { hasText: 'Marcar como feita' }).click(); await pg.waitForTimeout(300);
  ok(posts.some(p => p[0] === 'PATCH' && p[1] === '/api/crm/demandas/d2' && p[2].status === 'concluida') && (await pg.locator('#toasts, .toast, body').first().innerText()).includes('conferir'), 'João marca feita e o aviso diz que foi pra conferência');
  await pg.waitForTimeout(500);
  await pg.locator('.leadc', { hasText: 'Cumprimento de sentença' }).click(); await pg.waitForTimeout(500);
  ok(await pg.locator('.modal', { hasText: 'Aguardando Francisco conferir' }).count() === 1, 'João vê "Aguardando Francisco conferir"');
  ok(!erros.length, 'João sem erro de JS: ' + erros.join(' | '));
  // celular
  ({ pg, erros } = await abrir(b, 'F', { width: 390, height: 844 }));
  await pg.locator('.leadc', { hasText: 'Cumprimento de sentença' }).first().click(); await pg.waitForTimeout(600);
  const larg = await pg.evaluate(() => document.documentElement.scrollWidth);
  await pg.screenshot({ path: S + '/n1/dm5-celular.png' });
  ok(larg <= 392, 'celular sem rolagem pro lado (' + larg + ')');
  ok(!erros.length, 'celular sem erro de JS: ' + erros.join(' | '));
  await b.close();
})().catch(e => { console.log('FALHA ' + e.message); process.exitCode = 1 });
