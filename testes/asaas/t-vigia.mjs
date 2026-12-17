// Vigia da baixa automática: o aviso de pagamento do Asaas para de funcionar e o CRM percebe e conserta sozinho.
// Aqui o vigia roda no modo CONSERTAR (o padrão é só observar — ver t-vigia-obs.mjs).
// Subir antes com:  VIGIA_WEBHOOK=consertar VIGIA_WEBHOOK_MS=2000 REGUA_CICLO_MS=2000 ./subir.sh migrado
const B = 'http://127.0.0.1:3998', API = B + '/api/crm', PG = 'http://127.0.0.1:54331', AS = 'http://127.0.0.1:54500';
const T = '9d5c0c0e-0000-4000-8000-000000000001', T2 = '9d5c0c0e-0000-4000-8000-000000000002';
const CHAVE = '$aact_hmlg_000TESTEtesteTESTEteste000aB3x', CHAVE2 = '$aact_hmlg_111OUTROescritorio111zzQ9';
const SAULO = 'cccccccc-0000-4000-8000-000000000001';
let falhas = 0; const ok = (c, m, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || extra === undefined ? '' : ' → ' + JSON.stringify(extra).slice(0, 320))); if (!c) falhas++; };
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(API + rota, { method: metodo, headers: { ...(quem ? { Authorization: 'Bearer ' + quem } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); let j = null; try { j = await r.json() } catch {} return { st: r.status, j: j || {} }; };
const jget = async (u) => (await fetch(u)).json();
const db = () => jget(PG + '/_db'), asaas = () => jget(AS + '/v3/_estado');
const ctl = (rota, corpo) => fetch(AS + '/v3' + rota, { method: 'POST', body: JSON.stringify(corpo) });
const set = (tab, id, patch) => fetch(PG + '/_set', { method: 'POST', body: JSON.stringify({ tab, id, patch }) });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const dia = (n) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const cfg = async (t) => (await db()).crm_asaas_config.find(c => c.tenant_id === (t || T));
const whs = async (k) => (await asaas()).contas[k || CHAVE].webhooks;
const parcela = async (id) => (await db()).crm_parcelas.find(p => p.id === id);
const hook = async (tenant, token, corpo) => (await fetch(B + '/webhook/asaas/' + tenant, { method: 'POST', headers: { 'Content-Type': 'application/json', 'asaas-access-token': token }, body: JSON.stringify(corpo) })).status;
/** espera até a condição valer (o vigia roda a cada 2 s) */
const ate = async (f, ms = 12000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) return v; await espera(400); } };
let r;

// 1) conecta: aviso criado, tela diz "ligada"
r = await call('fran', 'POST', '/asaas/conectar', { chave: CHAVE }); ok(r.st === 200 && !r.j.aviso, 'conecta a conta', r);
await espera(5200); r = await call('intruso', 'POST', '/asaas/conectar', { chave: CHAVE2 }); ok(r.st === 200, 'o outro escritório conecta a conta dele', r);
const wh1 = (await whs())[0]; const wh2antes = (await whs(CHAVE2))[0];
r = await call('fran', 'GET', '/asaas'); ok(r.j.webhookOk === true && (await cfg()).webhook_id === wh1.id, 'aviso de pagamento criado e a tela mostra baixa automática ligada', r.j);

// 2) saudável: o vigia confere e NÃO mexe
await espera(5000);
ok((await whs()).length === 1 && (await whs())[0].id === wh1.id && (await cfg()).webhook_id === wh1.id, 'aviso saudável: o vigia confere e não mexe em nada');
ok((await asaas()).chamadas.filter(c => c.m === 'GET' && c.p === '/webhooks').length >= 2, 'o vigia está de fato perguntando ao Asaas pelo aviso');
r = await call('fran', 'GET', '/asaas'); ok(r.j.vigia && r.j.vigia.modo === 'consertar' && r.j.vigia.ok === true && r.j.vigia.codigo === 'N1 A1 U1 L1 I0 T1 C1111', 'a tela recebe o resultado da conferência (modo consertar, tudo certo)', r.j.vigia);

