// Lançar honorários: valor total, entrada e "em quantas vezes" — o sistema calcula a parcela
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) process.exitCode = 1 };
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, falhaNa2: false }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [], seq: 0 };
  pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => d.accept());
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method(); const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: true, papel: 'admin', financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita', financeiro: 'edita' } });
    if (u === '/api/crm/leads') return J(r, { leads: [{ id: 'l1', nome: 'Maria Souza', etapa: 'fechado' }, { id: 'l2', nome: 'João Pereira', etapa: 'qualificado' }] });
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/origens') return J(r, { origens: ['anúncio', 'indicação'] });
    if (u === '/api/crm/parcelas' && m === 'GET') return J(r, { parcelas: [] });
    if (u === '/api/crm/parcelas' && m === 'POST') { if (o.falhaNa2 && st.posts.filter(p => p[1] === u).length === 2) return J(r, { error: 'vencimento inválido' }, 400); return J(r, { ok: true, parcelas: Array.from({ length: body.repetir || 1 }, () => ({ id: 'n' + (++st.seq) })) }); }
    if (u === '/api/crm/fechamentos') return J(r, { fechamentos: [] });
    if (u === '/api/crm/fin/relatorio') return J(r, { hoje: '2026-12-18', temLancamentos: false, mesAMes: [], totais: {}, categoriasDespesa: [], categoriasReceita: [], inadimplencia: { total: 0, parcelas: 0, clientes: 0, idade: [], lista: [] }, fluxo: { semanas: [] } });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.15'); localStorage.setItem('crm_nov_visto', '2.7.15'); localStorage.setItem('crm_token', 't'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { irPara('financeiro') }); await pg.waitForTimeout(900);
  await pg.evaluate(() => modalParcela()); await pg.waitForTimeout(400);
  return { pg, st, ctx };
}
const res = (pg) => pg.locator('#pc_res').innerText();
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
(async () => {
  const b = await chromium.launch();
  let { pg, st, ctx } = await abrir(b);
  // opções de vezes sem pular
  const ops = await pg.locator('#pc_rep option').evaluateAll(o => o.map(x => x.value));
  ok([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every(n => ops.includes(String(n))) && ops.includes('24') && ops.includes('36'), 'em quantas vezes: de 1 a 24 sem pular nenhuma (tem 7, 9 e 11), e 30, 36 e 48', ops);
  // 7.000 em 2x → 3.500
  await pg.fill('#pc_total', '7000'); await pg.selectOption('#pc_rep', '2'); await pg.waitForTimeout(150);
  ok(await pg.locator('#pc_valor').inputValue() === '3500.00' && /2x de R\$\s?3\.500,00/.test(await res(pg)), 'R$ 7.000 em 2x: o sistema já mostra 2x de R$ 3.500,00', [await pg.locator('#pc_valor').inputValue(), await res(pg)]);
  // entrada de 2.000 + 6x de 500
  await pg.fill('#pc_total', '5000'); await pg.fill('#pc_ent', '2000'); await pg.selectOption('#pc_rep', '6'); await pg.waitForTimeout(150);
  let t = await res(pg);
  ok(await pg.locator('#pc_valor').inputValue() === '500.00' && /Entrada de R\$\s?2\.000,00 \+ 6x de R\$\s?500,00/.test(t) && /1ª em \d\d\/\d\d\/\d{4} · última em/.test(t) && /Total lançado: R\$\s?5\.000,00/.test(t), 'R$ 5.000 com entrada de R$ 2.000 em 6x: entrada + 6x de R$ 500,00, com as datas e o total', t);
  ok(await pg.locator('#pc_entpg_l').isVisible(), 'com entrada, aparece a opção "a entrada já foi recebida"');
  await pg.screenshot({ path: S + '/fh/parc-1-entrada.png' });
  await pg.selectOption('#pc_lead', 'l1'); await pg.fill('#pc_desc', 'Honorários'); await pg.locator('#pc_entpg').check();
  await pg.click('#pc_bt'); await pg.waitForTimeout(800);
  const P = st.posts.filter(p => p[1] === '/api/crm/parcelas');
  ok(P.length === 2 && P[0][2].valor === 2000 && P[0][2].repetir === 1 && P[0][2].status === 'pago' && /Entrada/.test(P[0][2].descricao) && P[0][2].lead_id === 'l1', 'salvar: a entrada vai como uma parcela à parte, já recebida', P[0]);
  ok(P[1][2].valor === 500 && P[1][2].repetir === 6 && P[1][2].status === undefined && P[1][2].lead_id === 'l1', 'e as 6 parcelas de R$ 500 em seguida', P[1]);
  ok(await pg.locator('#modal .modal').count() === 0 && st.erros.length === 0, 'janela fecha depois de salvar, sem erro', st.erros); await ctx.close();

  // arredondamento, entrada maior que o total, só entrada, só valor da parcela
  ({ pg, st, ctx } = await abrir(b));
  await pg.fill('#pc_total', '1000'); await pg.selectOption('#pc_rep', '3'); await pg.waitForTimeout(150);
  t = await res(pg); ok(await pg.locator('#pc_valor').inputValue() === '333.33' && /2x de R\$\s?333,33 e a última de R\$\s?333,34/.test(t) && /Total lançado: R\$\s?1\.000,00/.test(t) && !/diferença/.test(t), 'R$ 1.000 em 3x: 2x de R$ 333,33 e a última de R$ 333,34 — a soma fecha em R$ 1.000,00', t);
  await pg.click('#pc_bt'); await pg.waitForTimeout(600);
  ok(st.posts.length === 1 && st.posts[0][2].valor === 333.33 && st.posts[0][2].repetir === 3 && st.posts[0][2].soma === 1000, 'ao salvar, o servidor recebe a soma (R$ 1.000) pra pôr os centavos na última parcela', st.posts[0]); await ctx.close();
  ({ pg, st, ctx } = await abrir(b));
  await pg.fill('#pc_total', '1000'); await pg.selectOption('#pc_rep', '3'); await pg.waitForTimeout(150);
  const ops3 = await pg.locator('#pc_rep option').evaluateAll(o => o.map(x => x.textContent.replace(/\u00a0/g, ' ')));
  ok(ops3[0] === 'À vista — R$ 1.000,00' && ops3[1] === '2x de R$ 500,00' && ops3[4] === '5x de R$ 200,00' && ops3[2] === '3x de R$ 333,33', 'com o valor total, a lista de vezes já mostra quanto fica cada parcela (2x de R$ 500,00, 5x de R$ 200,00…)', ops3.slice(0, 6));
  ok(!(await pg.locator('#pc_valor').isVisible()) && await pg.locator('#pc_valor').inputValue() === '333.33' && await pg.locator('#pc_rep').evaluate(e => e.getBoundingClientRect().width > 300), 'com o valor total, o campo do valor da parcela some (a conta está na lista e no resumo) e a lista ocupa a linha toda');
  await pg.fill('#pc_ent', '400'); await pg.waitForTimeout(150);
  const ops4 = await pg.locator('#pc_rep option').evaluateAll(o => o.map(x => x.textContent.replace(/\u00a0/g, ' ')));
  ok(ops4[1] === '2x de R$ 300,00' && ops4[2] === '3x de R$ 200,00' && await pg.locator('#pc_valor').inputValue() === '200.00', 'com entrada, a lista divide só o que resta (R$ 600: 2x de R$ 300,00, 3x de R$ 200,00)', ops4.slice(0, 4));
  await pg.fill('#pc_ent', '1500'); await pg.waitForTimeout(150); await pg.click('#pc_bt'); await pg.waitForTimeout(300);
  ok(/entrada é maior/.test(await pg.locator('#pc_erro').innerText()) && st.posts.length === 0, 'entrada maior que o total: avisa e não salva nada');
  await pg.fill('#pc_ent', '1000'); await pg.waitForTimeout(150);
  ok(/Só a entrada de R\$\s?1\.000,00/.test(await res(pg)), 'entrada igual ao total: mostra "só a entrada, sem parcelas"');
  await pg.click('#pc_bt'); await pg.waitForTimeout(700);
  ok(st.posts.filter(p => p[1] === '/api/crm/parcelas').length === 1 && st.posts[0][2].valor === 1000 && st.posts[0][2].status === undefined, 'salva só a entrada (uma parcela, pendente)', st.posts); await ctx.close();
  ({ pg, st, ctx } = await abrir(b));
  await pg.fill('#pc_valor', '800'); await pg.selectOption('#pc_rep', '4'); await pg.waitForTimeout(150);
  ok(/4x de R\$\s?800,00/.test(await res(pg)) && /Total lançado: R\$\s?3\.200,00/.test(await res(pg)), 'sem valor total: informar só o valor de cada parcela continua funcionando e mostra a soma');
  ok(await pg.locator('#pc_valor').isVisible() && !(await pg.locator('#pc_valor').evaluate(e => e.readOnly)) && await pg.locator('#pc_rep option').nth(3).textContent() === '4x (uma por mês)', 'sem valor total: o campo da parcela aparece livre e a lista não inventa valor');
  await pg.fill('#pc_total', '1200'); await pg.waitForTimeout(150);
  ok(await pg.locator('#pc_valor').inputValue() === '300.00' && !(await pg.locator('#pc_valor').isVisible()) && /4x de R\$\s?300,00/.test(await res(pg)), 'digitou o total depois: a parcela passa a ser a conta (4x de R$ 300,00) e o campo some');
  await pg.fill('#pc_total', ''); await pg.waitForTimeout(150);
  ok(await pg.locator('#pc_valor').isVisible() && !(await pg.locator('#pc_valor').evaluate(e => e.readOnly)) && await pg.locator('#pc_rep option').nth(3).textContent() === '4x (uma por mês)', 'apagou o total: o campo da parcela volta e a lista volta ao normal');
  await pg.fill('#pc_valor', '800'); await pg.waitForTimeout(150);
  await pg.click('#pc_bt'); await pg.waitForTimeout(700);
  ok(st.posts.length === 1 && st.posts[0][2].valor === 800 && st.posts[0][2].repetir === 4, 'salva 4 parcelas de R$ 800', st.posts); await ctx.close();
  ({ pg, st, ctx } = await abrir(b));
  await pg.click('#pc_bt'); await pg.waitForTimeout(200);
  ok(/Informe o valor total/.test(await pg.locator('#pc_erro').innerText()) && st.posts.length === 0, 'sem valor nenhum: pede o valor e não chama o servidor'); await ctx.close();

  // a segunda gravação falha: avisa que parte já foi lançada
  ({ pg, st, ctx } = await abrir(b, { falhaNa2: true }));
  await pg.fill('#pc_total', '3000'); await pg.fill('#pc_ent', '600'); await pg.selectOption('#pc_rep', '4'); await pg.click('#pc_bt'); await pg.waitForTimeout(800);
  await pg.locator('#pc_entpg').check().catch(() => {});
  ok(/vencimento inválido/.test(await pg.locator('#pc_erro').innerText()) && /a entrada já foi lançada/.test(await pg.locator('#pc_erro').innerText()) && await pg.locator('#pc_bt').isEnabled() && await pg.locator('#pc_ent').isDisabled(), 'se as parcelas falharem depois da entrada: avisa que a entrada já foi lançada e trava o campo da entrada', await pg.locator('#pc_erro').innerText());
  await pg.click('#pc_bt'); await pg.waitForTimeout(800);
  const PR = st.posts.filter(p => p[1] === '/api/crm/parcelas');
  ok(PR.length === 3 && PR.filter(p => /Entrada/.test(p[2].descricao || '')).length === 1 && PR[2][2].repetir === 4 && PR[2][2].valor === 600 && await pg.locator('#modal .modal').count() === 0, 'salvando de novo: só as parcelas são criadas — a entrada NÃO é lançada em dobro', PR.map(p => p[2])); await ctx.close();
  // entrada já recebida + falha: mesmo cuidado (era o caso que duplicava sem aviso)
  ({ pg, st, ctx } = await abrir(b, { falhaNa2: true }));
  await pg.fill('#pc_total', '7000'); await pg.fill('#pc_ent', '2000'); await pg.locator('#pc_entpg').check(); await pg.selectOption('#pc_rep', '5'); await pg.click('#pc_bt'); await pg.waitForTimeout(800);
  ok(/a entrada já foi lançada/.test(await pg.locator('#pc_erro').innerText()), 'entrada marcada como recebida + falha nas parcelas: o aviso aparece do mesmo jeito');
  await pg.click('#pc_bt'); await pg.waitForTimeout(800);
  ok(st.posts.filter(p => p[1] === '/api/crm/parcelas' && p[2].status === 'pago').length === 1, 'e a entrada paga continua sendo uma só', st.posts.map(p => p[2])); await ctx.close();
  // ano digitado errado: barra antes de gravar qualquer coisa
  ({ pg, st, ctx } = await abrir(b));
  await pg.fill('#pc_total', '7000'); await pg.fill('#pc_ent', '2000'); await pg.selectOption('#pc_rep', '5'); await pg.fill('#pc_venc', '0026-05-10'); await pg.click('#pc_bt'); await pg.waitForTimeout(400);
  ok(/ano precisa ter 4 números/.test(await pg.locator('#pc_erro').innerText()) && st.posts.length === 0, 'vencimento com ano errado (0026): avisa e não grava nem a entrada', [await pg.locator('#pc_erro').innerText(), st.posts]);
  // entrada igual ao total: o resumo diz o mesmo que vai ser gravado
  await pg.fill('#pc_venc', '2027-05-10'); await pg.fill('#pc_ent', '7000'); await pg.waitForTimeout(200);
  ok(/Só a entrada de R\$\s?7\.000,00/.test(await res(pg)) && !/1 parcela|x de/.test(await res(pg)), 'entrada igual ao total: o resumo mostra só a entrada (o mesmo que será gravado)', await res(pg)); await ctx.close();

  // celular
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true }));
  await pg.fill('#pc_total', '7000'); await pg.fill('#pc_ent', '1000'); await pg.selectOption('#pc_rep', '12'); await pg.waitForTimeout(200);
  ok(await semRolagem(pg) && /12x de R\$\s?500,00/.test(await res(pg)) && st.erros.length === 0, 'celular (390): cabe na tela e calcula igual', await res(pg));
  await pg.fill('#pc_total', '123456.78'); await pg.fill('#pc_ent', ''); await pg.selectOption('#pc_rep', '36'); await pg.waitForTimeout(200);
  ok(await semRolagem(pg) && await pg.locator('#pc_rep').evaluate(e => { const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(e).font; return c.measureText(e.options[e.selectedIndex].textContent).width + 40 < e.getBoundingClientRect().width; }), 'celular: a opção escolhida cabe inteira na lista, mesmo com valor grande (36x de R$ 3.429,36)');
  await pg.fill('#pc_total', '7000'); await pg.fill('#pc_ent', '1000'); await pg.selectOption('#pc_rep', '12'); await pg.waitForTimeout(200);
  await pg.screenshot({ path: S + '/fh/parc-2-celular.png' }); await ctx.close();

  // fechamento de venda: mesmas opções de vezes
  ({ pg, st, ctx } = await abrir(b));
  await pg.locator('#modal .modal > .fechar').click(); await pg.evaluate(() => modalFechamento({ id: 'l2', nome: 'João Pereira', etapa: 'qualificado' })).catch(() => {}); await pg.waitForTimeout(500);
  const of = await pg.locator('#f_n option').evaluateAll(o => o.map(x => x.value)).catch(() => []);
  ok(['0', '1', '7', '9', '11', '13', '24'].every(v => of.includes(v)), 'fechamento da venda: o "restante fica em" também tem todas as vezes (7, 9, 11…)', of);
  await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
