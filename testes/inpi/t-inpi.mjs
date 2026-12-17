// Marcas no INPI — teste de servidor com banco e INPI de mentira (a amostra é de uma revista REAL: revista-amostra.xml).
// Subir antes com:  ./subir-inpi.sh migrado     ·     uso: node t-inpi.mjs [migrado|pendente]
import fs from 'node:fs';
const MODO = process.argv[2] === 'pendente' ? 'pendente' : 'migrado';
const B = 'http://127.0.0.1:3997', API = B + '/api/crm', PG = 'http://127.0.0.1:54700', IN = 'http://127.0.0.1:54710';
const T = '9d5c0c0e-0000-4000-8000-000000000001', T2 = '9d5c0c0e-0000-4000-8000-000000000002';
let falhas = 0; const ok = (c, m, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || extra === undefined ? '' : ' → ' + JSON.stringify(extra).slice(0, 360))); if (!c) falhas++; };
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(API + rota, { method: metodo, headers: { ...(quem ? { Authorization: 'Bearer ' + quem } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); let j = null; try { j = await r.json() } catch {} return { st: r.status, j: j || {} }; };
const jget = async (u) => (await fetch(u)).json();
const db = () => jget(PG + '/_db'), inpi = () => jget(IN + '/_estado');
const ctl = (rota, corpo) => fetch(IN + rota, { method: 'POST', body: JSON.stringify(corpo) });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const ate = async (f, ms = 12000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) return v; await espera(300); } };
const pubs = async (t) => (await db()).crm_inpi_publicacoes.filter(p => p.tenant_id === (t || T));
const marcas = async (t) => (await db()).crm_inpi_marcas.filter(m => m.tenant_id === (t || T));
const avisos = async (t) => (await db()).pushes.filter(x => x === (t || T)).length;
const zips = async () => (await inpi()).pedidos.filter(p => p.endsWith('.zip')).length;
// blocos reais, por número de processo
const amostra = fs.readFileSync(new URL('./revista-amostra.xml', import.meta.url), 'utf8');
const BL = Object.fromEntries([...amostra.matchAll(/<processo numero="(\d+)"[\s\S]*?<\/processo>/g)].map(m => [m[1], m[0]]));
const troca = (num, codigo, nome) => BL[num].replace(/<despacho codigo="[^"]*" nome="[^"]*"/, '<despacho codigo="' + codigo + '" nome="' + nome + '"');
// datas relativas a hoje: a 2919 saiu há 2 dias; cada revista, 7 dias depois da anterior
const dataRev = (n) => new Date(Date.now() - 3 * 3600e3 + ((n - 2919) * 7 - 2) * 864e5).toISOString().slice(0, 10);
let r;

// 8 revistas na página do INPI (como a de verdade). A 2913 e a 2912 ficam FORA da janela de 6.
await ctl('/_publicar', { numero: 2912, data: dataRev(2912), blocos: [troca('946011230', 'IPAS005', 'Exigência formal')] });
await ctl('/_publicar', { numero: 2913, data: dataRev(2913), blocos: [] });
await ctl('/_publicar', { numero: 2914, data: dataRev(2914), blocos: [] });
await ctl('/_publicar', { numero: 2915, data: dataRev(2915), blocos: [BL['826609830']] });
await ctl('/_publicar', { numero: 2916, data: dataRev(2916), blocos: [] });
await ctl('/_publicar', { numero: 2917, data: dataRev(2917), blocos: [troca('946011230', 'IPAS005', 'Exigência formal')] });
await ctl('/_publicar', { numero: 2918, data: dataRev(2918), blocos: [] });
await ctl('/_publicar', { numero: 2919, data: dataRev(2919), blocos: Object.values(BL) });

