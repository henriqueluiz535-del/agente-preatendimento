// Mais de uma OAB por escritório — teste de servidor com banco e Diário (DJEN) de mentira.
// Subir antes com:  DJEN_CICLO_MS=2000 ./subir-oab.sh migrado   (ou  DJEN_SYNC_MIN_MS=60000 ./subir-oab.sh pendente)     ·     uso: node t-oab.mjs [migrado|pendente]
const MODO = process.argv[2] === 'pendente' ? 'pendente' : 'migrado';
const B = 'http://127.0.0.1:3996', API = B + '/api/crm', PG = 'http://127.0.0.1:54800', DJ = 'http://127.0.0.1:54810';
const T = '9d5c0c0e-0000-4000-8000-000000000001', T2 = '9d5c0c0e-0000-4000-8000-000000000002';
let falhas = 0; const ok = (c, m, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || extra === undefined ? '' : ' → ' + JSON.stringify(extra).slice(0, 420))); if (!c) falhas++; };
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(API + rota, { method: metodo, headers: { ...(quem ? { Authorization: 'Bearer ' + quem } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); let j = null; try { j = await r.json(); } catch {} return { st: r.status, j }; };
const jget = async (u) => (await fetch(u)).json();
const db = () => jget(PG + '/_db'), djen = () => jget(DJ + '/_estado');
const post = (u, corpo) => fetch(u, { method: 'POST', body: JSON.stringify(corpo) });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const ate = async (f, ms = 12000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) return v; await espera(250); } };
const dia = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const ints = async (t) => (await db()).crm_intimacoes.filter(p => p.tenant_id === (t || T));
const umaInt = async (djenId, t) => (await ints(t)).find(p => p.djen_id === djenId);
const extras = async (t) => (await db()).crm_oabs.filter(o => o.tenant_id === (t || T));
const avisos = async (t) => (await db()).pushes.filter(x => x === (t || T)).length;
const pub = (id, dias, oabs, processo, texto) => post(DJ + '/_publicar', { id, data: dia(dias), oabs, processo: processo || '000' + id.replace(/\D/g, '').padStart(4, '0') + '-11.2026.8.02.0001', ...(texto ? { texto } : {}) });
const ids = (lista) => lista.map(x => x.djen_id).sort().join(',');
let r;

