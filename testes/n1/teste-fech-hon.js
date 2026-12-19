// Teste de uso: fechamento no Funil lançando parcelas de verdade (e cobrança no Asaas), com a API simulada
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const PAG = process.env.PAG || 'crm-43.html';
(async () => {
  const b = await chromium.launch();
  const hoje = (() => { const d = new Date(); const p = n => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })();
  const mes1 = (() => { const [a, m, d] = hoje.split('-').map(Number); const x = new Date(Date.UTC(a, m, 1, 12)); const ult = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); x.setUTCDate(Math.min(d, ult)); return x.toISOString().slice(0, 10); })();
  let falhas = 0; const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); if (!c) falhas++; };
  async function abrir(opts) {
    const o = Object.assign({ w: 1366, h: 768, asaas: false, conectado: true, podeEditar: true, claro: false, falhaParc: false, falhaFech: false, cpf: false,
      eu: { id: 'u1', admin: true, papel: 'admin', financeiro: 'edita', nome: 'Francisco de Assis Mendes Cavalcante Neto' } }, opts || {});
    const ctx = await b.newContext({ viewport: { width: o.w, height: o.h } }); const pg = await ctx.newPage();
    const st = { erros: [], posts: [], seq: 0 };
    pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => d.accept());
    const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
    await pg.route('**/api/**', async r => {
      const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method();
      const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
      if (u === '/api/crm/eu') return J(r, o.eu);
      if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true, asaas: o.asaas }, catalogo: [{ id: 'asaas', pronto: true }] });
      if (u === '/api/crm/origens') return J(r, { origens: ['anúncio', 'indicação', 'orgânico'] });
      if (u === '/api/crm/leads' && m === 'GET') return J(r, { leads: [
        { id: 'l1', nome: 'Maria Aparecida dos Santos Oliveira Albuquerque de Vasconcelos', etapa: 'reuniao', area_juridica: 'previdenciário', conversations: { contato: '5582988887777' } },
        { id: 'l2', nome: 'João Pereira', etapa: 'qualificado', conversations: { contato: '5582977776666' } }] });
      if (u === '/api/crm/asaas' && m === 'GET') return J(r, o.asaas ? { ligado: true, conectado: o.conectado, podeEditar: o.podeEditar, podeConfigurar: true, ambiente: 'sandbox', avisos: {}, regua: { ativa: false, etapas: [] } } : { ligado: false });
      if (u === '/api/crm/fechamentos' && m === 'POST') return o.falhaFech ? J(r, { error: 'banco fora do ar' }, 500) : (await new Promise(z => setTimeout(z, 150)), J(r, { ok: true }));
      if (u === '/api/crm/parcelas' && m === 'POST') { if (o.falhaParc) return J(r, { error: 'sem permissão' }, 403);
        return J(r, { ok: true, parcelas: Array.from({ length: body.repetir || 1 }, () => ({ id: 'n' + (++st.seq), lead_id: body.lead_id, valor: body.valor })) }); }
      if (u === '/api/crm/parcelas' && m === 'GET') return J(r, { parcelas: [] });
      if (u === '/api/crm/asaas/cobrancas') return o.cpf && !body.cpf ? J(r, { error: 'informe o CPF ou CNPJ do cliente', precisaCpf: true, feitas: [] }, 400) : J(r, { ok: true, feitas: body.parcelas, falhas: [] });
      return J(r, { ok: true });
    });
    await pg.addInitScript((claro) => { localStorage.setItem('crm_tour_visto', '2.7.15'); localStorage.setItem('crm_nov_visto', '2.7.15'); localStorage.setItem('crm_token', 't'); if (claro) localStorage.setItem('crm_tema', 'claro'); }, o.claro);
    await pg.goto('http://localhost:8099/' + PAG); await pg.waitForTimeout(900);
    await pg.evaluate(() => irPara('funil')); await pg.waitForTimeout(600);
    return { pg, st, ctx };
  }
  const abreModal = async (pg) => { await pg.evaluate(() => modalFechamento(LEADS.find(l => l.id === 'l1'))); await pg.waitForTimeout(350); };
  const txt = (pg, s) => pg.locator(s).innerText();
  const vis = (pg, s) => pg.locator(s).isVisible();
  const de = (st, m, u) => st.posts.filter(p => p[0] === m && (u instanceof RegExp ? u.test(p[1]) : p[1] === u));
  const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  // 1) admin, sem Asaas: caminho real (card → mover etapa) e o plano de parcelas
  let { pg, st, ctx } = await abrir({});
  let abriuReal = false;
  try { await pg.locator('.card, .lcard, [draggable=true]', { hasText: 'Maria Aparecida' }).first().click({ timeout: 3000 }); await pg.waitForTimeout(400);
    await pg.selectOption('#mvEtapa', 'fechado'); await pg.waitForTimeout(200);
    if (!(await pg.locator('#f_ini').count())) { await pg.locator('button', { hasText: /Mover|Salvar etapa|Aplicar/ }).first().click({ timeout: 2000 }); await pg.waitForTimeout(300); }
    abriuReal = await pg.locator('#f_ini').count() === 1; } catch (e) { }
  ok(abriuReal, 'caminho real: clicar no card do Funil e mover pra Venda fechada abre o formulário novo');
  if (!abriuReal) await abreModal(pg);
  ok(await vis(pg, '#f_ini') && await vis(pg, '#f_rec') && await vis(pg, '#f_n') && await vis(pg, '#f_fin') && await vis(pg, '#f_orig'), 'formulário tem valor combinado, entrada, restante, êxito e origem');
  ok(await pg.locator('#f_n').inputValue() === '0' && !(await vis(pg, '#f_pl')) && !(await vis(pg, '#f_res')), 'começa sem parcelas e sem resumo (nada é lançado por engano)');
  ok(!(await vis(pg, '#f_ckent_l')) && !(await vis(pg, '#f_ckas_l')), 'sem valores: caixinhas de entrada e de Asaas escondidas');
  await pg.fill('#f_ini', '2500'); await pg.fill('#f_rec', '1000');
  ok(/Restam R\$\s1\.500,00 sem parcela/.test(await txt(pg, '#f_res')), 'com valor e entrada: avisa que restam R$ 1.500,00 sem parcela', await txt(pg, '#f_res'));
  ok(await vis(pg, '#f_ckent_l') && /entrada de R\$\s1\.000,00 como recebida hoje/.test(await txt(pg, '#f_ckent_l')) && await pg.locator('#f_ckent').isChecked(), 'oferece lançar a entrada de R$ 1.000,00 como recebida (marcada)');
  await pg.selectOption('#f_n', '3');
  ok(await vis(pg, '#f_pl') && await pg.locator('#f_vp').inputValue() === '500.00' && await pg.locator('#f_venc').inputValue() === mes1, '3x: calcula R$ 500 por parcela e sugere o 1º vencimento daqui a um mês (a entrada é hoje)', [await pg.locator('#f_vp').inputValue(), await pg.locator('#f_venc').inputValue(), mes1]);
  await pg.fill('#f_venc', '2027-01-31'); await pg.locator('#f_venc').dispatchEvent('change');
  ok(/3x de R\$\s500,00/.test(await txt(pg, '#f_res')) && /1ª em 31\/01\/2027/.test(await txt(pg, '#f_res')) && /última em 31\/03\/2027/.test(await txt(pg, '#f_res')), 'resumo: 3x de R$ 500,00, 1ª em 31/01/2027, última em 31/03/2027', await txt(pg, '#f_res'));
  await pg.selectOption('#f_n', '2');
  ok(/última em 28\/02\/2027/.test(await txt(pg, '#f_res')) && await pg.locator('#f_vp').inputValue() === '750.00', '2x a partir do dia 31: a última cai em 28/02 (mês curto), R$ 750 cada', await txt(pg, '#f_res'));
  const opsF = await pg.locator('#f_n option').evaluateAll(o => o.map(x => x.textContent.replace(/\u00a0/g, ' ')));
  ok(opsF[0] === 'Não lançar parcelas agora' && opsF[1] === '1 parcela de R$ 1.500,00' && opsF[2] === '2x de R$ 750,00' && opsF[3] === '3x de R$ 500,00', 'a lista de parcelas já mostra quanto fica cada uma (2x de R$ 750,00, 3x de R$ 500,00)', opsF.slice(0, 5));
  ok(!(await pg.locator('#f_vp').isVisible()) && await vis(pg, '#f_venc') && await pg.locator('#f_vp').inputValue() === '750.00', 'com valor a dividir, o campo da parcela some (a conta está na lista e no resumo); o 1º vencimento continua');
  await pg.selectOption('#f_n', '3');
  ok(await pg.locator('#f_vp').inputValue() === '500.00' && !/diferença/.test(await txt(pg, '#f_res')), 'trocar o nº de parcelas recalcula o valor');
  ok(!(await vis(pg, '#f_ckas_l')), 'módulo Asaas desligado: não oferece cobrança no Asaas');
  await pg.screenshot({ path: S + '/fh/t1-plano.png' });
  await pg.fill('#f_fin', '12000');
  await pg.click('#f_bt'); await pg.waitForTimeout(900);
  let f = de(st, 'POST', '/api/crm/fechamentos'), pp = de(st, 'POST', '/api/crm/parcelas'), pa = de(st, 'PATCH', /\/api\/crm\/parcelas\//);
  ok(f.length === 1 && f[0][2].honorario_inicial === 2500 && f[0][2].inicial_recebido === 1000 && Number(f[0][2].honorario_final_estimado) === 12000 && /3x de R\$\s500,00, 1ª em 31\/01\/2027/.test(f[0][2].parcelas), 'salva o fechamento com valor, entrada, êxito e o resumo do parcelamento', f[0] && f[0][2]);
  ok(pp.length === 2 && pp[0][2].valor === 1000 && pp[0][2].repetir === 1 && pp[0][2].vencimento === hoje && pp[0][2].lead_id === 'l1' && /Entrada/.test(pp[0][2].descricao) && pp[0][2].status === 'pago', 'lança a entrada no Financeiro já como paga (R$ 1.000, hoje, do cliente certo)', pp[0] && pp[0][2]);
  ok(pa.length === 0, 'num passo só: a entrada nunca fica pendente esperando um segundo pedido', pa);
  ok(await pg.evaluate(() => LEADS.find(l => l.id === 'l1').etapa) !== undefined, 'lista de leads recarregada depois do fechamento');
  ok(pp[1] && pp[1][2].valor === 500 && pp[1][2].repetir === 3 && pp[1][2].vencimento === '2027-01-31' && pp[1][2].lead_id === 'l1' && pp[1][2].descricao === 'Honorários iniciais', 'lança 3 parcelas de R$ 500 a partir de 31/01/2027', pp[1] && pp[1][2]);
  ok(de(st, 'POST', '/api/crm/asaas/cobrancas').length === 0, 'sem Asaas: não chama cobrança');
  ok(await pg.locator('#f_ini').count() === 0 && /Fechamento registrado/.test(await pg.locator('body').innerText()) && /4 lançamentos no Financeiro/.test(await pg.locator('body').innerText()), 'fecha o formulário e avisa: 4 lançamentos no Financeiro');
  ok(st.erros.length === 0, 'sem erro de JS', st.erros); await ctx.close();

  // 2) tudo em branco: só registra a venda
  ({ pg, st, ctx } = await abrir({})); await abreModal(pg);
  await pg.click('#f_bt'); await pg.waitForTimeout(700);
  ok(de(st, 'POST', '/api/crm/fechamentos').length === 1 && de(st, 'POST', '/api/crm/parcelas').length === 0 && await pg.locator('#f_ini').count() === 0, 'em branco: registra a venda e não cria parcela nenhuma');
  ok(!/lançamento/.test(await pg.locator('body').innerText()), 'em branco: o aviso não fala em lançamento');
  await ctx.close();

  // 3) validações e clique duplo
  ({ pg, st, ctx } = await abrir({})); await abreModal(pg);
  await pg.fill('#f_ini', '1000'); await pg.fill('#f_rec', '1500'); await pg.click('#f_bt'); await pg.waitForTimeout(200);
  ok(/maior que o valor combinado/.test(await txt(pg, '#f_erro')) && st.posts.length === 0, 'entrada maior que o combinado: avisa e não salva');
  await pg.fill('#f_ini', ''); await pg.fill('#f_rec', ''); await pg.selectOption('#f_n', '2'); await pg.click('#f_bt'); await pg.waitForTimeout(200);
  ok(/valor de cada parcela/.test(await txt(pg, '#f_erro')) && /Informe o valor de cada parcela/.test(await txt(pg, '#f_res')) && st.posts.length === 0, 'parcelas sem valor: avisa e não salva');
  await pg.fill('#f_vp', '800'); await pg.fill('#f_venc', ''); await pg.locator('#f_venc').dispatchEvent('change'); await pg.click('#f_bt'); await pg.waitForTimeout(200);
  ok(/1º vencimento/.test(await txt(pg, '#f_erro')) && st.posts.length === 0, 'parcelas sem vencimento: avisa e não salva');
  await pg.fill('#f_venc', '2027-02-10'); await pg.locator('#f_venc').dispatchEvent('change');
  ok(/2x de R\$\s800,00/.test(await txt(pg, '#f_res')) && !/diferença/.test(await txt(pg, '#f_res')), 'sem valor combinado: aceita parcela digitada à mão, sem reclamar de diferença');
  await pg.evaluate(() => { const b = document.getElementById('f_bt'); b.click(); b.click(); }); await pg.waitForTimeout(900);
  ok(de(st, 'POST', '/api/crm/fechamentos').length === 1 && de(st, 'POST', '/api/crm/parcelas').length === 1, 'clique duplo: um fechamento e um lote de parcelas, não dois', st.posts.map(p => p[1]));
  ok(st.erros.length === 0, 'validações: sem erro de JS', st.erros); await ctx.close();

  // 4) Asaas conectado: caixinha aparece só com parcela, e a cobrança sai só das parcelas a vencer
  ({ pg, st, ctx } = await abrir({ asaas: true })); await abreModal(pg); await pg.waitForTimeout(500);
  await pg.fill('#f_ini', '3000'); await pg.fill('#f_rec', '600');
  ok(!(await vis(pg, '#f_ckas_l')), 'Asaas conectado, sem parcelas: caixinha do Asaas ainda escondida');
  await pg.selectOption('#f_n', '4');
  ok(await vis(pg, '#f_ckas_l') && await pg.locator('#f_ckas').isChecked() && await pg.locator('#f_vp').inputValue() === '600.00', 'com 4 parcelas: oferece gerar as cobranças no Asaas (marcada)');
  const liga = (id) => pg.locator(id).evaluate(e => e.click());
  ok(await vis(pg, '#f_formaL') && await pg.locator('#f_pix').isChecked() && await pg.locator('#f_bol').isChecked() && await pg.evaluate(() => asFormaVal('f')) === 'BOLETO' && /o cliente escolhe/.test(await txt(pg, '#f_fnota')) && !/cart[ãa]o/i.test(await txt(pg, '#f_formaL')), 'forma de pagamento: dois botões, Pix e Boleto, os dois ligados, sem cartão', await txt(pg, '#f_formaL'));
  await pg.uncheck('#f_ckas'); ok(!(await vis(pg, '#f_formaL')), 'desmarcou a cobrança: some a escolha da forma'); await pg.check('#f_ckas');
  await liga('#f_pix'); ok(await pg.evaluate(() => asFormaVal('f')) === 'BOLETO' && /QR Code do Pix junto/.test(await txt(pg, '#f_fnota')), 'só Boleto ligado: avisa que o boleto do Asaas já traz o Pix', await txt(pg, '#f_fnota'));
  await liga('#f_bol'); await pg.click('#f_bt'); await pg.waitForTimeout(250);
  ok(/pelo menos uma forma/.test(await txt(pg, '#f_erro')) && /pelo menos uma forma/.test(await txt(pg, '#f_fnota')) && st.posts.length === 0, 'os dois desligados: avisa e não salva nada', st.posts.map(p => p[1]));
  await liga('#f_pix'); ok(await pg.evaluate(() => asFormaVal('f')) === 'PIX' && /só o Pix/.test(await txt(pg, '#f_fnota')), 'só Pix ligado: o cliente recebe só o Pix');
  ok((await txt(pg, '#f_erro')) === '', 'religou uma forma: o aviso vermelho some');
  await pg.waitForTimeout(350);
  await pg.screenshot({ path: S + '/fh/t4-asaas.png' });
  await pg.click('#f_bt'); await pg.waitForTimeout(1100);
  let cb = de(st, 'POST', '/api/crm/asaas/cobrancas');
  ok(cb[0] && cb[0][2].forma === 'PIX', 'manda a forma escolhida (Só Pix) pro servidor', cb[0] && cb[0][2]);
  ok(cb.length === 1 && JSON.stringify(cb[0][2].parcelas) === JSON.stringify(['n2', 'n3', 'n4', 'n5']), 'gera cobrança das 4 parcelas a vencer, e não da entrada já paga', cb[0] && cb[0][2]);
  ok(await pg.evaluate(() => !document.getElementById('vw-funil').classList.contains('hidden') && document.getElementById('vw-financeiro').classList.contains('hidden')), 'depois da cobrança, continua no Funil (não pula de tela)');
  ok(st.erros.length === 0, 'Asaas: sem erro de JS', st.erros); await ctx.close();

  // 4b) Asaas pedindo CPF: abre o pedido de CPF e conclui
  ({ pg, st, ctx } = await abrir({ asaas: true, cpf: true })); await abreModal(pg); await pg.waitForTimeout(500);
  await pg.fill('#f_ini', '900'); await pg.selectOption('#f_n', '1');
  ok(/1 parcela de R\$\s900,00/.test(await txt(pg, '#f_res')) && /vence em/.test(await txt(pg, '#f_res')), '1 parcela: resumo fala "vence em"', await txt(pg, '#f_res'));
  await pg.click('#f_bt'); await pg.waitForTimeout(1100);
  ok(await pg.locator('#cpf_in').count() === 1, 'cliente sem CPF: abre o pedido de CPF depois de salvar a venda');
  ok(await pg.locator('#cpf_pix').count() === 1 && await pg.locator('#cpf_bol').count() === 1 && await pg.locator('#cpf_forma').count() === 0, 'pedido de CPF: os mesmos dois botões, Pix e Boleto');
  await pg.fill('#cpf_in', '52998224725'); await pg.click('#cpf_bt'); await pg.waitForTimeout(900);
  cb = de(st, 'POST', '/api/crm/asaas/cobrancas');
  ok(cb.length === 2 && cb[1][2].cpf === '52998224725' && de(st, 'POST', '/api/crm/fechamentos').length === 1 && de(st, 'POST', '/api/crm/parcelas').length === 1, 'com o CPF, gera a cobrança sem repetir venda nem parcela', cb.map(c => c[2]));
  await ctx.close();

  // 4c) desmarcou o Asaas / Asaas desconectado / sem permissão de editar cobrança
  ({ pg, st, ctx } = await abrir({ asaas: true })); await abreModal(pg); await pg.waitForTimeout(500);
  await pg.fill('#f_ini', '900'); await pg.selectOption('#f_n', '3'); await pg.uncheck('#f_ckas'); await pg.click('#f_bt'); await pg.waitForTimeout(900);
  ok(de(st, 'POST', '/api/crm/parcelas').length === 1 && de(st, 'POST', '/api/crm/asaas/cobrancas').length === 0, 'caixinha do Asaas desmarcada: cria as parcelas e não gera cobrança'); await ctx.close();
  ({ pg, st, ctx } = await abrir({ asaas: true, conectado: false })); await abreModal(pg); await pg.waitForTimeout(500);
  await pg.fill('#f_ini', '900'); await pg.selectOption('#f_n', '3');
  ok(!(await vis(pg, '#f_ckas_l')), 'módulo ligado mas conta desconectada: não oferece cobrança'); await ctx.close();

  // 5) quem não edita o Financeiro: registra o combinado em texto, sem lançar nada
  ({ pg, st, ctx } = await abrir({ asaas: true, eu: { id: 'u2', admin: false, papel: 'comercial', financeiro: 've', nome: 'Edu Comercial' } })); await abreModal(pg); await pg.waitForTimeout(400);
  ok(await pg.locator('#f_n').count() === 0 && await vis(pg, '#f_par') && /quem cuida do Financeiro/.test(await pg.locator('#modal, .modal').first().innerText()), 'sem permissão no Financeiro: campo de texto livre e aviso de quem lança as parcelas');
  await pg.fill('#f_ini', '2000'); await pg.fill('#f_rec', '500'); await pg.fill('#f_par', '3x de R$ 500'); await pg.click('#f_bt'); await pg.waitForTimeout(800);
  f = de(st, 'POST', '/api/crm/fechamentos');
  ok(f.length === 1 && f[0][2].parcelas === '3x de R$ 500' && de(st, 'POST', '/api/crm/parcelas').length === 0 && de(st, 'POST', '/api/crm/asaas/cobrancas').length === 0, 'registra a venda com o texto do parcelamento e não tenta lançar parcela nem cobrança', f[0] && f[0][2]);
  ok(st.erros.length === 0, 'comercial: sem erro de JS', st.erros); await ctx.close();

  // 6) falhas do servidor
  ({ pg, st, ctx } = await abrir({ falhaParc: true })); await abreModal(pg);
  await pg.fill('#f_ini', '900'); await pg.selectOption('#f_n', '3'); await pg.click('#f_bt'); await pg.waitForTimeout(900);
  ok(await pg.locator('#f_ini').count() === 0 && /Fechamento registrado, mas não consegui lançar/.test(await pg.locator('body').innerText()), 'parcela recusada pelo servidor: a venda fica registrada e o aviso manda conferir no Financeiro');
  ok(de(st, 'POST', '/api/crm/fechamentos').length === 1, 'e a venda não é registrada duas vezes'); await ctx.close();
  ({ pg, st, ctx } = await abrir({ falhaFech: true })); await abreModal(pg);
  await pg.fill('#f_ini', '900'); await pg.selectOption('#f_n', '3'); await pg.click('#f_bt'); await pg.waitForTimeout(700);
  ok(/banco fora do ar/.test(await txt(pg, '#f_erro')) && await pg.locator('#f_bt').isEnabled() && de(st, 'POST', '/api/crm/parcelas').length === 0, 'venda não salvou: mostra o erro, libera o botão e não lança parcela solta'); await ctx.close();

  // 7) celular e tema claro
  ({ pg, st, ctx } = await abrir({ w: 390, h: 780, asaas: true })); await abreModal(pg); await pg.waitForTimeout(500);
  await pg.fill('#f_ini', '12500.50'); await pg.fill('#f_rec', '2500.50'); await pg.selectOption('#f_n', '12');
  ok(await semRolagem(pg), 'celular: sem rolagem lateral');
  ok(await pg.evaluate(() => { const r = document.getElementById('f_bt').getBoundingClientRect(); const m = document.getElementById('f_bt').closest('.modal, #modal, .mbox') || document.body; return r.width > 200 && r.right <= window.innerWidth + 1; }), 'celular: botão Salvar cabe na tela');
  ok(/11x de R\$\s833,33 e a última de R\$\s833,37/.test(await txt(pg, '#f_res')) && !/diferença/.test(await txt(pg, '#f_res')), 'celular: 11x de R$ 833,33 e a última de R$ 833,37 — a soma fecha com o combinado', await txt(pg, '#f_res'));
  await pg.locator('#f_bt').scrollIntoViewIfNeeded(); await pg.screenshot({ path: S + '/fh/t7-cel.png' });
  ok(st.erros.length === 0, 'celular: sem erro de JS', st.erros); await ctx.close();
  ({ pg, st, ctx } = await abrir({ claro: true, asaas: true })); await abreModal(pg); await pg.waitForTimeout(500);
  await pg.fill('#f_ini', '2500'); await pg.fill('#f_rec', '1000'); await pg.selectOption('#f_n', '3'); await pg.screenshot({ path: S + '/fh/t8-claro.png' });
  ok(st.erros.length === 0, 'tema claro: sem erro de JS', st.erros); await ctx.close();

  await b.close(); console.log(falhas ? 'FALHOU ' + falhas : 'TUDO OK'); process.exit(falhas ? 1 : 0);
})();
