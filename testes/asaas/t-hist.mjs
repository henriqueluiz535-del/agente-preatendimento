// A Júria não pode ler mensagens do número de cobrança (e nada quebra antes do SQL novo)
const REPO = process.env.REPO_DIR || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
process.env.ADMIN_API_KEY='adminkey-de-teste-0123456789'; process.env.SUPABASE_URL='http://127.0.0.1:54331'; process.env.SUPABASE_SERVICE_ROLE_KEY='srk'; process.env.EVOLUTION_API_URL='http://127.0.0.1:54410'; process.env.EVOLUTION_API_KEY='e'; process.env.ANTHROPIC_API_KEY='x';
const R = await import(REPO + '/dist/db/repositories.js');
const C = 'bbbbbbbb-0000-4000-8000-000000000001'; let f = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) f++; };
await R.addMessage(C, 'user', 'Quero falar do meu processo'); await new Promise(r => setTimeout(r, 15));
await R.addMessage(C, 'assistant', 'Claro, me conte.'); await new Promise(r => setTimeout(r, 15));
await R.addMessage(C, 'advogado', 'Lembrete: sua parcela vence amanhã', 'agendada', { canal: 'avisos' }); await new Promise(r => setTimeout(r, 15));
await R.addMessage(C, 'user', 'Já paguei', null, { canal: 'avisos' });
const rec = await R.getRecentMessages(C); const ult = await R.getLastMessage(C);
if (process.argv[2] === 'pendente') { ok(rec.length === 4 && ult.content === 'Já paguei', 'sem o SQL novo: histórico continua funcionando como antes (4 mensagens)'); }
else { ok(rec.length === 2 && !rec.some(m => /parcela|paguei/.test(m.content)), 'a Júria não recebe no histórico nada do número de cobrança'); ok(ult.role === 'assistant' && ult.content === 'Claro, me conte.', 'a "última mensagem" do atendimento ignora a cobrança (follow-up e #atender seguem certos)'); }
process.exit(f ? 1 : 0);