if (MODO === 'pendente') {
  r = await call('fran', 'PATCH', '/modulos', { id: 'inpi', ligado: true }); ok(r.st === 200 && r.j.modulos.inpi === true, 'antes do SQL: o módulo liga normalmente', r);
  r = await call('fran', 'GET', '/inpi'); ok(r.st === 200 && r.j.ligado === true && r.j.pendenteMigracao === true, 'antes do SQL: a tela recebe "ainda sendo preparado", sem erro', r);
  r = await call('fran', 'POST', '/inpi/marcas', { valor: '946011230' }); ok(r.st === 400 && /sendo preparado/.test(r.j.error || ''), 'antes do SQL: cadastrar explica que ainda não está pronto', r);
  r = await call('fran', 'POST', '/inpi/publicacoes/lote', { ids: ['aaaaaaaa-0000-4000-8000-000000000001'], acao: 'tratar' }); ok(r.st === 500 || r.st === 200, 'antes do SQL: marcar despacho não derruba o servidor', r);
  await espera(5000); ok((await inpi()).pedidos.length === 0, 'antes do SQL: a rotina não faz nenhuma chamada ao INPI');
  ok((await fetch(B + '/health')).status === 200, 'servidor segue de pé');
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK (pendente)'); process.exit(falhas ? 1 : 0);
}

// 1) módulo desligado: nada funciona e o INPI não é incomodado
r = await call('fran', 'GET', '/modulos'); ok(r.j.catalogo.find(m => m.id === 'inpi').pronto === true && r.j.modulos.inpi === false, 'Marcas no INPI aparece em Módulos como disponível, desligado por padrão', r.j);
r = await call('fran', 'GET', '/inpi'); ok(r.st === 200 && r.j.ligado === false && !r.j.marcas, 'módulo desligado: a tela recebe só "desligado"', r);
r = await call('fran', 'POST', '/inpi/marcas', { valor: '946011230' }); ok(r.st === 403, 'módulo desligado: não dá pra cadastrar processo', r);
r = await call(null, 'GET', '/inpi'); ok(r.st === 401, 'sem login: 401');
r = await call('fran', 'PATCH', '/modulos', { id: 'inpi', ligado: true }); ok(r.st === 200 && r.j.modulos.inpi === true, 'o administrador liga o módulo', r);
r = await call('fran', 'GET', '/inpi'); ok(r.j.ligado === true && r.j.marcas.length === 0 && r.j.publicacoes.length === 0 && r.j.verificando === false && r.j.janela === 6, 'módulo ligado e vazio', r.j);
await espera(4500); ok((await inpi()).pedidos.length === 0, 'ninguém cadastrou nada: nenhuma chamada ao INPI (nem a página de revistas)', (await inpi()).pedidos);

// 2) validação
r = await call('fran', 'POST', '/inpi/marcas', { valor: '12345' }); ok(r.st === 400 && /9 dígitos/.test(r.j.error), 'número curto demais: recusa explicando', r);
r = await call('fran', 'POST', '/inpi/marcas', { valor: '1234567890123' }); ok(r.st === 400, 'número comprido demais: recusa');
r = await call('fran', 'POST', '/inpi/marcas', { tipo: 'procurador', valor: 'ab' }); ok(r.st === 400, 'nome de procurador curto demais: recusa', r);
r = await call('fran', 'POST', '/inpi/marcas', { tipo: 'procurador', valor: '12345 678' }); ok(r.st === 400, 'procurador só com números: recusa');

