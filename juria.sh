#!/usr/bin/env bash
# ============================================================
# Assistente de manutenção da Júria (HENRIQUECER)
# Uso:  bash juria.sh [comando]
#
#   bash juria.sh status        -> mostra se está tudo no ar
#   bash juria.sh logs          -> últimas linhas do log da Júria
#   bash juria.sh atualizar     -> puxa código novo e reconstrói a Júria
#   bash juria.sh reiniciar     -> reinicia a Júria
#   bash juria.sh chave-claude  -> troca a chave da Anthropic (pergunta e valida)
#   bash juria.sh chave-groq    -> troca a chave do Groq (áudio)
#   bash juria.sh modelo        -> alterna o modelo do Claude (haiku/sonnet)
#   bash juria.sh chave-gemini  -> grava a chave do Gemini, testa e liga o Gemini
#   bash juria.sh cerebro       -> alterna a IA da Júria (gemini/claude)
#   bash juria.sh auditoria     -> custo da IA (7 dias) e chave só-leitura p/ o Claude
#   bash juria.sh autodeploy    -> ativa a atualização automática (a cada 5 min)
# ============================================================
set -u
cd "$(dirname "$0")"

# Remove espaços e caracteres invisíveis/estranhos de um valor colado.
limpar() { printf '%s' "$1" | tr -d '[:space:]' | tr -cd '\40-\176'; }

# Substitui (ou adiciona) NOME=VALOR no .env, sem duplicar.
definir_env() {
  local nome="$1" valor="$2"
  touch .env
  grep -v "^${nome}=" .env > .env.tmp || true
  mv .env.tmp .env
  printf '%s=%s\n' "$nome" "$valor" >> .env
}

aplicar_e_conferir() {
  echo "🔄 Aplicando e reiniciando a Júria..."
  docker compose up -d juria >/dev/null 2>&1
  echo "⏳ Aguardando a Júria subir..."
  # Verifica o endpoint de saúde de verdade (até ~30s), em vez de olhar o log.
  local tentativa=1
  while [ "$tentativa" -le 10 ]; do
    if curl -sf -m 3 http://127.0.0.1:8080/health 2>/dev/null | grep -q '"ok"'; then
      echo "✅ Júria no ar! Tudo certo."
      return 0
    fi
    sleep 3
    tentativa=$((tentativa + 1))
  done
  echo "⚠️  A Júria não respondeu ao teste de saúde após 30s. Últimas linhas do log:"
  docker compose logs --tail 15 juria
}