// a tela do CRM sai comprimida (ela tem ~600 KB) e, sem mudar de versão, o navegador nem baixa de novo
{
  const zlib = await import('node:zlib'); const http = await import('node:http');
  const pega = (cab) => new Promise((res) => http.get(B + '/crm', { headers: cab }, (r) => { const p = []; r.on('data', (c) => p.push(c)); r.on('end', () => res({ st: r.statusCode, h: r.headers, corpo: Buffer.concat(p) })); }));
  const puro = await pega({ 'Accept-Encoding': 'identity' });
  const gz = await pega({ 'Accept-Encoding': 'gzip, deflate' });
  const br = await pega({ 'Accept-Encoding': 'gzip, deflate, br' });
  ok(puro.st === 200 && !puro.h['content-encoding'] && /var VERSAO='/.test(puro.corpo.toString('utf8')) && puro.corpo.length > 400000, 'tela do CRM sem compressão (quem não aceita): chega inteira, como antes', [puro.st, puro.h['content-encoding'], puro.corpo.length]);
  ok(gz.h['content-encoding'] === 'gzip' && zlib.gunzipSync(gz.corpo).equals(puro.corpo) && gz.corpo.length < puro.corpo.length / 3, 'com gzip: mesmo conteúdo, menos de 1/3 do tamanho', [gz.h['content-encoding'], gz.corpo.length, puro.corpo.length]);
  ok(br.h['content-encoding'] === 'br' && zlib.brotliDecompressSync(br.corpo).equals(puro.corpo) && br.corpo.length < gz.corpo.length, 'com brotli (navegadores atuais): mesmo conteúdo, menor ainda', [br.h['content-encoding'], br.corpo.length]);
  const de304 = await pega({ 'Accept-Encoding': 'gzip, br', 'If-None-Match': br.h.etag });
  const outra = await pega({ 'Accept-Encoding': 'gzip, br', 'If-None-Match': '"versao-antiga"' });
  ok(!!br.h.etag && br.h['cache-control'] === 'no-cache' && /accept-encoding/i.test(br.h.vary || '') && de304.st === 304 && de304.corpo.length === 0 && outra.st === 200 && outra.corpo.length > 1000, 'quem já tem esta versão recebe 304 (não baixa de novo); quem tem versão antiga recebe a nova', [br.h.etag, de304.st, outra.st]);
  console.log('     tamanhos da tela do CRM — sem compressão: ' + puro.corpo.length + ' · gzip: ' + gz.corpo.length + ' · brotli: ' + br.corpo.length);
}

// o texto do aviso: uma publicação que cita dois advogados do escritório = UM aviso, dizendo em nome de quem
{
  const { textoAvisoNovas, juntarNomes } = await import('../../dist/core/intimacoesTexto.js');
  const O2 = [{ ref: '11111/AL', nome: 'Dr. Francisco' }, { ref: '22222/AL', nome: 'Dr. João' }];
  let a = textoAvisoNovas([{ tribunal: 'TJAL', processo: '0700001-11.2026.8.02.0001', oabs: ['11111/AL', '22222/AL'] }], 1, O2);
  ok(a.titulo === '⚖️ Intimação nova no Diário' && /TJAL · 0700001-11\.2026\.8\.02\.0001 — em nome de Dr\. Francisco e Dr\. João — menu Intimações$/.test(a.corpo), 'aviso de publicação que cita os dois: um texto só, "em nome de Dr. Francisco e Dr. João"', a);
  a = textoAvisoNovas([{ tribunal: 'TJAL', processo: '1', oabs: ['22222/AL'] }], 1, O2);
  ok(/em nome de Dr\. João —/.test(a.corpo) && !/Francisco/.test(a.corpo), 'publicação só do João: o aviso diz só o nome dele', a);
  a = textoAvisoNovas([{ tribunal: 'TJAL', processo: '1', oabs: ['11111/AL'] }], 1, [{ ref: '11111/AL', nome: null }, { ref: '22222/AL', nome: null }]);
  ok(/em nome de OAB 11111\/AL —/.test(a.corpo), 'OAB sem nome cadastrado: o aviso mostra o número', a);
  a = textoAvisoNovas([{ tribunal: 'TJAL', processo: '0700001', oabs: ['11111/AL'] }], 1, [{ ref: '11111/AL', nome: 'Dr. Francisco' }]);
  ok(a.corpo === 'TJAL · 0700001 — menu Intimações', 'escritório de uma OAB só: o aviso não fala em nome de quem (como sempre foi)', a);
  a = textoAvisoNovas([{ oabs: ['11111/AL', '22222/AL'] }, { oabs: ['22222/AL', '11111/AL'] }, { oabs: ['22222/AL'] }], 3, O2);
  ok(a.titulo === '⚖️ 3 intimações novas no Diário' && a.corpo === '2 em nome de Dr. Francisco e Dr. João · 1 em nome de Dr. João — menu Intimações', 'várias de uma vez: um aviso só, com a conta por pessoa', a);
  a = textoAvisoNovas([{ tribunal: 'TJAL', processo: '1', oabs: ['99999/SP', '11111/AL'] }], 1, [{ ref: '11111/AL', nome: 'Dr.\n  Francisco  ' + 'x'.repeat(80) }, { ref: '22222/AL', nome: null }]);
  ok(!/99999/.test(a.corpo) && !/\n/.test(a.corpo) && a.corpo.length < 140, 'OAB que não é do escritório não entra no texto; nome comprido ou com quebra de linha é aparado', a);
  ok(juntarNomes(['A']) === 'A' && juntarNomes(['A', 'B']) === 'A e B' && juntarNomes(['A', 'B', 'C']) === 'A, B e C', 'lista de nomes: "A", "A e B", "A, B e C"');
  a = textoAvisoNovas([{ tribunal: 'TJAL', processo: '1', oabs: ['22222/AL'] }], 1, [{ ref: '22222/AL', nome: 'Dr. João' }, { ref: '22222/AL', nome: 'Dr. João' }, { ref: '11111/AL', nome: null }]);
  ok(/em nome de Dr\. João —/.test(a.corpo), 'a mesma OAB listada duas vezes não vira "João e João"', a);
  const { chaveMesmaComunicacao: ch } = await import('../../dist/core/intimacoesTexto.js');
  const TX = 'Ficam as partes intimadas para se manifestarem no prazo de 15 (quinze) dias úteis.';
  const base = { tribunal: 'TJAL', processo: '0700001-11.2026.8.02.0001', data: '2026-12-18', teor: TX };
  ok(ch(base) !== null && ch(base) === ch({ ...base, processo: '07000011120268020001', tribunal: ' tjal ', teor: '  ' + TX.replace(/ /g, '  ') }), 'mesma comunicação: mesmo tribunal, processo (com ou sem máscara), data e texto');
  ok(ch(base) !== ch({ ...base, teor: TX.replace('15 (quinze)', '5 (cinco)') }) && ch(base) !== ch({ ...base, data: '2026-12-19' }) && ch(base) !== ch({ ...base, processo: '0700002-11.2026.8.02.0001' }) && ch(base) !== ch({ ...base, tribunal: 'TRT19' }), 'texto, data, processo ou tribunal diferente = comunicação diferente (nunca junta dois prazos)');
  ok(ch({ ...base, teor: 'Fica intimado.' }) === null && ch({ ...base, processo: null }) === null && ch({ ...base, data: null }) === null && ch({ ...base, teor: null }) === null, 'sem texto suficiente, sem processo ou sem data: não afirma que é a mesma (não junta)');
  ok(ch({ ...base, orgao: '1ª Vara', tipo: 'Intimação' }) === ch({ ...base, orgao: ' 1ª  vara ', tipo: 'INTIMAÇÃO' }) && ch({ ...base, orgao: '1ª Vara' }) !== ch({ ...base, orgao: '2ª Vara' }) && ch({ ...base, tipo: 'Intimação' }) !== ch({ ...base, tipo: 'Citação' }), 'órgão ou tipo diferente = comunicação diferente');
  const LONGO = 'A'.repeat(4000);
  ok(ch({ ...base, teor: LONGO }) === null && ch({ ...base, teor: LONGO, teor_hash: 'h1' }) !== null && ch({ ...base, teor: LONGO, teor_hash: 'h1' }) === ch({ ...base, teor: LONGO, teor_hash: 'h1' }) && ch({ ...base, teor: LONGO, teor_hash: 'h1' }) !== ch({ ...base, teor: LONGO, teor_hash: 'h2' }), 'texto que bateu no limite de 4.000 caracteres: só é "a mesma" se a impressão digital do texto INTEIRO for igual; sem ela, não junta');
}

// O Diário de mentira: P1 só da principal; P2 cita os dois advogados; P3 só da Dra. Ana; P4 da suplementar em SP; PT2 do outro escritório
await pub('P1', 2, ['11111/AL']); await pub('P2', 1, ['11111/AL', '22222/AL']); await pub('P3', 3, ['22222/AL']); await pub('P4', 10, ['33333/SP']); await pub('PT2', 1, ['77777/SP']);
// publicação antiga da principal, gravada ANTES do SQL (sem marca de OAB)
await post(PG + '/_semear', { tab: 'crm_intimacoes', linha: { tenant_id: T, djen_id: 'ANTIGA', data: dia(40), processo: '0000001-00.2025.8.02.0001', tribunal: 'TJAL', lida: true, tratada: true } });
// o outro escritório já tem a publicação dele
r = await call('intruso', 'POST', '/intimacoes/sync'); ok(r.st === 200 && r.j.novas === 1, 'outro escritório: a conferência dele traz só a publicação dele', r);

r = await call('fran', 'POST', '/intimacoes/sync');
ok(r.st === 200 && r.j.novas === 2 && ids(await ints()) === 'ANTIGA,P1,P2', 'só a OAB principal: a conferência traz as 2 publicações dela (como sempre)', [r, ids(await ints())]);

if (MODO === 'pendente') {
  ok((await ints()).every(p => !('oabs' in p)), 'ANTES do SQL: as publicações são gravadas sem a marca de OAB (nada quebra)');
  r = await call('fran', 'GET', '/intimacoes?status=todas');
  ok(r.st === 200 && r.j.temOabs === false && r.j.oabs.length === 1 && r.j.oabs[0].principal && r.j.intimacoes.length === 3 && !('oabs' in r.j.intimacoes[0]), 'ANTES do SQL: a página funciona como hoje e diz que o cadastro de mais OABs não está ativo', r.j && { temOabs: r.j.temOabs, oabs: r.j.oabs, n: r.j.intimacoes.length });
  r = await call('fran', 'GET', '/intimacoes?status=todas&oab=11111/AL'); ok(r.st === 200 && r.j.intimacoes.length === 3, 'ANTES do SQL: o filtro por OAB é ignorado (não dá erro)', r.st);
  r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '22222', uf: 'AL' }); ok(r.st === 400 && r.j.pendenteMigracao === true, 'ANTES do SQL: cadastrar outra OAB avisa que falta ativar (400) e não grava nada', r);
  r = await call('fran', 'DELETE', '/intimacoes/oabs/aaaaaaaa-0000-4000-8000-000000000099'); ok(r.st === 400, 'ANTES do SQL: remover OAB adicional responde 400', r);
  r = await call('fran', 'PATCH', '/intimacoes/oabs/principal', { nome: 'Dr. Francisco' }); ok(r.st === 400, 'ANTES do SQL: dar nome à OAB principal responde 400', r);
  r = await call('fran', 'POST', '/intimacoes/sync'); ok(r.st === 429 && /aguarde/.test(r.j.error), '"Verificar agora" duas vezes seguidas: a segunda é recusada (429) em vez de consultar o Diário de novo', r);
  // a mesma comunicação publicada duas vezes pelo Diário (números diferentes, texto idêntico): entra uma vez só — isso vale já, sem SQL
  const TXP = 'Ficam as partes intimadas, por seus advogados, para se manifestarem sobre o laudo pericial no prazo de 15 (quinze) dias úteis.';
  await pub('DUP1', 3, ['11111/AL'], '0788888-88.2026.8.02.0001', TXP); await pub('DUP2', 3, ['11111/AL'], '0788888-88.2026.8.02.0001', TXP); await pub('DUP3', 3, ['11111/AL'], '0788888-88.2026.8.02.0001', TXP + ' Outro despacho.');
  r = await call('fran', 'POST', '/intimacoes/historico', { meses: 3 }); ok(r.st === 200 && r.j.historico.oabs === 1 && r.j.historico.janelas === 4, 'ANTES do SQL: o histórico busca só a principal (4 janelas pra 3 meses)', r);
  await ate(async () => !(await call('fran', 'GET', '/intimacoes/historico')).j.historico.rodando);
  ok(ids((await ints()).filter(p => p.processo === '0788888-88.2026.8.02.0001')) === 'DUP1,DUP3', 'ANTES do SQL: comunicação repetida pelo Diário entra uma vez só; a de texto diferente entra separada', ids(await ints()));
  r = await call('fran', 'POST', '/intimacoes/config', { oab: '44444', uf: 'AL' }); await espera(500);
  ok(r.st === 200 && (await ints()).length === 0 && (await ints(T2)).length === 1, 'ANTES do SQL: trocar a OAB limpa as publicações do escritório, como hoje (o outro escritório fica intacto)', [r, (await ints()).length]);
  r = await call('fran', 'DELETE', '/intimacoes/config'); ok(r.st === 200 && (await db()).tenants.find(t => t.id === T).oab_numero === null, 'ANTES do SQL: desativar o radar continua funcionando', r);
  console.log(falhas ? 'FALHOU ' + falhas : 'TUDO OK'); process.exit(falhas ? 1 : 0);
}

