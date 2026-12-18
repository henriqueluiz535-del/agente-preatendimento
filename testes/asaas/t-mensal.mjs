// Cobrança mensal (mensalidade / taxa de manutenção): servidor de verdade + banco, WhatsApp e Asaas de mentira.
// uso: node t-mensal.mjs migrado|semmensal   (o servidor sobe com MENSALIDADES_CICLO_MS=2000)
const B = 'http://127.0.0.1:3998', API = B + '/api/crm', PG = 'http://127.0.0.1:54331', AS = 'http://127.0.0.1:54500';
const T = '9d5c0c0e-0000-4000-8000-000000000001';
const CHAVE = '$aact_hmlg_000TESTEtesteTESTEteste000aB3x';
const SAULO = 'cccccccc-0000-4000-8000-000000000001', MARIA = 'cccccccc-0000-4000-8000-000000000002', CARLA = 'cccccccc-0000-4000-8000-000000000003', ALHEIO = 'cccccccc-0000-4000-8000-000000000009';
const modo = process.argv[2] || 'migrado';
let falhas = 0; const ok = (c, m, extra) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || extra === undefined ? '' : ' → ' + JSON.stringify(extra).slice(0, 320))); if (!c) falhas++; };
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(API + rota, { method: metodo, headers: { ...(quem ? { Authorization: 'Bearer ' + quem } : {}), 'Content-Type': 'application/json' }, body: metodo === 'GET' ? undefined : JSON.stringify(corpo || {}) }); let j = null; try { j = await r.json() } catch {} return { st: r.status, j: j || {} }; };
const jget = async (u) => (await fetch(u)).json();
const db = () => jget(PG + '/_db'), asaas = () => jget(AS + '/v3/_estado');
const set = (tab, id, patch) => fetch(PG + '/_set', { method: 'POST', body: JSON.stringify({ tab, id, patch }) });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const dia = (n) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const parcelasDe = async (mid) => (await db()).crm_parcelas.filter(p => p.mensalidade_id === mid).sort((a, b) => a.vencimento < b.vencimento ? -1 : 1);
const mens = async (id) => (await db()).crm_mensalidades.find(m => m.id === id);
const R = '/fin/mensalidades';
let r;

if (modo !== 'migrado') {
  r = await call('fran', 'GET', R); ok(r.st === 200 && r.j.disponivel === false && r.j.mensalidades.length === 0, 'antes do SQL: a tela recebe "ainda não disponível" e segue normal', r);
  r = await call('fran', 'POST', R, { lead_id: SAULO, valor: 150, primeiro_vencimento: dia(5) }); ok(r.st === 409 && /preparada/.test(r.j.error), 'antes do SQL: criar responde que ainda está sendo preparada, sem erro 500', r);
  r = await call('fran', 'PATCH', R + '/dddddddd-0000-4000-8000-000000000001', { valor: 10 }); ok(r.st === 409, 'antes do SQL: editar também responde 409', r);
  r = await call('fran', 'POST', '/parcelas', { lead_id: SAULO, vencimento: dia(20), valor: 300, descricao: 'Honorários' }); ok(r.st === 200 && r.j.parcelas.length === 1, 'antes do SQL: lançar parcela comum continua funcionando', r);
  r = await call('fran', 'GET', '/parcelas'); ok(r.st === 200 && r.j.parcelas.length === 1, 'antes do SQL: a lista de parcelas continua abrindo', r);
  await espera(5000);
  r = await fetch(B + '/health'); ok(r.status === 200, 'antes do SQL: a rotina roda em silêncio e o servidor continua no ar');
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK (' + modo + ')'); process.exit(falhas ? 1 : 0);
}

