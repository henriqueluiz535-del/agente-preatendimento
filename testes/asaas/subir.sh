#!/bin/bash
# Sobe os 3 serviços de mentira (banco, WhatsApp, Asaas) + o servidor de verdade (dist) na porta 3998.
# uso: subir.sh migrado|pendente   (pendente = banco como era ANTES do SQL mais novo)
A="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$A/../.." && pwd)"; cd "$A"
pkill -f "$A/fakepg.js" 2>/dev/null; pkill -f "$A/fake-evo.js" 2>/dev/null; pkill -f "$A/fake-asaas.js" 2>/dev/null
[ -f app.pid ] && kill $(cat app.pid) 2>/dev/null; sleep 0.5; : > pg.log
nohup node "$A/fakepg.js" "$A/pg.log" ${1:-migrado} > pg.out 2>&1 &
nohup node "$A/fake-evo.js" > evo.out 2>&1 &
nohup node "$A/fake-asaas.js" > asaas.out 2>&1 &
sleep 0.7
cd "$REPO"
ADMIN_API_KEY=adminkey-de-teste-0123456789 SUPABASE_URL=http://127.0.0.1:54331 SUPABASE_SERVICE_ROLE_KEY=service-role-de-teste-abcdef EVOLUTION_API_URL=http://127.0.0.1:54410 EVOLUTION_API_KEY=evo ANTHROPIC_API_KEY=x LLM_PROVIDER=anthropic PORT=3998 PUBLIC_URL=http://127.0.0.1:3998 URL_EXTERNA=http://127.0.0.1:3998 ASAAS_URL_SANDBOX=http://127.0.0.1:54500/v3 ASAAS_URL_PRODUCAO=http://127.0.0.1:54500/v3 REGUA_CICLO_MS=${REGUA_CICLO_MS:-600000} REGUA_QUALQUER_HORA=true REGUA_INTERVALO_MS=60 LOG_LEVEL=info nohup node dist/index.js > "$A/app.log" 2>&1 &
echo $! > "$A/app.pid"
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; curl -s -m 1 http://127.0.0.1:3998/health | grep -q ok && { echo NO_AR; exit 0; }; done; echo FALHOU; tail -5 "$A/app.log"