ok(JSON.stringify((await umaInt('P1')).oabs) === '["11111/AL"]' && JSON.stringify((await umaInt('ANTIGA')).oabs) === '["11111/AL"]', 'cada publicação fica marcada com a OAB que a encontrou; a antiga (de antes do SQL) ganha a marca da principal', await ints());
r = await call('fran', 'GET', '/intimacoes?status=todas');
ok(r.st === 200 && r.j.temOabs === true && r.j.oabs.length === 1 && r.j.oabs[0].principal === true && r.j.oabs[0].ref === '11111/AL' && r.j.maxOabs === 3, 'a página recebe a lista de OABs do escritório (por enquanto, só a principal)', r.j && r.j.oabs);

// quem pode cadastrar
r = await call(null, 'POST', '/intimacoes/oabs', { oab: '22222', uf: 'AL' }); ok(r.st === 401, 'sem login: 401', r.st);
r = await call('leo', 'POST', '/intimacoes/oabs', { oab: '22222', uf: 'AL' }); ok(r.st === 403 && (await extras()).length === 0, 'advogado que não é administrador: 403 e nada gravado', r);
r = await call('sec', 'POST', '/intimacoes/oabs', { oab: '22222', uf: 'AL' }); ok(r.st === 403, 'secretária: 403', r.st);
// validação
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '1', uf: 'AL' }); ok(r.st === 400, 'número com 1 dígito: 400', r);
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '22222', uf: 'XX' }); ok(r.st === 400, 'UF que não existe: 400', r);
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '22222', uf: 'AL"}' }); ok(r.st === 400, 'UF com caracteres estranhos: 400', r);
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '11.111', uf: 'al' }); ok(r.st === 409 && /principal/.test(r.j.error), 'a mesma OAB da principal: 409', r);
ok((await extras()).length === 0, 'nenhuma tentativa inválida gravou OAB');

