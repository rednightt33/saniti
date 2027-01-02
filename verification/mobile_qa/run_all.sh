#!/bin/bash
# all pages at one size, three at a time: run_all.sh <WxH> <seconds a page> <out> [pages]
size=$1; secs=$2; out=$3; shift 3; pages=${@:-overview sector watchlist broker_pnl radar corp_actions screener backtest admin alerts leaderboard pattern_scan strategy_monitor terminal ai_screener}
cd "$(dirname "$0")"; mkdir -p "$out"
one() { timeout $((secs+90)) node --experimental-strip-types --no-warnings crawl.mjs "$1" "$size" "$secs" "$out" > "$out/$(echo "$1" | tr -c 'a-z0-9\n' _)_$size.txt" 2>&1; }
export -f one; export secs size out
printf '%s\n' $pages | xargs -P 3 -I{} bash -c 'one {}'
grep -h "^DONE\|^STOPPED" "$out"/*_$size.txt
