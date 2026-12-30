#!/bin/bash
# one read of the hour, tried again while another session's job runs; never shows an old answer
S=/tmp/claude-0/s/462163595906/scratchpad; cd $S/lean; export PATH=$S/rw/node_modules/.bin:$PATH; unset RAILWAY_TOKEN; rm -f $S/watch/last.log $S/watch/out.txt
for i in $(seq 1 ${TRIES:-12}); do o=$(RUN_JOB_POLL_ROUNDS=6 RUN_JOB_EXTRA_VARS='AI_ENGINE_KEY=${{ai-trader-engine.AI_ENGINE_KEY}}' timeout 200 scripts/onboarding/run_job.sh $S/watch/hour.py $S/watch/params.json $S/watch/last.log 2>&1 | grep -E "JOB_EXIT|VAR_|BUSY|FAILED" | cut -c1-100 | tr '\n' ' '); echo "$(date -u +%H:%M) $o"; echo "$o" | grep -q "JOB_EXIT 0" && break; sleep 45; done
[ -f $S/watch/last.log ] && python3 $S/watch/show.py > $S/watch/out.txt && wc -c < $S/watch/out.txt
