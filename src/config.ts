import 'dotenv/config';

// Remove caracteres não-ASCII/invisíveis (ex: "•", aspas curvas, espaços
// zero-width) que às vezes entram via copy-paste e quebram cabeçalhos HTTP.
// Todos os nossos valores de config são ASCII, então isso é seguro.
function sanitize(value: string): string {
  return value.replace(/[^\x20-\x7E]/g, '').trim();
}

function required(name: string): string {
  const value = process.env[name];
  if (!value || !sanitize(value)) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  }
  return sanitize(value);
}

function optional(name: string, fallback: string): string {
  return sanitize(process.env[name] ?? '') || fallback;
}

export const config = {
  port: Number(process.env.PORT ?? 8080),
  adminApiKey: required('ADMIN_API_KEY'),
  // Auditoria de custo: chave SÓ-LEITURA, aceita apenas em GET /admin/auditoria.
  auditoria: {
    apiKey: optional('AUDITORIA_API_KEY', ''),
    cotacaoDolar: Number(optional('COTACAO_DOLAR', '5.5')),
  },

  // Qual IA responde os leads. 'gemini' (custo baixo) ou 'anthropic' (Claude).
  // Voltar para o Claude = trocar LLM_PROVIDER no .env e reiniciar. Sem deploy.
  llm: {
    provider: (optional('LLM_PROVIDER', 'anthropic') === 'gemini' ? 'gemini' : 'anthropic') as
      | 'gemini'
      | 'anthropic',
    // Se a IA principal falhar, refaz no outro provedor (se houver chave).
    fallback: optional('LLM_FALLBACK', 'true') !== 'false',
  },

  anthropic: {
    apiKey: sanitize(process.env.ANTHROPIC_API_KEY ?? ''),
    model: optional('ANTHROPIC_MODEL', 'claude-haiku-4-5'),
  },

  gemini: {
    apiKey: sanitize(process.env.GEMINI_API_KEY ?? ''),
    model: optional('GEMINI_MODEL', 'gemini-3.8-flash'),
    // Raciocínio antes de responder: minimal | low | medium | high.
    thinking: optional('GEMINI_THINKING', 'low').toLowerCase(),
    // json = mensagem + ficha numa chamada (padrão, metade do custo)
    // ferramenta = usa a ferramenta registrar_lead (pode gastar 2 chamadas)
    modo: optional('GEMINI_MODO', 'json').toLowerCase() === 'ferramenta' ? 'ferramenta' : 'json',
  },

  // Transcrição de áudio (Whisper). Opcional: se não houver chave, áudios
  // recebem uma resposta pedindo texto. Compatível com OpenAI e Groq.
  transcricao: {
    apiKey: sanitize(process.env.TRANSCRICAO_API_KEY ?? ''),
    apiUrl: optional('TRANSCRICAO_API_URL', 'https://api.openai.com/v1'),
    model: optional('TRANSCRICAO_MODEL', 'whisper-1'),
  },

  supabase: {
    url: required('SUPABASE_URL'),
    serviceRoleKey: required('SUPABASE_SERVICE_ROLE_KEY'),
  },

  evolution: {
    url: required('EVOLUTION_API_URL').replace(/\/$/, ''),
    apiKey: required('EVOLUTION_API_KEY'),
  },

  publicUrl: sanitize(process.env.PUBLIC_URL ?? '').replace(/\/$/, ''),
  // Endereço que o MUNDO enxerga (https), pra serviços de fora chamarem a gente (ex.: Asaas).
  // No Docker, PUBLIC_URL é o endereço INTERNO (http://juria:8080), que só a Evolution usa por
  // estar na mesma rede — não serve pra quem está na internet. Ordem: URL_EXTERNA (se definida),
  // depois o DOMINIO do Caddy, depois PUBLIC_URL quando ela já for https.
  urlExterna: ((): string => {
    const explicita = sanitize(process.env.URL_EXTERNA ?? '').replace(/\/$/, '');
    if (/^https:\/\//i.test(explicita) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(explicita)) return explicita;
    const dominio = sanitize(process.env.DOMINIO ?? '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    if (dominio && dominio !== 'localhost' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(dominio)) return `https://${dominio}`;
    const pub = sanitize(process.env.PUBLIC_URL ?? '').replace(/\/$/, '');
    return /^https:\/\//i.test(pub) ? pub : '';
  })(),
  // true = webhook sem o token ?k= é descartado (ligar depois de reconfigurar
  // os webhooks de todas as instâncias com a rota admin webhook-ticks).
  webhookExigirToken: (process.env.WEBHOOK_EXIGIR_TOKEN ?? '').trim().toLowerCase() === 'true',

  // Radar de processos (API pública do DataJud/CNJ). A chave é PÚBLICA,
  // publicada pelo CNJ na wiki oficial (datajud-wiki.cnj.jus.br) e pode ser
  // trocada por eles — por isso dá pra sobrescrever por env sem redeploy.
  datajud: {
    apiKey: optional(
      'DATAJUD_API_KEY',
      'TXpyMllLSUJIOW84aDU4bldtY2M6ZnQxaTN0WkxRcENaanQzWU9aRGw2dw==',
    ),
  },
};

// A IA escolhida precisa ter chave — falha no boot é melhor que lead sem resposta.
if (config.llm.provider === 'gemini' && !config.gemini.apiKey) {
  throw new Error('LLM_PROVIDER=gemini mas GEMINI_API_KEY não está preenchida');
}
if (config.llm.provider === 'anthropic' && !config.anthropic.apiKey) {
  throw new Error('LLM_PROVIDER=anthropic mas ANTHROPIC_API_KEY não está preenchida');
}
