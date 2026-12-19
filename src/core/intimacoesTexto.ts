// Texto do aviso de publicação nova no Diário. Fica separado (sem banco, sem rede) pra poder ser testado
// sozinho. Uma publicação que cita mais de um advogado do escritório gera UM aviso só, dizendo em nome de quem.

export interface OabNome {
  ref: string; // "12345/AL"
  nome: string | null; // como o escritório chamou essa OAB ("Dr. Francisco"); sem nome, vai o número
}
export interface LinhaAviso {
  tribunal?: string | null;
  processo?: string | null;
  oabs?: string[] | null;
}

/** "A" · "A e B" · "A, B e C" */
export function juntarNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? '';
  return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
}

// nome dado pelo escritório: sem quebra de linha e curto (vai pra tela de bloqueio do celular)
const limpo = (v: unknown): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);

/**
 * `linhas`: as publicações novas (até onde foram lidas); `total`: quantas entraram ao todo;
 * `oabs`: as OABs do escritório, a principal primeiro. Com uma OAB só, o texto não fala em nome de quem.
 */
export function textoAvisoNovas(linhas: LinhaAviso[], total: number, oabsDoEscritorio: OabNome[]): { titulo: string; corpo: string } {
  // a mesma OAB nunca conta duas vezes (senão sairia "em nome de João e João")
  const oabs = oabsDoEscritorio.filter((o, i) => oabsDoEscritorio.findIndex((x) => x.ref === o.ref) === i);
  const n = Math.max(total, linhas.length, 1);
  const titulo = `⚖️ ${n > 1 ? n + ' intimações novas' : 'Intimação nova'} no Diário`;
  const varias = oabs.length > 1;
  const rotulo = (ref: string): string => limpo(oabs.find((o) => o.ref === ref)?.nome) || `OAB ${ref}`;
  // só as OABs que são do escritório, na ordem do cadastro (a principal primeiro)
  const donos = (l: LinhaAviso): string[] => oabs.map((o) => o.ref).filter((r) => (l.oabs ?? []).includes(r));
  const ex = linhas[0];
  const onde = ex ? `${ex.tribunal ? limpo(ex.tribunal) + ' · ' : ''}${limpo(ex.processo) || 'veja no CRM'}` : 'veja no CRM';
  let corpo: string;
  if (n === 1) {
    const d = ex ? donos(ex) : [];
    corpo = onde + (varias && d.length ? ` — em nome de ${juntarNomes(d.map(rotulo))}` : '');
  } else if (!varias) {
    corpo = `${onde} e mais ${n - 1}`;
  } else {
    // agrupa por "em nome de quem": "2 em nome de Francisco e João · 1 em nome de João"
    const grupos = new Map<string, { refs: string[]; q: number }>();
    for (const l of linhas) {
      const d = donos(l);
      const k = d.join(',');
      if (!grupos.has(k)) grupos.set(k, { refs: d, q: 0 });
      grupos.get(k)!.q++;
    }
    const partes = [...grupos.values()]
      .sort((a, b) => b.q - a.q)
      .map((g) => (g.refs.length ? `${g.q} em nome de ${juntarNomes(g.refs.map(rotulo))}` : `${g.q} do escritório`));
    corpo = partes.slice(0, 3).join(' · ') + (partes.length > 3 || linhas.length < n ? ' …' : '');
  }
  corpo = corpo.slice(0, 220) + ' — menu Intimações';
  return { titulo, corpo };
}

// ---------- a mesma comunicação publicada duas vezes ----------
// O próprio Diário às vezes manda a MESMA comunicação com dois números de registro (ex.: uma endereçada aos
// dois advogados e outra só a um deles). Pro advogado é uma coisa só. Duas comunicações são "a mesma" quando
// têm o mesmo tribunal, órgão, tipo, processo, data e o texto COMPLETO idêntico. Qualquer diferença = ato
// diferente: nunca junta (podem ser dois prazos).
export const TEOR_MAX = 4000; // o CRM guarda só o começo do texto; a comparação usa a impressão digital do texto inteiro
export interface ItemDiario {
  data?: string | null;
  tribunal?: string | null;
  orgao?: string | null;
  tipo?: string | null;
  processo?: string | null;
  teor?: string | null;
  /** impressão digital do texto INTEIRO (antes do corte) — obrigatória pra comparar texto que chegou ao limite */
  teor_hash?: string | null;
}

/** Chave de "mesma comunicação", ou null quando não dá pra afirmar (sem processo, sem data, sem texto, ou texto cortado sem a impressão digital do inteiro). */
export function chaveMesmaComunicacao(i: ItemDiario): string | null {
  const proc = String(i.processo ?? '').replace(/\D/g, '');
  const data = String(i.data ?? '').slice(0, 10);
  const bruto = String(i.teor ?? '');
  const teor = bruto.replace(/\s+/g, ' ').trim();
  if (proc.length < 7 || !/^\d{4}-\d{2}-\d{2}$/.test(data) || teor.length < 40) return null;
  // texto que bateu no limite foi cortado: só o começo é igual com certeza. Sem a impressão digital do texto
  // inteiro, não afirma que é a mesma.
  let conteudo = 't:' + teor;
  if (bruto.length >= TEOR_MAX) {
    if (!i.teor_hash) return null;
    conteudo = 'h:' + i.teor_hash;
  }
  const campo = (v: unknown): string => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  return [campo(i.tribunal), campo(i.orgao), campo(i.tipo), proc, data, conteudo].join('\u0001');
}
