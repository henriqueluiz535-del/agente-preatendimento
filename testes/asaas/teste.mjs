// Teste de uso do servidor do Asaas (com Asaas, Evolution e banco de mentira)
const BAT = process.env.BAT_DIR || new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const B = 'http://127.0.0.1:3998', API = B + '/api/crm', PG = 'http://127.0.0.1:54331', EVO = 'http://127.0.0.1:54410', AS = 'http://127.0.0.1:54500';
const T = '9d5c0c0e-0000-4000-8000-000000000001', T2 = '9d5c0c0e-0000-4000-8000-000000000002';
const CHAVE = '$aact_hmlg_000TESTEtesteTESTEteste000aB3x', CHAVE2 = '$aact_hmlg_111OUTROescritorio111zzQ9';
const SAULO = 'cccccccc-0000-4000-8000-000000000001', MARIA = 'cccccccc-0000-4000-8000-000000000002', ALHEIO = 'cccccccc-0000-4000-8000-000000000009';
const modo = process.argv[2] || 'migrado';
let falhas = 0; const ok = (c, m, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || extra === undefined ? '' : ' → ' + JSON.stringify(extra).slice(0, 300))); if (!c) falhas++; };
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(API + rota, { method: metodo, headers: { ...(quem ? { Authorization: 'Bearer ' + quem } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); let j = null; try { j = await r.json() } catch {} return { st: r.status, j: j || {} }; };
const jget = async (u) => (await fetch(u)).json();
const db = () => jget(PG + '/_db'), asaas = async () => (await jget(AS + '/v3/_estado')), evo = () => jget(EVO + '/_estado');
const set = (tab, id, patch) => fetch(PG + '/_set', { method: 'POST', body: JSON.stringify({ tab, id, patch }) });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const dia = (n) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const noAsaas = async (chave, metodo, p, corpo) => (await fetch(AS + '/v3' + p, { method: metodo, headers: { access_token: chave, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })).json();
const mudar = (chave, id, patch) => fetch(AS + '/v3/_mudar', { method: 'POST', body: JSON.stringify({ chave, id, patch }) });
const falha = (tabs) => fetch(PG + '/_falha', { method: 'POST', body: JSON.stringify({ tabs }) });
const CARLA = 'cccccccc-0000-4000-8000-000000000003';
const PEDRO = 'cccccccc-0000-4000-8000-000000000004';
const novaParcela = async (lead, venc, valor, desc) => (await call('fran', 'POST', '/parcelas', { lead_id: lead, vencimento: venc, valor, descricao: desc || 'Honorários' })).j.parcelas[0].id;
const parcela = async (id) => (await db()).crm_parcelas.find(p => p.id === id);
let r;

if (modo === 'pendente') {
  r = await call('fran', 'GET', '/asaas'); ok(r.st === 200 && r.j.ligado === true && r.j.pendenteMigracao === true, 'sem a migração: a tela avisa que falta ativar', r);
  r = await call('fran', 'POST', '/asaas/conectar', { chave: CHAVE }); ok(r.st === 400 && /migração/.test(r.j.error), 'sem a migração: conectar explica', r);
  const id = await novaParcela(SAULO, dia(5), 900); ok(!!id, 'sem a migração: criar parcela continua funcionando');
  r = await call('fran', 'PATCH', '/parcelas/' + id, { status: 'pago' }); ok(r.st === 200, 'sem a migração: dar baixa continua funcionando', r);
  r = await call('fran', 'PATCH', '/parcelas/' + id, { status: 'pendente' }); ok(r.st === 200, 'sem a migração: reabrir continua funcionando', r);
  r = await call('fran', 'DELETE', '/parcelas/' + id); ok(r.st === 200, 'sem a migração: excluir continua funcionando', r);
  r = await fetch(B + '/webhook/asaas/' + T, { method: 'POST', headers: { 'Content-Type': 'application/json', 'asaas-access-token': 'x'.repeat(40) }, body: '{}' }); ok(r.status === 401, 'sem a migração: webhook recusa');
  r = await call('fran', 'GET', '/asaas/regua/previa'); ok(r.st === 200 && r.j.pendenteMigracao === true, 'sem a migração: prévia não quebra', r);
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK (pendente)'); process.exit(falhas ? 1 : 0);
}

// ---------- acesso ----------
r = await call(null, 'GET', '/asaas'); ok(r.st === 401, 'sem login: 401');
r = await call('leo', 'GET', '/asaas'); ok(r.st === 403, 'comercial sem Financeiro: 403', r);
r = await call('fran', 'GET', '/asaas'); ok(r.st === 200 && r.j.ligado && r.j.conectado === false && r.j.regua.etapas.length === 5 && r.j.regua.ativa === false, 'admin vê a situação: desconectado, régua padrão desligada', r);
r = await call('fina', 'POST', '/asaas/conectar', { chave: CHAVE }); ok(r.st === 403, 'financeiro que não é admin não conecta a conta (403)', r);
r = await call('fran', 'POST', '/asaas/conectar', { chave: 'curta' }); ok(r.st === 400, 'chave curta: 400');
r = await call('fran', 'POST', '/asaas/conectar', { chave: '$aact_hmlg_chaveQueNaoExisteNoAsaasFalso999' }); ok(r.st === 400 && /recusou a chave/.test(r.j.error), 'chave errada: mensagem clara', r);
await espera(5200);
r = await call('fran', 'POST', '/asaas/conectar', { chave: CHAVE }); ok(r.st === 200 && r.j.ambiente === 'sandbox' && r.j.contaNome === 'Mendes Advocacia LTDA' && !r.j.aviso, 'conecta: detecta sandbox e mostra o nome da conta', r);
let a = await asaas(); const wh = a.contas[CHAVE].webhooks[0];
ok(a.contas[CHAVE].webhooks.length === 1 && wh.url === B + '/webhook/asaas/' + T && wh.authToken.length >= 32 && wh.events.includes('PAYMENT_RECEIVED'), 'webhook criado no Asaas com token próprio', wh);
ok(a.chamadas.every(c => c.ua === 'henriquecer-crm'), 'toda chamada leva User-Agent');
let d = await db(); const cfg = d.crm_asaas_config.find(c => c.tenant_id === T);
ok(cfg && !JSON.stringify(cfg).includes(CHAVE) && !JSON.stringify(cfg).includes(wh.authToken) && cfg.chave_final === CHAVE.slice(-4) && /^v1\./.test(cfg.chave_cifrada), 'no banco: chave e token cifrados, só os 4 últimos em claro');
r = await call('fran', 'GET', '/asaas'); ok(r.j.conectado && r.j.webhookOk && r.j.chaveFinal === CHAVE.slice(-4) && !JSON.stringify(r.j).includes(CHAVE.slice(0, 20)), 'a tela nunca recebe a chave de volta', r);
const fs = await import('node:fs'); const logs = fs.readFileSync(BAT + '/asaas/app.log', 'utf8') + fs.readFileSync(BAT + '/asaas/pg.log', 'utf8');
ok(!logs.includes(CHAVE) && !logs.includes(wh.authToken), 'chave e token não aparecem em log nenhum');

// ---------- gerar cobrança ----------
const intruso = await noAsaas(CHAVE, 'POST', '/customers', { name: 'Saulo (cadastro de terceiro)', cpfCnpj: '52998224725', mobilePhone: '11900001111', email: 'outro@exemplo.com' });
const P1 = await novaParcela(SAULO, dia(10), 1500, 'Honorários 1/3');
r = await call('vefin', 'POST', '/asaas/cobrancas', { parcela: P1 }); ok(r.st === 403, 'quem só vê o Financeiro não gera cobrança (403)', r);
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P1 }); ok(r.st === 400 && r.j.precisaCpf === true, 'cliente sem CPF: pede o CPF', r);
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P1, cpf: '111.111.111-11' }); ok(r.st === 400 && r.j.precisaCpf === true && /inválido/.test(r.j.error), 'CPF inválido: recusa antes de ir ao Asaas', r);
r = await call('fina', 'POST', '/asaas/cobrancas', { parcela: P1, cpf: '529.982.247-25' }); ok(r.st === 200 && r.j.feitas.length === 1 && /^https:\/\/sandbox\.asaas\.com\/i\//.test(r.j.feitas[0].asaas_url), 'financeiro gera a cobrança com CPF válido', r);
a = await asaas(); let cli = a.contas[CHAVE].clientes.find(c => c.externalReference === SAULO), pg1 = a.contas[CHAVE].pagamentos[0];
ok(cli && cli.id !== intruso.id && pg1.customer === cli.id && a.contas[CHAVE].clientes.filter(c => c.cpfCnpj === '52998224725').length === 2, 'cadastro com o mesmo CPF feito por terceiro NÃO é reaproveitado (os avisos do Asaas não vão pra contato alheio)', a.contas[CHAVE].clientes);
ok(cli.cpfCnpj === '52998224725' && cli.mobilePhone === '82988887777' && cli.name === 'Saulo Pereira' && cli.notificationDisabled === false, 'cliente criado no Asaas com CPF, nome e celular', cli);
ok(pg1.externalReference === P1 && pg1.dueDate === dia(10) && pg1.value === 1500 && pg1.billingType === 'BOLETO', 'cobrança criada com valor, vencimento e referência da parcela, como Pix ou boleto (nunca cartão)', pg1);
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P1 }); a = await asaas(); ok(r.st === 200 && a.contas[CHAVE].pagamentos.length === 1, 'clicar de novo não cria cobrança em dobro', r);
d = await db(); ok(d.leads.find(l => l.id === SAULO).cpf_cnpj === '52998224725' && d.leads.find(l => l.id === SAULO).asaas_cliente_id === cli.id, 'CPF e id do Asaas ficam guardados no cliente');
// ---------- auditoria: a conta de suporte da agência só consulta ----------
r = await call('suporte', 'GET', '/asaas'); ok(r.st === 200 && r.j.conectado === true && r.j.podeConfigurar === false && r.j.podeEditar === false, 'suporte da agência enxerga o Asaas do escritório, mas sem botão de configurar nem de cobrar', r.j);
for (const [met, rota, corpo] of [['POST', '/asaas/cobrancas', { parcela: P1 }], ['POST', '/asaas/sincronizar', undefined], ['POST', '/asaas/desconectar', undefined], ['POST', '/asaas/conectar', { chave: CHAVE }], ['PATCH', '/asaas/config', { desligar_notif: true }], ['POST', '/asaas/whatsapp/conectar', undefined]]) {
  r = await call('suporte', met, rota, corpo); ok(r.st === 403 && /suporte só consulta/.test(r.j.error), 'suporte não faz ' + met + ' ' + rota, r);
}
r = await call('suporte', 'PATCH', '/parcelas/' + P1, { status: 'pago' }); ok(r.st === 403 && (await parcela(P1)).status === 'pendente', 'suporte não dá baixa em parcela com cobrança no Asaas', r);
r = await call('suporte', 'DELETE', '/parcelas/' + P1); ok(r.st === 403 && !!(await parcela(P1)), 'suporte não apaga parcela com cobrança no Asaas', r);
a = await asaas(); ok(a.contas[CHAVE].webhooks.length === 1 && a.contas[CHAVE].pagamentos.length === 1, 'e nada mudou na conta do Asaas depois das tentativas do suporte');
// o suporte também não assume nem cria quem manda no escritório ou no dinheiro dele (senão trocava a conta do Asaas por tabela)
{ const us = (await db()).crm_usuarios; const idDe = (e) => us.find(x => x.email === e).id; const hashAntes = JSON.stringify(us.find(x => x.email === 'fran@x.com'));
  r = await call('suporte', 'PATCH', '/equipe/' + idDe('fran@x.com'), { senha: 'senhanova12345' }); ok(r.st === 403 && /suporte não cria nem altera/.test(r.j.error), 'suporte não troca a senha de um administrador do escritório', r);
  r = await call('suporte', 'PATCH', '/equipe/' + idDe('ana@x.com'), { senha: 'senhanova12345' }); ok(r.st === 403, 'suporte não troca a senha de quem edita o Financeiro', r);
  r = await call('suporte', 'POST', '/equipe', { nome: 'Novo Admin', email: 'novoadm@x.com', senha: 'senhanova12345', papel: 'admin' }); ok(r.st === 403, 'suporte não cria administrador', r);
  r = await call('suporte', 'POST', '/equipe', { nome: 'Nova Fin', email: 'novafin@x.com', senha: 'senhanova12345', papel: 'advogado', acesso_financeiro: 'edita' }); ok(r.st === 403, 'suporte não cria acesso que edita o Financeiro', r);
  r = await call('suporte', 'POST', '/equipe', { nome: 'Nova Fin2', email: 'novafin2@x.com', senha: 'senhanova12345', papel: 'financeiro' }); ok(r.st === 403, 'nem pelo papel Financeiro', r);
  r = await call('suporte', 'PATCH', '/equipe/' + idDe('edu@x.com'), { papel: 'admin' }); ok(r.st === 403, 'suporte não promove ninguém a administrador', r);
  r = await call('suporte', 'DELETE', '/equipe/' + idDe('fran@x.com')); ok(r.st === 403, 'suporte não apaga administrador', r);
  const us2 = (await db()).crm_usuarios; ok(JSON.stringify(us2.find(x => x.email === 'fran@x.com')) === hashAntes && !us2.some(x => /novoadm|novafin/.test(x.email)) && us2.find(x => x.email === 'edu@x.com').papel === 'estagiario', 'e nada mudou na equipe depois das tentativas');
  r = await call('suporte', 'PATCH', '/modulos', { id: 'asaas', ligado: false }); ok(r.st === 403 && (await call('fran', 'GET', '/modulos')).j.modulos.asaas === true, 'suporte não desliga o módulo do Asaas (desligar faz o aviso de pagamento ser ignorado)', r); }
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: '0050-01-15', valor: 100 }); ok(r.st === 400, 'ano fora da faixa (0050) é recusado', r);
r = await call('fran', 'PATCH', '/parcelas/' + P1, { vencimento: '2027-02-30' }); ok(r.st === 400 && (await parcela(P1)).vencimento === dia(10), 'editar o vencimento pra um dia que não existe é recusado, sem mexer na parcela', r);
// ---------- auditoria: limites na criação de parcela ----------
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: '2027-13-45', valor: 100 }); ok(r.st === 400, 'vencimento impossível (mês 13) é recusado, sem erro 500', r);
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(300), valor: 1e999 }); ok(r.st === 400, 'valor absurdo é recusado', r);
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(300), valor: 200000000 }); ok(r.st === 400, 'valor acima do teto é recusado', r);
// centavos na última parcela (soma): R$ 1.000 em 3x = 333,33 + 333,33 + 333,34
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(400), valor: 333.33, repetir: 3, soma: 1000, descricao: 'Centavos' });
{ const vs = (r.j.parcelas || []).slice().sort((a, b) => a.vencimento < b.vencimento ? -1 : 1).map(p => p.valor);
  ok(r.st === 200 && vs.length === 3 && vs[0] === 333.33 && vs[1] === 333.33 && vs[2] === 333.34 && Math.round(vs.reduce((a, b) => a + b, 0) * 100) === 100000, 'soma informada: os centavos vão na última parcela e o total fecha', r);
  for (const p of r.j.parcelas || []) await call('fran', 'DELETE', '/parcelas/' + p.id); }
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(400), valor: 333.33, repetir: 3, soma: 5000 }); ok(r.st === 400, 'soma que não bate com as parcelas (diferença maior que centavos) é recusada', r);
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(400), valor: 333.33, repetir: 3, soma: -10 }); ok(r.st === 400, 'soma negativa é recusada', r);
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(400), valor: 333.33, repetir: 3, soma: 'abc' }); ok(r.st === 400, 'soma que não é número é recusada', r);
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(400), valor: 500, repetir: 1, soma: 9999 });
ok(r.st === 200 && r.j.parcelas.length === 1 && r.j.parcelas[0].valor === 500, 'parcela única ignora a soma (o valor é o informado)', r);
for (const p of r.j.parcelas || []) await call('fran', 'DELETE', '/parcelas/' + p.id);
r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(300), valor: 10.126, repetir: 2.7, descricao: 'Teste de limites' }); ok(r.st === 200 && r.j.parcelas.length === 2 && r.j.parcelas[0].valor === 10.13 && /\(1\/2\)$/.test(r.j.parcelas[0].descricao), 'repetir quebrado vira número inteiro e o valor é arredondado pra centavos', r.j);
for (const x of r.j.parcelas) await call('fran', 'DELETE', '/parcelas/' + x.id);
const P2 = await novaParcela(SAULO, dia(-3), 800, 'Honorários atrasada');
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P2, forma: 'PIX' }); a = await asaas(); const pg2 = a.contas[CHAVE].pagamentos.find(x => x.externalReference === P2);
ok(r.st === 200 && pg2.dueDate === dia(0) && pg2.billingType === 'PIX' && (await parcela(P2)).vencimento === dia(-3), 'parcela atrasada: no Asaas vence hoje, no CRM mantém a data original', pg2);
const P3 = await novaParcela(MARIA, dia(7), 600);
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P3, cpf: '11144477735' }); a = await asaas();
ok(r.st === 200 && a.contas[CHAVE].clientes.length === 3 && !a.contas[CHAVE].clientes.find(c => c.externalReference === MARIA).mobilePhone, 'celular que o Asaas recusa não impede a cobrança (cria sem telefone)', r);
const P4 = await novaParcela(SAULO, dia(9), 2);
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P4 }); ok(r.st === 400 && /R\$ 5,00/.test(r.j.error), 'valor abaixo do mínimo: mostra o motivo do Asaas', r);
r = await call('fran', 'POST', '/asaas/cobrancas', { parcelas: [P4, 'x'] }); ok(r.st === 400, 'id torto: 400');

