// Evolution falsa: guarda o que o servidor mandaria pro WhatsApp
const http = require('http'); const fs = require('fs');
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  fs.appendFileSync(process.argv[2], req.method + ' ' + req.url + ' ' + b + '\n');
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(req.url.includes('/group/create') ? { id: '120363000000000001@g.us' } : req.url.includes('inviteCode') ? { inviteCode: 'ABC' } : { ok: true }));
}); }).listen(54400);
