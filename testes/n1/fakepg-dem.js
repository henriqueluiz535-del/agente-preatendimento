// PostgREST falso em memória pras tabelas de demandas (teste de uso do servidor)
const http = require('http'); const fs = require('fs'); const crypto = require('crypto');
const T = '9d5c0c0e-0000-4000-8000-000000000001';
const MIGRADO = process.argv[3] !== 'pendente';
const USERS = {
  fran: { id: 'aaaaaaaa-0000-4000-8000-00000000000f', papel: 'admin', nome: 'Francisco Mendes', email: 'fran@x.com' },
  joao: { id: 'aaaaaaaa-0000-4000-8000-00000000000a', papel: 'advogado', nome: 'João Lima', email: 'joao@x.com', telefone: '(82) 97777-1111' },
  fabia: { id: 'aaaaaaaa-0000-4000-8000-00000000000b', papel: 'advogado', nome: 'Fábia Rocha', email: 'fabia@x.com' },
  leo: { id: 'aaaaaaaa-0000-4000-8000-00000000000c', papel: 'comercial', nome: 'Leo Souza', email: 'leo@x.com' },
};
const DB = { crm_usuarios: Object.values(USERS).map(u => ({ ...u, tenant_id: T, ativo: true, acesso_financeiro: 'padrao' })),
  crm_demandas: [], crm_demanda_eventos: [], crm_comentarios: [], crm_notificacoes: [], crm_grupos_equipe: [], leads: [{ id: 'cccccccc-0000-4000-8000-000000000001', tenant_id: T, nome: 'Saulo Pereira', etapa: 'fechado', conversation_id: 'cv1', conversations: { contato: '5582988887777' } }] };
DB.crm_usuarios.push({ id: 'dddddddd-0000-4000-8000-000000000001', tenant_id: 'outro-escritorio', nome: 'Intruso', email: 'i@y.com', ativo: true, telefone: '11955550000' });
const COLS_D3 = ['criado_por', 'criado_por_nome', 'envolvidos', 'visibilidade', 'grupo_id', 'feita_em', 'feita_por_nome'];
function filtros(q) { const f = []; for (const [k, v] of q) { if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
  const m = v.match(/^(not\.)?(eq|neq|in|is|lte|gte|lt|gt)\.(.*)$/); if (m) f.push([k, !!m[1], m[2], m[3]]); } return f; }
function passa(r, f) { return f.every(([k, neg, op, v]) => { const x = r[k]; let ok;
  if (op === 'eq') ok = String(x) === v; else if (op === 'neq') ok = String(x) !== v; else if (op === 'in') ok = v.replace(/[()]/g, '').split(',').includes(String(x));
  else if (op === 'is') ok = v === 'null' ? x == null : String(x) === v; else if (op === 'lte') ok = x != null && String(x) <= v; else if (op === 'gte') ok = x != null && String(x) >= v;
  else if (op === 'lt') ok = x != null && String(x) < v; else ok = x != null && String(x) > v; return neg ? !ok : ok; }); }
