#!/bin/bash
# Sobe o banco de mentira (54800), o Diário de mentira (54810) e o servidor de verdade (dist) na porta 3996.
# uso: subir-oab.sh migrado|pendente   (pendente = banco como era ANTES do SQL das OABs adicionais)
A="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$A/../.." && pwd)"; cd "$A"
pkill -f "$A/fakepg-oab.js" 2>/dev/null; pkill -f "$A/fake-djen.js" 2>/dev/null
[ -f oab-app.pid ] && kill $(cat oab-app.pid) 2>/dev/null; sleep 0.5
nohup node "$A/fakepg-oab.js" ${1:-migrado} > pg.out 2>&1 &
nohup node "$A/fake-djen.js" > djen.out 2>&1 &
sleep 0.7
cd "$REPO"
ADMIN_API_KEY=adminkey-de-teste-0123456789 SUPABASE_URL=http://127.0.0.1:54800 SUPABASE_SERVICE_ROLE_KEY=service-role-de-teste-abcdef EVOLUTION_API_URL=http://127.0.0.1:54811 EVOLUTION_API_KEY=evo ANTHROPIC_API_KEY=x LLM_PROVIDER=anthropic PORT=3996 PUBLIC_URL=http://127.0.0.1:3996 \
DJEN_URL_BASE=http://127.0.0.1:54810/api DJEN_ENTRE_MS=30 DJEN_SYNC_MIN_MS=${DJEN_SYNC_MIN_MS:-0} DJEN_CICLO_MS=${DJEN_CICLO_MS:-600000} INPI_ROTINA=off MENSALIDADES=off REGUA_CICLO_MS=600000 LOG_LEVEL=info nohup node dist/index.js > "$A/oab-app.log" 2>&1 &
echo $! > "$A/oab-app.pid"
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; curl -s -m 1 http://127.0.0.1:3996/health | grep -q ok && { echo NO_AR; exit 0; }; done; echo FALHOU; tail -5 "$A/oab-app.log"
