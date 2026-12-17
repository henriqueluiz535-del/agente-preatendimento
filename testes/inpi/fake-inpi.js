// INPI de mentira: a página com a lista de revistas e os zips de marcas, montados na hora.
const http = require('http'); const zlib = require('zlib');
const revistas = new Map(); // numero -> { data: 'AAAA-MM-DD', blocos: ['<processo …>…</processo>'] }
let modo = 'normal'; // normal | cortar | lixo | fora | outra | corrompido
const pedidos = [];
function xml(numero, r) { const [a, m, d] = r.data.split('-'); let s = '<?xml version="1.0" encoding="UTF-8" ?>\n<revista numero="' + numero + '" data="' + d + '/' + m + '/' + a + '">\n';
  // enchimento: 150 processos de outros donos, como numa revista de verdade
  for (let i = 0; i < 150; i++) s += '  <processo numero="' + (900000000 + numero * 1000 + i) + '">\n    <despachos>\n      <despacho codigo="IPAS158" nome="Concessão de registro"/>\n    </despachos>\n    <titulares>\n      <titular nome-razao-social="EMPRESA ' + i + ' LTDA" pais="BR" uf="SP"/>\n    </titulares>\n    <procurador>Outro Escritório de Marcas</procurador>\n  </processo>\n';
  return s + r.blocos.map(b => '  ' + b + '\n').join('') + '</revista>\n'; }
function zipar(nome, conteudo, estraga) { const dados = Buffer.from(conteudo, 'utf8'); const comp = zlib.deflateRawSync(dados); const n = Buffer.from(nome); const crc = (zlib.crc32(dados) ^ (estraga ? 1 : 0)) >>> 0;
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(dados.length, 22); lh.writeUInt16LE(n.length, 26);
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(dados.length, 24); ch.writeUInt16LE(n.length, 28);
  const fim = Buffer.alloc(22); fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(1, 8); fim.writeUInt16LE(1, 10); fim.writeUInt32LE(46 + n.length, 12); fim.writeUInt32LE(30 + n.length + comp.length, 16);
  return Buffer.concat([lh, n, comp, ch, n, fim]); }
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  const p = new URL(req.url, 'http://x').pathname;
  const j = (x) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
  if (p === '/_publicar') { const x = JSON.parse(b); revistas.set(x.numero, { data: x.data, blocos: x.blocos || [] }); return j({}); }
  if (p === '/_modo') { modo = JSON.parse(b).modo || 'normal'; return j({}); }
  if (p === '/_estado') return j({ pedidos, revistas: [...revistas.keys()], modo });
  pedidos.push(p);
  if (modo === 'fora') { res.writeHead(503); return res.end('manutenção'); }
  if (p === '/rpi/') { const nums = [...revistas.keys()].sort((a, c) => c - a);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('<html><table>' + nums.map(n => "\n\t<tr class=\"warning\" >\n\t\t<td>" + n + "</td>\n\t\t<td>\n\t\t\t" + revistas.get(n).data + "\n\t\t</td>\n\t\t<td><a href='https://revistas.inpi.gov.br/pdf/Marcas" + n + "_I.pdf'> PDF 1 </a> <a href='https://revistas.inpi.gov.br/txt/RM" + n + ".zip'>XML</a></td>\n\t</tr>").join('') + '</table></html>'); }
  const m = p.match(/^\/txt\/RM(\d+)\.zip$/); const r = m && revistas.get(+m[1]);
  if (!r) { res.writeHead(404); return res.end('não achei'); }
  if (modo === 'lixo') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>Estamos em manutenção, volte mais tarde. '.repeat(20) + '</html>'); }
  const numero = modo === 'outra' ? +m[1] - 1 : +m[1];
  const z = zipar('RM' + numero + '.xml', xml(numero, r), modo === 'corrompido');
  if (modo === 'cortar') { res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': z.length }); res.write(z.subarray(0, Math.floor(z.length / 2))); return setTimeout(() => res.socket.destroy(), 30); }
  res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': z.length }); res.end(z);
}); }).listen(54710);
