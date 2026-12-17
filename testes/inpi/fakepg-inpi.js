// PostgREST falso em memória pro teste do módulo Marcas no INPI. argv[2]=migrado|pendente
const http = require('http'); const crypto = require('crypto');
const T = '9d5c0c0e-0000-4000-8000-000000000001', T2 = '9d5c0c0e-0000-4000-8000-000000000002';
const MIGRADO = process.argv[2] !== 'pendente';
const U = (id, papel, nome, email, tenant, extra) => ({ id: 'aaaaaaaa-0000-4000-8000-0000000000' + id, papel, nome, email, tenant_id: tenant || T, ativo: true, acesso_financeiro: 'padrao', permissoes: {}, created_at: '2026-01-02', ...(extra || {}) });
const USERS = { fran: U('0f', 'admin', 'Francisco Mendes', 'fran@x.com'), leo: U('0c', 'comercial', 'Leo Souza', 'leo@x.com'), sec: U('0d', 'secretaria', 'Sara Secretária', 'sara@x.com'),
  edu: U('09', 'estagiario', 'Edu Estagiário', 'edu@x.com'), intruso: U('0e', 'admin', 'Intruso', 'i@y.com', T2), suporte: U('0b', 'admin', 'Suporte', 'suporte+t1@henriquecer.crm') };
const DB = { tenants: [{ id: T, ativo: true, nome_escritorio: 'Mendes Advocacia', modulos: {} }, { id: T2, ativo: true, nome_escritorio: 'Outro Escritório', modulos: { inpi: true } }],
  crm_usuarios: Object.values(USERS), crm_inpi_marcas: [], crm_inpi_publicacoes: [] };
const SO_MIGRADO = ['crm_inpi_marcas', 'crm_inpi_publicacoes'];
const UNICO = { crm_inpi_marcas: ['tenant_id', 'tipo', 'valor'], crm_inpi_publicacoes: ['tenant_id', 'processo', 'revista', 'seq'] };
const PADRAO = { crm_inpi_marcas: { rotulo: null, criado_por: null, verificado_ate: null }, crm_inpi_publicacoes: { lida: false, tratada: false, tratada_em: null, seq: 0 } };
const LOG = []; let FALHA = []; const pushes = [];
const cond = (k, expr) => { const m = expr.match(/^(not\.)?(eq|neq|in|is|lt|lte|gt|gte|ilike)\.(.*)$/s); if (!m) return () => true; const [, neg, op, v] = m;
  return (r) => { const x = r[k]; let ok;
    if (op === 'eq') ok = String(x) === v; else if (op === 'neq') ok = String(x) !== v; else if (op === 'in') ok = v.replace(/[()"]/g, '').split(',').includes(String(x));
    else if (op === 'is') ok = v === 'null' ? x == null : String(x) === v; else if (op === 'ilike') ok = x != null && new RegExp('^' + v.split(/[%*]/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i').test(String(x));
    else { const a = Number(x), b = Number(v); ok = x != null && (op === 'lt' ? a < b : op === 'lte' ? a <= b : op === 'gt' ? a > b : a >= b); }
    return neg ? !ok : ok; }; };
function filtros(q) { const f = []; for (const [k, v] of q) { if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
  if (k === 'or') { const partes = v.replace(/^\(|\)$/g, '').split(',').map(p => { const i = p.indexOf('.'); return cond(p.slice(0, i), p.slice(i + 1)); }); f.push((r) => partes.some(c => c(r))); }
  else f.push(cond(k, v)); } return f; }
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  const url = new URL(req.url, 'http://x'); const tab = url.pathname.split('/').pop(); const q = url.searchParams;
  const j = (x, st, extra) => { res.writeHead(st || 200, { 'Content-Type': 'application/json', ...(extra || {}) }); res.end(req.method === 'HEAD' ? undefined : JSON.stringify(x)); };
  if (tab === '_db') return j({ ...DB, pushes });
  if (tab === '_log') return j(LOG);
  if (tab === '_falha') { FALHA = JSON.parse(b).tabs || []; return j({}); }
  if (tab === '_set') { const p = JSON.parse(b); Object.assign(DB[p.tab].find(r => r.id === p.id), p.patch); return j({}); }
  LOG.push(req.method + ' ' + decodeURIComponent(req.url).slice(0, 300));
  if (FALHA.includes(tab)) return j({ code: '57014', message: 'canceling statement due to statement timeout' }, 503);
  const obj = String(req.headers.accept || '').includes('object+json');
  const send = (x, st, extra) => { if (obj && Array.isArray(x)) { if (!x.length) return j({ code: 'PGRST116', message: 'no rows' }, 406); x = x[0]; } j(x, st, extra); };
  if (tab === 'crm_sessoes') { const us = USERS[(q.get('token') || '').replace('eq.', '')]; return send(us ? [{ expira_em: '2099-01-01T00:00:00Z', crm_usuarios: { ...us, tenants: { ativo: true } } }] : []); }
  if (tab === 'crm_push_subs') { pushes.push((q.get('tenant_id') || '').replace('eq.', '')); return send([]); } // cada consulta aqui = um aviso sendo enviado àquele escritório
  if (!DB[tab]) return send([]);
  if (!MIGRADO && SO_MIGRADO.includes(tab)) return j({ code: 'PGRST205', message: "Could not find the table 'public." + tab + "' in the schema cache" }, 404);
  const f = filtros(q); const passa = (r) => f.every(c => c(r)); const pref = String(req.headers.prefer || '');
  if (req.method === 'GET' || req.method === 'HEAD') { let rows = DB[tab].filter(passa);
    const ords = (q.get('order') || '').split(',').filter(Boolean).map(o => o.split('.'));
    rows.sort((a, c) => { for (const [col, d] of ords) { const x = a[col], y = c[col]; if (x === y) continue; const r = (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '') < String(y ?? '') ? -1 : 1); return d === 'desc' ? -r : r; } return 0; });
    const total = rows.length; const off = +(q.get('offset') || 0); const lim = +(q.get('limit') || 1000); rows = rows.slice(off, off + lim);
    return send(rows, 200, { 'Content-Range': (rows.length ? off + '-' + (off + rows.length - 1) : '*') + '/' + total }); }
  if (req.method === 'POST') { const arr = [].concat(JSON.parse(b)); const ignora = pref.includes('ignore-duplicates'); const out = []; const ch = UNICO[tab]; const k = (r) => ch ? ch.map(c => r[c]).join('|') : null;
    for (const r0 of arr) { const r = { ...(PADRAO[tab] || {}), ...r0 }; const ja = ch ? DB[tab].find(x => k(x) === k(r)) : null;
      if (ja) { if (ignora) continue; return j({ code: '23505', message: 'duplicate key value violates unique constraint' }, 409); }
      const novo = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r }; DB[tab].push(novo); out.push(novo); }
    return send(out, 201); }
  if (req.method === 'PATCH') { const p = JSON.parse(b); const rows = DB[tab].filter(passa); rows.forEach(r => Object.assign(r, p)); return send(rows); }
  if (req.method === 'DELETE') { const fora = DB[tab].filter(passa); DB[tab] = DB[tab].filter(r => !passa(r)); return send(fora); }
  send([]);
}); }).listen(54700);
