// ============================================================
// Teste rápido da Júria no terminal — SEM WhatsApp/Evolution/Supabase.
// Usa o MESMO motor da produção (src/agent/llm.ts): respeita LLM_PROVIDER,
// GEMINI_API_KEY / ANTHROPIC_API_KEY do .env.
//
// Rode:  npm run chat
// Digite mensagens como se fosse o cliente. Ctrl+C para sair.
// ============================================================
import 'dotenv/config';
import * as readline from 'node:readline';
import { buildSystemPrompt } from '../agent/systemPrompt.js';
import { gerar } from '../agent/llm.js';
import type { Tenant } from '../db/types.js';

// Advogado "de mentira" só para o teste. Mude à vontade para simular cenários.
const tenantTeste: Tenant = {
  id: 'teste',
  ativo: true,
  nome_escritorio: 'Escritório Modelo',
  nome_advogado: 'Dr. Exemplo',
  nome_assistente: 'Júria',
  areas: ['previdenciário', 'trabalhista', 'família'],
  tom: 'cordial, profissional e acolhedor',
  instrucoes_customizadas: '',
  criterios_qualificacao: '',
  horario_atendimento: 'Segunda a sexta, das 9h às 18h',
  whatsapp_advogado: null,
  evolution_instance: 'teste',
};

const system = buildSystemPrompt(tenantTeste);
const historico: { role: 'user' | 'assistant'; content: string }[] = [];

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
// Permite teste de uma linha só:  echo "oi" | node dist/scripts/chat.js
let entradaFechada = false;
rl.on('close', () => { entradaFechada = true; });

console.log('\n💬 Chat de teste com a Júria (Ctrl+C para sair)');
console.log('   Escreva como se fosse um cliente chegando pelo WhatsApp.\n');

function pergunta(): void {
  rl.question('Você: ', async (texto) => {
    if (!texto.trim()) return pergunta();
    historico.push({ role: 'user', content: texto });
    try {
      const r = await gerar({ system, historico, usarFerramenta: true, maxTokens: 2048, rotulo: 'teste' });
      for (const f of r.fichas) console.log('\n   📋 [ficha do lead atualizada]', JSON.stringify(f));
      const reply = r.texto || '(sem resposta)';
      historico.push({ role: 'assistant', content: reply });
      console.log(`\nJúria: ${reply}`);
      console.log(`   [${r.provedor} · ${r.modelo} · ${r.chamadas} chamada(s) · entrada ${r.uso.entrada} (cache ${r.uso.cache}) · saída ${r.uso.saida} + raciocínio ${r.uso.raciocinio}]\n`);
    } catch (err) {
      console.error('\n❌ Erro ao chamar a IA:', err, '\n');
    }
    if (entradaFechada) process.exit(0);
    pergunta();
  });
}

pergunta();