// cadastra a Dra. Ana (outro advogado do escritório)
const avisosAntes = await avisos();
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '22.222', uf: 'al', nome: '  Dra.\u202e Ana\n Lima  ' });
ok(r.st === 200 && r.j.oab.ref === '22222/AL' && r.j.oab.nome === 'Dra. Ana Lima' && r.j.oab.buscando === true, 'administrador cadastra a 2ª OAB (número e UF limpos, nome sem quebra de linha nem caractere invisível)', r);
const ANA = r.j.oab.id;
await ate(async () => (await extras())[0]?.sincronizada_em);
ok(ids(await ints()) === 'ANTIGA,P1,P2,P3', 'a primeira busca da OAB nova traz a publicação que só ela tem (P3)', ids(await ints()));
ok(JSON.stringify((await umaInt('P2')).oabs) === '["11111/AL","22222/AL"]' && JSON.stringify((await umaInt('P3')).oabs) === '["22222/AL"]', 'a publicação que cita os dois advogados fica marcada com as DUAS OABs', [(await umaInt('P2')).oabs, (await umaInt('P3')).oabs]);
ok((await avisos()) === avisosAntes, 'a primeira busca da OAB nova não dispara aviso no celular (seria uma rajada)');
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '22222', uf: 'AL' }); ok(r.st === 409 && (await extras()).length === 1, 'cadastrar a mesma OAB de novo: 409, sem duplicar', r);

// lista e filtro
r = await call('leo', 'GET', '/intimacoes?status=todas');
ok(r.st === 200 && r.j.oabs.length === 2 && r.j.oabs[1].nome === 'Dra. Ana Lima' && r.j.oabs[1].buscando === false && r.j.intimacoes.length === 4 && Array.isArray(r.j.intimacoes[0].oabs), 'a equipe vê as 2 OABs e todas as publicações, cada uma com as suas OABs', r.j && r.j.oabs);
r = await call('fran', 'GET', '/intimacoes?status=todas&oab=22222/AL'); ok(ids(r.j.intimacoes) === 'P2,P3' && r.j.total === 2, 'filtro pela OAB da Dra. Ana: P2 (compartilhada) e P3', ids(r.j.intimacoes));
r = await call('fran', 'GET', '/intimacoes?status=todas&oab=11111/AL'); ok(ids(r.j.intimacoes) === 'ANTIGA,P1,P2', 'filtro pela principal: P1, P2 e a antiga', ids(r.j.intimacoes));
r = await call('fran', 'GET', '/intimacoes?status=todas&oab=77777/SP'); ok(r.j.intimacoes.length === 4 && !r.j.intimacoes.some(x => x.djen_id === 'PT2'), 'filtro por OAB de OUTRO escritório é ignorado e nunca mostra publicação de lá', ids(r.j.intimacoes));
r = await call('fran', 'GET', '/intimacoes?status=todas&oab=' + encodeURIComponent('{},"x')); ok(r.st === 200 && r.j.intimacoes.length === 4, 'filtro com texto estranho é ignorado', r.st);
r = await call('semint', 'GET', '/intimacoes'); ok(r.st === 403, 'quem não tem acesso a Intimações continua sem ver nada (403)', r.st);

// publicação nova só da Dra. Ana: a varredura automática pega e AVISA
const avisos2 = await avisos();
await pub('P5', 0, ['22222/AL']);
await ate(async () => await umaInt('P5'));
ok(JSON.stringify(((await umaInt('P5')) || {}).oabs) === '["22222/AL"]', 'a varredura automática confere também a OAB adicional e grava a publicação nova dela', await umaInt('P5'));
await ate(async () => (await avisos()) > avisos2, 4000);
ok((await avisos()) > avisos2, 'publicação nova da OAB adicional dispara o aviso do escritório');
ok((await ints(T2)).length === 1 && !(await ints()).some(p => p.djen_id === 'PT2'), 'nada de um escritório vaza pro outro');

// publicação nova que cita os DOIS advogados: entra uma vez, com as duas marcas, e dispara UM aviso (não dois)
const avisosSh = await avisos();
await pub('PSH', 0, ['11111/AL', '22222/AL']);
await ate(async () => ((await umaInt('PSH')) || {}).oabs?.length === 2);
await espera(2600);
ok((await ints()).filter(p => p.djen_id === 'PSH').length === 1 && JSON.stringify((await umaInt('PSH')).oabs) === '["11111/AL","22222/AL"]' && (await avisos()) === avisosSh + 1, 'publicação que cita os dois advogados: uma linha só, as duas marcas e UM aviso no celular (não um pra cada)', [(await umaInt('PSH') || {}).oabs, (await avisos()) - avisosSh]);

