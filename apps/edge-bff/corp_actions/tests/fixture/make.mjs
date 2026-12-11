/* EXEC-CORP-ACTION F5, tests only: a SMALL MADE-UP corp_actions-events document (no market data: invented tickers AAAA..HHHH,
   QA00..QA19 and two tickers outside the stock list, invented names, amounts and figures), in the exact shape of
   apps/terminal-publisher/corp_actions.py. Every date is placed relative to `today`, so every type (with a structured
   warrant and a type the page does not know) and every status (Upcoming, Running, Past) and every Remarks status of
   CORP_ACTION_FORMULAS.md section 6 is present whatever day the look check runs. Used by the unit tests and the fixture
   build (tests/fixture/main.ts). */

export const COLUMNS = ['t', 'type', 'ins', 'd', 'role', 'cum', 'ex', 'rec', 'pay', 'st', 'en', 'amt', 'cur', 'ro', 'rn', 'ef', 'ee',
  'pct', 'sh', 'time', 'venue', 'new', 'day_d', 'day_c', 'day_v', 'day_s', 'last_d', 'last_c', 'last_v', 'last_s', 'bonus'];
export const FILE = 'corp_actions-events';

/** an ISO date k days from `d` */
export const rel = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10) };
/** a stable 64-hex stand-in for a file's sha256 (the page only passes it back) */
export function fakeSha(text) {
  let h = 0x811c9dc5, out = '';
  for (let k = 0; k < 8; k++) { for (let i = 0; i < text.length; i += 1 + k) h = Math.imul(h ^ text.charCodeAt(i) ^ k, 16777619) >>> 0; out += h.toString(16).padStart(8, '0') }
  return out;
}

export const STOCKS = {
  AAAA: ['PT Contoh Alfa Tbk', 'Financials'], BBBB: ['Pt Contoh Beta Tbk', 'Energy'], CCCC: ['PT Contoh Gamma Tbk', 'Industrials'],
  DDDD: ['PT Contoh Delta Tbk', 'Basic Materials'], EEEE: ['PT Contoh Epsilon Tbk', 'Technology'], FFFF: ['PT Contoh Zeta Tbk', 'Healthcare'],
  GGGG: ['PT Contoh Eta Persada Nusantara Internasional Tbk', 'Infrastructures'], HHHH: [null, 'Transportation & Logistic'],
};
export const OUTSIDE = ['YYYY', 'ZZZZ'];

