// Cobrança mensal (mensalidade / taxa de manutenção): tela em Financeiro > Honorários, clicando como o advogado
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) process.exitCode = 1 };
const diaISO = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const br = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, disponivel: true, asaas: false, fin: 'edita', admin: true, lista: null, precisaCpf: false }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel, locale: 'pt-BR' });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [], dialogos: [], aceitar: true, seq: 0 };
  pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => { st.dialogos.push(d.message()); st.aceitar ? d.accept() : d.dismiss(); });
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  const leads = [{ id: 'l1', nome: 'Maria Aparecida dos Santos Oliveira Albuquerque', etapa: 'fechado' }, { id: 'l2', nome: 'João Pereira', etapa: 'fechado' }, { id: 'l3', nome: '<b>Zé</b> & Cia', etapa: 'qualificado' }];
  st.lista = o.lista || [];
  st.parcelas = [];
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method(); const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: o.admin, papel: o.admin ? 'admin' : 'advogado', financeiro: o.fin, acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita', financeiro: o.fin } });
    if (u === '/api/crm/leads') return J(r, { leads });
    if (u === '/api/crm/modulos') return J(r, { modulos: o.asaas ? { asaas: true } : {}, catalogo: [] });
    if (u === '/api/crm/asaas' && m === 'GET') return J(r, o.asaas ? { ligado: true, podeConfigurar: true, podeEditar: true, conectado: true, ambiente: 'sandbox', contaNome: 'Mendes Advocacia', webhookOk: true, avisos: { temNumero: false, conectado: null }, regua: { ativa: false, etapas: [] } } : { ligado: false });
    if (u === '/api/crm/parcelas' && m === 'GET') return J(r, { parcelas: st.parcelas });
    if (u === '/api/crm/fechamentos') return J(r, { fechamentos: [] });
    if (u === '/api/crm/fin/relatorio') return J(r, { hoje: diaISO(0), temLancamentos: false, mesAMes: [], totais: {}, categoriasDespesa: [], categoriasReceita: [], inadimplencia: { total: 0, parcelas: 0, clientes: 0, idade: [], lista: [] }, fluxo: { semanas: [] } });
    if (u === '/api/crm/fin/mensalidades' && m === 'GET') return J(r, o.disponivel ? { disponivel: true, antecedencia: 10, mensalidades: st.lista } : { disponivel: false, mensalidades: [] });
    if (u === '/api/crm/fin/mensalidades' && m === 'POST') {
      if (o.precisaCpf && !body.cpf) return J(r, { error: 'informe o CPF ou CNPJ do cliente', precisaCpf: true }, 400);
      const novo = { id: 'm' + (++st.seq), ativo: true, lead_id: body.lead_id, descricao: body.descricao, valor: body.valor, dia: Number(body.primeiro_vencimento.slice(8, 10)), proximo: body.primeiro_vencimento, fim: body.fim || null, cobrar_asaas: !!body.cobrar_asaas, forma: body.forma || null, ultimo_aviso: null, leads: { nome: leads.find(l => l.id === body.lead_id).nome } };
      st.lista.unshift(novo); st.parcelas.push({ id: 'p' + st.seq, lead_id: body.lead_id, descricao: body.descricao + ' — 01/2027', valor: body.valor, vencimento: body.primeiro_vencimento, status: 'pendente', leads: novo.leads });
      return J(r, { ok: true, mensalidade: novo, lancada: true });
    }
    let mm;
    if ((mm = u.match(/^\/api\/crm\/fin\/mensalidades\/(\w+)$/)) && m === 'PATCH') { const x = st.lista.find(y => y.id === mm[1]); Object.assign(x, body); return J(r, { ok: true, mensalidade: x }); }
    if ((mm = u.match(/^\/api\/crm\/fin\/mensalidades\/(\w+)\/encerrar$/))) { st.lista.find(y => y.id === mm[1]).ativo = false; return J(r, { ok: true }); }
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_cklok', '1'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { FIN.aba = 'honorarios'; irPara('financeiro') }); await pg.waitForTimeout(1100);
  return { pg, st, ctx };
}
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const LISTA = () => [
  { id: 'a1', ativo: true, lead_id: 'l1', descricao: 'Taxa de manutenção do processo', valor: 150, dia: 10, proximo: '2027-01-10', fim: null, cobrar_asaas: true, forma: 'BOLETO', ultimo_aviso: 'informe o CPF ou CNPJ do cliente', leads: { nome: 'Maria Aparecida dos Santos Oliveira Albuquerque' } },
  { id: 'a2', ativo: true, lead_id: 'l3', descricao: '<img src=x onerror=alert(1)>', valor: 89.9, dia: 5, proximo: '2027-01-05', fim: '2027-06-05', cobrar_asaas: false, forma: null, ultimo_aviso: null, leads: { nome: '<b>Zé</b> & Cia' } },
  { id: 'a3', ativo: false, lead_id: 'l2', descricao: 'Antiga', valor: 50, dia: 1, proximo: '2026-11-01', fim: null, cobrar_asaas: false, forma: null, ultimo_aviso: null, leads: { nome: 'João Pereira' } }];
