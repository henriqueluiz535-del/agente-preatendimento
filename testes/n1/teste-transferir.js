// Transferir o atendimento de um lead: clicando como a equipe (quem passa, quem recebe, o administrador)
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) process.exitCode = 1 };
const iso = min => new Date(Date.now() - min * 60000).toISOString();
const NOMES = { u1: 'Leo Souza', u2: 'Maria <b>Souza</b>', u3: 'João Lima', u9: 'Dr. Francisco' };
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, eu: 'u1', admin: false, conversas: 'edita', recurso: true, com: null, recusa: false }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel, locale: 'pt-BR' });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [], gets: [], com: { l1: o.com } };
  pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => d.accept());
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  const base = [
    { id: 'l1', nome: 'Saulo Pereira dos Santos Albuquerque', etapa: 'qualificado', area_juridica: 'trabalhista', resumo_caso: 'Horas extras não pagas.', conversation_id: 'c1', updated_at: iso(2), conversations: { contato: '5582999110001', status: 'encaminhado' } },
    { id: 'l2', nome: 'Carla Lima', etapa: 'novo', area_juridica: 'cível', conversation_id: 'c2', updated_at: iso(9), conversations: { contato: '5582999110002', status: 'ativo' } }];
  // a lista como o servidor entrega: quem não está com o atendimento (nem é administrador) recebe o lead sem a conversa
  const leads = () => base.map(l => { const com = st.com[l.id]; if (!com) return l; const x = { ...l, atendente_id: com, atendente_nome: NOMES[com], atendente_desde: iso(60), atendente_por: 'Leo Souza' };
    return (o.admin || com === o.eu) ? x : { ...x, conversation_id: null, conversations: null, atendimento_com_outro: true }; });
  await pg.route('**/api/**', async r => {
    const u = new URL(r.request().url()).pathname; const m = r.request().method(); const body = r.request().postData() ? JSON.parse(r.request().postData()) : null;
    if (m !== 'GET') st.posts.push([m, u, body]); else st.gets.push(u);
    if (u === '/api/crm/eu') return J(r, { id: o.eu, nome: NOMES[o.eu], email: 'x@x.com', admin: o.admin, papel: o.admin ? 'admin' : 'comercial', financeiro: 'nao', acessos: { comercial: 'edita', conversas: o.conversas, casos: 've', intimacoes: 'nao', agenda: 'edita', demandas: 'edita' } });
    if (u === '/api/crm/leads' && m === 'GET') return J(r, { leads: leads(), transferir: o.recurso });
    if (/^\/api\/crm\/leads\/l\d\/atendente$/.test(u)) { if (o.recusa) return J(r, { error: 'essa pessoa não responde em Conversas — libere o acesso dela em Equipe antes de transferir' }, 400);
      const id = u.split('/')[4]; st.com[id] = body.usuario_id || null; return J(r, { ok: true, atendente_id: st.com[id], atendente_nome: st.com[id] ? NOMES[st.com[id]] : null }); }
    if (u === '/api/crm/conversas/fechadas') return J(r, { disponivel: true, mensagens: true, fechadas: [] });
    if (u === '/api/crm/outros') return J(r, { conversas: [] });
    if (/\/mensagens$/.test(u) && m === 'GET') return J(r, { mensagens: [{ id: 'm1', role: 'user', content: 'Doutor, e as minhas horas extras?', created_at: iso(40) }] });
    if (/\/comentarios$/.test(u)) return J(r, { comentarios: [] });
    if (u === '/api/crm/whats/status') return J(r, { conectado: true });
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/origens') return J(r, { origens: [] });
    if (u === '/api/crm/time') return J(r, { membros: [{ id: 'u1', nome: NOMES.u1 }, { id: 'u2', nome: NOMES.u2 }, { id: 'u3', nome: NOMES.u3 }, { id: 'u9', nome: NOMES.u9 }], eu: o.eu, d3: true, admin: o.admin });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_cklok', '1'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(900);
  return { pg, st, ctx };
}
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const item = (pg, nome) => pg.locator('#wlitens .witem', { hasText: nome });
(async () => {
  const b = await chromium.launch();
  // ===== 1) antes do SQL =====
  let { pg, st, ctx } = await abrir(b, { recurso: false });
  await item(pg, 'Saulo').click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#wtransfBt').count() === 0 && await pg.locator('#wfichaBt').isVisible(), 'antes do SQL: sem botão de transferir; o resto do topo da conversa igual');
  await pg.locator('#wfichaBt').click(); await pg.waitForTimeout(200);
  ok(await pg.locator('#wfTransf').count() === 0 && st.erros.length === 0, 'nem na ficha; sem erro de JS', st.erros); await ctx.close();

  // ===== 2) o Leo passa o atendimento pra Maria =====
  ({ pg, st, ctx } = await abrir(b));
  await item(pg, 'Saulo').click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#wtransfBt').isVisible() && /Transferir/.test(await pg.locator('#wtransfBt').innerText()) && !(await pg.locator('#wtransfBt').evaluate(e => e.classList.contains('on'))), 'conversa sem responsável: botão "Transferir" no topo');
  await pg.locator('#wtransfBt').click(); await pg.waitForTimeout(500);
  let t = await pg.locator('#modal .modal').innerText();
  ok(/Transferir atendimento/.test(t) && /só ela e o administrador/.test(t) && /continua no funil/.test(t) && await pg.locator('#tr_pq .pq').count() === 4 && /Leo Souza \(eu\)/.test(t), 'a janela explica o que acontece e lista a equipe (eu inclusive, pra pegar pra mim)', t);
  ok(await pg.locator('#tr_pq .pq b').count() === 0 && /Maria <b>Souza<\/b>/.test(t), 'nome com HTML entra como texto');
  ok(await pg.locator('#tr_bt').isDisabled() && await pg.locator('#tr_dev').count() === 0, 'sem escolher ninguém, o botão fica travado; e não há "devolver" (não está com ninguém)');
  await pg.locator('#tr_pq .pq', { hasText: 'Maria' }).click(); await pg.waitForTimeout(150);
  ok(await pg.locator('#tr_bt').isEnabled() && /sai da sua lista/.test(await pg.locator('#tr_av').innerText()), 'escolhi a Maria: avisa que a conversa sai da minha lista');
  await pg.screenshot({ path: S + '/fh/transf-1-janela.png' });
  await pg.click('#tr_bt'); await pg.waitForTimeout(1200);
  let p = st.posts.find(x => x[1] === '/api/crm/leads/l1/atendente');
  ok(p && p[2].usuario_id === 'u2' && await pg.locator('#modal .modal').count() === 0, 'transferir manda a pessoa escolhida', p);
  ok(await item(pg, 'Saulo').count() === 0 && await item(pg, 'Carla').count() === 1 && await pg.locator('#wmsg').count() === 0, 'a conversa do Saulo sai da minha lista e fecha na tela; as outras continuam');
  ok(/transferido para Maria/.test(await pg.locator('body').innerText()), 'aviso na tela: transferido para Maria');
  // no Funil o lead continua, com o aviso de com quem está
  await pg.evaluate(() => irPara('funil')); await pg.waitForTimeout(800);
  const card = pg.locator('#vw-funil .leadc', { hasText: 'Saulo' });
  t = await card.innerText();
  ok(await card.count() === 1 && /Atendimento com Maria <b>Souza<\/b>/.test(t) && /só pra essa pessoa e pro administrador/.test(t) && await card.locator('.atcom b b').count() === 0, 'Funil: o lead continua lá, com "Atendimento com Maria…"', t);
  await pg.screenshot({ path: S + '/fh/transf-2-funil.png' });
  const nG = st.gets.filter(g => /l1\/mensagens/.test(g)).length;
  await card.click(); await pg.waitForTimeout(600);
  t = await pg.locator('#modal .modal').innerText();
  ok(/Atendimento com Maria/.test(t) && st.gets.filter(g => /l1\/mensagens/.test(g)).length === nG && !/Carregando conversa/.test(t) && !/Erro/.test(t), 'cartão do lead: mostra com quem está e nem tenta carregar a conversa', t.slice(0, 200));
  ok(st.erros.length === 0, 'quem passou: sem erro de JS', st.erros); await ctx.close();

  // ===== 3) a Maria (que recebeu) =====
  ({ pg, st, ctx } = await abrir(b, { eu: 'u2', com: 'u2' }));
  ok(/com você/.test(await item(pg, 'Saulo').innerText()), 'pra Maria: a conversa aparece na lista com a marca "com você"');
  await item(pg, 'Saulo').click(); await pg.waitForTimeout(600);
  ok(/Com você/.test(await pg.locator('#wtransfBt').innerText()) && await pg.locator('#wtransfBt').evaluate(e => e.classList.contains('on')) && await pg.locator('#wmsg').isVisible(), 'no topo: "Com você", em destaque; e ela responde normalmente');
  await pg.locator('#wtransfBt').click(); await pg.waitForTimeout(500);
  t = await pg.locator('#modal .modal').innerText();
  ok(/Hoje está com você/.test(t) && /passado por Leo Souza/.test(t) && await pg.locator('#tr_dev').isVisible() && await pg.locator('#tr_pq .pq').count() === 3, 'a janela mostra que está com ela, quem passou, o botão de devolver e as outras pessoas', t);
  await pg.click('#tr_dev'); await pg.waitForTimeout(1200);
  p = st.posts.find(x => x[1] === '/api/crm/leads/l1/atendente');
  ok(p && p[2].usuario_id === null && /devolvido pra equipe/.test(await pg.locator('body').innerText()), 'devolver manda "ninguém" e avisa na tela', p);
  ok(/Transferir/.test(await pg.locator('#wtransfBt').innerText()) && !/com você/.test(await item(pg, 'Saulo').innerText()) && await pg.locator('#wmsg').isVisible(), 'depois de devolver: a conversa continua aberta pra ela, agora sem responsável');
  ok(st.erros.length === 0, 'quem recebeu: sem erro de JS', st.erros); await ctx.close();

  // ===== 4) o administrador =====
  ({ pg, st, ctx } = await abrir(b, { eu: 'u9', admin: true, com: 'u2' }));
  ok(/com Maria/.test(await item(pg, 'Saulo').innerText()), 'administrador: vê a conversa na lista, marcada "com Maria"');
  await item(pg, 'Saulo').click(); await pg.waitForTimeout(600);
  ok(/Com Maria/.test(await pg.locator('#wtransfBt').innerText()), 'no topo: "Com Maria"');
  await pg.locator('#wtransfBt').click(); await pg.waitForTimeout(500);
  await pg.locator('#tr_pq .pq', { hasText: 'João' }).click(); await pg.waitForTimeout(150);
  ok(!(await pg.locator('#tr_av').isVisible()), 'administrador não recebe o aviso de "sai da sua lista" (ele continua vendo)');
  await pg.click('#tr_bt'); await pg.waitForTimeout(1200);
  ok(st.posts.some(x => x[2] && x[2].usuario_id === 'u3') && /Com João/.test(await pg.locator('#wtransfBt').innerText()) && await pg.locator('#wmsg').isVisible(), 'passa da Maria pro João e continua com a conversa aberta');
  ok(st.erros.length === 0, 'administrador: sem erro de JS', st.erros); await ctx.close();

  // ===== 5) servidor recusou / quem só consulta =====
  ({ pg, st, ctx } = await abrir(b, { recusa: true }));
  await item(pg, 'Saulo').click(); await pg.waitForTimeout(600); await pg.locator('#wtransfBt').click(); await pg.waitForTimeout(500);
  await pg.locator('#tr_pq .pq', { hasText: 'João' }).click(); await pg.click('#tr_bt'); await pg.waitForTimeout(600);
  ok(/não responde em Conversas/.test(await pg.locator('#tr_erro').innerText()) && await pg.locator('#tr_bt').isEnabled() && await pg.locator('#modal .modal').count() === 1 && await item(pg, 'Saulo').count() === 1, 'servidor recusou: o motivo aparece na janela, nada muda e dá pra escolher outra pessoa'); await ctx.close();
  ({ pg, st, ctx } = await abrir(b, { conversas: 've' }));
  await item(pg, 'Saulo').click(); await pg.waitForTimeout(600);
  ok(await pg.locator('#wtransfBt').count() === 0, 'quem só consulta Conversas não tem o botão de transferir'); await ctx.close();

  // ===== 6) celular =====
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true }));
  await item(pg, 'Saulo').tap(); await pg.waitForTimeout(700);
  ok(!(await pg.locator('#wtransfBt').isVisible()) && await semRolagem(pg), 'celular: o topo da conversa não ganha mais um botão (cabe como antes)');
  await pg.locator('#wfichaBt').tap(); await pg.waitForTimeout(300);
  ok(await pg.locator('#wfTransf').isVisible() && /Transferir atendimento/.test(await pg.locator('#wfTransf').innerText()), 'celular: "Transferir atendimento" fica dentro da Ficha');
  await pg.locator('#wfTransf').tap(); await pg.waitForTimeout(500);
  ok(await pg.locator('#tr_pq .pq').count() === 4 && await semRolagem(pg), 'celular: a janela de transferir abre e cabe na tela');
  await pg.screenshot({ path: S + '/fh/transf-3-celular.png' });
  await pg.locator('#tr_pq .pq', { hasText: 'Maria' }).tap(); await pg.locator('#tr_bt').tap(); await pg.waitForTimeout(1200);
  ok(st.posts.some(x => x[2] && x[2].usuario_id === 'u2') && await pg.locator('.walist').isVisible() && await item(pg, 'Saulo').count() === 0, 'celular: transfere e volta pra lista, sem a conversa que saiu');
  ok(st.erros.length === 0, 'celular: sem erro de JS', st.erros); await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
