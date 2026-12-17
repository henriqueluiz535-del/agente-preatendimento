// Primeiro acesso: o administrador é convidado a cadastrar a OAB do escritório (dá pra pular). Só ele vê.
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); if (!c) process.exitCode = 1 };
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, admin: true, papel: 'admin', email: 'dono@escritorio.com', oab: null, pend: false, tour: true, guardado: null, erro: null }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [], oab: o.oab };
  pg.on('pageerror', e => st.erros.push(e.message));
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  await pg.route('**/api/**', async r => {
    const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u-' + o.papel, nome: 'Dr. Francisco', email: o.email, admin: o.admin, papel: o.papel, financeiro: 'edita', acessos: { comercial: 'edita', conversas: 'edita', casos: 'edita', intimacoes: 'edita', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/dashboard') return J(r, { periodo_dias: 7, kpis: { leads_novos: 12, em_triagem: 2, reunioes_agendadas: 1, reunioes_realizadas: 3, fechadas: 1, tempo_medio_min: 5 }, serie: [{ dia: '2026-12-14', total: 3 }], reunioes_semana: [], honorarios: { inicial_recebido: 0, inicial_total: 0, finais_estimados: 0, contratos: 0 }, origens: {} });
    if (u === '/api/crm/leads') return J(r, { leads: [] });
    if (u === '/api/crm/demandas' && m === 'GET') return J(r, { demandas: [], eu: 'u1', admin: true, d3: true });
    if (u === '/api/crm/intimacoes' && m === 'GET') return o.pend ? J(r, { pendenteMigracao: true, config: null, intimacoes: [], naoLidas: 0 }) : J(r, { config: st.oab, intimacoes: [], naoLidas: 0, naoTratadas: 0, temTratamento: true, total: 0 });
    if (u === '/api/crm/intimacoes/config' && m === 'POST') { if (o.erro) return J(r, { error: o.erro }, 400); st.oab = { oab: body.oab, uf: body.uf }; return J(r, { ok: true }); }
    return J(r, { ok: true });
  });
  await pg.addInitScript((a) => { if (a.tour) localStorage.setItem('crm_tour_visto', '2.7.12'); localStorage.setItem('crm_nov_visto', '2.7.12'); localStorage.setItem('crm_token', 't'); (a.guardado || []).forEach(k => localStorage.setItem(k, '1')); }, { tour: o.tour, guardado: o.guardado });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(3200);
  return { pg, st, ctx };
}
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const convite = (pg) => pg.locator('.modal', { hasText: 'Receba as intimações do escritório aqui' });
(async () => {
  const b = await chromium.launch();
  // ===== 1) administrador de escritório sem OAB: convite aparece, valida e cadastra =====
  let { pg, st, ctx } = await abrir(b);
  ok(await convite(pg).isVisible(), 'administrador sem OAB cadastrada: o convite aparece sozinho ao entrar');
  let t = await pg.locator('.modal').innerText();
  ok(/Diário de Justiça Eletrônico Nacional/.test(t) && /OAB verdadeira/.test(t) && /Dá pra trocar depois/.test(t) && await pg.locator('#oabPularB').isVisible(), 'explica pra que serve, pede a OAB verdadeira e oferece "Agora não"', t.slice(0, 200));
  await pg.screenshot({ path: S + '/fh/oab-1-convite.png' });
  await pg.click('#oabBtB'); ok(/Informe o número/.test(await pg.locator('#oabErrB').innerText()) && st.posts.length === 0, 'sem número: avisa e não chama o servidor');
  await pg.fill('#oabNumB', '15.754'); await pg.click('#oabBtB'); ok(/Escolha a UF/.test(await pg.locator('#oabErrB').innerText()) && st.posts.length === 0, 'sem UF: avisa e não chama o servidor');
  await pg.selectOption('#oabUfB', 'AL'); await pg.press('#oabNumB', 'Enter'); await pg.waitForTimeout(700);
  const p = st.posts.find(x => x[1] === '/api/crm/intimacoes/config');
  ok(p && p[2].oab === '15754' && p[2].uf === 'AL' && await convite(pg).count() === 0, 'Enter cadastra (só os dígitos e a UF) e o convite fecha', p);
  ok(/Radar de intimações ativado/.test(await pg.locator('body').innerText()), 'confirma que o radar foi ativado');
  ok(st.erros.length === 0, 'cadastro: sem erro de JS', st.erros);
  await pg.reload(); await pg.waitForTimeout(3200);
  ok(await convite(pg).count() === 0 && await pg.locator('#oabLembrete').count() === 0, 'com a OAB cadastrada: nem convite nem lembrete ao voltar');
  ok(/OAB cadastrada/.test(await pg.locator('#cklBox').innerText()) && await pg.locator('#cklBox .cklir').count() === 0, 'e o passo "OAB cadastrada" aparece como feito na lista de primeiros passos'); await ctx.close();

  // ===== 2) pular: fecha, não grava nada, não insiste; fica o lembrete no Painel =====
  ({ pg, st, ctx } = await abrir(b));
  await pg.click('#oabPularB'); await pg.waitForTimeout(400);
  ok(await convite(pg).count() === 0 && st.posts.length === 0 && /Quando quiser, cadastre a OAB em Intimações/.test(await pg.locator('body').innerText()), '"Agora não": fecha sem gravar nada e diz onde fazer depois');
  await pg.reload(); await pg.waitForTimeout(3200);
  ok(await convite(pg).count() === 0, 'quem pulou não é interrompido de novo no próximo acesso');
  ok(/OAB cadastrada \(as intimações chegam aqui\)/.test(await pg.locator('#cklBox').innerText()) && /de 7/.test(await pg.locator('#cklBox h3').innerText()) && await pg.locator('#oabLembrete').count() === 0, 'a lista de primeiros passos ganha o passo da OAB (um lembrete só, não dois)', await pg.locator('#cklBox').innerText());
  await pg.screenshot({ path: S + '/fh/oab-2-passos.png' });
  await pg.locator('#cklBox .cklir').click(); await pg.waitForTimeout(700);
  ok(await pg.locator('#vw-intimacoes').isVisible() && await pg.locator('#oabNumP').isVisible(), 'clicar no passo leva pra Intimações, com o campo da OAB');
  ok(st.erros.length === 0, 'pular: sem erro de JS', st.erros); await ctx.close();
  // escritório antigo, que já dispensou a lista de primeiros passos: o lembrete vai na faixa do Painel
  ({ pg, st, ctx } = await abrir(b, { guardado: ['crm_cklok', 'crm_oab_visto_u-admin'] }));
  ok(await convite(pg).count() === 0 && await pg.locator('#oabLembrete').isVisible() && /Radar de intimações desligado/.test(await pg.locator('#oabLembrete').innerText()), 'sem a lista de primeiros passos: lembrete discreto na faixa do Painel');
  await pg.screenshot({ path: S + '/fh/oab-2-lembrete.png' });
  await pg.locator('#oabLembrete b').click(); await pg.waitForTimeout(700);
  ok(await pg.locator('#vw-intimacoes').isVisible() && await pg.locator('#oabNumP').isVisible(), 'clicar no lembrete leva pra Intimações');
  await pg.evaluate(() => irPara('painel')); await pg.waitForTimeout(900);
  await pg.locator('#oabLembrete button', { hasText: 'Não mostrar mais' }).click(); await pg.waitForTimeout(300);
  ok(await pg.locator('#oabLembrete').count() === 0 && await pg.locator('#vw-painel').isVisible(), '"Não mostrar mais" tira o lembrete sem sair do Painel');
  await pg.reload(); await pg.waitForTimeout(3200);
  ok(await pg.locator('#oabLembrete').count() === 0 && await convite(pg).count() === 0 && st.erros.length === 0, 'e ele não volta', st.erros); await ctx.close();

  // ===== 3) fechar no X também conta como "depois" =====
  ({ pg, st, ctx } = await abrir(b));
  await pg.locator('.modal .fechar').click(); await pg.reload(); await pg.waitForTimeout(3200);
  ok(await convite(pg).count() === 0 && await pg.locator('#cklBox .cklir').count() === 1, 'fechou no X: não insiste no próximo acesso, fica só o passo na lista'); await ctx.close();

  // ===== 4) quem NÃO é o dono do escritório não vê nada =====
  for (const [papel, nome] of [['comercial', 'SDR / comercial'], ['estagiario', 'estagiário'], ['secretaria', 'secretária'], ['financeiro', 'financeiro'], ['advogado', 'advogado da equipe']]) {
    ({ pg, st, ctx } = await abrir(b, { admin: false, papel }));
    ok(await convite(pg).count() === 0 && await pg.locator('#oabLembrete').count() === 0 && !/OAB cadastrada/.test(await pg.locator('#cklBox').innerText()) && /de 6/.test(await pg.locator('#cklBox h3').innerText()) && st.erros.length === 0, nome + ': entra normalmente — sem convite, sem lembrete e sem o passo da OAB', st.erros); await ctx.close();
  }
  ({ pg, st, ctx } = await abrir(b, { email: 'suporte+t1@henriquecer.crm' }));
  ok(await convite(pg).count() === 0 && await pg.locator('#oabLembrete').count() === 0, 'conta de suporte da agência: sem convite (quem decide é o escritório)'); await ctx.close();

  // ===== 5) casos em que não deve aparecer =====
  ({ pg, st, ctx } = await abrir(b, { oab: { oab: '15754', uf: 'AL' } }));
  ok(await convite(pg).count() === 0 && await pg.locator('#oabLembrete').count() === 0, 'escritório que já tem OAB: nada aparece'); await ctx.close();
  ({ pg, st, ctx } = await abrir(b, { pend: true }));
  ok(await convite(pg).count() === 0 && await pg.locator('#oabLembrete').count() === 0, 'banco ainda sem o radar de intimações: nada aparece'); await ctx.close();

  // ===== 6) primeiro acesso de verdade: o tour vem antes, o convite depois =====
  ({ pg, st, ctx } = await abrir(b, { tour: false }));
  ok(await pg.locator('#tourCard').isVisible() && await convite(pg).count() === 0, 'com o tour aberto, o convite espera (não aparece por cima)');
  await pg.evaluate(() => fecharTour()); await pg.waitForTimeout(1800);
  ok(await convite(pg).isVisible() && await pg.locator('#tourCard').count() === 0, 'terminou o tour: aí o convite aparece'); await ctx.close();

  // ===== 7) servidor recusa (OAB inválida) =====
  ({ pg, st, ctx } = await abrir(b, { erro: 'número de OAB inválido' }));
  await pg.fill('#oabNumB', '15754'); await pg.selectOption('#oabUfB', 'AL'); await pg.click('#oabBtB'); await pg.waitForTimeout(600);
  ok(/número de OAB inválido/.test(await pg.locator('#oabErrB').innerText()) && await convite(pg).isVisible() && await pg.locator('#oabBtB').isEnabled(), 'servidor recusou: mostra o motivo e deixa tentar de novo'); await ctx.close();

  // ===== 8) celular =====
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true }));
  ok(await convite(pg).isVisible() && await semRolagem(pg), 'celular (390): convite cabe na tela, sem rolagem lateral');
  const bx = await pg.evaluate(() => { const a = document.getElementById('oabBtB').getBoundingClientRect(), c = document.getElementById('oabPularB').getBoundingClientRect(); return { h1: Math.round(a.height), h2: Math.round(c.height), dentro: c.bottom <= window.innerHeight } });
  ok(bx.h1 >= 38 && bx.h2 >= 38 && bx.dentro, 'celular: os dois botões são fáceis de tocar e ficam dentro da tela', bx);
  await pg.screenshot({ path: S + '/fh/oab-3-celular.png' });
  await pg.locator('#oabPularB').tap(); await pg.waitForTimeout(400); await pg.reload(); await pg.waitForTimeout(3200);
  ok(await pg.locator('#cklBox .cklir').isVisible() && await semRolagem(pg) && st.erros.length === 0, 'celular: passo da OAB na lista do Painel, sem estourar a tela', st.erros);
  await pg.screenshot({ path: S + '/fh/oab-4-celular-lembrete.png' }); await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