// 3) o Asaas interrompe a fila enquanto um cliente paga: o vigia recria e repõe o pagamento perdido
const P = (await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(10), valor: 640, descricao: 'Paga com o aviso parado' })).j.parcelas[0].id;
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P, cpf: '52998224725' }); ok(r.st === 200, 'cobrança gerada', r);
const pg = (await asaas()).contas[CHAVE].pagamentos.find(x => x.externalReference === P);
const nParc3 = (await db()).crm_parcelas.length;
await ctl('/_criarPagamento', { chave: CHAVE, pagamento: { customer: pg.customer, value: 999, dueDate: dia(20), billingType: 'PIX', description: 'Criada direto no painel do Asaas' } });
await ctl('/_webhook', { chave: CHAVE, patch: { interrupted: true } });
await ctl('/_mudar', { chave: CHAVE, id: pg.id, patch: { status: 'RECEIVED', paymentDate: dia(0) } }); // pagou, e o aviso não chegou
const novo = await ate(async () => { const w = (await whs())[0]; return w && w.id !== wh1.id ? w : null; });
ok(!!novo && novo.interrupted === false && novo.enabled === true && (await whs()).length === 1, 'aviso interrompido pelo Asaas: o vigia apaga o velho e cria um novo', await whs());
ok((await cfg()).webhook_id === (novo || {}).id, 'o CRM passa a usar o aviso novo', (await cfg()).webhook_id);
ok(await ate(async () => (await parcela(P)).status === 'pago'), 'e o pagamento que ficou pra trás é reposto sozinho (parcela paga sem ninguém clicar em Sincronizar)', await parcela(P));
await espera(1500); ok((await db()).crm_parcelas.length === nParc3 && !(await db()).crm_parcelas.some(x => Number(x.valor) === 999), 'a reposição automática só atualiza o que já está no CRM: cobrança criada direto no Asaas não é importada sozinha');
ok(await hook(T, wh1.authToken, { event: 'PAYMENT_RECEIVED', payment: { id: pg.id } }) === 401, 'o token do aviso antigo deixa de valer');
ok(await hook(T, novo.authToken, { event: 'PAYMENT_UPDATED', payment: { id: pg.id } }) === 200, 'e o do aviso novo vale');
r = await call('fran', 'GET', '/asaas'); ok(r.j.webhookOk === true && !r.j.ultimoErro, 'a tela continua dizendo baixa automática ligada, sem aviso de erro', r.j);

