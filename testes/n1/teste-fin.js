const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1320, height: 900 } }); const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', e => erros.push(e.message)); pg.on('dialog', d => d.type() === 'prompt' ? d.accept('Peritos') : d.accept());
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); const mes = hoje.slice(0, 7);
  const posts = []; let LANC = [
    { id: 'a1', tipo: 'despesa', descricao: 'Aluguel da sala', contraparte: 'Imobiliária Central', categoria: 'Aluguel', forma: 'boleto', valor: 2000, vencimento: mes + '-05', status: 'pago', pago_em: mes + '-05', recorrente: true, serie_id: 's1' },
    { id: 'a2', tipo: 'despesa', descricao: 'Notebook', contraparte: 'Loja X', categoria: 'Material de escritório', valor: 450, vencimento: mes + '-10', status: 'pendente', parcela_n: 2, parcelas_total: 6, serie_id: 's2' },
    { id: 'a3', tipo: 'despesa', descricao: 'CRM HENRIQUECER', contraparte: 'HENRIQUECER', categoria: 'Sistemas e assinaturas', valor: 297, vencimento: mes + '-28', status: 'pendente' },
  ];
  const meses = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  const REL = { hoje, temLancamentos: true, mesAMes: meses.map((m, i) => ({ mes: m, entrou: [8200, 9400, 7100, 12000, 10300, 6800][i], saiu: [5100, 5300, 6900, 5200, 5600, 2747][i], resultado: 0, aReceber: i === 5 ? 4500 : 0, aPagar: i === 5 ? 747 : 0 })).map(m => ({ ...m, resultado: m.entrou - m.saiu, margem: Math.round((m.entrou-m.saiu)/m.entrou*1000)/10, faturado: m.entrou+800, vencidoAberto: 800, inadPct: Math.round(800/(m.entrou+800)*1000)/10 })).map((m,i,a)=>({ ...m, acumulado: a.slice(0,i+1).reduce((s,x)=>s+x.resultado,0) })),
    totais: { entrou: 53800, saiu: 30847, resultado: 22953, faturado: 58600, vencidoAberto: 4800 }, categoriasDespesa: [{ categoria: 'Salários e pró-labore', valor: 15000 }, { categoria: 'Aluguel', valor: 12000 }, { categoria: 'Impostos e taxas', valor: 2400 }, { categoria: 'Sistemas e assinaturas', valor: 1447 }],
    categoriasReceita: [{ categoria: 'Honorários', valor: 48000 }, { categoria: 'Êxito', valor: 5800 }],
    inadimplencia: { total: 3500, parcelas: 4, clientes: 2, taxaMesAtual: 18.4, totalAberto: 8000, idade: [{faixa:'A vencer',qtd:3,valor:4500},{faixa:'Vencido 1–15 dias',qtd:1,valor:1000},{faixa:'Vencido 16–30 dias',qtd:0,valor:0},{faixa:'Vencido 31–60 dias',qtd:0,valor:0},{faixa:'Vencido há mais de 60 dias',qtd:3,valor:2500}], lista: [{ cliente: 'Maria Souza', lead: 'l1', valor: 2500, qtd: 3, diasAtraso: 72 }, { cliente: 'João Pereira', lead: 'l2', valor: 1000, qtd: 1, diasAtraso: 9 }] },
    fluxo: { atrasadoReceber: 3500, atrasadoPagar: 0, semanas: Array.from({ length: 13 }, (_, i) => ({ de: new Date(Date.parse(hoje) + i * 7 * 864e5).toISOString().slice(0, 10), ate: new Date(Date.parse(hoje) + (i * 7 + 6) * 864e5).toISOString().slice(0, 10), entra: i % 4 === 0 ? 4500 : 1000, sai: i % 4 === 1 ? 2900 : 300, saldo: 1000 * i - 800 })) } };
  const PARC = [{ id: 'p1', lead_id: 'l1', valor: 1000, vencimento: '2026-10-03', status: 'pendente', descricao: 'Honorários 2/6', leads: { nome: 'Maria Souza' } }, { id: 'p2', lead_id: 'l2', valor: 1000, vencimento: hoje, status: 'pendente', descricao: 'Entrada', leads: { nome: 'João Pereira' } }];
  const J = (r, o) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
  await pg.route('**/api/**', async r => {
    const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') posts.push([m, u + url.search, body]);
    if (u === '/api/crm/fin/relatorio') return J(r, REL);
    if (u === '/api/crm/fin/lancamentos' && m === 'GET') return J(r, { lancamentos: LANC.filter(l => l.tipo === url.searchParams.get('tipo')) });
    if (u === '/api/crm/fin/lancamentos' && m === 'POST') { LANC.push({ id: 'n' + LANC.length, status: 'pendente', ...body, recorrente: !!body.recorrente }); return J(r, { ok: true }) }
    if (u.startsWith('/api/crm/fin/lancamentos/') && m === 'PATCH') { const l = LANC.find(x => x.id === u.split('/').pop()); Object.assign(l, body); return J(r, { ok: true }) }
    if (u.startsWith('/api/crm/fin/lancamentos/') && m === 'DELETE') { LANC = LANC.filter(x => x.id !== u.split('/').pop()); return J(r, { ok: true, apagados: 1 }) }
    if (u === '/api/crm/fin/categorias' && m === 'GET') return J(r, { padrao: { despesa: ['Aluguel', 'Salários e pró-labore', 'Impostos e taxas', 'Sistemas e assinaturas', 'Material de escritório', 'Outros'], receita: ['Honorários', 'Êxito', 'Outros'] }, proprias: [] });
    if (u === '/api/crm/fin/categorias' && m === 'POST') return J(r, { categoria: { id: 'c1', tipo: body.tipo, nome: body.nome } });
    if (u === '/api/crm/parcelas') return J(r, { parcelas: PARC });
    if (u === '/api/crm/leads') return J(r, { leads: [{ id: 'l1', nome: 'Maria Souza' }, { id: 'l2', nome: 'João Pereira' }] });
    if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true }, catalogo: [] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.15'); localStorage.setItem('crm_nov_visto', '2.7.15'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(900);
  const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) process.exitCode = 1 };
  await pg.evaluate(() => irPara('financeiro')); await pg.waitForTimeout(900);
  await pg.screenshot({ path: S + '/n1/f1-geral.png' });
  ok(await pg.locator('.fingraf rect').count() === 12 && await pg.locator('.fingraf polyline').count() === 1, 'gráfico com 6 meses × 2 barras + linha do acumulado');
  ok(await pg.locator('.fincat').count() === 4, 'categorias de despesa');
  // despesas
  await pg.locator('.finabas button', { hasText: 'Despesas' }).click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#finConteudo tbody tr').count() === 3, '3 despesas no mês');
  ok(await pg.locator('#finConteudo', { hasText: '↻ todo mês' }).count() === 1 && await pg.locator('#finConteudo', { hasText: '2/6' }).count() === 1, 'selos de recorrente e parcela');
  await pg.screenshot({ path: S + '/n1/f2-despesas.png' });
  // nova despesa recorrente com categoria nova
  await pg.locator('.row .btn', { hasText: '+ Nova despesa' }).click(); await pg.waitForTimeout(300);
  await pg.fill('#fl_desc', 'Contador'); await pg.fill('#fl_val', '1.250,50'); await pg.fill('#fl_quem', 'Escritório Contábil');
  await pg.selectOption('#fl_cat', '__nova'); await pg.waitForTimeout(400);
  ok(await pg.locator('#fl_cat').inputValue() === 'Peritos', 'categoria nova criada e selecionada');
  await pg.selectOption('#fl_forma', 'pix'); await pg.selectOption('#fl_rep', 'mes');
  await pg.screenshot({ path: S + '/n1/f3-modal.png' });
  await pg.click('#fl_bt'); await pg.waitForTimeout(600);
  const pn = posts.find(p => p[1] === '/api/crm/fin/lancamentos' && p[0] === 'POST');
  ok(pn && pn[2].valor === 1250.5 && pn[2].recorrente === true && pn[2].categoria === 'Peritos' && pn[2].forma === 'pix' && pn[2].contraparte === 'Escritório Contábil', 'POST com valor 1250,50, recorrente, categoria, forma e fornecedor');
  // paguei
  await pg.locator('#finConteudo tr', { hasText: 'Notebook' }).locator('button', { hasText: 'Paguei' }).click(); await pg.waitForTimeout(500);
  ok(posts.some(p => p[0] === 'PATCH' && p[2].status === 'pago'), 'baixa (Paguei) envia PATCH pago');
  // excluir parcelado → modal de escopo
  await pg.locator('#finConteudo tr', { hasText: 'Notebook' }).locator('button.fx').click(); await pg.waitForTimeout(300);
  ok(await pg.locator('.modal button', { hasText: 'Este e os próximos' }).count() === 1, 'excluir parcelado pergunta o escopo');
  await pg.locator('.modal button', { hasText: 'Este e os próximos' }).click(); await pg.waitForTimeout(500);
  ok(posts.some(p => p[0] === 'DELETE' && p[1].includes('escopo=futuras')), 'DELETE com escopo=futuras');
  // filtro atrasadas + mês
  await pg.locator('.finmes button').first().click(); await pg.waitForTimeout(500);
  ok((await pg.locator('.finmes b').textContent()).length > 3, 'navega mês anterior');
  // resultado
  await pg.locator('.finabas button', { hasText: 'Resultado (DRE)' }).click(); await pg.waitForTimeout(600);
  await pg.selectOption('#finConteudo select >> nth=1', 'melhor'); await pg.waitForTimeout(300);
  ok((await pg.locator('#finConteudo tbody tr').first().textContent()).includes('out/26'), 'ordenar melhor mês primeiro (out/26)');
  await pg.screenshot({ path: S + '/n1/f4-resultado.png' });
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.locator('button', { hasText: 'Exportar planilha' }).click()]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  ok(dl.suggestedFilename().endsWith('.csv') && csv.includes('Mês;Entrou;Saiu') && csv.includes('8200,00') && csv.includes('Acumulado'), 'CSV com ; vírgula decimal, margem e acumulado');
  ok(await pg.locator('#finConteudo th', { hasText: 'Margem' }).count() === 1 && await pg.locator('#finConteudo', { hasText: 'Resultado do período' }).count() === 1, 'resultado com margem, acumulado e KPIs do período');
  // fluxo
  await pg.locator('.finabas button', { hasText: 'Fluxo de caixa (DFC)' }).click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#finConteudo tbody tr').count() === 14, 'fluxo com vencido em aberto + 13 semanas');
  await pg.screenshot({ path: S + '/n1/f5-fluxo.png' });
  // inadimplência + cobrar + ver parcelas
  await pg.locator('.finabas button', { hasText: 'Inadimplência' }).click(); await pg.waitForTimeout(600);
  await pg.screenshot({ path: S + '/n1/f6-inad.png', fullPage: true });
  ok(await pg.locator('#finConteudo', { hasText: 'Quanto tempo está vencido' }).count() === 1 && await pg.locator('#finConteudo', { hasText: 'Inadimplência por mês' }).count() === 1, 'idade do vencido e inadimplência por mês');
  await pg.locator('#finConteudo tr', { hasText: 'Maria' }).locator('button', { hasText: 'Cobrar' }).click(); await pg.waitForTimeout(400);
  ok(await pg.locator('.modal').count() === 1, 'Cobrar abre a mensagem de cobrança');
  await pg.evaluate(() => fecharModal());
  await pg.locator('#finConteudo tr', { hasText: 'Maria' }).locator('button', { hasText: 'Ver parcelas' }).click(); await pg.waitForTimeout(500);
  ok(await pg.locator('#finConteudo tbody tr').count() === 1 && await pg.locator('#finConteudo', { hasText: 'mostrar todos' }).count() === 1, 'Ver parcelas filtra o cliente');
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.locator('.finabas button', { hasText: 'Visão geral' }).click(); await pg.waitForTimeout(700);
  await pg.screenshot({ path: S + '/n1/f7-mobile.png' });
  ok(await pg.evaluate(() => document.documentElement.scrollWidth) <= 392, 'celular sem rolagem lateral');
  ok(!erros.length, 'sem erro de JS: ' + erros.join(' | '));
  await b.close();
})().catch(e => { console.error('FALHA', e.message); process.exit(1) });
