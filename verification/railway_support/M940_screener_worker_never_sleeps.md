# Railway support: screener-worker kept awake by 30-second requests from its own host (ERRORS M940)

Status: **the first draft was sent by the user (2026-12-18); Railway's answer is section 2b.** The user 2026-12-18 (UD463, option C): "Opsi C bisa dibuat, siapkan draft emailnya dan
documentations necessary, nanti." It is sent only with the user's yes for that sending (a Railway support thread, or the
user's own email to Railway); nothing in this file is sent by an agent on its own. Before sending, re-read section 3 for
whether the 30-second requests came back (the evidence below ends 2026-12-18 06:25 UTC).

## 1. In plain words (for the user)

The screener-worker is set to sleep when nobody uses it (Railway "Serverless"). From 16 Dec 16:14 UTC to 18 Dec 05:50 UTC it
never slept and held about 1.5 GB. Our code was idle: it stopped its own polling and received no work for hours. Railway's
own network log shows a request every 30 seconds coming from the address of the Railway machine the worker ran on, the same
address that sends Railway's deploy health checks. No service of ours sends it, the worker has no public address and the
project has no Railway monitor. So the cause is on Railway's side, and only Railway can say what sends it. The redeploy of
18 Dec 05:49 UTC put the worker on another machine without these requests, and it slept at 06:19 UTC; it may come back on
a later deploy (three deployments in a row had it).

## 2. The draft message (English, for Railway support)

**Subject:** Serverless service never sleeps: inbound request every 30 s from the replica's own host gateway (Metal, sfo)

Hello Railway team,

One of our services has App Sleeping (Serverless) enabled but did not sleep for about 37 hours, because something inside
Railway's platform sent it an HTTP request every 30 seconds. We would like to know what sends these requests, and how to
stop them for a sleep-enabled service.

- Project `8aef1702-030b-49cb-9df7-5ac2e0a42691`, environment `dev` (`4d3e5af2-302b-4a2e-84e2-7d7476d6ff49`)
- Service `screener-worker` (`bad6feef-aba6-4520-b0ad-8be4ed093f1c`), region sfo, Metal hosts, `sleepApplication: true`,
  healthcheck `/ready` (timeout 300 s), one replica, no public domain, no TCP proxy, no monitors.

**What we see (railql `flows{service=screener-worker direction=ingress dst_port=8080}`):**

| Deployment | Replica's host | Deploy health checks (656 bytes, 6 packets) | 30-second requests (465 bytes, 4 packets, then 86 bytes 6 s later) |
|---|---|---|---|
| `fbe7b073-67be-49bc-a310-c6ba05d0c1aa` (2026-12-16 16:14 UTC) | Metal | — (no flows kept for that period) | memory never dropped until it was replaced (no sleep) |
| `2509c055-7162-44cf-8433-1e292fb37c15` (2026-12-17 12:57 UTC) | `d000:269` | from `fd12:0:8:0:d000:269:8000:1`, 12:57:50 to 12:58:52 | from the same `fd12:0:8:0:d000:269:8000:1`, every 30.000 s from 12:58:30 until the replica was removed (last 18:05:06) |
| `6bf853cc-3d93-4736-be02-6c40ca0788c7` (2026-12-17 18:03 UTC) | `d000:26f` | from `fd12:0:8:0:d000:26f:8000:1`, 18:04:14 to 18:04:45 | from the same `fd12:0:8:0:d000:26f:8000:1`, every 30.000 s from 18:04:57 to 2026-12-18 05:50:27 (when it was replaced) |
| `1574c984-8155-4eff-9881-e3e6d93ca92f` (2026-12-18 05:49 UTC) | `d000:19c` | from `fd12:0:8:0:d000:19c:8000:1`, 05:49:54 to 05:50:26 | **none**; the service slept at 06:19:33 UTC (status `SLEEPING`) |

- The source of the 30-second requests is the gateway address of the replica's own host (the same address that sent the
  deploy health checks), shown with peer `00000000-0000-0000-0000-000000000000`. The replica's replies go out as egress to
  `::ffff:100.64.0.1`.