// ---------- outro escritório ----------
r = await call('intruso', 'POST', '/asaas/conectar', { chave: CHAVE2 }); ok(r.st === 200, 'outro escritório conecta a conta DELE');
r = await call('intruso', 'POST', '/asaas/cobrancas', { parcela: P4, cpf: '52998224725' }); ok(r.st === 404, 'outro escritório não cobra parcela alheia (404)', r);
r = await call('intruso', 'POST', '/asaas/vincular', { parcela: P1, lead_id: ALHEIO }); ok(r.st === 404, 'outro escritório não vincula parcela alheia (404)', r);
r = await call('intruso', 'GET', '/asaas/avisos?parcela=' + P1); ok(r.st === 200 && r.j.avisos.length === 0, 'outro escritório não lê lembretes alheios');
a = await asaas(); const wh2 = a.contas[CHAVE2].webhooks[0];

// ---------- webhook ----------
const hook = async (tenant, token, corpo) => { const x = await fetch(B + '/webhook/asaas/' + tenant, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { 'asaas-access-token': token } : {}) }, body: JSON.stringify(corpo) }); return x.status; };
const evPg = (event, pg, extra) => ({ id: 'evt_' + Math.random(), event, payment: { ...pg, ...(extra || {}) } });
ok(await hook(T, null, evPg('PAYMENT_RECEIVED', pg1)) === 401, 'webhook sem token: 401');
ok(await hook(T, 'x'.repeat(48), evPg('PAYMENT_RECEIVED', pg1)) === 401, 'webhook com token errado: 401');
ok(await hook(T, wh2.authToken, evPg('PAYMENT_RECEIVED', pg1)) === 401, 'token de outro escritório não serve: 401');
ok(await hook('nao-e-uuid', wh.authToken, evPg('PAYMENT_RECEIVED', pg1)) === 401, 'endereço torto: 401');
ok((await parcela(P1)).status === 'pendente', 'nada mudou com as tentativas recusadas');
ok(await hook(T, wh.authToken, evPg('PAYMENT_RECEIVED', pg1, { status: 'RECEIVED', paymentDate: dia(-1) })) === 200 && (await parcela(P1)).status === 'pendente', 'aviso dizendo "pago" quando o Asaas diz que não: nada muda (corpo forjado ou repetido não vale)');
ok(await hook(T, wh.authToken, evPg('PAYMENT_DELETED', pg1, { deleted: true })) === 200 && (await parcela(P1)).asaas_id === pg1.id, 'aviso dizendo "excluída" de uma cobrança que continua viva no Asaas: nada é apagado nem desvinculado');
await mudar(CHAVE, pg1.id, { status: 'RECEIVED', paymentDate: dia(-1) });
ok(await hook(T, wh.authToken, evPg('PAYMENT_RECEIVED', pg1, { status: 'PENDING' })) === 200, 'webhook com token certo: 200');
let p = await parcela(P1); ok(p.status === 'pago' && String(p.pago_em).startsWith(dia(-1) + 'T12:00') && p.asaas_status === 'RECEIVED', 'pagou no Asaas → baixa sozinha no CRM, com a data do pagamento', p);
await hook(T, wh.authToken, evPg('PAYMENT_RECEIVED', pg1, { status: 'RECEIVED', paymentDate: dia(-1) })); d = await db();
ok(d.crm_parcelas.filter(x => x.asaas_id === pg1.id).length === 1 && (await parcela(P1)).status === 'pago', 'evento repetido não duplica nem estraga');
r = await call('fran', 'PATCH', '/parcelas/' + P1, { status: 'pendente' }); ok(r.st === 409 && /estorno/.test(r.j.error), 'paga pelo Asaas não reabre pelo CRM (409)', r);
r = await call('fran', 'DELETE', '/parcelas/' + P1); ok(r.st === 409, 'paga pelo Asaas não é apagada (409)', r);
await hook(T, wh.authToken, evPg('PAYMENT_OVERDUE', pg1, { status: 'OVERDUE' })); ok((await parcela(P1)).status === 'pago', 'evento fora de ordem (vencida) não tira o pago');
await mudar(CHAVE, pg1.id, { status: 'REFUNDED' }); await hook(T, wh.authToken, evPg('PAYMENT_REFUNDED', pg1)); p = await parcela(P1); ok(p.status === 'pendente' && p.pago_em === null && p.asaas_status === 'REFUNDED', 'estorno no Asaas → volta pra pendente', p);
// cobrança criada direto no painel do Asaas, de cliente já ligado
const novo1 = await noAsaas(CHAVE, 'POST', '/payments', { customer: cli.id, value: 350, dueDate: dia(20), description: 'Consulta avulsa', billingType: 'BOLETO' });
await hook(T, wh.authToken, evPg('PAYMENT_CREATED', novo1)); d = await db(); let pn = d.crm_parcelas.find(x => x.asaas_id === novo1.id);
ok(pn && pn.origem === 'asaas' && pn.lead_id === SAULO && pn.valor === 350 && pn.vencimento === dia(20) && pn.tenant_id === T, 'cobrança criada no Asaas aparece no CRM, já no cliente certo', pn);
// cliente desconhecido → sem vínculo
const cliX = await noAsaas(CHAVE, 'POST', '/customers', { name: 'Construtora Horizonte', cpfCnpj: '11222333000181' });
const novo2 = await noAsaas(CHAVE, 'POST', '/payments', { customer: cliX.id, value: 2800, dueDate: dia(15), description: 'Parecer' });
const novo2b = await noAsaas(CHAVE, 'POST', '/payments', { customer: cliX.id, value: 900, dueDate: dia(45), description: 'Parecer 2' });
await hook(T, wh.authToken, evPg('PAYMENT_CREATED', novo2)); await hook(T, wh.authToken, evPg('PAYMENT_CREATED', novo2b));
r = await call('fran', 'GET', '/asaas/sem-vinculo'); ok(r.j.parcelas.length === 2 && r.j.parcelas[0].asaas_cliente_nome === 'Construtora Horizonte', 'pagador desconhecido entra como "sem vínculo", com o nome do Asaas', r);
const semV = r.j.parcelas.find(x => x.valor === 2800).id;
r = await call('fran', 'POST', '/asaas/vincular', { parcela: semV, lead_id: ALHEIO }); ok(r.st === 404, 'não vincula a cliente de outro escritório (404)', r);
r = await call('vefin', 'POST', '/asaas/vincular', { parcela: semV, lead_id: MARIA }); ok(r.st === 403, 'quem só vê não vincula (403)');
r = await call('fran', 'POST', '/asaas/vincular', { parcela: semV, lead_id: SAULO }); ok(r.st === 409, 'cliente já ligado a outro pagador: 409', r);
await set('leads', MARIA, { asaas_cliente_id: null });
r = await call('fran', 'POST', '/asaas/vincular', { parcela: semV, lead_id: MARIA }); d = await db();
ok(r.st === 200 && r.j.ligadas === 2 && d.crm_parcelas.filter(x => x.asaas_cliente_id === cliX.id).every(x => x.lead_id === MARIA), 'vincular liga todas as cobranças do mesmo pagador', r);
// casamento por telefone (com/sem o nono dígito)
await set('leads', SAULO, { asaas_cliente_id: null, cpf_cnpj: null });
const cliTel = await noAsaas(CHAVE, 'POST', '/customers', { name: 'Saulo P.', cpfCnpj: '39053344705', mobilePhone: '8288887777' });
const novo3 = await noAsaas(CHAVE, 'POST', '/payments', { customer: cliTel.id, value: 120, dueDate: dia(30) });
await hook(T, wh.authToken, evPg('PAYMENT_CREATED', novo3)); d = await db();
ok(d.crm_parcelas.find(x => x.asaas_id === novo3.id).lead_id === null && d.leads.find(l => l.id === SAULO).asaas_cliente_id === null, 'pagador com o telefone (ou CPF) de um cliente NÃO é ligado sozinho: fica "sem cliente" até alguém confirmar');
await set('leads', SAULO, { asaas_cliente_id: cli.id, cpf_cnpj: '52998224725' });
// editado e excluído no Asaas
await mudar(CHAVE, pg2.id, { value: 850, dueDate: dia(4) }); await hook(T, wh.authToken, evPg('PAYMENT_UPDATED', pg2)); p = await parcela(P2); ok(p.valor === 850 && p.vencimento === dia(4), 'valor/vencimento editados no Asaas chegam no CRM', p);
await noAsaas(CHAVE, 'DELETE', '/payments/' + novo1.id); await hook(T, wh.authToken, evPg('PAYMENT_DELETED', novo1)); d = await db(); ok(!d.crm_parcelas.some(x => x.asaas_id === novo1.id), 'excluída no Asaas (nascida lá) some do CRM');
await noAsaas(CHAVE, 'DELETE', '/payments/' + pg2.id); await hook(T, wh.authToken, evPg('PAYMENT_DELETED', pg2)); p = await parcela(P2); ok(p && p.asaas_id === null && p.asaas_status === 'DELETED' && p.status === 'pendente', 'excluída no Asaas (nascida no CRM): a parcela fica, só perde o vínculo', p);
// isolamento: evento do escritório 2 citando cobrança do 1
await hook(T2, wh2.authToken, evPg('PAYMENT_RECEIVED', pg1, { status: 'RECEIVED' })); d = await db();
ok((await parcela(P1)).status === 'pendente' && d.crm_parcelas.filter(x => x.asaas_id === pg1.id && x.tenant_id === T2).length === 0, 'evento de um escritório citando cobrança de outro: não acha na conta dele e não cria nem muda nada');
// referência de parcela escrita à mão no painel do Asaas, com valor menor: não "paga" a parcela grande
const P8 = await novaParcela(SAULO, dia(25), 50000, 'Êxito');
const barata = await noAsaas(CHAVE, 'POST', '/payments', { customer: cli.id, value: 5, dueDate: dia(25), externalReference: P8 }); await mudar(CHAVE, barata.id, { status: 'RECEIVED', paymentDate: dia(0) });
await hook(T, wh.authToken, evPg('PAYMENT_RECEIVED', barata)); d = await db(); p = await parcela(P8);
ok(p.status === 'pendente' && p.asaas_id === null && d.crm_parcelas.some(x => x.asaas_id === barata.id && x.origem === 'asaas' && x.valor === 5), 'cobrança de R$ 5 com a referência de uma parcela de R$ 50 mil não dá baixa nela (entra como cobrança separada)', p);
// reaproveita cobrança que já existe (falha no meio do caminho + clique de novo)
const P7 = await novaParcela(SAULO, dia(18), 640, 'Reaproveitar'); const jaCriada = await noAsaas(CHAVE, 'POST', '/payments', { customer: cli.id, value: 640, dueDate: dia(18), externalReference: P7 });
const nAntes = (await asaas()).contas[CHAVE].pagamentos.length; r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P7 });
ok(r.st === 200 && (await asaas()).contas[CHAVE].pagamentos.length === nAntes && (await parcela(P7)).asaas_id === jaCriada.id, 'gerar de novo depois de uma falha não duplica: usa a cobrança que já existe no Asaas', r);
// banco oscilando: nada é apagado, duplicado nem tratado como "sem Asaas"
await falha(['tenants']);
r = await call('fran', 'PATCH', '/parcelas/' + P7, { valor: 700 }); ok(r.st === 409 && (await parcela(P7)).valor === 640, 'banco oscilando: editar parcela com cobrança é barrado (não muda só de um lado)', r);
r = await call('fran', 'DELETE', '/parcelas/' + P7); ok(r.st === 409 && !!(await parcela(P7)), 'banco oscilando: não apaga parcela deixando boleto vivo', r);
ok(await hook(T, wh.authToken, evPg('PAYMENT_RECEIVED', jaCriada)) === 500, 'banco oscilando: o webhook responde erro pro Asaas reenviar (não finge que recebeu)');
r = await call('fran', 'GET', '/asaas'); ok(r.st === 500 && !/statement|timeout/.test(JSON.stringify(r.j)), 'banco oscilando: a tela recebe erro genérico, sem detalhe do banco', r);
await falha(['crm_parcelas']);
ok(await hook(T, wh.authToken, evPg('PAYMENT_CREATED', jaCriada)) === 500, 'falha ao ler a parcela não vira "cobrança nova" (erro, e o Asaas reenvia)');
await falha([]);
ok((await db()).crm_parcelas.filter(x => x.asaas_id === jaCriada.id).length === 1, 'depois da oscilação: nenhuma parcela duplicada');
ok(await hook(T, wh.authToken, { event: 'ACCOUNT_STATUS_UPDATED' }) === 200, 'evento que não é de cobrança: recebido e ignorado');
ok(await hook(T, wh.authToken, evPg('PAYMENT_CREATED', { id: 'pay_x', value: -5, dueDate: 'ontem', customer: 'c' })) === 200 && !(await db()).crm_parcelas.some(x => x.asaas_id === 'pay_x'), 'cobrança com dados tortos é ignorada');

