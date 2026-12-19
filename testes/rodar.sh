#!/bin/bash
# Bateria completa antes de publicar — uma suíte por vez. Não publica nada e não toca em produção.
# uso:  testes/rodar.sh            (roda tudo; leva uns 10 minutos)
#       testes/rodar.sh tela       (só os testes de tela)
#       testes/rodar.sh servidor   (só os testes de servidor)
# Resultado: uma linha por suíte (rc=0 e fail=0 = passou) e "FIM" no final. Detalhes em testes/bateria-out/.
S="$(cd "$(dirname "$0")" && pwd)"; R="$(cd "$S/.." && pwd)"; O="$S/bateria-out"; SO="${1:-tudo}"
mkdir -p "$O" "$S/fh"
export BAT_DIR="$S" REPO_DIR="$R"
roda(){ # nome, comando...
  local n=$1; shift
  ( "$@" ) > "$O/$n.txt" 2>&1; local rc=$?
  local p=$(grep -c "PASS\|✓\|^ok" "$O/$n.txt"); local f=$(grep -c "FAIL\|FALHOU\|✗\|Error:" "$O/$n.txt")
  echo "[$n] rc=$rc pass=$p fail=$f | $(tail -1 "$O/$n.txt" | cut -c1-110)"
}
servidor_estatico(){ curl -s -o /dev/null -m 2 http://127.0.0.1:8099/crm-43.html || { nohup python3 -m http.server 8099 --directory "$S" > "$O/http.txt" 2>&1 & sleep 1; }; }
cd "$R"
roda tsc npx tsc --noEmit
roda build npm run build
# os testes de tela marcam o tour e as novidades como "já vistos" na versão atual do código
VER=$(grep -o "var VERSAO='[0-9.]*'" "$R/src/routes/crmApp.ts" | grep -o "[0-9][0-9.]*" | tail -1)
[ -n "$VER" ] && sed -i -E "s/(crm_(tour|nov)_visto', ')[0-9.]+'/\1$VER'/g" "$S"/n1/*.js "$S"/audit2/*.js
echo "[versao] $VER"
if [ "$SO" = tudo ] || [ "$SO" = tela ]; then
  node "$S/n1/dump.mjs" > "$S/crm-43.html" 2> "$O/dump.err"; echo "[dump] bytes=$(wc -c < "$S/crm-43.html")"
  python3 - "$S" <<'PY'
import re,sys
S=sys.argv[1]
h=open(S+'/crm-43.html',encoding='utf-8').read()
open(S+'/app-chk.js','w',encoding='utf-8').write(max(re.findall(r'<script[^>]*>(.*?)</script>',h,re.S),key=len))
PY
  roda nodecheck node --check "$S/app-chk.js"
  # a biblioteca de print da tela (Reportar problema): o servidor de verdade serve em /crm/print.js
  mkdir -p "$S/crm" && cp "$R/node_modules/html2canvas/dist/html2canvas.min.js" "$S/crm/print.js"
  servidor_estatico
  echo "[http8099] $(curl -s -o /dev/null -m 3 -w '%{http_code}' http://127.0.0.1:8099/crm-43.html)"
  cd "$S/n1"
  for t in teste teste-chat teste-asaas teste-clipe teste-fin teste-menu teste-painel teste-equipe teste-reporte teste-demandas teste-v271 teste-aviso teste-audio-esc teste-fechar teste-fech-hon teste-conv-celular teste-inpi teste-oab-inicio teste-funil-arraste teste-janela teste-parcelas teste-audiencia teste-ficha-conversa teste-mensal teste-anexo teste-transferir teste-oabs; do
    servidor_estatico
    roda $t node "$S/n1/$t.js"
  done
  cd "$S/audit2"; roda varredura node "$S/audit2/varredura.js"; cd "$R"; roda rotas python3 "$S/audit2/rotas2.py"
fi
if [ "$SO" = tudo ] || [ "$SO" = servidor ]; then
  cd "$S/asaas"
  REGUA_CICLO_MS=2500 ./subir.sh migrado > "$O/subir1.txt" 2>&1; roda asaas-migrado node teste.mjs migrado
  ./subir.sh migrado > "$O/subir2.txt" 2>&1; roda hist-migrado node t-hist.mjs migrado; roda push node t-push.mjs
  ./subir.sh migrado > "$O/subir3.txt" 2>&1; roda cliente node t-cliente.mjs
  ./subir.sh migrado > "$O/subir4.txt" 2>&1; roda fechar-migrado node t-fechar.mjs migrado
  VIGIA_WEBHOOK=consertar VIGIA_WEBHOOK_MS=2000 REGUA_CICLO_MS=2000 ./subir.sh migrado > "$O/subir4b.txt" 2>&1; roda vigia node t-vigia.mjs
  VIGIA_WEBHOOK_MS=2000 REGUA_CICLO_MS=2000 ./subir.sh migrado > "$O/subir4c.txt" 2>&1; roda vigia-obs node t-vigia-obs.mjs
  MENSALIDADES_CICLO_MS=2000 MENSALIDADE_REPETIR_MS=2000 ./subir.sh migrado > "$O/subir4d.txt" 2>&1; roda mensal-migrado node t-mensal.mjs migrado
  MENSALIDADES_CICLO_MS=2000 ./subir.sh semmensal > "$O/subir4e.txt" 2>&1; roda mensal-pendente node t-mensal.mjs semmensal
  ./subir.sh migrado > "$O/subir4f.txt" 2>&1; roda transferir-migrado node t-transferir.mjs migrado
  ./subir.sh sematend > "$O/subir4g.txt" 2>&1; roda transferir-pendente node t-transferir.mjs sematend
  cd "$S/inpi"; ./subir-inpi.sh migrado > "$O/subir-inpi1.txt" 2>&1; roda inpi-migrado node t-inpi.mjs migrado
  ./subir-inpi.sh pendente > "$O/subir-inpi2.txt" 2>&1; roda inpi-pendente node t-inpi.mjs pendente
  pkill -f "$S/inpi/fake" 2>/dev/null; [ -f "$S/inpi/inpi-app.pid" ] && kill $(cat "$S/inpi/inpi-app.pid") 2>/dev/null
  cd "$S/oab"; DJEN_CICLO_MS=2000 ./subir-oab.sh migrado > "$O/subir-oab1.txt" 2>&1; roda oab-migrado node t-oab.mjs migrado
  DJEN_SYNC_MIN_MS=60000 ./subir-oab.sh pendente > "$O/subir-oab2.txt" 2>&1; roda oab-pendente node t-oab.mjs pendente
  pkill -f "$S/oab/fake" 2>/dev/null; [ -f "$S/oab/oab-app.pid" ] && kill $(cat "$S/oab/oab-app.pid") 2>/dev/null
  cd "$S/asaas"
  # a IA de mentira usa a porta 54600, que o sistema às vezes empresta por um instante a outra conexão:
  # se não subir de primeira, espera e tenta de novo (senão a suíte seguinte cai sem ter testado nada)
  pkill -f fake-llm.js
  for tent in 1 2 3 4 5 6; do
    nohup node "$S/asaas/fake-llm.js" > "$S/asaas/llm.out" 2>&1 & sleep 0.8
    grep -q EADDRINUSE "$S/asaas/llm.out" || break
    sleep 2
  done
  ANTHROPIC_BASE_URL=http://127.0.0.1:54600 ./subir.sh migrado > "$O/subir5.txt" 2>&1; roda juria-cliente node t-juria-cliente.mjs
  REGUA_CICLO_MS=2500 ./subir.sh pendente > "$O/subir6.txt" 2>&1; roda asaas-pendente node teste.mjs pendente
  ./subir.sh pendente > "$O/subir7.txt" 2>&1; roda hist-pendente node t-hist.mjs pendente; roda fechar-pendente node t-fechar.mjs pendente
  cd "$S/n1"
  ./subir-dem.sh migrado > "$O/subir8.txt" 2>&1; roda tarefas-migrado node teste-dem-servidor.mjs migrado
  ./subir-dem.sh pendente > "$O/subir9.txt" 2>&1; roda tarefas-pendente node teste-dem-servidor.mjs pendente
  ./subir-dem.sh migrado > "$O/subir10.txt" 2>&1; roda anexo-migrado node teste-anexo-servidor.mjs migrado
  ./subir-dem.sh semanexo > "$O/subir11.txt" 2>&1; roda anexo-pendente node teste-anexo-servidor.mjs semanexo
  # desliga o que subiu
  pkill -f "$S/asaas/fake" 2>/dev/null; pkill -f fake-llm.js 2>/dev/null; pkill -f "$S/n1/fake" 2>/dev/null
  for f in "$S/asaas/app.pid" "$S/n1/dem-app.pid" "$S/n1/dem-pg.pid" "$S/n1/dem-evo.pid"; do [ -f "$f" ] && kill $(cat "$f") 2>/dev/null; done
fi
echo FIM
