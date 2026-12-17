// Vigia da baixa automática no modo OBSERVAR (o padrão): confere e mostra o que viu, mas não altera
// nada no Asaas nem no banco — mesmo com o aviso interrompido, apagado ou com a chave recusada.
// Subir antes com:  VIGIA_WEBHOOK_MS=2000 REGUA_CICLO_MS=2000 ./subir.sh migrado
const B = 'http://127.0.0.1:3998', API = B + '/api/crm', PG = 'http://127.0.0.1:54331', AS = 'http://127.0.0.1:54500';
const T = '9d5c0c0e-0000-4000-8000-000000000001';
const CHAVE = '$aact_hmlg_000TESTEtesteTESTEteste000aB3x';
const SAULO = 'cccccccc-0000-4000-8000-000000000001';
let falhas = 0; const ok = (c, m, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || extra === undefined ? '' : ' → ' + JSON.stringify(extra).slice(0, 320))); if (!c) falhas++; };
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(API + rota, { method: metodo, headers: { ...(quem ? { Authorization: 'Bearer ' + quem } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); let j = null; try { j = await r.json() } catch {} return { st: r.status, j: j || {} }; };
const jget = async (u) => (await fetch(u)).json();
const db = () => jget(PG + '/_db'), asaas = () => jget(AS + '/v3/_estado');
const ctl = (rota, corpo) => fetch(AS + '/v3' + rota, { method: 'POST', body: JSON.stringify(corpo) });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const dia = (n) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const cfg = async () => (await db()).crm_asaas_config.find(c => c.tenant_id === T);
const whs = async () => (await asaas()).contas[CHAVE].webhooks;
const parcela = async (id) => (await db()).crm_parcelas.find(p => p.id === id);
const ate = async (f, ms = 12000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) return v; await espera(400); } };
/** tudo que não é leitura na conta do Asaas, em webhooks */
const mexidas = async () => (await asaas()).chamadas.filter(c => c.m !== 'GET' && /^\/webhooks/.test(c.p)).length;
const vig = async (quem) => (await call(quem || 'fran', 'GET', '/asaas')).j.vigia;
let r;

// 1) conecta: ao abrir a tela, a conferência roda e o resultado aparece
r = await call('fran', 'POST', '/asaas/conectar', { chave: CHAVE }); ok(r.st === 200 && !r.j.aviso, 'conecta a conta', r);
const wh1 = (await whs())[0]; const cfg1 = await cfg(); const m0 = await mexidas();
const v1 = await ate(async () => { const v = await vig(); return v && v.em ? v : null; });
ok(!!v1 && v1.modo === 'observar' && v1.ok === true && v1.motivo === 'ok' && v1.faria === 'nada' && v1.codigo === 'N1 A1 U1 L1 I0 T1 C1111', 'aviso saudável: a tela recebe "conferido, tudo certo" no modo observar', v1);
ok(JSON.stringify(v1 || {}).indexOf(wh1.authToken) < 0 && JSON.stringify(v1 || {}).indexOf(wh1.id) < 0, 'o resultado não leva token nem id do aviso');

// 2) quem não administra a conta não recebe esse resultado; o suporte da agência recebe (só leitura)
ok((await vig('vefin')) == null && (await vig('fina')) == null, 'quem só vê ou só lança o financeiro não recebe o resultado da conferência');
ok(!!(await vig('suporte')), 'o suporte da HENRIQUECER enxerga o resultado (pra poder ajudar)');

// 3) o Asaas interrompe a fila: no modo observar NADA é alterado — só o resultado muda
const P = (await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(10), valor: 640, descricao: 'Paga com o aviso parado' })).j.parcelas[0].id;
r = await call('fran', 'POST', '/asaas/cobrancas', { parcela: P, cpf: '52998224725' }); ok(r.st === 200, 'cobrança gerada', r);
const pg = (await asaas()).contas[CHAVE].pagamentos.find(x => x.externalReference === P);
await ctl('/_webhook', { chave: CHAVE, patch: { interrupted: true } });
await ctl('/_mudar', { chave: CHAVE, id: pg.id, patch: { status: 'RECEIVED', paymentDate: dia(0) } });
const v3 = await ate(async () => { const v = await vig(); return v && v.ok === false ? v : null; });
ok(!!v3 && v3.motivo === 'interrompido' && v3.faria === 'recriar' && v3.modo === 'observar' && v3.codigo === 'N1 A1 U1 L1 I1 T1 C1111', 'aviso interrompido: a conferência registra o que viu e o que FARIA', v3);
await espera(4500);
ok((await whs()).length === 1 && (await whs())[0].id === wh1.id && (await whs())[0].interrupted === true && await mexidas() === m0, 'mas não apaga nem recria nada na conta do Asaas', await whs());
ok((await cfg()).webhook_id === cfg1.webhook_id && (await cfg()).webhook_token === cfg1.webhook_token && !(await cfg()).ultimo_erro, 'não grava nada na configuração do escritório', await cfg());
r = await call('fran', 'GET', '/asaas'); ok(r.j.webhookOk === true && !r.j.ultimoErro, 'e a tela não passa a dizer "desligada" por conta própria', r.j);
ok((await parcela(P)).status === 'pendente', 'nem dá baixa sozinho (no modo observar ninguém repõe pagamento automaticamente)');
r = await call('fran', 'POST', '/asaas/sincronizar'); ok(r.st === 200 && (await parcela(P)).status === 'pago', 'o botão Sincronizar agora continua repondo o pagamento', r);