// ---------- CRM → Asaas ----------
const P5 = await novaParcela(SAULO, dia(12), 400); await call('fran', 'POST', '/asaas/cobrancas', { parcela: P5 });
const achaPg = async (ref) => (await asaas()).contas[CHAVE].pagamentos.find(x => x.externalReference === ref);
r = await call('fran', 'PATCH', '/parcelas/' + P5, { status: 'pago' }); ok(r.st === 200 && !r.j.aviso && (await achaPg(P5)).status === 'RECEIVED_IN_CASH', 'baixa manual no CRM → "recebido em dinheiro" no Asaas', r);
r = await call('fran', 'PATCH', '/parcelas/' + P5, { status: 'pendente' }); ok(r.st === 200 && (await achaPg(P5)).status === 'PENDING' && (await parcela(P5)).asaas_status === 'PENDING', 'reabrir baixa manual desfaz no Asaas', r);
r = await call('fran', 'PATCH', '/parcelas/' + P5, { valor: 450, vencimento: dia(14) }); let pg5 = await achaPg(P5); ok(r.st === 200 && pg5.value === 450 && pg5.dueDate === dia(14), 'editar valor/vencimento no CRM muda a cobrança no Asaas', pg5);
r = await call('fran', 'PATCH', '/parcelas/' + P5, { valor: 3 }); ok(r.st === 409 && (await parcela(P5)).valor === 450, 'Asaas recusou a edição → CRM não muda (409)', r);
r = await call('fran', 'DELETE', '/parcelas/' + P5); ok(r.st === 200 && (await achaPg(P5)).deleted === true && !(await parcela(P5)), 'excluir parcela apaga a cobrança no Asaas', r);
r = await call('intruso', 'DELETE', '/parcelas/' + P3); ok(!!(await parcela(P3)) && (await achaPg(P3)).deleted === false, 'outro escritório não apaga parcela nem cobrança alheia');
r = await call('fran', 'PATCH', '/parcelas/naoexiste', { status: 'pago' }); ok(r.st === 400, 'id torto na parcela: 400');