// ---------- quem pode ----------
r = await call('fran', 'GET', R); ok(r.st === 200 && r.j.disponivel === true && r.j.mensalidades.length === 0 && r.j.antecedencia === 10, 'lista vazia, recurso disponível, 10 dias de antecedência', r);
r = await call(null, 'GET', R); ok(r.st === 401, 'sem login: 401');
r = await call('leo', 'GET', R); ok(r.st === 403, 'comercial (sem Financeiro) não vê', r);
r = await call('vefin', 'GET', R); ok(r.st === 200, 'quem só vê o Financeiro consulta');
r = await call('vefin', 'POST', R, { lead_id: SAULO, valor: 150, primeiro_vencimento: dia(5) }); ok(r.st === 403, 'quem só vê o Financeiro não cria', r);
r = await call('intruso', 'POST', R, { lead_id: SAULO, valor: 150, primeiro_vencimento: dia(5) }); ok(r.st === 400 && /cliente inválido/.test(r.j.error), 'outro escritório não cria cobrança pra cliente daqui', r);
// ---------- validação ----------
for (const [corpo, nome] of [[{ valor: 150, primeiro_vencimento: dia(5) }, 'sem cliente'], [{ lead_id: SAULO, valor: 0, primeiro_vencimento: dia(5) }, 'valor zero'], [{ lead_id: SAULO, valor: -5, primeiro_vencimento: dia(5) }, 'valor negativo'],
  [{ lead_id: SAULO, valor: 1e12, primeiro_vencimento: dia(5) }, 'valor absurdo'], [{ lead_id: SAULO, valor: 150, primeiro_vencimento: dia(-1) }, 'vencimento no passado'], [{ lead_id: SAULO, valor: 150, primeiro_vencimento: '2027-02-30' }, 'dia que não existe'],
  [{ lead_id: SAULO, valor: 150, primeiro_vencimento: '0027-01-10' }, 'ano errado'], [{ lead_id: SAULO, valor: 150, primeiro_vencimento: dia(900) }, 'vencimento longe demais'], [{ lead_id: SAULO, valor: 150, primeiro_vencimento: dia(5), fim: dia(2) }, 'fim antes do começo'],
  [{ lead_id: SAULO, valor: 150, primeiro_vencimento: dia(5), fim: 'amanhã' }, 'fim que não é data'], [{ lead_id: 'x', valor: 150, primeiro_vencimento: dia(5) }, 'cliente que não é id']]) {
  r = await call('fran', 'POST', R, corpo); ok(r.st === 400, 'recusa: ' + nome, r);
}
ok((await db()).crm_mensalidades.length === 0 && (await db()).crm_parcelas.length === 0, 'nada foi gravado nas tentativas recusadas');

