# Squad 1 — Reunião → Tarefas (HENRIQUECER)

Toda reunião gravada no Meet vira, em até ~15 minutos:

- **resumo** do que foi tratado e decidido;
- **tarefas** com responsável (Henrique, Isaac, Messias, Cliente ou IA), frente e prazo;
- **alertas**: verba a aprovar, risco de OAB, cliente insatisfeito, cobrança;
- **rascunho do recado** para o grupo do cliente ("o que combinamos e próximos passos") — um humano revisa antes de enviar;
- em **reunião de venda**: passagem de bastão para a operação + **feedback para quem vendeu** + resultado (fechou / proposta / follow-up / perdida).

Tudo vai para a planilha **"HENRIQUECER — Tarefas das reuniões"** (criada sozinha) e para o e-mail do time.

## Instalação (5 minutos, uma vez em cada Workspace)

Instale na conta que **cria as reuniões** (é no Drive dela que o Meet salva a transcrição):
uma vez no Workspace **comercial** e uma vez no Workspace da **operação**.

1. Abra **script.google.com** com essa conta → **Novo projeto**.
2. Apague o conteúdo do editor e cole o arquivo `Code.gs` inteiro. Salve (ícone de disquete).
3. Engrenagem **Configurações do projeto** → role até **Propriedades do script** → **Adicionar propriedade**:

   | Propriedade | Valor |
   |---|---|
   | `GEMINI_API_KEY` | a chave do Gemini (recomendado: uma chave só para isso, no mesmo projeto do AI Studio) |
   | `EMAILS` | e-mails que recebem o resumo, separados por vírgula |
   | `TIPO` | `comercial` no Workspace do comercial · `operacao` no da operação |

4. Volte ao editor, escolha a função **`instalar`** no menu de cima e clique em **Executar**.
   O Google pede autorização (Drive, Documentos, Planilhas, e-mail e acesso externo ao Gemini): **Permitir**.
5. Pronto. Ele já processa as transcrições das últimas 24h e depois roda sozinho a cada 10 minutos.

Para testar na hora com a reunião mais recente: função **`testarUltima`** → Executar.

## Fase 2 — WhatsApp do grupo da operação

Precisa de um número da agência conectado na Evolution (não pode ser número de escritório cliente)
e da rota `/admin/agencia/mensagem` na Júria. Depois é só preencher `JURIA_URL`, `JURIA_ADMIN_KEY`
e `GRUPO_OPERACAO` nas propriedades.

## Custo

Uma reunião de 1 hora custa centavos no Gemini (a transcrição entra uma vez só por reunião).
