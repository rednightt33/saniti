# Page load, before and after (ERRORS M653)

The user, 2026-12-11: "Bandingkan before after before push to main." A measurement of the load changes of ERRORS M653
(items 1, 2, 4, 5 and 7) made before they are deployed: the code before (`bf0ae69d`, what the beta runs plus a CI fix)
and after (`077747c4`) on one machine, under the same conditions.

## What it measures and how

- `measure_ab.py`: the real shell and the built Corporate Actions page on a local edge-bff (the suite's own server and
  database fixtures, a stand-in for terminal-api and the bucket that serves the files of a folder), opened in Chromium
  with its own HTTP cache. Chrome adds a delay to every request and caps the download speed (`near`: 100 ms, 50 Mbit/s;
  `far`: 220 ms, 10 Mbit/s, an estimate for a reader in Indonesia, not a measured line). Responses are compressed as
  Railway's edge does in front of the deployed app (the shell's 388 KB travel as 68 KB on both). Each case is the median
  of five rounds after one warm-up round; a round is a first visit with an empty browser cache, then a reload. Times
  count from the start of the shell's navigation. "Rows shown" is the paint after the page marks itself ready.
- `make_files.py`: the whole Corporate Actions file (read from the beta, 19,304 rows, prices to 2026-12-10) and its two
  parts as the publisher writes them. Real market data: the folder is outside Git.
- `logos_count.py`: how often terminal-api reads the bucket when three visitors with an empty browser cache ask the
  Radar's 102 logos one after another.
- The same file also asks the two catalogs the Backtest page reads at every open three times by a plain `fetch`
  (the Backtest's catalog is the beta's own, read 2026-12-11; the Screener's is the test worker's small one).

## How to run it

```bash
git worktree add --detach "$DIR/before" <commit before>          # and build its page: npm run build in corp_actions
python3 verification/page_load/make_files.py "$DIR/events.json" "$DIR"
cp verification/page_load/measure_ab.py <checkout>/apps/edge-bff/tests/test_zz_measure.py
cd <checkout>/apps/edge-bff && MEASURE_DIR="$DIR" MEASURE_LABEL=before MEASURE_SET=whole MEASURE_RUNS=5 \
  python -m pytest tests/test_zz_measure.py -q -p no:cacheprovider    # then remove the copied file
cd <checkout>/apps/terminal-api && python ../../verification/page_load/logos_count.py
```

`MEASURE_SET` is `whole` (the publication of today: one file) or `parts` (the publication after the new publisher ran).
One checkout at a time: the suite's database fixture holds one cluster-wide role.

## Result, 2026-12-11 (medians of five)

Corporate Actions tab, in ms from the start of the navigation; KB as sent on the network.

| case | before | after, publication of today | after, split publication |
|---|---|---|---|
| `near`, first visit: rows shown | 1,217 | 1,021 | 700 |
| `near`, reload: rows shown | 1,034 | 796 | 596 |
| `far`, first visit: rows shown | 2,650 | 2,240 | 1,434 |
| `far`, reload: rows shown | 1,946 | 1,428 | 1,038 |
| `near` / `far`, first visit: every row there | 1,217 / 2,650 | 1,021 / 2,240 | 1,048 / 2,256 |
| reload: KB on the network (of it the shell) | 215.2 (209.6) | 6.5 (0.3) | 6.4 (0.3) |
| reload: requests that reach the network | 15 | 9 | 9 |
| first visit: KB on the network | 846.7 | 848.8 | 852.9 |
| first visit: KB read before the first rows | 545.3 | 545.3 | 39.0 |
| `near` first visit: session asked at / index asked at | 355 / 699 | 113 / 490 | 113 / 491 |
| `far` first visit: session asked at / index asked at | 785 / 1,518 | 233 / 1,088 | 232 / 1,082 |
| longest main-thread task of the page, first visit | 145-162 | 154-175 | 51-74 |
| longest main-thread task of the page, reload | 147 | 147-151 | none over 50 |

- The page before on the split publication (the live site until `live` moves): 1,282 / 1,060 / 2,634 / 1,930 ms, one
  file of 545.3 KB, as before within the spread of the rounds.
