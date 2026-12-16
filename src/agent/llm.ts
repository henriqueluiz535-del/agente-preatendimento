// ============================================================
// Motor de IA da Júria — escolhe o provedor (Gemini ou Claude).
//
// LLM_PROVIDER=gemini     → Gemini (padrão de custo baixo)
// LLM_PROVIDER=anthropic  → Claude (como era antes)
//
// Rede de segurança: se o provedor principal falhar (erro, bloqueio ou
// resposta vazia) e houver chave do outro configurada, a mesma conversa é
// refeita no outro provedor. O lead nunca fica sem resposta por causa disso.
//
// Economia: quando a IA já respondeu com texto E chamou registrar_lead na
// mesma resposta, NÃO fazemos uma segunda chamada só para "confirmar" a
// ferramenta — a ficha é salva e o turno termina.
// ============================================================
import Anthropic from '@anthropic-ai/sdk';
import {
  GoogleGenAI,
  HarmBlockThreshold,
  HarmCategory,
  ThinkingLevel,
  type Content,
  type Part,
} from '@google/genai';
import { config } from '../config.js';
import { registrarUso } from '../core/auditoria.js';
import { logger } from '../logger.js';
import { registrarLeadTool, type RegistrarLeadInput } from './tools.js';

export type Provedor = 'gemini' | 'anthropic';

export interface ChamadaIA {
  system: string;
  historico: { role: 'user' | 'assistant'; content: string }[];
  /** false = follow-up: a IA só escreve texto, não preenche ficha. */
  usarFerramenta: boolean;
  maxTokens: number;
  /** Rótulo para o log (ex: nome da instância). */
  rotulo?: string;
  /** Para a auditoria de custo (tabela uso_ia). */
  auditoria?: { tipo: 'resposta' | 'followup'; tenantId?: string; conversaId?: string };
}

export interface RespostaIA {
  texto: string;
  fichas: RegistrarLeadInput[];
  provedor: Provedor;
  modelo: string;
  chamadas: number;
  uso: { entrada: number; cache: number; saida: number; raciocinio: number };
}

const MAX_VOLTAS = 4;

let _anthropic: Anthropic | null = null;
let _gemini: GoogleGenAI | null = null;
function anthropic(): Anthropic {
  if (!_anthropic) _anthropic = new Anthropic({ apiKey: config.anthropic.apiKey, timeout: 45_000, maxRetries: 1 });
  return _anthropic;
}
function gemini(): GoogleGenAI {
  if (!_gemini) // Teto de 30s: se o Gemini travar, o lead não fica esperando — cai no reserva.
    _gemini = new GoogleGenAI({ apiKey: config.gemini.apiKey, httpOptions: { timeout: 30_000 } });
  return _gemini;
}

function temChave(p: Provedor): boolean {
  return p === 'gemini' ? !!config.gemini.apiKey : !!config.anthropic.apiKey;
}

export async function gerar(chamada: ChamadaIA): Promise<RespostaIA> {
  const principal = config.llm.provider;
  const reserva: Provedor = principal === 'gemini' ? 'anthropic' : 'gemini';

  try {
    const r = await rodar(principal, chamada);
    if (r.texto || !chamada.usarFerramenta) return auditar(chamada, r, false);
    // Silêncio de propósito: a IA sinalizou que a pessoa já é cliente — não é resposta vazia.
    if (r.fichas.some((f) => f.ja_e_cliente === true)) return auditar(chamada, r, false);
    throw new Error('Resposta vazia do provedor principal');
  } catch (err) {
    if (!config.llm.fallback || !temChave(reserva)) throw err;
    logger.warn(
      { err: String(err), principal, reserva, rotulo: chamada.rotulo },
      'IA principal falhou — refazendo no provedor reserva',
    );
    return auditar(chamada, await rodar(reserva, chamada), true);
  }
}

function auditar(c: ChamadaIA, r: RespostaIA, reserva: boolean): RespostaIA {
  if (c.auditoria) {
    registrarUso({
      tipo: c.auditoria.tipo,
      tenant_id: c.auditoria.tenantId ?? null,
      conversa_id: c.auditoria.conversaId ?? null,
      instancia: c.rotulo ?? null,
      provedor: r.provedor,
      modelo: r.modelo,
      chamadas: r.chamadas,
      ...r.uso,
      reserva,
    });
  }
  return r;
}

function rodar(p: Provedor, c: ChamadaIA): Promise<RespostaIA> {
  if (p === 'anthropic') return rodarAnthropic(c);
  // Modo JSON: mensagem + ficha numa chamada só (metade do custo).
  return c.usarFerramenta && config.gemini.modo === 'json' ? rodarGeminiJson(c) : rodarGemini(c);
}

// ---------------------------------------------------------------- Gemini

