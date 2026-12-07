/* A synthetic market for the worker's tests (no market data in git): sessions, final closes, Feature 05 rows, a broker
   basis; the publisher's files of it (the meta of apps/terminal-publisher/broker_pnl.py build, the price xsection file and
   the broker day files through the screener-worker's fake encoders, publisher-format bytes); a fake terminal-api and
   bucket as a fetch function; and `Sql`, a line-by-line re-statement of the migration's functions
   (database/migrations/20261206_001_feature_09_broker_position.sql: feature_09_positions, feature_09_stock_days,
   feature_09_walk_step as 20261207_120 re-creates it,
   feature_09_stock_figures, refresh_feature_09's periods) that never calls the page's model.ts, so the worker is checked
   against the SQL's rules, not against itself.

   Special stocks (each a rule of the SQL the worker must keep): SUSP has broker rows on a session without its own close
   (the SQL's up is then true); NEWL lists mid-way (no close before: its first session is up and its price change null);
   BASI has a `terms` action (lots x 1.5, prices / 1.5 before its ex date) and an unresolved one (factor 1); ODDL trades
   odd lots (fractions); XWAR is in the files but not in the universe (left out); every stock has Nego rows (left out)
   and rows whose lots net to 0 (traded value only). */
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { encodeBrokerDay, xsectionBrokerDoc, xsectionPriceDoc } from '../../screener-worker/tests/fake-terminal.mjs';
import { encode } from '../../backtest-worker/tests/fake-terminal.mjs';

export type BRow = [string, string, string, string, number, number, number, number, number | null, number | null, boolean];
export interface Market {
  sessions: string[]; stocks: string[]; tickers: string[];
  prices: Record<string, [string, number, number, number, number, number][]>;
  broker: Record<string, BRow[]>;                       // date -> rows [t, b, investor, board, bv, sv, bl, sl, bf, sf, gap]
  basis: [string, string, string, number, string, string | null][];
  periods: { key: string; from: string; sessions: number }[];
  as_of: string;
}

export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 };
}
export const addDays = (d: string, k: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10) };
/** business days from `from` */
export function businessDays(from: string, n: number): string[] {
  const out: string[] = [];
  for (let d = from; out.length < n; d = addDays(d, 1)) { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); if (w !== 0 && w !== 6) out.push(d) }
  return out;
}
/** refresh_feature_09's periods ending on the last session: the newest 20/21/63/126 broker dates, and those of its year */
export function periodsOf(sessions: string[]): Market['periods'] {
  const n = sessions.length, as = sessions[n - 1];
  return [['20D', 20], ['1M', 21], ['3M', 63], ['6M', 126], ['YTD', 0]].map(([key, len]) => {
    const k = len ? Math.max(0, n - (len as number)) : sessions.findIndex(d => d >= `${as.slice(0, 4)}-01-01`);
    return { key: key as string, from: sessions[k], sessions: n - k };
  });
}

