# Threat model: Júria + CRM HENRIQUECER
<!-- threat-model-format: 1 -->

## System
Serviço multi-tenant em Node/TypeScript (Fastify) num único VPS: a "Júria" faz pré-atendimento
jurídico por WhatsApp (Evolution API + LLM Gemini/Claude) e alimenta um CRM white-label servido
pelo próprio processo (`/crm`), mais um painel interno da agência (`/painel`). Dados no Supabase
(Postgres + Storage), acessados exclusivamente pelo servidor com a chave service-role; o navegador
nunca fala com o Supabase. Exposto à internet via Caddy (TLS automático); os containers de app e
Evolution escutam só em 127.0.0.1. Operado pela HENRIQUECER (1 operador). Não fazem parte do
produto em execução: `automacoes/` (Apps Script), `docs/`, vídeos e scripts de sessão.

## Principals
- P1 Lead no WhatsApp: qualquer pessoa na internet que mande mensagem a um número atendido — ou
  que poste direto no webhook público. Controls: texto, áudio, mídia, nome de perfil (pushName),
  conteúdo citado, reações; corpo inteiro de POSTs em `/webhook/:instance`. Trusted for: nothing.
- P2 Anônimo na internet: alcança toda rota HTTP publicada pelo Caddy sem credencial. Controls:
  URL, headers, corpo. Trusted for: nothing.
- P3 Fontes públicas de dados (DJEN/Comunica API, DataJud/CNJ): devolvem teor de intimações,
  números de processo, movimentações que o sistema grava e exibe. Controls: o conteúdo dessas
  respostas. Trusted for: nothing (é dado, nunca instrução).
- P4 Usuário do CRM (advogado/equipe de um escritório): autenticado por sessão. Controls: todo
  input da API `/api/crm/*` e os links de convite/acesso que recebe. Trusted for: ler e escrever
  apenas os dados do próprio tenant.
- P5 Equipe HENRIQUECER no painel interno (`/painel`). Trusted for: operação dos tenants
  (atendimento, mensagens), sem administração de infraestrutura.
- P6 Administrador (portador de `ADMIN_API_KEY`, header `x-admin-key`): cria tenants, gera
  convites e links mágicos, configura webhooks. Trusted for: tudo. `AUDITORIA_API_KEY` é uma
  credencial separada só-leitura para custo de IA.
- P7 Infra semi-confiável: Evolution API (co-hospedada, localhost), provedores LLM
  (Anthropic/Gemini), push services (FCM/APNs/Mozilla). Trusted for: os seus papéis; as
  respostas dos LLMs são tratadas como texto.

## Assets
- A1 Conversas e fichas dos leads: casos jurídicos, documentos (contracheque, laudos), telefones —
  dado pessoal sensível; vazamento é dano direto aos escritórios clientes.
- A2 Isolamento entre tenants: um escritório jamais vê dados de outro.
- A3 Segredos do servidor: service-role do Supabase (acesso total ao banco), chaves de LLM,
  `ADMIN_API_KEY` (que também assina convites e links mágicos), tokens de sessão.
- A4 O canal de WhatsApp de cada escritório: quem o controla fala em nome do advogado.
- A5 Integridade de prazos: intimações e demandas com prazo — corromper ou suprimir um aviso tem
  consequência jurídica real para o cliente final.

## Wanted
- W1 Leitura ou escrita cross-tenant pela API do CRM (rota sem `auth()` ou query sem filtro de
  `tenant_id`). Where: S2. Why: é a quebra máxima do produto. (assumed)
- W2 XSS armazenado no CRM/painel a partir de conteúdo controlado por P1 ou P3 (mensagem,
  pushName, citação, teor de intimação) alcançando `innerHTML` sem `esc()`. Where: S3, S4.
  Why: executa no navegador do advogado e rouba a sessão (A1, A4). (assumed)
- W3 Webhook forjado: P2 postando em `/webhook/:instance` consegue injetar mensagens, pausar/
  retomar conversas ou disparar ações além de inserir texto como se fosse o lead. Where: S1.
  Why: o endpoint é público e sem assinatura; o nome da instância é o único segredo. (assumed)
