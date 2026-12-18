/* MADE-UP Radar files in the shapes of verification/radar/FILES.md (invented tickers, names and figures; no market data),
   made in the browser by the fixture build for the look checks (tests/fixture/main.ts: ?data=madeup or ?data=wide), so a
   check runs on any machine, without a rehearsal's saved files (tests/fixture/save.py).

   UD468 A (ERRORS M941; EXEC-REFINE-17DEC, the user 2026-12-18 "Sesuai, bangun semua"): `wide` makes the rows as wide as
   the beta's real lists, where the Candidates columns took 1160 px against a 938 px card at 1440 px (1046 at 1152, 356 on a
   phone): company names as long as the real ones, stocks found by several filters at once (one "Also in" badge each), and
   rupiah amounts in the trillions. The saved rehearsal files are narrower, which is why the cut edge was not seen. */

/** a repeatable random number in [0, 1) (the same files on every run) */
function random(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const LV = ['loose', 'standard', 'strict'] as const;
const GATES = ['broad', 'liquid'] as const;
const MEAS = ['foreign_net_5d', 'buy_days_5d', 'foreign_ratio_5d', 'foreign_net_5d_pct252', 'foreign_net_5d_z252', 'foreign_ratio_5d_prev',
  'foreign_ratio_5d_change', 's2_rank_broad', 's2_rank_liquid', 's3_net_buyers', 's3_cr3_excess', 's3_group_rank_broad', 's3_group_rank_liquid',
  's3_intensity', 's3_intensity_rank_broad', 's3_intensity_rank_liquid', 'foreign_ratio_5d_pct252', 'foreign_ratio_5d_pct252_change', 'fl34_5d_prev',
  'fl34_5d', 'inst_net_5d', 'inst_share_5d', 'foreign_net_1d', 'rz_foreign_ratio_1d', 'rz_net_vs_adv20', 'net_vs_adv20', 'net_1d_pct252'];
// invented words for the long names of `wide` (a real name runs to 40 characters and more)
const WORDS = ['Nusantara', 'Sejahtera', 'Makmur', 'Abadi', 'Perkasa', 'Gemilang', 'Sentosa', 'Mandiri', 'Lestari', 'Utama', 'Jaya', 'Kencana',
  'Samudra', 'Cemerlang', 'Persada', 'Bersama'];

export function madeUpFiles(wide = false): Record<string, unknown> {
  const r = random(wide ? 11 : 7);
  const N = wide ? 120 : 320;
  // four letters with an X third, as in no IDX code of today: AAXA, BAXH ...
  const tick = (i: number) => String.fromCharCode(65 + (i % 26), 65 + (Math.floor(i / 26) % 26), 88, 65 + (i * 7) % 26);
  const tickers = Array.from({ length: N }, (_, i) => tick(i));
  const dates: string[] = [];
  for (const d = new Date('2026-11-09T00:00:00Z'); dates.length < 60; d.setUTCDate(d.getUTCDate() - 1)) { const w = d.getUTCDay(); if (w && w < 6) dates.unshift(d.toISOString().slice(0, 10)) }
  const F: [string, number, string, string | null, boolean][] = [['S1', 1, 'S1', null, true], ['S2', 2, 'S2', null, true], ['S3', 3, 'S3', null, true],
    ['S6', 4, 'S6', null, true], ['S6D_RATIO', 5, 'S6D', 'Ratio', true], ['S6D_RANK', 6, 'S6D', 'Rank', false], ['S6D_BOTH', 7, 'S6D', 'Both', false],
    ['S7', 8, 'S7', null, true], ['S8', 9, 'S8', null, true]];
  const filters = F.map(([id, position, column, variant, dv]) => ({ id, position, column, column_label: column === 'S6D' ? 'S6Δ' : column, variant,
    default_variant: dv, name: `Made-up filter ${id}`, question: `Which stocks does made-up filter ${id} pick up?`, warning: 'Made-up data for the look check.',
    sort_label: 'score', own_levels: id === 'S8' }));
  const rules: Record<string, unknown>[] = [];
  for (const f of filters) for (const level of f.own_levels ? ['standard'] : LV) for (const c of (f.own_levels ? 'ABC' : 'ABCD'))
    rules.push({ filter: f.id, cond: c, level, label: `Condition ${c} of ${f.id}`, threshold: 1, threshold2: null, status: 'decided' });
  const name = (t: string, i: number) => wide ? `PT ${WORDS[i % 16]} ${WORDS[(i * 5 + 3) % 16]} ${WORDS[(i * 11 + 7) % 16]} ${t} (Persero) Tbk` : `PT Contoh ${t} Tbk`;
  const names = Object.fromEntries(tickers.map((t, i) => [t, name(t, i)]));
  const lists = [{ key: 'INDEX:1', kind: 'INDEX', code: 'MADE45', name: 'Made-up 45', members: tickers.slice(0, 45) }];
  const files: Record<string, unknown> = {};
  files['radar-meta'] = { schema: 1, levels: LV, gates: GATES, filters, rules, names, lists };
  const counts: Record<string, Record<string, number[]>> = {};
  for (const f of filters) { counts[f.id] = {}; for (const l of LV) for (const g of GATES) counts[f.id][`${l}/${g}`] = dates.map(() => Math.floor(r() * (l === 'loose' ? 90 : l === 'standard' ? 60 : 25))) }
  const boards = dates.slice(-3);
  files['radar-days'] = { schema: 1, dates, gate: { universe_n: dates.map(() => N), broad_cut: dates.map(() => 1e9), liquid_cut: dates.map(() => 5e9),
    broad_n: dates.map(() => 280), liquid_n: dates.map(() => 160) }, counts, ihsg: dates.map((_, i) => 7000 + i * 3 + r() * 40),
    broker_through: dates[dates.length - 1], prices_through: '2026-11-20', boards };
  // `wide`: every filter finds its stocks among the first POOL tickers, so most stocks are found by several filters
  const POOL = wide ? 40 : N;
  const rupiah = () => (r() - 0.35) * (wide ? 9e12 : 5e10);
  for (const d of boards) {
    const close = tickers.map(() => Math.round(100 + r() * 9000));
    const rows: Record<string, unknown[]> = { filter: [], stock: [], level: [], gate: [], status: [], met: [], cond_n: [], run_day: [], left_reason: [], strong: [], sort_value: [], flag: [] };
    for (const f of filters) for (const level of f.own_levels ? ['standard'] : LV) for (const gate of GATES) {
      const n = Math.min(POOL - 14, f.own_levels ? 30 : level === 'loose' ? 70 : level === 'standard' ? 45 : 18), cn = f.own_levels ? 3 : 4, used = new Set<number>();
      for (let k = 0; k < n + 12; k++) {
        let i: number; do { i = Math.floor(r() * (k < n ? POOL : N)) } while (used.has(i)); used.add(i);
        const st = k < n ? 'hit' : k < n + 8 ? 'near' : 'left';
        rows.filter.push(f.id); rows.stock.push(i); rows.level.push(level); rows.gate.push(gate); rows.status.push(st);
        rows.met.push(st === 'hit' ? (1 << cn) - 1 : st === 'near' ? ((1 << cn) - 1) & ~(1 << Math.floor(r() * cn)) : 1); rows.cond_n.push(cn);
        rows.run_day.push(st === 'hit' ? 1 + Math.floor(r() * 6) : null); rows.left_reason.push(st === 'left' ? 'B' : null);
        rows.strong.push(f.own_levels && st === 'hit' ? r() > 0.5 : null);
        rows.sort_value.push(st === 'left' ? null : r() * 10); rows.flag.push(r() < (wide ? 0.3 : 0.05) ? 'outlier' : null);
      }
    }
    files[`radar-board-${d}`] = { schema: 1, date: d, stocks: { ticker: tickers, close, chg_1d: tickers.map(() => +(r() * 8 - 4).toFixed(2)),
      spark: close.map(c => Array.from({ length: 20 }, () => Math.round(c * (0.9 + r() * 0.2)))) }, rows,
      measures: { columns: MEAS, values: tickers.map(() => MEAS.map(m => /net_5d$|net_1d$|inst_net/.test(m) ? rupiah() : /days/.test(m) ? Math.floor(r() * 6)
        : /rank|pct/.test(m) ? r() * 100 : /buyers/.test(m) ? Math.floor(r() * 20) : r() * 2)) } };
  }
  for (const f of filters) {
    const hits: Record<string, unknown[]> = { date: [], stock: [], level: [], gate: [], run_day: [] };
    for (let di = 0; di < dates.length; di++) for (const level of f.own_levels ? ['standard'] : LV) for (const gate of GATES) for (let k = 0; k < 12; k++) {
      hits.date.push(di); hits.stock.push(Math.floor(r() * POOL)); hits.level.push(level); hits.gate.push(gate); hits.run_day.push(1 + Math.floor(r() * 4));
    }
    files[`radar-f-${f.id.toLowerCase()}`] = { schema: 1, filter: f.id, dates, stocks: { ticker: tickers, close: tickers.map(() => dates.map(() => Math.round(100 + r() * 9000))) },
      hits, left: { date: [], stock: [], level: [], gate: [], left_reason: [] } };
  }
  const index: Record<string, unknown> = {};
  for (const n of Object.keys(files)) index[n] = { sha256: n.padEnd(64, '0').slice(0, 64), bytes: 1, rows: 1, as_of: dates[dates.length - 1] };
  files.index = { finished_at: 'fixture', files: index };
  return files;
}