// 3) cadastra um processo: é procurado nas últimas 6 revistas (não em 8), sem aviso no celular
const push0 = await avisos();
r = await call('fran', 'POST', '/inpi/marcas', { valor: '946.011.230', rotulo: '  Marca do  cliente Cecol <b>x</b> ' }); ok(r.st === 200 && r.j.marca.valor === '946011230' && r.j.marca.rotulo === 'Marca do cliente Cecol <b>x</b>' && r.j.marca.verificado_ate == null, 'cadastra o processo (pontos e espaços saem; apelido guardado como texto)', r);
r = await call('fran', 'GET', '/inpi'); ok(r.j.verificando === true || r.j.conferidoAte === 2919, 'logo depois do cadastro a tela sabe que ainda está procurando');
ok(await ate(async () => (await marcas())[0].verificado_ate === 2919), 'a rotina confere até a revista mais nova', await marcas());
let P = await pubs();
ok(P.length === 2 && P.every(p => p.processo === '946011230') && P.map(p => p.revista).sort().join() === '2917,2919', 'achou os despachos das revistas 2917 e 2919 (a 2912, fora da janela de 6, não entra)', P.map(p => [p.revista, p.codigo]));
const p19 = P.find(p => p.revista === 2919);
ok(p19.codigo === 'IPAS009' && /oposição/.test(p19.despacho) && p19.marca === 'ECOMUNICAÇÃO MÍDIA EXTERIOR E MARKETING' && p19.titular === 'CECOL COMÉRCIO E REPRESENTAÇÕES LTDA' && p19.classes === '35' && p19.apresentacao === 'Mista' && p19.data === dataRev(2919) && p19.via === 'processo' && p19.tratada === false, 'despacho gravado com marca, titular, classe, data da revista e acentos certos', p19);
ok((await zips()) === 6, 'baixou exatamente 6 revistas', await zips());
ok((await avisos()) === push0, 'cadastro novo não dispara aviso no celular (a pessoa está na tela)', (await db()).pushes);
r = await call('fran', 'GET', '/inpi'); ok(r.j.verificando === false && r.j.conferidoAte === 2919 && r.j.naoTratadas === 2 && r.j.total === 2 && r.j.publicacoes[0].revista === 2919 && /60 dias para oposição/.test(r.j.publicacoes[0].referencia) && /5 dias/.test(r.j.publicacoes[1].referencia), 'a tela recebe os despachos (mais novo primeiro) com a referência de prazo de cada um', r.j);
const z1 = await zips(); await espera(5000); ok((await zips()) === z1 && (await pubs()).length === 2, 'nos ciclos seguintes, sem novidade: não baixa de novo nem duplica', await zips());

// 4) repetido
r = await call('fran', 'POST', '/inpi/marcas', { valor: '946011230' }); ok(r.st === 409, 'mesmo processo de novo: 409', r);
r = await call('fran', 'POST', '/inpi/marcas', { valor: '0946011230'.slice(1) + ' ' }); ok(r.st === 409, 'mesmo processo escrito diferente: também 409');

// 5) procurador: acha os processos em que ele aparece, no processo OU numa petição
r = await call('edu', 'POST', '/inpi/marcas', { tipo: 'procurador', valor: 'farol marcas e patentes  EIRELI - me' }); ok(r.st === 200 && r.j.marca.valor === 'FAROL MARCAS E PATENTES EIRELI ME' && r.j.marca.rotulo === 'farol marcas e patentes EIRELI - me', 'estagiário (edita Intimações) cadastra o procurador; maiúsculas, acento e pontuação não importam', r);
ok(await ate(async () => (await marcas()).every(m => m.verificado_ate === 2919)), 'procurador conferido nas 6 revistas');
P = await pubs(); const farol = P.filter(p => p.via === 'procurador');
ok(farol.length === 2 && farol.map(p => p.processo).sort().join() === '939951614,946029008', 'procurador: achou os 2 processos dele na revista', farol.map(p => p.processo));
r = await call('fran', 'POST', '/inpi/marcas', { tipo: 'procurador', valor: 'Daniel Advogados (Alt.de Daniel & Cia)' }); ok(r.st === 200, 'outro procurador, com & e parênteses no nome', r);
ok(await ate(async () => (await marcas()).every(m => m.verificado_ate === 2919)), 'segundo procurador conferido');
ok((await pubs()).some(p => p.processo === '826609830' && p.revista === 2915 && p.via === 'procurador' && p.procurador === 'CARLOS VICENTE DA SILVA NOGUEIRA'), 'achou (na revista 2915) processo em que ele aparece só numa PETIÇÃO — o procurador do processo é outro', (await pubs()).filter(p => p.processo === '826609830'));
ok((await avisos()) === push0, 'cadastro de procurador também não dispara aviso no celular');
P = await pubs(); const dois = P.filter(p => p.processo === '840539800').sort((a, b) => a.seq - b.seq);
ok(dois.length === 2 && dois[0].seq === 0 && dois[1].seq === 1 && dois[0].codigo === 'IPAS270' && dois[1].codigo === 'IPAS271' && /Petição nº 850260626119/.test(dois[0].texto) && /Daniel Advogados \(Alt\.de Daniel & Cia\)/.test(dois[0].texto), 'processo com 2 despachos na mesma revista: os 2 entram, com a petição no texto e o & certo', dois.map(p => [p.seq, p.codigo, (p.texto || '').slice(0, 90)]));
ok(P.some(p => p.processo === '940032074' && p.codigo === 'IPAS029'), 'e o processo em que ele é o procurador');
ok(!P.some(p => ['939716879', '938459414', '939889714'].includes(p.processo)), 'processos de outros procuradores, na mesma revista, não entram');

