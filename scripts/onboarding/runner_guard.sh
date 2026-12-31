# The one check that orc-test-runner is free before a job starts (ERRORS M210, M227, M322). Sourced by every script that
# starts a runner job: scripts/onboarding/run_job.sh and verification/screener/jobs/run_terminal_check.sh. It defines
# functions only.
#
# A new deployment replaces the one running, so a job starts only when the latest deployment has finished:
#   - its log, from its latest container start, holds JOB_EXIT <code>, which the Dockerfiles' wrapper prints after every
#     job whatever the job prints (M322, user go 2026-11-01). Since 2026-11-01 the runner never restarts a job (restart
#     policy NEVER, user "OK"), so a failed job (JOB_EXIT non-zero) has finished too;
#   - or, for a job started before the wrapper, JOB_DONE, a Traceback or an orc-test-runner suite's OTR "done";
#   - or its deployment ended (FAILED, CRASHED, REMOVED, SKIPPED);
#   - or Railway itself says that its container has stopped (`stopped` below), whatever its log holds: above 500 lines a second
#     Railway drops lines, the end line too, and the runner stayed locked for every session (ERRORS M1718).

# the log lines from the latest "Starting Container" on (the whole log when there is none). A "Starting Container" that
# is the log's last line, with a JOB_EXIT line after the start before it, is the start of that same job logged late, not
# a new start: Railway stamps it after the output of a job that ends within its first second, and lines of one second
# come in any order (ERRORS M341: 4bee3798, right after JOB_EXIT; M415: 37c7a5b6, JOB_EXIT 0 then MIG, OUT, JOB_DONE,
# then the start, all at 15:02:59).
last_start() { awk '{all[++m]=$0}
  END{if (m > 1 && all[m] ~ /Starting Container/)
        for (j = m - 1; j >= 1 && all[j] !~ /Starting Container/; j--) if (all[j] ~ /JOB_EXIT [0-9]*$/) { m--; break }
      for(i=1;i<=m;i++){ if (all[i] ~ /Starting Container/) n=0; l[++n]=all[i] }
      for(i=1;i<=n;i++) print l[i]}'; }
# stdin is a job's log: has its latest start finished?
finished() { last_start | grep -q 'JOB_EXIT [0-9]*$\|JOB_DONE\|Traceback\|OTR {"event": "done"'; }
# a job log file has an end line (the poll's stop condition: success or failure)
ended() { grep -q 'JOB_EXIT\|JOB_DONE\|Traceback' "$1"; }

# ERRORS M589: with both RAILWAY_TOKEN and RAILWAY_API_TOKEN set, the CLI uses RAILWAY_TOKEN as a project token; where
# that credential is not one ("Project Token not found"), every call fails ("Failed to get data from GraphQL response")
# though RAILWAY_API_TOKEN alone works. railway_credential <project> <environment> <service> keeps RAILWAY_TOKEN only
# when a read works with it, else unsets it for the rest of the calling script (RAILWAY_API_TOKEN then answers) and
# says so (RAILWAY_CREDENTIAL api_token); nothing is printed of either value.
railway_credential() {
  [ -n "${RAILWAY_TOKEN:-}" ] && [ -n "${RAILWAY_API_TOKEN:-}" ] || return 0
  timeout 60 railway deployment list -p "$1" -e "$2" -s "$3" --json >/dev/null 2>&1 && return 0
  if (unset RAILWAY_TOKEN; timeout 60 railway deployment list -p "$1" -e "$2" -s "$3" --json >/dev/null 2>&1); then
    unset RAILWAY_TOKEN; echo "RAILWAY_CREDENTIAL api_token (RAILWAY_TOKEN refused here, ERRORS M589)"
  fi
}
# runner_free <project> <environment> <service>: returns 0 when a job may start, else prints RUNNER_BUSY (or
# DEPLOYMENT_LIST_FAILED) and returns 5
runner_free() {
  local latest last_id last_status
  railway_credential "$1" "$2" "$3"
  latest=$(timeout 60 railway deployment list -p "$1" -e "$2" -s "$3" --json 2>/dev/null \
    | python3 -c "import sys,json;d=json.load(sys.stdin);print(d[0]['id'],d[0]['status']) if d else print('none none')" 2>/dev/null)
  [ -n "$latest" ] || { echo "DEPLOYMENT_LIST_FAILED"; return 5; }
  last_id=${latest% *}; last_status=${latest#* }
  [ "$last_id" = none ] && return 0
  # ERRORS M1501: a job's script reads the log to its end and only then takes its variable off the runner, some 20 to 90 s after
  # JOB_EXIT; a job set up in between lost its DATABASE_URL to that clean-up. A variable still there means a script still at work
  held "$1" "$2" "$3" && { echo "RUNNER_BUSY $last_id: the script of the last job has not taken its variable off yet (ERRORS M1501)"; return 5; }
  case "$last_status" in
    FAILED|CRASHED|REMOVED|SKIPPED) return 0 ;;
    SUCCESS)
      timeout 60 railway logs "$last_id" -p "$1" -s "$3" -e "$2" --deployment --lines 5000 2>&1 | finished && return 0
      stopped "$1" "$2" "$3" "$last_id" && return 0
      echo "RUNNER_BUSY $last_id: its job has not finished; wait for JOB_EXIT (ERRORS M210/M227/M322)"; return 5 ;;
    *) echo "RUNNER_BUSY $last_id ($last_status): wait until it finishes (ERRORS M210/M227)"; return 5 ;;
  esac
}
# held <project> <environment> <service>: a runner job's own variable is on the service and the last job started within 15 minutes
# (later it is left over from a script that was stopped, and the next job sets and removes it). Names only; no value is printed
held() {
  timeout 60 railway deployment list -p "$1" -e "$2" -s "$3" --json 2>/dev/null \
    | python3 -c "import sys,json,datetime as D;d=json.load(sys.stdin);t=D.datetime.fromisoformat(d[0]['createdAt'].replace('Z','+00:00'));sys.exit(0 if D.datetime.now(D.timezone.utc)-t<D.timedelta(minutes=15) else 1)" 2>/dev/null \
    && timeout 60 railway variable list -p "$1" -e "$2" -s "$3" --json 2>/dev/null \
    | python3 -c "import sys,json;sys.exit(0 if {'DATABASE_URL','TERMINAL_PROXY_KEY'}&set(json.load(sys.stdin)) else 1)" 2>/dev/null
}
# ERRORS M1501: two sessions that find the runner free within the same seconds both start; Railway keeps the later deployment and
# removes the earlier, whose log then never gets an end line. replaced <project> <environment> <service> <deployment>: returns 0
# when that deployment was removed (the caller reads its log once more: a job that ended first was not cut)
replaced() {
  timeout 60 railway deployment list -p "$1" -e "$2" -s "$3" --json 2>/dev/null \
    | python3 -c "import sys,json;d=json.load(sys.stdin);sys.exit(0 if any(x['id']==sys.argv[1] and x['status']=='REMOVED' for x in d) else 1)" "$4" 2>/dev/null
}
# ERRORS M1718: the log is what Railway kept of a job, not the job. stopped <project> <environment> <service> <deployment>: returns 0
# when Railway says the container of that deployment, the service's latest, has stopped. An answer without it (another CLI, no
# answer) says nothing, and the log alone decides
stopped() {
  timeout 60 railway service status -p "$1" -e "$2" -s "$3" --json 2>/dev/null \
    | python3 -c "import sys,json;d=json.load(sys.stdin);sys.exit(0 if d.get('deploymentId')==sys.argv[1] and d.get('status')=='SUCCESS' and d.get('stopped') is True else 1)" "$4" 2>/dev/null
}