// dar nome à OAB principal ("de quem é")
r = await call('leo', 'PATCH', '/intimacoes/oabs/principal', { nome: 'x' }); ok(r.st === 403, 'dar nome à principal: só o administrador (403 pro advogado)', r.st);
r = await call('fran', 'PATCH', '/intimacoes/oabs/principal', { nome: '  Dr.  Francisco\n Mendes ' });
ok(r.st === 200 && (await db()).tenants.find(t => t.id === T).oab_nome === 'Dr. Francisco Mendes' && (await db()).tenants.find(t => t.id === T2).oab_nome === undefined, 'administrador dá nome à OAB principal (só no escritório dele)', r);
r = await call('leo', 'GET', '/intimacoes?limite=1'); ok(r.j.oabs[0].principal === true && r.j.oabs[0].nome === 'Dr. Francisco Mendes', 'o nome da principal vai pra tela (etiqueta e filtro)', r.j && r.j.oabs);

// renomear
r = await call('leo', 'PATCH', '/intimacoes/oabs/' + ANA, { nome: 'x' }); ok(r.st === 403, 'renomear: só o administrador (403 pro advogado)', r.st);
r = await call('intruso', 'PATCH', '/intimacoes/oabs/' + ANA, { nome: 'hack' }); ok(r.st === 404 && (await extras())[0].nome === 'Dra. Ana Lima', 'administrador de OUTRO escritório não renomeia a OAB daqui (404)', r);
r = await call('fran', 'PATCH', '/intimacoes/oabs/nao-e-uuid', { nome: 'x' }); ok(r.st === 400, 'id que não é UUID: 400', r.st);
r = await call('fran', 'PATCH', '/intimacoes/oabs/' + ANA, { nome: 'Dra. Ana' }); ok(r.st === 200 && (await extras())[0].nome === 'Dra. Ana', 'administrador renomeia', r);

// o Diário cai só pra OAB da Dra. Ana: a conferência manual avisa, e a principal entra mesmo assim
await post(DJ + '/_falha', { oabs: ['22222/AL'] }); await pub('P6', 0, ['11111/AL']);
r = await call('fran', 'POST', '/intimacoes/sync');
ok(r.st === 200 && /22222\/AL/.test(r.j.aviso || '') && r.j.novas === 1 && !!(await umaInt('P6')), 'Diário fora do ar pra UMA das OABs adicionais: a publicação da principal entra e a resposta diz qual OAB ficou sem conferir', r);
await post(DJ + '/_falha', { oabs: ['11111/AL'] });
r = await call('fran', 'POST', '/intimacoes/sync'); ok(r.st === 502, 'Diário fora do ar pra OAB principal: a conferência responde erro (502)', r);
await post(DJ + '/_falha', { oabs: [] });

// erro de digitação: cadastra a OAB errada e remove antes de a primeira busca terminar — nada dela pode ficar
await pub('PERR', 2, ['12354/AL']); await post(DJ + '/_lento', { ms: 700 });
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '12354', uf: 'AL' }); const ERR = r.j.oab && r.j.oab.id;
r = await call('fran', 'DELETE', '/intimacoes/oabs/' + ERR);
await espera(1800); await post(DJ + '/_lento', { ms: 0 });
ok(r.st === 200 && !(await umaInt('PERR')) && (await extras()).length === 1, 'OAB digitada errada e removida no meio da primeira busca: nenhuma publicação dela fica no escritório', [r.st, await umaInt('PERR')]);

// publicação antiga SEM marca (da principal) que a OAB nova também encontra: fica com as duas marcas, a da principal primeiro
await post(PG + '/_semear', { tab: 'crm_intimacoes', linha: { tenant_id: T, djen_id: 'PX2', data: dia(5), processo: '0000002-00.2026.8.02.0001', tribunal: 'TJAL', oabs: null } });
await pub('PX2', 5, ['33333/SP']);

// suplementar em outro estado (mesmo advogado)
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '33333', uf: 'SP', nome: 'Suplementar SP' }); const SP = r.j.oab && r.j.oab.id;
await ate(async () => (await extras()).find(o => o.numero === '33333')?.sincronizada_em);
ok(r.st === 200 && JSON.stringify(((await umaInt('P4')) || {}).oabs) === '["33333/SP"]', 'inscrição suplementar em outro estado: cadastra e traz a publicação de lá', [r, await umaInt('P4')]);
ok(JSON.stringify(((await umaInt('PX2')) || {}).oabs) === '["11111/AL","33333/SP"]', 'publicação antiga sem marca que a OAB nova também encontra: ganha a marca da principal E a da nova (não vira "só da nova")', await umaInt('PX2'));