(async () => {
  const b = await chromium.launch();
  // ===== 1) antes do SQL: nada aparece =====
  let { pg, st, ctx } = await abrir(b, { disponivel: false });
  ok(await pg.locator('#mensBox').count() === 0 && await pg.locator('#mensNova').count() === 0 && /Nova parcela/.test(await pg.locator('#vw-financeiro').innerText()) && st.erros.length === 0, 'antes do SQL: Honorários abre como sempre, sem nada de cobrança mensal', st.erros); await ctx.close();

  // ===== 2) criar (sem Asaas) =====
  ({ pg, st, ctx } = await abrir(b));
  let t = await pg.locator('#mensBox').innerText();
  ok(/Cobranças mensais/.test(t) && /nenhuma ativa/.test(t) && /taxa de manutenção do processo/.test(t) && /10 dias antes/.test(t), 'sem nenhuma: o bloco explica pra que serve', t);
  ok(await pg.locator('#mensNova').isVisible(), 'botão "+ Cobrança mensal" ao lado de "+ Nova parcela"');
  await pg.click('#mensNova'); await pg.waitForTimeout(400);
  ok(await pg.locator('#ms_desc').inputValue() === 'Taxa de manutenção do processo' && await pg.locator('#ms_ate').inputValue() === 'sempre' && !(await pg.locator('#ms_fimL').isVisible()) && await pg.locator('#ms_asaas').count() === 0, 'formulário: descrição sugerida, "sem data pra terminar" e, sem Asaas conectado, nada de cobrança automática');
  await pg.click('#ms_bt'); ok(/valor por mês/.test(await pg.locator('#ms_erro').innerText()), 'sem valor: pede o valor');
  await pg.fill('#ms_valor', '150'); await pg.click('#ms_bt'); ok(/Escolha o cliente/.test(await pg.locator('#ms_erro').innerText()), 'sem cliente: pede o cliente');
  await pg.selectOption('#ms_lead', 'l1'); await pg.click('#ms_bt'); ok(/1º vencimento/.test(await pg.locator('#ms_erro').innerText()), 'sem vencimento: pede o 1º vencimento');
  await pg.fill('#ms_venc', diaISO(-2)); await pg.click('#ms_bt'); ok(/passado/.test(await pg.locator('#ms_erro').innerText()) && st.posts.length === 0, 'vencimento no passado: avisa e não grava', st.posts);
  const v1 = diaISO(6); await pg.fill('#ms_venc', v1); await pg.waitForTimeout(150);
  t = await pg.locator('#ms_res').innerText();
  ok(/R\$\s?150,00 por mês/.test(t) && t.includes('todo dia ' + Number(v1.slice(8))) && t.includes('a partir de ' + br(v1)) && /sem data pra terminar/.test(t) && /10 dias antes/.test(t) && /próximas parcelas/.test(t), 'resumo: valor por mês, o dia, a partir de quando, sem data pra terminar', t);
  await pg.selectOption('#ms_ate', 'data'); await pg.waitForTimeout(100);
  ok(await pg.locator('#ms_fim').isVisible(), '"Até uma data" mostra o campo do último vencimento');
  await pg.click('#ms_bt'); ok(/último vencimento/.test(await pg.locator('#ms_erro').innerText()), 'escolheu "até uma data" e não informou: pede a data');
  await pg.fill('#ms_fim', diaISO(2)); await pg.click('#ms_bt'); ok(/antes do primeiro/.test(await pg.locator('#ms_erro').innerText()) && st.posts.length === 0, 'data final antes do começo: avisa');
  const f1 = diaISO(200); await pg.fill('#ms_fim', f1); await pg.waitForTimeout(100);
  ok((await pg.locator('#ms_res').innerText()).includes('até ' + br(f1)), 'resumo passa a dizer até quando');
  await pg.screenshot({ path: S + '/fh/mensal-1-form.png' });
  await pg.click('#ms_bt'); await pg.waitForTimeout(900);
  let p = st.posts.find(x => x[0] === 'POST' && x[1] === '/api/crm/fin/mensalidades');
  ok(p && p[2].lead_id === 'l1' && p[2].valor === 150 && p[2].primeiro_vencimento === v1 && p[2].fim === f1 && p[2].descricao === 'Taxa de manutenção do processo' && p[2].cobrar_asaas === undefined, 'salva: cliente, valor, 1º vencimento, data final e descrição', p && p[2]);
  t = await pg.locator('#mensBox').innerText();
  ok(await pg.locator('#modal .modal').count() === 0 && /1 ativa/.test(t) && /Maria Aparecida/.test(t) && /R\$\s?150,00/.test(t) && t.includes('até ' + br(f1)), 'a cobrança mensal aparece no bloco, com cliente, valor e até quando', t);
  ok(/Taxa de manutenção do processo — 01\/2027/.test(await pg.locator('#vw-financeiro').innerText()), 'e a primeira parcela já aparece na lista de Honorários');
  await pg.screenshot({ path: S + '/fh/mensal-2-lista.png' });
  // editar
  await pg.locator('#mensBox .msrow button', { hasText: 'Editar' }).click(); await pg.waitForTimeout(300);
  ok(await pg.locator('#ms_valor').inputValue() === '150.00' && await pg.locator('#ms_lead').count() === 0 && await pg.locator('#ms_venc').count() === 0 && await pg.locator('#ms_ate').inputValue() === 'data', 'editar: abre com os dados; cliente e dia não mudam (pra isso, encerra e cria outra)');
  await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(250);
  ok(st.dialogos.length === 0 && await pg.locator('#modal .modal').count() === 0, 'abrir e fechar o editar sem mexer: fecha sem perguntar', st.dialogos);
  await pg.locator('#mensBox .msrow button', { hasText: 'Editar' }).click(); await pg.waitForTimeout(300);
  await pg.fill('#ms_valor', '180'); await pg.selectOption('#ms_ate', 'sempre'); await pg.click('#ms_bt'); await pg.waitForTimeout(800);
  p = st.posts.find(x => x[0] === 'PATCH');
  ok(p && p[1] === '/api/crm/fin/mensalidades/m1' && p[2].valor === 180 && p[2].fim === null && p[2].lead_id === undefined, 'edição manda valor novo e tira a data final', p);
  t = await pg.locator('#mensBox').innerText(); ok(/R\$\s?180,00/.test(t) && /sem data pra terminar/.test(t), 'o bloco mostra o valor novo e "sem data pra terminar"', t);
  // encerrar
  st.aceitar = false; await pg.locator('#mensBox .msrow button', { hasText: 'Encerrar' }).click(); await pg.waitForTimeout(400);
  ok(st.dialogos.length === 1 && /Encerrar a cobrança mensal de Maria/.test(st.dialogos[0]) && /continuam em Honorários/.test(st.dialogos[0]) && !st.posts.some(x => /encerrar$/.test(x[1])), 'Encerrar pergunta antes; dizendo não, nada acontece', st.dialogos);
  st.aceitar = true; await pg.locator('#mensBox .msrow button', { hasText: 'Encerrar' }).click(); await pg.waitForTimeout(900);
  t = await pg.locator('#mensBox').innerText();
  ok(st.posts.some(x => x[1] === '/api/crm/fin/mensalidades/m1/encerrar') && /nenhuma ativa/.test(t) && /1 cobrança mensal encerrada/.test(t), 'confirmando: encerra, sai da lista de ativas e fica a contagem das encerradas', t);
  ok(st.erros.length === 0, 'criar/editar/encerrar: sem erro de JS', st.erros); await ctx.close();

  // ===== 3) lista pronta: aviso, texto com HTML, encerrada =====
  ({ pg, st, ctx } = await abrir(b, { lista: LISTA(), asaas: true }));
  t = await pg.locator('#mensBox').innerText();
  ok(await pg.locator('#mensBox .msrow').count() === 2 && /2 ativas/.test(t) && /1 cobrança mensal encerrada/.test(t), 'mostra as 2 ativas e conta a encerrada');
  ok(/cobrança pelo Asaas/.test(t) && /não saiu sozinha: informe o CPF ou CNPJ do cliente/.test(t) && /gere a cobrança por lá/.test(t), 'cobrança do mês que não saiu: o motivo aparece e diz o que fazer', t);
  ok(await pg.locator('#mensBox img').count() === 0 && await pg.locator('#mensBox .msrow b b').count() === 0 && /<b>Zé<\/b> & Cia/.test(t), 'nome e descrição com HTML entram como texto');
  ok(/até 05\/06\/2027/.test(t) && /Todo dia 5/.test(t) && /próxima: 05\/01\/2027/.test(t), 'cada linha: dia, próxima e até quando');
  // com Asaas conectado: opção de cobrança automática
  await pg.click('#mensNova'); await pg.waitForTimeout(400);
  ok(await pg.locator('#ms_asaas').isVisible() && !(await pg.locator('#ms_asaas').isChecked()) && !(await pg.locator('#ms_formaL').isVisible()), 'com Asaas conectado: aparece "gerar a cobrança no Asaas todo mês", desligado por padrão');
  await pg.locator('#ms_asaas').check(); await pg.waitForTimeout(150);
  ok(await pg.locator('#ms_formaL').isVisible() && /cobrança é gerada no Asaas/.test(await pg.locator('#ms_res').innerText().catch(() => '')) || await pg.locator('#ms_formaL').isVisible(), 'marcando, aparecem Pix e Boleto');
  ok(!/cart[aã]o/i.test(await pg.locator('#modal .modal').innerText()), 'cartão de crédito não é oferecido');
  await ctx.close();
  // CPF pedido pelo servidor
  ({ pg, st, ctx } = await abrir(b, { asaas: true, precisaCpf: true }));
  await pg.click('#mensNova'); await pg.waitForTimeout(400);
  await pg.selectOption('#ms_lead', 'l2'); await pg.fill('#ms_valor', '99,90'.replace(',', '.')); await pg.fill('#ms_venc', diaISO(4)); await pg.locator('#ms_asaas').check(); await pg.click('#ms_bt'); await pg.waitForTimeout(600);
  ok(/informe o CPF ou CNPJ/.test(await pg.locator('#ms_erro').innerText()) && await pg.locator('#ms_cpf').isVisible() && await pg.locator('#ms_bt').isEnabled() && await pg.locator('#ms_valor').inputValue() !== '', 'cliente sem CPF: o campo do CPF aparece e nada do que foi digitado se perde');
  await pg.fill('#ms_cpf', '529.982.247-25'); await pg.click('#ms_bt'); await pg.waitForTimeout(800);
  p = st.posts.filter(x => x[0] === 'POST' && x[1] === '/api/crm/fin/mensalidades').pop();
  ok(p[2].cpf === '529.982.247-25' && p[2].cobrar_asaas === true && p[2].forma === 'BOLETO' && await pg.locator('#modal .modal').count() === 0, 'com o CPF: cria com cobrança automática (boleto com Pix por padrão)', p[2]);
  ok(st.erros.length === 0, 'Asaas: sem erro de JS', st.erros); await ctx.close();

  // ===== 4) quem só consulta o Financeiro =====
  ({ pg, st, ctx } = await abrir(b, { lista: LISTA(), admin: false, fin: 've' }));
  ok(await pg.locator('#mensBox .msrow').count() === 2 && await pg.locator('#mensNova').count() === 0 && await pg.locator('#mensBox .msbts').count() === 0, 'só consulta: vê as cobranças mensais, sem botão de criar, editar ou encerrar'); await ctx.close();

  // ===== 5) celular =====
  ({ pg, st, ctx } = await abrir(b, { lista: LISTA(), w: 390, h: 844, cel: true }));
  ok(await pg.locator('#mensBox .msrow').count() === 2 && await semRolagem(pg), 'celular (390): o bloco cabe, sem rolagem lateral, mesmo com nome comprido');
  await pg.screenshot({ path: S + '/fh/mensal-3-celular.png' });
  await pg.locator('#mensNova').tap(); await pg.waitForTimeout(400);
  ok(await pg.locator('#ms_bt').count() === 1 && await semRolagem(pg) && st.erros.length === 0, 'celular: o formulário abre e cabe na tela', st.erros);
  await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
