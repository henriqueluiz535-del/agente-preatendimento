// Teste de uso do chat: atualização sozinha, vistos, contador de novas, ordem da lista e botões do rodapé
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
(async () => {
  const b = await chromium.launch(); let falhas = 0;
  const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 260))); if (!c) falhas++; };
  const t = (min) => new Date(Date.now() - min * 60000).toISOString();
  const st = { gets: [], posts: [], erros: [], n: 10,
    msgs: { l1: [{ id: 'm1', role: 'user', content: 'Bom dia, doutor', created_at: t(300) }, { id: 'm2', role: 'advogado', origem: 'crm', content: 'Bom dia, Maria!', created_at: t(290), entrega: 'entregue', wa_id: 'w2' }, { id: 'm3', role: 'user', content: 'Tem novidade?', created_at: t(50) }, { id: 'm4', role: 'user', content: 'Do meu processo', created_at: t(49) }],
            l2: [{ id: 'j1', role: 'user', content: 'Oi', created_at: t(30) }, { id: 'j2', role: 'advogado', origem: 'crm', content: 'Olá, João', created_at: t(20), entrega: 'lida' }],
            l3: [{ id: 's1', role: 'assistant', content: 'Olá! Sou a assistente do escritório.', created_at: t(900), entrega: 'enviada' }] } };
  const conv = { l1: 'c1', l2: 'c2', l3: 'c3' };
  const previas = () => { const o = {}; for (const l of Object.keys(st.msgs)) { const ms = st.msgs[l]; const u = ms[ms.length - 1]; const novasEm = []; for (let i = ms.length - 1; i >= 0 && ms[i].role === 'user'; i--) novasEm.push(ms[i].created_at); o[conv[l]] = { role: u.role, content: u.content, em: u.created_at, novas: novasEm.length, novasEm, entrega: u.entrega || null }; } return o; };
  async function abrir(w, h) {
    const ctx = await b.newContext({ viewport: { width: w || 1366, height: h || 768 } }); const pg = await ctx.newPage();
    pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => d.accept());
    const J = (r, x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
    await pg.route('**/api/**', async r => {
      const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method();
      const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m === 'GET') st.gets.push(u + url.search); else st.posts.push([m, u, body]);
      if (u === '/api/crm/eu') return J(r, { id: 'u1', admin: true, papel: 'admin', financeiro: 'edita' });
      if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true }, catalogo: [] });
      if (u === '/api/crm/leads') return J(r, { leads: [['l1', 'Maria Souza', 500], ['l2', 'João Pereira', 400], ['l3', 'Saulo Pereira', 5]].map(([id, nome, min]) => ({ id, nome, etapa: 'fechado', conversation_id: conv[id], updated_at: t(min), conversations: { contato: '55829' + id, status: 'encaminhado' } })) });
      if (u === '/api/crm/conversas-previa') return J(r, { previas: previas() });
      let mm; if ((mm = u.match(/^\/api\/crm\/leads\/(l\d)\/mensagens$/))) { const n = +(url.searchParams.get('ultimas') || 500); return J(r, { mensagens: st.msgs[mm[1]].slice(-n) }); }
      if ((mm = u.match(/^\/api\/crm\/leads\/(l\d)\/responder$/))) { st.msgs[mm[1]].push({ id: 'x' + (++st.n), role: 'advogado', origem: 'crm', content: body.texto, created_at: new Date().toISOString(), entrega: 'enviada' }); return J(r, { ok: true }); }
      if (u === '/api/crm/fixadas') return J(r, { fixadas: [] });
      return J(r, { ok: true });
    });
    await pg.addInitScript(() => { localStorage.setItem('crm_tour_visto', '2.7.14'); localStorage.setItem('crm_nov_visto', '2.7.14'); localStorage.setItem('crm_tour_visto', '2.7.14'); localStorage.setItem('crm_nov_visto', '2.7.14'); localStorage.setItem('crm_token', 't'); });
    await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(900);
    await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(900);
    return { pg, ctx };
  }
  const nomes = (pg) => pg.locator('#wlitens .witem .wtx b').allInnerTexts();
  const badge = async (pg, nome) => { const it = pg.locator('#wlitens .witem', { hasText: nome }).locator('.wbadge'); return (await it.count()) ? it.innerText() : ''; };
  let { pg, ctx } = await abrir();

  // ordem: quem falou por último em cima (não a data do cadastro)
  ok((await nomes(pg)).join('|') === 'João Pereira|Maria Souza|Saulo Pereira', 'lista em ordem da última mensagem (João, Maria, Saulo)', await nomes(pg));
  ok(await badge(pg, 'Maria') === '2' && await badge(pg, 'João') === '', 'Maria com 2 novas; João (já respondido) sem contador');
  // vistos
  const cores = await pg.evaluate(() => [...document.querySelectorAll('#wlitens .witem')].map(i => { const s = i.querySelector('.wtick'); return s ? [i.querySelector('b').textContent, s.className, getComputedStyle(s).color] : null }).filter(Boolean));
  ok(cores.find(c => c[0].startsWith('João'))[1].includes('azul') && cores.find(c => c[0].startsWith('João'))[2] === 'rgb(83, 189, 235)', 'prévia: mensagem lida com visto azul', cores);
  ok(!cores.find(c => c[0].startsWith('Saulo'))[1].includes('azul') && cores.find(c => c[0].startsWith('Saulo'))[2] === 'rgb(134, 150, 160)', 'prévia: mensagem só enviada com visto cinza', cores);
  await pg.locator('#wlitens .witem', { hasText: 'Maria' }).click(); await pg.waitForTimeout(900);
  let tk = await pg.evaluate(() => { const s = document.querySelector('[data-mid="m2"] .wtick'); return [s.className, getComputedStyle(s).color, s.textContent] });
  ok(!tk[0].includes('azul') && tk[1] !== 'rgb(83, 189, 235)' && tk[2] === '✓✓', 'na conversa: entregue e não lida = ✓✓ cinza (antes ficava azul sempre)', tk);
  // contador some ao abrir e não volta
  ok(await badge(pg, 'Maria') === '', 'abriu a conversa: o contador de novas some');
  await pg.locator('#wlitens .witem', { hasText: 'João' }).click(); await pg.waitForTimeout(800);
  ok(await badge(pg, 'Maria') === '', 'saiu da conversa sem responder: continua sem contador (já foi vista)');
  ok(await pg.locator('#wlitens .witem.on b').innerText() === 'João Pereira', 'a conversa aberta fica marcada na lista');
  // rodapé: 2 à esquerda, 4 à direita
  const ordem = await pg.evaluate(() => [...document.getElementById('wfoot').children].filter(e => !e.classList.contains('hidden') || e.tagName !== 'DIV').filter(e => e.tagName !== 'DIV').map(e => e.tagName === 'TEXTAREA' ? 'TEXTO' : (e.getAttribute('title') || '').split(/[ :]/)[0]));
  ok(ordem.join(',') === 'Enviar,Mensagens,TEXTO,Assinar,Agendar,Gravar,Enviar', 'rodapé: anexar e mensagens rápidas à esquerda; assinatura, agendar, áudio e enviar à direita', ordem);
  // chegou mensagem do João com a conversa dele aberta: aparece sozinha
  await pg.evaluate(() => { document.querySelector('[data-mid="j2"]').dataset.marca = 'mesma'; });
  st.msgs.l2.push({ id: 'j3', role: 'user', content: 'Chegou sozinho?', created_at: new Date().toISOString() }); await pg.waitForTimeout(6500);
  ok(await pg.locator('[data-mid="j3"]').count() === 1 && await pg.evaluate(() => document.querySelector('[data-mid="j2"]').dataset.marca) === 'mesma', 'mensagem nova aparece sem trocar de conversa (e sem redesenhar o que já estava)');
  ok(st.gets.some(g => g.includes('/leads/l2/mensagens?ultimas=40')), 'a conferência busca só as últimas mensagens (leve)');
  ok(await pg.evaluate(() => { const b = document.getElementById('cchat'); return b.scrollHeight - b.scrollTop - b.clientHeight < 5 }), 'a conversa rola pro fim quando chega mensagem');
  // visto azul chega sozinho
  st.msgs.l2[1].entrega = 'lida'; st.msgs.l2.push({ id: 'j4', role: 'advogado', origem: 'celular', content: 'Chegou sim', created_at: new Date().toISOString(), entrega: 'entregue' }); await pg.waitForTimeout(6000);
  st.msgs.l2[3].entrega = 'lida'; await pg.waitForTimeout(6000);
  tk = await pg.evaluate(() => { const s = document.querySelector('[data-mid="j4"] .wtick'); return [s.className, getComputedStyle(s).color] });
  ok(tk[0].includes('azul') && tk[1] === 'rgb(83, 189, 235)', 'o cliente leu: o ✓✓ fica azul sozinho', tk);
  // enviar: sem bolha duplicada depois da conferência
  await pg.fill('#wmsg', 'Mensagem enviada do CRM'); await pg.click('#wsendBt'); await pg.waitForTimeout(6500);
  ok(await pg.locator('#cchat .wam', { hasText: 'Mensagem enviada do CRM' }).count() === 1, 'mensagem enviada daqui não aparece em dobro');
  // Maria respondeu (conversa dela fechada): sobe pro topo e ganha contador 1
  st.msgs.l1.push({ id: 'm5', role: 'user', content: 'Obrigada!', created_at: new Date().toISOString() }); await pg.waitForTimeout(16500);
  ok((await nomes(pg))[0] === 'Maria Souza', 'quem respondeu sobe pro topo da lista, como no WhatsApp', await nomes(pg));
  ok(await badge(pg, 'Maria') === '1', 'e o contador mostra só a mensagem que ainda não foi vista (1, não 3)', await badge(pg, 'Maria'));
  ok(await badge(pg, 'João') === '', 'conversa aberta não acumula contador');
  await pg.screenshot({ path: S + '/n1/ch1-chat.png' });
  // saiu de Conversas e voltou: nada fica "aberto por baixo" escondendo mensagem nova
  await pg.evaluate(() => irPara('funil')); await pg.waitForTimeout(400); await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(900);
  st.msgs.l2.push({ id: 'j9', role: 'user', content: 'Mensagem com a conversa fechada', created_at: new Date().toISOString() }); await pg.waitForTimeout(16500);
  ok(await badge(pg, 'João') === '1' && await pg.locator('[data-mid="j9"]').count() === 0 && await pg.locator('#wlitens .witem.on').count() === 0, 'voltou pra Conversas sem abrir nada: a mensagem nova ganha contador e não aparece solta na tela', await badge(pg, 'João'));
  // recarregou a página: o que foi visto continua visto
  await pg.reload(); await pg.waitForTimeout(900); await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(1000);
  ok(await badge(pg, 'Maria') === '1', 'depois de recarregar a página, o contador continua certo (1)', await badge(pg, 'Maria'));
  // conversa vazia que recebe a primeira mensagem
  st.msgs.l3 = []; await pg.locator('#wlitens .witem', { hasText: 'Saulo' }).click(); await pg.waitForTimeout(800);
  st.msgs.l3.push({ id: 's9', role: 'user', content: 'Primeira mensagem', created_at: new Date().toISOString() }); await pg.waitForTimeout(6500);
  ok(await pg.locator('[data-mid="s9"]').count() === 1 && await pg.locator('#cchat .vazio').count() === 0, 'conversa vazia: a primeira mensagem também aparece sozinha');
  ok(st.erros.length === 0, 'sem erro de JS', st.erros); await ctx.close();
  // celular
  ({ pg, ctx } = await abrir(390, 800));
  await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(900);
  const cel = await pg.evaluate(() => ({ rol: document.documentElement.scrollWidth <= window.innerWidth + 1, tx: Math.round(document.getElementById('wmsg').getBoundingClientRect().width), send: document.getElementById('wsendBt').getBoundingClientRect().right <= window.innerWidth + 1 }));
  ok(cel.rol && cel.tx >= 110 && cel.send, 'celular: rodapé cabe, campo de texto com espaço (' + cel.tx + 'px) e botão enviar inteiro', cel);
  await pg.screenshot({ path: S + '/n1/ch2-celular.png' }); ok(st.erros.length === 0, 'celular: sem erro de JS', st.erros); await ctx.close();
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); await b.close(); process.exit(falhas ? 1 : 0);
})();