export function makeMarket(o: { stocks?: number; brokers?: number; sessions?: number; from?: string; seed?: number; sidesPerDay?: number } = {}): Market {
  // one random sequence per ticker over its dates and one per ticker and date for its broker rows, so a market with one
  // more session is the same market with one more day (the refresh tests publish the next broker date)
  const N = o.sessions ?? 150, seed = o.seed ?? 7;
  const hash = (s: string) => { let h = seed * 2654435761 >>> 0; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h || 1 };
  // two closes before the first session (the seed close), then the sessions
  const from = o.from ?? '2025-01-02', sessions = businessDays(from, N), pre = businessDays(addDays(from, -7), 7).filter(d => d < from).slice(-2);
  const named = ['BASI', 'NEWL', 'ODDL', 'SUSP'];
  const plain = Array.from({ length: Math.max(0, (o.stocks ?? 12) - named.length) }, (_, k) => `S${String(k).padStart(3, '0')}`);
  const stocks = [...named, ...plain].sort(), tickers = [...stocks, 'XWAR'].sort();
  const brokers = Array.from({ length: o.brokers ?? 10 }, (_, k) => `${String.fromCharCode(65 + (k % 26))}${String.fromCharCode(65 + Math.floor(k / 26))}`).sort();
  const prices: Market['prices'] = {}, broker: Market['broker'] = Object.fromEntries(sessions.map(d => [d, []]));
  const listing = sessions[Math.floor(N / 3)], suspended = new Set(sessions.slice(Math.floor(N / 2), Math.floor(N / 2) + 3));
  for (const t of tickers) {
    let r = rng(hash(t)), c = 500 + Math.round(r() * 4000);
    const rows: Market['prices'][string] = [];
    for (const d of [...pre, ...sessions]) {
      if (t === 'NEWL' && d < listing) continue;
      if (t === 'SUSP' && suspended.has(d)) continue;
      c = Math.max(50, Math.round(c * (1 + (r() - 0.5) * 0.06)));
      rows.push([d, c, c, c, c, Math.round(r() * 1e6)]);
    }
    prices[t] = rows;
    const close = new Map(rows.map(x => [x[0], x[4]]));
    let last = rows[0]?.[4] ?? 1000;
    for (const d of sessions) {
      if (t === 'NEWL' && d < listing) continue;
      last = close.get(d) ?? last;
      r = rng(hash(`${t}|${d}`));
      const picked = brokers.filter(() => r() < (o.sidesPerDay ?? 0.6));
      for (const b of picked) for (const inv of ['Domestic', 'Foreign']) {
        if (r() < 0.3) continue;
        const odd = t === 'ODDL' && r() < 0.5, lot = () => (odd ? Math.round(r() * 400) / 4 : Math.round(r() * 300));
        let bl = lot(), sl = r() < 0.1 ? bl : lot();
        if (!bl && !sl) bl = 1;
        const px = () => Math.round(last * (0.98 + r() * 0.04));
        broker[d].push([t, b, inv, 'Regular', Math.round(bl * 100 * px()), Math.round(sl * 100 * px()), bl, sl, Math.round(r() * 50), Math.round(r() * 50), false]);
        if (r() < 0.1) broker[d].push([t, b, inv, 'Nego', 1e7, 1e7, 100, 100, 1, 1, false]);
      }
    }
  }
  const ex = sessions[Math.floor(N * 0.7)], unresolved = sessions[Math.floor(N * 0.4)];
  const basis: Market['basis'] = [['BASI', unresolved, 'RIGHT_ISSUE', 1, 'unresolved', addDays(unresolved, 21)], ['BASI', ex, 'STOCK_SPLIT', 1.5, 'terms', addDays(ex, 21)]];
  return { sessions, stocks, tickers, prices, broker, basis, periods: periodsOf(sessions), as_of: sessions[sessions.length - 1] };
}

/* ---- the publisher's files ---------------------------------------------------------------------------------- */
const sha = (b: Uint8Array) => crypto.createHash('sha256').update(b).digest('hex');
export function metaDoc(m: Market, calculated = '2026-12-05 10:00:00.123456+00'): Record<string, unknown> {
  return { schema_version: 1, as_of: m.as_of, prices_through: m.as_of, calculated_at: calculated,
    periods: m.periods.map(p => ({ ...p, stocks: 1, sides: 1, holding: 1 })), sessions: m.sessions,
    stocks: m.stocks.map(t => ({ t, name: `${t} Tbk`, sector: 'Other', industry: null })), brokers: [],
    basis: { columns: ['t', 'ex', 'type', 'factor', 'status', 'decided'], rows: m.basis }, notes: [] };
}
export interface Published { body: Uint8Array; sha256: string; bytes: number; rows: number; as_of: string | null }
const pub = (e: { body: Uint8Array; sha256: string }, rows: number, as_of: string | null): Published => ({ body: e.body, sha256: e.sha256, bytes: e.body.byteLength, rows, as_of });
export function publish(m: Market, o: { days?: string[]; meta?: boolean } = {}): { xsection: Record<string, Published>; page: Record<string, Published> } {
  const xsection: Record<string, Published> = {};
  xsection.price = pub(encode(xsectionPriceDoc(m.prices)), Object.values(m.prices).reduce((s, x) => s + x.length, 0), m.as_of);
  for (const d of o.days ?? m.sessions) xsection[`broker-${d}`] = pub(encodeBrokerDay(xsectionBrokerDoc(d, m.broker[d])), m.broker[d].length, d);
  const page: Record<string, Published> = {};
  if (o.meta !== false) {
    const body = zlib.gzipSync(Buffer.from(JSON.stringify(metaDoc(m))), { level: 9 });
    page['broker_pnl-meta'] = { body, sha256: sha(body), bytes: body.byteLength, rows: m.stocks.length, as_of: m.as_of };
  }
  return { xsection, page };
}