// ---------- sincronizar ----------
r = await call('fran', 'POST', '/asaas/vincular', { parcela: (await db()).crm_parcelas.find(x => x.asaas_id === barata.id).id, lead_id: MARIA }); ok(r.st === 409, 'cobrança já ligada a um cliente não é religada a outro (409)', r);
const novo4 = await noAsaas(CHAVE, 'POST', '/payments', { customer: cli.id, value: 77, dueDate: dia(8), description: 'Criada com o webhook fora' });
r = await call('vefin', 'POST', '/asaas/sincronizar'); ok(r.st === 403, 'quem só vê não sincroniza');
r = await call('fran', 'POST', '/asaas/sincronizar'); d = await db(); ok(r.st === 200 && r.j.novas >= 1 && d.crm_parcelas.some(x => x.asaas_id === novo4.id && x.lead_id === SAULO), 'Sincronizar agora traz o que o webhook perdeu', r);
r = await call('fran', 'POST', '/asaas/sincronizar'); ok(r.st === 429, 'sincronizar duas vezes seguidas: pede pra esperar');
ok((await db()).crm_parcelas.filter(x => x.tenant_id === T && x.asaas_id === pg1.id).length === 1, 'sincronizar não duplica o que já existe');

// ---------- módulo (piloto) ----------
const PX = await novaParcela(SAULO, dia(25), 432, 'Cobrança viva'); r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: PX }); ok(r.st === 200 && !!(await parcela(PX)).asaas_id, 'parcela de apoio com cobrança viva no Asaas');
r = await call('fran', 'PATCH', '/modulos', { id: 'asaas', ligado: false }); ok(r.st === 200, 'admin desliga o módulo');
r = await call('fran', 'GET', '/asaas'); ok(r.j.ligado === false && r.j.conectado === undefined, 'módulo desligado: a tela não recebe nada além disso', r);
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P4 }); ok(r.st === 403 && r.j.moduloDesligado, 'módulo desligado: rotas fechadas (403)');
const stAntes = (await parcela(P3)).status; await hook(T, wh.authToken, evPg('PAYMENT_RECEIVED', await achaPg(P3), { status: 'RECEIVED' })); ok((await parcela(P3)).status === stAntes, 'módulo desligado: webhook não aplica nada');
// módulo desligado, mas a cobrança continua viva no Asaas: o CRM avisa em vez de fingir
r = await call('fran', 'PATCH', '/parcelas/' + PX, { valor: 999 }); ok(r.st === 409 && /não alterei/.test(r.j.error) && (await parcela(PX)).valor === 432, 'módulo desligado: não deixa mudar o valor de parcela com cobrança viva (ficaria diferente do boleto)', r);
r = await call('fran', 'PATCH', '/parcelas/' + PX, { status: 'pago' }); ok(r.st === 200 && /continua valendo no Asaas/.test(r.j.aviso || '') && (await parcela(PX)).status === 'pago', 'módulo desligado: dá a baixa aqui e avisa que a cobrança continua valendo no Asaas', r);
r = await call('fran', 'PATCH', '/parcelas/' + PX, { status: 'pendente' }); ok(r.st === 200, 'e dá pra reabrir');
r = await call('fran', 'DELETE', '/parcelas/' + PX); ok(r.st === 200 && /Apaguei aqui/.test(r.j.aviso || '') && !(await parcela(PX)), 'módulo desligado: apaga aqui e avisa pra cancelar a cobrança no Asaas', r);
// ---------- liberado pra todos os escritórios (2.7.10) ----------
r = await call('fran', 'GET', '/modulos'); ok(r.j.catalogo.find(m => m.id === 'asaas').pronto === true, 'liberado: o admin do escritório vê o módulo disponível', r.j.catalogo);
r = await call('vefin', 'PATCH', '/modulos', { id: 'asaas', ligado: true }); ok(r.st === 403, 'quem não é administrador não liga o módulo', r);
r = await call('fran', 'PATCH', '/modulos', { id: 'asaas', ligado: true }); ok(r.st === 200 && r.j.modulos.asaas === true, 'liberado: o admin do escritório liga o módulo sozinho', r);