const SEGURANCA = [
  // Triagem jurídica fala de crime, violência doméstica, acidentes, abuso…
  // O filtro padrão bloquearia relatos legítimos de vítimas. Só barra o grave.
  HarmCategory.HARM_CATEGORY_HARASSMENT,
  HarmCategory.HARM_CATEGORY_HATE_SPEECH,
  HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
  HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
].map((category) => ({ category, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH }));

const NIVEL_RACIOCINIO: Record<string, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

/** Gemini exige alternância user/model começando por user. */
function paraGemini(historico: ChamadaIA['historico']): Content[] {
  const out: Content[] = [];
  for (const m of historico) {
    const role = m.role === 'assistant' ? 'model' : 'user';
    const texto = m.content?.trim();
    if (!texto) continue;
    const ultimo = out[out.length - 1];
    if (ultimo && ultimo.role === role) {
      ultimo.parts!.push({ text: texto });
    } else {
      out.push({ role, parts: [{ text: texto }] });
    }
  }
  if (out.length === 0 || out[0].role !== 'user') {
    out.unshift({ role: 'user', parts: [{ text: '(início da conversa)' }] });
  }
  return out;
}

async function rodarGemini(c: ChamadaIA): Promise<RespostaIA> {
  const modelo = config.gemini.model;
  const contents = paraGemini(c.historico);
  const textos: string[] = [];
  const fichas: RegistrarLeadInput[] = [];
  const uso = { entrada: 0, cache: 0, saida: 0, raciocinio: 0 };
  let chamadas = 0;

  for (let i = 0; i < MAX_VOLTAS; i++) {
    chamadas++;
    const response = await gemini().models.generateContent({
      model: modelo,
      contents,
      config: {
        systemInstruction: c.system,
        maxOutputTokens: c.maxTokens,
        safetySettings: SEGURANCA,
        thinkingConfig: { thinkingLevel: NIVEL_RACIOCINIO[config.gemini.thinking] ?? ThinkingLevel.LOW },
        ...(c.usarFerramenta
          ? {
              tools: [
                {
                  functionDeclarations: [
                    {
                      name: registrarLeadTool.name,
                      description: registrarLeadTool.description,
                      parametersJsonSchema: registrarLeadTool.input_schema,
                    },
                  ],
                },
              ],
            }
          : {}),
      },
    });

    const u = response.usageMetadata;
    uso.entrada += u?.promptTokenCount ?? 0;
    uso.cache += u?.cachedContentTokenCount ?? 0;
    uso.saida += u?.candidatesTokenCount ?? 0;
    uso.raciocinio += u?.thoughtsTokenCount ?? 0;

    const candidato = response.candidates?.[0];
    if (!candidato?.content?.parts?.length) {
      const motivo = candidato?.finishReason ?? response.promptFeedback?.blockReason ?? 'desconhecido';
      throw new Error(`Gemini sem conteúdo (motivo: ${motivo})`);
    }

    let textoNestaVolta = false;
    const respostasFerramenta: Part[] = [];
    for (const part of candidato.content.parts) {
      if (part.thought) continue; // raciocínio interno nunca vai para o cliente
      if (part.text?.trim()) {
        textos.push(part.text.trim());
        textoNestaVolta = true;
      } else if (part.functionCall?.name === registrarLeadTool.name) {
        fichas.push((part.functionCall.args ?? {}) as RegistrarLeadInput);
        respostasFerramenta.push({
          functionResponse: {
            id: part.functionCall.id,
            name: part.functionCall.name,
            response: { resultado: 'Ficha do lead atualizada com sucesso.' },
          },
        });
      }
    }

    // Já tem texto para o cliente (ou não pediu ferramenta): fim do turno.
    if (textoNestaVolta || respostasFerramenta.length === 0) break;
    // Sinalizou que a pessoa já é cliente: não há texto a pedir (a Júria fica em silêncio).
    if (fichas.some((f) => f.ja_e_cliente === true)) break;

    // Só chamou a ferramenta, sem texto: devolve o resultado e pede a resposta.
    contents.push(candidato.content); // mantém as assinaturas de raciocínio
    contents.push({ role: 'user', parts: respostasFerramenta });
  }

  return { texto: textos.join('\n\n').trim(), fichas, provedor: 'gemini', modelo, chamadas, uso };
}

// ------------------------------------------------- Gemini — uma chamada só
// Em vez da ferramenta registrar_lead (que o Gemini costuma chamar SEM texto,
// obrigando uma 2ª chamada), pedimos um JSON fixo: { mensagem, ficha }.

