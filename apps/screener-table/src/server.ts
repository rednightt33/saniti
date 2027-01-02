/* The Screener's private server (CONTRACT.md): questions answered from the table on the disk, and a look at the
   publication every minute; a new one is calculated by job.ts in a process of its own while the old table goes on
   answering. edge-bff is its only caller, on the private network. */
import { namesOf } from './names.ts';
import { columnMenu } from './words.ts';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fork, type ChildProcess } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { TerminalApi } from '../../broker-pnl-worker/src/api.ts';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import { A_DAY, A_QUESTION, charge, paidBy } from './charge.ts';
import { describeConfig, loadConfig, type Config } from './config.ts';
import { addsOf } from './parts.ts';
import { pageCatalog } from './page-catalog.ts';
import { cutOut } from './given.ts';
import { Away, One } from './one.ts';
import { BadScan, heldAs, readScans, shapeOf, withPatterns } from './patterns.ts';
import { loadScans, saveScans } from './scans-file.ts';
import { Flows } from './flows.ts';
import { MAX_SCREENS, Refused, Screener } from './screen.ts';
import { Table, dropCache, filesUnder, readCurrent } from './table.ts';
import { MOST_PARTS, NoAnswer, Questions } from './ask.ts';
import { explained, figures, formOf, freeTold, list, lists, lookUp, mayTable, overTimeTold, readForm, topBrokersTold } from './said.ts';
import { inForm } from './form.ts';
import { grouped } from './groups.ts';
import { unusual } from './unusual.ts';
import { afterwards } from './after.ts';
import { apart } from './apart.ts';
import { Busy, Made, onDay, ready } from './history.ts';
import { measureKept, measureOf } from './measure.ts';
import { tableOf } from './tables.ts';
import { insideOf } from './free.ts';
import { insideRow } from './inside.ts';
import { Bars } from './prices.ts';
import { seasons } from './seasons.ts';
import { withChart } from './beside.ts';
import { Deals } from './deals.ts';
import { topicsAre } from './topics.ts';

/** past these the service says of itself that it is not well (GET /health `ok`): the publication not to be read for this long, a newer one not taken after this long, rounds failed in a row */
export const BLIND_MS = 15 * 60_000, BEHIND_MS = 45 * 60_000, ROUNDS = 3;
/** a file that could not be had is asked for again after this long, this many times */
const AGAIN_MS = 10 * 60_000, AGAIN = 6;

export const KEY_HEADER = 'x-screener-table-key', OWNER_HEADER = 'x-screener-owner', MAX_BODY = 262_144, /** Pattern Scan's rows with their lines: about 220 bytes each, some 2,500 a timeframe */ MAX_SCANS = 12_000_000, /** the rows a table shows and the next ones */ MOST_SHAPES = 60;
/** what one owner may ask in ten seconds, counted in conditions read (a full screen of 20 is a few milliseconds) */
/** how many past days are held at a time */
const PAST_DAYS = 4;
/** which end first, of the months: any other word was read as the highest (ERRORS M1612) */
const orderOf = (x: unknown): string => x === null || x === undefined ? 'highest' : inForm(x, { type: 'string', enum: ['highest', 'lowest'] }, 'order');
export const OWNER_BUDGET = 3_000, OWNER_WINDOW_MS = 10_000;
const FILE = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8')), catalog = withPatterns(FILE), PAGE = pageCatalog(catalog);
export interface Service { server: http.Server; look(): Promise<void>; close(): Promise<void>; screener(): Screener | null }
class Answered extends Error { readonly status: number; readonly body: Record<string, unknown>; readonly retryS?: number; constructor(status: number, body: Record<string, unknown>, retryS?: number) { super(String(body.message)); this.status = status; this.body = body; this.retryS = retryS } }