/** opts: { today = '2026-11-30', filler = 230 } -> the document */
export function makeDoc(opts = {}) {
  const T = opts.today ?? '2026-11-30', R = (k) => rel(T, k), last = R(-3);
  const rows = [];
  const add = (o) => rows.push({ ins: null, role: 'EX_DATE', cum: null, ex: null, rec: null, pay: null, st: null, en: null, amt: null, cur: null, ro: null, rn: null,
    ef: null, ee: null, pct: null, sh: null, time: null, venue: null, new: 0, day_d: null, day_c: null, day_v: null, day_s: null, last_d: null, last_c: null,
    last_v: null, last_s: null, bonus: null, ...o });
  const div = (t, ex, amt, o = {}) => add({ t, type: 'DIVIDEND', d: ex, cum: rel(ex, -1), ex, rec: rel(ex, 1), pay: rel(ex, 14), amt, cur: 'IDR', ...o });
  // dividends: past (on the cum date's close), upcoming and running (on the last close), every hidden status
  div('AAAA', R(-40), 25, { day_d: R(-41), day_c: 2000, day_v: 1.25, day_s: 'ok', last_d: last, last_c: 2150, last_v: 1.1628, last_s: 'ok' });
  div('AAAA', R(5), 30, { day_s: 'upcoming', last_d: last, last_c: 2150, last_v: 1.3953, last_s: 'ok', new: 1 });
  div('AAAA', R(-2), 10, { pay: R(10), day_d: R(-3), day_c: 2100, day_v: 0.4762, day_s: 'ok', last_d: last, last_c: 2150, last_v: 0.4651, last_s: 'ok' });
  div('BBBB', R(-60), 40, { day_d: R(-61), day_c: 1180.98, day_s: 'basis_uncertain', last_d: last, last_c: 900, last_v: 4.4444, last_s: 'ok' });
  div('BBBB', R(-75), 12, { day_d: R(-76), day_c: 333.33, day_s: 'off_grid', last_d: last, last_c: 900, last_s: 'action_between' });
  div('BBBB', '2019-05-20', 18.9, { day_d: '2019-05-17', day_c: 790, day_v: 2.3924, day_s: 'ok', last_d: last, last_c: 900, last_s: 'action_between' });
  div('CCCC', '2017-05-10', 15, { day_s: 'before_first_price', last_d: last, last_c: 450, last_s: 'action_between' });
  div('CCCC', R(-200), 5, { day_s: 'no_price', last_d: last, last_c: 450, last_v: 1.1111, last_s: 'ok' });
  div('DDDD', R(9), 50, { day_s: 'upcoming', last_d: last, last_c: 1440, last_s: 'action_between' });
  div('DDDD', R(-120), 0.0125, { cur: 'USD', day_s: 'not_idr', last_s: 'not_idr' });
  div('EEEE', R(-90), null, { day_s: 'no_amount', last_s: 'no_amount' });
  div('ZZZZ', R(-50), 20, { day_s: 'no_price', last_s: 'no_price' });
  // a payout row with a status this page does not know yet: a dash with its code, never a figure
  div('EEEE', R(-150), 7, { day_s: 'stale_price', last_s: 'ok', last_d: last, last_c: 700, last_v: 1 });
  // ca-check1: a past dividend whose cum date had no session, so the close used is an earlier day (I-5, D-2); a dividend of
  // amount 0 (the source's "none", I-20); a past one an older file still calls "upcoming" (its prices stop before, D-1)
  div('CCCC', R(-100), 8, { day_d: R(-104), day_c: 400, day_v: 2, day_s: 'ok', last_d: last, last_c: 450, last_s: 'action_between' });
  div('EEEE', R(-95), 0, { day_s: 'no_amount', last_s: 'no_amount' });
  div('FFFF', R(-130), 9, { day_s: 'upcoming', last_s: 'ok', last_d: last, last_c: 1800, last_v: 0.5 });
  // bonus share, split, reverse split, rights issue, warrant, structured warrant
  add({ t: 'AAAA', type: 'BONUS_SHARE', d: R(-20), cum: R(-21), ex: R(-20), rec: R(-19), pay: R(-8), ro: 30, rn: 1, bonus: 3.3333 });
  add({ t: 'HHHH', type: 'BONUS_SHARE', d: R(15), cum: R(14), ex: R(15), rec: R(16), pay: R(30), new: 1 });
  add({ t: 'BBBB', type: 'STOCK_SPLIT', d: R(-30), cum: R(-31), ex: R(-30), rec: R(-29), ro: 1, rn: 5 });
  add({ t: 'CCCC', type: 'REVERSE_SPLIT', d: R(20), cum: R(19), ex: R(20), rec: R(21), ro: 10, rn: 1 });
  add({ t: 'DDDD', type: 'RIGHT_ISSUE', role: 'TRADING_START', d: R(-5), cum: R(-8), ex: R(-7), rec: R(-6), st: R(-5), en: R(3), amt: 310, cur: 'IDR', ro: 2, rn: 1, new: 1 });
  add({ t: 'EEEE', type: 'WARRANT', role: 'TRADING_START', d: R(-30), st: R(-30), en: R(60), ef: R(10), ee: R(300), amt: 500, cur: 'IDR', ro: 5, rn: 1 });
  add({ t: 'FFFF', type: 'WARRANT', ins: 'FFFFSWAA6', role: 'TRADING_START', d: R(-15), st: R(-15), en: R(90), ef: R(80), ee: R(100), amt: 1250, cur: 'IDR' });
  add({ t: 'FFFF', type: 'WARRANT', ins: 'FFFFSWBB7', role: 'TRADING_START', d: R(-700), st: R(-700), en: R(-500), ef: R(-520), ee: R(-500), amt: 900, cur: 'IDR' });
  // tender offers: running (on the last close, a discount) and past (on the offer period end's close, a premium)
  add({ t: 'FFFF', type: 'TENDER_OFFER', role: 'OFFER_START', d: R(-3), st: R(-3), en: R(10), amt: 56, cur: 'IDR', pct: 10.5, sh: 1250000, day_s: 'upcoming', last_d: last, last_c: 87, last_v: -35.6322, last_s: 'ok', new: 1 });
  add({ t: 'GGGG', type: 'TENDER_OFFER', role: 'OFFER_START', d: R(-80), st: R(-80), en: R(-50), amt: 1550, cur: 'IDR', pct: 5, day_d: R(-50), day_c: 1500, day_v: 3.3333, day_s: 'ok', last_d: last, last_c: 1600, last_v: -3.125, last_s: 'ok' });
  // ca-check1: a tender without its end date (status no_date) and one whose end fell on a day without a session (D-2)
  add({ t: 'GGGG', type: 'TENDER_OFFER', role: 'OFFER_START', d: R(-160), st: R(-160), amt: 1400, cur: 'IDR', day_s: 'no_date', last_d: last, last_c: 1600, last_v: -12.5, last_s: 'ok' });
  add({ t: 'FFFF', type: 'TENDER_OFFER', role: 'OFFER_START', d: R(-140), st: R(-140), en: R(-110), amt: 2000, cur: 'IDR', day_d: R(-112), day_c: 1600, day_v: 25, day_s: 'ok', last_d: last, last_c: 1800, last_v: 11.111111, last_s: 'ok' });
  // two shareholder meetings of one day that differ only by time and venue (D11), a public expose, a meeting outside the list
  add({ t: 'GGGG', type: 'RUPS', role: 'MEETING_DATE', d: R(12), rec: R(-7), time: '10:00', venue: 'Hotel Contoh, Jalan Contoh No. 1, Jakarta Selatan', new: 1 });
  add({ t: 'GGGG', type: 'RUPS', role: 'MEETING_DATE', d: R(12), rec: R(-7), time: '14:00:00', venue: 'Gedung Contoh Lantai 5, Jakarta Pusat' });
  add({ t: 'AAAA', type: 'RUPS', role: 'MEETING_DATE', d: R(-400), rec: R(-421), time: '09:00', venue: 'Kantor Pusat Contoh, Jakarta' });
  add({ t: 'HHHH', type: 'PUBLIC_EXPOSE', role: 'EXPOSE_DATE', d: R(-10), time: '09.30', venue: 'Online (Zoom)' });
  add({ t: 'YYYY', type: 'RUPS', role: 'MEETING_DATE', d: R(-25), time: '13:30', venue: 'Jakarta' });
  // a type this page does not know (D9): shown under its own name
  add({ t: 'HHHH', type: 'STOCK_BUYBACK', role: 'BUYBACK_START', d: R(20), st: R(20), en: R(110), amt: 100, cur: 'IDR' });
  // an event whose key date is today: Running
  add({ t: 'CCCC', type: 'STOCK_SPLIT', d: T, cum: R(-1), ex: T, rec: R(1), ro: 1, rn: 2 });
  // filler: past dividends of made-up tickers over two years, so the list has more than one page
  const n = opts.filler ?? 230;
  for (let k = 0; k < n; k++) {
    const t = `QA${String(k % 20).padStart(2, '0')}`, ex = R(-20 - k * 3);
    const v = Math.round((1 + (k % 9) * 0.7) * 100) / 100, c = 500 + (k % 13) * 75;
    div(t, ex, Math.round(v * c) / 100, { day_d: rel(ex, -1), day_c: c, day_v: v, day_s: k % 17 === 0 ? 'basis_uncertain' : 'ok', last_d: last, last_c: c, last_v: v, last_s: 'ok' });
  }
  rows.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  const stocks = { ...STOCKS };
  for (let k = 0; k < 20; k++) stocks[`QA${String(k).padStart(2, '0')}`] = [`PT Contoh Q${k} Tbk`, 'Consumer Cyclicals'];
  const cols = Object.fromEntries(COLUMNS.map(c => [c, rows.map(r => r[c] ?? null)]));
  const statuses = {};
  for (const r of rows) if (r.type === 'DIVIDEND' || r.type === 'TENDER_OFFER') for (const p of ['day', 'last']) { const k = `${r.type}.${p}.${r[`${p}_s`]}`; statuses[k] = (statuses[k] || 0) + 1 }
  // the latest close of every stock of the list (`closes`, ca-check1 I-4); HHHH has none (a stock without a stored price)
  const closes = opts.closes === false ? undefined : Object.fromEntries(Object.keys(stocks).filter(t => t !== 'HHHH').sort().map((t, k) => [t, [last, 500 + k * 25]]));
  return {
    schema: 1, events_loaded: rel(T, -21), prices_through: last,
    round: { started: `${rel(T, -21)}T09:41:00+00:00`, finished: `${rel(T, -21)}T13:32:00+00:00` },
    // the latest committed round, which added nothing (ca-check1 B-1: the "Events to" pill names it)
    ...(opts.loaded === false ? {} : { loaded_round: { started: `${rel(T, -7)}T02:00:00+00:00`, finished: `${rel(T, -7)}T03:05:00+00:00` } }),
    ...(closes ? { closes } : {}),
    types: [...new Set(rows.map(r => r.type))].sort(), statuses,
    stocks: Object.fromEntries(Object.entries(stocks).sort()), outside: [...OUTSIDE],
    columns: [...COLUMNS], means: { t: 'ticker (made-up fixture)' }, ...cols,
  };
}