// 6) filtros da tela
r = await call('fran', 'GET', '/inpi?status=todas&q=946029008'); ok(r.j.publicacoes.length === 1 && r.j.publicacoes[0].marca === 'ARKS BJJ', 'busca por número do processo', r.j.publicacoes);
r = await call('fran', 'GET', '/inpi?status=todas&q=arks'); ok(r.j.publicacoes.length === 1 && r.j.total === 1, 'busca pelo nome da marca');
r = await call('fran', 'GET', "/inpi?status=todas&q=" + encodeURIComponent("%,tenant_id.neq.x)")); ok(r.st === 200 && r.j.publicacoes.every(p => true) && r.j.total <= (await pubs()).length, 'busca com caracteres de filtro: tratada como texto, sem erro');
r = await call('fran', 'GET', '/inpi?status=todas&limite=2&offset=2'); const tot = (await pubs()).length; ok(r.j.publicacoes.length === 2 && r.j.total === tot, 'paginação (2 por vez, do 3º em diante) com o total certo', [r.j.publicacoes.length, r.j.total, tot]);

// 6b) a referência de prazo só aparece quando o código E o nome do despacho batem
r = await call('fran', 'GET', '/inpi?status=todas&q=946011230'); ok(r.j.publicacoes.find(p => p.revista === 2917).codigo === 'IPAS005' && /5 dias/.test(r.j.publicacoes.find(p => p.revista === 2917).referencia), 'código e nome batem: referência aparece');

// 7) revista nova: quem já estava cadastrado recebe o despacho E o aviso no celular, uma vez só
const push1 = await avisos(); const n7 = (await pubs()).length;
await ctl('/_publicar', { numero: 2920, data: dataRev(2920), blocos: [troca('946011230', 'IPAS029', 'Deferimento do pedido'), BL['826609830'], BL['939716879']] });
ok(await ate(async () => (await marcas()).every(m => m.verificado_ate === 2920)), 'revista 2920 publicada: a rotina percebe e confere');
P = await pubs(); const nova = P.find(p => p.revista === 2920 && p.processo === '946011230');
ok(P.length === n7 + 2 && nova && nova.codigo === 'IPAS029' && nova.data === dataRev(2920) && P.some(p => p.revista === 2920 && p.processo === '826609830' && p.via === 'procurador'), 'despachos da revista nova gravados: o do processo acompanhado e o do procurador — e só eles', P.filter(p => p.revista === 2920).map(p => p.processo));
ok(await ate(async () => (await avisos()) === push1 + 1, 4000), 'e UM aviso no celular é disparado pro escritório (um por revista, não um por despacho)', (await db()).pushes);
ok((await avisos(T2)) === 0, 'o outro escritório, que não acompanha nada, não recebe aviso');
const z7 = await zips(); await espera(5000);
ok((await pubs()).length === n7 + 2 && (await zips()) === z7 && (await avisos()) === push1 + 1, 'ciclos seguintes: nada duplicado, nada baixado de novo, nenhum aviso repetido');
r = await call('fran', 'GET', '/inpi'); ok(r.j.conferidoAte === 2920 && /60 dias para pagar/.test(r.j.publicacoes.find(p => p.processo === '946011230').referencia), 'a tela mostra "conferido até a 2920" e a referência do deferimento', [r.j.conferidoAte, r.j.publicacoes[0]]);

