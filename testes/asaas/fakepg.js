// PostgREST falso em memória pro teste do Asaas. argv[2]=log, argv[3]=migrado|pendente|semmensal (semmensal = tudo migrado, menos a cobrança mensal)
const http = require('http'); const fs = require('fs'); const crypto = require('crypto');
const T = '9d5c0c0e-0000-4000-8000-000000000001', T2 = '9d5c0c0e-0000-4000-8000-000000000002';
const MIGRADO = process.argv[3] !== 'pendente';
const SEM_MENSAL = process.argv[3] === 'pendente' || process.argv[3] === 'semmensal';
const SEM_ATEND = process.argv[3] === 'pendente' || process.argv[3] === 'sematend'; // sem a coluna do atendimento transferido
const U = (id, papel, nome, email, tenant, extra) => ({ id: 'aaaaaaaa-0000-4000-8000-0000000000' + id, papel, nome, email, tenant_id: tenant || T, ativo: true, acesso_financeiro: 'padrao', created_at: '2026-01-0' + (id[1] === 'f' ? 1 : 2), ...(extra || {}) });
const USERS = { fran: U('0f', 'admin', 'Francisco Mendes', 'fran@x.com'), fina: U('0a', 'financeiro', 'Ana Financeiro', 'ana@x.com'), leo: U('0c', 'comercial', 'Leo Souza', 'leo@x.com'),
  vefin: U('0d', 'advogado', 'Vera Só Vê', 'vera@x.com', T, { acesso_financeiro: 've' }), intruso: U('0e', 'admin', 'Intruso', 'i@y.com', T2), suporte: U('0b', 'admin', 'Suporte', 'suporte+t1@henriquecer.crm'), edu: U('09', 'estagiario', 'Edu Estagiário', 'edu@x.com') };
const L = (n, nome, conv, extra) => ({ id: 'cccccccc-0000-4000-8000-00000000000' + n, tenant_id: T, nome, etapa: 'fechado', conversation_id: conv, cpf_cnpj: null, asaas_cliente_id: null, ...(extra || {}) });
const DB = {
  tenants: [{ id: T, ativo: true, evolution_instance: 'inst1', modo_atendimento: 'completo', nome_escritorio: 'Mendes Advocacia', modulos: { asaas: true } },
            { id: T2, ativo: true, evolution_instance: 'inst2', modo_atendimento: 'completo', nome_escritorio: 'Outro Escritório', modulos: { asaas: true } }],
  crm_usuarios: Object.values(USERS), crm_asaas_config: [], crm_cobranca_avisos: [], messages: [], crm_parcelas: [], crm_mensalidades: [], crm_comentarios: [], crm_agendadas: [],
  conversations: [{ id: 'bbbbbbbb-0000-4000-8000-000000000001', tenant_id: T, contato: '5582988887777', nome_contato: 'Saulo', status: 'encaminhado', espelho: false, created_at: '2026-01-01' },
                  { id: 'bbbbbbbb-0000-4000-8000-000000000002', tenant_id: T, contato: '558299990000', nome_contato: 'Maria', status: 'encaminhado', espelho: false, created_at: '2026-01-01' },
                  { id: 'bbbbbbbb-0000-4000-8000-000000000003', tenant_id: T, contato: '5582966665555', nome_contato: 'Carla', status: 'encaminhado', espelho: false, created_at: '2026-01-01' },
                  { id: 'bbbbbbbb-0000-4000-8000-000000000004', tenant_id: T, contato: '5582955554444', nome_contato: 'Pedro', status: 'encaminhado', espelho: false, created_at: '2026-01-01' },
                  { id: 'bbbbbbbb-0000-4000-8000-000000000009', tenant_id: T2, contato: '5511955550000', nome_contato: 'Alheio', status: 'encaminhado', espelho: false, created_at: '2026-01-01' }],
  leads: [L(1, 'Saulo Pereira', 'bbbbbbbb-0000-4000-8000-000000000001'), L(2, 'Maria Souza', 'bbbbbbbb-0000-4000-8000-000000000002'), L(3, 'Carla Lima', 'bbbbbbbb-0000-4000-8000-000000000003'), L(4, 'Pedro Santos', 'bbbbbbbb-0000-4000-8000-000000000004'),
          { ...L(9, 'Cliente Alheio', 'bbbbbbbb-0000-4000-8000-000000000009'), tenant_id: T2 }],
};
let FALHA = [];
const SO_MIGRADO = ['crm_asaas_config', 'crm_cobranca_avisos'];
const COLS_NOVAS = ['fechada_em', 'fechada_por', 'fechada_motivo', 'apagada_em', 'apagada_por', 'editada_em', 'conteudo_antes', 'asaas_id', 'asaas_url', 'asaas_status', 'asaas_cliente_id', 'asaas_cliente_nome', 'origem', 'cpf_cnpj', 'cobranca_em', 'canal'];
function filtros(q) { const f = []; for (const [k, v] of q) { if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
  const m = v.match(/^(not\.)?(eq|neq|in|is|lte|gte|lt|gt)\.(.*)$/s); if (m) f.push([k, !!m[1], m[2], m[3]]); } return f; }
