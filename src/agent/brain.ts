import { logger } from '../logger.js';
import type { Tenant } from '../db/types.js';
import { buildSystemPrompt } from './systemPrompt.js';
import type { RegistrarLeadInput } from './tools.js';
import { gerar } from './llm.js';

export interface BrainResult {
  reply: string;
  lead: RegistrarLeadInput;         // acúmulo de tudo que a IA extraiu neste turno
  prontoParaEncaminhar: boolean;
  /** A pessoa já é cliente do escritório e só quer notícia do caso: a Júria NÃO responde. */
  jaECliente: boolean;
}

/**
 * Processa o histórico da conversa e devolve a resposta da IA + dados extraídos.
 * Roda o loop de tool use: a IA pode chamar "registrar_lead" antes de responder.
 */
export async function pensar(
  tenant: Tenant,
  history: { role: 'user' | 'assistant'; content: string }[],
  conversaId?: string,
): Promise<BrainResult> {
  const system = buildSystemPrompt(tenant);

  const r = await gerar({
    system,
    historico: history,
    usarFerramenta: true,
    maxTokens: 2048,
    rotulo: tenant.evolution_instance,
    auditoria: { tipo: 'resposta', tenantId: tenant.id, conversaId },
  });

  const leadAcc: RegistrarLeadInput = {};
  let prontoParaEncaminhar = false;
  let jaECliente = false;
  for (const ficha of r.fichas) {
    Object.assign(leadAcc, sanitizar(ficha));
    if (ficha.pronto_para_encaminhar) prontoParaEncaminhar = true;
    if (ficha.ja_e_cliente === true) jaECliente = true;
  }
  delete leadAcc.ja_e_cliente; // é um sinal do turno, não um dado da ficha

  // Rede de segurança: caso URGENTE com relato já registrado sempre avisa o
  // advogado, mesmo que a IA esqueça de marcar pronto_para_encaminhar.
  if (leadAcc.urgencia === 'alta' && leadAcc.resumo_caso) prontoParaEncaminhar = true;

  const reply = r.texto || 'Obrigado pela mensagem! Já registrei aqui e em breve retornamos. 🙏';

  logger.info(
    {
      tenant: tenant.evolution_instance,
      lead: leadAcc,
      prontoParaEncaminhar,
      jaECliente,
      ia: r.provedor,
      modelo: r.modelo,
      chamadas: r.chamadas,
      tokens_entrada: r.uso.entrada,
      tokens_cache: r.uso.cache,
      tokens_saida: r.uso.saida,
      tokens_raciocinio: r.uso.raciocinio,
    },
    'Resposta da IA gerada',
  );
  return { reply, lead: leadAcc, prontoParaEncaminhar, jaECliente };
}

// Remove campos vazios/undefined para não sobrescrever dados já salvos com nulo.
function sanitizar(input: RegistrarLeadInput): RegistrarLeadInput {
  const out: RegistrarLeadInput = {};
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined && v !== null && v !== '') {
      (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
}