- The page after on the publication of today (the beta between the push and the publisher's next run): one extra
  request of 0.5 KB (the recent part, not published yet), asked beside the index, then the whole file.
- Catalogs, three reads in one browser: the Backtest's 20.1 / 20.1 / 20.1 KB before (`no-store`, no ETag), 20.1 / 0.3 /
  0.3 KB after (304). The Screener's catalog before carries an ETag but `no-store`, so a plain fetch gets all of it each
  time; after, 0.3 KB from the second read. On the beta today they are 19,972 and 48,187 bytes at every open.
- Logos: bucket reads per visitor 102 / 102 / 102 before, 102 / 0 / 0 after.

## A page opened in a new tab on the deployed site (2026-12-25)

`first_open.cjs` (Playwright; `EDGE_STATE` a signed-in storage state kept outside Git, `FAR=250` adds 250 ms to every request, `KEEP=1` keeps
what the pages wrote in the browser between runs): `node first_open.cjs out.jsonl 3 sector leaderboard ...`, then
`python3 first_open_report.py out.jsonl x` (the table, and each page's waits in a row). The account's writes are stopped by address through
CDP, so the browser's cache stays in use (a Playwright route turns it off). The figures: PAGE_PERFORMANCE.md section 5.

Two rules the measurement of 2026-12-25 after the deploy of `ab3dc8c88` taught (PAGE_PERFORMANCE.md section 5, ERRORS M1145):

- **Compare inside one run, never across days.** The machine that measures is not the same each day: the Terminal's pattern scan
  (code and data unchanged) took 254 ms on 25 December 03:17 UTC and 420 ms at 06:40 UTC, a session's container being another one
  after a restart. A before and an after are measured as a pair, alternating, in the same run: `NOAHEAD=1` (with `KEEP=1`) opens
  the page in the same browser with its kept reads removed right before the press, so the page asks them itself as it did before
  UD647; each row says `ahead` 0 or 1. Nothing else runs on the machine meanwhile (a test suite beside it adds to every figure).
- **The opening a browser makes for the first time is not the one it makes again.** Without `KEEP` the browser's storage is
  emptied before every run, so nothing is kept to send; the shell still opens the page of the account's current tab first, and that
  page's second opening in the run is the measured one.

- **When the ring goes is read inside the page.** `first_open.cjs` asks from outside every 40 ms, and its question waits while the page
  draws, so its "shown" says "at the latest". `ring_trace.cjs` reads the ring, the page's events and its frames with observers in the
  page, and with `OLD=<edge-workspace.js>` it answers another build of the shell in place of the site's: a candidate is measured on
  the real page before it is deployed.

## A page opened again, with and without its reads sent ahead (UD647, 2026-12-25)

`ahead_ab.py` (its header says what it measures): the same build opened twice per round, once with the page's kept reads sent
with the click and once with the kept entry removed, so the shell and the server do what they did before UD647.

```bash
cp verification/page_load/ahead_ab.py apps/edge-bff/tests/test_zz_ahead_measure.py      # the pages built first: npm run build
cd apps/edge-bff && PAGES="sector overview watchlist alerts screener backtest" RUNS=5 \
  python -m pytest tests/test_zz_ahead_measure.py -q -s -p no:cacheprovider               # TABS=0: the shell without tabs
rm tests/test_zz_ahead_measure.py
```

The local server speaks HTTP/1.1, six requests at a time; the deployed site speaks HTTP/2 (read 2026-12-25). A page left for
another must have finished asking before the next is opened, or its requests take lines the opening needs (the script waits).
The stand-in for terminal-api answers 404 for `/api/terminal/v1/state`, so the Alerts page's read of it is never kept here: its
figure after is one wait longer than on the deployed site. The figures: PAGE_PERFORMANCE.md section 5.

## Another ticker in the Terminal: the first time, and one that comes back (2026-12-26)

`ticker_switch.mjs` (ERRORS M1173, M1174): the built Terminal on the look checks' stand-in with made-up prices of the real sizes. `time`: ms from
the click until the new chart is drawn, with a delay on every request. `memory`: what the page holds after each change. About 30 s each.

```bash
cd apps/edge-bff/terminal && npm run build && cd -
node verification/page_load/ticker_switch.mjs time D 200
node verification/page_load/ticker_switch.mjs memory 5m 9
```

On 2026-12-26, day's chart, 200 ms: a stock 499 and 542 ms the first time, 74 and 63 when it came back; a coin 482 and 255, then 65 and 48. Memory
on 5M with three years of brokers: 64 MB at the opening, 203 after eight changes and 203 after nine. PAGE_PERFORMANCE.md section 7 says how to read them.

## What this does not show

- The time between edge-bff, terminal-api and the bucket (another region) is not in it: the stand-in answers at once. The
  seconds saved on logos (0.65-7.5 s each on the beta's first visit) can only be read on the deployed service.
- One page was opened. Items 1 and 2 are the shell's and every page-file page's (the Chromium test of
  `tests/test_shell_files.py` reads the Sector page); the Screener, the Backtest and the Terminal get item 1 only
  (register UD199).
- A local server and an added delay are not a real line. The beta is measured again after the push of `main`
  (PAGE_PERFORMANCE.md section 5).

## A page opened by a visitor or a Free account (ERRORS M1490, 2026-12-27)

`visitor_front.py <checkout> <port>` runs a checkout's own edge-bff as the live site (no database) and answers `/api/` with the live site's public visitor
answers, kept in memory; the pages are built first (`npm ci`, `npm run build`, the `dist` folders copied to `static/<page>-app` as the Dockerfile does).
`READER=free` makes the reader a signed-in Free account (its session made there from the visitor's answer). `node visitor_ab.mjs <pages> <rounds>
<out.jsonl> <name>=<port> <name>=<port>` opens each page twice in a new browser (first, again), the versions in turns, 200 ms and 20 Mbit/s per request.
Medians of three rounds in ms until the page shows its figures, `main` at `fb6bbcd06` against the branch, 2026-12-27:

| Page | Visitor, first | Visitor, again | Free, first | Free, again |
|---|---|---|---|---|
| Overview | 2,003 → 1,175 | 1,483 → 871 | 1,599 → 1,178 | 1,282 → 871 |
| Sector Analysis | 2,121 → 1,214 | 1,481 → 889 | 1,699 → 1,239 | 1,295 → 875 |
| Radar | 2,006 → 1,163 | 1,502 → 889 | 1,602 → 1,176 | 1,335 → 893 |
| Screener | 2,049 → 1,136 | 1,499 → 897 | 1,628 → 1,166 | 1,305 → 894 |
| Watchlist | 2,176 → 1,143 | 1,701 → 870 | 1,781 → 1,146 | 1,493 → 880 |
| Terminal, BBCA | 2,360 → 1,801 | 1,389 → 875 | 1,963 → 1,847 | 1,016 → 867 |

The live site's code (`6c739f7fc`) measured the same day as `main` for a visitor (Overview 1,493 against 1,490 again). The server's own time is not in these figures: the
answers come from memory; on the live site the first example read after a quiet spell also waited 1.3 to 2.5 s for its cut.

## Two sites side by side (2026-12-27, PAGE_PERFORMANCE.md section 5)

The live site against the beta, the two in turns on one machine with nothing else running on it. The signed-in states and the results stay outside Git.
- `first_open.cjs`: a page from the new tab page. `EDGE_SITE`, `EDGE_STATE` and `START=/overview` (an account whose start is the Terminal hides the tabs) once a site, one after the other, every round. It reads an example and a locked page too.
- `address.cjs <out> <rounds> <readers.json> <path,...>`: a page from its address, for the beta, Paid, Free and a visitor, the first time and again. `address_trace.cjs` lists the requests of one opening in order.
- `actions.cjs <out> <rounds> <sites.json> [page,...]`, then `actions_report.py <out>`: presses inside the open page. `LAYOUT=new` gives both sites the answer of an account that set nothing, `LAYOUT=beta` that account's own.
- `two_sites_servers.py`: both terminal-api and both engines of the new Screener over the private network (a job of orc-test-runner). `quota_use.py`: how near people come to the plan's limit of files (a job, numbers only).
- A Paid account is refused at 300 files an hour (ERRORS M1504): three rounds of `actions.cjs` meet it. A refused answer is counted (`failed`, `bad`): read it before a figure.