// 3b) respostas que eu não espero do Asaas de verdade: nada de "tudo certo" sem certeza
await ctl('/_webhook', { chave: CHAVE, patch: { interrupted: false, enabled: null } });
const v3b = await ate(async () => { const v = await vig(); return v && v.motivo === 'campos diferentes' ? v : null; });
ok(!!v3b && v3b.codigo === 'N1 A1 U1 L- I0 T1 C1111' && v3b.faria === 'nada', 'o Asaas não diz se o aviso está ligado: a conferência NÃO afirma que está ativo — fica "a confirmar", com o código', v3b);
await ctl('/_webhook', { chave: CHAVE, patch: { enabled: true } });
await ctl('/_listaWebhooks', { modo: 'estranha' });
const v3c = await ate(async () => { const v = await vig(); return v && v.motivo === 'formato inesperado' ? v : null; });
ok(!!v3c && /^F mensagem data:undefined$/.test(v3c.codigo), 'resposta fora do padrão: registra os nomes dos campos que vieram (sem valores)', v3c);
await ctl('/_listaWebhooks', { modo: 'erro403' });
const v3d = await ate(async () => { const v = await vig(); return v && v.motivo === 'erro do Asaas' ? v : null; });
ok(!!v3d && v3d.codigo === 'H403', 'o Asaas recusa a listagem (403): fica registrado com o número do erro', v3d);
await ctl('/_listaWebhooks', { modo: 'erro500' }); await espera(4500);
ok(((await vig()) || {}).codigo === 'H403', 'queda passageira (500) não apaga o que já estava registrado');
await ctl('/_listaWebhooks', { modo: 'normal' });
ok(await ate(async () => ((await vig()) || {}).motivo === 'ok'), 'voltou ao normal: a conferência volta a dizer que está tudo certo');
ok(await mexidas() === m0 && !(await cfg()).ultimo_erro, 'e nada disso alterou a conta do Asaas nem a configuração');

// 4) aviso apagado no painel do Asaas: registra "sumiu", não recria
await ctl('/_webhook', { chave: CHAVE, apagar: true });
const v4 = await ate(async () => { const v = await vig(); return v && v.motivo === 'sumiu' ? v : null; });
ok(!!v4 && v4.ok === false && v4.codigo === 'N0 A0 U- L- I- T1 C0000', 'aviso apagado: a conferência registra que sumiu', v4);
await espera(4500); ok((await whs()).length === 0 && await mexidas() === m0 && (await cfg()).webhook_id === cfg1.webhook_id, 'e não recria por conta própria');

// 5) chave recusada pelo Asaas: registra, não grava aviso de erro
await ctl('/_revogar', { chave: CHAVE });
const v5 = await ate(async () => { const v = await vig(); return v && v.motivo === 'chave recusada' ? v : null; });
ok(!!v5 && v5.faria === 'reconectar', 'chave recusada: a conferência registra', v5);
await espera(5000); ok(!(await cfg()).ultimo_erro && (await call('fran', 'GET', '/asaas')).j.webhookOk === true, 'e não escreve aviso de erro na tela do escritório');
await ctl('/_revogar', { chave: CHAVE, volta: true });

// 6) desconectar apaga o resultado guardado
r = await call('fran', 'POST', '/asaas/desconectar'); ok(r.st === 200 && (await vig()) == null, 'desconectou: o resultado da conferência some');

const fs = await import('node:fs'); const log = fs.readFileSync(new URL('./app.log', import.meta.url), 'utf8');
ok(!log.includes(CHAVE) && !log.includes(wh1.authToken), 'nenhuma chave e nenhum token de aviso no log do servidor');
ok(/Vigia do Asaas: conferência do aviso de pagamento/.test(log) && /campos/.test(log) && /interrupted/.test(log) && /N1 A1 U1 L1 I0 T1 C1111/.test(log), 'o log do servidor guarda o que foi visto (motivo, código e nomes dos campos)');
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK');
process.exit(falhas ? 1 : 0);
