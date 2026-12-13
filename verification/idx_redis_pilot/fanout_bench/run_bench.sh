#!/bin/bash
# usage: run_bench.sh NAME MODE CLIENTS RATE BURST_EVERY SECONDS
set -u; cd "$(dirname "$0")"; N=$1; MODE=$2; C=$3; RATE=$4; BURST=$5; S=$6; PY=${PY:-python3}
redis-cli -p 6390 -n 0 flushdb >/dev/null
STREAM_S=$((S+30)) taskset -c 0 $PY -m uvicorn gateway:app --host 127.0.0.1 --port 8099 --workers 1 --no-access-log --log-level warning & GW=$!
sleep 2
taskset -c 3 $PY publisher.py 100 3 0 >/dev/null   # warm the snapshot
half=$((C/2))
taskset -c 1 $PY clients.py $half $MODE $((S+5)) $N.c1.json 1 & C1=$!
taskset -c 2 $PY clients.py $((C-half)) $MODE $((S+5)) $N.c2.json 2 & C2=$!
sleep 3
( taskset -c 3 $PY publisher.py $RATE $S $BURST > $N.pub.json ) & PB=$!
# sample the gateway process: CPU % of one core and RSS
prev=0; echo "[]" > $N.gw.json; samples=()
for i in $(seq 1 $((S/5))); do
  sleep 5; st=$(cut -d' ' -f14,15 /proc/$GW/stat); cpu=$(( ${st% *} + ${st#* } ))
  rss=$(awk '/VmRSS/{print $2}' /proc/$GW/status); samples+=("{\"t\":$((i*5)),\"cpu_pct\":$(( (cpu-prev)*100/5/100 )),\"rss_mb\":$((rss/1024)),\"clients\":$(curl -s 127.0.0.1:8099/stats | python3 -c 'import sys,json;print(json.load(sys.stdin)["clients"])')}")
  prev=$cpu
done
wait $PB; wait $C1 $C2
( IFS=,; echo "[${samples[*]}]" > $N.gw.json )
kill $GW; wait $GW 2>/dev/null
python3 - "$N" <<'PY'
import json,sys
n=sys.argv[1]; a=json.load(open(n+".c1.json")); b=json.load(open(n+".c2.json")); g=json.load(open(n+".gw.json")); p=json.load(open(n+".pub.json"))
print(json.dumps({"run":n,"published":p["published"],"c1":a,"c2":b,"gw_cpu_pct_max":max(x["cpu_pct"] for x in g),"gw_cpu_pct_avg":round(sum(x["cpu_pct"] for x in g)/len(g)),"gw_rss_mb_max":max(x["rss_mb"] for x in g),"clients_seen":max(x["clients"] for x in g)}))
PY