const FORMATO_JSON = `

# Formato da sua resposta (OBRIGATÓRIO)
Responda SEMPRE com um JSON com dois campos:
- "mensagem": o texto que vai para o cliente no WhatsApp (seguindo todas as regras acima).
- "ficha": os dados da triagem que você sabe ATÉ AGORA (preencha só o que souber; omita o resto).
EXCEÇÃO: se a pessoa já é cliente do escritório e só quer notícia do caso (ver "Quem JÁ É cliente do escritório"), devolva "mensagem": "" e, na "ficha", "ja_e_cliente": true.
REGRA DO ENCAMINHAMENTO: se na "mensagem" você disser que vai avisar, passar ou encaminhar o caso para o(a) advogado(a), "pronto_para_encaminhar" DEVE ser true nessa mesma resposta. Em risco iminente (ameaça, violência, emergência), marque true imediatamente.`;

const ESQUEMA_RESPOSTA = {
  type: 'object',
  properties: {
    mensagem: { type: 'string' },
    ficha: registrarLeadTool.input_schema,
  },
  required: ['mensagem'],
};

async function rodarGeminiJson(c: ChamadaIA): Promise<RespostaIA> {
  const modelo = config.gemini.model;
  const system = c.system.replaceAll('registrar_lead', 'ficha') + FORMATO_JSON;
  const response = await gemini().models.generateContent({
    model: modelo,
    contents: paraGemini(c.historico),
    config: {
      systemInstruction: system,
      maxOutputTokens: c.maxTokens,
      safetySettings: SEGURANCA,
      thinkingConfig: { thinkingLevel: NIVEL_RACIOCINIO[config.gemini.thinking] ?? ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseJsonSchema: ESQUEMA_RESPOSTA,
    },
  });
  const u = response.usageMetadata;
  const uso = {
    entrada: u?.promptTokenCount ?? 0,
    cache: u?.cachedContentTokenCount ?? 0,
    saida: u?.candidatesTokenCount ?? 0,
    raciocinio: u?.thoughtsTokenCount ?? 0,
  };
  const candidato = response.candidates?.[0];
  const bruto = (candidato?.content?.parts ?? [])
    .filter((p) => !p.thought && p.text)
    .map((p) => p.text)
    .join('');
  if (!bruto.trim()) {
    const motivo = candidato?.finishReason ?? response.promptFeedback?.blockReason ?? 'desconhecido';
    throw new Error(`Gemini sem conteúdo (motivo: ${motivo})`);
  }
  let obj: { mensagem?: unknown; ficha?: unknown };
  try {
    obj = JSON.parse(bruto);
  } catch {
    throw new Error(`Gemini devolveu JSON inválido: ${bruto.slice(0, 200)}`);
  }
  const texto = typeof obj.mensagem === 'string' ? obj.mensagem.trim() : '';
  const ficha = obj.ficha && typeof obj.ficha === 'object' ? (obj.ficha as RegistrarLeadInput) : null;
  return { texto, fichas: ficha ? [ficha] : [], provedor: 'gemini', modelo, chamadas: 1, uso };
}

// ---------------------------------------------------------------- Claude

async function rodarAnthropic(c: ChamadaIA): Promise<RespostaIA> {
  const modelo = config.anthropic.model;
  const messages: Anthropic.MessageParam[] = c.historico.map((m) => ({ role: m.role, content: m.content }));
  const textos: string[] = [];
  const fichas: RegistrarLeadInput[] = [];
  const uso = { entrada: 0, cache: 0, saida: 0, raciocinio: 0 };
  let chamadas = 0;

  for (let i = 0; i < MAX_VOLTAS; i++) {
    chamadas++;
    const response = await anthropic().messages.create({
      model: modelo,
      max_tokens: c.maxTokens,
      // Mesmo prefixo (ferramentas + system) em toda chamada do tenant → cache.
      system: [{ type: 'text', text: c.system, cache_control: { type: 'ephemeral' } }],
      tools: [registrarLeadTool],
      messages,
    });
    uso.entrada += response.usage.input_tokens;
    uso.cache += response.usage.cache_read_input_tokens ?? 0;
    uso.saida += response.usage.output_tokens;

    let textoNestaVolta = false;
    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type === 'text') {
        if (block.text.trim()) {
          textos.push(block.text.trim());
          textoNestaVolta = true;
        }
      } else if (block.type === 'tool_use' && block.name === registrarLeadTool.name) {
        fichas.push(block.input as RegistrarLeadInput);
        toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: 'Ficha do lead atualizada com sucesso.' });
      }
    }

    if (response.stop_reason !== 'tool_use' || textoNestaVolta) break;
    // Sinalizou que a pessoa já é cliente: não há texto a pedir (a Júria fica em silêncio).
    if (fichas.some((f) => f.ja_e_cliente === true)) break;
    messages.push({ role: 'assistant', content: response.content });
    messages.push({ role: 'user', content: toolResults });
  }

  return { texto: textos.join('\n\n').trim(), fichas, provedor: 'anthropic', modelo, chamadas, uso };
}