case "${1:-ajuda}" in
  status)
    docker compose ps
    ;;
  logs)
    docker compose logs --tail 40 juria
    ;;
  reiniciar)
    docker compose restart juria && echo "✅ Júria reiniciada."
    ;;
  atualizar)
    echo "⬇️  Baixando código novo..."
    git pull
    echo "🔨 Reconstruindo a Júria (pode levar alguns minutos)..."
    docker compose up -d --build juria
    aplicar_e_conferir
    ;;
  chave-claude)
    printf "Cole a chave da Anthropic (começa com sk-ant-) e aperte Enter:\n> "
    read -r chave
    chave=$(limpar "$chave")
    case "$chave" in
      sk-ant-*) ;;
      *) echo "❌ Isso não parece uma chave válida (deve começar com sk-ant-). Nada foi alterado."; exit 1 ;;
    esac
    definir_env ANTHROPIC_API_KEY "$chave"
    echo "✅ Chave da Anthropic gravada."
    aplicar_e_conferir
    ;;
  chave-groq)
    printf "Cole a chave do Groq (começa com gsk_) e aperte Enter:\n> "
    read -r chave
    chave=$(limpar "$chave")
    case "$chave" in
      gsk_*) ;;
      *) echo "❌ Isso não parece uma chave válida (deve começar com gsk_). Nada foi alterado."; exit 1 ;;
    esac
    definir_env TRANSCRICAO_API_KEY "$chave"
    echo "✅ Chave do Groq gravada."
    aplicar_e_conferir
    ;;
  modelo)
    atual=$(grep '^ANTHROPIC_MODEL=' .env 2>/dev/null | cut -d= -f2)
    echo "Modelo atual: ${atual:-claude-haiku-4-5}"
    echo ""
    echo "  1) claude-haiku-4-5  (mais barato e rápido — recomendado p/ triagem)"
    echo "  2) claude-sonnet-5   (mais inteligente — ~3x o custo)"
    printf "Escolha 1 ou 2 e aperte Enter: "
    read -r opcao
    case "$opcao" in
      1) definir_env ANTHROPIC_MODEL "claude-haiku-4-5"; echo "✅ Modelo: Haiku 4.5" ;;
      2) definir_env ANTHROPIC_MODEL "claude-sonnet-5"; echo "✅ Modelo: Sonnet" ;;
      *) echo "Opção inválida. Nada foi alterado."; exit 1 ;;
    esac
    aplicar_e_conferir
    ;;
  chave-gemini)
    printf "Cole a chave do Gemini (começa com AIza ou AQ.) e aperte Enter:\n> "
    read -r chave
    chave=$(limpar "$chave")
    case "$chave" in
      AIza*|AQ.*) ;;
      *) echo "❌ Isso não parece uma chave do Gemini (deve começar com AIza ou AQ.). Nada foi alterado."; exit 1 ;;
    esac
    definir_env GEMINI_API_KEY "$chave"
    echo "✅ Chave do Gemini gravada."
    echo "🧪 Testando a Júria no Gemini dentro do servidor (nenhum cliente é afetado)..."
    resultado=$(echo "boa tarde, fui demitido e não me pagaram nada" | docker compose exec -T \
      -e LLM_PROVIDER=gemini -e LLM_FALLBACK=false -e GEMINI_API_KEY="$chave" \
      juria node dist/scripts/chat.js 2>&1)
    echo "$resultado" | grep -E "Júria:|\[gemini|Erro" | head -5
    if echo "$resultado" | grep -q "\[gemini"; then
      definir_env LLM_PROVIDER gemini
      definir_env LLM_FALLBACK true
      echo "✅ Teste passou. Ligando a Júria no Gemini (o Claude fica de reserva)."
      aplicar_e_conferir
    else
      echo "❌ O teste no Gemini falhou. A Júria CONTINUA no Claude, nada mudou para os clientes."
      echo "   Copie as linhas acima e mande para o Claude."
      exit 1
    fi
    ;;
  cerebro)
    atual=$(grep '^LLM_PROVIDER=' .env 2>/dev/null | cut -d= -f2)
    echo "IA atual da Júria: ${atual:-anthropic}"
    echo ""
    echo "  1) gemini     (custo baixo — Claude fica de reserva)"
    echo "  2) anthropic  (Claude, como era antes)"
    printf "Escolha 1 ou 2 e aperte Enter: "
    read -r opcao
    case "$opcao" in
      1) grep -q '^GEMINI_API_KEY=.' .env || { echo "❌ Falta a chave do Gemini. Rode: bash juria.sh chave-gemini"; exit 1; }
         definir_env LLM_PROVIDER gemini; echo "✅ IA: Gemini" ;;
      2) definir_env LLM_PROVIDER anthropic; echo "✅ IA: Claude" ;;
      *) echo "Opção inválida. Nada foi alterado."; exit 1 ;;
    esac
    aplicar_e_conferir
    ;;
  auditoria)
    # Cria a chave só-leitura da auditoria (se não existir) e mostra o relatório.
    if ! grep -q '^AUDITORIA_API_KEY=.' .env; then
      definir_env AUDITORIA_API_KEY "$(openssl rand -hex 24)"
      aplicar_e_conferir
    fi
    chave=$(grep '^AUDITORIA_API_KEY=' .env | cut -d= -f2-)
    dominio=$(grep '^DOMINIO=' .env | cut -d= -f2-)
    echo ""
    echo "📊 Custo da IA nos últimos 7 dias:"
    curl -s -m 60 -H "x-auditoria-key: $chave" "http://127.0.0.1:8080/admin/auditoria?dias=7" \
      | grep -o '"custo_total_brl":[^,]*\|"projecao_mes_brl":[^,]*\|"fonte":"[^"]*"\|"alertas":\[[^]]*\]'
    echo ""
    echo "🔑 Para o Claude acompanhar sozinho, cole no formulário seguro dele:"
    echo "   Site (host): ${dominio:-<sem DOMINIO no .env>}"
    echo "   Cabeçalho:   x-auditoria-key"
    echo "   Chave:       $chave"
    echo "   (Essa chave só LÊ o relatório de custo — não altera nada.)"
    echo "   ⚠️ Não mande PRINT desta parte para ninguém (nem no chat do Claude) — só no formulário."
    ;;
  autodeploy)
    if ! command -v crontab >/dev/null 2>&1; then
      echo "Instalando o agendador (cron)..."
      apt-get install -y cron >/dev/null 2>&1 || { echo "❌ Não consegui instalar o cron. Rode: apt install cron"; exit 1; }
    fi
    chmod +x autodeploy.sh
    ( crontab -l 2>/dev/null | grep -v 'autodeploy.sh' ; echo "*/5 * * * * bash $PWD/autodeploy.sh" ) | crontab -
    echo "✅ Auto-deploy ativado! O servidor verifica novidades a cada 5 minutos"
    echo "   e aplica sozinho as versões marcadas como prontas."
    echo "   Acompanhe em: $PWD/autodeploy.log"
    ;;
  ajuda|*)
    sed -n '2,17p' "$0"
    ;;
esac
