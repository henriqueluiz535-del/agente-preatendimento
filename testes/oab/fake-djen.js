// Diário (DJEN) de mentira pro teste das OABs adicionais. Porta 54810.
// GET /api?numeroOab=&ufOab=&dataDisponibilizacaoInicio=&dataDisponibilizacaoFim=&pagina=  →  { items: [...] }
// POST /_publicar { id, data, oabs:["11111/AL"], processo, tribunal, texto }   ·   POST /_falha { oabs:[...] }   ·   POST /_lento { ms }   ·   GET /_estado
const http = require('http');
const PUBS = []; let FALHA = []; let LENTO = 0; const pedidos = [];
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  const url = new URL(req.url, 'http://x'); const j = (x, st) => { res.writeHead(st || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
  if (url.pathname === '/_publicar') { PUBS.push(JSON.parse(b)); return j({}); }
  if (url.pathname === '/_falha') { FALHA = JSON.parse(b).oabs || []; return j({}); }
  if (url.pathname === '/_lento') { LENTO = JSON.parse(b).ms || 0; return j({}); }
  if (url.pathname === '/_estado') return j({ pedidos, pubs: PUBS.length });
  const q = url.searchParams; const ref = q.get('numeroOab') + '/' + q.get('ufOab');
  pedidos.push(ref + ' ' + q.get('dataDisponibilizacaoInicio') + '..' + q.get('dataDisponibilizacaoFim'));
  if (FALHA.includes(ref)) return j({ erro: 'fora do ar' }, 500);
  const de = q.get('dataDisponibilizacaoInicio'), ate = q.get('dataDisponibilizacaoFim'); const pag = +(q.get('pagina') || 1);
  const todos = PUBS.filter(p => p.oabs.includes(ref) && p.data >= de && p.data <= ate);
  const resp = () => j({ items: todos.slice((pag - 1) * 100, pag * 100).map(p => ({ id: p.id, data_disponibilizacao: p.data, siglaTribunal: p.tribunal || 'TJAL', nomeOrgao: '1ª Vara Cível', numeroprocessocommascara: p.processo, tipoComunicacao: 'Intimação', texto: p.texto || 'Fica intimado.', link: 'https://exemplo.jus.br/' + p.id })) });
  LENTO ? setTimeout(resp, LENTO) : resp();
}); }).listen(54810);
