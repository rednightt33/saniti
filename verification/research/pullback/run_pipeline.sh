#!/usr/bin/env bash
# The merged process for one setup, after `pipeline.py population` of its timeframe (SETUP_TEST_METHOD.md, "Proses gabungan"; the user 2026-12-19:
# "Kenapa nggak langsung drill dan kamus langsung dijadikan satu?", "Catat ya, kalau gitu drillnya mesti diulang.", "H1C+.").
# Steps: select the setup's signals, drill twice on all the data (drill1 without the index, drill2 with it; rules searched before
# DRILL_SPLIT and checked from it), then the dictionary, the independent check, the five-step filter, the groups, the capital,
# tests 1-4, the dictionary page. The handoff runs apart (handoff.py, handoff_check.py), with the user's words for it.
#   PY=<python with xgboost> IND=<indicator dir> MARKET=<market dir> SETUP_DESC="..." \
#     run_pipeline.sh SETUP_ID POPULATION_PKL WORK_DIR ["drill dict tests" or a part of it]
set -euo pipefail
SID=$1; POP=$2; W=$3; STEPS=${4:-"drill dict tests"}
HERE=$(cd "$(dirname "$0")" && pwd)
PY=${PY:-python3}; IND=${IND:?indicator dir}; MARKET=${MARKET:?market dir}
export SETUP=$SID SETUP_DESC=${SETUP_DESC:-$SID}
# the search part starts where the timeframe's data starts (metrics.TRAIN: 1h 2023, 4h 2020, 1D 2018); the check part is 2026
export DRILL_START=${DRILL_START:-$($PY -c "import json,sys; sys.path.insert(0,sys.argv[2]); from metrics import TRAIN; print(TRAIN[json.load(open(sys.argv[1])).get('tf', '1h')])" "${POP%.pkl}.json" "$HERE")}
export DRILL_SPLIT=${DRILL_SPLIT:-2026-01-01}
# the day after the last signal day of the population: every bar of the last day is read
export DRILL_END=${DRILL_END:-$($PY -c "import json,sys,pandas as pd; print((pd.Timestamp(json.load(open(sys.argv[1]))['last'][:10]) + pd.Timedelta(days=1)).strftime('%Y-%m-%d'))" "${POP%.pkl}.json")}
mkdir -p "$W/drill1" "$W/drill2"
D1="$W/drill1/drill_$SID.json:$W/drill1/model_$SID.json"; D2="$W/drill2/drill_$SID.json:$W/drill2/model_$SID.json"
if [[ " $STEPS " == *" drill "* ]]; then
  $PY -W ignore "$HERE/pipeline.py" select "$POP" "$SID" "$W"
  DROP_MKT=1 $PY -W ignore "$HERE/drill.py" "$POP" "$SID" "$W/drill1" "$IND" "$MARKET" > "$W/drill1/run.log" 2>&1 &
  $PY -W ignore "$HERE/drill.py" "$POP" "$SID" "$W/drill2" "$IND" "$MARKET" > "$W/drill2/run.log" 2>&1 &
  wait
fi
if [[ " $STEPS " == *" dict "* ]]; then
  $PY -W ignore "$HERE/dictionary.py" run "$W" "$IND" "$MARKET" "$D1" "$D2" > "$W/run.log" 2>&1
fi
if [[ " $STEPS " == *" tests "* ]]; then
  $PY -W ignore "$HERE/dictionary_filter.py" "$W" "$D1,$D2" > "$W/filter.log" 2>&1
  $PY -W ignore "$HERE/dictionary_verify.py" "$W" "${D1%%:*},${D2%%:*}" --all > "$W/verify.log" 2>&1
  $PY -W ignore "$HERE/dictionary_groups.py" "$W" "$D1,$D2" > "$W/groups.log" 2>&1
  $PY -W ignore "$HERE/portfolio.py" "$W" "$IND" "$D1,$D2" > "$W/portfolio.log" 2>&1
  $PY -W ignore "$HERE/portfolio_page.py" "$W" >> "$W/portfolio.log" 2>&1
  $PY -W ignore "$HERE/dictionary_tests.py" "$W" "$D1,$D2" > "$W/tests.log" 2>&1
  $PY -W ignore "$HERE/dictionary_page.py" "$W/dictionary.json" "$W/kamus_strategi_${SID/+/_plus}.html" > "$W/page.log" 2>&1
fi
echo done
