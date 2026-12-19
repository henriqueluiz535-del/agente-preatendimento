const BAT = process.env.BAT_DIR || require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const S = BAT + '';
const M = require(S + '/mocks-crm.js').MOCKS;
const VIEWS = ['painel','funil','leads','casos','intimacoes','conversas','agenda','demandas','financeiro','modulos','equipe','suporte','novidades'];
const FINABAS = ['geral','honorarios','despesa','receita','resultado','fluxo','inad'];
(async () => {
  const b = await chromium.launch(); const problemas = [];
  for (const modo of ['escuro','claro','celular']) {
    const ctx = await b.newContext(modo === 'celular' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1320, height: 860 } });
    const pg = await ctx.newPage(); const erros = []; pg.on('pageerror', e => erros.push(e.message));
    await pg.addInitScript((m) => { localStorage.setItem('crm_tour_visto', '2.7.14'); localStorage.setItem('crm_nov_visto', '2.7.14'); localStorage.setItem('crm_token', 't'); localStorage.setItem('crm_tema', m === 'claro' ? 'claro' : 'escuro'); }, modo);
    await pg.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await pg.goto('http://localhost:8099/crm-43.html'); await pg.waitForTimeout(700);
    await pg.evaluate(M);
    await pg.evaluate(() => {
      const base = window.api; const hoje = new Date().toISOString().slice(0, 10);
      window.api = function (path, o) {
        const p = path.split('?')[0];
        const R = (x) => Promise.resolve(x);
        if (p === '/api/crm/eu') return R({ admin: true, papel: 'admin', financeiro: 'edita', acessos: {}, padroes: {} });
        if (p === '/api/crm/modulos') return R({ modulos: { intimacoes: true }, catalogo: [{ id: 'intimacoes', pronto: true }, { id: 'inpi', pronto: false }] });
        if (p === '/api/crm/intimacoes') return R({ config: { oab: '15754', uf: 'AL' }, intimacoes: [{ id: '00000000-0000-4000-8000-000000000001', data: hoje, tribunal: 'TJAL', tipo: 'Intimação', processo: '0700000-12.2025.8.02.0001', orgao: 'Vara', teor: 'prazo de 15 dias', lida: false, tratada: false }], total: 1, naoLidas: 1, naoTratadas: 1, temTratamento: true, temIgnorar: true, tribunais: ['TJAL'] });
        if (p === '/api/crm/equipe') return R({ membros: [{ id: 'u1', nome: 'Dra. Ana', email: 'a@x.com', papel: 'admin', ativo: true, voce: true, acessos: { comercial: 'edita', financeiro: 'edita' } }], limite: 20, ativos: 1, admin: true });
        if (p === '/api/crm/escritorio') return R({ escritorio: { nome_escritorio: 'Silva Advocacia' }, podeEditar: true });
        if (p === '/api/crm/fin/relatorio') return R({ hoje, temLancamentos: true, mesAMes: [{ mes: hoje.slice(0, 7), entrou: 5000, saiu: 2000, resultado: 3000, aReceber: 1000, aPagar: 300, acumulado: 3000, margem: 60, faturado: 6000, vencidoAberto: 500, inadPct: 8.3 }], totais: { entrou: 5000, saiu: 2000, resultado: 3000, faturado: 6000, vencidoAberto: 500 }, categoriasDespesa: [{ categoria: 'Aluguel', valor: 2000 }], categoriasReceita: [{ categoria: 'Honorários', valor: 5000 }], inadimplencia: { total: 500, parcelas: 1, clientes: 1, taxaMesAtual: 8.3, totalAberto: 1500, idade: [{ faixa: 'A vencer', qtd: 1, valor: 1000 }], lista: [{ cliente: 'Maria', lead: 'l1', valor: 500, qtd: 1, diasAtraso: 12 }] }, fluxo: { semanas: [{ de: hoje, ate: hoje, entra: 1000, sai: 300, saldo: 700 }, { de: hoje, ate: hoje, entra: 0, sai: 0, saldo: 700 }], atrasadoReceber: 500, atrasadoPagar: 0 } });
        if (p === '/api/crm/fin/lancamentos') return R({ lancamentos: [{ id: 'x1', tipo: 'despesa', descricao: 'Aluguel', valor: 2000, vencimento: hoje, status: 'pago', pago_em: hoje, recorrente: true, serie_id: 's' }] });
        if (p === '/api/crm/fin/categorias') return R({ padrao: { despesa: ['Aluguel'], receita: ['Honorários'] }, proprias: [], fornecedores: [] });
        if (p === '/api/crm/workflows') return R({ workflows: [] });
        return base(path, o);
      };
    });
    for (const v of VIEWS) {
      await pg.evaluate((v) => { try { irPara(v) } catch (e) { window.__err = String(e) } }, v); await pg.waitForTimeout(450);
      const info = await pg.evaluate((v) => { const el = document.getElementById('vw-' + v); const t = el ? el.innerText : ''; return { erroTela: /Erro:|undefined|NaN|\[object Object\]/.test(t) ? t.match(/.{0,40}(Erro:|undefined|NaN|\[object Object\]).{0,40}/)[0] : '', larg: document.documentElement.scrollWidth, vazio: el && !t.trim() } }, v);
      if (info.erroTela) problemas.push(`${modo}/${v}: texto suspeito → ${info.erroTela.replace(/\n/g, ' ')}`);
      if (info.vazio) problemas.push(`${modo}/${v}: tela vazia`);
      if (modo === 'celular' && info.larg > 392) problemas.push(`${modo}/${v}: rolagem lateral (${info.larg}px)`);
      if (v === 'financeiro') for (const a of FINABAS) {
        await pg.evaluate((a) => { FIN.aba = a; renderFinanceiro() }, a); await pg.waitForTimeout(350);
        const t = await pg.evaluate(() => document.getElementById('vw-financeiro').innerText);
        if (/Erro:|undefined|NaN/.test(t)) problemas.push(`${modo}/financeiro/${a}: ${t.match(/.{0,40}(Erro:|undefined|NaN).{0,40}/)[0].replace(/\n/g, ' ')}`);
        if (modo === 'celular') { const l = await pg.evaluate(() => document.documentElement.scrollWidth); if (l > 392) problemas.push(`celular/financeiro/${a}: rolagem lateral ${l}px`); }
      }
      if (modo !== 'celular') await pg.screenshot({ path: `${S}/audit2/${modo}-${v}.png` });
    }
    erros.forEach(e => problemas.push(`${modo}: erro de JS → ${e}`));
    await ctx.close();
  }
  console.log(problemas.length ? problemas.join('\n') : 'NENHUM PROBLEMA');
  await b.close();
})().catch(e => { console.error('FALHA', e.message); process.exit(1) });