// ---------- criar sem Asaas, vencendo em 5 dias: a primeira parcela sai na hora ----------
r = await call('fran', 'POST', R, { lead_id: SAULO, descricao: 'TMP  processo 123', valor: 150.456, primeiro_vencimento: dia(5) });
const M1 = r.j.mensalidade && r.j.mensalidade.id;
let ps = await parcelasDe(M1), m = await mens(M1);
const [aa, mm] = dia(5).split('-');
ok(r.st === 200 && r.j.lancada === true && ps.length === 1 && ps[0].valor === 150.46 && ps[0].vencimento === dia(5) && ps[0].lead_id === SAULO && ps[0].tenant_id === T && ps[0].descricao === 'TMP processo 123 — ' + mm + '/' + aa && ps[0].status === 'pendente', 'cria e já lança a parcela do mês (valor arredondado, descrição com mês/ano)', [r.j, ps]);
ok(m.ativo === true && m.proximo > dia(5) && m.proximo.slice(8) === dia(5).slice(8) || Number(m.proximo.slice(8)) <= Number(dia(5).slice(8)), 'o próximo vencimento andou um mês', m && m.proximo);
ok(m.cobrar_asaas === false && !ps[0].asaas_id && m.criado_por === 'fran@x.com', 'sem Asaas: nenhuma cobrança gerada; fica registrado quem criou');
r = await call('fran', 'GET', R); ok(r.j.mensalidades.length === 1 && r.j.mensalidades[0].leads && r.j.mensalidades[0].leads.nome === 'Saulo Pereira', 'a lista traz o nome do cliente', r.j.mensalidades[0]);
r = await call('intruso', 'GET', R); ok(r.st === 200 && r.j.mensalidades.length === 0, 'outro escritório não enxerga');
r = await call('intruso', 'PATCH', R + '/' + M1, { valor: 1 }); ok(r.st === 404 && (await mens(M1)).valor === 150.46, 'outro escritório não altera (404)', r);
r = await call('intruso', 'POST', R + '/' + M1 + '/encerrar'); ok(r.st === 404 && (await mens(M1)).ativo === true, 'outro escritório não encerra (404)', r);
r = await call('fran', 'POST', R, { lead_id: SAULO, descricao: 'TMP processo 123', valor: 150.46, primeiro_vencimento: dia(5) });
ok(r.st === 409 && r.j.duplicada === true && (await db()).crm_mensalidades.length === 1, 'pedido repetido (mesmo cliente, valor, dia e descrição): 409, não cria a gêmea que cobraria em dobro', r);
await espera(5500);
ok((await parcelasDe(M1)).length === 1, 'dois ciclos da rotina depois: continua UMA parcela (o próximo mês ainda está longe)');
// adiar a parcela do mês não pode fazer o sistema pular o mês seguinte
const P1 = (await parcelasDe(M1))[0]; const proxM1 = (await mens(M1)).proximo;
r = await call('fran', 'PATCH', '/parcelas/' + P1.id, { vencimento: proxM1 }); ok(r.st === 200 && (await parcelasDe(M1))[0].vencimento === proxM1, 'o escritório adia a parcela deste mês pra data do mês que vem', r);
await set('crm_mensalidades', M1, { proximo: dia(9), dia: Number(dia(9).slice(8)) }); await set('crm_parcelas', P1.id, { vencimento: dia(9) }); await espera(3500);
ps = await parcelasDe(M1);
ok(ps.length === 2 && ps.filter(p => p.vencimento === dia(9)).length === 2 && new Set(ps.map(p => p.mensalidade_ref)).size === 2, 'parcela adiada pra mesma data do mês seguinte: o mês seguinte é lançado do mesmo jeito (nenhum mês pulado)', ps.map(p => [p.vencimento, p.mensalidade_ref]));
r = await call('fran', 'DELETE', '/parcelas/' + ps.find(p => p.id !== P1.id).id); await set('crm_mensalidades', M1, { proximo: proxM1, dia: Number(dia(5).slice(8)) });
ok(r.st === 200 && (await parcelasDe(M1)).length === 1, '(arruma a casa pro resto do teste)');