// histórico: percorre TODAS as OABs
await pub('P7', 50, ['22222/AL']); await pub('P8', 55, ['11111/AL', '33333/SP']);
await post(DJ + '/_lento', { ms: 250 });
r = await call('fran', 'POST', '/intimacoes/historico', { meses: 3 });
ok(r.st === 200 && r.j.historico.oabs === 3 && r.j.historico.janelas === 12, 'buscar histórico de 3 meses com 3 OABs: 12 buscas (4 por OAB)', r);
// enquanto o histórico roda, nada que apaga publicação é aceito (a busca continuaria gravando por cima)
const h1 = await call('fran', 'DELETE', '/intimacoes/oabs/' + ANA), h2 = await call('fran', 'POST', '/intimacoes/config', { oab: '44444', uf: 'AL' }), h3 = await call('fran', 'DELETE', '/intimacoes/config');
ok(h1.st === 409 && h2.st === 409 && h3.st === 409 && (await extras()).length === 2 && (await db()).tenants.find(t => t.id === T).oab_numero === '11111', 'com o histórico em andamento: remover OAB, trocar a principal e desativar respondem 409 e não mexem em nada', [h1.st, h2.st, h3.st]);
await post(DJ + '/_lento', { ms: 0 });
await ate(async () => !(await call('fran', 'GET', '/intimacoes/historico')).j.historico.rodando, 20000);
ok(JSON.stringify(((await umaInt('P7')) || {}).oabs) === '["22222/AL"]' && (await umaInt('P7')).tratada === true, 'histórico: publicação antiga da OAB adicional entra, marcada com ela e já como tratada', await umaInt('P7'));
ok(JSON.stringify(((await umaInt('P8')) || {}).oabs) === '["11111/AL","33333/SP"]', 'histórico: publicação antiga achada por duas OABs fica com as duas marcas', await umaInt('P8'));

// remover a OAB da Dra. Ana
r = await call('leo', 'DELETE', '/intimacoes/oabs/' + ANA); ok(r.st === 403, 'remover: só o administrador (403 pro advogado)', r.st);
r = await call('intruso', 'DELETE', '/intimacoes/oabs/' + ANA); ok(r.st === 404 && (await extras()).length === 2 && (await ints()).length === 11, 'administrador de OUTRO escritório não remove a OAB daqui (404, nada apagado)', [r.st, (await ints()).length]);
r = await call('fran', 'DELETE', '/intimacoes/oabs/' + ANA);
ok(r.st === 200 && !r.j.aviso && (await extras()).length === 1, 'administrador remove a OAB adicional', r);
ok(ids(await ints()) === 'ANTIGA,P1,P2,P4,P6,P8,PSH,PX2' && JSON.stringify((await umaInt('P2')).oabs) === '["11111/AL"]', 'saem as publicações que só ela encontrou (P3, P5, P7); a compartilhada (P2) fica, só com a marca da principal', [ids(await ints()), (await umaInt('P2')).oabs]);
r = await call('fran', 'DELETE', '/intimacoes/oabs/' + ANA); ok(r.st === 404, 'remover de novo: 404', r.st);
r = await call('fran', 'GET', '/intimacoes?status=todas&oab=22222/AL'); ok(r.j.intimacoes.length === 8 && r.j.oabs.length === 2, 'a OAB removida some da lista e o filtro por ela deixa de valer', r.j && r.j.oabs);

// limite: 3 OABs por escritório — a principal e 2 adicionais (no outro escritório, pra não sujar este)
for (let i = 0; i < 2; i++) await call('intruso', 'POST', '/intimacoes/oabs', { oab: String(50000 + i), uf: 'RJ' });
r = await call('intruso', 'POST', '/intimacoes/oabs', { oab: '59999', uf: 'RJ' });
ok(r.st === 400 && /limite/.test(r.j.error) && /3 OABs/.test(r.j.error) && (await extras(T2)).length === 2, 'limite de 3 OABs por escritório (principal + 2): a 4ª é recusada', [r, (await extras(T2)).length]);

// escritório de dois sócios citados juntos em centenas de publicações: remover um deles não pode travar nem apagar as compartilhadas
await ate(async () => (await extras(T2)).every(o => o.sincronizada_em), 15000);

