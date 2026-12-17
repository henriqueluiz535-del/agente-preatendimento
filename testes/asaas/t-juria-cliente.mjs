// Contato que já é cliente e pede notícia do processo: a Júria fica em silêncio e o escritório é avisado
const B = 'http://127.0.0.1:3998', PG = 'http://127.0.0.1:54331', EVO = 'http://127.0.0.1:54410', LLM = 'http://127.0.0.1:54600';
const T = '9d5c0c0e-0000-4000-8000-000000000001', ADV = '5582900000000';
let f = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) f++; };
const dorme = ms => new Promise(r => setTimeout(r, ms));
const db = async () => (await fetch(PG + '/rest/v1/_db')).json();
const set = (tab, id, patch) => fetch(PG + '/rest/v1/_set', { method: 'POST', body: JSON.stringify({ tab, id, patch }) });
const envios = async () => (await (await fetch(EVO + '/_estado')).json()).envios;
const reqs = async () => (await fetch(LLM + '/_reqs')).json();
let seq = 0;
const wh = async (num, texto) => { await fetch(B + '/webhook/inst1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'messages.upsert', instance: 'inst1', data: { key: { remoteJid: num + '@s.whatsapp.net', fromMe: false, id: 'J' + (++seq) }, message: { conversation: texto }, pushName: 'Carlos' } }) }); await dorme(1200); };
const conv = async num => (await db()).conversations.find(c => c.contato === num);
const msgs = async id => (await db()).messages.filter(m => m.conversation_id === id);
await set('tenants', T, { whatsapp_advogado: ADV, nome_advogado: 'Dr. Francisco', tom: 'acolhedor', areas: [] });
const A = '5582911110001', Bn = '5582911110002', Cn = '5582911110003';

// 1) já é cliente pedindo notícia
await wh(A, 'Boa tarde, queria saber como está meu processo');
let e = await envios(); let c = await conv(A); let m = c ? await msgs(c.id) : []; let r = await reqs(); let d = await db();
ok(e.filter(x => x.number.includes(A)).length === 0, 'a Júria não manda NADA pra quem já é cliente e pede notícia', e);
ok(m.some(x => x.role === 'user' && /meu processo/.test(x.content)) && !m.some(x => x.role === 'assistant'), 'a mensagem da pessoa fica registrada e não há resposta da Júria na conversa', m.map(x => [x.role, x.content]));
ok(m.some(x => x.role === 'sistema' && /Já é cliente/.test(x.content)), 'a conversa ganha o aviso de que a Júria não respondeu');
ok(c && c.status === 'encaminhado', 'a conversa vai pra "Precisam de você"', c && c.status);
const av = e.filter(x => x.number.includes(ADV));
ok(av.length === 1 && /Cliente pedindo notícia/.test(av[0].text) && av[0].text.includes(A) && /Carlos/.test(av[0].text), 'o escritório é avisado no WhatsApp do advogado, com o contato e o pedido', av);
ok(!/qualificado/i.test(av[0] ? av[0].text : ''), 'o aviso não chama o contato de "lead qualificado"');
// (o banco falso não junta o upsert na mesma linha: olha todas as gravações da ficha dessa conversa)
const lds = d.leads.filter(l => l.conversation_id === (c && c.id));
ok(lds.some(l => /processo/.test(l.resumo_caso || '')) && !lds.some(l => l.qualificado === true || l.encaminhado === true || l.etapa === 'qualificado'), 'a ficha registra o pedido, sem contar como lead qualificado', lds);
ok(r.length === 1, 'uma chamada de IA só (não pede texto depois de sinalizar)', r.map(x => x.ult));
ok(/Quem JÁ É cliente do escritório/.test(r[0].system) && r[0].tools[0] && r[0].tools[0].input_schema.properties.ja_e_cliente, 'a instrução nova e o campo ja_e_cliente chegam à IA');
// 2) a pessoa insiste: silêncio, sem nova chamada de IA e sem novo aviso
await wh(A, 'Alguém pode me responder?');
e = await envios(); r = await reqs();
ok(e.filter(x => x.number.includes(A)).length === 0 && e.filter(x => x.number.includes(ADV)).length === 1 && r.length === 1, 'a pessoa insiste: continua sem resposta automática, sem gastar IA e sem repetir o aviso', [e.length, r.length]);
// 3) IA "desobedece" e escreve texto junto: mesmo assim nada vai pro contato
await wh(Bn, 'DESOBEDECE tem novidade?');
e = await envios(); c = await conv(Bn);
ok(e.filter(x => x.number.includes(Bn)).length === 0 && c && c.status === 'encaminhado', 'mesmo se a IA escrever um texto junto, ele não é enviado', e.filter(x => x.number.includes(Bn)));
// 4) lead novo de verdade: tudo como antes
await wh(Cn, 'Oi, vi o anúncio do BPC');
e = await envios(); c = await conv(Cn); m = c ? await msgs(c.id) : [];
ok(e.filter(x => x.number.includes(Cn)).length === 1 && /Júria/.test(e.find(x => x.number.includes(Cn)).text) && c.status !== 'encaminhado' && m.some(x => x.role === 'assistant') && !m.some(x => /Já é cliente/.test(x.content || '')), 'lead novo de verdade: a Júria responde e segue a triagem, como antes', [c && c.status, e.filter(x => x.number.includes(Cn))]);
ok(e.filter(x => x.number.includes(ADV)).length === 2, 'o escritório só foi avisado dos dois contatos que já eram clientes');
// 5) lead que já tinha triagem: a ficha dele NÃO é sobrescrita
d = await db(); c = await conv(Cn);
const ldC = d.leads.find(l => l.conversation_id === c.id);
await set('leads', ldC.id, { resumo_caso: 'BPC negado em 2025, filho autista', dados: { observacoes: 'tem laudo' } });
await wh(Cn, 'Doutor, tem novidade do meu processo?');
d = await db(); c = await conv(Cn); e = await envios();
const ldsC = d.leads.filter(l => l.conversation_id === c.id);
ok(c.status === 'encaminhado' && e.filter(x => x.number.includes(ADV)).length === 3, 'lead antigo que virou cliente pede notícia: silêncio e aviso ao escritório', [c.status, e.length]);
ok(ldsC.every(l => !/Quer saber como está/.test(l.resumo_caso || '')) && ldsC.some(l => /BPC negado/.test(l.resumo_caso || '') && l.dados && l.dados.observacoes === 'tem laudo'), 'a triagem que já estava na ficha não é apagada', ldsC.map(l => [l.resumo_caso, l.dados]));
// 6) mensagem que veio de clique em anúncio nunca é silenciada, mesmo se a IA sinalizar
const Dn = '5582911110004';
await fetch(B + '/webhook/inst1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'messages.upsert', instance: 'inst1', data: { key: { remoteJid: Dn + '@s.whatsapp.net', fromMe: false, id: 'AD1' }, message: { extendedTextMessage: { text: 'Quero saber do meu processo de BPC', contextInfo: { externalAdReply: { sourceId: 'AD-123', title: 'BPC negado?' } } } }, pushName: 'Lúcia' } }) }); await dorme(1200);
e = await envios(); c = await conv(Dn);
ok(e.filter(x => x.number.includes(Dn)).length === 1 && c && c.status !== 'encaminhado' && e.filter(x => x.number.includes(ADV)).length === 3, 'quem chega por anúncio é sempre atendido como lead, mesmo que a IA erre o sinal', [c && c.status, e.filter(x => x.number.includes(Dn))]);
// 7) escritório manda #atender num contato silenciado por engano: a Júria atende
const antesA = e.filter(x => x.number.includes(A)).length;
await fetch(B + '/webhook/inst1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'messages.upsert', instance: 'inst1', data: { key: { remoteJid: A + '@s.whatsapp.net', fromMe: true, id: 'CMD1' }, message: { conversation: '#atender' } } }) }); await dorme(1500);
e = await envios();
ok(e.filter(x => x.number.includes(A)).length === antesA + 1 && e.filter(x => x.number.includes(ADV)).length === 3, '#atender do escritório destrava um contato silenciado por engano (a Júria responde e não repete o aviso)', e.filter(x => x.number.includes(A)));
console.log(f ? f + ' FALHA(S)' : 'TUDO PASSOU'); process.exit(f ? 1 : 0);