// 4) alguém apaga o aviso no painel do Asaas
await ctl('/_webhook', { chave: CHAVE, apagar: true });
const novo2 = await ate(async () => (await whs())[0] || null);
ok(!!novo2 && novo2.id !== novo.id && (await cfg()).webhook_id === novo2.id && /\/webhook\/asaas\//.test(novo2.url) && novo2.url.endsWith(T), 'aviso apagado no painel do Asaas: o vigia recria com o endereço deste escritório', novo2);

// 5) aviso desligado (enabled=false)
await ctl('/_webhook', { chave: CHAVE, patch: { enabled: false } });
const novo3 = await ate(async () => { const w = (await whs())[0]; return w && w.id !== novo2.id ? w : null; });
ok(!!novo3 && novo3.enabled === true, 'aviso desligado no Asaas: recriado ligado', novo3);

// 6) o Asaas recusa criar aviso novo: a tela para de dizer "ligada" e explica
await ctl('/_recusarWebhook', { on: true }); await ctl('/_webhook', { chave: CHAVE, apagar: true });
ok(await ate(async () => (await call('fran', 'GET', '/asaas')).j.webhookOk === false), 'não deu pra recriar: a tela passa a mostrar baixa automática desligada');
r = await call('fran', 'GET', '/asaas'); ok(/parou de avisar os pagamentos/.test(r.j.ultimoErro || ''), 'e explica o que fazer', r.j.ultimoErro);
await ctl('/_recusarWebhook', { on: false });
ok(await ate(async () => { const x = (await call('fran', 'GET', '/asaas')).j; return x.webhookOk === true && !x.ultimoErro; }), 'o Asaas voltou a aceitar: o vigia recria, a tela volta a "ligada" e o aviso de erro some');
ok((await whs()).length === 1, 'continua com um aviso só (não empilha avisos repetidos)', await whs());

// 6b) o Asaas responde com erro ou com uma resposta estranha: o vigia NÃO mexe em nada (não confunde com "sumiu")
const whAntes6b = (await whs())[0]; const posts6b = (await asaas()).chamadas.filter(c => c.m === 'POST' && c.p === '/webhooks').length;
await ctl('/_listaWebhooks', { modo: 'erro500' }); await espera(5000);
await ctl('/_listaWebhooks', { modo: 'estranha' }); await espera(5000);
await ctl('/_listaWebhooks', { modo: 'normal' });
r = await call('fran', 'GET', '/asaas');
ok((await whs()).length === 1 && (await whs())[0].id === whAntes6b.id && (await asaas()).chamadas.filter(c => c.m === 'POST' && c.p === '/webhooks').length === posts6b && r.j.webhookOk === true && !r.j.ultimoErro, 'Asaas com erro ou resposta fora do padrão: o aviso fica como está e a tela não assusta ninguém', r.j);

// 6c) o aviso guardado aqui não existe mais lá, mas sobrou outro com o mesmo endereço e um token que ninguém tem
await set('crm_asaas_config', T, { webhook_id: 'wh_que_nao_existe' });
const novo6c = await ate(async () => { const w = await whs(); const c = await cfg(); return w.length === 1 && w[0].id === c.webhook_id && w[0].id !== whAntes6b.id ? w[0] : null; });
ok(!!novo6c, 'aviso com o nosso endereço, mas que não é o guardado aqui: não é dado como saudável — o vigia troca por um que ele conhece', [await whs(), (await cfg()).webhook_id]);
ok(await hook(T, (novo6c || {}).authToken || 'x'.repeat(40), { event: 'PAYMENT_UPDATED', payment: { id: pg.id } }) === 200, 'e o token do aviso novo é o que o CRM tem guardado');

// 6d) o aviso aparece no Asaas com OUTRO endereço (o Asaas escreveu diferente, o domínio mudou, ou outra instalação
// usa este banco): o vigia não apaga, não troca e não marca como parado — erra pro lado seguro
const naoGet = async () => (await asaas()).chamadas.filter(c => c.m !== 'GET' && /^\/webhooks/.test(c.p)).length;
const posts6d = await naoGet(); const url6d = (await whs())[0].url;
await ctl('/_webhook', { chave: CHAVE, patch: { url: 'https://outro-endereco.exemplo/webhook/asaas/' + T } }); await espera(5500);
r = await call('fran', 'GET', '/asaas');
ok((await whs()).length === 1 && (await whs())[0].id === novo6c.id && await naoGet() === posts6d && r.j.webhookOk === true && !r.j.ultimoErro, 'aviso que aparece no Asaas com outro endereço: o vigia não apaga, não troca e não assusta na tela', [await whs(), r.j.ultimoErro]);
await ctl('/_webhook', { chave: CHAVE, patch: { url: url6d.replace('127.0.0.1', '127.0.0.1') + '/' } }); await espera(5500);
r = await call('fran', 'GET', '/asaas');
ok((await whs())[0].id === novo6c.id && await naoGet() === posts6d && r.j.webhookOk === true && !r.j.ultimoErro, 'mesmo endereço escrito de outro jeito (barra no fim): tratado como o mesmo, nada muda');
await ctl('/_webhook', { chave: CHAVE, patch: { url: url6d } }); await espera(2500);

// 7) chave revogada no Asaas, com um cliente pagando no meio
const P7 = (await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(12), valor: 310, descricao: 'Paga com a chave revogada' })).j.parcelas[0].id;
await call('fran', 'POST', '/asaas/cobrancas', { parcela: P7 }); const pg7 = (await asaas()).contas[CHAVE].pagamentos.find(x => x.externalReference === P7);
const whVivo = (await whs())[0];
const gets7 = async () => (await asaas()).chamadas.filter(c => c.m === 'GET' && c.p === '/webhooks').length;
await ctl('/_revogar', { chave: CHAVE }); const g7 = await gets7();
await ate(async () => (await gets7()) > g7, 6000); await ctl('/_revogar', { chave: CHAVE, volta: true }); await espera(4500);
r = await call('fran', 'GET', '/asaas'); ok(r.j.webhookOk === true && !r.j.ultimoErro, 'o Asaas recusou a chave UMA vez e voltou: a tela não acusa chave inválida', r.j);
await ctl('/_revogar', { chave: CHAVE });
ok(await ate(async () => /chave do Asaas deixou de valer/.test((await call('fran', 'GET', '/asaas')).j.ultimoErro || '')), 'chave apagada no Asaas: a tela pede pra reconectar com uma chave nova');
r = await call('fran', 'GET', '/asaas'); ok(r.j.webhookOk === false, 'e a baixa automática aparece como desligada', r.j);
await ctl('/_mudar', { chave: CHAVE, id: pg7.id, patch: { status: 'RECEIVED', paymentDate: dia(0) } });
ok(await hook(T, whVivo.authToken, { event: 'PAYMENT_RECEIVED', payment: { id: pg7.id } }) === 500, 'evento que chega com a chave recusada pede reenvio ao Asaas (se a recusa for passageira, o pagamento não se perde)');
ok((await parcela(P7)).status === 'pendente', 'enquanto a chave não vale, a parcela fica pendente (não inventa baixa)');
await ctl('/_revogar', { chave: CHAVE, volta: true });
ok(await ate(async () => { const x = (await call('fran', 'GET', '/asaas')).j; return x.webhookOk === true && !x.ultimoErro; }), 'a chave voltou a valer: o vigia percebe e limpa o aviso');
ok(await ate(async () => (await parcela(P7)).status === 'pago'), 'e o pagamento feito nesse intervalo é reposto sozinho', await parcela(P7));

