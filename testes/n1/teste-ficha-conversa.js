// Ficha do lead dentro da conversa: etapa, resumo do caso e observações sem sair de Conversas
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) process.exitCode = 1 };
const iso = min => new Date(Date.now() - min * 60000).toISOString();
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, comercial: 'edita', casos: 'edita', admin: true, falha: false }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel, locale: 'pt-BR' });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [] };
  st.dialogos = []; st.aceitar = true;
  pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => { st.dialogos.push(d.message()); st.aceitar ? d.accept() : d.dismiss(); });
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  const leads = [
    { id: 'l1', nome: 'Maria Aparecida dos Santos Oliveira Albuquerque de Vasconcelos', etapa: 'qualificado', area_juridica: 'previdenciário', origem: 'Instagram', urgencia: 'alta', resumo_caso: 'Aposentadoria negada pelo INSS em março. <img src=x onerror=alert(1)> Tem 28 anos de contribuição.', notas: 'Prefere ligação depois das 18h.', conversation_id: 'c1', updated_at: iso(2), conversations: { contato: '5582999110001', status: 'encaminhado' } },
    { id: 'l2', nome: 'Saulo Pereira', etapa: 'novo', area_juridica: 'trabalhista', conversation_id: 'c2', updated_at: iso(9), conversations: { contato: '5582999110002', status: 'ativo' } }];
  const msgs = [{ id: 'm1', role: 'user', content: 'Doutor, quando é a nossa reunião?', created_at: iso(40) }, { id: 'm2', role: 'advogado', origem: 'crm', wa_id: 'WA2', content: 'Amanhã às 10h.', created_at: iso(30) }];
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method();
    const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Leo', email: 'l@x.com', admin: o.admin, papel: o.admin ? 'admin' : 'sdr', financeiro: 'nao', acessos: { comercial: o.comercial, conversas: 'edita', casos: o.casos, intimacoes: 'nao', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/leads') return J(r, { leads });
    if (u === '/api/crm/conversas/fechadas') return J(r, { disponivel: true, mensagens: true, fechadas: [] });
    if (u === '/api/crm/outros') return J(r, { conversas: [] });
    if (/\/mensagens$/.test(u) && m === 'GET') return J(r, { mensagens: msgs });
    if (/^\/api\/crm\/leads\/l\d$/.test(u) && m === 'PATCH') { if (o.falha) return J(r, { error: 'Sem permissão para editar este lead' }, 403); return J(r, { ok: true }); }
    if (/\/comentarios$/.test(u)) return J(r, { comentarios: [] });
    if (u === '/api/crm/whats/status') return J(r, { conectado: true });
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/origens') return J(r, { origens: [] });
    if (u === '/api/crm/time') return J(r, { membros: [{ id: 'u1', nome: 'Leo' }], eu: 'u1', d3: true, admin: o.admin });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.15'); localStorage.setItem('crm_nov_visto', '2.7.15'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_cklok', '1'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(900);
  return { pg, st, ctx };
}
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const dentro = (pg) => pg.evaluate(() => { const f = document.getElementById('wficha').getBoundingClientRect(), c = document.querySelector('.wachat').getBoundingClientRect(); return f.left >= c.left - 1 && f.right <= c.right + 1 && f.top >= c.top && f.bottom <= c.bottom + 1 && f.width > 240; });
(async () => {
  const b = await chromium.launch();
  // ===== 1) notebook, quem edita =====
  let { pg, st, ctx } = await abrir(b);
  ok(await pg.locator('#wfichaBt').count() === 0, 'sem conversa aberta: não há botão Ficha');
  await pg.locator('#wlitens .witem', { hasText: 'Maria Aparecida' }).click(); await pg.waitForTimeout(700);
  ok(await pg.locator('#wfichaBt').isVisible() && /Ficha/.test(await pg.locator('#wfichaBt').innerText()), 'conversa aberta: botão "Ficha" no topo, ao lado de Agendar');
  ok(await pg.locator('#wficha').count() === 0, 'a ficha começa fechada (não atrapalha a conversa)');
  await pg.locator('#wfichaBt').click(); await pg.waitForTimeout(300);
  let t = await pg.locator('#wficha').innerText();
  ok(/Ficha do lead/.test(t) && /previdenciário/.test(t) && /Instagram/.test(t) && /urgente/.test(t), 'abre a ficha com área, origem e urgência', t);
  ok(/Aposentadoria negada pelo INSS/.test(t) && await pg.locator('#wficha img').count() === 0, 'mostra o resumo do caso (HTML entra como texto)');
  ok(await pg.locator('#wf_notas').inputValue() === 'Prefere ligação depois das 18h.', 'as observações já gravadas aparecem na conversa', await pg.locator('#wf_notas').inputValue());
  ok(await pg.locator('#wf_et').inputValue() === 'qualificado', 'a etapa atual vem selecionada');
  ok(await dentro(pg) && await semRolagem(pg), 'a ficha cabe dentro da área da conversa, sem rolagem lateral');
  ok(await pg.locator('#watxt, .wacomp textarea, .wain textarea').first().isVisible().catch(() => false) || await pg.locator('.wachat textarea').count() >= 1, 'a caixa de resposta continua na tela');
  await pg.screenshot({ path: S + '/fh/ficha-1-conversa.png' });
  // salvar observações
  await pg.fill('#wf_notas', 'Prefere ligação depois das 18h.\nFilha (Ana) acompanha o caso.'); await pg.click('#wf_bt'); await pg.waitForTimeout(500);
  let p = st.posts.find(x => x[0] === 'PATCH' && x[1] === '/api/crm/leads/l1');
  ok(p && /Filha \(Ana\) acompanha/.test(p[2].notas) && Object.keys(p[2]).length === 1, 'Salvar observações grava só as notas do lead', p);
  ok(/Salvo/.test(await pg.locator('#wf_st').innerText()) && await pg.locator('#wficha').count() === 1, 'mostra "Salvo" e a ficha continua aberta');
  // mesma nota aparece na ficha completa (Funil)
  ok(await pg.evaluate(() => LEADS.find(x => x.id === 'l1').notas.indexOf('Filha (Ana)') > 0), 'a observação nova vale também pra ficha do Funil');
  // mudar etapa
  st.posts.length = 0;
  await pg.selectOption('#wf_et', 'reuniao_agendada').catch(async () => { const v = await pg.evaluate(() => ETAPAS.map(e => e[0])); await pg.selectOption('#wf_et', v.find(x => x !== 'qualificado' && x !== 'fechado' && x !== 'perdido' && x !== 'novo')); });
  await pg.waitForTimeout(500);
  p = st.posts.find(x => x[0] === 'PATCH' && x[1] === '/api/crm/leads/l1');
  ok(p && p[2].etapa && p[2].etapa !== 'qualificado', 'mudar a etapa na ficha move o lead no funil', p);
  // fechado abre o formulário de fechamento (não grava direto)
  st.posts.length = 0;
  await pg.selectOption('#wf_et', 'fechado'); await pg.waitForTimeout(500);
  ok(await pg.locator('#modal .modal').count() === 1 && !st.posts.some(x => x[0] === 'PATCH') && await pg.locator('#wficha').count() === 0, 'escolher "fechado" abre o formulário de fechamento, sem gravar nada antes', st.posts);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  if (await pg.locator('#modal .modal').count()) { await pg.locator('#modal .modal > .fechar').click().catch(() => {}); await pg.waitForTimeout(300); }
  // trocar de conversa fecha a ficha
  await pg.locator('#wfichaBt').click(); await pg.waitForTimeout(200);
  ok(await pg.locator('#wficha').count() === 1, 'reabre pelo botão');
  await pg.locator('#wlitens .witem', { hasText: 'Saulo' }).click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#wficha').count() === 0, 'trocar de conversa fecha a ficha (não mistura lead)');
  await pg.locator('#wfichaBt').click(); await pg.waitForTimeout(200);
  t = await pg.locator('#wficha').innerText();
  ok(/trabalhista/.test(t) && !/Resumo do caso/.test(t) && await pg.locator('#wf_notas').inputValue() === '', 'lead sem resumo e sem notas: ficha enxuta, campo vazio pronto pra escrever', t);
  // ficha completa
  await pg.locator('#wficha .wfmais button').first().click(); await pg.waitForTimeout(500);
  ok(await pg.locator('#modal .modal').count() === 1 && /Saulo Pereira/.test(await pg.locator('#modal .modal').innerText()), '"Ficha completa" abre o cartão inteiro do lead');
  await pg.locator('#modal .modal > .fechar').click().catch(() => {}); await pg.waitForTimeout(300);
  // observação digitada e não salva: trocar de conversa pergunta antes de jogar fora
  await pg.locator('#wfichaBt').click(); await pg.waitForTimeout(200); await pg.fill('#wf_notas', 'não pode sumir');
  st.aceitar = false; st.dialogos.length = 0;
  await pg.locator('#wlitens .witem', { hasText: 'Maria Aparecida' }).click(); await pg.waitForTimeout(500);
  ok(st.dialogos.length === 1 && /sem salvar as observações/.test(st.dialogos[0]) && await pg.locator('#wf_notas').inputValue() === 'não pode sumir' && await pg.evaluate(() => CHAT_ATUAL) === 'l2', 'observação não salva + trocar de conversa: pergunta; dizendo não, fica tudo como está', st.dialogos);
  await pg.locator('#wficha .wfx').click(); await pg.waitForTimeout(200);
  ok(st.dialogos.length === 2 && await pg.locator('#wficha').count() === 1, 'o X também pergunta');
  await pg.click('#wf_bt'); await pg.waitForTimeout(500); await pg.locator('#wficha .wfx').click(); await pg.waitForTimeout(200);
  ok(st.dialogos.length === 2 && await pg.locator('#wficha').count() === 0, 'depois de salvar, fecha sem perguntar');
  st.aceitar = true;
  // X fecha
  await pg.locator('#wfichaBt').click(); await pg.waitForTimeout(200); await pg.locator('#wficha .wfx').click(); await pg.waitForTimeout(200);
  ok(await pg.locator('#wficha').count() === 0, 'o X fecha a ficha');
  ok(st.erros.length === 0, 'notebook: sem erro de JS', st.erros);
  await ctx.close();

  // ===== 2) erro ao salvar =====
  ({ pg, st, ctx } = await abrir(b, { falha: true }));
  await pg.locator('#wlitens .witem', { hasText: 'Maria Aparecida' }).click(); await pg.waitForTimeout(600);
  await pg.locator('#wfichaBt').click(); await pg.waitForTimeout(200);
  await pg.fill('#wf_notas', 'texto que não pode sumir'); await pg.click('#wf_bt'); await pg.waitForTimeout(500);
  ok(await pg.locator('#wf_notas').inputValue() === 'texto que não pode sumir' && !/Salvo/.test(await pg.locator('#wf_st').innerText()) && await pg.locator('#wf_bt').isEnabled(), 'servidor recusou: o texto fica no campo, sem "Salvo", e dá pra tentar de novo');
  await pg.selectOption('#wf_et', 'novo'); await pg.waitForTimeout(500);
  ok(await pg.locator('#wf_et').inputValue() === 'qualificado', 'etapa recusada volta pra anterior');
  ok(st.erros.length === 0, 'erro: sem erro de JS', st.erros);
  await ctx.close();

  // ===== 3) usuário só de consulta =====
  ({ pg, st, ctx } = await abrir(b, { admin: false, comercial: 've', casos: 've' }));
  await pg.locator('#wlitens .witem', { hasText: 'Maria Aparecida' }).click(); await pg.waitForTimeout(600);
  await pg.locator('#wfichaBt').click(); await pg.waitForTimeout(200);
  ok(await pg.locator('#wf_bt').count() === 0 && await pg.locator('#wf_et').count() === 0 && await pg.locator('#wf_notas').getAttribute('readonly') !== null, 'só consulta: vê a ficha, sem botão de salvar nem troca de etapa');
  ok(/só de consulta/.test(await pg.locator('#wficha').innerText()), 'e o aviso explica por quê');
  ok(st.erros.length === 0, 'consulta: sem erro de JS', st.erros);
  await ctx.close();

  // ===== 4) celular =====
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true }));
  await pg.locator('#wlitens .witem', { hasText: 'Maria Aparecida' }).tap(); await pg.waitForTimeout(700);
  const bt = await pg.locator('#wfichaBt').boundingBox();
  ok(bt && bt.x >= 0 && bt.x + bt.width <= 390 && await semRolagem(pg), 'celular: botão da ficha cabe no topo, mesmo com nome comprido', bt);
  await pg.locator('#wfichaBt').tap(); await pg.waitForTimeout(300);
  ok(await dentro(pg) && await semRolagem(pg), 'celular: a ficha abre dentro da tela');
  await pg.screenshot({ path: S + '/fh/ficha-2-celular.png' });
  await pg.fill('#wf_notas', 'Nota pelo celular'); await pg.locator('#wf_bt').tap(); await pg.waitForTimeout(500);
  ok(st.posts.some(x => x[0] === 'PATCH' && x[2] && x[2].notas === 'Nota pelo celular'), 'celular: salva a observação');
  await pg.locator('.wvoltar').first().tap(); await pg.waitForTimeout(400);
  ok(await pg.locator('#wficha').count() === 0, 'celular: voltar pra lista fecha a ficha');
  ok(st.erros.length === 0, 'celular: sem erro de JS', st.erros);
  await b.close();
  console.log(process.exitCode ? 'HOUVE FALHA' : 'TUDO OK');
})();