function passa(r, f) { return f.every(([k, neg, op, v]) => { const x = r[k]; let ok;
  if (op === 'eq') ok = String(x) === v; else if (op === 'neq') ok = String(x) !== v; else if (op === 'in') ok = v.replace(/[()"]/g, '').split(',').includes(String(x));
  else if (op === 'is') ok = v === 'null' ? x == null : String(x) === v; else if (op === 'lte') ok = x != null && String(x) <= v; else if (op === 'gte') ok = x != null && String(x) >= v;
  else if (op === 'lt') ok = x != null && String(x) < v; else ok = x != null && String(x) > v; return neg ? !ok : ok; }); }
const unico = { crm_parcelas: (r) => [r.asaas_id ? 't:' + r.tenant_id + ':' + r.asaas_id : null, r.mensalidade_id ? 'm:' + r.mensalidade_id + ':' + String(r.mensalidade_ref).slice(0, 10) : null].filter(Boolean), crm_cobranca_avisos: (r) => r.parcela_id + ':' + r.etapa, crm_asaas_config: (r) => r.tenant_id };
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  const url = new URL(req.url, 'http://x'); const tab = url.pathname.split('/').pop(); const q = url.searchParams;
  fs.appendFileSync(process.argv[2], req.method + ' ' + decodeURIComponent(req.url) + (b ? ' BODY ' + b.slice(0, 300) : '') + '\n');
  if (tab === '_db') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(DB)); }
  if (tab === '_falha') { FALHA = JSON.parse(b).tabs || []; res.writeHead(200); return res.end('{}'); }
  if (FALHA.includes(tab)) { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout' })); }
  if (tab === '_set') { const p = JSON.parse(b); Object.assign(DB[p.tab].find(r => r.id === p.id || r.tenant_id === p.id), p.patch); res.writeHead(200); return res.end('{}'); }
  const obj = String(req.headers.accept || '').includes('object+json');
  const send = (x, st) => { if (obj && Array.isArray(x)) { if (!x.length) { res.writeHead(406, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ code: 'PGRST116', message: 'no rows' })); } x = x[0]; }
    res.writeHead(st || 200, { 'Content-Type': 'application/json', 'Content-Range': '0-0/1' }); res.end(JSON.stringify(x)); };
  const erro = (st, code, message) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ code, message })); };
  if (tab === 'crm_sessoes') { const tok = (q.get('token') || '').replace('eq.', ''); const us = USERS[tok]; if (!us) return send([]);
    return send([{ expira_em: '2099-01-01T00:00:00Z', crm_usuarios: { ...us, tenants: { ativo: true } } }]); }
  if (['crm_push_subs', 'app_config', 'crm_vapid', 'crm_notificacoes'].includes(tab)) return send([]);
  if (!DB[tab]) return send([]);
  if (!MIGRADO && SO_MIGRADO.includes(tab)) return erro(404, '42P01', 'relation "public.' + tab + '" does not exist');
  if (SEM_ATEND && tab === 'leads' && (/atendente_/.test(q.get('select') || '') || b.includes('"atendente_') || q.has('atendente_id'))) return erro(400, '42703', 'column leads.atendente_id does not exist');
  if (SEM_MENSAL && tab === 'crm_mensalidades') return erro(404, '42P01', 'relation "public.crm_mensalidades" does not exist');
  if (SEM_MENSAL && (b.includes('"mensalidade_id"') || q.has('mensalidade_id'))) return erro(400, '42703', 'column crm_parcelas.mensalidade_id does not exist');
  const sel = q.get('select') || '';
  if (!MIGRADO) { const c = COLS_NOVAS.find(c => new RegExp('\\b' + c + '\\b').test(sel) || b.includes('"' + c + '"') || q.has(c)); if (c) return erro(400, '42703', 'column ' + tab + '.' + c + ' does not exist'); }
  const f = filtros(q);
  const veste = (r) => { let o = { ...r };
    if (tab === 'leads' && sel.includes('conversations(')) o.conversations = DB.conversations.find(c => c.id === r.conversation_id) || null;
    if (tab === 'crm_mensalidades' && /leads(!\w+)?\(/.test(sel)) { const l = DB.leads.find(l => l.id === r.lead_id); o.leads = l ? { nome: l.nome } : null; }
    if (tab === 'crm_parcelas' && sel.includes('leads(')) { const l = DB.leads.find(l => l.id === r.lead_id); o.leads = l ? { nome: l.nome } : null; } return o; };
  if (req.method === 'GET') { let rows = DB[tab].filter(r => passa(r, f));
    const ord = (q.get('order') || '').split(',')[0]; if (ord) { const [c, d] = ord.split('.'); rows.sort((a, b) => (String(a[c] ?? '') < String(b[c] ?? '') ? -1 : 1) * (d === 'desc' ? -1 : 1)); }
    return send(rows.slice(0, +(q.get('limit') || 1000)).map(veste)); }
  if (req.method === 'POST') { const arr = [].concat(JSON.parse(b)); const upsert = String(req.headers.prefer || '').includes('merge-duplicates'); const out = [];
    for (const r of arr) { const ks = [].concat((unico[tab] && unico[tab](r)) || []); const ja = ks.length ? DB[tab].find(x => [].concat(unico[tab](x) || []).some(k => ks.includes(k))) : null;
      if (ja) { if (!upsert) return erro(409, '23505', 'duplicate key value violates unique constraint'); Object.assign(ja, r); out.push(ja); continue; }
      const novo = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...(MIGRADO && tab === 'messages' ? { apagada_em: null, apagada_por: null, editada_em: null, conteudo_antes: null } : {}), ...(tab === 'crm_parcelas' ? { status: 'pendente', origem: 'crm', asaas_id: null, lead_id: null } : {}), ...(tab === 'crm_mensalidades' ? { ativo: true, cobrar_asaas: false, forma: null, fim: null, ultimo_aviso: null, encerrada_em: null } : {}), ...(tab === 'crm_asaas_config' ? { desligar_notif: false, usar_principal: false, regua: {} } : {}), ...(tab === 'conversations' ? { espelho: false } : {}), ...r };
      DB[tab].push(novo); out.push(novo); }
    return send(out, 201); }
  if (req.method === 'PATCH') { const p = JSON.parse(b); const rows = DB[tab].filter(r => passa(r, f)); rows.forEach(r => Object.assign(r, p)); return send(rows); }
  if (req.method === 'DELETE') { const fora = DB[tab].filter(r => passa(r, f)); DB[tab] = DB[tab].filter(r => !passa(r, f)); return send(fora); }
  send([]);
}); }).listen(54331);
