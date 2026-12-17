// Cliente fechado: a Júria não atua. Pré-atendimento: tudo como antes. Áudio do celular do escritório: tocável.
const REPO = process.env.REPO_DIR || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
process.env.ADMIN_API_KEY='adminkey-de-teste-0123456789'; process.env.SUPABASE_URL='http://127.0.0.1:54331'; process.env.SUPABASE_SERVICE_ROLE_KEY='srk'; process.env.EVOLUTION_API_URL='http://127.0.0.1:54410'; process.env.EVOLUTION_API_KEY='evo'; process.env.ANTHROPIC_API_KEY='x';
const R = await import(REPO + '/dist/db/repositories.js');
const B = 'http://127.0.0.1:3998', PG = 'http://127.0.0.1:54331', EVO = 'http://127.0.0.1:54410';
const T = '9d5c0c0e-0000-4000-8000-000000000001', T2 = '9d5c0c0e-0000-4000-8000-000000000002';
const C = n => 'bbbbbbbb-0000-4000-8000-00000000000' + n, L = n => 'cccccccc-0000-4000-8000-00000000000' + n;
let f = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) f++; };
const dorme = ms => new Promise(r => setTimeout(r, ms));
const db = async () => (await fetch(PG + '/rest/v1/_db')).json();
const set = (tab, id, patch) => fetch(PG + '/rest/v1/_set', { method: 'POST', body: JSON.stringify({ tab, id, patch }) });
const falha = tabs => fetch(PG + '/rest/v1/_falha', { method: 'POST', body: JSON.stringify({ tabs }) });
const evo = async () => (await fetch(EVO + '/_estado')).json();
let seq = 0;
const wh = async (num, fromMe, message, id) => { await fetch(B + '/webhook/inst1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'messages.upsert', instance: 'inst1', data: { key: { remoteJid: num + '@s.whatsapp.net', fromMe, id: id || 'M' + (++seq) }, message, pushName: 'Fulano' } }) }); await dorme(900); };
const msgs = async c => (await db()).messages.filter(m => m.conversation_id === c);
const conv = async c => (await db()).conversations.find(x => x.id === c);
const SAULO = '5582988887777', MARIA = '558299990000', CARLA = '5582966665555', PEDRO = '5582955554444';

// --- preparo: Maria e Pedro ainda são leads (pré-atendimento); Saulo e Carla são clientes
await set('leads', L(2), { etapa: 'qualificado' }); await set('leads', L(4), { etapa: 'reuniao' });

// 1) a pergunta "é cliente?"
ok(await R.conversaDeCliente(T, C(1)) === true, 'lead em Venda fechada conta como cliente');
ok(await R.conversaDeCliente(T, C(2)) === false, 'lead em outra etapa não conta como cliente');
ok(await R.conversaDeCliente(T2, C(1)) === false, 'outro escritório nunca enxerga o cliente alheio');
await falha(['leads']); ok(await R.conversaDeCliente(T, C(1)) === false, 'banco fora do ar: vale o comportamento de sempre (não trava lead novo)');
ok(await R.conversaDeCliente(T, C(1), true) === true && await R.conversaDeCliente(T, C(2), true) === true, 'banco fora do ar no follow-up: na dúvida, não dispara mensagem (pula a rodada)'); await falha([]);

// 2) cliente escreve com a pausa de 24h já vencida: a Júria NÃO reassume
await set('conversations', C(1), { status: 'pausado', pausado_ate: '2020-01-01T00:00:00Z' });
const env0 = (await evo()).envios.length;
await wh(SAULO, false, { conversation: 'Doutor, alguma novidade do meu processo?' });
let m1 = await msgs(C(1)); let c1 = await conv(C(1));
ok(m1.some(m => m.role === 'user' && /novidade do meu processo/.test(m.content)), 'mensagem do cliente fica registrada na conversa', m1);
ok(c1.status === 'encaminhado', 'conversa do cliente não volta pra Júria: fica com o escritório (aparece em Precisam de você)', c1.status);
ok(!m1.some(m => /reassumiu/.test(m.content || '')), 'não aparece "Júria reassumiu" na conversa do cliente');
ok((await evo()).envios.length === env0, 'nenhuma mensagem automática sai pro cliente');
// mesmo com a conversa "ativa" (ex.: lead fechado no meio da triagem)
await set('conversations', C(1), { status: 'ativo', pausado_ate: null });
await wh(SAULO, false, { conversation: 'Oi, tudo bem?' });
ok((await evo()).envios.length === env0 && (await msgs(C(1))).filter(m => m.role === 'assistant').length === 0, 'cliente com conversa ativa: a Júria também não responde');
ok((await conv(C(1))).status === 'encaminhado', 'e a conversa sai da fila da Júria (não vira candidata a follow-up)');
// áudio do cliente: nada automático, fica tocável
await wh(SAULO, false, { audioMessage: { seconds: 5 } }, 'CLIAUD1');
m1 = await msgs(C(1));
ok((await evo()).envios.length === env0, 'cliente manda áudio: a Júria não responde "recebi seu áudio" nem "não entendi"', (await evo()).envios.slice(env0));
ok(m1.some(m => m.role === 'user' && /^\[áudio\]\[audio:/.test(m.content)), 'o áudio do cliente fica na conversa com player', m1.map(m => m.content));
await wh(SAULO, false, { audioMessage: { seconds: 5 } }, 'SEMCLI');
m1 = await msgs(C(1));
ok((await evo()).envios.length === env0 && m1.some(m => m.role === 'user' && m.content === '[áudio]'), 'áudio do cliente sem arquivo: registra "[áudio]" e continua sem resposta automática', m1.map(m => m.content));
// comandos não devolvem cliente pra Júria
await wh(SAULO, true, { conversation: '#voltar' });
await wh(SAULO, true, { conversation: '#atender' });
m1 = await msgs(C(1));
ok((await conv(C(1))).status === 'encaminhado' && (await evo()).envios.length === env0 && m1.filter(m => /já é cliente/.test(m.content || '')).length === 2, '#voltar e #atender num cliente: nada acontece, só o aviso de que é cliente', [(await conv(C(1))).status, m1.map(m => m.content)]);

// 3) pré-atendimento continua igual: pausa vencida + lead escreve = Júria reassume
await set('conversations', C(2), { status: 'pausado', pausado_ate: '2020-01-01T00:00:00Z' });
await wh(MARIA, false, { conversation: 'Ainda estou interessada' });
let c2 = await conv(C(2)); let m2 = await msgs(C(2));
ok(c2.status !== 'pausado' && m2.some(m => /reassumiu/.test(m.content || '')), 'lead do pré-atendimento: pausa vencida devolve a conversa pra Júria, como antes', [c2.status, m2.map(m => m.content)]);
// áudio de lead do pré-atendimento continua com a resposta de sempre (transcrição desligada neste teste)
const envA = (await evo()).envios.length;
await wh(MARIA, false, { audioMessage: { seconds: 4 } }, 'LEADAUD');
ok((await evo()).envios.slice(envA).some(e => e.number.includes('99990000') && /Recebi seu áudio/.test(e.text)), 'lead do pré-atendimento manda áudio: resposta de sempre, sem mudança', (await evo()).envios.slice(envA));
await set('conversations', C(2), { status: 'pausado', pausado_ate: null });
await wh(MARIA, true, { conversation: '#voltar' });
ok((await conv(C(2))).status === 'ativo', 'lead do pré-atendimento: #voltar continua devolvendo a conversa pra Júria');

// 4) escritório manda texto pelo celular
await wh(CARLA, true, { conversation: 'Carla, protocolamos a petição hoje.' });
let c3 = await conv(C(3)); let m3 = await msgs(C(3));
ok(m3.some(m => m.role === 'advogado' && /protocolamos/.test(m.content)), 'texto do celular do escritório fica registrado na conversa do cliente', m3);
ok(c3.status === 'encaminhado' && !m3.some(m => /Júria pausada/.test(m.content || '')), 'cliente: não pausa nem mostra o aviso "Júria pausada"', [c3.status, m3.map(m => m.content)]);
await set('conversations', C(2), { status: 'ativo', pausado_ate: null });
await wh(MARIA, true, { conversation: 'Oi Maria, aqui é o Dr. Francisco.' });
c2 = await conv(C(2)); m2 = await msgs(C(2));
ok(c2.status === 'pausado' && new Date(c2.pausado_ate).getTime() > Date.now() + 23 * 3600e3 && m2.some(m => /Júria pausada por 24h/.test(m.content || '')), 'lead do pré-atendimento: escritório assumiu = pausa de 24h com aviso, como antes', [c2.status, c2.pausado_ate]);

// 5) áudio gravado no celular do escritório
await wh(CARLA, true, { audioMessage: { seconds: 7 } }, 'AUD1');
m3 = await msgs(C(3)); let a1 = m3.find(m => m.wa_id === 'AUD1' || /\[audio:/.test(m.content || ''));
ok(a1 && a1.role === 'advogado' && new RegExp('^\\[áudio\\]\\[audio:' + T + '/anexos/[A-Za-z0-9._-]+\\]$').test(a1.content), 'áudio do celular fica com player (arquivo guardado na pasta do próprio escritório)', a1 || m3);
ok(a1 && /^\[áudio\]\[audio:[A-Za-z0-9._\/-]{1,200}\]$/.test(a1.content), 'o caminho do áudio é do formato que a tela sabe tocar');
ok(m3.filter(m => /áudio/.test(m.content || '')).length === 1, 'o áudio entra uma vez só na conversa', m3.map(m => m.content));
await wh(CARLA, true, { audioMessage: { seconds: 3 } }, 'SEM1');
m3 = await msgs(C(3)); ok(m3.filter(m => m.content === '[áudio]').length === 1, 'WhatsApp não devolveu o arquivo: registra "[áudio]" sem player, sem travar');
await wh(CARLA, true, { audioMessage: { seconds: 3 } }, 'IMG1');
m3 = await msgs(C(3)); ok(m3.filter(m => m.content === '[áudio]').length === 2 && m3.filter(m => /\[audio:/.test(m.content)).length === 1, 'arquivo que não é áudio não é guardado como áudio');
// lead do pré-atendimento: áudio do escritório pausa a Júria E fica tocável
await set('conversations', C(4), { status: 'ativo', pausado_ate: null });
await wh(PEDRO, true, { audioMessage: { seconds: 9 } }, 'AUD2');
let c4 = await conv(C(4)); let m4 = await msgs(C(4));
ok(c4.status === 'pausado' && m4.some(m => /\[áudio\]\[audio:/.test(m.content || '')), 'lead do pré-atendimento: áudio do escritório pausa a Júria e fica tocável', [c4.status, m4.map(m => m.content)]);
ok(c3.status === 'encaminhado' && (await conv(C(3))).status === 'encaminhado', 'cliente continua sem pausa depois dos áudios');
// outro escritório não é afetado
ok((await msgs(C(9))).length === 0, 'nada vaza pra conversa de outro escritório');
console.log(f ? f + ' FALHA(S)' : 'TUDO PASSOU'); process.exit(f ? 1 : 0);