- No other service in the project has an egress flow to this service at those times.
- Our application was idle the whole time: from 2026-12-17 18:09 to 2026-12-18 05:24 UTC it made no outbound request (its
  own data polling was paused) and received no request on its API routes. Its memory metric shows 1.54 GB without a gap
  from 18:30 to 05:30 UTC, i.e. it never slept.
- Before 2026-12-16 16:14 UTC the same service slept normally many times a day (also on a Metal host, deployment
  `99489537-c7ad-4a63-b818-f492107f09d5`), and the code between that deployment and `fbe7b073` differs only in a
  13-line change unrelated to networking.
- Another sleep-enabled service of ours on Metal in the same region (`backtest-worker`, `9156a5c3-c8a4-49b8-9172-ea6eb95157d2`)
  receives no such requests and sleeps normally.

**Our questions:**

1. What component of the platform sends a request every 30 seconds from the host gateway (`fd12:0:8:0:<host>:8000:1`) to
   port 8080 of a replica, after the deploy health check has passed?
2. Why did three consecutive deployments of this service receive them, and the fourth not?
3. Do these requests count as activity for App Sleeping? If yes, how can we keep them from reaching a sleep-enabled
   service (a setting, the healthcheck configuration, or a host placement)?

Thank you.

## 2a. Railway's first answer (pasted by the user, 2026-12-18) and what we checked

The user pasted this answer (its source as the user gave it; quoted as data):

> "Sleep detection is based on outbound packets from the container, and that includes your service's own replies to
> inbound connections, so the responses your app sends to those 30-second connections on port 8080 count as activity and
> are enough to keep it awake. Your current deployment was created with Serverless enabled and Static Outbound IPs off, so
> neither of those explains it. Alongside the port 8080 connections, the flow logs for this deployment also show short ICMP
> pings leaving the container to public addresses every few seconds' burst, which also count as outbound traffic. We can't
> yet attribute either pattern to a specific source, so the cause of the recurring traffic on this service remains open."

What we checked against it (2026-12-18, 06:30-06:35 UTC):

- Agreed: the replies to the 30-second connections are outbound packets (`flows` egress from the worker to
  `::ffff:100.64.0.1`, 400 and 132 bytes, every 30 s), so they kept it awake.