/** ERRORS M653 item 5: the document's two parts as the publisher's parts() writes them (corp_actions.py): the recent part
    holds the rows on or after the first day of the month `months` before the month of prices_through, with the document's
    header; the older part the other rows, columns only. `set` stands for the document's digest. */
export const RECENT = 'corp_actions-recent', OLDER = 'corp_actions-older';
export function recentFrom(doc, months = 3) {
  const a = doc.prices_through || doc.events_loaded, m = +a.slice(0, 4) * 12 + +a.slice(5, 7) - 1 - months;
  return `${String(Math.floor(m / 12)).padStart(4, '0')}-${String(m % 12 + 1).padStart(2, '0')}-01`;
}
export function makeParts(doc, months = 3) {
  const from = recentFrom(doc, months), set = fakeSha(JSON.stringify(doc)).slice(0, 32);
  const rec = [], old = [];
  doc.d.forEach((d, i) => (typeof d === 'string' && d >= from ? rec : old).push(i));
  const head = Object.fromEntries(Object.entries(doc).filter(([k]) => !doc.columns.includes(k)));
  const pick = (ix) => Object.fromEntries(doc.columns.map(c => [c, ix.map(i => doc[c][i])]));
  return {
    recent: { ...head, part: { from, set, of: 'recent', rows: rec.length, older_rows: old.length }, ...pick(rec) },
    older: { schema: doc.schema, part: { from, set, of: 'older', rows: old.length }, columns: [...doc.columns], ...pick(old) },
  };
}

/** the index edge-bff answers for the document; with `parts` (makeParts) the two parts are listed too, the older one only
    when it has rows, as the publisher does */
export function makeIndex(doc, parts = null) {
  const entry = (d) => { const text = JSON.stringify(d); return { sha256: fakeSha(text), bytes: text.length, rows: d.t.length, as_of: doc.events_loaded } };
  return { finished_at: doc.round?.finished ?? null, files: { [FILE]: entry(doc),
    ...(parts ? { [RECENT]: entry(parts.recent), ...(parts.older.t.length ? { [OLDER]: entry(parts.older) } : {}) } : {}) } };
}