// semanexo = tudo migrado, menos a coluna dos anexos de comentário (como o banco fica até o SQL novo rodar)
const SEM_ANEXO = process.argv[3] === 'pendente' || process.argv[3] === 'semanexo';
const ARQ = {}; // Storage de mentira: caminho → { bytes, tipo }
http.createServer((req, res) => { const pedacos = []; req.on('data', c => pedacos.push(c)); req.on('end', () => {
  const cru = Buffer.concat(pedacos); const url = new URL(req.url, 'http://x'); const q = url.searchParams;
  if (url.pathname.startsWith('/storage/v1/object/')) { const cam = decodeURIComponent(url.pathname.slice('/storage/v1/object/anexos/'.length));
    fs.appendFileSync(process.argv[2], req.method + ' STORAGE ' + cam + ' (' + cru.length + ' bytes)\n');
    if (req.method === 'POST') { ARQ[cam] = { bytes: cru, tipo: req.headers['content-type'] || '' }; res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"Key":"ok"}'); }
    if (req.method === 'DELETE') { delete ARQ[cam]; res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{}'); }
    if (!ARQ[cam]) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"error":"not found"}'); }
    res.writeHead(200, { 'Content-Type': ARQ[cam].tipo }); return res.end(ARQ[cam].bytes); }
  if (url.pathname === '/_storage') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(Object.keys(ARQ).map(k => ({ path: k, tipo: ARQ[k].tipo, tamanho: ARQ[k].bytes.length })))); }
  if (url.pathname === '/_db') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(DB)); }
  const b = cru.toString('utf8'); const tab = url.pathname.split('/').pop();
  fs.appendFileSync(process.argv[2], req.method + ' ' + decodeURIComponent(req.url) + (b ? ' BODY ' + b.slice(0, 400) : '') + '\n');
  const obj = String(req.headers.accept || '').includes('object+json');
  const send = (x, st) => { if (obj && Array.isArray(x)) { if (!x.length) { res.writeHead(406, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ code: 'PGRST116', message: 'no rows' })); } x = x[0]; }
    res.writeHead(st || 200, { 'Content-Type': 'application/json', 'Content-Range': '0-0/1' }); res.end(JSON.stringify(x)); };
  const erroCol = (c) => { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ code: '42703', message: 'column crm_demandas.' + c + ' does not exist' })); };
  if (tab === 'crm_sessoes') { const tok = (q.get('token') || '').replace('eq.', ''); const us = USERS[tok]; if (!us) return send([]);
    return send([{ expira_em: '2099-01-01T00:00:00Z', crm_usuarios: { ...us, tenant_id: T, ativo: true, acesso_financeiro: 'padrao', tenants: { ativo: true } } }]); }
  if (tab === 'tenants') return send([{ ativo: true, evolution_instance: 'inst1', modo_atendimento: 'completo', whatsapp_advogado: '82911110000', nome_escritorio: 'Mendes Advocacia' }]);
  if (tab === 'crm_push_subs' || tab === 'app_config' || tab === 'crm_vapid') return send([]);
  if (process.argv[3] === 'soluco' && tab === 'crm_demanda_eventos') { res.writeHead(503, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout' })); }
  if (!DB[tab]) return send([]);
  if (!MIGRADO && (tab === 'crm_demanda_eventos' || tab === 'crm_grupos_equipe')) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ code: '42P01', message: 'relation does not exist' })); }
  const sel = q.get('select') || '';
  if (SEM_ANEXO && tab === 'crm_comentarios' && (/\banexos\b/.test(sel) || b.includes('"anexos"'))) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ code: '42703', message: 'column crm_comentarios.anexos does not exist' })); }
  if (!MIGRADO && tab === 'crm_demandas') { const c = COLS_D3.find(c => sel.includes(c) || b.includes('"' + c + '"')); if (c) return erroCol(c); }
  const f = filtros(q);
  if (req.method === 'GET') { let rows = DB[tab].filter(r => passa(r, f)); if (sel.includes('leads(')) rows = rows.map(r => ({ ...r, leads: null })); const lim = +(q.get('limit') || 1000); return send(rows.slice(0, lim)); }
  if (req.method === 'POST') { let body = JSON.parse(b); const arr = Array.isArray(body) ? body : [body];
    const novos = arr.map(r => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), status: tab === 'crm_demandas' ? 'a_fazer' : undefined, ...(tab === 'crm_demandas' && MIGRADO ? { envolvidos: [], visibilidade: 'todos', criado_por_nome: '', feita_por_nome: '' } : {}), ...r }));
    DB[tab].push(...novos); return send(novos, 201); }
  if (req.method === 'PATCH') { const p = JSON.parse(b); const rows = DB[tab].filter(r => passa(r, f)); rows.forEach(r => Object.assign(r, p)); return send(rows); }
  if (req.method === 'DELETE') { const fora = DB[tab].filter(r => passa(r, f)); DB[tab] = DB[tab].filter(r => !passa(r, f)); return send(fora); }
  send([]);
}); }).listen(54321);
