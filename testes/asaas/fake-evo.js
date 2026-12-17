// Evolution falsa: instâncias, QR, estado e o que o servidor mandaria pro WhatsApp
const http = require('http');
const inst = { inst1: 'open', inst2: 'open' }; const envios = []; let n = 0; const apagadas = []; const edicoes = []; let falhar = false;
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  const u = req.url; const j = (x, st) => { res.writeHead(st || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
  let m;
  if (u === '/_estado') return j({ inst, envios, apagadas, edicoes });
  if ((m = u.match(/^\/_falhar\/(0|1)$/))) { falhar = m[1] === '1'; return j({}); }
  if ((m = u.match(/^\/chat\/findMessages\/(.+)$/))) { const id = String((((JSON.parse(b || '{}').where || {}).key) || {}).id || ''); const e = envios.find(x => x.id === id && x.inst === m[1]); return j({ messages: { records: e ? [{ key: { id, fromMe: true, remoteJid: String(e.number).replace(/^55(\d{2})9(\d{8})$/, '55$1$2') + '@s.whatsapp.net' } }] : [] } }); }
  if ((m = u.match(/^\/chat\/deleteMessageForEveryone\/(.+)$/))) { if (falhar || req.method !== 'DELETE') return j({ error: 'falhou' }, 500); apagadas.push({ inst: m[1], ...JSON.parse(b) }); return j({ ok: true }); }
  if ((m = u.match(/^\/chat\/updateMessage\/(.+)$/))) { if (falhar) return j({ error: 'falhou' }, 500); edicoes.push({ inst: m[1], ...JSON.parse(b) }); return j({ ok: true }); }
  if ((m = u.match(/^\/_conectar\/(.+)$/))) { inst[m[1]] = 'open'; return j({}); }
  if ((m = u.match(/^\/_cair\/(.+)$/))) { inst[m[1]] = 'close'; return j({}); }
  if (u === '/instance/create') { const p = JSON.parse(b); if (inst[p.instanceName]) return j({ error: 'já existe' }, 403); inst[p.instanceName] = 'connecting'; inst['_wh_' + p.instanceName] = p.webhook && p.webhook.url; return j({ qrcode: { base64: 'data:image/png;base64,QUJD' } }); }
  if ((m = u.match(/^\/instance\/connect\/(.+)$/))) return inst[m[1]] ? j({ base64: 'data:image/png;base64,REVG' }) : j({ error: 'não existe' }, 404);
  if ((m = u.match(/^\/instance\/connectionState\/(.+)$/))) return inst[m[1]] ? j({ instance: { state: inst[m[1]] } }) : j({ error: 'não existe' }, 404);
  if ((m = u.match(/^\/instance\/logout\/(.+)$/))) { if (inst[m[1]]) inst[m[1]] = 'close'; return j({}); }
  if ((m = u.match(/^\/message\/sendText\/(.+)$/))) { const p = JSON.parse(b); if (inst[m[1]] !== 'open') return j({ error: 'desconectado' }, 400); const idNovo = 'WA' + (++n); envios.push({ inst: m[1], number: p.number, text: p.text, em: Date.now(), id: idNovo }); return j({ key: { id: idNovo } }); }
  if ((m = u.match(/^\/chat\/getBase64FromMediaMessage\/(.+)$/))) { const id = String(JSON.parse(b).message.key.id); if (id.startsWith('SEM')) return j({}); if (id.startsWith('IMG')) return j({ base64: 'QUJD', mimetype: 'image/jpeg' }); return j({ base64: 'T2dnUw==', mimetype: 'audio/ogg; codecs=opus' }); }
  j({ ok: true });
}); }).listen(54410);