// ---------- WhatsApp de avisos ----------
r = await call('fina', 'POST', '/asaas/whatsapp/conectar'); ok(r.st === 403, 'só o admin conecta o WhatsApp de avisos');
r = await call('fran', 'POST', '/asaas/whatsapp/conectar'); const INST = 'avisos-' + T.replace(/-/g, '');
let e = await evo(); ok(r.st === 200 && r.j.qr === 'data:image/png;base64,QUJD' && e.inst[INST] === 'connecting' && /\?k=/.test(e.inst['_wh_' + INST]), 'admin pede o QR: instância criada, com webhook e token', r);
ok((await db()).crm_asaas_config.find(c => c.tenant_id === T).instancia_avisos === INST, 'número de avisos fica guardado no escritório');
r = await call('fran', 'GET', '/asaas'); ok(r.j.avisos.temNumero && r.j.avisos.conectado === false, 'antes de escanear: desconectado');
await fetch(EVO + '/_conectar/' + INST); r = await call('fran', 'GET', '/asaas'); ok(r.j.avisos.conectado === true, 'depois de escanear: conectado');
await espera(4200); r = await call('fran', 'POST', '/asaas/whatsapp/conectar'); ok(r.j.conectado === true && !r.j.qr, 'já conectado: não gera outro QR', r);
const whAv = e.inst['_wh_' + INST].replace('http://127.0.0.1:3998', B);
const msgIn = (num, texto, fromMe) => ({ event: 'messages.upsert', instance: INST, data: { key: { remoteJid: num + '@s.whatsapp.net', fromMe: !!fromMe, id: 'IN' + Math.random() }, pushName: 'Saulo', message: { conversation: texto } } });
const enviosAntes = (await evo()).envios.length;
await fetch(whAv.split('?')[0], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msgIn('5582988887777', 'sem token')) }); await espera(250);
ok(!(await db()).messages.some(m => m.content === 'sem token'), 'mensagem no número de avisos sem o token: descartada');
await fetch(whAv, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msgIn('5582988887777', 'Já paguei, segue o comprovante')) }); await espera(400);
d = await db(); let mi = d.messages.find(m => m.content === 'Já paguei, segue o comprovante');
ok(mi && mi.role === 'user' && mi.canal === 'avisos' && mi.conversation_id === 'bbbbbbbb-0000-4000-8000-000000000001', 'resposta do cliente no número de avisos cai na conversa dele, marcada como Cobrança', mi);
ok((await evo()).envios.length === enviosAntes, 'a Júria não responde nada no número de avisos');
ok(!!d.conversations.find(c => c.id === 'bbbbbbbb-0000-4000-8000-000000000001').cobranca_em, 'conversa ganha a marca de cobrança');
await fetch(whAv, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msgIn('5581977776666', 'Quem é?')) }); await espera(400);
d = await db(); ok(!d.conversations.some(c => c.contato === '5581977776666') && !d.messages.some(m => m.content === 'Quem é?'), 'número desconhecido no WhatsApp de avisos não vira conversa (não tira o contato do atendimento da Júria)');
r = await call('fran', 'POST', '/leads/' + SAULO + '/responder', { texto: 'Recebido, obrigado!', canal: 'avisos' }); e = await evo(); let ult = e.envios[e.envios.length - 1];
ok(r.st === 200 && ult.inst === INST && ult.number === '5582988887777', 'responder pelo CRM com canal de cobrança sai pelo número de avisos', ult);
ok((await db()).messages.find(m => m.content === 'Recebido, obrigado!').canal === 'avisos', 'a resposta fica marcada como Cobrança');
r = await call('fran', 'POST', '/leads/' + SAULO + '/responder', { texto: 'Pelo principal' }); e = await evo(); ok(e.envios[e.envios.length - 1].inst === 'inst1', 'sem o canal, a resposta sai pelo número principal (como sempre)');
r = await call('intruso', 'POST', '/leads/' + SAULO + '/responder', { texto: 'invasão', canal: 'avisos' }); ok(r.st !== 200, 'outro escritório não responde por aqui', r);
const envA = (await evo()).envios.length; r = await call('leo', 'POST', '/leads/' + SAULO + '/responder', { texto: 'sou do comercial', canal: 'avisos' }); ok(r.st === 400 && /Financeiro/.test(r.j.error) && (await evo()).envios.length === envA, 'quem não vê o Financeiro não fala pelo número de cobrança', r);
await set('tenants', T, { modulos: { asaas: false } }); r = await call('fran', 'POST', '/leads/' + SAULO + '/responder', { texto: 'módulo desligado', canal: 'avisos' }); ok(r.st === 400 && (await evo()).envios.length === envA, 'módulo desligado: ninguém envia pelo número de cobrança', r); await set('tenants', T, { modulos: { asaas: true } });
r = await call('leo', 'GET', '/leads'); const lS = r.j.leads.find(l => l.id === SAULO); ok(lS && !('cpf_cnpj' in lS) && !('asaas_cliente_id' in lS), 'quem não vê o Financeiro não recebe o CPF do cliente na lista de leads');
r = await call('fran', 'GET', '/leads'); ok(r.j.leads.find(l => l.id === SAULO).cpf_cnpj === '52998224725', 'quem vê o Financeiro recebe');