/** terminal-api and the bucket as a fetch function: /state, /xsection, /broker_pnl (GET, POST) and the files. */
export function fakeTerminal(state: { finished_at: string; xsection: Record<string, Published>; page: Record<string, Published>; leaderboard?: Record<string, Published> }, base = 'http://terminal.test') {
  const calls: { method: string; path: string; body: any; key: string | null }[] = [];
  const faults: { match: string; status: number; times: number }[] = [];
  const slow: { match: string; ms: number }[] = [];                      // answers whose path starts with match wait ms
  const json = (status: number, v: unknown) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
  const entry = (e: Published) => ({ sha256: e.sha256, bytes: e.bytes, rows: e.rows, as_of: e.as_of });
  const fetch = async (url: string | URL, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(String(url)), method = init.method ?? 'GET', body = init.body ? JSON.parse(String(init.body)) : null;
    const headers = new Headers(init.headers);
    calls.push({ method, path: u.pathname, body, key: headers.get('x-terminal-proxy-key') });
    const wait = slow.find(x => u.pathname.startsWith(x.match));
    if (wait) await new Promise(r => setTimeout(r, wait.ms));
    const f = faults.find(x => u.pathname.startsWith(x.match) && x.times > 0);
    if (f) { f.times--; return json(f.status, { error: 'fault', message: 'injected' }) }
    if (u.origin === 'https://bucket.test') {
      const [kind, name] = u.pathname.slice(1).split('/');
      const e = (kind === 'page' ? state.page : kind === 'lb' ? state.leaderboard ?? {} : state.xsection)[name];
      return e ? new Response(e.body, { status: 200 }) : new Response('gone', { status: 404 });
    }
    if (u.origin !== base) throw new TypeError('fetch failed');
    const p = u.pathname.replace('/api/terminal/v1', '');
    if (p === '/state') return json(200, { finished_at: state.finished_at, xsection: Object.fromEntries(Object.entries(state.xsection).map(([n, e]) => [n, { key: `v1/xsection/${n}.${e.sha256.slice(0, 16)}.json.gz`, ...entry(e) }])) });
    if (p === '/broker_pnl' && method === 'GET') return json(200, { finished_at: state.finished_at, files: Object.fromEntries(Object.entries(state.page).map(([n, e]) => [n, entry(e)])) });
    // EXEC-LEADERBOARD: the family's index and files (absent in `state`: terminal-api before the family, 404)
    if (p === '/leaderboard' && !state.leaderboard) return json(404, { error: 'not_found', message: p });
    if (p === '/leaderboard' && method === 'GET') return json(200, { finished_at: state.finished_at, files: Object.fromEntries(Object.entries(state.leaderboard ?? {}).map(([n, e]) => [n, entry(e)])) });
    if (p === '/leaderboard') {
      const names: string[] = body.names, pool = state.leaderboard ?? {}, missing = names.filter(n => !pool[n]);
      if (missing.length) return json(404, { error: 'leaderboard_not_published', message: String(missing) });
      return json(200, { finished_at: state.finished_at, expires_in_seconds: 600, files: names.map(n => ({ name: n, url: `https://bucket.test/lb/${n}`, ...entry(pool[n]) })) });
    }
    if (p === '/xsection' || p === '/broker_pnl') {
      const pool = p === '/xsection' ? state.xsection : state.page, names: string[] = body.names;
      if (p === '/xsection' && names.length > 16) return json(400, { error: 'invalid_request', message: 'at most 16 names' });
      const missing = names.filter(n => !pool[n]);
      if (missing.length) return json(404, { error: 'not_published', message: String(missing) });
      return json(200, { finished_at: state.finished_at, expires_in_seconds: 600, files: names.map(n => ({ name: n, url: `https://bucket.test/${p === '/xsection' ? 'x' : 'page'}/${n}`, ...entry(pool[n]) })) });
    }
    return json(404, { error: 'not_found', message: p });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls, faults, slow, base };
}