export function createService(cfg: Config, o: { poll?: boolean; waitMs?: number; execArgv?: string[]; fetch?: typeof fetch; modelFetch?: typeof fetch } = {}): Service {
  /* tries: rounds failed on this publication; failures: rounds failed in a row, whatever they were of; readAt: the last time the publication could be read; blind: since when it cannot be; asked: the last question that carried the key; behind: since when a newer one than the table's is known */
  let S: Screener | null = null, job: ChildProcess | null = null, seen = '', tries = 0, failures = 0, retryAt = 0, readAt = Date.now(), blind = 0, asked = Date.now(), unread = 0, behind = 0, again = 0, agains = 0, calculating = false, last: string | null = null, closed = false, published = '';
  const t = cfg.terminal, api = new TerminalApi({ url: t.url, proxyKey: t.proxyKey, retries: 1, retryBaseMs: t.retryBaseMs, timeoutMs: 15_000, maxBytes: 16_000_000, fileOrigin: t.fileOrigin, ...(o.fetch ? { fetch: o.fetch } : {}) }), spent = new Map<string, { at: number; units: number }>();
  let scans = loadScans(cfg.dir); topicsAre.on = cfg.topics; const questions = new Questions(catalog, cfg.model, cfg.askUsd, o.modelFetch, (day, s) => dayOf(day, s), { read: () => { try { const x = JSON.parse(fs.readFileSync(path.join(cfg.dir, 'asked.json'), 'utf8')); return typeof x?.day === 'string' && Number.isFinite(x.usd) ? x : null } catch { return null } }, write: x => { try { const f = path.join(cfg.dir, 'asked.json'); fs.writeFileSync(`${f}.tmp`, JSON.stringify(x)); fs.renameSync(`${f}.tmp`, f) } catch { /* the disk is away: the day's sum is held in memory */ } } });
  /** the past days asked of last, each a Screener of its own over the same bars: a few, for each keeps what was worked out for it */
  const past = new Map<string, Promise<Screener>>();
  /** the broker sums on the disk put in use; those in use stay when they cannot be read */
  let flows: Flows | null = null; const openFlows = (): void => { if (!cfg.flows || !fs.existsSync(path.join(cfg.dir, 'flows', 'sums.json'))) return; try { const next = new Flows(path.join(cfg.dir, 'flows')), old = flows; flows = next; past.clear(); if (S) S.flows = next; if (old) setTimeout(() => old.close(), 60_000).unref() /* a past day may still be reading them (ERRORS M1634) */; log('info', 'flows_in_use', { from: next.first, to: next.last }) } catch (e) { log('error', 'FLOWS_UNREADABLE', errorFields(e, true)) } }; openFlows();
  /** every daily bar, put in use the same way; with it come the longer candles, the past days, the tests and the months */
  let bars: Bars | null = null; const withBars = (s: Screener): void => { if (!bars) return; s.bars = bars; s.made = new Made(bars, bars.dayAt(s.table.file.meta.price ?? '9'), s.table.file.tickers) };
  /** each broker's trades of every day, for what was paid */
  let deals: Deals | null = null; const openDeals = (): void => { if (!cfg.flows || !fs.existsSync(path.join(cfg.dir, 'deals', 'deals.json'))) return; try { const next = new Deals(path.join(cfg.dir, 'deals')), old = deals; deals = next; past.clear(); if (S) S.deals = next; if (old) setTimeout(() => old.close(), 60_000).unref(); log('info', 'deals_in_use', { from: next.first, to: next.last }) } catch (e) { log('error', 'DEALS_UNREADABLE', errorFields(e, true)) } }; openDeals();
  const openBars = (): void => { if (!cfg.flows || !fs.existsSync(path.join(cfg.dir, 'prices', 'bars.json'))) return; try { const next = new Bars(path.join(cfg.dir, 'prices')), old = bars; bars = next; past.clear(); if (S) withBars(S); if (old) setTimeout(() => old.close(), 60_000).unref(); log('info', 'prices_in_use', { from: next.days[0], to: next.days.at(-1) }) } catch (e) { log('error', 'PRICES_UNREADABLE', errorFields(e, true)) } };
  const dayOf = async (day: unknown, now: Screener): Promise<Screener> => {
    if (day === undefined || day === null) return now; const no = (m: string): never => { throw new Refused('as_of', m) }; if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(Date.parse(day))) no(`as_of is ${JSON.stringify(day)?.slice(0, 40)}. Write a day, for example "2026-06-30".`);
    const B = now.bars ?? no('The prices of past days are being prepared here. Ask again in a few minutes, or leave as_of out.') as never as Bars, k = B.dayAt(day as string), last = B.dayAt(now.table.file.meta.price ?? '9'); if (k < 1) no(`The prices start on ${B.days[0]}. Send a later day.`); if (k >= last) return now;
    const id = `${now.table.file.id} ${B.days[k]}`; let x = past.get(id); if (!x) { charge(A_DAY); past.set(id, x = onDay(now, B, k, catalog)); x.catch(() => past.delete(id)); if (past.size > PAST_DAYS) past.delete(past.keys().next().value!) } return x;
  };
  /** the table on the disk put in use; false when it cannot be read: then it is taken away, and the next round makes it again from the stocks' files */
  const open = (): boolean => { const c = readCurrent(cfg.dir); if (!c) return false; if (S?.table.file.id === c.id) { published = c.published_at; return true } try { const next = new Screener(new Table(path.join(cfg.dir, 'tables', c.id)), catalog), old = S; next.scans = scans; next.flows = flows; next.deals = deals; next.one = own; own.renew(c.id); withBars(next); S = next; if (old) setTimeout(() => old.table.close(), 60_000).unref(); /* a list of counts may still be reading it */ published = c.published_at; log('info', 'table_in_use', { id: c.id, published_at: c.published_at, rss_mb: Math.round(process.memoryUsage().rss / 1e6) }); return true } catch (e) { last = `The table ${c.id} cannot be read.`; log('error', 'TABLE_UNREADABLE', errorFields(e, true)); try { fs.rmSync(path.join(cfg.dir, 'current.json'), { force: true }) } catch { /* the disk is away */ } return false } };
  /** a stock's own files, for a chart and an average price (one.ts) */
  const own = new One(t, o.fetch); openBars(); open();

  /** something is still to come of a publication: a round that runs or is tried again, files looked for again, a newer one seen, one that cannot be read, no table yet */
  const waits = (): boolean => !!(job || tries || again || behind || unread || !S);
  /** nobody has asked for a while and nothing is to come: the publication is not asked for, for a service that sends nothing is put to sleep by Railway (apps/broker-pnl-worker/src/demand.ts has the same rule). Whoever hands over a new publication or asks wakes it (edge-bff's app/pattern_table.py) */
  const resting = (): boolean => !!cfg.idlePollS && !waits() && Date.now() - asked > cfg.idlePollS * 1000;
  const touch = (): void => { const was = resting(); asked = Date.now(); if (was && timer) void look() };
  /** One look at the publication; a new one, or one that failed and has waited, starts a round. While a round runs it is asked for all the same: the round's long part sends nothing, and the service would be put to sleep in the middle of it. */
  async function look(): Promise<void> {
    if (closed) return; if (job) return void await api.state().catch(() => {}); let at: string; try { at = (await api.state()).finished_at; readAt = Date.now(); unread = blind = 0 } catch (e) { unread++; blind ||= Date.now(); log('warn', 'state_unavailable', { in_a_row: unread, ...errorFields(e) }); return }
    if (at !== seen) { again = agains = 0; if (at !== published) behind ||= Date.now() } const due = at !== seen || (tries ? Date.now() >= retryAt : !!again && Date.now() >= again);
    if (job || closed || !due) return; calculating = true; again = 0;
    const p = job = fork(new URL('./job.ts', import.meta.url), tries >= 2 && at === seen ? ['--lenient'] : [], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'], execArgv: o.execArgv ?? [...process.execArgv.filter(a => !a.startsWith('--max-')), '--max-old-space-size=3072'] }), timer = setTimeout(() => { log('error', 'JOB_TOO_LONG', { minutes: cfg.jobMinutes }); p.kill('SIGKILL') }, cfg.jobMinutes * 60_000);
    let done = false; await new Promise<void>(end => {
      p.on('message', (m: any) => { if (m.type === 'table' || m.type === 'same') { calculating = false; if (!open()) return; done = true; seen = at; tries = failures = behind = 0; last = null; if (m.type === 'table') without = m.left_out ?? 0; if (m.left_out && agains++ < AGAIN) again = Date.now() + AGAIN_MS } else if (m.type === 'flows') openFlows(); else if (m.type === 'deals') openDeals(); else if (m.type === 'prices') openBars(); else if (m.type === 'failed') last = m.message });
      p.on('error', e => log('error', 'JOB_FAILED_TO_START', errorFields(e))); p.on('close', (code, signal) => { clearTimeout(timer); job = null; calculating = false; if (!done && !closed) { failures++; tries = at === seen ? tries + 1 : 1; seen = at; const wait = (o.waitMs ?? 60_000) * 2 ** Math.min(tries - 1, 4); retryAt = Date.now() + wait; last ??= signal ? `The round was ended by ${signal}${signal === 'SIGKILL' ? ': most likely it asked for more memory than there is, or took too long' : ''}.` : `The round ended with code ${code}.`; if (signal) try { dropCache(filesUnder(cfg.dir)) /* it gave nothing back itself, and what the system keeps of its files is billed */ } catch { /* the disk is away */ } log('error', 'ROUND_FAILED', { code, ...(signal ? { signal } : {}), failures, tries, keeping: S?.table.file.id ?? null, retry_in_s: wait / 1000 }) } end() });
    });
  }
  const timer = o.poll === false ? null : setInterval(() => { if (!resting()) void look() }, cfg.pollS * 1000); if (timer) void look();

  /** a screen whose settings are places in another catalog than this one would be answered with other settings than it means */
  const ours = (a: any) => { if (a && typeof a === 'object' && typeof a.shape === 'string' && a.shape !== PAGE.shape) throw new Answered(409, { code: 'CATALOG_CHANGED', message: 'The Screener has a new list of indicators. Reload the page to go on with it.' }); return a };
  const same = (a: unknown) => { const h = (x: string) => crypto.createHash('sha256').update(x).digest(); return typeof a === 'string' && crypto.timingSafeEqual(h(a), h(cfg.key)) };
  const body = (req: http.IncomingMessage, most = MAX_BODY) => new Promise<any>((ok, no) => { const parts: Buffer[] = []; let n = 0; req.on('data', (d: Buffer) => { n += d.length; if (n <= most) parts.push(d); else { parts.length = 0; no(new Answered(413, { code: 'REQUEST_TOO_LARGE', message: `The request is larger than ${most} bytes. Send fewer screens in one question.` })) } }); req.on('error', no); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8'))) } catch { no(new Answered(400, { code: 'INVALID_JSON', message: 'The body is not JSON. Send application/json, for example {"logic": "all", "conds": [], "uni": {}}.' })) } }) });
  const spend = (owner: string, units: number) => { const now = Date.now(); if (spent.size > 5000) for (const [k, x] of spent) if (now - x.at > OWNER_WINDOW_MS) spent.delete(k); let x = spent.get(owner); if (!x || now - x.at > OWNER_WINDOW_MS) spent.set(owner, x = { at: now, units: 0 }); if (x.units + units > OWNER_BUDGET) { const s = Math.ceil((x.at + OWNER_WINDOW_MS - now) / 1000); throw new Answered(429, { code: 'RATE_LIMITED', message: `Too many questions in a short time. Try again in ${s} seconds.`, retry_after_seconds: s }, s) } x.units += units };
  /** what is wrong with it now, if anything; `behind_s`: how long a newer publication has been known */
  let staleAt = 0; /** the broker sums and the daily bars each have a step of their own, whose failure was in the log alone (ERRORS M1635): none there, or older than the table, for as long as a publication may wait */
  const stale = (now: number): string[] => { const M = S?.table.file.meta as any, xs = !S || !cfg.flows || calculating ? [] : [...(!flows ? ['the broker data between two days is not there'] : M.broker && flows.last < M.broker ? [`the broker data between two days ends ${flows.last}, the table's ${M.broker}`] : []), ...(!deals ? ['the broker data of what was paid is not there'] : M.broker && deals.last < M.broker ? [`the broker data of what was paid ends ${deals.last}, the table's ${M.broker}`] : []), ...(!bars ? ['the daily prices since 2018 are not there'] : M.price && bars.days.at(-1)! < M.price ? [`the daily prices end ${bars.days.at(-1)}, the table's ${M.price}`] : [])]; if (!xs.length) { staleAt = 0; return [] } staleAt ||= now; return now - staleAt > BEHIND_MS ? xs : [] };
  /** files the table in use was made without, still missing after the rounds that looked for them again: figures nobody has (the market cap, the trade flow, a page's), and only the log said so (ERRORS M1675) */
  let without = 0;
  const well = () => { const now = Date.now(), low = stale(now), files = without && agains >= AGAIN ? without : 0, missing = [...(low.some(x => x.startsWith('the broker')) ? ['sums'] : []), ...(low.some(x => x.startsWith('the daily')) ? ['prices'] : []), ...(files ? ['files'] : [])], why = [...(blind && now - blind > BLIND_MS ? [`the publication could not be read for ${Math.round((now - blind) / 60_000)} minutes`] : []), ...(behind && now - behind > BEHIND_MS ? [`a newer publication has waited ${Math.round((now - behind) / 60_000)} minutes`] : []), ...(failures >= ROUNDS ? [`${failures} rounds in a row failed`] : []), ...low, ...(files ? [`${files} files of the publication could not be read`] : [])]; return { ok: !why.length, /* nothing of a publication is to come: until the next one there is nothing to read here, and a reading would wake the service (edge-bff's app/table_health.py) */ rests: !!cfg.idlePollS && !why.length && !waits() && !staleAt, ...(why.length ? { why } : {}), ...(missing.length ? { missing } : {}), checked_at: new Date(readAt).toISOString(), unread, behind_s: behind ? Math.round((now - behind) / 1000) : 0 } };
  /** what needs every daily bar, and a day of it */
  const whole = (s: Screener): Screener => { if (!s.bars) throw new Answered(503, { code: 'SCREENER_NOT_READY', message: 'The prices since 2018 are being prepared here. Ask again in a few minutes.' }, 60); return s }, day1 = (x: unknown, at: string): string => { if (typeof x !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(x)) throw new Refused(at, `${at} is ${JSON.stringify(x)?.slice(0, 40)}. Write a day, for example "2024-01-01".`); return x };
  const notReady = () => new Answered(503, { code: 'SCREENER_NOT_READY', message: calculating || !last && !unread ? 'The Screener is calculating its first table. This takes about 10 minutes; try again then.' : 'The Screener has no figures yet: the data could not be read. It tries again by itself.' }, 30);
  async function answer(req: http.IncomingMessage, url: URL): Promise<unknown> {
    const at = `${req.method} ${url.pathname}`; if (at === 'GET /health') return { ...well(), table: S?.table.file.id ?? null, published_at: published || null, calculating, failures, last_error: last, flows: flows && { from: flows.first, to: flows.last }, prices: bars && { from: bars.days[0], to: bars.days.at(-1) }, rss_mb: Math.round(process.memoryUsage().rss / 1e6) };
    if (at === 'GET /ready') { if (!S) throw notReady(); return { ready: true } }
    if (!same(req.headers[KEY_HEADER])) throw new Answered(401, { code: 'KEY_REJECTED', message: `Send the service key in ${KEY_HEADER}.` });
    touch();
    // Pattern Scan's newest scans, taken before the first table too
    if (at === 'PUT /v1/patterns') { const next = readScans(await body(req, MAX_SCANS)); scans = { ...scans, ...next }; saveScans(cfg.dir, scans); if (S) S.scans = scans; log('info', 'patterns', Object.fromEntries(Object.entries(next).map(([k, x]) => [k, `${x.rows.length} of ${x.as_of}`]))); return { patterns: Object.fromEntries(Object.entries(scans).map(([k, x]) => [k, x.version])) } }
    // the lines of patterns on the chart (UD957), each "timeframe,stock,type,stage,breakout price" as an answer names it, of the scans held: edge-bff puts the candles beside them; null for one the newest scan has no more
    if (at === 'GET /v1/patterns/shapes') { const xs = url.searchParams.getAll('p').slice(0, MOST_SHAPES).map(x => x.split(',')); return { versions: Object.fromEntries(Object.entries(scans).map(([k, x]) => [k, x.version])), shapes: xs.map(([tf, t, k, st, b]) => shapeOf(scans[tf], t, k, st, b ? Number(b) : null)) } }
    if (at === 'GET /v1/patterns') return { patterns: Object.fromEntries(Object.entries(scans).map(([k, x]) => [k, heldAs(x)])) };
    if (!S) throw notReady();
    const owner = req.headers[OWNER_HEADER] ?? 'shared'; if (typeof owner !== 'string' || !/^([0-9a-f]{16}|shared)$/.test(owner)) throw new Answered(400, { code: 'INVALID_OWNER', message: `${OWNER_HEADER} must be 16 characters of 0-9 and a-f.` });
    if (at === 'GET /v1/catalog') { spend(owner, 1); return PAGE }
    if (at === 'GET /v1/meta') { spend(owner, 1); return { catalog: PAGE.id, shape: PAGE.shape, ...S.meta(url.searchParams.get('liquid') === '1', S.backOf(url.searchParams.get('radar_day'))), published /* of the newest publication taken: one with the same files leaves the table as it was made */ } }
    if (at === 'GET /v1/find') { spend(owner, 1); return S.find((url.searchParams.get('q') ?? '').slice(0, 60)) }
    if (at === 'POST /v1/screen') { const b = ours(await body(req)), s = S; return ready(s, () => { const a = s.ask(b); spend(owner, 1 + a.conds.length + (a.cols?.length ?? 0)); return { table: s.table.file.id, ...s.screen(a), ...questions.columns(s, a) } }) }
    if (at === 'POST /v1/counts') { const b = await body(req), s = S; if (!Array.isArray(b) || b.length > MAX_SCREENS) throw new Refused('body', `Send a list of at most ${MAX_SCREENS} screens.`); const xs = b.map((x, k) => s.ask(ours(x), `[${k}].`)), out: number[] = []; spend(owner, xs.reduce((a, x) => a + 1 + x.conds.length, 0));
      // others are answered between two screens of a long list
      for (const x of xs) { out.push(await ready(s, () => s.count(x))); await new Promise(next => setImmediate(next)) } return out }
    if (at === 'POST /v1/why') { const b = await body(req), a = S.ask(ours(b?.ask), 'ask.'); if (typeof b.ticker !== 'string') throw new Refused('ticker', 'Send the stock\'s code, for example {"ticker": "BBCA", "ask": {...}}.'); spend(owner, 1 + a.conds.length); const s = S; return ready(s, () => s.why(b.ticker, a)) }
    // the AI Screener: what it starts with; a question; a screen of an answer asked again (a condition taken off), without the model
    if (at === 'GET /v1/ask/names') { spend(owner, 1); return namesOf(S, catalog) }
    if (at === 'GET /v1/ask/columns') { spend(owner, 1); const s = S; return { ...columnMenu(catalog, i => s.has(i)), adds: addsOf(s) } }
    if (at === 'GET /v1/ask') { spend(owner, 1); return questions.start(S) }
    if (at === 'POST /v1/ask') { spend(owner, A_QUESTION) /* a press on an answer, or the same question again, asks no model and passes none of its limits */; const b = await body(req), a = await questions.ask(S, { ...b, turns: Array.isArray(b?.turns) ? b.turns.map((t: any) => ({ ...t, ...(t?.ask ? { ask: ours(t.ask) } : {}) })) : b?.turns }, owner); log('info', 'ask', { kind: (a as any).kind, model: a.by.model, level: a.by.level, ms: a.by.ms, usd: a.by.usd, ...a.by.tokens, tries: a.by.tries, ...((a as any).above === undefined ? {} : { above: (a as any).above }) /* which answer it went on from, 0 for a new question; and the other reading, pressed: how often the model read it the wrong way (EXEC UD1163) */, ...((a as any).way ? { way: (a as any).way } : {}), ...(a.by.first_ms === undefined ? {} : { first_ms: a.by.first_ms, gap_ms: a.by.gap_ms }), ...((a as any).refused_at?.length ? { refused_at: (a as any).refused_at } : {}) }); const { refused_at: _, ...out } = a as any; if (out.by?.first_ms !== undefined) { const { first_ms: _1, gap_ms: _2, ...by } = out.by; out.by = by } return out }
    // the calculator with one part of an answer changed: no model is asked (measure.ts)
    // the parts of an answer changed by hand, and what may stand in their places: no model (parts.ts, EXEC UD1174)
    if (at === 'POST /v1/ask/parts') { const b = await body(req) as any, live = S, s = await dayOf(b?.ask?.as_of, S); spend(owner, Array.isArray(b?.parts) ? 2 + Math.min(MOST_PARTS, b.parts.length) : 2); return questions.menu(s, b, d => dayOf(d, live)) }
    if (at === 'POST /v1/ask/change') { const b = await body(req) as any, live = S, s = await dayOf(b?.ask?.as_of, S); spend(owner, 6 + (Array.isArray(b?.ask?.conds) ? b.ask.conds.length : 0)); return withChart(s, await questions.byHand(s, b, d => dayOf(d, live))) }
    if (at === 'POST /v1/ask/screen') { const raw = await body(req) as any; if (raw?.row !== undefined) { const s = await dayOf(raw.ask?.as_of, S), a = s.ask(ours(raw.ask), 'ask.'), t = tableOf(raw.table, s); if (!t.free) throw new Refused('row', 'Only a row of the one table opens.'); spend(owner, 6 + t.free.cols.length); return ready(s, () => insideOf(s, a, t.free!, raw.row)) } if (raw?.measure) { spend(owner, 6); const { a, m } = measureKept(S, S.ask(ours(raw.ask), 'ask.'), raw.measure); if (raw.open !== undefined) return insideRow(S, a, m, raw.open); return withChart(S, { kind: 'measure', note: '', ...await questions.measure(S, a, m) }) } const b = ours(raw), s = await dayOf(b?.as_of, S); spend(owner, 1 + (Array.isArray(b?.conds) ? b.conds.length : 0) + (Array.isArray(b?.cols) ? b.cols.length : 0)); return withChart(s, { kind: 'screen', ...await ready(s, () => questions.screen(s, s.ask(b))) }).then(({ kind: _, ...x }) => x) }
    if (at === 'POST /v1/ask/again') { const b = await body(req) as any; spend(owner, Array.isArray(b?.turns) ? 1 + b.turns.length : 1); return questions.again(S, b) }
    if (at === 'POST /v1/ask/days') { const b = await body(req) as any, s = await dayOf(b?.ask?.as_of, S); spend(owner, 1 + (Array.isArray(b?.ask?.conds) ? b.ask.conds.length : 0)); return ready(s, () => questions.days(s, String(b?.stock ?? ''), s.ask(b?.ask, 'ask.'))) }
    // a caller that is a model itself writes the form of the AI Screener's model (said.ts, UD979): what can be asked, the form read, figures of stocks beside an answer. No model is asked here
    if (at === 'GET /v1/said/find') { spend(owner, 1); return lookUp((url.searchParams.get('q') ?? '').slice(0, 80), catalog, S) }
    if (at === 'GET /v1/said/form') { spend(owner, 1); return formOf(S) }
    if (at === 'GET /v1/said/lists') { spend(owner, 1); return lists(catalog, S) }
    if (at === 'GET /v1/said/explain') { spend(owner, 1); return explained(url.searchParams.getAll('id').slice(0, 10), catalog, S) }
    if (at === 'POST /v1/said') { const b = await body(req) as any, s = await dayOf(b?.as_of, S); spend(owner, 1); return ready(s, () => readForm(b, catalog, s)) }
    if (at === 'POST /v1/said/measure') { const b = await body(req) as any; spend(owner, 6); const a = S.ask(b?.ask, 'ask.'); if (b?.table) { const t = tableOf(b.table, S); mayTable(S, a, t); return freeTold(await questions.table(S, a, t), Number.isInteger(b?.rows) && b.rows > 0 ? Math.min(b.rows, 100) : 25) } return overTimeTold(S, await questions.measure(S, a, measureOf(b?.measure, a, S)) as any, Number.isInteger(b?.rows) && b.rows > 0 ? Math.min(b.rows, 100) : 25) }
    if (at === 'POST /v1/said/brokers') { const b = await body(req) as any; spend(owner, 8); return topBrokersTold(S, b, (a, t) => questions.table(S!, a, t), Number.isInteger(b?.rows) && b.rows > 0 ? Math.min(b.rows, 40) : 25) }
    if (at === 'POST /v1/said/screen') { const b = ours(await body(req)), s = await dayOf(b?.as_of, S); spend(owner, 1 + (Array.isArray(b?.conds) ? b.conds.length : 0)); return ready(s, () => cutOut(s, questions.screen(s, s.ask(b)) as any)) }
    if (at === 'POST /v1/figures') { const b = await body(req) as any; const s = await dayOf(b?.as_of, S); spend(owner, 1 + (Array.isArray(b?.of) ? b.of.length : 0)); return ready(s, () => figures(b, catalog, s, true)) }
    if (at === 'POST /v1/said/unusual') { const b = await body(req) as any; spend(owner, 30); const s = S, x = await unusual(s.ask(b?.ask), catalog, s), n = Number.isInteger(b?.rows) && b.rows > 0 ? Math.min(b.rows, 100) : 25; return { ...x, stocks: x.stocks.slice(0, n), ...questions.asks(s, x.ask) } }
    if (at === 'POST /v1/said/groups') { const b = await body(req) as any; spend(owner, 2 + (Array.isArray(b?.ask?.conds) ? b.ask.conds.length : 0) + (Array.isArray(b?.figures) ? b.figures.length : 0)); const s = await dayOf(b?.ask?.as_of, S); return ready(s, () => ({ ...grouped(b, catalog, s, true), ...questions.asks(s, s.ask(b.ask), Array.isArray(b.figures) ? b.figures : []) })) }
    // what happened after a condition came true, over every stock and day there is; what prices did in each month
    if (at === 'POST /v1/said/after') { const b = await body(req) as any, s = whole(S); spend(owner, 600); const a = s.ask(b?.ask, 'ask.'), how = { ...(b?.from ? { from: day1(b.from, 'from') } : {}), ...(b?.to ? { to: day1(b.to, 'to') } : {}), ...((xs => xs.length ? { days: xs as number[] } : {})(typeof b?.days === 'number' ? [b.days] : list(b?.days, 'days'))), ...Object.fromEntries(['least', 'target', 'stop'].flatMap(k => b?.[k] === undefined || b[k] === null ? [] : [[k, b[k]]])) }, x = b?.goal !== undefined && b.goal !== null ? await apart(s, a, { ...how, goal: b.goal === true ? null : b.goal }) : await afterwards(s, a, how); return { ...x, ...questions.asks(s, x.ask) } }
    if (at === 'POST /v1/said/seasons') { const b = await body(req) as any, s = whole(S); spend(owner, 5); const x = await seasons(s, s.ask(b?.ask, 'ask.'), b?.month ?? undefined, orderOf(b?.order) === 'lowest', b?.index === true), n = Number.isInteger(b?.rows) && b.rows > 0 ? Math.min(b.rows, 100) : 25; return { ...x, ...(x.stocks ? { stocks: x.stocks.slice(0, n) } : {}), ...questions.asks(s, x.ask) } }
    throw new Answered(404, { code: 'NOT_FOUND', message: `There is no ${at}. CONTRACT.md lists the routes.` });
  }
  /** GET /v1/ai: the DuckDB file's name and size; GET /v1/ai/<name>: the file, or a part of it (Range), as DuckDB reads it over HTTP */
  function ai(req: http.IncomingMessage, res: http.ServerResponse, url: URL): void {
    if (!cfg.duckdb) throw new Answered(404, { code: 'NOT_FOUND', message: 'The DuckDB file is switched off here (SCREENER_TABLE_DUCKDB).' });
    const dir = path.join(cfg.dir, 'ai'), name = url.pathname.slice('/v1/ai'.length).replace(/^\//, ''), files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^screener-[0-9a-f-]+\.duckdb$/.test(f)).sort() : [];
    if (!name) { const f = files.pop(); if (!f) throw new Answered(503, { code: 'SCREENER_NOT_READY', message: 'The DuckDB file is not made yet. Try again in a minute.' }, 60); return send(req, res, 200, { file: f, bytes: fs.statSync(path.join(dir, f)).size, path: `/v1/ai/${f}`, table: f.slice('screener-'.length, -'.duckdb'.length) }) }
    if (!files.includes(name)) throw new Answered(404, { code: 'NOT_FOUND', message: 'That file was replaced by a newer one. Ask GET /v1/ai for its name.' });
    const fd = fs.openSync(path.join(dir, name), 'r'), size = fs.fstatSync(fd).size, m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''), from = m ? Number(m[1]) : 0, to = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (from > to) { fs.closeSync(fd); res.writeHead(416, { 'content-range': `bytes */${size}` }).end(); return }
    res.writeHead(m ? 206 : 200, { 'content-type': 'application/octet-stream', 'content-length': to - from + 1, 'accept-ranges': 'bytes', etag: `"${name}"`, ...(m ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) }); if (req.method === 'HEAD') { fs.closeSync(fd); res.end(); return } fs.createReadStream('', { fd, start: from, end: to }).on('error', () => res.destroy()).pipe(res);
  }
  function send(req: http.IncomingMessage, res: http.ServerResponse, status: number, x: unknown, retryS?: number): void {
    const text = JSON.stringify(x), head = { 'content-type': 'application/json', 'cache-control': 'no-store', ...(retryS ? { 'retry-after': String(retryS) } : {}) }; if (text.length < 2048 || !/\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) { res.writeHead(status, head).end(text); return }
    zlib.gzip(text, { level: 1 }, (e, z) => { if (e) res.destroy(); else res.writeHead(status, { ...head, 'content-encoding': 'gzip' }).end(z) });
  }
  const server = http.createServer(async (req, res) => {
    const t0 = performance.now(); let url: URL; try { url = new URL(req.url ?? '/', 'http://x') } catch { return void res.writeHead(400).end() } res.on('finish', () => { if (url.pathname.startsWith('/v1')) log('info', 'http', { route: url.pathname.startsWith('/v1/ai/') ? '/v1/ai/file' : url.pathname, status: res.statusCode, ms: Math.round((performance.now() - t0) * 10) / 10 }) });
    try { if (/^\/v1\/ai(\/|$)/.test(url.pathname) && (req.method === 'GET' || req.method === 'HEAD')) { if (!same(req.headers[KEY_HEADER])) throw new Answered(401, { code: 'KEY_REJECTED', message: `Send the service key in ${KEY_HEADER}.` }); touch(); return ai(req, res, url) } send(req, res, 200, await paidBy(u => spend(String(req.headers[OWNER_HEADER] ?? 'shared'), u), () => answer(req, url))) }
    catch (e) { if (res.headersSent) return void res.destroy(); if (e instanceof Away) send(req, res, 503, { error: { code: 'STOCK_FILES', message: `${e.message} Ask again in a minute.` } }); else if (e instanceof Refused || e instanceof BadScan) send(req, res, 400, { error: { code: 'INVALID_SCREEN', field: e.field, message: e.message } }); else if (e instanceof Busy) send(req, res, 503, { error: { code: 'BUSY', message: e.message } }, e.retryS); else if (e instanceof NoAnswer) send(req, res, e.status, { error: { code: e.code, message: e.message } }, e.retryS); else if (e instanceof Answered) send(req, res, e.status, { error: e.body }, e.retryS); else { log('error', 'request_failed', errorFields(e, true)); send(req, res, 500, { error: { code: 'INTERNAL', message: 'The Screener could not answer. Try again.' } }) } }
  });
  server.requestTimeout = 30_000;
  return { server, look, screener: () => S, close: async () => { closed = true; if (timer) clearInterval(timer); job?.kill('SIGKILL'); await new Promise<void>(r => { server.close(() => r()); server.closeAllConnections() }); S?.table.close() } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cfg = loadConfig(); log('info', 'start', describeConfig(cfg)); fs.mkdirSync(path.join(cfg.dir, 'tables'), { recursive: true });
  const s = createService(cfg); s.server.listen(cfg.port, () =>   /* no address: Node takes :: where there is IPv6 (Railway's private network), else 0.0.0.0 */
    log('info', 'listening', { port: cfg.port, ready: !!s.screener() })); for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => void s.close().then(() => process.exit(0)));
}