- Not found in the flows we can read: ICMP. `flows{service=screener-worker protocol!=tcp protocol!=udp}` from 17 Dec 12:00
  UTC returns only rows of protocol `unknown` in the ingress direction (replies of terminal-api to the worker's own
  requests, and the interface's IPv6 multicast signals when the container starts); the old deployment `6bf853cc` sent no
  non-TCP packet at all between 17 Dec 18:08 and 18 Dec 05:24 UTC (DNS queries only while it worked, before and
  after). The worker's code
  has no ping (`apps/screener-worker/src`, no `child_process`), and its image has no HEALTHCHECK.

Follow-up for the reply (add to the message when it is sent):

1. Please share the ICMP flow rows you see (time, source, destination): we cannot see them in `flows` for this service.
2. Since the sender of the 30-second connections is the replica's own host gateway (`fd12:0:8:0:<host>:8000:1`), the same
   address as the deploy health checks, could it be a platform probe (health or proxy) that keeps running on some hosts?
3. A note: the deployment of 18 Dec woke at 06:28:58 UTC with no inbound connection to port 8080 in its flows before or
   after it started; what woke it is not visible to us either.

## 2b. Railway support's answer to the first draft (sent by the user, answer pasted 2026-12-18)

The user sent the draft of section 2 and pasted the answer (quoted as data):

> "To your third question: yes, traffic like this counts. App Sleeping watches for outbound packets from the container,
> and while inbound requests aren't measured directly, your service's replies to them are. A request every 30 seconds
> keeps the service well inside the 5-minute inactivity window, which matches what you saw. Static Outbound IPs are off
> for screener-worker in dev, and we confirmed App Sleeping is on, so our known static-IP connectivity check doesn't
> explain these requests. The host-side requests you traced to port 8080 aren't something you can switch off with a
> service setting, the healthcheck configuration, or a choice of host."

What it settles and what stays open:

- Settled: the replies to the 30-second requests are what kept the service awake; the inactivity window is 5 minutes; no
  setting, healthcheck configuration or host choice of ours stops these host-side requests.
- Not answered: question 1 (which component sends them) and question 2 (why three deployments in a row received them
  and the fourth did not); nor the follow-ups of section 2a (the ICMP rows, the wake of 06:28:58 UTC).

## 2c. What changed on 16 Dec (checked 2026-12-18 at the user's request)

The user asked which change of our deployment of 16 Dec, direct or indirect, relates to the worker. Compared, the
deployments' own Railway metadata (GraphQL `deployment(id){ meta }`), our config file and the changelog:

- **Our deployment `fbe7b073` (commit `07f2d554`)** changed, for the screener-worker, one file:
  `apps/edge-bff/backtest/src/core/contract.ts` (13 lines). No variable, no setting, no `railway config apply` that day
  (RAILWAY_CHANGELOG 2026-12-16: `config plan` only); `.railway/railway.ts` declares the same `healthcheck: "/ready"`,
  `healthcheckTimeout: 300`, `sleepApplication: true` and memory limit before and after.
- **The one difference in the deployments' metadata:** `healthcheckType`. It is absent on every deployment up to
  2026-12-16 05:01 UTC and `HTTP` on every deployment with a healthcheck path from 14:32 UTC on, for every service
  (edge-bff `22fab229` 05:01 none, `ec135c2c` 14:32 `HTTP`); services without a healthcheck path have none (backtest-worker).
  We did not set it: Railway began writing it between those two times. `fbe7b073` was the screener-worker's first
  deployment after it.
- **Who received the 30-second requests:** only deployments with `healthcheckType: HTTP` (`fbe7b073`, by its memory;
  `2509c055`, `6bf853cc`, by their flows); no deployment without it (`99489537` and earlier slept; backtest-worker sleeps).
  Not every `HTTP` deployment receives them (`1574c984` of 2026-12-18 and pattern-worker `896c5e17` sleep).

Follow-up question for Railway: did the change of 2026-12-16 that added `healthcheckType: HTTP` to deployments also start
periodic HTTP checks (every 30 s, from the host gateway) after the deploy check passes, on some hosts? Railway's answer of
section 2b says the healthcheck configuration cannot switch the requests off; our data says they reach only deployments
that have a healthcheck path.

## 2d. Draft of the follow-up reply (English, not sent; prepared 2026-12-18)

**Subject:** Re: Serverless service never sleeps: inbound request every 30 s from the replica's own host gateway

Hello,

Thank you for confirming that the replies count as activity and that our settings are correct. We looked further and
found something that may help you trace the sender.

**1. The requests started with a platform-side change on 16 Dec, not with a change of ours.**
We compared the `meta` of our deployments. Up to 2026-12-16 05:01 UTC no deployment has a `healthcheckType` field. From
2026-12-16 14:32 UTC on, every deployment with a healthcheck path has `healthcheckType: HTTP`, on every service of the
project (e.g. `edge-bff`: `22fab229` at 05:01 has none, `ec135c2c` at 14:32 has `HTTP`). We did not change any setting
that day; our config still declares the same healthcheck path (`/ready`) and timeout as before. The first deployment of
`screener-worker` after that change (`fbe7b073`, 16:14 UTC) is the first one that never slept.

**2. Only deployments with `healthcheckType: HTTP` received the 30-second requests.**

| Deployment of screener-worker | `healthcheckType` | Requests every 30 s from the host gateway | Slept |
|---|---|---|---|
| `99489537` and earlier (up to 16 Dec 05:01 UTC) | none | no | yes |
| `fbe7b073` (16 Dec 16:14 UTC) | HTTP | yes (judged from memory: never idle) | no |
| `2509c055` (17 Dec 12:57 UTC), `6bf853cc` (17 Dec 18:03 UTC) | HTTP | yes (seen in flows) | no |
| `1574c984` (18 Dec 05:49 UTC) | HTTP | no | yes |

Our `backtest-worker` (`9156a5c3-c8a4-49b8-9172-ea6eb95157d2`) has no healthcheck path and no `healthcheckType`; it has
never received these requests and sleeps normally.

**Our questions:**

1. Did the change that added `healthcheckType: HTTP` on 2026-12-16 also start periodic HTTP checks (every 30 s, from the
   host gateway `fd12:0:8:0:<host>:8000:1`) after the deploy healthcheck passes? If so, on which hosts does it run, and why
   did deployment `1574c984` not receive them?
2. Your reply says the healthcheck configuration cannot switch these requests off. Our data shows they reached only
   deployments with a healthcheck path. Would a service without a healthcheck path be free of them? We would rather keep
   the healthcheck, as it protects our deploys, so we would also like to know whether there is another way.
3. You mentioned short ICMP pings leaving the container. We found ICMP only at a container's start (e.g. pattern-worker
   at 2026-12-18 06:28:58 UTC: replies from 8.8.8.8, 1.1.1.1 and 66.33.22.11 within one second), which looks like your
   start-up connectivity check, not a periodic one. Could you share the timestamps and destinations of the periodic pings
   you see on screener-worker?
