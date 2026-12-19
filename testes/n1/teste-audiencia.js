// Audiências: destaque no Painel, criar a partir da demanda e avisar o cliente pelo WhatsApp
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 320))); if (!c) process.exitCode = 1 };
const em = (dias, h, m) => { const d = new Date(); d.setDate(d.getDate() + dias); d.setHours(h, m || 0, 0, 0); return d.toISOString(); };
const diaISO = (dias) => { const d = new Date(); d.setDate(d.getDate() + dias); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
async function abrir(b, o) {
  o = Object.assign({ w: 1366, h: 768, cel: false, semAud: false, agenda: 'edita', conversas: 'edita', admin: true }, o || {});
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, isMobile: !!o.cel, hasTouch: !!o.cel, locale: 'pt-BR' });
  const pg = await ctx.newPage(); const st = { erros: [], posts: [] };
  pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => d.accept());
  const leads = [{ id: 'l1', nome: 'Maria Souza Albuquerque', etapa: 'fechado', conversation_id: 'c1', conversations: { contato: '5582999110001', status: 'ativo' } }, { id: 'l2', nome: 'João Sem Zap', etapa: 'fechado' }];
  st.evs = o.semAud ? [] : [
    { id: 'e1', tipo: 'audiencia', titulo: 'Audiência de instrução — Maria x INSS', inicio: em(1, 9, 30), local: '2ª Vara Federal de Maceió', notas: '', status: 'pendente', lead_id: 'l1', leads: { nome: 'Maria Souza Albuquerque' } },
    { id: 'e2', tipo: 'audiencia', titulo: 'Audiência de conciliação <b>x</b>', inicio: em(20, 14, 0), local: 'Meet', notas: '', status: 'pendente', lead_id: 'l2', leads: { nome: 'João Sem Zap' } },
    { id: 'e3', tipo: 'reuniao', titulo: 'Reunião com cliente novo', inicio: em(2, 10, 0), local: 'Meet', status: 'pendente' },
    { id: 'e4', tipo: 'audiencia', titulo: 'Audiência já feita', inicio: em(3, 10, 0), local: 'Fórum', status: 'realizada', concluido: true }];
  const dems = [{ id: 'd1', titulo: 'Preparar audiência da Maria', status: 'a_fazer', prazo: diaISO(12), criado_por: 'u1', criado_por_nome: 'Dr. Francisco', envolvidos: ['u1'], responsavel: 'Francisco', visibilidade: 'todos', lead_id: 'l1', leads: { nome: 'Maria Souza Albuquerque' }, created_at: em(-2, 10, 0) }];
  const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
  await pg.route('**/api/**', async r => {
    const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method(); const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u, body]);
    if (u === '/api/crm/eu') return J(r, { id: 'u1', nome: 'Dr. Francisco', email: 'f@x.com', admin: o.admin, papel: o.admin ? 'admin' : 'advogado', financeiro: 'edita', acessos: { comercial: 'edita', conversas: o.conversas, casos: 'edita', intimacoes: 'edita', agenda: o.agenda, demandas: 'edita' } });
    if (u === '/api/crm/leads') return J(r, { leads });
    if (u === '/api/crm/modulos') return J(r, { modulos: {}, catalogo: [] });
    if (u === '/api/crm/time') return J(r, { membros: [{ id: 'u1', nome: 'Dr. Francisco' }], eu: 'u1', d3: true, admin: true });
    if (u === '/api/crm/dashboard') return J(r, { periodo_dias: 7, kpis: { leads_novos: 12, em_triagem: 2, reunioes_agendadas: 1, reunioes_realizadas: 3, fechadas: 1, tempo_medio_min: 5 }, serie: [{ dia: '2026-12-14', total: 3 }], reunioes_semana: [], honorarios: { inicial_recebido: 0, inicial_total: 0, finais_estimados: 0, contratos: 0 }, origens: {} });
    if (u === '/api/crm/eventos' && m === 'GET') { const de = url.searchParams.get('de'), ate = url.searchParams.get('ate'); return J(r, { eventos: st.evs.filter(e => (!de || e.inicio >= de) && (!ate || e.inicio <= ate)) }); }
    if (/^\/api\/crm\/eventos\//.test(u) && m === 'DELETE') { st.evs = st.evs.filter(x => !u.endsWith('/' + x.id)); return J(r, { ok: true }); }
    if (u === '/api/crm/eventos' && m === 'POST') { const e = { id: 'n' + st.evs.length, status: 'pendente', ...body, leads: body.lead_id ? { nome: leads.find(l => l.id === body.lead_id).nome } : null }; st.evs.push(e); return J(r, { evento: e }); }
    if (/^\/api\/crm\/eventos\//.test(u) && m === 'PATCH') { const e = st.evs.find(x => u.endsWith('/' + x.id)); if (e) Object.assign(e, body); return J(r, { ok: true }); }
    if (u === '/api/crm/demandas' && m === 'GET') return J(r, { demandas: dems, eu: 'u1', admin: true, d3: true });
    if (/\/demandas\/d1\/historico$/.test(u)) return J(r, { d3: true, eventos: [], comentarios: [] });
    return J(r, { ok: true });
  });
  await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.15'); localStorage.setItem('crm_nov_visto', '2.7.15'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_esc', 'Mendes Advocacia'); localStorage.setItem('crm_cklok', '1'); });
  await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(2600);
  return { pg, st, ctx };
}
const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
(async () => {
  const b = await chromium.launch();
  // ===== 1) Painel =====
  let { pg, st, ctx } = await abrir(b);
  let t = await pg.locator('#audBox').innerText();
  ok(await pg.locator('#audBox .audrow').count() === 2 && /Próximas audiências/.test(t) && /2 marcadas/.test(t), 'Painel: bloco "Próximas audiências" com as 2 que estão por vir', t);
  ok(/Audiência de instrução — Maria x INSS/.test(t) && /amanhã/.test(t) && /09:30/.test(t) && /2ª Vara Federal de Maceió/.test(t) && /Maria Souza Albuquerque/.test(t), 'cada audiência mostra título, quando falta, hora, local e cliente', t);
  ok(/em 20 dias/.test(t) && !/Reunião com cliente novo/.test(t) && !/Audiência já feita/.test(t), 'reunião comum e audiência já realizada não entram no bloco');
  ok(await pg.locator('#audBox .audrow').first().locator('.audq.perto').count() === 1 && await pg.locator('#audBox .audrow').nth(1).locator('.audq.perto').count() === 0, 'a de amanhã vem destacada; a distante, não');
  ok(await pg.locator('#audBox b', { hasText: 'conciliação' }).locator('b').count() === 0 && /<b>x<\/b>/.test(t), 'título com HTML entra como texto');
  const pos = await pg.evaluate(() => { const a = document.getElementById('audBox').getBoundingClientRect(), k = document.querySelector('.kpis').getBoundingClientRect(); return { aud: Math.round(a.top), kpis: Math.round(k.top) } });
  ok(pos.aud < pos.kpis && pos.aud < 320, 'o bloco fica no alto do Painel, antes dos números', pos);
  await pg.screenshot({ path: S + '/fh/aud-1-painel.png' });
  // abrir pela linha e avisar o cliente
  await pg.locator('#audBox .audrow').first().click(); await pg.waitForTimeout(400);
  ok(/Audiência/.test(await pg.locator('.modal h3').innerText()) && await pg.locator('#evAvisar').isVisible(), 'clicar na audiência abre o compromisso, com o botão Avisar cliente');
  await pg.locator('#evAvisar').click(); await pg.waitForTimeout(400);
  const msg = await pg.locator('#ae_tx').inputValue();
  ok(/^Olá, Maria! Tudo bem\?/.test(msg) && /a sua audiência está marcada/.test(msg) && /\d{2}\/\d{2}\/\d{4}, às 09:30/.test(msg) && /Local: 2ª Vara Federal de Maceió/.test(msg) && /Mendes Advocacia$/.test(msg.trim()), 'mensagem pronta: primeiro nome, dia da semana e data, hora, local e o nome do escritório', msg);
  await pg.fill('#ae_tx', msg + '\nLeve um documento com foto.'); await pg.click('#ae_bt'); await pg.waitForTimeout(800);
  const env = st.posts.find(p => p[1] === '/api/crm/leads/l1/responder');
  ok(env && /Leve um documento com foto/.test(env[2].texto) && await pg.locator('#modal .modal').count() === 0, 'envia pelo WhatsApp do escritório o texto como o advogado deixou', env);
  const pt = st.posts.find(p => p[0] === 'PATCH' && p[1] === '/api/crm/eventos/e1');
  ok(pt && /Cliente avisado pelo WhatsApp em \d\d\/\d\d às \d\d:\d\d/.test(pt[2].notas), 'e fica anotado no compromisso que o cliente foi avisado', pt);
  await pg.locator('#audBox .audrow').first().click(); await pg.waitForTimeout(400);
  ok(/Avisar de novo/.test(await pg.locator('#evAvisar').innerText()), 'reabrindo: o botão vira "Avisar de novo"');
  await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(200);
  // cliente sem WhatsApp: sem botão
  await pg.locator('#audBox .audrow').nth(1).click(); await pg.waitForTimeout(400);
  ok(await pg.locator('#evAvisar').count() === 0, 'cliente sem conversa no WhatsApp: o botão de avisar não aparece');
  await pg.locator('#modal .modal > .fechar').click(); await pg.waitForTimeout(200);
  ok(st.erros.length === 0, 'Painel: sem erro de JS', st.erros);

  // ===== 2) criar audiência a partir da demanda =====
  await pg.evaluate(() => irPara('demandas')); await pg.waitForTimeout(900);
  await pg.evaluate(() => abrirDemanda('d1')); await pg.waitForTimeout(600);
  ok(await pg.locator('#dmAud').isVisible(), 'a demanda tem o botão Criar audiência');
  await pg.locator('#dmAud').click(); await pg.waitForTimeout(500);
  ok(await pg.locator('#a_tipo').inputValue() === 'audiencia' && await pg.locator('#a_tit').inputValue() === 'Audiência — Maria Souza Albuquerque' && await pg.locator('#a_lead').inputValue() === 'l1' && await pg.locator('#a_data').inputValue() === '' && /Criada a partir da demanda: Preparar audiência da Maria/.test(await pg.locator('#a_notas').inputValue()), 'abre o agendamento já como audiência, com o cliente e a origem nas notas; a data fica em branco (o prazo da demanda não é a data da audiência)', [await pg.locator('#a_tit').inputValue(), await pg.locator('#a_data').inputValue()]);
  await pg.click('#a_bt_nao_existe', { timeout: 200 }).catch(() => {});
  await pg.locator('.modal button', { hasText: 'Salvar' }).click(); await pg.waitForTimeout(300);
  ok(/Preencha título, data e hora/.test(await pg.locator('#a_erro').innerText()), 'sem data e hora: pede pra preencher');
  await pg.fill('#a_data', diaISO(75)); await pg.fill('#a_hora', '14:30'); await pg.fill('#a_loc', '3ª Vara do Trabalho de Maceió — sala 2');
  await pg.screenshot({ path: S + '/fh/aud-2-demanda.png' });
  await pg.locator('.modal button', { hasText: 'Salvar' }).click(); await pg.waitForTimeout(1100);
  const cr = st.posts.find(p => p[0] === 'POST' && p[1] === '/api/crm/eventos');
  ok(cr && cr[2].tipo === 'audiencia' && cr[2].lead_id === 'l1' && cr[2].local === '3ª Vara do Trabalho de Maceió — sala 2', 'salva a audiência com o local escrito à mão (vara e sala)', cr && cr[2]);
  ok(await pg.locator('#ae_tx').isVisible() && /3ª Vara do Trabalho de Maceió — sala 2/.test(await pg.locator('#ae_tx').inputValue()) && /às 14:30/.test(await pg.locator('#ae_tx').inputValue()), 'logo depois de salvar, já oferece avisar o cliente, com o texto pronto');
  // a audiência é daqui a 75 dias (fora do mês que a Agenda carrega): o envio tem de funcionar mesmo assim
  await pg.waitForTimeout(900); await pg.click('#ae_bt'); await pg.waitForTimeout(800);
  const envLonge = st.posts.filter(p => p[1] === '/api/crm/leads/l1/responder' && /às 14:30/.test(p[2].texto));
  ok(envLonge.length === 1 && await pg.locator('#modal .modal').count() === 0, 'audiência distante (75 dias): o aviso é enviado normalmente', [envLonge.length, await pg.locator('#ae_err').innerText().catch(() => '')]);
  // de novo, agora recusando
  await pg.evaluate(() => abrirDemanda('d1')); await pg.waitForTimeout(500); await pg.locator('#dmAud').click(); await pg.waitForTimeout(400);
  await pg.fill('#a_data', diaISO(30)); await pg.fill('#a_hora', '09:00'); await pg.locator('.modal button', { hasText: 'Salvar' }).click(); await pg.waitForTimeout(1100);
  const nEnv = st.posts.filter(p => /responder$/.test(p[1])).length;
  await pg.locator('.modal button', { hasText: 'Agora não' }).click(); await pg.waitForTimeout(300);
  ok(await pg.locator('#modal .modal').count() === 0 && st.posts.filter(p => /responder$/.test(p[1])).length === nEnv, '"Agora não": fecha sem mandar nada');
  ok(st.erros.length === 0, 'demanda → audiência: sem erro de JS', st.erros); await ctx.close();

  // ===== 3) quem não pode responder em Conversas / sem audiência / sem Agenda =====
  ({ pg, st, ctx } = await abrir(b, { admin: false, conversas: 've' }));
  await pg.locator('#audBox .audrow').first().click(); await pg.waitForTimeout(400);
  ok(await pg.locator('#evAvisar').count() === 0, 'quem só consulta Conversas vê a audiência, mas não tem o botão de mandar mensagem'); await ctx.close();
  ({ pg, st, ctx } = await abrir(b, { semAud: true }));
  ok((await pg.locator('#audBox').innerText()).trim() === '' && st.erros.length === 0, 'sem audiência marcada: o bloco nem aparece', st.erros); await ctx.close();
  ({ pg, st, ctx } = await abrir(b, { admin: false, agenda: 'nao' }));
  ok((await pg.locator('#audBox').innerText()).trim() === '', 'quem não tem acesso à Agenda não vê o bloco'); await ctx.close();

  ({ pg, st, ctx } = await abrir(b, { admin: false, agenda: 've' }));
  await pg.evaluate(() => irPara('demandas')); await pg.waitForTimeout(900); await pg.evaluate(() => abrirDemanda('d1')); await pg.waitForTimeout(600);
  ok(await pg.locator('#modal .modal').count() === 1 && await pg.locator('#dmAud').count() === 0, 'quem só consulta a Agenda não vê "Criar audiência" na demanda (o servidor recusaria)'); await ctx.close();

  // ===== 3b) mexer na audiência pela janela aberta no Painel atualiza o bloco =====
  ({ pg, st, ctx } = await abrir(b));
  st.evs.push({ id: 'e9', tipo: 'audiencia', titulo: 'Audiência distante', inicio: em(80, 15, 0), local: 'Fórum', notas: '', status: 'pendente', lead_id: 'l1', leads: { nome: 'Maria Souza Albuquerque' } });
  await pg.evaluate(() => carregarAudiencias()); await pg.waitForTimeout(600);
  ok(await pg.locator('#audBox .audrow').count() === 3, 'audiência a 80 dias entra no bloco');
  await pg.locator('#audBox .audrow', { hasText: 'Audiência distante' }).click(); await pg.waitForTimeout(400);
  await pg.locator('.modal button', { hasText: 'Editar' }).click(); await pg.waitForTimeout(300);
  await pg.fill('#ee_data', diaISO(85)); await pg.fill('#ee_hora', '16:45'); await pg.locator('.modal button', { hasText: 'Salvar alterações' }).click(); await pg.waitForTimeout(900);
  let tb = await pg.locator('#audBox .audrow', { hasText: 'Audiência distante' }).innerText();
  ok(/16:45/.test(tb) && /em 85 dias/.test(tb), 'editei a data pela janela do Painel: o bloco já mostra a data nova', tb);
  await pg.locator('#audBox .audrow', { hasText: 'Audiência distante' }).click(); await pg.waitForTimeout(400); await pg.locator('#evAvisar').click(); await pg.waitForTimeout(400);
  const [aa, mm, dd] = diaISO(85).split('-'); const txN = await pg.locator('#ae_tx').inputValue();
  ok(txN.includes(dd + '/' + mm + '/' + aa) && /às 16:45/.test(txN), 'e o aviso ao cliente sai com a data NOVA, não a antiga', txN);
  await pg.locator('.modal button', { hasText: 'Agora não' }).click(); await pg.waitForTimeout(300);
  await pg.locator('#audBox .audrow', { hasText: 'Audiência distante' }).click(); await pg.waitForTimeout(400); await pg.locator('.modal button', { hasText: '+1 dia' }).click(); await pg.waitForTimeout(900);
  ok(/em 86 dias/.test(await pg.locator('#audBox .audrow', { hasText: 'Audiência distante' }).innerText()), '"+1 dia" parte da data nova (86 dias) e o bloco acompanha');
  await pg.locator('#audBox .audrow', { hasText: 'Audiência distante' }).click(); await pg.waitForTimeout(400); await pg.locator('.modal button', { hasText: 'Excluir' }).click(); await pg.waitForTimeout(900);
  ok(await pg.locator('#audBox .audrow').count() === 2 && await pg.locator('#audBox .audrow', { hasText: 'Audiência distante' }).count() === 0, 'excluí: some do bloco na hora');
  await pg.locator('#audBox .audrow').first().click(); await pg.waitForTimeout(400); await pg.locator('.modal button', { hasText: /^Realizada$/ }).click(); await pg.waitForTimeout(900);
  ok(await pg.locator('#audBox .audrow').count() === 1 && st.erros.length === 0, 'marquei como realizada: sai do bloco, sem erro de JS', st.erros); await ctx.close();

  // ===== 4) celular =====
  ({ pg, st, ctx } = await abrir(b, { w: 390, h: 844, cel: true }));
  ok(await pg.locator('#audBox .audrow').count() === 2 && await semRolagem(pg), 'celular (390): bloco de audiências sem estourar a tela');
  await pg.screenshot({ path: S + '/fh/aud-3-celular.png' });
  await pg.locator('#audBox .audrow').first().tap(); await pg.waitForTimeout(400); await pg.locator('#evAvisar').tap(); await pg.waitForTimeout(400);
  ok(await semRolagem(pg) && await pg.locator('#ae_bt').isVisible() && st.erros.length === 0, 'celular: aviso ao cliente cabe na tela', st.erros); await ctx.close();
  console.log(process.exitCode ? 'FALHOU' : 'TUDO OK'); await b.close();
})();
