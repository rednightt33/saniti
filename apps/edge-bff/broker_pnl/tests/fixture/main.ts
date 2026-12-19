/* EXEC-BROKER-PNL P6, fixture build only (vite --mode fixture): the page on small made-up files (make.mjs, files.ts; no
   market data), for the look check. Never part of the production build (tests/bundle.test.mjs).
   Query hooks of tests/look/check.mjs: ?theme=dark, ?lab=0 (a session without broker_pnl_lab.custom: the live site's
   main page), ?site=live (the stock answers cut to one year), ?fail=1 (every read refused: the error state and Try
   again), ?stockfail=1 (the stock answers refused), ?slow=<ms> (the stock answers wait), ?empty=1 (a meta file without
   stocks), ?crit=0 (the criteria read refused: Accumulation offers Any only), ?critlab=weak (that criterion served as
   lab, as the beta lists it to the admin), ?many=<n> (n more stocks Z000..: Depth vs size has more than its Top 30;
   Z000 is a new listing whose 3M and YTD returns have no start), ?noret=1 (a publication before UD129: no returns file,
   the meta names the price date), ?retfail=1 (the returns file read refused until window.__healRet()), ?cleared=<T> (T's broker rows clear as one board: the group of every side nets to 0), ?quiet=<B> (broker B without a row in any period), window.__bundles (a stock answer the check hands in, by ticker), ?nolists=1 (a meta without its index lists), ?uni=big (12 sectors, 58 industries, 33 index lists of long made-up names), ?fileslow=<ms> (the period files and the Custom answer wait: check C1207-H03, H04), ?latep=<T>[:k] and ?ipo=<T>[:k] (RF34: T's closes, or closes and broker rows, start k sessions before its last). window.__nav
   records the shell navigations the page asks for. */
import '../../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import '../../src/styles/broker_pnl.css';
import '../../../shared/broker-picker.css';
import '../../../shared/broker-row.css';   // EXEC-TERMINAL-REFINE R9: a broker row as every add-broker menu shows it
import '../../../shared/uni-picker.css';   // round4-u: the Universe picker's one look (the Leaderboard's too)
import { start } from '../../src/app.ts';
import { LWREG } from '../../src/lw.ts';
import { PnlError } from '../../src/api.ts';
import type { AggregateAnswer, PnlApi } from '../../src/types.ts';
import { issuerLogoSrc } from '../../../shared/issuer-logos.ts';
import { aggregate, build, custom } from './files.ts';
// the repository's Accumulation criteria, as edge-bff serves them to the admin (the production page never imports the file)
import CRIT from '../../../catalog/broker_pnl_criteria.json';
// @ts-ignore: a plain module of the tests
import { fakeSha, uniBig } from './make.mjs';

const p = new URLSearchParams(location.search);
const live = p.get('site') === 'live', B = build({ ...(live ? { site: 'live', from: '2025-11-09' } : {}), extra: +(p.get('many') || 0) });
if (p.get('empty') === '1') (B.files['broker_pnl-meta'] as any).stocks = [];
// a publication before the index lists (the meta has no `lists`)
if (p.get('nolists') === '1') delete (B.files['broker_pnl-meta'] as any).lists;
/* ?uni=big (round4-u, the user 2026-12-18 on the Universe picker: "terlalu dempet"): the meta at the published files' size,
   12 sectors, 58 industries and 33 index lists with long made-up names and made-up members (make.mjs uniBig); with
   ?many=60 or more every industry holds a stock */