/* ---- the SQL, restated ---------------------------------------------------------------------------------------- */
export interface SqlPos { ticker: string; broker: string; inv: 'D' | 'F'; s: number[]; last: number; status: string; behaviour: string; unreal: number; days: [number, number][] }
export interface SqlSeries { ticker: string; prev: number | null; last: number; chg: number | null; tv: number; daily_tv: number[]; daily_return: (number | null)[]; daily_close: (number | null)[] }
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export class Sql {
  m: Market;
  constructor(m: Market) { this.m = m }
  sessions(from: string, to: string) { return this.m.sessions.filter(d => d >= from && d <= to) }
  private cl(t: string, ses: string[], to: string) {
    const prev = this.m.sessions.filter(d => d < ses[0]).pop(), limit = prev ?? addDays(ses[0], -1);
    const rows = (this.m.prices[t] ?? []).map(x => ({ date: x[0], close: x[4] }));
    const seed = rows.filter(x => x.date <= limit).pop();
    return { seed, cl: [...(seed ? [seed] : []), ...rows.filter(x => x.date > limit && x.date <= to)] };
  }
  private factor(t: string, d: string): number {
    let f = 1;
    for (const b of this.m.basis) if (b[0] === t && b[4] === 'terms' && b[3] !== 1 && b[1] > d) f = f * b[3];
    return f;
  }
  positions(from: string, to: string): SqlPos[] {
    const ses = this.sessions(from, to), out: SqlPos[] = [];
    if (!ses.length) return out;
    for (const t of this.m.stocks) {
      const { cl } = this.cl(t, ses, to);
      if (!cl.length) continue;
      const at = new Map(cl.map((x, k) => [x.date, k]));
      const up = (d: string) => { const k = at.get(d); return k === undefined || k === 0 ? true : cl[k].close >= cl[k - 1].close };
      const groups = new Map<string, { b: string; inv: 'D' | 'F'; f: { i: number; n: number; px: number; up: boolean }[] }>();
      ses.forEach((d, i) => {
        for (const r of this.m.broker[d]) {
          if (r[0] !== t || r[3] !== 'Regular' || r[6] === r[7]) continue;
          const F = this.factor(t, d), inv = r[2] === 'Domestic' ? 'D' : 'F';
          const n = (r[6] - r[7]) * F, px = (r[6] > r[7] ? r[4] / (r[6] * 100) : r[5] / (r[7] * 100)) / F;
          const k = `${r[1]}-${inv}`;
          if (!groups.has(k)) groups.set(k, { b: r[1], inv, f: [] });
          groups.get(k)?.f.push({ i, n, px, up: up(d) });
        }
      });
      const last = cl[cl.length - 1].close;
      for (const k of [...groups.keys()].sort((x, y) => cmp(groups.get(x)!.b, groups.get(y)!.b) || cmp(groups.get(x)!.inv, groups.get(y)!.inv))) {
        const g = groups.get(k)!, s = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (const { n, px, up: u } of g.f) {
          let inv = s[0], avg = s[1];
          if (n > 0) { avg = (avg * inv + px * n) / (inv + n); inv = inv + n; s[2] += n; s[3] += n * px * 100 }
          else if (n < 0) { const q = -n; s[4] += q; s[5] += q * px * 100; const mm = Math.min(q, inv); s[6] += mm * (px - avg) * 100; inv = inv - mm; if (inv < 1e-6) { inv = 0; avg = 0 } }   // 20261207_120: the float dust of a full sell holds nothing
          const v = Math.abs(n) * px * 100;
          if (n > 0) { if (u) s[9] += v; else s[7] += v } else if (n < 0) { if (u) s[10] += v; else s[8] += v }
          s[11] += n * px * 100; s[0] = inv; s[1] = avg;
        }
        if (!(s[2] > 0 || s[4] > 0)) continue;
        const status = s[0] > 0 ? (last < s[1] ? 'uw' : 'pf') : 'flat';
        const behaviour = s[7] >= s[8] && s[7] >= s[9] && s[7] >= s[10] ? 'dipadd' : s[8] >= s[9] && s[8] >= s[10] ? 'dipsell' : s[9] >= s[10] ? 'rallyadd' : 'rallysell';
        out.push({ ticker: t, broker: g.b, inv: g.inv, s, last, status, behaviour, unreal: s[0] > 0 ? s[0] * 100 * (last - s[1]) : 0, days: g.f.map(x => [x.i, x.n * x.px * 100]) });
      }
    }
    return out;
  }
  stockDays(from: string, to: string): SqlSeries[] {
    const ses = this.sessions(from, to), out: SqlSeries[] = [];
    if (!ses.length) return out;
    for (const t of this.m.stocks) {
      const tv = ses.map(d => this.m.broker[d].filter(r => r[0] === t && r[3] === 'Regular'));
      if (!tv.some(x => x.length)) continue;
      const { seed, cl } = this.cl(t, ses, to);
      if (!cl.length) continue;
      const own = new Map(cl.filter(x => x !== seed).map(x => [x.date, x])), at = new Map(cl.map((x, k) => [x.date, k]));
      let ff: number | null = seed ? seed.close : null;
      const daily_close = ses.map(d => { const c = own.get(d); if (c) ff = c.close; return ff });
      const daily_return = ses.map(d => { const k = at.get(d); if (k === undefined || own.get(d) === undefined || k === 0) return null; const p = cl[k - 1].close; return p > 0 ? cl[k].close / p - 1 : null });
      const daily_tv = tv.map(rows => rows.reduce((s, r) => s + r[4], 0));
      const last = cl[cl.length - 1].close;
      out.push({ ticker: t, prev: seed ? seed.close : null, last, chg: seed && seed.close > 0 ? last / seed.close - 1 : null, tv: daily_tv.reduce((s, v) => s + v, 0), daily_tv, daily_return, daily_close });
    }
    return out;
  }
  /** feature_09_stock_figures for one investor key and show key */
  figures(pos: SqlPos[], series: SqlSeries[], sessions: number, ik: string, sk: string, brokers: string[] = [], behaviour = 'all') {
    const p = pos.filter(x => (!brokers.length || brokers.includes(x.broker) || brokers.includes(`${x.broker}-${x.inv}`)) && (behaviour === 'all' || x.behaviour === behaviour));
    const ser = new Map(series.map(s => [s.ticker, s])), out: Record<string, number | null | string>[] = [];
    for (const t of [...new Set(p.map(x => x.ticker))].sort()) {
      const q = p.filter(x => x.ticker === t && (ik === 'all' || x.inv === ik));
      if (!q.length || !ser.has(t)) continue;
      const ins = (x: SqlPos) => sk === 'all' || sk === x.status;
      const sum = (f: (x: SqlPos) => number, w: (x: SqlPos) => boolean) => q.filter(w).reduce((s, x) => s + f(x), 0);
      const uw = (x: SqlPos) => x.status === 'uw', pf = (x: SqlPos) => x.status === 'pf';
      const s = ser.get(t)!, gd = new Array(sessions).fill(0);
      for (const x of q.filter(ins)) for (const [i, v] of x.days) gd[i] += v;
      let n = 0, sx = 0, sxx = 0, sy = 0, syy = 0, sxy = 0, up = 0;
      for (let i = 0; i < sessions; i++) {
        if (gd[i] > 0) up++;
        const r = s.daily_return[i], tvv = s.daily_tv[i];
        if (!(tvv > 0) || r === null) continue;
        const y = gd[i] / tvv;
        n++; sx += r; sxx += r * r; sy += y; syy += y * y; sxy += r * y;
      }
      const corr = n >= 20 && sxx - sx * sx / n > 0 && syy - sy * sy / n > 0 ? (sxy - sx * sy / n) / Math.sqrt((sxx - sx * sx / n) * (syy - sy * sy / n)) : null;
      const nearest = q.filter(uw).map(x => x.s[1]);
      out.push({ ticker: t, sides: q.length, n_uw: q.filter(uw).length, n_pf: q.filter(pf).length,
        uw_loss: sum(x => x.unreal, uw), uw_cost: sum(x => x.s[0] * 100 * x.s[1], uw), pf_gain: sum(x => x.unreal, pf), pf_cost: sum(x => x.s[0] * 100 * x.s[1], pf),
        realized: sum(x => x.s[6], ins), nearest_cost: nearest.length ? Math.min(...nearest) : null,
        loss_d: sum(x => x.unreal, x => uw(x) && x.inv === 'D'), loss_f: sum(x => x.unreal, x => uw(x) && x.inv === 'F'),
        gain_d: sum(x => x.unreal, x => pf(x) && x.inv === 'D'), gain_f: sum(x => x.unreal, x => pf(x) && x.inv === 'F'),
        held_lots: sum(x => x.s[0], x => ins(x) && x.s[0] > 0), held_cost: sum(x => x.s[0] * x.s[1], x => ins(x) && x.s[0] > 0),
        unrealized: sum(x => x.unreal, x => ins(x) && x.s[0] > 0), group_net_lots: sum(x => x.s[2] - x.s[4], ins), net_value: sum(x => x.s[11], ins),
        traded_value: s.tv, up_share: up / sessions, corr, price_change: s.chg, last_close: s.last });
    }
    return out;
  }
}