- W4 Escalada de P4/P5 para admin ou outro tenant via convite, link mágico ou sessão (forjar/
  reutilizar token, convite aceito para tenant errado). Where: S2, S5. Why: A3. (assumed)
- W5 Segredo do servidor entregue ao cliente: chave Supabase/LLM/admin aparecendo no HTML servido,
  em resposta de API ou em push. Where: S3, S2, S5. Why: A3 compromete tudo. (assumed)

## Not wanted
<!-- Vazio na primeira versão: nenhuma decisão de "não corrigimos isso" foi declarada pelo dono
     ainda. Acrescentar aqui quando um achado for fechado como não-acionável, com razão e fonte. -->

## Validation
- V1 Um achado nomeia a rota (método + caminho), o principal que a alcança e o trajeto no código
  até a operação sensível (arquivo e símbolo em cada passo).
- V2 Cross-tenant (W1): mostrar a query sem o filtro de tenant E a rota autenticada que a executa
  com input de P4; "faltou RLS" sozinho não conta — o servidor usa service-role por design e a
  RLS é defesa em profundidade.
- V3 XSS (W2): nomear o sink (`innerHTML`/atributo), a variável interpolada e a origem não
  confiável, mostrando que `esc()` não é aplicado naquele caminho.
- V4 Não há suíte de testes de segurança no repositório; a prova é a leitura do código. Nunca
  testar contra produção (https://juria.henriquecerdigital.com) — há escritórios reais operando.

## Surfaces
### S1 Webhook do WhatsApp (público, sem autenticação)
- paths: `src/routes/webhook.ts`, `src/evolution/webhook.ts`
- reached by: P1, P2 (direto), P7 (Evolution, o chamador legítimo)
- input: JSON arbitrário; eventos de mensagem (texto, mídia base64, citações), de status e de
  presença; o nome da instância na URL.
- invariants:
  - I1 Instância desconhecida não cria nem toca nada — inclusive no ramo
    `messages.update` (ticks), que também resolve o tenant antes de agir e só
    altera mensagens de conversas daquele tenant. Enforced: `src/routes/webhook.ts`
    `getTenantByInstance`, `src/db/repositories.ts` `marcarEntregaPorWaId`.
  - I1b O webhook só é aceito com `?k=` igual ao HMAC da instância; token errado é
    descartado; token ausente é descartado quando `WEBHOOK_EXIGIR_TOKEN=true`.
    Enforced: `src/evolution/client.ts` `tokenWebhookValido`.
  - I2 Conteúdo do payload vira dado (mensagem, transcrição, anexo em
    `tenant_id/anexos/…`), nunca caminho, query ou comando. Enforced: `src/routes/webhook.ts`,
    `src/db/storage.ts` `uploadAnexo`.
- sinks: escrita em `messages`/`conversations`, upload no Storage, chamada ao LLM, resposta
  automática pelo WhatsApp do tenant, push aos aparelhos do tenant.

### S2 API do CRM (autenticada por sessão)
- paths: `src/routes/crmApi.ts`, `src/routes/crmFinanceiro.ts`, `src/routes/crmEquipe.ts`, `src/crm/auth.ts`, `src/crm/permissoes.ts`, `src/crm/convite.ts`
- reached by: P4 (com token), P2 (login, convite, acesso)
- input: credenciais; todo o CRUD de leads, casos, demandas, workflows, intimações, financeiro,
  mensagens, anexos (query `path`), push subscriptions.
- invariants:
  - I3 Toda rota de dados chama `auth()` e toda query filtra `eq('tenant_id', u.tenant_id)`.
    Enforced: `src/routes/crmApi.ts` `auth`.
  - I4 Senha com scrypt + salt e comparação em tempo constante; token de sessão de 24 bytes
    aleatórios com expiração de 30 dias, verificado no banco. Enforced: `src/crm/auth.ts`
    `hashSenha`/`verificarSenha`/`login`.
  - I5 Download de anexo exige prefixo `tenant_id/`, rejeita `..` e `%`, e todo caminho
    que vira URL do Storage passa por validação e codificação por segmento (a chave
    service-role nunca sai do bucket). Enforced: `src/routes/crmApi.ts` rota
    `GET /api/crm/anexo`, `src/db/storage.ts` `urlObjeto`.
  - I5b Um e-mail de login pertence a um único tenant: criar/redefinir acesso nunca
    reescreve o tenant de uma conta existente, e trocar a senha encerra as sessões.
    Enforced: `src/crm/auth.ts` `criarUsuarioCrm`, `encerrarSessoesDoUsuario`.
  - I6 Convite e link mágico são assinados com HMAC-SHA256 (chave = `ADMIN_API_KEY`), com
    validade e comparação em tempo constante. Enforced: `src/crm/convite.ts`
    `validarConvite`/`assinar`.
  - I6b Papéis e acesso por área dentro do escritório (Funil, Conversas, Casos, Intimações,
    Agenda, Demandas, Financeiro: "não vê / só vê / vê e edita"), conferido no servidor em
    toda rota pelo `auth()` central (padrão da rota → área; GET = ler). Financeiro também
    é mascarado nos resumos (casos, resumo do dia, painel). Gestão da
    equipe só pelo admin; ninguém muda o próprio papel/acesso nem se desativa; o tenant nunca
    fica sem admin ativo; membro desativado perde a sessão na hora. Conta sem papel = admin
    (compatível com contas antigas). Enforced: `src/crm/permissoes.ts`,
    `src/routes/crmFinanceiro.ts` `auth`, `src/routes/crmApi.ts` `semFinanceiro`,
    `src/routes/crmEquipe.ts`, `src/crm/auth.ts` `usuarioPorToken` (ativo).
- sinks: todo o banco do tenant, Storage, envio de WhatsApp em nome do escritório (responder/
  cobrar), push.

### S3 Aplicativo CRM servido (HTML+JS em arquivo único)
- paths: `src/routes/crmApp.ts`
- reached by: P2 (a página), P4 (os dados); exibe conteúdo originado de P1 e P3
- input: tudo que a API devolve é interpolado no DOM pelo cliente via `innerHTML`.
- invariants:
  - I7 Texto não confiável (mensagens, nomes, citações, teor de intimação, comentários) passa
    por `esc()` antes de entrar em HTML. `esc()` não protege valores dentro de string JS
    num `onclick` (o navegador decodifica a entidade antes de rodar): ali só entram
    valores de formato restrito (ids, caminhos `[A-Za-z0-9._/-]`). Enforced:
    `src/routes/crmApp.ts` `esc`, `renderMsg`.
  - I8 O HTML servido não contém segredo nenhum: as chaves vivem só em `process.env` do
    servidor. Enforced: `src/config.ts` (único leitor do ambiente).
- sinks: DOM do navegador do advogado; `localStorage` com o token de sessão.

### S4 Painel interno da agência
- paths: `src/routes/painel.ts`, `src/painel/equipe.ts`
- reached by: P5, P2 (tela de login)
- input: login da equipe; operação de conversas de todos os tenants.
- invariants:
  - I9 Rotas de dados do painel exigem sessão de equipe. Enforced: `src/routes/painel.ts`.
- sinks: leitura cross-tenant legítima (a agência atende todos), envio de mensagens.

### S5 Rotas administrativas
- paths: `src/routes/admin.ts`
- reached by: P6 (chave); P5 (token de equipe, papel `operador`, com lista de ações bloqueadas); P2 só recebe 401
- input: header `x-admin-key` ou `x-admin-token`; criação de tenant, convites, webhooks da Evolution, reativação.
- invariants:
  - I9c O painel da agência só baixa arquivos da pasta de SUPORTE do escritório
    (`<tenant>/suporte/…`, reporte de problema); anexos e documentos dos clientes do
    escritório nunca são servidos ao painel. Enforced: `src/routes/admin.ts`
    `GET /admin/suporte/:tenantId/arquivo` (regex do caminho + `urlObjeto`).
  - I10 A autorização do `/admin/*` decide pela rota que o roteador casou
    (`req.routeOptions.url`), nunca pelo texto cru de `req.url` — o roteador decodifica
    `%XX` no caminho e ignora a query string. Chaves comparadas em tempo constante;
    `GET /admin/auditoria` aceita também a chave só-leitura. Enforced:
    `src/routes/admin.ts` preHandler, `segredoIgual`.
  - I10b Nome de instância só aceita `[A-Za-z0-9_-]{1,64}` (vira caminho na Evolution
    API). Enforced: `src/routes/admin.ts` `INSTANCIA_OK`.
- sinks: criação/remoção de tenants, geração de convites (que viram acesso a S2), configuração
  de webhook na Evolution.

### S6 Radares de dados públicos (DJEN e DataJud)
- paths: `src/core/intimacoes.ts`, `src/core/radarProcessos.ts`
- reached by: P3 (conteúdo das respostas)
- input: JSON das APIs públicas do CNJ; teor de intimação (HTML que é removido), números de
  processo, nomes de movimentos.
- invariants:
  - I11 As URLs de consulta são fixas no código (hosts `comunicaapi.pje.jus.br` e
    `api-publica.datajud.cnj.jus.br`); nenhum input de usuário muda host ou protocolo.
    Enforced: `src/core/intimacoes.ts` `consultarDJEN`, `src/core/radarProcessos.ts`
    `aliasTribunal`.
  - I12 O que vem dessas APIs é exibido como texto (I7) e usado em upsert parametrizado com
    chave `tenant_id+djen_id`. Enforced: `src/core/intimacoes.ts` `sincronizarIntimacoes`.
- sinks: tabelas de intimações/movimentos, push, UI do CRM.

### S7 Motor de IA
- paths: `src/agent/*.ts`, `src/core/conversation.ts`
- reached by: P1 (texto que vira prompt), P7 (resposta do modelo)
- input: histórico da conversa; áudio transcrito.
- invariants:
  - I13 As ferramentas expostas ao modelo só agem na conversa/tenant corrente (ficha,
    agendamento, encaminhamento) — nenhuma executa código, faz fetch arbitrário ou toca outro
    tenant. Enforced: `src/agent/tools.ts`.
- sinks: resposta ao lead pelo WhatsApp, ficha do lead, notificações.

### S8 Infra e deploy
- paths: `Caddyfile`, `docker-compose.yml`, `Dockerfile`, `autodeploy.sh`, `juria.sh`, `.env.example`
- reached by: P6 (operador no VPS)
- input: variáveis do `.env`; commits com marcador `[deploy]` na branch rastreada.
- invariants:
  - I14 Só o Caddy expõe porta pública; app e Evolution escutam em 127.0.0.1.
    Enforced: `docker-compose.yml` (binds `127.0.0.1:…`).
  - I15 O autodeploy só aplica `git pull --ff-only` do remoto configurado e aborta com erro
    visível quando diverge. Enforced: `autodeploy.sh`.
- sinks: processo em produção.

## Global invariants
- G1 A única credencial de banco é a service-role do Supabase e ela nunca sai do servidor; o
  cliente não recebe chave nenhuma do Supabase. Enforced: `src/db/client.ts`, `src/config.ts`.
- G2 Segredos não entram no repositório: `.env` está no `.gitignore`; o exemplo usa
  placeholders. Enforced: `.gitignore`.
- G3 Acesso a dado de negócio passa pelo servidor e é filtrado por `tenant_id`; a RLS das
  migrações é defesa em profundidade, não o controle primário. Enforced: `src/routes/crmApi.ts`,
  `supabase/migrations/2026-12-12-blindagem.sql`.

<!-- Atualizado em 2026-12-14 com as correções da auditoria de segurança.
     Rascunho gerado por agente em 2026-12-13; vale como declaração do dono só depois de lido e
     corrigido por ele. Entradas marcadas (assumed) derivam dos ativos, não de decisão declarada. -->