// 8) tratar / reabrir / lida, um ou vários
const ids = (await pubs()).map(p => p.id);
r = await call('fran', 'POST', '/inpi/publicacoes/lote', { ids: ids.slice(0, 2), acao: 'tratar' }); ok(r.st === 200 && r.j.alteradas === 2, 'marca 2 despachos como tratados de uma vez', r);
r = await call('fran', 'GET', '/inpi'); ok(r.j.naoTratadas === ids.length - 2 && r.j.publicacoes.length === ids.length - 2, 'saem da lista "sem destino"', [r.j.naoTratadas, ids.length]);
r = await call('fran', 'GET', '/inpi?status=tratadas'); ok(r.j.publicacoes.length === 2 && r.j.publicacoes.every(p => p.tratada && p.lida), 'e aparecem em "tratadas"');
r = await call('fran', 'POST', '/inpi/publicacoes/lote', { ids: [ids[0]], acao: 'reabrir' }); ok(r.st === 200 && (await pubs()).find(p => p.id === ids[0]).tratada === false, 'reabrir devolve pra lista');
r = await call('fran', 'POST', '/inpi/publicacoes/lote', { ids: [ids[2]], acao: 'lida' }); ok(r.st === 200 && (await pubs()).find(p => p.id === ids[2]).lida === true && (await pubs()).find(p => p.id === ids[2]).tratada === false, 'marcar como lida não trata');
r = await call('fran', 'POST', '/inpi/publicacoes/lote', { ids: ['x', 1, null], acao: 'tratar' }); ok(r.st === 400, 'ids inválidos: 400');
r = await call('fran', 'POST', '/inpi/publicacoes/lote', { ids: [ids[0]], acao: 'apagar' }); ok(r.st === 400, 'ação desconhecida: 400');

// 9) quem pode o quê
r = await call('leo', 'GET', '/inpi'); ok(r.st === 403, 'comercial (sem acesso a Intimações): não vê as marcas', r);
r = await call('sec', 'GET', '/inpi'); ok(r.st === 200 && r.j.publicacoes.length > 0, 'secretária (só vê Intimações): consulta');
r = await call('sec', 'POST', '/inpi/marcas', { valor: '111222333' }); ok(r.st === 403, 'secretária: não cadastra');
r = await call('sec', 'POST', '/inpi/publicacoes/lote', { ids: [ids[3]], acao: 'tratar' }); ok(r.st === 403 && (await pubs()).find(p => p.id === ids[3]).tratada === false, 'secretária: não trata despacho');
r = await call('sec', 'DELETE', '/inpi/marcas/' + (await marcas())[0].id); ok(r.st === 403 && (await marcas()).length === 3, 'secretária: não remove cadastro');

