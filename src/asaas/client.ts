// ---------------------------------------------------------------------------
// Cliente da API do Asaas (v3). Cada escritório usa a PRÓPRIA conta: a chave
// vem do cofre e só existe em memória durante a chamada.
// Docs: https://docs.asaas.com
//
// Endereços fixos (nada de URL vinda do usuário). Dá pra sobrescrever por
// variável de ambiente — é assim que os testes apontam pro Asaas falso.
// ---------------------------------------------------------------------------
import { logger } from '../logger.js';

export type Ambiente = 'producao' | 'sandbox';
export interface Conta {
  chave: string;
  ambiente: Ambiente;
}

function base(ambiente: Ambiente): string {
  const url =
    ambiente === 'producao'
      ? process.env.ASAAS_URL_PRODUCAO || 'https://api.asaas.com/v3'
      : process.env.ASAAS_URL_SANDBOX || 'https://api-sandbox.asaas.com/v3';
  return url.replace(/\/$/, '');
}

export class AsaasErro extends Error {
  constructor(
    public status: number,
    public codigo: string,
    /** Texto do próprio Asaas, em português — pode ir pra tela. */
    public descricao: string,
  ) {
    super(`Asaas ${status} ${codigo}: ${descricao}`);
  }
}

async function chamar<T = any>(conta: Conta, metodo: string, caminho: string, corpo?: unknown, limiteMs = 20_000): Promise<T> {
  let res: Response;
  let txt: string;
  try {
    res = await fetch(base(conta.ambiente) + caminho, {
      method: metodo,
      headers: {
        access_token: conta.chave,
        'Content-Type': 'application/json',
        'User-Agent': 'henriquecer-crm',
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(limiteMs),
      redirect: 'error',
    });
    txt = await res.text(); // dentro do mesmo limite: resposta que começa e trava no meio também conta como "sem resposta"
  } catch (err) {
    logger.warn({ err: (err as Error).name, causa: String((err as any)?.cause?.code ?? '').slice(0, 40), caminho: caminho.split('?')[0] }, 'Asaas: sem resposta');
    throw new AsaasErro(0, 'sem_resposta', 'o Asaas não respondeu — tente de novo em instantes');
  }
  let json: any = null;
  try {
    json = txt ? JSON.parse(txt) : {};
  } catch {
    json = null;
  }
  if (!res.ok) {
    const e = json?.errors?.[0];
    const descricao =
      res.status === 401
        ? 'o Asaas recusou a chave (inválida, revogada ou de outro ambiente)'
        : res.status === 429
          ? 'o Asaas pediu pra ir mais devagar — tente de novo em um minuto'
          : String(e?.description ?? 'o Asaas recusou o pedido').slice(0, 300);
    // nunca loga a chave nem o corpo (pode ter CPF)
    logger.warn({ status: res.status, codigo: e?.code, caminho: caminho.split('?')[0] }, 'Asaas: pedido recusado');
    throw new AsaasErro(res.status, String(e?.code ?? res.status), descricao);
  }
  return (json ?? {}) as T;
}

/** Ambiente pela cara da chave. null = chave antiga, sem marca (tenta produção, depois sandbox). */
export function ambienteDaChave(chave: string): Ambiente | null {
  if (/^\$aact_hmlg_/.test(chave)) return 'sandbox';
  if (/^\$aact_prod_/.test(chave)) return 'producao';
  return null;
}

/** Confere a chave e descobre o ambiente. Lança AsaasErro se nenhum aceitar. */
export async function validarChave(chave: string): Promise<{ ambiente: Ambiente; contaNome: string | null }> {
  const marcado = ambienteDaChave(chave);
  const tentar: Ambiente[] = marcado ? [marcado] : ['producao', 'sandbox'];
  let ultimo: unknown = null;
  for (const ambiente of tentar) {
    try {
      await chamar({ chave, ambiente }, 'GET', '/customers?limit=1');
      let contaNome: string | null = null;
      try {
        const info = await chamar<any>({ chave, ambiente }, 'GET', '/myAccount/commercialInfo');
        contaNome = String(info?.tradingName || info?.companyName || info?.name || '').slice(0, 120) || null;
      } catch {
        // o nome é só cortesia na tela
      }
      return { ambiente, contaNome };
    } catch (err) {
      ultimo = err;
      if (!(err instanceof AsaasErro) || err.status !== 401) break;
    }
  }
  throw ultimo;
}

// ---------- Clientes ----------
export interface AsaasCliente {
  id: string;
  name?: string;
  cpfCnpj?: string;
  mobilePhone?: string;
  phone?: string;
  email?: string;
  notificationDisabled?: boolean;
  externalReference?: string | null;
  deleted?: boolean;
}
export const clientesPorCpf = async (c: Conta, cpf: string): Promise<AsaasCliente[]> =>
  ((await chamar<any>(c, 'GET', `/customers?cpfCnpj=${encodeURIComponent(cpf)}&limit=10`))?.data ?? []) as AsaasCliente[];
export const obterCliente = (c: Conta, id: string) => chamar<AsaasCliente>(c, 'GET', `/customers/${encodeURIComponent(id)}`);
export const criarCliente = (c: Conta, corpo: Record<string, unknown>) => chamar<AsaasCliente>(c, 'POST', '/customers', corpo);
export const atualizarCliente = (c: Conta, id: string, corpo: Record<string, unknown>) =>
  chamar<AsaasCliente>(c, 'PUT', `/customers/${encodeURIComponent(id)}`, corpo);

// ---------- Cobranças ----------
export interface AsaasCobranca {
  id: string;
  customer: string;
  value: number;
  dueDate: string;
  description?: string | null;
  billingType?: string;
  status: string;
  invoiceUrl?: string | null;
  bankSlipUrl?: string | null;
  externalReference?: string | null;
  paymentDate?: string | null;
  clientPaymentDate?: string | null;
  deleted?: boolean;
}
/** Cobranças com vencimento a partir de `desde` (AAAA-MM-DD), em páginas de 100. */
export const listarCobrancas = (c: Conta, offset: number, desde: string) =>
  chamar<{ data?: AsaasCobranca[]; hasMore?: boolean }>(c, 'GET', `/payments?limit=100&offset=${offset}&dueDate%5Bge%5D=${encodeURIComponent(desde)}`);
/** Cobranças vivas que carregam a referência de uma parcela do CRM (pra nunca criar a mesma duas vezes). */
export const cobrancasPorReferencia = async (c: Conta, ref: string): Promise<AsaasCobranca[]> =>
  (((await chamar<any>(c, 'GET', `/payments?externalReference=${encodeURIComponent(ref)}&limit=10`))?.data ?? []) as AsaasCobranca[]).filter(
    (p) => p && p.deleted !== true && p.externalReference === ref,
  );
export const criarCobranca = (c: Conta, corpo: Record<string, unknown>) => chamar<AsaasCobranca>(c, 'POST', '/payments', corpo);
export const obterCobranca = (c: Conta, id: string) => chamar<AsaasCobranca>(c, 'GET', `/payments/${encodeURIComponent(id)}`);
export const atualizarCobranca = (c: Conta, id: string, corpo: Record<string, unknown>) =>
  chamar<AsaasCobranca>(c, 'PUT', `/payments/${encodeURIComponent(id)}`, corpo);
export const excluirCobranca = (c: Conta, id: string) => chamar<any>(c, 'DELETE', `/payments/${encodeURIComponent(id)}`);
export const receberEmDinheiro = (c: Conta, id: string, corpo: { paymentDate: string; value: number; notifyCustomer?: boolean }) =>
  chamar<AsaasCobranca>(c, 'POST', `/payments/${encodeURIComponent(id)}/receiveInCash`, corpo);
export const desfazerDinheiro = (c: Conta, id: string) =>
  chamar<AsaasCobranca>(c, 'POST', `/payments/${encodeURIComponent(id)}/undoReceivedInCash`, {});

// ---------- Webhooks ----------
export const EVENTOS_COBRANCA = [
  'PAYMENT_CREATED',
  'PAYMENT_UPDATED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_RECEIVED',
  'PAYMENT_OVERDUE',
  'PAYMENT_DELETED',
  'PAYMENT_RESTORED',
  'PAYMENT_REFUNDED',
  'PAYMENT_RECEIVED_IN_CASH_UNDONE',
  'PAYMENT_CHARGEBACK_REQUESTED',
];
export const listarWebhooks = async (c: Conta): Promise<any[]> => (await chamar<any>(c, 'GET', '/webhooks?limit=100'))?.data ?? [];
/** Igual, mas devolve null se a resposta não vier como lista — pra quem vai DECIDIR em cima dela (o vigia) não confundir "resposta estranha" com "não tem aviso". */
export const listarWebhooksEstrito = async (c: Conta): Promise<{ lista: any[] | null; forma: string }> => {
  const r = await chamar<any>(c, 'GET', '/webhooks?limit=100', undefined, 8_000); // roda dentro do ciclo dos lembretes: limite curto
  if (Array.isArray(r?.data)) return { lista: r.data, forma: 'lista' };
  // só os NOMES dos campos (nunca os valores), pra dar pra entender a resposta estranha pelo log
  const forma = r && typeof r === 'object' ? Object.keys(r).slice(0, 12).join(',') + ' data:' + typeof (r as any).data : typeof r;
  return { lista: null, forma: forma.slice(0, 160) };
};
export const criarWebhook = (c: Conta, corpo: Record<string, unknown>) => chamar<any>(c, 'POST', '/webhooks', corpo);
export const excluirWebhook = (c: Conta, id: string) => chamar<any>(c, 'DELETE', `/webhooks/${encodeURIComponent(id)}`);

// ---------- Utilidades ----------
const soDigitos = (v: unknown): string => String(v ?? '').replace(/\D/g, '');

/** CPF (11) ou CNPJ (14) com dígitos verificadores certos. */
export function cpfCnpjValido(v: unknown): boolean {
  const d = soDigitos(v);
  if (d.length === 11) {
    if (/^(\d)\1{10}$/.test(d)) return false;
    const dv = (n: number) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
      const r = (s * 10) % 11;
      return r === 10 ? 0 : r;
    };
    return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
  }
  if (d.length === 14) {
    if (/^(\d)\1{13}$/.test(d)) return false;
    const dv = (n: number) => {
      const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      let s = 0;
      for (let i = 0; i < n; i++) s += Number(d[i]) * pesos[i];
      const r = s % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
  }
  return false;
}

/** Contato do WhatsApp (55 + DDD + número) → celular no formato do Asaas (DDD + 9 dígitos). */
export function celularParaAsaas(contato: unknown): string | null {
  let d = soDigitos(contato);
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  if (d.length === 10) d = d.slice(0, 2) + '9' + d.slice(2);
  return d.length === 11 ? d : null;
}

/** Telefone vindo do Asaas → contato do WhatsApp (55 + DDD + número). */
export function contatoDoAsaas(tel: unknown): string | null {
  let d = soDigitos(tel);
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? '55' + d : null;
}