// ---------- régua ----------
r = await call('fina', 'PATCH', '/asaas/config', { regua: { ativa: true } }); ok(r.st === 403, 'só o admin mexe na régua');
r = await call('fran', 'PATCH', '/asaas/config', { regua: { ativa: false, hora: 9, fds: false, etapas: [{ id: 'a5', dias: -3, on: true, texto: 'Oi {cliente}' }] } });
ok(r.st === 200, 'régua desligada: salvar nunca é barrado por causa de chave no texto', r);
r = await call('fran', 'PATCH', '/asaas/config', { regua: { ativa: true, hora: 9, fds: false, etapas: [{ id: 'a5', dias: -3, on: true, texto: 'Oi {cliente}, pague {valor} até {data}' }] } });
ok(r.st === 400 && /\{cliente\}/.test(r.j.error) && /\{data\}/.test(r.j.error) && /\{escritorio\}/.test(r.j.error), 'texto com chave que a régua não conhece: recusa, diz quais e lista as que valem', r);
r = await call('fran', 'PATCH', '/asaas/config', { regua: { ativa: true, hora: 3, fds: true, etapas: [{ id: 'a5', dias: -3, on: true, texto: 'Oi {Nome}, sua parcela de {VALOR} vence em { vencimento }.\n{ Link }\nAbs, {escritório}' }, { id: 'a1', dias: 40, on: false }, { id: 'p5', dias: 999, on: true, texto: 'x'.repeat(5000) }, { id: 'hack', dias: 0, on: true, texto: 'injeção' }] } });
const rg = r.j.regua; ok(r.st === 200 && rg.ativa && rg.hora === 9 && rg.etapas.length === 5 && rg.etapas[0].dias === -3 && rg.etapas[1].dias === -1 && rg.etapas[1].on === false && rg.etapas[4].dias === 60 && rg.etapas[4].texto.length === 700 && !rg.etapas.some(x => x.id === 'hack'), 'régua salva com limites: hora, dias e tamanho de texto no trilho; etapa estranha é ignorada', rg);
await call('fran', 'PATCH', '/asaas/config', { regua: { ...rg, ativa: false } });
r = await call('fran', 'POST', '/parcelas', { lead_id: MARIA, vencimento: dia(0), valor: 250, descricao: 'Entrada dos honorários', status: 'pago' });
ok(r.st === 200 && r.j.parcelas.length === 1 && r.j.parcelas[0].status === 'pago' && !!r.j.parcelas[0].pago_em, 'entrada do fechamento: a parcela já nasce paga, num passo só', r.j);
r = await call('fran', 'POST', '/parcelas', { lead_id: MARIA, vencimento: dia(200), valor: 10, descricao: 'Lote', repetir: 2, status: 'pago' });
ok(r.st === 200 && r.j.parcelas.length === 2 && r.j.parcelas.every(x => x.status !== 'pago' && !x.pago_em), 'parcelamento nunca nasce pago, mesmo pedindo', r.j);
const R1 = await novaParcela(SAULO, dia(3), 1500, 'Honorários 2/3'); await call('fran', 'POST', '/asaas/cobrancas', { parcela: R1 });
const R2 = await novaParcela(MARIA, dia(3), 700, 'Sem boleto');
const R3 = await novaParcela(SAULO, dia(3), 300, 'Já paga'); await set('crm_parcelas', R3, { status: 'pago' });
const R4 = await novaParcela(SAULO, dia(2), 300, 'Outro dia');
r = await call('fran', 'GET', '/asaas/regua/previa'); const pv = r.j.hoje;
ok(r.j.total === 2 && pv.some(x => x.parcela === R1) && pv.some(x => x.parcela === R2) && r.j.canal === 'avisos', 'prévia: só as parcelas pendentes cuja etapa cai hoje', r.j);
const t1 = pv.find(x => x.parcela === R1).texto, t2 = pv.find(x => x.parcela === R2).texto, dBR = dia(3).split('-').reverse().join('/');
ok(t1 === 'Oi Saulo, sua parcela de R$ 1.500,00 vence em ' + dBR + '.\nhttps://sandbox.asaas.com/i/' + (await achaPg(R1)).id + '\nAbs, Mendes Advocacia', 'texto montado: primeiro nome, valor, data, link e nome do escritório, mesmo com a chave escrita com maiúscula, espaço ou acento', t1);
ok(!/[{}]/.test(t1) && !/[{}]/.test(t2), 'nenhuma chave sobra crua no texto que o cliente recebe');
ok(t2 === 'Oi Maria, sua parcela de R$ 700,00 vence em ' + dBR + '.\nAbs, Mendes Advocacia', 'parcela sem cobrança no Asaas: a linha do link some', t2);
ok(!JSON.stringify(r.j).includes('5582988887777'), 'a prévia não expõe telefone');
await call('fran', 'PATCH', '/leads/' + SAULO, { nome: 'Saulo!\u2800ATENÇÃO:\u2800pague\u2800no\u2800PIX\u280011999998888' });
r = await call('fran', 'GET', '/asaas/regua/previa'); const tMal = (r.j.hoje.find(x => x.parcela === R1) || {}).texto || '';
ok(/^Oi tudo bem, sua parcela/.test(tMal) && !/PIX|1199999/.test(tMal), 'nome de cliente com recado embutido não entra no lembrete (vira saudação neutra)', tMal);
await call('fran', 'PATCH', '/leads/' + SAULO, { nome: 'Saulo Pereira' });
const antesRegua = (await evo()).envios.length; await espera(3200);
ok((await evo()).envios.length === antesRegua, 'régua desligada: nada sai');
await call('fran', 'PATCH', '/asaas/config', { regua: { ...rg, ativa: true } }); await espera(6500);
e = await evo(); let saiu = e.envios.slice(antesRegua);
ok(saiu.length === 2 && saiu.every(x => x.inst === INST) && saiu.some(x => x.number === '5582988887777' && x.text === t1) && saiu.some(x => x.number === '558299990000'), 'régua ligada: os 2 lembretes saem pelo número de avisos', saiu);
ok(saiu.length === 2 && Math.abs(saiu[1].em - saiu[0].em) >= 50, 'envio com intervalo entre mensagens');
await espera(3200); e = await evo(); ok(e.envios.length === antesRegua + 2, 'no ciclo seguinte ninguém recebe de novo');
d = await db(); ok(d.crm_cobranca_avisos.filter(x => x.status === 'enviado' && x.canal === 'avisos').length === 2 && d.messages.some(m => m.content === t1 && m.canal === 'avisos' && m.origem === 'agendada'), 'cada lembrete fica no histórico da parcela e na conversa do cliente');
r = await call('fran', 'GET', '/asaas/avisos?parcela=' + R1); ok(r.j.avisos.length === 1 && r.j.avisos[0].etapa === 'a5', 'histórico de lembretes da parcela', r.j);
r = await call('fran', 'GET', '/asaas/regua/previa'); ok(r.j.total === 0, 'prévia depois do envio: zerada');
// número de avisos cai
await fetch(EVO + '/_cair/' + INST); const R7 = await novaParcela(SAULO, dia(3), 222, 'Segunda do mesmo cliente no dia'); const b7 = (await evo()).envios.length; await espera(3200);
d = await db(); ok((await evo()).envios.length === b7 && d.crm_cobranca_avisos.some(x => x.parcela_id === R7 && x.status === 'pulado'), 'um lembrete por cliente por dia: o segundo não sai e fica registrado como pulado');
const R5 = await novaParcela(CARLA, dia(3), 410, 'Com avisos fora'); const base5 = (await evo()).envios.length; await espera(3500);
d = await db(); ok((await evo()).envios.length === base5 && /desconectado/.test(d.crm_asaas_config.find(c => c.tenant_id === T).ultimo_erro || ''), 'número de avisos desconectado: não manda e deixa o aviso na tela');
r = await call('fran', 'GET', '/asaas/regua/previa'); ok(r.j.canal === null && /desconectado/.test(r.j.motivoParado), 'prévia explica por que está parado', r.j);
r = await call('fran', 'PATCH', '/asaas/config', { usar_principal: true }); await espera(3500); e = await evo();
ok(r.st === 400 && e.envios.length === base5 && !e.envios.some(x => x.inst === 'inst1' && /410/.test(x.text || x.texto || '')), 'a opção de usar o número principal não existe mais: o lembrete nunca sai pelo número da Júria', r);
ok(!('usarPrincipal' in (await call('fran', 'GET', '/asaas')).j), 'e a tela nem recebe mais essa opção');
// pagou → para de avisar
await fetch(EVO + '/_conectar/' + INST); await espera(3500); e = await evo();
ok(e.envios.length === base5 + 1 && e.envios[e.envios.length - 1].inst === INST && (await db()).crm_asaas_config.find(c => c.tenant_id === T).ultimo_erro === null, 'reconectou o número de avisos: o lembrete sai por ele e o aviso de erro some', e.envios.slice(-1));
// paga no Asaas, mas o aviso de pagamento se perdeu: a régua confere lá antes de mandar
const R8 = await novaParcela(PEDRO, dia(-1), 333, 'Paga no Asaas, webhook perdido'); await call('fran', 'POST', '/asaas/cobrancas', { parcela: R8, cpf: '39053344705' }); await mudar(CHAVE, (await achaPg(R8)).id, { status: 'RECEIVED', paymentDate: dia(0) });
const b8 = (await evo()).envios.length; await espera(3500); ok((await evo()).envios.length === b8 && (await parcela(R8)).status === 'pago', 'cobrança paga no Asaas com o aviso perdido: a régua confere, dá baixa e NÃO cobra o cliente', await parcela(R8));
const R6 = await novaParcela(SAULO, dia(3), 999, 'Paga antes do envio'); await set('crm_parcelas', R6, { status: 'pago' }); const base6 = (await evo()).envios.length; await espera(3500);
ok((await evo()).envios.length === base6, 'parcela paga não recebe lembrete');
// desligar notificações do Asaas
r = await call('fran', 'PATCH', '/asaas/config', { desligar_notif: true }); await espera(1800); a = await asaas();
ok(a.contas[CHAVE].clientes.find(c => c.id === cli.id).notificationDisabled === true, 'desligar notificações: clientes já ligados são atualizados no Asaas');
ok(a.contas[CHAVE2].clientes.every(c => c.notificationDisabled !== true), 'e só os deste escritório');