if (p.get('uni') === 'big') uniBig(B.files['broker_pnl-meta'] as any);
// a publication before UD129: no returns file, the price date in the meta
if (p.get('noret') === '1') { (B.files['broker_pnl-meta'] as any).prices_through = (B.files['broker_pnl-returns'] as any).prices_through; delete B.files['broker_pnl-returns'] }
// ?cleared=<T>: T's answer as one board clears it (every lot one broker-side bought, another sold): one more row per date
// of XJ-F takes the rest, so the group of every broker-side nets to 0 lots each session (the lots pane's note)
for (const t of (p.get('cleared') || '').split(',').filter(x => B.bundles[x])) {
  const b = B.bundles[t].broker as any, rest = new Map<string, number>();
  b.d.forEach((d: string, k: number) => rest.set(d, (rest.get(d) ?? 0) + b.bl[k] - b.sl[k]));
  rest.forEach((v, d) => { if (!v) return; const px = (B.bundles[t].price.c[B.bundles[t].price.d.indexOf(d)] as number) || 1;
    b.d.push(d); b.b.push('XJ'); b.i.push('F'); b.bl.push(Math.max(0, -v)); b.sl.push(Math.max(0, v)); b.bv.push(Math.max(0, -v) * 100 * px); b.sv.push(Math.max(0, v) * 100 * px) });
}
// ?quiet=<B>: broker B neither traded nor held lots in any period (UD188: the toolbar's "No trade or position in this
// period"): its rows left out of the sides files and of the stock answers (the stocks files keep their figures)
for (const q of (p.get('quiet') || '').split(',').filter(Boolean)) {
  for (const [n, f] of Object.entries(B.files)) if (n.includes('-sides-')) { const c = (f as any).columns.indexOf('broker'); (f as any).rows = (f as any).rows.filter((r: unknown[]) => r[c] !== q) }
  for (const t in B.bundles) { const b = B.bundles[t].broker as any, keep = b.b.map((x: string, k: number) => (x === q ? -1 : k)).filter((k: number) => k >= 0);
    for (const c of ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl']) b[c] = keep.map((k: number) => b[c][k]) }
}
// RF34 (round 5 U3): ?latep=<T>[:k]: T's daily closes start k sessions before its last (default 20) while its broker rows stay (a
// close starting later than the broker data); ?ipo=<T>[:k]: its broker rows start there too (a stock listed inside the period)
for (const [q, both] of [[p.get('latep'), false], [p.get('ipo'), true]] as const) {
  if (!q) continue;
  const [t, k] = q.split(':'), b = B.bundles[t] as any; if (!b) continue;
  const cut = b.price.d[Math.max(0, b.price.d.length - (+k || 20))], keep = (d: string[]) => d.map((x, i) => (x >= cut ? i : -1)).filter(i => i >= 0);
  const kp = keep(b.price.d); for (const c of ['d', 'o', 'h', 'l', 'c']) b.price[c] = kp.map((i: number) => b.price[c][i]);
  if (both) { const kb = keep(b.broker.d); for (const c of ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl']) b.broker[c] = kb.map((i: number) => b.broker[c][i]) }
}
let fail = p.get('fail') === '1', retFail = p.get('retfail') === '1';
(window as any).__healRet = () => { retFail = false };
const stockFail = p.get('stockfail') === '1', slow = +(p.get('slow') || 0), fileSlow = +(p.get('fileslow') || 0);
const index = { finished_at: '2026-11-20T11:00:00Z', files: Object.fromEntries(Object.keys(B.files).map(n => [n, { sha256: fakeSha(n), bytes: 1, rows: 1, as_of: B.meta.as_of }])) };
const refuse = () => Promise.reject(new PnlError('BROKER_PNL_UNAVAILABLE', 'The Broker P&L data could not be read from the terminal service. Try again in a minute; nothing on this page changed.', 503));
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const calls: Record<string, number> = ((window as any).__calls = { aggregate: 0, stock: 0, custom: 0, sides: 0 });
const api: PnlApi = {
  index: async () => (fail ? refuse() : index),
  criteria: async () => (fail || p.get('crit') === '0' ? refuse() : JSON.parse(JSON.stringify({ figures: CRIT.figures,
    criteria: CRIT.criteria.map(c => (c.id === p.get('critlab') ? { ...c, release: 'lab' } : c)) }))),
  file: async <T>(name: string) => { if (fail || (retFail && name === 'broker_pnl-returns')) return refuse(); if (name.includes('sides')) calls.sides++; await wait(name.includes('-stocks-') || name.includes('-sides-') ? 10 + fileSlow : 10); if (!(name in B.files)) throw new PnlError('BROKER_PNL_FILE_NOT_PUBLISHED', 'not published', 404); return B.files[name] as T },
  aggregate: async ask => { calls.aggregate++; await wait(30); return aggregate(B, ask) as AggregateAnswer },
  stock: async t => { calls.stock++; if (slow) await wait(slow); if (stockFail) return refuse(); const b = (window as any).__bundles?.[t] ?? B.bundles[t]; if (!b) throw new PnlError('BROKER_PNL_NO_PRICE', 'no price', 404); return b },
  custom: async (from, to) => { calls.custom++; await wait(30 + fileSlow); return custom(B, from, to) },
  can: async cap => p.get('lab') !== '0' && cap === 'broker_pnl_lab.custom',
  nav: (route, ticker) => { ((window as any).__nav ??= []).push({ route, ticker }) },
  // the Terminal's logo list: every stock named (the look check's server answers AAAA's image and refuses the others, which
  // fall back to their monogram), as the Corporate Actions fixture; ?nologo=1: no list
  logos: async () => (p.get('nologo') === '1' ? {} : Object.fromEntries(Object.keys(B.bundles).map(t => [t, t.toLowerCase() + '01']))),
  logoSrc: issuerLogoSrc,
};
(window as any).__heal = () => { fail = false };
(window as any).__charts = () => LWREG.size;          // D-16: the charts the page holds
if (p.get('theme') === 'dark') { document.documentElement.dataset.theme = 'dark'; document.documentElement.classList.add('dark') }
const page = start(api, document.getElementById('view') as HTMLElement);
// the production entry's theme path (src/main.ts): the shell's key changed in another tab (or a check's StorageEvent) sets
// the theme and draws the page again (the look check's theme round trip, ERRORS M607)
addEventListener('storage', e => {
  if (e.key !== 'edge-auth-monitor-theme' && e.key !== null) return;
  let dark = false; try { dark = localStorage.getItem('edge-auth-monitor-theme') === 'dark' } catch { /* storage off: light */ }
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.documentElement.classList.toggle('dark', dark);
  page.rerender();
});
void page.boot();
