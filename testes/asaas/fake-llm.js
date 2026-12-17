// IA falsa (formato da API de mensagens): responde conforme o texto da última mensagem do contato
const http = require('http'); const reqs = [];
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  const j = (x) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
  if (req.url === '/_reqs') return j(reqs);
  const p = JSON.parse(b || '{}'); const ult = (p.messages || []).slice(-1)[0] || {};
  const ehRetorno = Array.isArray(ult.content) && ult.content.some(x => x.type === 'tool_result');
  const txt = typeof ult.content === 'string' ? ult.content : '';
  reqs.push({ system: JSON.stringify(p.system || ''), tools: p.tools || [], ult: txt || '[tool_result]' });
  const msg = (content, stop) => j({ id: 'msg_' + reqs.length, type: 'message', role: 'assistant', model: 'falso', content, stop_reason: stop, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } });
  if (ehRetorno) return msg([{ type: 'text', text: 'SEGUNDA CHAMADA' }], 'end_turn');
  const ficha = { type: 'tool_use', id: 'tu_' + reqs.length, name: 'registrar_lead', input: { ja_e_cliente: true, nome: 'Carlos', resumo_caso: 'Quer saber como está o processo dele' } };
  if (/DESOBEDECE/.test(txt)) return msg([{ type: 'text', text: 'Vou verificar o andamento pra você!' }, ficha], 'tool_use');
  if (/meu processo|novidade/i.test(txt)) return msg([ficha], 'tool_use');
  return msg([{ type: 'text', text: 'Olá! Sou a Júria 😊 Me conta rapidinho: o que está acontecendo?' }], 'end_turn');
}); }).listen(54600);