// 10) o outro escritório: cada um com o seu
r = await call('intruso', 'GET', '/inpi'); ok(r.st === 200 && r.j.marcas.length === 0 && r.j.publicacoes.length === 0 && r.j.naoTratadas === 0, 'outro escritório não vê nada do primeiro', r.j);
r = await call('intruso', 'POST', '/inpi/publicacoes/lote', { ids, acao: 'tratar' }); ok(r.st === 200 && r.j.alteradas === 0 && (await pubs()).filter(p => p.tratada).length === 1, 'outro escritório não consegue tratar despacho alheio', r);
r = await call('intruso', 'DELETE', '/inpi/marcas/' + (await marcas())[0].id); ok(r.st === 404 && (await marcas()).length === 3, 'nem remover cadastro alheio (404)');
r = await call('intruso', 'PATCH', '/inpi/marcas/' + (await marcas()).find(m => m.tipo === 'processo').id, { rotulo: 'invadi' }); ok(r.st === 404 && !(await marcas()).some(m => m.rotulo === 'invadi'), 'nem renomear');
const antes10 = (await pubs()).length; const z10 = await zips();
r = await call('intruso', 'POST', '/inpi/marcas', { valor: '946011230' }); ok(r.st === 200, 'o outro escritório cadastra o MESMO processo');
ok(await ate(async () => (await marcas(T2)).every(m => m.verificado_ate === 2920)), 'conferido pro outro escritório');
ok((await zips()) === z10, 'as revistas já baixadas são reaproveitadas: cadastro novo não faz o servidor baixar tudo de novo do INPI', [z10, await zips()]);
const P2 = await pubs(T2); ok(P2.length === 3 && P2.every(p => p.tenant_id === T2 && p.tratada === false) && (await pubs()).length === antes10, 'ele recebe os 3 despachos dele (2917, 2919, 2920), sem mexer nos do primeiro', P2.map(p => p.revista));

// 11) o INPI falha bem na hora de uma revista nova: ninguém é dado como conferido, e depois recupera
let N = 2920;
for (const [modo, nome] of [['cortar', 'corta a transferência no meio'], ['lixo', 'devolve uma página no lugar do zip'], ['outra', 'devolve a revista errada'], ['corrompido', 'devolve o zip corrompido'], ['fora', 'está fora do ar']]) {
  N++; const nAntes = (await pubs()).length;
  await ctl('/_modo', { modo });
  await ctl('/_publicar', { numero: N, data: dataRev(N), blocos: [troca('939951614', 'IPAS136', 'Exigência de mérito')] });
  await espera(4000);
  ok(![...(await marcas()), ...(await marcas(T2))].some(m => m.verificado_ate === N) && (await pubs()).length === nAntes, 'INPI ' + nome + ' na revista ' + N + ': ninguém é dado como conferido e nada é gravado', (await marcas()).map(m => m.verificado_ate));
  if (modo !== 'fora') { r = await call('fran', 'GET', '/inpi'); ok(r.j.revistaComFalha === N && r.j.conferidoAte === N - 1, 'e a tela é avisada de que a revista ' + N + ' não está dando pra ler', [r.j.revistaComFalha, r.j.conferidoAte]); }
  await ctl('/_modo', { modo: 'normal' });
  ok(await ate(async () => [...(await marcas()), ...(await marcas(T2))].every(m => m.verificado_ate === N)), 'INPI voltou: a rotina termina a conferência sozinha');
  r = await call('fran', 'GET', '/inpi'); ok(r.j.revistaComFalha == null, 'e o aviso some da tela');
  ok((await pubs()).some(p => p.revista === N && p.processo === '939951614' && p.codigo === 'IPAS136'), 'e o despacho daquela revista entra');
}
ok((await fetch(B + '/health')).status === 200, 'servidor de pé depois de todas as falhas');
// revista guardada em disco estragada: percebe, apaga e baixa de novo
const pasta = new URL('./revistas-guardadas/', import.meta.url); const guardadas = fs.readdirSync(pasta).filter(f => /^RM\d+\.zip$/.test(f)).sort();
ok(guardadas.length >= 1 && guardadas.length <= 6 && guardadas.includes('RM' + N + '.zip') && !guardadas.includes('RM2914.zip'), 'em disco ficam só as revistas da janela (as antigas saem)', guardadas);
for (const f of guardadas) fs.writeFileSync(new URL(f, pasta), Buffer.concat([fs.readFileSync(new URL(f, pasta)).subarray(0, 4), Buffer.from('estragado'.repeat(40))]));
r = await call('fran', 'POST', '/inpi/marcas', { valor: '939716879', rotulo: 'I love scrubs' }); const idEst = r.j.marca.id;
ok(await ate(async () => ((await marcas()).find(m => m.id === idEst) || {}).verificado_ate === N, 20000), 'revista guardada estragada: a rotina percebe, baixa de novo e conclui', (await marcas()).find(m => m.id === idEst));
await call('fran', 'DELETE', '/inpi/marcas/' + idEst);

