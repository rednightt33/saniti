/* EXEC-BROKER-PNL P6, fixture build only (vite --mode fixture): the page on small made-up files (make.mjs, files.ts; no
   market data), for the look check. Never part of the production build (tests/bundle.test.mjs).
   Query hooks of tests/look/check.mjs: ?theme=dark, ?lab=0 (a session without broker_pnl_lab.custom: the live site's
   main page), ?site=live (the stock answers cut to one year), ?fail=1 (every read refused: the error state and Try
   again), ?stockfail=1 (the stock answers refused), ?slow=<ms> (the stock answers wait), ?empty=1 (a meta file without
   stocks), ?crit=0 (the criteria read refused: Accumulation offers Any only), ?critlab=weak (that criterion served as
   lab, as the beta lists it to the admin), ?many=<n> (n more stocks Z000..: Depth vs size has more than its Top 30;
   Z000 is a new listing whose 3M and YTD returns have no start), ?noret=1 (a publication before UD129: no returns file,
   the meta names the price date), ?retfail=1 (the returns file read refused until window.__healRet()). window.__nav
   records the shell navigations the page asks for. */
import '../../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../src/styles/broker_pnl.css';
import { start } from '../../src/app.ts';
import { LWREG } from '../../src/lw.ts';
import { PnlError } from '../../src/api.ts';
import type { AggregateAnswer, PnlApi } from '../../src/types.ts';
import { issuerLogoSrc } from '../../../shared/issuer-logos.ts';
import { aggregate, build, custom } from './files.ts';
// the repository's Accumulation criteria, as edge-bff serves them to the admin (the production page never imports the file)
import CRIT from '../../../catalog/broker_pnl_criteria.json';
// @ts-ignore: a plain module of the tests
import { fakeSha } from './make.mjs';

const p = new URLSearchParams(location.search);
const live = p.get('site') === 'live', B = build({ ...(live ? { site: 'live', from: '2025-11-09' } : {}), extra: +(p.get('many') || 0) });
if (p.get('empty') === '1') (B.files['broker_pnl-meta'] as any).stocks = [];
// a publication before UD129: no returns file, the price date in the meta
if (p.get('noret') === '1') { (B.files['broker_pnl-meta'] as any).prices_through = (B.files['broker_pnl-returns'] as any).prices_through; delete B.files['broker_pnl-returns'] }
let fail = p.get('fail') === '1', retFail = p.get('retfail') === '1';
(window as any).__healRet = () => { retFail = false };
const stockFail = p.get('stockfail') === '1', slow = +(p.get('slow') || 0);
const index = { finished_at: '2026-11-20T11:00:00Z', files: Object.fromEntries(Object.keys(B.files).map(n => [n, { sha256: fakeSha(n), bytes: 1, rows: 1, as_of: B.meta.as_of }])) };
const refuse = () => Promise.reject(new PnlError('BROKER_PNL_UNAVAILABLE', 'The Broker P&L data could not be read from the terminal service. Try again in a minute; nothing on this page changed.', 503));
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const calls: Record<string, number> = ((window as any).__calls = { aggregate: 0, stock: 0, custom: 0, sides: 0 });
const api: PnlApi = {
  index: async () => (fail ? refuse() : index),
  criteria: async () => (fail || p.get('crit') === '0' ? refuse() : JSON.parse(JSON.stringify({ figures: CRIT.figures,
    criteria: CRIT.criteria.map(c => (c.id === p.get('critlab') ? { ...c, release: 'lab' } : c)) }))),
  file: async <T>(name: string) => { if (fail || (retFail && name === 'broker_pnl-returns')) return refuse(); if (name.includes('sides')) calls.sides++; await wait(10); if (!(name in B.files)) throw new PnlError('BROKER_PNL_FILE_NOT_PUBLISHED', 'not published', 404); return B.files[name] as T },
  aggregate: async ask => { calls.aggregate++; await wait(30); return aggregate(B, ask) as AggregateAnswer },
  stock: async t => { calls.stock++; if (slow) await wait(slow); if (stockFail) return refuse(); const b = B.bundles[t]; if (!b) throw new PnlError('BROKER_PNL_NO_PRICE', 'no price', 404); return b },
  custom: async (from, to) => { calls.custom++; await wait(30); return custom(B, from, to) },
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
void start(api, document.getElementById('view') as HTMLElement).boot();
