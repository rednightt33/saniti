/* Agent E (EXEC-MCAP check 2026-12-15): the Sector page on made-up files whose weight basis is market cap, the way the publisher writes
   them after M5-3 (weight_basis 'market_cap', weight_label 'market capitalisation', value_20d the traded value). Test entry only.
     ?basis=adv  the older basis (adv20_value, label '20-day average traded value')   ?tv=0  day files without value_20d (an older file)
     ?per=<n>    stocks per industry (35: the production's size)                      ?theme=dark */
import '../../../../../apps/edge-bff/shared/focus-modality.ts';
import '../../../../../apps/edge-bff/shared/table-rove.ts';
import '../../../../../apps/edge-bff/sector/src/styles/sector.css';
import { start } from '../../../../../apps/edge-bff/sector/src/app.ts';
import type { SectorApi } from '../../../../../apps/edge-bff/sector/src/types.ts';
// @ts-ignore: a plain module of the tests
import { makeFiles } from '../../../../../apps/edge-bff/sector/tests/fixture/make.mjs';

const p = new URLSearchParams(location.search);
const per = +(p.get('per') || 0) || undefined, mc = p.get('basis') !== 'adv', noTv = p.get('tv') === '0';
const made = makeFiles(per ? { perIndustry: per } : {});
const h = (s: string) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return x / 4294967296 };
const capOf = (t: string) => Math.round(3e11 * (1 + 600 * Math.pow(h(t), 3)));   // 0.3T .. 180T, not ordered like the traded value
if (mc) {
  const meta = made.files['sector-meta'];
  meta.weight_basis = 'market_cap'; meta.weight_label = 'market capitalisation';
  const tick: string[] = meta.stocks.ticker;
  for (const [name, doc] of Object.entries<any>(made.files)) {
    if (name.startsWith('sector-day-')) {
      doc.stocks.value_20d = doc.stocks.weight.map((w: number | null) => (w != null && w > 0 ? Math.round(w * 1000) : null));   // the traded value, in a size of its own
      doc.stocks.weight = doc.stocks.i.map((k: number) => capOf(tick[k]));
      if (noTv) delete doc.stocks.value_20d;
    } else if (name.startsWith('sector-stocks-')) {
      const caps: number[] = doc.ticker.map(capOf), tot = caps.reduce((a, b) => a + b, 0);
      doc.weight_basis = 'market_cap'; doc.weight_label = 'market capitalisation'; doc.weight_fn = 'fixture-mcap';
      doc.raw_weight = doc.ticker.map((_: string, i: number) => doc.close[i].map((c: number | null) => (c != null ? caps[i] : null)));
      doc.weight = doc.ticker.map((_: string, i: number) => doc.close[i].map((c: number | null) => (c != null ? Math.round(caps[i] / tot * 1e5) / 1e3 : null)));
    }
  }
} else if (noTv) for (const [name, doc] of Object.entries<any>(made.files)) if (name.startsWith('sector-day-')) delete doc.stocks.value_20d;
const api: SectorApi = { index: async () => made.index, file: async <T>(name: string) => { const d = made.files[name]; if (!d) throw new Error(`no fixture ${name}`); return d as T } };
if (p.get('theme') === 'dark') { document.documentElement.dataset.theme = 'dark'; document.documentElement.classList.add('dark') }
void start(api, document.getElementById('view') as HTMLElement, { example: false }).boot();