// O caso do Francisco: o MESMO processo chega duas vezes do Diário — uma comunicação endereçada aos dois advogados
// e outra, idêntica, só a um deles (números de registro diferentes). Tem que entrar UMA vez e avisar UMA vez.
const TXT = 'Ficam as partes intimadas, por seus advogados, para se manifestarem sobre o laudo pericial no prazo de 15 (quinze) dias úteis.';
const PROC = '0755555-55.2026.8.26.0100';
let av = await avisos(T2);
await pub('DA', 0, ['77777/SP', '50000/RJ'], PROC, TXT); await pub('DB', 0, ['77777/SP'], PROC, TXT);
await ate(async () => (await ints(T2)).some(p => p.processo === PROC && (p.oabs || []).length === 2)); await espera(2600);
let iguais = (await ints(T2)).filter(p => p.processo === PROC);
ok(iguais.length === 1 && JSON.stringify(iguais[0].oabs) === '["77777/SP","50000/RJ"]' && (await avisos(T2)) === av + 1, 'mesma comunicação publicada duas vezes (uma pros dois advogados, outra só pra um): UMA linha, com as duas marcas, e UM aviso', [iguais.map(p => [p.djen_id, p.oabs]), (await avisos(T2)) - av]);
// na ordem inversa (a "só de um" chega antes): mesma coisa, e a marca do outro advogado entra na linha que ficou
av = await avisos(T2);
const PROC2 = '0766666-66.2026.8.26.0100';
await pub('DC', 0, ['77777/SP'], PROC2, TXT); await pub('DD', 0, ['77777/SP', '50000/RJ'], PROC2, TXT);
await ate(async () => (await ints(T2)).some(p => p.processo === PROC2 && (p.oabs || []).length === 2)); await espera(2600);
iguais = (await ints(T2)).filter(p => p.processo === PROC2);
ok(iguais.length === 1 && iguais[0].djen_id === 'DC' && JSON.stringify(iguais[0].oabs) === '["77777/SP","50000/RJ"]' && (await avisos(T2)) === av + 1, 'ordem inversa: fica a primeira, ganha a marca do outro advogado, e o aviso continua sendo um só', [iguais.map(p => [p.djen_id, p.oabs]), (await avisos(T2)) - av]);
// mesmo processo, mesmo dia, TEXTO DIFERENTE = outro ato (pode ser outro prazo): entra separado e avisa
av = await avisos(T2);
await pub('DE', 0, ['77777/SP'], PROC, TXT.replace('15 (quinze)', '5 (cinco)'));
await ate(async () => (await ints(T2)).some(p => p.djen_id === 'DE')); await espera(600);
ok((await ints(T2)).filter(p => p.processo === PROC).length === 2 && (await avisos(T2)) === av + 1, 'mesmo processo e mesmo dia, mas texto diferente: é outra publicação — entra separada e avisa (não some prazo nenhum)', (await ints(T2)).filter(p => p.processo === PROC).map(p => p.djen_id));
// textos LONGOS (o CRM guarda só os primeiros 4.000 caracteres): iguais no começo e diferentes no fim NÃO podem ser juntados
const COMECO = 'Relatório do processo. '.repeat(200); // ~4.600 caracteres iguais
const PROC3 = '0777777-77.2026.8.26.0100', PROC4 = '0788888-88.2026.8.26.0100', PROC5 = '0799999-99.2026.8.26.0100';
await pub('DL1', 0, ['77777/SP'], PROC3, COMECO + 'DISPOSITIVO: prazo de 15 dias.'); await pub('DL2', 0, ['77777/SP'], PROC3, COMECO + 'DISPOSITIVO: prazo de 5 dias.');
await pub('DL3', 0, ['77777/SP'], PROC4, COMECO + 'DISPOSITIVO: prazo de 10 dias.'); await pub('DL4', 0, ['77777/SP'], PROC4, COMECO + 'DISPOSITIVO: prazo de 10 dias.');
// e a longa idêntica que chega por OABs diferentes (uma só pela principal, outra só pela adicional)
await pub('DL5', 0, ['77777/SP'], PROC5, COMECO + 'DISPOSITIVO: vista às partes.'); await pub('DL6', 0, ['50000/RJ'], PROC5, COMECO + 'DISPOSITIVO: vista às partes.');
await ate(async () => (await ints(T2)).some(p => p.processo === PROC5 && (p.oabs || []).length === 2), 15000); await espera(2600);
const dl = (pr) => ints(T2).then(x => x.filter(p => p.processo === pr));
ok(ids(await dl(PROC3)) === 'DL1,DL2' && (await dl(PROC3)).every(p => p.teor.length === 4000 && !('teor_hash' in p)), 'textos longos iguais nos primeiros 4.000 caracteres e DIFERENTES no fim: as duas entram (não some o segundo prazo)', (await dl(PROC3)).map(p => [p.djen_id, p.teor.length, Object.keys(p).includes('teor_hash')]));
ok((await dl(PROC4)).length === 1, 'textos longos idênticos por inteiro: entra uma só', ids(await dl(PROC4)));
ok((await dl(PROC5)).length === 1 && JSON.stringify((await dl(PROC5))[0].oabs) === '["77777/SP","50000/RJ"]', 'texto longo idêntico que chega por duas OABs diferentes: uma linha só, com as duas marcas', (await dl(PROC5)).map(p => [p.djen_id, p.oabs]));
for (let i = 0; i < 320; i++) await post(PG + '/_semear', { tab: 'crm_intimacoes', linha: { tenant_id: T2, djen_id: 'LOTE' + i, data: dia(60), processo: '9' + String(i).padStart(6, '0') + '-00.2026.8.26.0001', tribunal: 'TJSP', oabs: ['77777/SP', '50000/RJ'] } });
for (let i = 0; i < 5; i++) await post(PG + '/_semear', { tab: 'crm_intimacoes', linha: { tenant_id: T2, djen_id: 'SO' + i, data: dia(60), processo: '8' + String(i).padStart(6, '0') + '-00.2026.8.26.0001', tribunal: 'TJSP', oabs: ['50000/RJ'] } });
const idRJ = (await extras(T2)).find(o => o.numero === '50000').id;
r = await call('intruso', 'DELETE', '/intimacoes/oabs/' + idRJ);
const t2 = await ints(T2);
ok(r.st === 200 && !r.j.aviso && t2.filter(p => p.djen_id.startsWith('LOTE')).length === 320 && t2.filter(p => p.djen_id.startsWith('LOTE')).every(p => JSON.stringify(p.oabs) === '["77777/SP"]') && !t2.some(p => p.djen_id.startsWith('SO')), 'remover a OAB de um sócio com 320 publicações compartilhadas: todas ficam (só com a marca do outro) e as 5 exclusivas saem', [r, t2.length]);

// trocar a principal com outra OAB no escritório: só as publicações da principal antiga saem
r = await call('leo', 'POST', '/intimacoes/config', { oab: '44444', uf: 'AL' }); ok(r.st === 403, 'trocar a principal: só o administrador', r.st);
await pub('P9', 1, ['44444/AL']);
r = await call('fran', 'POST', '/intimacoes/config', { oab: '44444', uf: 'AL' });
await ate(async () => await umaInt('P9'));
ok(r.st === 200 && ids(await ints()) === 'P4,P8,P9,PX2' && JSON.stringify((await umaInt('P8')).oabs) === '["33333/SP"]', 'trocar a principal: saem as publicações dela (P1, P2, P6, a antiga); as da suplementar ficam (P4) e a compartilhada perde só a marca (P8)', [r, ids(await ints()), (await umaInt('P8') || {}).oabs]);
ok(ids(await ints()) === 'P4,P8,P9,PX2', 'conferindo a lista depois da troca', ids(await ints()));
ok(JSON.stringify(((await umaInt('P9')) || {}).oabs) === '["44444/AL"]' && (await extras()).length === 1, 'a nova principal já busca as publicações dela; a OAB adicional continua cadastrada', await umaInt('P9'));
ok((await db()).tenants.find(t => t.id === T).oab_nome === null, 'OAB principal nova começa sem nome (o nome era da anterior)', (await db()).tenants.find(t => t.id === T).oab_nome);

