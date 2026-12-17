# Testes do CRM

Bateria que roda antes de toda publicação. Não toca em produção: sobe serviços de mentira (banco, WhatsApp, Asaas e IA) na própria máquina e testa o servidor de verdade contra eles.

## Como rodar

```bash
testes/rodar.sh            # tudo (uns 10 minutos)
testes/rodar.sh tela       # só os testes de tela
testes/rodar.sh servidor   # só os testes de servidor
```

Sai uma linha por suíte. Passou quando todas têm `rc=0` e `fail=0` e a última linha é `FIM`. O detalhe de cada suíte fica em `testes/bateria-out/`.

Precisa de Node 22, Python 3, `curl` e o Playwright com Chromium instalados na máquina. O Playwright não está no `package.json` de propósito, para não entrar na imagem do servidor.

## Depois de publicar

```bash
node testes/auditoria-no-ar.js
```

Confere o sistema no ar, sem login: versão publicada igual à do código, páginas abrindo, portas fechadas para quem não entrou e nenhum erro de JavaScript. Tem que terminar com `TUDO OK NO AR`.

## O que tem em cada pasta

| Pasta | O que testa |
|---|---|
| `n1/teste*.js` | Telas do CRM, clicando como o advogado clicaria, no computador e no celular. A API é simulada dentro do navegador. |
| `n1/teste-dem-servidor.mjs` | Servidor das demandas (tarefas), com banco de mentira. |
| `audit2/varredura.js` | Abre todas as telas nos temas escuro e claro e procura erro de JavaScript e rolagem lateral. |
| `audit2/rotas2.py` | Confere se todo botão da tela chama uma rota que existe no servidor. |
| `asaas/` | Servidor do Asaas, da régua de lembretes, das conversas e das regras da Júria, com banco, WhatsApp, Asaas e IA de mentira. |
| `inpi/` | Servidor do módulo Marcas no INPI, com banco e site do INPI de mentira. A amostra `revista-amostra.xml` é um recorte da revista real nº 2919 (dado público). |

Os testes de servidor rodam duas vezes: com o banco atualizado (`migrado`) e com o banco como era antes do SQL mais novo (`pendente`). O segundo garante que publicar o código antes de rodar o SQL não quebra nada.

## Regras de uso

- Rode a bateria inteira antes de qualquer commit com `[deploy]`.
- Funcionalidade nova entra com teste novo: clique de usuário para tela, chamada de rota para servidor.
- Mudou a versão em `src/routes/crmApp.ts`? O `rodar.sh` ajusta sozinho a versão nos testes de tela; os arquivos alterados entram no mesmo commit.
- Nada aqui usa dado real de cliente nem chave de verdade. As chaves que aparecem (`$aact_hmlg_000TESTE...`) só existem no Asaas de mentira.

## Portas usadas

8099 (página do CRM), 3997, 3998 e 3999 (servidor), 54321, 54331 e 54700 (banco), 54400 e 54410 (WhatsApp), 54500 (Asaas), 54600 (IA), 54710 (INPI).

A bateria inteira passa de 10 minutos. Em ambiente com limite de tempo por comando, rode em duas partes: `testes/rodar.sh tela` e depois `testes/rodar.sh servidor`.