// 8) aviso de erro de OUTRA coisa não é apagado pelo vigia
await set('crm_asaas_config', T, { ultimo_erro: 'Lembretes parados: o WhatsApp de avisos está desconectado.' }); await espera(5000);
ok(/WhatsApp de avisos/.test((await cfg()).ultimo_erro || ''), 'aviso de outro assunto (WhatsApp de cobrança) continua na tela: o vigia só limpa o que é dele', (await cfg()).ultimo_erro);

// 9) módulo desligado: o vigia não mexe na conta do escritório
await call('fran', 'PATCH', '/modulos', { id: 'asaas', ligado: false }); await espera(2500);
await ctl('/_webhook', { chave: CHAVE, apagar: true }); await espera(6000);
ok((await whs()).length === 0, 'módulo desligado: o vigia não recria aviso na conta do escritório');
await call('fran', 'PATCH', '/modulos', { id: 'asaas', ligado: true });
ok(await ate(async () => (await whs()).length === 1), 'módulo religado: o aviso volta sozinho');

// 10) desconectou: nada de vigia. Pagou enquanto estava desconectado: ao reconectar, a baixa vem sozinha
const P10 = (await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(14), valor: 275, descricao: 'Paga com a conta desconectada' })).j.parcelas[0].id;
await call('fran', 'POST', '/asaas/cobrancas', { parcela: P10 }); const pg10 = (await asaas()).contas[CHAVE].pagamentos.find(x => x.externalReference === P10);
r = await call('fran', 'POST', '/asaas/desconectar'); ok(r.st === 200, 'desconecta');
await ctl('/_mudar', { chave: CHAVE, id: pg10.id, patch: { status: 'RECEIVED', paymentDate: dia(0) } });
await espera(6000); ok((await whs()).length === 0 && (await parcela(P10)).status === 'pendente', 'conta desconectada: o vigia não cria aviso nem mexe em parcela', await whs());
r = await call('fran', 'POST', '/asaas/conectar', { chave: CHAVE }); ok(r.st === 200 && r.j.trocouDeConta === false, 'reconecta a mesma conta', r);
ok(await ate(async () => (await parcela(P10)).status === 'pago'), 'reconectou: o pagamento feito enquanto estava desconectado dá baixa sozinho', await parcela(P10));
r = await call('fran', 'POST', '/asaas/desconectar'); await espera(4500); ok((await whs()).length === 0, 'desconectado de novo: sem aviso');

// 11) o outro escritório não foi tocado em nenhum momento
const wh2depois = (await whs(CHAVE2))[0];
ok(!!wh2depois && wh2depois.id === wh2antes.id && wh2depois.authToken === wh2antes.authToken && (await cfg(T2)).webhook_id === wh2antes.id, 'o aviso do outro escritório ficou intacto o tempo todo', wh2depois);
const fs = await import('node:fs'); const log = fs.readFileSync(new URL('./app.log', import.meta.url), 'utf8');
ok(!log.includes(CHAVE) && !log.includes(CHAVE2) && !log.includes((novo || {}).authToken || 'xxxxxxxx'), 'nenhuma chave e nenhum token de aviso no log do servidor');
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK');
process.exit(falhas ? 1 : 0);