// ---------- vencimento distante: nada sai agora; sai quando faltar 10 dias ----------
r = await call('fran', 'POST', R, { lead_id: CARLA, valor: 200, primeiro_vencimento: dia(30) });
const M2 = r.j.mensalidade.id;
ok(r.st === 200 && r.j.lancada === false && (await parcelasDe(M2)).length === 0, 'vencimento em 30 dias: cria, mas ainda não lança parcela');
await espera(3000); ok((await parcelasDe(M2)).length === 0, 'a rotina também espera');
await set('crm_mensalidades', M2, { proximo: dia(10) }); await espera(3500);
ps = await parcelasDe(M2); ok(ps.length === 1 && ps[0].vencimento === dia(10) && ps[0].valor === 200, 'faltando 10 dias, a rotina lança a parcela sozinha', ps);
await espera(3000); ok((await parcelasDe(M2)).length === 1, 'e não lança de novo no ciclo seguinte');
// o ciclo "caiu no meio": a parcela existe, mas o mês não andou → não duplica e segue
await set('crm_mensalidades', M2, { proximo: dia(10) }); await espera(3500);
ps = await parcelasDe(M2); m = await mens(M2);
ok(ps.length === 1 && m.proximo > dia(10), 'parcela do mês já existia (ciclo interrompido): não duplica e avança o mês', [ps.length, m.proximo]);
// editar valor: vale para as próximas, não mexe na que já saiu
r = await call('fran', 'PATCH', R + '/' + M2, { valor: 250, descricao: 'Mensalidade nova' }); ok(r.st === 200 && r.j.mensalidade.valor === 250, 'edita o valor e a descrição', r);
await set('crm_mensalidades', M2, { proximo: dia(8) }); await espera(3500);
ps = await parcelasDe(M2); ok(ps.length === 2 && ps.find(p => p.vencimento === dia(8)).valor === 250 && /^Mensalidade nova — /.test(ps.find(p => p.vencimento === dia(8)).descricao) && ps.find(p => p.vencimento === dia(10)).valor === 200, 'a próxima parcela sai com o valor novo; a anterior fica como estava', ps.map(p => [p.vencimento, p.valor]));
for (const [corpo, nome] of [[{ valor: 0 }, 'valor zero'], [{ descricao: '   ' }, 'descrição vazia'], [{ fim: '2027-13-01' }, 'data final impossível'], [{}, 'nada pra alterar']]) { r = await call('fran', 'PATCH', R + '/' + M2, corpo); ok(r.st === 400, 'edição recusa: ' + nome, r); }
r = await call('vefin', 'PATCH', R + '/' + M2, { valor: 1 }); ok(r.st === 403, 'quem só vê não edita');
// data final
r = await call('fran', 'PATCH', R + '/' + M2, { fim: dia(400) }); ok(r.st === 200 && (await mens(M2)).ativo === true && (await mens(M2)).fim === dia(400), 'data final no futuro: continua ativa');
r = await call('fran', 'PATCH', R + '/' + M2, { fim: null }); ok(r.st === 200 && (await mens(M2)).fim === null, 'dá pra tirar a data final (volta a ser sem fim)');
r = await call('fran', 'PATCH', R + '/' + M2, { fim: dia(9) }); m = await mens(M2); ok(r.st === 200 && m.ativo === false && !!m.encerrada_em, 'data final antes da próxima parcela: encerra na hora', m);
r = await call('fran', 'PATCH', R + '/' + M2, { valor: 300 }); ok(r.st === 400 && /encerrada/.test(r.j.error), 'cobrança encerrada não se edita', r);
await set('crm_mensalidades', M2, { proximo: dia(2) }); await espera(3500); ok((await parcelasDe(M2)).length === 2, 'encerrada: a rotina não lança mais nada');
// um mês só (fim = primeiro vencimento)
r = await call('fran', 'POST', R, { lead_id: CARLA, valor: 90, primeiro_vencimento: dia(3), fim: dia(3) }); const M3 = r.j.mensalidade.id; m = await mens(M3);
ok(r.j.lancada === true && (await parcelasDe(M3)).length === 1 && m.ativo === false, 'com data final igual ao 1º vencimento: lança uma parcela e encerra', m);
// encerrar
r = await call('fran', 'POST', R + '/' + M1 + '/encerrar'); ok(r.st === 200 && (await mens(M1)).ativo === false && (await parcelasDe(M1)).length === 1, 'encerrar: para de lançar; a parcela que já saiu continua');
r = await call('fran', 'POST', R + '/' + M1 + '/encerrar'); ok(r.st === 200, 'encerrar duas vezes não dá erro');

// limite por cliente
for (let i = 0; i < 5; i++) r = await call('fran', 'POST', R, { lead_id: 'cccccccc-0000-4000-8000-000000000004', descricao: 'Lote ' + i, valor: 10 + i, primeiro_vencimento: dia(60) });
ok(r.st === 200, 'até 5 cobranças mensais ativas pro mesmo cliente', r);
r = await call('fran', 'POST', R, { lead_id: 'cccccccc-0000-4000-8000-000000000004', descricao: 'Lote 6', valor: 99, primeiro_vencimento: dia(60) }); ok(r.st === 400 && /já tem 5/.test(r.j.error), 'a 6ª pro mesmo cliente é recusada', r);
// servidor parado por semanas: a parcela atrasada entra, mas uma por ciclo
r = await call('fran', 'POST', R, { lead_id: CARLA, descricao: 'Atrasada', valor: 70, primeiro_vencimento: dia(40) }); const M5 = r.j.mensalidade.id;
await set('crm_mensalidades', M5, { proximo: dia(-70) }); await espera(2600);
ok((await parcelasDe(M5)).length >= 1 && (await parcelasDe(M5)).length <= 2, 'rotina parada por 70 dias: os meses atrasados entram um por ciclo, não todos de uma vez', (await parcelasDe(M5)).length);
await call('fran', 'POST', R + '/' + M5 + '/encerrar');