// 12) remover o cadastro: os despachos já recebidos ficam, os próximos não chegam
const mProc = (await marcas()).find(m => m.valor === '946011230'); const n12 = (await pubs()).length;
r = await call('fran', 'PATCH', '/inpi/marcas/' + mProc.id, { rotulo: 'Cecol — renovação' }); ok(r.st === 200 && (await marcas()).find(m => m.id === mProc.id).rotulo === 'Cecol — renovação', 'troca o apelido do processo');
r = await call('fran', 'DELETE', '/inpi/marcas/' + mProc.id); ok(r.st === 200 && !(await marcas()).some(m => m.id === mProc.id) && (await pubs()).length === n12, 'remove o cadastro; o histórico de despachos fica');
await ctl('/_publicar', { numero: 2926, data: dataRev(2926), blocos: [troca('946011230', 'IPAS158', 'Concessão de registro')] });
ok(await ate(async () => (await marcas()).every(m => m.verificado_ate === 2926)), 'revista 2926 conferida');
ok(!(await pubs()).some(p => p.revista === 2926) && (await pubs(T2)).some(p => p.revista === 2926), 'quem removeu não recebe mais; o outro escritório, que acompanha o processo, recebe');

// 12b) dois cadastros ao mesmo tempo no limite: só um entra
for (let i = 0; i < 2; i++) await call('fran', 'POST', '/inpi/marcas', { tipo: 'procurador', valor: 'Escritorio Ficticio Numero ' + 'ABCDEFG'[i] });
const juntos = await Promise.all(['Alfa Marcas Ltda', 'Beta Marcas Ltda', 'Gama Marcas Ltda'].map(v => call('fran', 'POST', '/inpi/marcas', { tipo: 'procurador', valor: v })));
ok((await marcas()).filter(m => m.tipo === 'procurador').length <= 5 && juntos.every(x => x.st === 200 || x.st === 400), 'três cadastros ao mesmo tempo com 1 vaga: o limite de 5 não é furado', [juntos.map(x => x.st), (await marcas()).filter(m => m.tipo === 'procurador').length]);

// 13) limite de procuradores e módulo desligado no meio
for (let i = 3; i < 6; i++) await call('fran', 'POST', '/inpi/marcas', { tipo: 'procurador', valor: 'Escritorio Ficticio Numero ' + 'ABCDEFG'[i] });
r = await call('fran', 'POST', '/inpi/marcas', { tipo: 'procurador', valor: 'Mais Um Procurador' }); ok(r.st === 400 && /limite de 5/.test(r.j.error), 'sexto nome de procurador: recusa com o limite', r);
await ate(async () => (await marcas()).every(m => m.verificado_ate === 2926));
r = await call('fran', 'PATCH', '/modulos', { id: 'inpi', ligado: false }); ok(r.st === 200, 'administrador desliga o módulo');
await ctl('/_publicar', { numero: 2927, data: dataRev(2927), blocos: [BL['939951614']] });
ok(await ate(async () => (await marcas(T2)).every(m => m.verificado_ate === 2927)), 'revista 2927: o outro escritório (módulo ligado) é conferido');
ok((await marcas()).every(m => m.verificado_ate === 2926) && !(await pubs()).some(p => p.revista === 2927), 'escritório com o módulo desligado fica de fora (nada gravado)');
r = await call('fran', 'GET', '/inpi'); ok(r.j.ligado === false, 'e a tela dele volta a "desligado"');

const log = fs.readFileSync(new URL('./inpi-app.log', import.meta.url), 'utf8');
ok(/INPI: revista de marcas conferida/.test(log) && !/unhandled|TypeError|ReferenceError/i.test(log), 'log do servidor registra as conferências e não tem erro de programação');
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK');
process.exit(falhas ? 1 : 0);
