#!/bin/bash
# Sobe o banco de mentira das tarefas (54321), o WhatsApp de mentira (54400) e o servidor na porta 3999.
# uso: subir-dem.sh migrado|pendente
N="$(cd "$(dirname "$0")" && pwd)"; S="$(cd "$N/.." && pwd)"; REPO="$(cd "$S/.." && pwd)"
[ -f "$N/dem-pg.pid" ] && kill $(cat "$N/dem-pg.pid") 2>/dev/null
[ -f "$N/dem-evo.pid" ] && kill $(cat "$N/dem-evo.pid") 2>/dev/null
[ -f "$N/dem-app.pid" ] && kill $(cat "$N/dem-app.pid") 2>/dev/null
sleep 0.5; : > "$N/dem-pg.log"
nohup node "$N/fakepg-dem.js" "$N/dem-pg.log" ${1:-migrado} > "$N/dem-pg.out" 2>&1 & echo $! > "$N/dem-pg.pid"
nohup node "$N/fake-evo.js" "$S/evo.log" > "$N/dem-evo.out" 2>&1 & echo $! > "$N/dem-evo.pid"
sleep 0.7
cd "$REPO"
ADMIN_API_KEY=adminkey-de-teste-0123456789 SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=service-role-de-teste-abcdef EVOLUTION_API_URL=http://127.0.0.1:54400 EVOLUTION_API_KEY=evo ANTHROPIC_API_KEY=x LLM_PROVIDER=anthropic PORT=3999 PUBLIC_URL=http://127.0.0.1:3999 LOG_LEVEL=info nohup node dist/index.js > "$N/dem-app.log" 2>&1 &
echo $! > "$N/dem-app.pid"
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; curl -s -m 1 http://127.0.0.1:3999/health | grep -q ok && { echo NO_AR; exit 0; }; done; echo FALHOU; tail -5 "$N/dem-app.log"
