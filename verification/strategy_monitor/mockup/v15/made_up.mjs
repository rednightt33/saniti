/* Made-up trades for mockup v15: as many, as often won and as large on average as the row's own figures say, the dates and the order by a fixed seed. No market data. */
const rnd = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261), D = 86400;
const few = { rp_6: 4, rp_7: 7, rp_3: 2, rp_1: 1, ai_336: 9, ai_354: 3, ai_288: 5, ai_163: 2, merah_a: 3, merah_c: 11, merah_d: 6, merah_e: 2 }, OPEN = { rp_6: -.34, ai_336: -.48, merah_d: 2.1 };
/** figures: [trades, won %, average win, average loss]; a strategy without a target ends by its stop or its time */
export function trades(id, [n, won, win, loss], { since, paper, now, hours, target = true }) {
  const q = rnd(hash(id + '|2')), batch = (n, from, to, live) => {
    const w = Math.round(n * won / 100), kinds = Array.from({ length: n }, (_, i) => i < w); for (let i = n - 1; i > 0; i--) { const j = Math.floor(q() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]] }
    const T = kinds.map(g => { const time = q() < (g ? target ? .22 : 1 : .15); return { g, why: time ? 'time' : g ? 'target' : 'stop', x: time ? .15 + q() * (g && !target ? 2.2 : .8) : .72 + q() * .56 } });
    for (const g of [true, false]) { const m = T.filter(t => t.g === g), s = m.reduce((a, t) => a + t.x, 0) / (m.length || 1); for (const t of m) t.pct = +((g ? win : loss) * t.x / s).toFixed(2) }
    const at = Array.from({ length: n }, () => from + q() * (to - from - 2 * D)).sort((a, b) => a - b); let last = 0;
    return T.map((t, i) => { const s = Math.max(at[i], last + 3600), e = s + (t.why === 'time' ? hours : Math.max(.6, hours * (.06 + q() * .7))) * 3600; last = e; return { t: Math.round(s / 300) * 300, end: Math.round(Math.min(e, to - 300) / 300) * 300, pct: t.pct, why: t.why, paper: live } });
  };
  return [...batch(n, since, paper, false), ...batch(few[id.split('|').pop()] ?? 0, paper, now, true)];
}
export const report = (id, fig, o) => { const k = id.split('|').pop(); return { since: o.since, paper_from: o.paper, trades: trades(id, fig, o), open: k in OPEN ? { t: o.now - 7200, pct: OPEN[k] } : null, updated: o.now } };