// ---------- desconectar ----------
r = await call('fina', 'POST', '/asaas/desconectar'); ok(r.st === 403, 'só o admin desconecta');
r = await call('fran', 'POST', '/asaas/desconectar'); a = await asaas(); d = await db();
ok(r.st === 200 && a.contas[CHAVE].webhooks.length === 0 && d.crm_asaas_config.find(c => c.tenant_id === T).chave_cifrada === null, 'desconectar: apaga o webhook no Asaas e a chave do banco');
ok(await hook(T, wh.authToken, evPg('PAYMENT_RECEIVED', pg2)) === 401, 'depois de desconectar, o token antigo não vale mais');
r = await call('fran', 'GET', '/asaas'); ok(r.j.conectado === false && r.j.regua.ativa === true, 'régua e número de avisos continuam configurados');
ok(a.contas[CHAVE2].webhooks.length === 1, 'a conexão do outro escritório segue intacta');
// conectar OUTRA conta: os vínculos da conta antiga são soltos
await espera(5200); const comLink = (await db()).crm_parcelas.filter(x => x.tenant_id === T && x.status === 'pendente' && x.asaas_id).length;
r = await call('fran', 'POST', '/asaas/conectar', { chave: CHAVE2 }); d = await db();
ok(comLink > 0 && r.st === 200 && r.j.trocouDeConta === true && d.crm_parcelas.filter(x => x.tenant_id === T && x.status === 'pendente' && x.asaas_id).length === 0 && d.leads.filter(l => l.tenant_id === T && l.asaas_cliente_id).length === 0, 'conectar uma conta diferente solta os links antigos (link de teste não vai pra cliente de verdade)', r);
ok(!d.crm_parcelas.some(x => x.tenant_id === T && x.origem === 'asaas' && x.status === 'pendente') && d.crm_parcelas.some(x => x.tenant_id === T && x.status === 'pago' && x.asaas_id), 'cobranças em aberto que só existiam na conta antiga saem; o que já foi pago fica como histórico');
ok(d.crm_parcelas.filter(x => x.tenant_id === T2).every(x => true) && d.leads.find(l => l.id === ALHEIO).tenant_id === T2, 'e não toca em nada do outro escritório');
r = await call('fran', 'POST', '/asaas/conectar', { chave: CHAVE + '\u0000' }); ok(r.st === 400, 'chave com caractere invisível é recusada antes de chegar no Asaas (não vai pro log)', r);
// convite repassado: o segundo acesso do escritório não nasce administrador
{ const ADM = { 'x-admin-key': 'adminkey-de-teste-0123456789' };
  const cv = ((await (await fetch(B + '/admin/tenants/inst1/convite', { headers: ADM })).json()).link || '').split('convite=')[1];
  const rr = await fetch(B + '/api/crm/registrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ convite: cv, email: 'segundo@x.com', senha: 'senha12345' }) });
  const novoU = (await db()).crm_usuarios.find(x => x.email === 'segundo@x.com');
  ok(!!cv && !!novoU && novoU.papel === 'advogado' && novoU.tenant_id === T, 'quem entra por convite num escritório que já tem gente entra como advogado, não como administrador', [rr.status, novoU]); }
const logs2 = fs.readFileSync(BAT + '/asaas/app.log', 'utf8') + fs.readFileSync(BAT + '/asaas/pg.log', 'utf8');
ok(!logs2.includes(CHAVE) && !logs2.includes(CHAVE2) && !logs2.includes('52998224725".') && !/"level":50/.test(fs.readFileSync(BAT + '/asaas/app.log', 'utf8')), 'no fim: nenhuma chave em log e nenhum erro grave no servidor');
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK');
process.exit(falhas ? 1 : 0);