// ---------- com cobrança no Asaas ----------
r = await call('fran', 'POST', R, { lead_id: MARIA, valor: 150, primeiro_vencimento: dia(4), cobrar_asaas: true }); ok(r.st === 400 && /conecte a conta/.test(r.j.error), 'pedir Asaas sem conta conectada: explica', r);
r = await call('fran', 'POST', '/asaas/conectar', { chave: CHAVE }); ok(r.st === 200, 'conecta a conta do Asaas (de mentira)', r);
r = await call('suporte', 'POST', R, { lead_id: MARIA, valor: 150, primeiro_vencimento: dia(4), cobrar_asaas: true, cpf: '52998224725' }); ok(r.st === 400 && /suporte/.test(r.j.error), 'conta de suporte não liga cobrança automática no Asaas', r);
r = await call('fran', 'POST', R, { lead_id: MARIA, valor: 150, primeiro_vencimento: dia(4), cobrar_asaas: true }); ok(r.st === 400 && r.j.precisaCpf === true, 'cliente sem CPF: pede o CPF antes de criar', r);
r = await call('fran', 'POST', R, { lead_id: MARIA, valor: 150, primeiro_vencimento: dia(4), cobrar_asaas: true, cpf: '11111111111' }); ok(r.st === 400 && r.j.precisaCpf === true && /inválido/.test(r.j.error), 'CPF inválido: recusa', r);
ok((await db()).crm_mensalidades.filter(x => x.lead_id === MARIA).length === 0, 'nada criado enquanto faltava o CPF');
r = await call('fran', 'POST', R, { lead_id: MARIA, valor: 150, primeiro_vencimento: dia(4), cobrar_asaas: true, forma: 'PIX', cpf: '529.982.247-25' });
const M4 = r.j.mensalidade && r.j.mensalidade.id; ps = await parcelasDe(M4); let a = await asaas(); let pg = a.contas[CHAVE].pagamentos.filter(x => !x.deleted);
ok(r.st === 200 && r.j.lancada === true && ps.length === 1 && !!ps[0].asaas_id && pg.length === 1 && pg[0].value === 150 && pg[0].billingType === 'PIX' && pg[0].externalReference === ps[0].id && pg[0].dueDate === dia(4), 'com Asaas: a parcela do mês já sai com a cobrança gerada (Pix, valor e vencimento certos)', [r.j, pg]);
ok(!(await mens(M4)).ultimo_aviso, 'sem aviso pendente');
await espera(5500); a = await asaas(); ok(a.contas[CHAVE].pagamentos.filter(x => !x.deleted).length === 1 && (await parcelasDe(M4)).length === 1, 'ciclos seguintes: nenhuma cobrança repetida');
// próximo mês pela rotina: boleto por padrão, nunca cartão
r = await call('fran', 'PATCH', R + '/' + M4, { forma: 'BOLETO', valor: 180 }); ok(r.st === 200 && (await mens(M4)).forma === 'BOLETO', 'troca a forma de pagamento');
await set('crm_mensalidades', M4, { proximo: dia(9) }); await espera(4000);
a = await asaas(); pg = a.contas[CHAVE].pagamentos.filter(x => !x.deleted); ps = await parcelasDe(M4);
ok(ps.length === 2 && pg.length === 2 && pg.some(x => x.value === 180 && x.billingType === 'BOLETO' && x.dueDate === dia(9)) && !pg.some(x => /CARD|UNDEFINED/.test(x.billingType)), 'mês seguinte: a rotina lança a parcela e gera a cobrança (boleto; cartão nunca)', pg.map(x => [x.value, x.billingType, x.dueDate]));
r = await call('suporte', 'PATCH', R + '/' + M4, { valor: 1 }); ok(r.st === 403 && (await mens(M4)).valor === 180, 'suporte não altera cobrança mensal que sai pelo Asaas', r);
r = await call('suporte', 'POST', R + '/' + M4 + '/encerrar'); ok(r.st === 403 && (await mens(M4)).ativo === true, 'suporte não encerra cobrança mensal que sai pelo Asaas', r);
// valor que o Asaas recusa (menos de R$ 5): a parcela fica, e o motivo aparece
r = await call('fran', 'PATCH', R + '/' + M4, { valor: 3 }); await set('crm_mensalidades', M4, { proximo: dia(7) }); await espera(4000);
ps = await parcelasDe(M4); m = await mens(M4); a = await asaas();
ok(ps.length === 3 && !ps.find(p => p.vencimento === dia(7)).asaas_id && /5,00/.test(m.ultimo_aviso || '') && a.contas[CHAVE].pagamentos.filter(x => !x.deleted).length === 2, 'Asaas recusou a cobrança do mês: a parcela fica em Honorários e o motivo aparece na cobrança mensal', m.ultimo_aviso);
// módulo desligado no meio do caminho
await call('fran', 'PATCH', R + '/' + M4, { valor: 150 }); await set('tenants', T, { modulos: { asaas: false } }); await set('crm_mensalidades', M4, { proximo: dia(6) }); await espera(4000);
ps = await parcelasDe(M4); m = await mens(M4); a = await asaas();
ok(ps.length === 4 && /desligado/.test(m.ultimo_aviso || '') && a.contas[CHAVE].pagamentos.filter(x => !x.deleted).length === 2, 'módulo Asaas desligado: lança a parcela, não cobra e avisa', m.ultimo_aviso);
await set('tenants', T, { modulos: { asaas: true } });
r = await call('fran', 'PATCH', R + '/' + M4, { cobrar_asaas: false }); m = await mens(M4); ok(r.st === 200 && m.cobrar_asaas === false && m.forma === null && m.ultimo_aviso === null, 'desligar a cobrança automática limpa o aviso');
await set('crm_mensalidades', M4, { proximo: dia(5) }); await espera(4000); a = await asaas();
ok((await parcelasDe(M4)).length === 5 && a.contas[CHAVE].pagamentos.filter(x => !x.deleted).length === 2, 'com a cobrança automática desligada: só a parcela, nada no Asaas');
// Asaas ligado + parcela com mais de 3 dias de atraso: lança, mas NÃO manda cobrança sozinho
r = await call('fran', 'POST', R, { lead_id: MARIA, descricao: 'Atrasada com Asaas', valor: 80, primeiro_vencimento: dia(40), cobrar_asaas: true }); const M6 = r.j.mensalidade.id;
const conta = async () => (await asaas()).contas[CHAVE].pagamentos.filter(x => !x.deleted).length;
let nPg = await conta();
await set('crm_mensalidades', M6, { proximo: dia(-20), fim: dia(-20) }); await espera(2600);
m = await mens(M6); ps = await parcelasDe(M6);
ok(ps.length === 1 && ps[0].mensalidade_ref === dia(-20) && !ps[0].asaas_id && await conta() === nPg && /atraso/.test(m.ultimo_aviso || '') && m.ativo === false, 'parcela atrasada 20 dias: entra em Honorários, mas a cobrança não vai pro cliente sem alguém conferir', [m.ultimo_aviso, ps.length]);
await espera(5000);
ok(await conta() === nPg && /atraso/.test((await mens(M6)).ultimo_aviso || ''), 'e os ciclos seguintes não tentam cobrar a atrasada por conta própria');
// o escritório adia o vencimento da atrasada: continua sem cobrança automática (quem decide é o mês de referência)
r = await call('fran', 'PATCH', '/parcelas/' + ps[0].id, { vencimento: dia(6) }); await espera(5000);
ok(r.st === 200 && await conta() === nPg && !(await parcelasDe(M6))[0].asaas_id && /atraso/.test((await mens(M6)).ultimo_aviso || ''), 'adiar o vencimento da parcela atrasada NÃO faz a cobrança sair sozinha', [await conta(), nPg]);
await call('fran', 'PATCH', '/parcelas/' + ps[0].id, { status: 'pago' }); await espera(2600);
ok((await mens(M6)).ultimo_aviso === null, 'alguém deu baixa na parcela: o aviso some sozinho', (await mens(M6)).ultimo_aviso);
// última parcela de uma cobrança com data final: se a cobrança falhar, a rotina ainda tenta de novo
r = await call('fran', 'POST', R, { lead_id: MARIA, descricao: 'Com fim', valor: 60, primeiro_vencimento: dia(40), fim: dia(40), cobrar_asaas: true }); const M7 = r.j.mensalidade.id;
await set('tenants', T, { modulos: { asaas: false } }); await set('crm_mensalidades', M7, { proximo: dia(6), fim: dia(6) }); await espera(3500);
m = await mens(M7); ok(m.ativo === false && /desligado/.test(m.ultimo_aviso || '') && (await parcelasDe(M7)).length === 1 && !(await parcelasDe(M7))[0].asaas_id, 'última parcela (data final atingida) e a cobrança falhou: fica o aviso', [m.ativo, m.ultimo_aviso]);
nPg = await conta(); await set('tenants', T, { modulos: { asaas: true } }); await espera(6000);
m = await mens(M7); ok(m.ultimo_aviso === null && !!(await parcelasDe(M7))[0].asaas_id && await conta() === nPg + 1, 'voltou a funcionar: a última parcela também é cobrada (uma vez só)', [m.ultimo_aviso, await conta(), nPg]);
// falha passageira (módulo desligado) e depois volta: a rotina tenta de novo sozinha, só a do último mês
r = await call('fran', 'PATCH', R + '/' + M4, { cobrar_asaas: true, forma: 'BOLETO' }); ok(r.st === 200, 'religa a cobrança automática');
const semCob = (await parcelasDe(M4)).filter(p => p.status === 'pendente' && !p.asaas_id).length;
await set('tenants', T, { modulos: { asaas: false } }); await set('crm_mensalidades', M4, { proximo: dia(8) }); await espera(3500);
m = await mens(M4); ok(/desligado/.test(m.ultimo_aviso || '') && (await parcelasDe(M4)).some(p => p.mensalidade_ref === dia(8) && !p.asaas_id), 'falhou por causa do módulo desligado: aviso na tela', m.ultimo_aviso);
nPg = await conta(); await set('tenants', T, { modulos: { asaas: true } }); await espera(6000);
m = await mens(M4);
ok(m.ultimo_aviso === null && !!(await parcelasDe(M4)).find(p => p.mensalidade_ref === dia(8)).asaas_id && await conta() === nPg + 1, 'voltou a funcionar: a rotina gera a cobrança que faltava (uma só) e limpa o aviso', [m.ultimo_aviso, await conta(), nPg]);
ok((await parcelasDe(M4)).filter(p => p.status === 'pendente' && !p.asaas_id).length === semCob, 'as parcelas antigas que ficaram sem cobrança (de quando o Asaas estava desligado) NÃO são cobradas por conta própria');
await espera(4500); ok(await conta() === nPg + 1, 'e não gera de novo nos ciclos seguintes');
// escritório desativado não recebe parcela nova
await set('tenants', T, { ativo: false }); const nAntes = (await parcelasDe(M4)).length; await set('crm_mensalidades', M4, { proximo: dia(7) }); await espera(3500);
ok((await parcelasDe(M4)).length === nAntes, 'escritório desativado: a rotina não lança parcela');
await set('tenants', T, { ativo: true }); await call('fran', 'PATCH', R + '/' + M4, { cobrar_asaas: false }); await espera(3000);
// parcela da mensalidade é uma parcela comum: dá baixa, e o cliente apagado leva a cobrança mensal junto
ps = await parcelasDe(M4); r = await call('fran', 'PATCH', '/parcelas/' + ps[0].id, { status: 'pago' }); ok(r.st === 200, 'a parcela do mês recebe baixa como qualquer outra', r);
r = await fetch(B + '/health'); ok(r.status === 200, 'servidor no ar no fim');
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
