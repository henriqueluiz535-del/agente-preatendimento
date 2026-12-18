// Teste de uso da tela do Asaas (clicando como o advogado), com a API simulada
const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const PAG = process.env.PAG || 'crm-43.html';
(async () => {
  const b = await chromium.launch();
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); const dia = (n) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  let falhas = 0; const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 240))); if (!c) falhas++; };
  const CHAVE = '$aact_hmlg_000TESTEtesteTESTEteste000aB3x';
  const REGUA = () => ({ ativa: false, hora: 9, fds: false, etapas: [['a5', -5], ['a1', -1], ['d0', 0], ['p1', 1], ['p5', 5]].map(([id, dias]) => ({ id, dias, on: true, texto: 'Olá, {nome}! A parcela de {valor} vence em {vencimento}.\n{link}\n\n{escritorio}' })) });
  async function abrir(opts) {
    const o = Object.assign({ w: 1366, h: 768, modulo: true, eu: { id: 'u1', admin: true, papel: 'admin', financeiro: 'edita', nome: 'Francisco de Assis Mendes Cavalcante Neto' }, conectado: false, podeConfigurar: true, podeEditar: true, claro: false }, opts || {});
    const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, permissions: ['clipboard-read', 'clipboard-write'] }); const pg = await ctx.newPage();
    const st = { erros: [], posts: [], dialogs: [], pollQr: 0,
      asa: { ligado: o.modulo, podeConfigurar: o.podeConfigurar, podeEditar: o.podeEditar, conectado: o.conectado, reconectar: false, ambiente: o.conectado ? 'sandbox' : null, chaveFinal: o.conectado ? 'aB3x' : null, contaNome: o.conectado ? 'Mendes Advocacia LTDA' : null, webhookOk: o.conectado, ultimoWebhookEm: null, desligarNotif: false, usarPrincipal: false, avisos: { temNumero: !!o.avisos, conectado: o.avisos ? true : null }, regua: REGUA(), ultimoErro: o.erro || null },
      parc: [
        { id: 'p1', lead_id: 'l1', valor: 1500, vencimento: dia(8), status: 'pendente', descricao: 'Honorários 2/6', origem: 'crm', leads: { nome: 'Maria Souza' } },
        { id: 'p2', lead_id: 'l2', valor: 1000, vencimento: dia(3), status: 'pendente', descricao: 'Entrada', origem: 'crm', asaas_id: 'pay_9', asaas_url: 'https://sandbox.asaas.com/i/pay_9', asaas_status: 'PENDING', leads: { nome: 'João Pereira' } },
        { id: 'p3', lead_id: null, valor: 2800, vencimento: dia(15), status: 'pendente', descricao: 'Parecer', origem: 'asaas', asaas_id: 'pay_7', asaas_url: 'https://sandbox.asaas.com/i/pay_7', asaas_status: 'PENDING', asaas_cliente_nome: 'Construtora Horizonte', leads: null },
        { id: 'p4', lead_id: 'l2', valor: 700, vencimento: dia(-9), status: 'pendente', descricao: 'Honorários 1/6', origem: 'crm', asaas_status: 'REFUNDED', asaas_id: 'pay_5', leads: { nome: 'João Pereira' } },
        { id: 'p5', lead_id: 'l1', valor: 900, vencimento: dia(-20), status: 'pago', pago_em: dia(-19), descricao: 'Honorários 1/6', origem: 'crm', asaas_id: 'pay_3', asaas_status: 'RECEIVED', leads: { nome: 'Maria Souza' } }],
      sem: [{ id: 'p3', descricao: 'Parecer', valor: 2800, vencimento: dia(15), status: 'pendente', asaas_cliente_id: 'cus_9', asaas_cliente_nome: 'Construtora Horizonte' }],
      msgs: [{ id: 'm1', role: 'user', content: 'Bom dia, doutor', created_at: dia(-2) + 'T12:00:00Z' }, { id: 'm2', role: 'advogado', origem: 'agendada', canal: 'avisos', content: 'Olá, Maria! A parcela de R$ 1.500,00 vence em breve.', created_at: dia(-1) + 'T12:00:00Z' }, { id: 'm3', role: 'user', canal: 'avisos', content: 'Já paguei, segue o comprovante', created_at: dia(0) + 'T11:00:00Z' }] };
    pg.on('pageerror', e => st.erros.push(e.message)); pg.on('dialog', d => { st.dialogs.push(d.message()); d.accept(); });
    const J = (r, x, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(x) });
    await pg.route('**/api/**', async r => {
      const url = new URL(r.request().url()); const u = url.pathname; const m = r.request().method();
      const body = r.request().postData() ? JSON.parse(r.request().postData()) : null; if (m !== 'GET') st.posts.push([m, u + url.search, body]);
      if (u === '/api/crm/eu') return J(r, o.eu);
      if (u === '/api/crm/modulos') return J(r, { modulos: { intimacoes: true, asaas: o.modulo }, catalogo: [{ id: 'asaas', pronto: true }] });
      if (u === '/api/crm/leads') return J(r, { leads: [{ id: 'l1', nome: 'Maria Souza', etapa: 'fechado', conversations: { contato: '5582988887777' } }, { id: 'l2', nome: 'João Pereira', etapa: 'fechado', conversations: { contato: '5582977776666' } }] });
      if (u === '/api/crm/leads/l1/mensagens') return J(r, { mensagens: st.msgs });
      if (u === '/api/crm/leads/l1/responder') return J(r, { ok: true });
      if (u === '/api/crm/parcelas' && m === 'GET') return J(r, { parcelas: st.parc });
      if (u === '/api/crm/parcelas' && m === 'POST') { const novas = Array.from({ length: body.repetir || 1 }, (_, i) => ({ id: 'n' + (st.parc.length + i), lead_id: body.lead_id, valor: body.valor, vencimento: body.vencimento, status: 'pendente', descricao: body.descricao, origem: 'crm', leads: { nome: 'Maria Souza' } })); st.parc.push(...novas); return J(r, { ok: true, parcelas: novas }); }
      if (u.startsWith('/api/crm/parcelas/') && m === 'PATCH') { const p = st.parc.find(x => x.id === u.split('/').pop()); if (body.status) p.status = body.status; return J(r, { ok: true, aviso: p.id === 'p2' ? 'Marquei como paga aqui, mas o Asaas não aceitou a baixa (teste).' : undefined }); }
      if (u === '/api/crm/asaas' && m === 'GET') { if (st.pollQr > 0 && ++st.pollQr > 2) st.asa.avisos = { temNumero: true, conectado: true }; return J(r, st.asa.ligado ? st.asa : { ligado: false, podeConfigurar: st.asa.podeConfigurar }); }
      if (u === '/api/crm/asaas/conectar') { if (body.chave !== CHAVE) return J(r, { error: 'o Asaas recusou a chave (inválida, revogada ou de outro ambiente)' }, 400); Object.assign(st.asa, { conectado: true, ambiente: 'sandbox', chaveFinal: 'aB3x', contaNome: 'Mendes Advocacia LTDA', webhookOk: true }); return J(r, { ok: true, ambiente: 'sandbox', contaNome: 'Mendes Advocacia LTDA' }); }
      if (u === '/api/crm/asaas/desconectar') { Object.assign(st.asa, { conectado: false, webhookOk: false }); return J(r, { ok: true }); }
      if (u === '/api/crm/asaas/config') { if (body.regua) st.asa.regua = body.regua; if ('desligar_notif' in body) st.asa.desligarNotif = body.desligar_notif; if ('usar_principal' in body) st.asa.usarPrincipal = body.usar_principal; return J(r, { ok: true, regua: st.asa.regua }); }
      if (u === '/api/crm/asaas/regua/previa') return J(r, { ativa: st.asa.regua.ativa, canal: st.asa.avisos.conectado ? 'avisos' : null, motivoParado: st.asa.avisos.conectado ? null : 'conecte o WhatsApp de avisos e cobrança', total: 2, hoje: [{ parcela: 'p1', etapa: 'a5', cliente: 'Maria Souza', valor: 1500, vencimento: dia(5), texto: 'Olá, Maria! A parcela de R$ 1.500,00 vence em 20/12/2026.\nhttps://sandbox.asaas.com/i/pay_1\n\nMendes Advocacia', temLink: true }, { parcela: 'p9', etapa: 'p1', cliente: 'João Pereira', valor: 700, vencimento: dia(-1), texto: 'Olá, João.', temLink: false }] });
      if (u === '/api/crm/asaas/avisos') return J(r, { avisos: [{ id: 'a1', parcela_id: 'p1', etapa: 'a5', status: 'enviado', canal: 'avisos', texto: 'Olá, Maria! A parcela…', created_at: new Date().toISOString() }, { id: 'a2', parcela_id: 'p4', etapa: 'p1', status: 'falhou', erro: 'desconectado', texto: 'Olá, João.', created_at: new Date().toISOString() }] });
      if (u === '/api/crm/asaas/sem-vinculo') return J(r, { parcelas: st.sem });
      if (u === '/api/crm/asaas/vincular') { st.sem = []; const p = st.parc.find(x => x.id === body.parcela); p.lead_id = body.lead_id; p.leads = { nome: 'Maria Souza' }; return J(r, { ok: true, ligadas: 1 }); }
      if (u === '/api/crm/asaas/sincronizar') return J(r, { ok: true, novas: 2, atualizadas: 5 });
      if (u === '/api/crm/asaas/whatsapp/conectar') { st.pollQr = 1; st.asa.avisos = { temNumero: true, conectado: false }; return J(r, { conectado: false, qr: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' }); }
      if (u === '/api/crm/asaas/whatsapp/desconectar') { st.asa.avisos = { temNumero: true, conectado: false }; return J(r, { ok: true }); }
      if (u === '/api/crm/asaas/cobrancas') { if (!body.cpf && body.parcelas.includes('p1') && !st.cpfSalvo) return J(r, { error: 'informe o CPF ou CNPJ do cliente', precisaCpf: true, feitas: [] }, 400);
        if (body.cpf === '11111111111') return J(r, { error: 'CPF ou CNPJ inválido — confira os números', precisaCpf: true, feitas: [] }, 400);
        st.cpfSalvo = true; body.parcelas.forEach(id => { const p = st.parc.find(x => x.id === id); if (p) Object.assign(p, { asaas_id: 'pay_' + id, asaas_url: 'https://sandbox.asaas.com/i/pay_' + id, asaas_status: 'PENDING' }); }); return J(r, { ok: true, feitas: body.parcelas.map(id => ({ id })), falhas: [] }); }
      return J(r, { ok: true });
    });
    await pg.addInitScript((claro) => { localStorage.setItem('crm_tour_visto', '2.7.13'); localStorage.setItem('crm_nov_visto', '2.7.13'); localStorage.setItem('crm_token', 't'); if (claro) localStorage.setItem('crm_tema', 'claro'); }, o.claro);
    await pg.goto('http://localhost:8099/' + PAG); await pg.waitForTimeout(900);
    await pg.evaluate(() => irPara('financeiro')); await pg.waitForTimeout(700);
    return { pg, st, ctx };
  }
  const aba = async (pg, nome) => { await pg.locator('.finabas button', { hasText: nome }).click(); await pg.waitForTimeout(600); };
  const semRolagem = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  // 1) módulo desligado: nada aparece
  let { pg, st, ctx } = await abrir({ modulo: false });
  ok(await pg.locator('.finabas button', { hasText: 'Cobrança Asaas' }).count() === 0, 'módulo desligado: não existe a aba Cobrança Asaas');
  await aba(pg, 'Honorários'); ok(await pg.locator('button', { hasText: 'Gerar cobrança' }).count() === 0, 'módulo desligado: Honorários sem botão de gerar cobrança');
  ok(st.erros.length === 0, 'módulo desligado: sem erro de JS', st.erros); await ctx.close();

  // 2) admin conecta a conta (tela de notebook, nome comprido no perfil)
  ({ pg, st, ctx } = await abrir({}));
  await aba(pg, 'Cobrança Asaas');
  ok(await pg.locator('#as_chave').isVisible() && await pg.locator('#as_chave').getAttribute('type') === 'password', 'aba Asaas: pede a chave, em campo protegido');
  await pg.screenshot({ path: S + '/asaas/t1-desconectado.png' });
  await pg.fill('#as_chave', 'curta'); await pg.click('#as_con'); ok(/chave inteira/.test(await pg.locator('#as_err').innerText()) && st.posts.length === 0, 'chave curta: avisa sem chamar o servidor');
  await pg.fill('#as_chave', '$aact_hmlg_chaveerradaerradaerrada999'); await pg.click('#as_con'); await pg.waitForTimeout(400); ok(/recusou a chave/.test(await pg.locator('#as_err').innerText()), 'chave errada: mostra o motivo');
  await pg.fill('#as_chave', CHAVE); await pg.press('#as_chave', 'Enter'); await pg.waitForTimeout(900);
  let txt = await pg.locator('#finConteudo').innerText();
  ok(/Conectada · Mendes Advocacia LTDA/.test(txt) && /sandbox/.test(txt) && /terminada em aB3x/.test(txt) && /Baixa automática ligada/.test(txt), 'conectou: mostra conta, ambiente de teste e baixa automática', txt.slice(0, 200));
  ok(await pg.locator('#as_chave').count() === 0 && !(await pg.content()).includes(CHAVE), 'depois de conectar, a chave não fica em lugar nenhum da página');
  await pg.locator('#as_notif').locator('xpath=..').click(); await pg.waitForTimeout(300); ok(st.posts.some(p => p[1] === '/api/crm/asaas/config' && p[2].desligar_notif === true), 'liga "desligar os avisos pagos do Asaas"');
  await pg.click('#as_sinc'); await pg.waitForTimeout(900); ok(st.posts.some(p => p[1] === '/api/crm/asaas/sincronizar') && await pg.locator('.finabas button.on').innerText() === 'Cobrança Asaas', 'Sincronizar agora chama o servidor e continua na aba');
  // WhatsApp de avisos
  await pg.click('#as_qr'); await pg.waitForTimeout(500);
  ok(await pg.locator('#as_qrimg').isVisible() && /Aparelhos conectados/.test(await pg.locator('.modal, #modal').first().innerText()), 'Conectar número: abre o QR com o passo a passo');
  await pg.screenshot({ path: S + '/asaas/t2-qr.png' });
  await pg.waitForTimeout(7500);
  ok(await pg.locator('#as_qrimg').count() === 0 && /Número conectado/.test(await pg.locator('#finConteudo').innerText()), 'leu o QR: a janela fecha sozinha e o número aparece conectado');
  // régua
  await pg.fill('#rg_d0', '7'); await pg.fill('#rg_t0', 'Oi {nome}, lembrete da parcela de {valor} ({vencimento}).\n{link}'); await pg.locator('#rg_on1').locator('xpath=..').click();
  await pg.locator('#rg_ativa').locator('xpath=..').click(); await pg.selectOption('#rg_hora', '10'); await pg.click('#rg_bt'); await pg.waitForTimeout(700);
  const pr = st.posts.filter(p => p[1] === '/api/crm/asaas/config' && p[2].regua).pop();
  ok(pr && pr[2].regua.ativa === true && pr[2].regua.hora === 10 && pr[2].regua.etapas[0].dias === -7 && pr[2].regua.etapas[0].texto.startsWith('Oi {nome}') && pr[2].regua.etapas[1].on === false && pr[2].regua.etapas[2].dias === 0 && pr[2].regua.etapas[4].dias === 5, 'Salvar régua manda dias, textos, hora e liga/desliga de cada etapa', pr && pr[2].regua.etapas.map(e => [e.id, e.dias, e.on]));
  ok(await pg.inputValue('#rg_d0') === '7' && await pg.locator('#rg_ativa').isChecked(), 'depois de salvar, a tela mostra o que ficou gravado');
  ok(/Hoje saem 2 lembretes/.test(await pg.locator('#rg_previa').innerText()) && /número de avisos/.test(await pg.locator('#rg_previa').innerText()), 'prévia: quantos lembretes saem hoje e por qual número');
  await pg.locator('#rg_previa button', { hasText: 'Ver texto' }).first().click(); ok(await pg.locator('#aspt0').isVisible() && /R\$ 1\.500,00/.test(await pg.locator('#aspt0').innerText()), '"Ver texto" mostra a mensagem como o cliente vai receber');
  await pg.fill('#rg_t2', ''); await pg.click('#rg_bt'); await pg.waitForTimeout(300); ok(st.posts.filter(p => p[2] && p[2].regua).length === 1, 'texto vazio numa etapa: não salva e avisa');
  ok(await pg.locator('#as_avisos').innerText().then(t => /Últimos lembretes enviados/.test(t) && /não enviado/.test(t)), 'lista dos últimos lembretes, com o que falhou');
  // sem vínculo
  ok(/Construtora Horizonte/.test(await pg.locator('#as_sem').innerText()), 'cobrança criada no Asaas sem cliente aparece pra vincular');
  await pg.click('#as_sem button:has-text("Vincular")'); await pg.waitForTimeout(200); ok(!st.posts.some(p => p[1] === '/api/crm/asaas/vincular'), 'vincular sem escolher cliente: avisa e não envia');
  await pg.selectOption('#as_v0', 'l1'); await pg.click('#as_sem button:has-text("Vincular")'); await pg.waitForTimeout(900);
  ok(st.posts.some(p => p[1] === '/api/crm/asaas/vincular' && p[2].parcela === 'p3' && p[2].lead_id === 'l1') && await pg.locator('#as_sem').innerText() === '', 'vincula ao cliente escolhido e a lista some');
  await pg.screenshot({ path: S + '/asaas/t3-conectado.png', fullPage: true });
  ok(await semRolagem(pg), 'aba Asaas em 1366x768: sem rolagem lateral');
  const g = await pg.evaluate(() => { const r = document.querySelector('aside .pfgear').getBoundingClientRect(); const a = document.querySelector('aside').getBoundingClientRect(); return Math.round(a.right - r.right) }); ok(g >= 12, 'nome comprido no perfil: engrenagem inteira (' + g + 'px)');

  // 3) Honorários: gerar cobrança, CPF, link
  await aba(pg, 'Honorários'); await pg.waitForTimeout(300);
  const linha = (nome) => pg.locator('#finConteudo tbody tr', { hasText: nome });
  ok(await linha('Honorários 2/6').locator('button', { hasText: 'Gerar cobrança' }).count() === 1 && await linha('Entrada').locator('button', { hasText: 'Gerar cobrança' }).count() === 0, 'só parcela pendente sem cobrança tem "Gerar cobrança"');
  ok(await linha('Entrada').locator('button', { hasText: 'Link' }).count() === 1 && /ASAAS/i.test(await linha('Entrada').innerText()), 'parcela com cobrança mostra o botão Link e a marca Asaas');
  ok(/estornada no asaas/i.test(await linha('Honorários 1/6').first().innerText()), 'parcela estornada no Asaas vem marcada');
  await pg.screenshot({ path: S + '/asaas/t4-honorarios.png' });
  await linha('Honorários 2/6').locator('button', { hasText: 'Gerar cobrança' }).click(); await pg.waitForTimeout(500);
  ok(await pg.locator('#cpf_in').isVisible(), 'cliente sem CPF: abre a janela pedindo o documento');
  await pg.fill('#cpf_in', '123'); await pg.click('#cpf_bt'); ok(/11 números/.test(await pg.locator('#cpf_err').innerText()), 'CPF incompleto: avisa na hora');
  await pg.fill('#cpf_in', '111.111.111-11'); await pg.click('#cpf_bt'); await pg.waitForTimeout(500); ok(await pg.locator('#cpf_in').isVisible() && /inválido/.test(await pg.locator('#cpf_err').innerText()), 'CPF que o servidor recusa: a janela continua aberta com o motivo');
  await pg.fill('#cpf_in', '529.982.247-25'); ok(await pg.locator('#cpf_forma').count() === 0 && await pg.locator('#cpf_pix').isChecked() && await pg.locator('#cpf_bol').isChecked() && !/cart[ãa]o/i.test(await pg.locator('#cpf_in').evaluate(e => e.closest('.modal, #modal, .mbox, body').innerText)), 'pedido de CPF: Pix e Boleto ligados, sem cartão'); await pg.locator('#cpf_bol').evaluate(e => e.click()); await pg.click('#cpf_bt'); await pg.waitForTimeout(900);
  const pc = st.posts.filter(p => p[1] === '/api/crm/asaas/cobrancas').pop();
  ok(pc[2].cpf === '52998224725' && pc[2].forma === 'PIX' && pc[2].parcelas[0] === 'p1' && await pg.locator('#cpf_in').count() === 0, 'CPF válido: manda só os números, a forma escolhida, e fecha a janela', pc[2]);
  ok(await linha('Honorários 2/6').locator('button', { hasText: 'Link' }).count() === 1, 'a parcela passa a ter o botão Link');
  await linha('Honorários 2/6').locator('button', { hasText: 'Link' }).click(); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => navigator.clipboard.readText()) === 'https://sandbox.asaas.com/i/pay_p1', 'Link copia o endereço de pagamento');
  await linha('Entrada').locator('button', { hasText: 'Pago' }).click(); await pg.waitForTimeout(600); ok(/o Asaas não aceitou a baixa/.test(await pg.locator('body').innerText()), 'baixa que o Asaas recusou: o aviso aparece na tela');
  // nova parcela já com cobrança
  await pg.click('button:has-text("+ Nova parcela")'); await pg.waitForTimeout(300);
  ok(await pg.locator('#pc_asaas').isChecked(), 'Nova parcela: opção de gerar no Asaas já vem marcada');
  await pg.selectOption('#pc_lead', 'l1'); await pg.fill('#pc_valor', '500'); await pg.selectOption('#pc_rep', '3'); await pg.click('button:has-text("Salvar")'); await pg.waitForTimeout(1000);
  const pc2 = st.posts.filter(p => p[1] === '/api/crm/asaas/cobrancas').pop(); ok(pc2[2].parcelas.length === 3 && !pc2[2].cpf, '3 parcelas novas: as 3 cobranças são geradas de uma vez', pc2[2]);
  ok(st.erros.length === 0, 'admin: sem erro de JS', st.erros); await ctx.close();

  // 4) financeiro que não é admin: usa, mas não configura
  ({ pg, st, ctx } = await abrir({ conectado: true, avisos: true, podeConfigurar: false, eu: { id: 'u2', admin: false, papel: 'financeiro', financeiro: 'edita', nome: 'Ana' } }));
  await aba(pg, 'Cobrança Asaas');
  ok(await pg.locator('#as_chave').count() === 0 && await pg.locator('#rg_bt').count() === 0 && await pg.locator('button:has-text("Desconectar")').count() === 0 && await pg.locator('#rg_ativa').isDisabled() && await pg.locator('#rg_t0').isDisabled() && await pg.locator('#as_notif').isDisabled(), 'quem não é admin vê tudo, mas não muda conta, número nem régua');
  ok(await pg.locator('#as_sinc').count() === 1, 'financeiro com edição ainda pode sincronizar');
  await aba(pg, 'Honorários'); ok(await pg.locator('button', { hasText: 'Gerar cobrança' }).count() === 1, 'financeiro com edição gera cobrança'); await ctx.close();
  // 5) só consulta
  ({ pg, st, ctx } = await abrir({ conectado: true, avisos: true, podeConfigurar: false, podeEditar: false, eu: { id: 'u3', admin: false, papel: 'advogado', financeiro: 've', nome: 'Vera' } }));
  await aba(pg, 'Honorários'); await pg.waitForTimeout(300); ok(await pg.locator('button', { hasText: 'Gerar cobrança' }).count() === 0, 'quem só consulta não tem botão de gerar cobrança');
  await aba(pg, 'Cobrança Asaas'); ok(await pg.locator('#as_sinc').count() === 0 && await pg.locator('#as_sem button').count() === 0, 'quem só consulta não sincroniza nem vincula'); await ctx.close();
  // 6) desconectado e sem número, régua ligada → avisos claros
  ({ pg, st, ctx } = await abrir({ conectado: true, erro: 'Lembretes parados: o WhatsApp de avisos está desconectado.' }));
  await aba(pg, 'Cobrança Asaas'); txt = await pg.locator('#finConteudo').innerText();
  ok(/Lembretes parados/.test(txt) && /Nenhum número conectado/.test(txt) && /Sem este número, os lembretes automáticos não são enviados/.test(txt), 'sem número de avisos: a tela diz por que nada sai');
  ok(await pg.locator('#as_princ').count() === 0 && !/Usar o número principal/.test(txt) && /não use o mesmo WhatsApp que atende os leads/.test(txt), 'não existe mais a opção de usar o número principal, e a tela recomenda um número só pro financeiro');
  await pg.locator('#rg_ativa').locator('xpath=..').click(); await pg.click('#rg_bt'); await pg.waitForTimeout(500); ok(st.dialogs.some(d => /não está conectado/.test(d)), 'ligar a régua sem número: pergunta antes de salvar');
  await pg.click('button:has-text("Desconectar")'); await pg.waitForTimeout(700); ok(st.dialogs.some(d => /Desconectar a conta do Asaas/.test(d)) && await pg.locator('#as_chave').isVisible(), 'Desconectar pede confirmação e volta pra tela de colar a chave'); await ctx.close();

  // 7) conversa: marca "Cobrança" e por qual número responde
  ({ pg, st, ctx } = await abrir({ conectado: true, avisos: true }));
  await pg.evaluate(() => irPara('conversas')); await pg.waitForTimeout(600); await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(800);
  ok(await pg.locator('.wcob').count() === 2, 'mensagens do número de cobrança vêm com a marca "Cobrança"');
  ok(await pg.locator('#wcanal button.on').innerText() === 'Número de cobrança', 'cliente escreveu no número de cobrança: a resposta já vai por ele');
  await pg.screenshot({ path: S + '/asaas/t5-conversa.png' });
  await pg.fill('#wmsg', 'Recebido, obrigado!'); await pg.click('#wsendBt'); await pg.waitForTimeout(500);
  let rp = st.posts.filter(p => p[1] === '/api/crm/leads/l1/responder').pop(); ok(rp && rp[2].canal === 'avisos', 'envia com o canal de cobrança', rp && rp[2]);
  await pg.locator('#wcanal button', { hasText: 'Número principal' }).click(); await pg.fill('#wmsg', 'Pelo principal'); await pg.click('#wsendBt'); await pg.waitForTimeout(500);
  rp = st.posts.filter(p => p[1] === '/api/crm/leads/l1/responder').pop(); ok(rp && rp[2].canal === undefined, 'trocando pro número principal, sai sem o canal', rp && rp[2]);
  st.msgs.splice(1); await pg.evaluate(() => abrirChat('l1')); await pg.waitForTimeout(700); ok(await pg.locator('#wcanal').isHidden(), 'conversa sem nada de cobrança: a barra de número nem aparece');
  ok(st.erros.length === 0, 'conversa: sem erro de JS', st.erros); await ctx.close();

  // 7b) conferência automática da baixa (o vigia, em fase de observação)
  ({ pg, st, ctx } = await abrir({ conectado: true, avisos: true }));
  await aba(pg, 'Cobrança Asaas'); ok(await pg.locator('#as_vigia').count() === 0, 'conferência ainda não rodou: nenhuma linha a mais na tela');
  const reabre = async () => { await aba(pg, 'Honorários'); await aba(pg, 'Cobrança Asaas'); };
  st.asa.vigia = { em: new Date().toISOString(), modo: 'observar', ok: true, motivo: 'ok', faria: 'nada', codigo: 'N1 A1 U1 L1 I0 T1 C1111' }; await reabre();
  txt = await pg.locator('#as_vigia').innerText();
  ok(/aviso de pagamentos está ativo no Asaas · conferido em \d\d\/\d\d às \d\d:\d\d/.test(txt) && !/cód\./.test(txt), 'conferência deu certo: linha discreta dizendo que o aviso está ativo e quando foi conferido', txt);
  st.asa.vigia = { em: new Date().toISOString(), modo: 'observar', ok: false, motivo: 'sumiu', faria: 'recriar', codigo: 'N0 A0 U- L- I- T1 C0000<img src=x onerror=window.__xss=1>' }; await reabre();
  txt = await pg.locator('#as_vigia').innerText();
  ok(/fase de teste/.test(txt) && /N0 A0 U- L- I- T1 C0000/.test(txt) && /sumiu/.test(txt) && /Nada foi alterado/.test(txt), 'resultado inesperado na fase de teste: mostra o código pra HENRIQUECER conferir, sem mandar o advogado fazer nada', txt);
  ok(await pg.locator('#as_vigia img').count() === 0 && !(await pg.evaluate(() => window.__xss)), 'o código vem do servidor mas entra na tela como texto (sem HTML)');
  ok(/Baixa automática ligada/.test(await pg.locator('#finConteudo').innerText()), 'e a tela NÃO passa a dizer "desligada" só pela conferência em teste');
  await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(300); ok(await semRolagem(pg), 'celular (390): a linha da conferência não estoura a tela'); await pg.screenshot({ path: S + '/asaas/t5b-vigia-celular.png', fullPage: true });
  await pg.setViewportSize({ width: 1366, height: 768 });
  st.asa.vigia = { em: new Date().toISOString(), modo: 'consertar', ok: false, motivo: 'sumiu', faria: 'recriar', codigo: 'N0' }; await reabre();
  ok(await pg.locator('#as_vigia').count() === 0, 'modo consertar com problema: quem fala é o aviso normal da tela, sem linha duplicada');
  st.asa.vigia = { em: 'data-quebrada', modo: 'observar', ok: true, motivo: 'ok', faria: 'nada', codigo: '' }; await reabre();
  ok(/está ativo no Asaas\.$/.test((await pg.locator('#as_vigia').innerText()).trim()), 'data ilegível: a linha aparece sem a data, sem "Invalid Date"');
  ok(st.erros.length === 0, 'conferência: sem erro de JS', st.erros); await ctx.close();

  // 8) celular e tema claro
  ({ pg, st, ctx } = await abrir({ conectado: true, avisos: true, w: 390, h: 800 }));
  await pg.evaluate(() => { FIN.aba = 'asaas'; renderFinanceiro(); }); await pg.waitForTimeout(900);
  ok(await semRolagem(pg), 'celular (390): aba Asaas sem rolagem lateral'); await pg.screenshot({ path: S + '/asaas/t6-celular.png', fullPage: true });
  ok(st.erros.length === 0, 'celular: sem erro de JS', st.erros); await ctx.close();
  ({ pg, st, ctx } = await abrir({ conectado: true, avisos: true, claro: true, w: 1280, h: 720 }));
  await aba(pg, 'Cobrança Asaas'); await pg.screenshot({ path: S + '/asaas/t7-claro.png', fullPage: true }); ok(await semRolagem(pg) && st.erros.length === 0, 'tema claro em 1280x720: sem rolagem lateral e sem erro', st.erros); await ctx.close();
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); await b.close(); process.exit(falhas ? 1 : 0);
})();
