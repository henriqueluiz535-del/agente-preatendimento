// ---------------------------------------------------------------------------
// Papéis e permissões da equipe do escritório — por ÁREA do sistema.
//
// Cada pessoa tem, em cada área, um nível: não vê | só vê | vê e edita.
// O papel (advogado, estagiário…) traz um padrão; o administrador ajusta
// área por área ao cadastrar. O servidor confere em toda rota.
//
// Regra de ouro: conta sem papel (antiga, ou migração da equipe pendente)
// continua com o acesso total que sempre teve — nada quebra na atualização.
// ---------------------------------------------------------------------------
import type { CrmUsuario } from './auth.js';

export const PAPEIS = ['admin', 'advogado', 'estagiario', 'comercial', 'financeiro', 'secretaria'] as const;
export type Papel = (typeof PAPEIS)[number];
export const AREAS = ['comercial', 'conversas', 'casos', 'intimacoes', 'agenda', 'demandas', 'financeiro'] as const;
export type Area = (typeof AREAS)[number];
export const NIVEIS = ['nao', 've', 'edita'] as const;
export type Nivel = (typeof NIVEIS)[number];
/** compatibilidade com a 1ª versão (só Financeiro) */
export const ACESSOS_FIN = ['padrao', 'nao', 've', 'edita'] as const;
export type AcessoFin = Nivel;

const T = (c: Nivel, cv: Nivel, cs: Nivel, i: Nivel, a: Nivel, d: Nivel, f: Nivel): Record<Area, Nivel> => ({
  comercial: c, conversas: cv, casos: cs, intimacoes: i, agenda: a, demandas: d, financeiro: f,
});
/** Padrão de cada papel (o admin muda área por área). */
export const PADRAO_PAPEL: Record<Papel, Record<Area, Nivel>> = {
  //              funil/leads conversas casos  intimações agenda  demandas financeiro
  admin:      T('edita', 'edita', 'edita', 'edita', 'edita', 'edita', 'edita'),
  advogado:   T('edita', 'edita', 'edita', 'edita', 'edita', 'edita', 've'),
  estagiario: T('nao',   've',    'edita', 'edita', 'edita', 'edita', 'nao'),
  comercial:  T('edita', 'edita', 've',    'nao',   'edita', 've',    'nao'),
  financeiro: T('ve',    'edita', 've',    'nao',   've',    've',    'edita'),
  secretaria: T('edita', 'edita', 've',    've',    'edita', 'edita', 'nao'),
};

/** Conta interna de suporte da HENRIQUECER (link mágico do painel). */
export function ehSuporteHenriquecer(u: Pick<CrmUsuario, 'email'>): boolean {
  return u.email.startsWith('suporte+') && u.email.endsWith('@henriquecer.crm');
}

export function ehAdmin(u: CrmUsuario): boolean {
  return !u.papel || u.papel === 'admin' || ehSuporteHenriquecer(u);
}

const nivelOk = (v: unknown): v is Nivel => v === 'nao' || v === 've' || v === 'edita';

export function acessoArea(u: CrmUsuario, area: Area): Nivel {
  if (ehAdmin(u)) return 'edita';
  const ex = (u.permissoes ?? {}) as Record<string, unknown>;
  if (nivelOk(ex[area])) return ex[area] as Nivel;
  if (area === 'financeiro' && nivelOk(u.acesso_financeiro)) return u.acesso_financeiro as Nivel;
  return PADRAO_PAPEL[(u.papel as Papel) ?? 'admin']?.[area] ?? 'nao';
}

export function acessosDe(u: CrmUsuario): Record<Area, Nivel> {
  return Object.fromEntries(AREAS.map((a) => [a, acessoArea(u, a)])) as Record<Area, Nivel>;
}

/** Limpa o que vem da tela: só áreas e níveis conhecidos. */
export function limparPermissoes(v: unknown): Partial<Record<Area, Nivel>> {
  const out: Partial<Record<Area, Nivel>> = {};
  if (!v || typeof v !== 'object') return out;
  for (const a of AREAS) {
    const n = (v as Record<string, unknown>)[a];
    if (nivelOk(n)) out[a] = n;
  }
  return out;
}

