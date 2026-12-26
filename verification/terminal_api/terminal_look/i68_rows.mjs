/* The SYNTHETIC rows of the I68 checks (i68_settings_check.mjs, i68_hide_check.mjs; one module since the check round of
   2026-12-26, E3-2: each held a copy): a seeded walk in regimes, made-up prices of SYNX, 1h bars 09:00-16:00 WIB without 12:00 from
   2023-01-02 to 2026-12-17, never market data. Which patterns still live at its last bar moves with the engine, so the walk ends
   where the drawing the Terminal makes (terminal/src/lab, DRAWINGS.chart_patterns) holds what the checks work with, read by the
   Terminal's own axis rule (cpAxis): a day on which one living pattern's target alone widens the price axis upwards in the
   first view (CP84 A2), and stands past the 1.3 times once zoomed in on it. None in the last DAYS days: an error naming this file,
   never a check of nothing. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const DAYS = 400, FROM = 76, VIEW = 415, ROOM = 18;  /* FROM: tried first (the day found on 2026-12-26), so the search is one scan while it holds */      // the bars of the first view at 1440 px, and the empty ones at its right

export function walk() {
  let a = 68; const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
  const tick = x => Math.max(5, Math.round(x / 5) * 5), ix = [];
  let p = 4000, drift = 0, left = 0;
  for (let d = new Date(Date.UTC(2023, 0, 2)); d <= new Date(Date.UTC(2026, 11, 17)); d.setUTCDate(d.getUTCDate() + 1)) {
    if ([0, 6].includes(d.getUTCDay())) continue;
    const base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 2, 0) / 1000;
    for (let m = 0; m < 420; m += 60) {
      if (m >= 180 && m < 240) continue;
      if (left-- <= 0) { const k = r(); drift = k < .3 ? .0015 + r() * .003 : k < .55 ? -(.0015 + r() * .003) : (r() - .5) * .0008; left = 6 + Math.floor(r() * 40) }
      const o = p; p = p * (1 + drift + (r() - .5) * .012);
      ix.push([base + m * 60, tick(o), tick(Math.max(o, p) * (1 + r() * .004)), tick(Math.min(o, p) * (1 - r() * .004)), tick(p), Math.round(1e5 * (0.5 + r()))]);
    }
  }
  return ix;
}

/** the walk up to a day with a living pattern to work with, by the Terminal's own drawing and axis rule
    (apps/edge-bff/terminal/tests/calc/chart_patterns_hide.test.ts runs it on every push: these checks run in no workflow) */
export function living(DRAWINGS, cpAxis) {
  const ix = walk();
  for (let k = 0; k < DAYS; k++) {
    const back = (FROM + k) % DAYS, x = ix.slice(0, ix.length - 6 * back), n = x.length, col = k => x.map(v => v[k]), H = col(2), L = col(3);
    const list = DRAWINGS.chart_patterns({ T:col(0), O:col(1), H, L, C:col(4), V:col(5) }, {}).patterns, axis = (l, a, b) => cpAxis({ list:l, low:L, high:H, off:0 }, a, b);
    const full = axis(list, n - VIEW, n + ROOM); if (!full?.range || full.range[1] <= full.base[1]) continue;
    if (list.some(q => { if (!full.taken.includes(q.g) || q.target.v1 !== full.range[1]) return false;
      const near = axis(list, q.target.i - 24, q.target.i + 8);
      return axis(list.filter(o => o !== q), n - VIEW, n + ROOM).range === null && near.range === null && !near.taken.includes(q.g) })) return x;
  }
  throw new Error(`i68_rows.mjs: no living pattern whose target alone widens the axis in the last ${DAYS} days of the walk; take another seed`);
}
export async function rows() {
  await import('../../../apps/backtest-worker/loader/register.mjs');
  await import('../../../apps/edge-bff/terminal/src/lab/index.ts');
  const { DRAWINGS } = await import('../../../apps/edge-bff/terminal/src/calc/indicators.ts'), { cpAxis } = await import('../../../apps/edge-bff/terminal/src/app/cpDraw.ts');
  return living(DRAWINGS, cpAxis);
}

/** the files serve.mjs reads: the 1h bars, their days, and an index of half the price */
export async function writeRows(dir) {
  const ix = await rows(), daily = [];
  for (const [t, o, h, l, c, v] of ix) { const day = new Date((t + 7 * 3600) * 1000).toISOString().slice(0, 10), g = daily.at(-1);
    if (g && g[0] === day) { g[2] = Math.max(g[2], h); g[3] = Math.min(g[3], l); g[4] = c; g[5] += v } else daily.push([day, o, h, l, c, v]) }
  const put = (n, x) => writeFileSync(join(dir, n), JSON.stringify({ rows:x }));
  put('ix_SYNX_1h.json', ix); put('px_SYNX.json', daily); put('px_IHSG.json', daily.map(x => [x[0], x[1] / 2, x[2] / 2, x[3] / 2, x[4] / 2, x[5]]));
  return ix.length;
}
