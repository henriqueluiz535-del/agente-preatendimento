# Sistema visual — CRM HENRIQUECER

Direção: escritório de sócio. Grafite, latão (dourado) e tinta. Sóbrio como extrato de banco privado; a cor nunca chama mais atenção que o número.

## Regras
- **Profundidade:** só bordas (1px, `--linha`) e degraus leves de superfície (`--bg` → `--sup1` → `--sup2` → `--sup3`). Sem sombras fortes.
- **Um destaque:** dourado (`--dourado`) é identidade e ação principal. Um botão dourado por tela; ações de linha são `btn ghost sm`.
- **Números:** sempre em tinta de texto (`--texto`), `tabular-nums`. A cor fica num ponto (`.fdot`), numa barra ou numa linha, nunca no número.
- **Livro-caixa:** em tabelas, positivo em tinta e negativo em vermelho (`--fin-out`). Verde não é usado em texto de tabela.
- **Espaçamento:** base 4px; cartões 14–16px; grade de cartões com 10–14px.

## Financeiro
- Séries: `--fin-in` (entradas, verde) e `--fin-out` (saídas e atraso, vermelho). Escuro `#33a57a` / `#e04a42`; claro `#379e7a` / `#cc4a38`. Validadas com o validador da skill dataviz (sem falhas; separação para daltonismo na faixa que exige legenda e ordem fixa, que os gráficos têm).
- **Resultado e saldo acumulado são sempre dourados**, em cartão, linha e barra: a cor segue a entidade.
- Cartão de indicador: `fkpi({v, rot, cor, ico, serie, extra, click})`. Só passa `serie` quando existe série real (a linha de tendência nunca é decorativa).
- Gráfico de barras `grafMeses`: degradê vertical por série, eixo com escala redonda (5 degraus), um único eixo; linha dourada com ponto anelado.
- Gráfico de área `grafArea`: série principal dourada com área; secundárias em linha fina contínua, sem ponto visível (alvo de mouse transparente).
- Situação de conta: `.stp` = ponto + texto (pago verde, em aberto dourado, atrasado vermelho). Sem etiqueta colorida.
- Escalas de um tom: idade do atraso usa `--fin-out` com opacidade crescente; categorias de despesa usam dourado.

## Testes obrigatórios de tela
Notebook 1366x768 e menores, celular 390px, tema claro e nome comprido no perfil.