4. The current deployment `1574c984` slept at 2026-12-18 06:19:33 UTC and started again at 06:28:58 UTC, with no inbound
   connection to it in its flows before the start; our pattern-worker, also asleep, started at 06:29:00. Both came 13-15 s
   after a new deployment of our `edge-bff` went live (06:28:45 UTC), which calls both services. Does a deployment of
   one service wake the sleeping services it talks to over the private network, even before it sends them a request?

Project `8aef1702-030b-49cb-9df7-5ac2e0a42691`, environment `dev` (`4d3e5af2-302b-4a2e-84e2-7d7476d6ff49`), service
`screener-worker` (`bad6feef-aba6-4520-b0ad-8be4ed093f1c`).

Thank you.

## 2e. Railway support's final answer (pasted by the user 2026-12-25)

- The 30 s requests: their new continuous health checks, launched on 16 December; since late 17 December a sleep-enabled
  service gets the health check at deploy time only; nothing to change on our side. Our flows agree (ERRORS M940).
- The wake after an edge-bff deploy: "most likely edge-bff connecting to both workers at startup". Our data shows another
  cause: the replaced edge-bff closing connections it had kept (ERRORS M1122, UD624).

## 3. How to read the evidence again (before sending)

The queries, run with the Railway MCP `railql-query` (project and environment above):

- `flows{service=screener-worker direction=ingress dst_port=8080}` over the last hours: rows from `fd12:0:8:0:...:8000:1`
  every 30 s with 465 bytes mean the requests are back.
- `metric railway.memory.usage{service=screener-worker} | sum` with a 60 s or 7200 s step: `null` stretches are sleep.
- The worker's own log of a deployment: `railway logs <deployment id> -p <project> -e <environment> -s <service>
  --deployment --lines 3000` (events `refresh_poll_paused`, `http`, `stop`). The worker does not log `/health` and
  `/ready` (`apps/screener-worker/src/server.ts:733`).
- The deployment's status: Railway GraphQL `deployment(id){ status }` (`SLEEPING` when asleep).

The figures in section 2 were read on 2026-12-18 between 05:55 and 06:25 UTC (ERRORS M940). Railway keeps flows only for a
limited time (none were returned for 2026-12-16 16:14-17:30), so the rows of `fbe7b073` cannot be read any more.

## 4. Meanwhile

- The replica of 2026-12-18 receives no such requests and sleeps (06:19:33 UTC).
- If the requests come back, a redeploy of screener-worker moves it to a new replica (TEMPORARY: three of the last four
  replicas received them). A redeploy is a deploy: it needs the user's go (AGENTS.md "Deploys"), and screener-worker also
  serves the live site.
- Detection without a person watching is option A of UD463 (a daily sleep check of every service with
  `sleepApplication: true`), not built.
