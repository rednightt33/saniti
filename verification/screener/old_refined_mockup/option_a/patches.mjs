/* The changes of option A to the page's own sources, written into the bundle only (apps/edge-bff is not touched). Each
   one replaces a line that must be there exactly once, so the build stops when the page changes. */
import path from 'node:path'; import { E, rd, swap, tfEdits } from '../shared.mjs';
const SRC = path.join(E, 'screener/src');
const L = {
  // the stock panel without a chart: "Why it passed" is the first view, "Stock vs IHSG" the second
  'preview.ts': [
    ["data-pvv=\"chart\" role=\"tab\" aria-selected=\"${S.pvView !== 'perf'}\" tabindex=\"${S.pvView !== 'perf' ? 0 : -1}\">${ico(IC.chart, 's')}Chart</button>", "data-pvv=\"chart\" role=\"tab\" aria-selected=\"${S.pvView !== 'perf'}\" tabindex=\"${S.pvView !== 'perf' ? 0 : -1}\">${ico(IC.check, 's')}Conditions</button>"],
    [": `<div><div class=\"legend\" id=\"dLegend\">${a ? legend(a) : ''}</div><div id=\"dChart\" style=\"position:relative\">${a ? '' : PV.error ? `<div class=\"pv-err note down\" role=\"alert\">${esc(PV.error)} ${pvRetry}</div>` : `<span class=\"ml-boot\">${spin(`Loading ${esc(tk)}`)}</span>`}</div></div>`;",
     ": a ? (why || `<p class=\"note\">This screen has no conditions yet. Add one to see why a stock passes.</p>`) : PV.error ? `<p class=\"note down\" role=\"alert\">${esc(PV.error)} ${pvRetry}</p>` : `<div class=\"pcard\">${spin(`Loading ${esc(tk)}`)}</div>`;"],
    ['${rmk}${pvSeg()}${view}${why}${facts}`;', '${rmk}${pvSeg()}${view}${facts}`;'],
    ["  if (S.pvView !== 'perf' && a) drawChart(a);\n", ''],
    ['to see its chart, why it passed or failed, and its remarks.', 'to see why it passed or failed, and its remarks.'],
  ],
  'layout/panes.ts': [['<span class="rail-t rail-l">Display chart</span>', '<span class="rail-t rail-l">Stock detail</span>'], ["rRail.title = 'Display chart';", "rRail.title = 'Stock detail';"], ['`Display chart${S.pick', '`Stock detail${S.pick'], ["'Resize the chart panel'", "'Resize the stock panel'"]],
  'timeframes.ts': tfEdits,
  'add-condition.ts': [
    ['import { capAllowsAdd,', 'import { rebase, capAllowsAdd,'],
    ['  const own = ownTf(r.tf);\n  if (own && !dailyOnlyOf(c)) c.tf = own;', '  if (r.tf && r.tf !== S.timeframe && !dailyOnlyOf(c)) c.tf = r.tf;'],
    ["own = ownTf(el.value); if (own) r.tf = own; else delete r.tf }", "own = el.value; if (own) r.tf = own }"],
    ['    S.cards.push(c);\n  }', '    S.cards.push(c); const was = S.timeframe; rebase(); if (S.timeframe !== was) ui.refresh("all");\n  }'],
  ],
  // a daily-only card says why under its rule, when it is open
  'builder.ts': [
    ['import { cardTf, cardTfHtml,', 'import { dailyOnlyOf, tfLive, cardTf, cardTfHtml,'],
    ['</div>${asOf}${review}\n', '</div>${tfWhy(c)}${asOf}${review}\n'],
    ['function condRow(c: Card): string {', 'const tfWhy = (c: Card) => { const d = tfLive() ? dailyOnlyOf(c) : null; return d ? `<div class="note tf-why">Daily only: it reads ${esc(d.why)}.</div>` : \'\' };\nfunction condRow(c: Card): string {'],
  ],
  // the dates as the EDGE head pills, once
  'app.ts': [
    ["`<span>${esc(dataLine(ctx.universe?.rows.length ?? ctx.R?.listed ?? 0, d!.evaluation_date, d!.published_at))}</span>", "`<span class=\"pill t-positive dpill\"><i></i>Prices to ${pillDate(d!.evaluation_date)}</span><span class=\"pill t-warning dpill\"><i></i>Broker data to ${pillDate((d as any).flow_through)}</span><span>${esc(dataLine(ctx.universe?.rows.length ?? ctx.R?.listed ?? 0, d!.evaluation_date, d!.published_at).replace(/ · close [^·]+·/, ' ·'))}</span>"],
    ['const headDrawn = {', "const pillDate = (x: string) => new Date(x + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short', timeZone:'UTC' }).replace(',', '');\nconst headDrawn = {"],
  ],
};
const seen = new Set();
export const patches = { name: 'patches', setup(b) {
  b.onLoad({ filter: /screener\/src\/.*\.ts$/ }, a => { const k = path.relative(SRC, a.path); if (!L[k]) return; seen.add(k); return { loader: 'ts', contents: L[k].reduce((s, [x, y]) => swap(s, x, y), rd(a.path)) } });
  // the test data's broker window ends six sessions behind the prices (shared.mjs dates)
  b.onLoad({ filter: /tests\/fixture\/api\.ts$/ }, a => ({ loader: 'ts', contents: swap(rd(a.path), 'broker_behind_sessions:1', 'broker_behind_sessions:6') }));
  b.onEnd(() => { for (const k of Object.keys(L)) if (!seen.has(k)) throw new Error('patches.mjs: not in the bundle: ' + k) });
} };
/** the page's sheet: one step of small sizes instead of two (10.5 and 11, 11.5 and 12), and room for the note bar */
export const patchCss = s => swap(swap(s, '--fs-2xs:10.5px;', '--fs-2xs:11px;'), '--fs-sm:11.5px;', '--fs-sm:12px;').replace(/font-size:10(\.5)?px/g, 'font-size:11px').replace(/font-size:11\.5px/g, 'font-size:12px')
  .replace('padding:22px var(--s-10) var(--s-8);height:100vh;', 'padding:16px var(--s-10) var(--s-8);height:calc(100vh - 36px);');