// banco oscilando na remoção: avisa em vez de dizer que deu certo
await post(PG + '/_falha', { tabs: ['DELETE crm_oabs'] });
r = await call('fran', 'DELETE', '/intimacoes/oabs/' + SP); ok(r.st === 500 && (await extras()).length === 1 && !!(await umaInt('P4')), 'banco recusou a remoção: responde erro e não apaga publicação nenhuma', r);
await post(PG + '/_falha', { tabs: [] });
// banco oscilando na hora de trocar a principal: não apaga nada "por via das dúvidas"
await post(PG + '/_falha', { tabs: ['GET crm_oabs'] });
r = await call('fran', 'POST', '/intimacoes/config', { oab: '55555', uf: 'AL' });
ok(r.st === 503 && (await ints()).length === 4 && (await db()).tenants.find(t => t.id === T).oab_numero === '44444', 'banco não respondeu sobre as outras OABs: a troca da principal é recusada (503) e nenhuma publicação é apagada', [r, (await ints()).length]);
await post(PG + '/_falha', { tabs: [] });

// a adicional vira a principal (o advogado da principal saiu do escritório): as publicações dela ficam, com o que já foi tratado
await call('fran', 'POST', '/intimacoes/' + (await umaInt('P4')).id + '/tratar');
// (dois pedidos iguais ao mesmo tempo, como duas abas abertas: o segundo não pode apagar o que o primeiro preservou)
const [c1, c2] = await Promise.all([call('fran', 'POST', '/intimacoes/config', { oab: '33333', uf: 'SP' }), call('fran', 'POST', '/intimacoes/config', { oab: '33333', uf: 'SP' })]); await espera(600); r = c1;
ok(c1.st === 200 && c2.st === 200 && (await db()).tenants.find(t => t.id === T).oab_numero === '33333' && (await extras()).length === 0, 'tornar principal uma OAB que era adicional (pedido duplicado ao mesmo tempo): ela muda de lugar e sai da lista de adicionais', [c1, c2, await extras()]);
ok((await db()).tenants.find(t => t.id === T).oab_nome === 'Suplementar SP', 'a OAB promovida leva o nome dela pra principal', (await db()).tenants.find(t => t.id === T).oab_nome);
ok(ids(await ints()) === 'P4,P8,PX2' && (await umaInt('P4')).tratada === true, 'as publicações dela continuam, inclusive a que já estava tratada; só as da principal antiga saem (P9)', [ids(await ints()), await umaInt('P4')]);

// no outro escritório: um administrador promove a OAB adicional a principal e, no mesmo instante, outro manda removê-la
for (let i = 0; i < 3; i++) await post(PG + '/_semear', { tab: 'crm_intimacoes', linha: { tenant_id: T2, djen_id: 'EX' + i, data: dia(60), processo: '7' + String(i).padStart(6, '0') + '-00.2026.8.19.0001', tribunal: 'TJRJ', oabs: ['50001/RJ'] } });
const id50001 = (await extras(T2)).find(o => o.numero === '50001').id;
const pProm = call('intruso', 'POST', '/intimacoes/config', { oab: '50001', uf: 'RJ' }); await espera(15);
const pRem = call('intruso', 'DELETE', '/intimacoes/oabs/' + id50001);
const [rProm, rRem] = await Promise.all([pProm, pRem]); await espera(500);
ok(rProm.st === 200 && rRem.st === 404 && (await ints(T2)).filter(p => p.djen_id.startsWith('EX')).length === 3 && (await db()).tenants.find(t => t.id === T2).oab_numero === '50001', 'promover e remover a mesma OAB ao mesmo tempo: a remoção chega atrasada, responde 404 e NÃO apaga as publicações da nova principal', [rProm.st, rRem.st, (await ints(T2)).length]);

// desativar o radar: tudo do escritório sai, o outro escritório fica intacto
r = await call('fran', 'DELETE', '/intimacoes/config');
ok(r.st === 200 && (await ints()).length === 0 && (await extras()).length === 0 && (await db()).tenants.find(t => t.id === T).oab_numero === null, 'desativar o radar: saem as publicações e as OABs adicionais do escritório', r);
ok((await ints(T2)).filter(p => p.djen_id.startsWith('EX')).length === 3 && (await extras(T2)).length === 0 && (await db()).tenants.find(t => t.id === T2).oab_numero === '50001', 'o outro escritório continua com tudo dele');
r = await call('fran', 'POST', '/intimacoes/oabs', { oab: '22222', uf: 'AL' }); ok(r.st === 400 && /principal/.test(r.j.error), 'sem OAB principal não dá pra cadastrar adicional (400)', r);

// religar o radar com a mesma OAB: a recarga dos últimos 30 dias não pode virar aviso de "intimações novas"
const avisos3 = await avisos();
r = await call('fran', 'POST', '/intimacoes/config', { oab: '33333', uf: 'SP' });
await ate(async () => await umaInt('P4')); await espera(700);
ok(r.st === 200 && !!(await umaInt('PX2')) && (await avisos()) === avisos3, 'desativar e religar com a mesma OAB: as publicações voltam (30 dias) sem disparar aviso de "novas"', [r.st, await avisos(), avisos3]);

console.log(falhas ? 'FALHOU ' + falhas : 'TUDO OK'); process.exit(falhas ? 1 : 0);
