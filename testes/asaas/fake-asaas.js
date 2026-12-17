// Asaas falso (sandbox de mentira): clientes, cobranças e webhooks em memória
const http = require('http');
const CHAVE = '$aact_hmlg_000TESTEtesteTESTEteste000aB3x', CHAVE2 = '$aact_hmlg_111OUTROescritorio111zzQ9';
const contas = { [CHAVE]: { clientes: [], pagamentos: [], webhooks: [] }, [CHAVE2]: { clientes: [], pagamentos: [], webhooks: [] } };
const chamadas = []; let n = 0; const revogadas = new Set(); let recusaWh = false; let modoLista = 'normal'; const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  const url = new URL(req.url, 'http://x'); const p = url.pathname.replace(/^\/v3/, ''); const q = url.searchParams;
  const j = (x, st) => { res.writeHead(st || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
  const err = (code, description, st) => j({ errors: [{ code, description }] }, st || 400);
  if (p === '/_estado') return j({ contas, chamadas });
  // controles do teste do vigia: mexer num webhook, revogar uma chave, fazer o Asaas recusar webhook novo
  if (p === '/_webhook') { const x = JSON.parse(b); const C0 = contas[x.chave]; if (x.apagar) C0.webhooks = []; else C0.webhooks.forEach(w => Object.assign(w, x.patch)); return j({}); }
  if (p === '/_revogar') { const x = JSON.parse(b); x.volta ? revogadas.delete(x.chave) : revogadas.add(x.chave); return j({}); }
  if (p === '/_recusarWebhook') { recusaWh = JSON.parse(b).on === true; return j({}); }
  if (p === '/_listaWebhooks') { modoLista = JSON.parse(b).modo || 'normal'; return j({}); } // 'erro500' | 'estranha' | 'normal'
  if (p === '/_criarPagamento') { const x = JSON.parse(b); const id = 'pay_' + (++n); contas[x.chave].pagamentos.push({ id, status: 'PENDING', invoiceUrl: 'https://sandbox.asaas.com/i/' + id, deleted: false, ...x.pagamento }); return j({ id }); } // cobrança criada direto no painel do Asaas
  if (p === '/_mudar') { const x = JSON.parse(b); Object.assign(contas[x.chave].pagamentos.find(y => y.id === x.id), x.patch); return j({}); }
  const k = req.headers['access_token']; const C = revogadas.has(k) ? null : contas[k];
  chamadas.push({ m: req.method, p, ua: req.headers['user-agent'] || '', temChave: !!k });
  if (!C) return j({ errors: [{ code: 'invalid_access_token', description: 'A chave de API informada não pertence a este ambiente' }] }, 401);
  const body = b ? JSON.parse(b) : {}; let m;
  if (p === '/myAccount/commercialInfo') return j({ tradingName: 'Mendes Advocacia LTDA' });
  if (p === '/customers' && req.method === 'GET') { const cpf = q.get('cpfCnpj'); const d = C.clientes.filter(c => !cpf || c.cpfCnpj === cpf); return j({ data: d, hasMore: false, totalCount: d.length }); }
  if (p === '/customers' && req.method === 'POST') { if (!body.name || !body.cpfCnpj) return err('invalid_cpfCnpj', 'O CPF ou CNPJ informado é inválido.'); if (body.mobilePhone === '82999990000') return err('invalid_mobilePhone', 'O celular informado é inválido.');
    const c = { id: 'cus_' + (++n), notificationDisabled: false, ...body }; C.clientes.push(c); return j(c); }
  if ((m = p.match(/^\/customers\/([^/]+)$/))) { const c = C.clientes.find(c => c.id === m[1]); if (!c) return err('not_found', 'Cliente não encontrado', 404); if (req.method === 'PUT') Object.assign(c, body); return j(c); }
  if (p === '/payments' && req.method === 'GET') { const ref = q.get('externalReference'); return j({ data: C.pagamentos.filter(x => !x.deleted && (!ref || x.externalReference === ref)), hasMore: false }); }
  if (p === '/payments' && req.method === 'POST') { if (!C.clientes.find(c => c.id === body.customer)) return err('invalid_customer', 'Cliente inválido ou não informado.'); if (!(body.value >= 5)) return err('invalid_value', 'O valor da cobrança não pode ser menor que R$ 5,00.'); if (body.dueDate < hoje()) return err('invalid_dueDate', 'Não é permitido data de vencimento inferior a hoje.');
    const id = 'pay_' + (++n); const pg = { id, status: 'PENDING', invoiceUrl: 'https://sandbox.asaas.com/i/' + id, deleted: false, ...body }; C.pagamentos.push(pg); return j(pg); }
  if ((m = p.match(/^\/payments\/([^/]+)(\/\w+)?$/))) { const pg = C.pagamentos.find(x => x.id === m[1]); if (!pg || pg.deleted) return err('not_found', 'Cobrança não encontrada', 404);
    if (m[2] === '/receiveInCash') { if (pg.status !== 'PENDING' && pg.status !== 'OVERDUE') return err('invalid_action', 'Cobrança já recebida.'); pg.status = 'RECEIVED_IN_CASH'; pg.paymentDate = body.paymentDate; return j(pg); }
    if (m[2] === '/undoReceivedInCash') { pg.status = 'PENDING'; return j(pg); }
    if (req.method === 'DELETE') { if (pg.status === 'RECEIVED') return err('invalid_action', 'Não é possível remover cobrança recebida.'); pg.deleted = true; return j({ deleted: true, id: pg.id }); }
    if (req.method === 'PUT') { if (body.value !== undefined && !(body.value >= 5)) return err('invalid_value', 'O valor da cobrança não pode ser menor que R$ 5,00.'); Object.assign(pg, body); return j(pg); }
    return j(pg); }
  if (p === '/webhooks' && req.method === 'GET') { if (modoLista === 'erro500') return err('internal', 'erro interno', 500); if (modoLista === 'erro403') return err('forbidden', 'Sem permissão para este recurso', 403); if (modoLista === 'estranha') return j({ mensagem: 'manutenção' }); return j({ data: C.webhooks }); }
  if (p === '/webhooks' && req.method === 'POST') { if (recusaWh) return err('invalid_action', 'Limite de webhooks atingido.'); if (!body.authToken || body.authToken.length < 32) return err('invalid_authToken', 'Token fraco'); const w = { id: 'wh_' + (++n), ...body }; C.webhooks.push(w); return j(w); }
  if ((m = p.match(/^\/webhooks\/([^/]+)$/)) && req.method === 'DELETE') { C.webhooks = C.webhooks.filter(w => w.id !== m[1]); return j({ deleted: true }); }
  err('not_found', 'rota', 404);
}); }).listen(54500);
