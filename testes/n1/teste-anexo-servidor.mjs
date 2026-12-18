// Anexo em comentário de demanda: servidor de verdade + banco e Storage de mentira (suba com subir-dem.sh migrado|semanexo)
const B = 'http://localhost:3999/api/crm', PG = 'http://127.0.0.1:54321';
const T = '9d5c0c0e-0000-4000-8000-000000000001';
const ID = { fran: 'aaaaaaaa-0000-4000-8000-00000000000f', joao: 'aaaaaaaa-0000-4000-8000-00000000000a', fabia: 'aaaaaaaa-0000-4000-8000-00000000000b', leo: 'aaaaaaaa-0000-4000-8000-00000000000c' };
const modo = process.argv[2] || 'migrado';
let falhas = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); if (!c) falhas++; };
const call = async (quem, metodo, rota, corpo) => { const r = await fetch(B + rota, { method: metodo, headers: { ...(quem ? { Authorization: 'Bearer ' + quem } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); let j = null; try { j = await r.json() } catch {} return { st: r.status, j: j || {} }; };
const storage = async () => (await fetch(PG + '/_storage')).json();
const b64 = (s) => Buffer.from(s, 'latin1').toString('base64');
const PDF = '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF procuração assinada', PNG = '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR' + 'x'.repeat(40), DOCX = 'PK\x03\x04' + 'y'.repeat(60);
const MPDF = 'application/pdf', MPNG = 'image/png', MDOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
let r;
r = await call('fran', 'POST', '/demandas', { titulo: 'Juntar procuração — Saulo', envolvidos: [ID.joao], visibilidade: 'envolvidos' }); const D = r.j.demanda.id;

if (modo !== 'migrado') {
  r = await call('joao', 'GET', '/demandas/' + D + '/historico'); ok(r.st === 200 && r.j.anexos === false, 'antes do SQL: o histórico abre e diz que o anexo ainda não está disponível', r.j.anexos);
  r = await call('joao', 'POST', '/comentarios', { demanda_id: D, texto: 'segue', anexos: [{ nome: 'p.pdf', mime: MPDF, b64: b64(PDF) }] }); ok(r.st === 409 && /preparado/.test(r.j.error) && (await storage()).length === 0, 'antes do SQL: anexar responde 409 e nenhum arquivo é guardado', r);
  r = await call('joao', 'POST', '/comentarios', { demanda_id: D, texto: 'comentário comum' }); ok(r.st === 200, 'antes do SQL: comentar sem anexo continua funcionando', r);
  r = await call('joao', 'DELETE', '/comentarios/' + r.j.comentario.id); ok(r.st === 200, 'antes do SQL: apagar comentário continua funcionando', r);
  r = await call('fran', 'DELETE', '/demandas/' + D); ok(r.st === 200, 'antes do SQL: excluir a demanda continua funcionando', r);
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK (' + modo + ')'); process.exit(falhas ? 1 : 0);
}

r = await call('joao', 'GET', '/demandas/' + D + '/historico'); ok(r.st === 200 && r.j.anexos === true, 'o histórico diz que o anexo está disponível');
// ---------- enviar ----------
r = await call('joao', 'POST', '/comentarios', { demanda_id: D, texto: 'Segue a procuração', anexos: [{ nome: 'Procuração Saulo.pdf', mime: MPDF, b64: b64(PDF) }] });
const C1 = r.j.comentario; let st = await storage();
ok(r.st === 200 && C1.anexos.length === 1 && C1.anexos[0].nome === 'Procuração Saulo.pdf' && C1.anexos[0].mime === MPDF && C1.anexos[0].tamanho === PDF.length && C1.anexos[0].path.startsWith(T + '/demandas/' + D + '/') && C1.anexos[0].path.endsWith('.pdf') && C1.texto === 'Segue a procuração', 'comentário com PDF: grava nome, tipo, tamanho e o caminho embaixo do escritório e da demanda', C1);
ok(st.length === 1 && st[0].path === C1.anexos[0].path && st[0].tipo === MPDF && st[0].tamanho === PDF.length, 'o arquivo foi pro Storage com o tipo certo', st);
r = await call('joao', 'POST', '/comentarios', { demanda_id: D, anexos: [{ nome: 'print.png', mime: MPNG, b64: b64(PNG) }, { nome: 'minuta.docx', mime: MDOCX, b64: b64(DOCX) }] });
const C2 = r.j.comentario; ok(r.st === 200 && C2.anexos.length === 2 && C2.texto === 'Anexo: print.png, minuta.docx' && (await storage()).length === 3, 'sem texto, só arquivos (imagem e Word): o comentário vira "Anexo: …"', C2);
r = await call('joao', 'GET', '/demandas/' + D + '/historico'); ok(r.j.comentarios.find(c => c.id === C1.id).anexos.length === 1, 'o histórico devolve os anexos de cada comentário');
// ---------- baixar ----------
let f = await fetch(B + '/comentarios/' + C1.id + '/anexo/0', { headers: { Authorization: 'Bearer joao' } }); let corpo = Buffer.from(await f.arrayBuffer());
ok(f.status === 200 && f.headers.get('content-type') === MPDF && /^attachment;/.test(f.headers.get('content-disposition')) && f.headers.get('x-content-type-options') === 'nosniff' && corpo.toString('latin1') === PDF, 'quem está na demanda baixa: mesmo conteúdo, como download, sem o navegador adivinhar o tipo', [f.status, f.headers.get('content-disposition')]);
ok(/filename\*=UTF-8''Procura%C3%A7%C3%A3o%20Saulo\.pdf/.test(f.headers.get('content-disposition')), 'o download sai com o nome original (com acento)', f.headers.get('content-disposition'));
f = await fetch(B + '/comentarios/' + C1.id + '/anexo/0', { headers: { Authorization: 'Bearer fran' } }); ok(f.status === 200, 'o administrador baixa');
f = await fetch(B + '/comentarios/' + C1.id + '/anexo/0', { headers: { Authorization: 'Bearer leo' } }); ok(f.status === 404, 'quem não vê a demanda não baixa (404)');
f = await fetch(B + '/comentarios/' + C1.id + '/anexo/0'); ok(f.status === 401, 'sem login não baixa (401)');
f = await fetch(B + '/comentarios/' + C1.id + '/anexo/1', { headers: { Authorization: 'Bearer joao' } }); ok(f.status === 404, 'posição que não existe: 404');
f = await fetch(B + '/comentarios/' + C1.id + '/anexo/7', { headers: { Authorization: 'Bearer joao' } }); ok(f.status === 400, 'posição inválida: 400');
f = await fetch(B + '/comentarios/' + encodeURIComponent('../x') + '/anexo/0', { headers: { Authorization: 'Bearer joao' } }); ok(f.status === 400 || f.status === 404, 'id torto: recusa');
f = await fetch(B + '/anexo?path=' + encodeURIComponent(C1.anexos[0].path), { headers: { Authorization: 'Bearer joao' } }); ok(f.status === 400, 'a rota genérica de anexos não entrega arquivo de demanda (nem pra quem é do escritório)');
f = await fetch(B + '/anexo?path=' + encodeURIComponent(C1.anexos[0].path), { headers: { Authorization: 'Bearer leo' } }); ok(f.status === 400, 'nem pra quem está fora da demanda');
// ---------- o que é recusado ----------
const n0 = (await storage()).length;
const tenta = async (corpo, nome, cod) => { r = await call('joao', 'POST', '/comentarios', corpo); ok(r.st === (cod || 400), 'recusa: ' + nome, r); };
await tenta({ demanda_id: D, texto: 'x', anexos: [{ nome: 'pagina.html', mime: 'text/html', b64: b64('<html><script>alert(1)</script>') }] }, 'tipo que não é PDF, imagem, Word nem Excel');
await tenta({ demanda_id: D, texto: 'x', anexos: [{ nome: 'falso.pdf', mime: MPDF, b64: b64('<html><script>alert(1)</script>') }] }, 'diz que é PDF, mas o conteúdo não é');
await tenta({ demanda_id: D, texto: 'x', anexos: [{ nome: 'svg.png', mime: 'image/svg+xml', b64: b64('<svg onload=alert(1)>') }] }, 'SVG (pode levar script)');
await tenta({ demanda_id: D, texto: 'x', anexos: [{ nome: 'a.pdf', mime: MPDF, b64: b64(PDF) + '!!' }] }, 'base64 com caractere estranho');
await tenta({ demanda_id: D, texto: 'x', anexos: [{ nome: 'a.pdf', mime: MPDF, b64: '' }] }, 'arquivo vazio');
await tenta({ demanda_id: D, texto: 'x', anexos: [1, 2, 3, 4].map(i => ({ nome: i + '.pdf', mime: MPDF, b64: b64(PDF) })) }, 'mais de 3 arquivos');
await tenta({ demanda_id: D, texto: 'x', anexos: [{ nome: 'grande.pdf', mime: MPDF, b64: b64(PDF) + 'A'.repeat(11_200_000) }] }, 'arquivo maior que 8 MB');
await tenta({ lead_id: 'cccccccc-0000-4000-8000-000000000001', texto: 'x', anexos: [{ nome: 'a.pdf', mime: MPDF, b64: b64(PDF) }] }, 'anexo em comentário de lead (só vale em demanda)');
r = await call('leo', 'POST', '/comentarios', { demanda_id: D, texto: 'x', anexos: [{ nome: 'a.pdf', mime: MPDF, b64: b64(PDF) }] }); ok(r.st === 404, 'quem não vê a demanda não anexa (404)', r);
ok((await storage()).length === n0, 'nenhuma tentativa recusada deixou arquivo no Storage');
// nome de arquivo malicioso não vira caminho nem HTML
r = await call('joao', 'POST', '/comentarios', { demanda_id: D, texto: 'nome torto', anexos: [{ nome: '../../etc/passwd<script>"x".pdf', mime: MPDF, b64: b64(PDF) }] });
const C3 = r.j.comentario; ok(r.st === 200 && !/[\\/<>"]/.test(C3.anexos[0].nome) && !C3.anexos[0].path.includes('passwd') && !C3.anexos[0].path.includes('..'), 'nome de arquivo com barras e sinais: é limpo, e nunca entra no caminho', C3.anexos[0]);
// extensão escolhida por quem envia não manda: o nome sempre termina com o tipo que o servidor conferiu
r = await call('joao', 'POST', '/comentarios', { demanda_id: D, texto: 'disfarçado', anexos: [{ nome: 'Procuracao.pdf.html', mime: MPDF, b64: b64(PDF) }, { nome: 'fatura\u202Efdp.bat', mime: MPDF, b64: b64(PDF) }, { nome: 'foto.JPEG', mime: 'image/jpeg', b64: b64('\xff\xd8\xff\xe0' + 'j'.repeat(30)) }] });
const C4 = r.j.comentario; ok(r.st === 200 && C4.anexos[0].nome === 'Procuracao.pdf.html.pdf' && C4.anexos[1].nome.endsWith('.pdf') && !/\u202e/i.test(C4.anexos[1].nome) && C4.anexos[2].nome === 'foto.JPEG', 'nome "x.pdf.html" vira "x.pdf.html.pdf", o marcador que inverte o texto é tirado, e .JPEG de imagem fica como está', C4 && C4.anexos.map(a => a.nome));
f = await fetch(B + '/comentarios/' + C4.id + '/anexo/0', { headers: { Authorization: 'Bearer joao' } }); ok(/Procuracao\.pdf\.html\.pdf$/.test(f.headers.get('content-disposition')), 'e o download sai com esse nome', f.headers.get('content-disposition'));
await call('joao', 'DELETE', '/comentarios/' + C4.id);
// ---------- apagar ----------
r = await call('fabia', 'DELETE', '/comentarios/' + C1.id); ok(r.st === 403 || r.st === 404, 'quem não escreveu (e não é admin) não apaga', r);
ok((await storage()).some(a => a.path === C1.anexos[0].path), 'o arquivo continua lá');
r = await call('joao', 'DELETE', '/comentarios/' + C1.id); st = await storage();
ok(r.st === 200 && !st.some(a => a.path === C1.anexos[0].path) && st.length === 3, 'apagar o comentário apaga o arquivo dele (e só o dele)', st.map(a => a.path));
f = await fetch(B + '/comentarios/' + C1.id + '/anexo/0', { headers: { Authorization: 'Bearer joao' } }); ok(f.status === 404, 'depois de apagado, o download responde 404');
r = await call('fran', 'DELETE', '/demandas/' + D); ok(r.st === 200 && (await storage()).length === 0, 'excluir a demanda leva embora os arquivos dos comentários dela', await storage());
r = await fetch('http://localhost:3999/health'); ok(r.status === 200, 'servidor no ar no fim');
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