export const acessoFinanceiro = (u: CrmUsuario): Nivel => acessoArea(u, 'financeiro');
export const podeVerFinanceiro = (u: CrmUsuario): boolean => acessoFinanceiro(u) !== 'nao';
export const podeEditarFinanceiro = (u: CrmUsuario): boolean => acessoFinanceiro(u) === 'edita';

/**
 * Qual área uma rota da API do CRM toca (null = rota comum a todos:
 * perfil, avisos, suporte, painel, anexos…). Leitura = GET; o resto edita.
 * GET /api/crm/leads fica livre porque Casos, Agenda e Conversas usam a
 * lista de nomes — escrever em lead exige Funil OU Casos.
 */
export function areaDaRota(rota: string, metodo: string): Area | 'leads_escrita' | 'demandas_envolvido' | 'admin' | null {
  const r = rota.replace(/^\/api\/crm/, '');
  const escrita = metodo !== 'GET';
  if (r === '/modulos' && escrita) return 'admin';
  // trocar/desligar a OAB apaga todas as publicações do escritório: só o admin
  if (r === '/intimacoes/config' && escrita) return 'admin';
  // cadastrar, renomear e remover OAB adicional também é do administrador (remover apaga publicações)
  if ((r === '/intimacoes/oabs' || r === '/intimacoes/oabs/:id') && escrita) return 'admin';
  if (r.startsWith('/intimacoes')) return 'intimacoes';
  // Marcas no INPI são publicações também: quem cuida das intimações cuida delas
  if (r.startsWith('/inpi')) return 'intimacoes';
  if (r.startsWith('/casos')) return 'casos';
  if (r.startsWith('/eventos')) return 'agenda';
  // quem recebeu a demanda mexe no andamento dela mesmo só "vendo" Demandas (a rota confere se é envolvido)
  if (r === '/demandas/:id' && metodo === 'PATCH') return 'demandas_envolvido';
  if (r.startsWith('/demandas') || r.startsWith('/workflows') || r.startsWith('/grupos')) return 'demandas';
  if (r.startsWith('/parcelas') || r.startsWith('/fechamentos') || r.startsWith('/fin/') || r.startsWith('/asaas')) {
    // registrar o fechamento no funil é gesto comercial
    if (r === '/fechamentos' && escrita) return 'comercial';
    return 'financeiro';
  }
  if (
    /^\/leads\/:id\/(mensagens|responder|agendar|agendadas|grupo|atendente)$/.test(r) ||
    r.startsWith('/agendadas') ||
    r.startsWith('/outros') ||
    r.startsWith('/fixadas') ||
    r.startsWith('/rapidas') ||
    r.startsWith('/conversas/') ||
    r === '/conversas-previa' ||
    r === '/arquivo' ||
    r === '/audio'
  )
    return 'conversas';
  if (r === '/leads' && escrita) return 'comercial'; // lead novo é gesto do funil
  if (r === '/leads/:id' && escrita) return 'leads_escrita'; // editar: funil OU casos
  if (r === '/origens' && escrita) return 'comercial';
  return null;
}

/** true = pode. Leitura exige "vê"; escrita exige "vê e edita". */
export function podeNaRota(u: CrmUsuario, rota: string, metodo: string): { ok: boolean; area?: string } {
  if (ehAdmin(u)) return { ok: true };
  const area = areaDaRota(rota, metodo);
  if (!area) return { ok: true };
  if (area === 'admin') return { ok: false, area };
  const escrita = metodo !== 'GET';
  if (area === 'leads_escrita') {
    const ok = acessoArea(u, 'comercial') === 'edita' || acessoArea(u, 'casos') === 'edita';
    return { ok, area: 'comercial' };
  }
  if (area === 'demandas_envolvido') return { ok: acessoArea(u, 'demandas') !== 'nao', area: 'demandas' };
  const n = acessoArea(u, area);
  return { ok: escrita ? n === 'edita' : n !== 'nao', area };
}
