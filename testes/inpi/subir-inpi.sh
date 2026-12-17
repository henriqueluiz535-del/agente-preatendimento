#!/bin/bash
# Sobe o banco de mentira (54700), o INPI de mentira (54710) e o servidor de verdade (dist) na porta 3997.
# uso: subir-inpi.sh migrado|pendente   (pendente = banco como era ANTES do SQL do INPI)
A="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$A/../.." && pwd)"; cd "$A"
pkill -f "$A/fakepg-inpi.js" 2>/dev/null; pkill -f "$A/fake-inpi.js" 2>/dev/null
[ -f inpi-app.pid ] && kill $(cat inpi-app.pid) 2>/dev/null; sleep 0.5
rm -rf "$A/revistas-guardadas"
nohup node "$A/fakepg-inpi.js" ${1:-migrado} > pg.out 2>&1 &
nohup node "$A/fake-inpi.js" > inpi.out 2>&1 &
sleep 0.7
cd "$REPO"
ADMIN_API_KEY=adminkey-de-teste-0123456789 SUPABASE_URL=http://127.0.0.1:54700 SUPABASE_SERVICE_ROLE_KEY=service-role-de-teste-abcdef EVOLUTION_API_URL=http://127.0.0.1:54711 EVOLUTION_API_KEY=evo ANTHROPIC_API_KEY=x LLM_PROVIDER=anthropic PORT=3997 PUBLIC_URL=http://127.0.0.1:3997 \
INPI_MODULO=on INPI_PASTA="$A/revistas-guardadas" INPI_URL_BASE=http://127.0.0.1:54710 INPI_CICLO_MS=${INPI_CICLO_MS:-2000} INPI_INDICE_MS=1 INPI_ENTRE_MS=30 INPI_ESPERA_MS=60 INPI_PEDIDO_MS=150 INPI_FOLGA_MS=1500 INPI_AVISA_FALHAS=1 REGUA_CICLO_MS=600000 LOG_LEVEL=info nohup node dist/index.js > "$A/inpi-app.log" 2>&1 &
echo $! > "$A/inpi-app.pid"
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; curl -s -m 1 http://127.0.0.1:3997/health | grep -q ok && { echo NO_AR; exit 0; }; done; echo FALHOU; tail -5 "$A/inpi-app.log"
