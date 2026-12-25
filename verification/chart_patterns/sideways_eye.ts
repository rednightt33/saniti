/* EXEC-CHART-PATTERNS CP219 (the user 2026-12-25: "coba buat galeri sideways dengan matamu sendiri dulu"): sideways
   channels the agent marks by eye on plain charts, before it looks at any output of the engine.

   (then, after SE1, the same day: "kamu kasih minimal 5 galeri lagi sideways yang dijalankan oleh kamu, jadi didetek oleh
   mata kamu, baru nanti diambil fingerprintnya": galleries SE2 to SE6 on windows E2 to E6, CP220.)

   Step 1, --windows <n>: windows of WIN bars drawn at random (one a stock, none of a stock an earlier tag used; E1 half
   daily, half 4 hours, from E2 on a third each of daily, 4 hours and 1 hour; a window with more than 15% of bars without a
   range is drawn again), candles only, a bar ruler below and a price ruler 0 to 100 at the left; sheets in out/eye/. Which stock and which dates stand only in out/eye/windows-<tag>.json, never in Git.
   Step 2: the agent writes the marks from the pictures alone (labels/eye_sideways.json for E1, labels/eye_sideways_<tag>.txt
   after it, a line a box): its window, its first bar, its last bar (the bar before the breakout, or the last one seen
   inside), its upper and lower line on the 0 to 100 ruler, and P (meets all eight things below) or M (fails one).
   Step 3, --gallery: the marked boxes for the user, cut at the first close beyond a line (or a few bars after the last bar
   marked when none came), and, for the key alone, whether the engine shows the same box.

   The eight things looked for, written before the first picture was seen:
   1 both lines are level; 2 each line turned the price at least twice, at separate times; 3 the turns alternate, the price
   goes from one line to the other and is not stuck at one; 4 the lines run where the price turned (a lone wick may stand
   out), not at the farthest wick; 5 the box starts at the first turn after the move into it has ended; 6 at least 20 bars;
   7 the closes neither bend nor lean over the box; 8 the box is clearly lower than the moves around it.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sideways_eye.ts --windows 30 --tag E2 --seed 12     (then, with the marks written:)
       verification/chart_patterns/sideways_eye.ts --gallery verification/chart_patterns/out/gallery_SE2.html --tag E2 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { rng } from './items.ts';
import { loadFrom, type Stock } from './replay.ts';
import { page, TF } from './sideways_page.ts';
const opt = (n: string, d = '') => { const k = process.argv.indexOf(n); return k > 0 ? process.argv[k + 1] : d }, TAG = opt('--tag', 'E1'), WIN = winOf(TAG), OUT = 'verification/chart_patterns/out/eye', SETS = TAG === 'E1' ? ['idx_1d_300', 'idx_4h_300'] : ['idx_1d_300', 'idx_4h_300', 'idx_1h_300'];
/** the marked lines, moved out to a close that stands at most 8% of the box's height past one: the ruler is read by eye, and
    on a cheap stock a line a hair under a price step cuts every close at that step (E1 is as it was sent) */
export function snapped(s: Stock, a: number, end: number, up: number, dn: number, tag: string): [number, number] {
  if(tag === 'E1') return [up, dn];
  const near = 0.08 * (up - dn); let u = up, d = dn;
  for(let x = a; x < end; x++){ if(s.C[x] > u && s.C[x] <= up + near) u = s.C[x]; if(s.C[x] < d && s.C[x] >= dn - near) d = s.C[x] }
  return [u, d];
}
/** `points` (from E7 on): the turns the agent saw, in time order: u or l (which line) and the bar on the window's ruler */
interface Mark { window: string; first: number; last: number; upper: number; lower: number; sure: string; points?: { k: 1 | -1; at: number }[] }
/** the marks of a tag, as the agent wrote them */
export function marksOf(tag: string): Mark[] {
  if(tag === 'E1') return JSON.parse(fs.readFileSync('verification/chart_patterns/labels/eye_sideways.json', 'utf8')).boxes;
  return fs.readFileSync(`verification/chart_patterns/labels/eye_sideways_${tag}.txt`, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => { const [window, first, last, upper, lower, sure, points] = l.trim().split(/\s+/); return { window, first: +first, last: +last, upper: +upper, lower: +lower, sure, points: points?.split(',').map(p => ({ k: p[0] === 'u' ? 1 as const : -1 as const, at: +p.slice(1) })) } });
}
/** the bars of a tag's windows: 220 from E8 on (the user 2026-12-25 on SE7: most boxes read as a lower timeframe's), 150 before */
export function winOf(tag: string): number { return Number(tag.slice(1)) >= 8 ? 220 : 150 }
interface Win { id: string; set: string; ticker: string; i0: number; from: string }
const { chromium } = createRequire(import.meta.url)('playwright');
export const range = (s: Stock, i0: number, n = WIN): [number, number] => { let lo = Infinity, hi = -Infinity; for(let i = i0; i < Math.min(s.C.length, i0 + n); i++){ lo = Math.min(lo, s.L[i]); hi = Math.max(hi, s.H[i]) } return [lo, hi] };
/** candles of a window with both rulers; `box`: a marked box on it */
function plain(s: Stock, i0: number, n: number, W: number, H: number, title: string): string {
  const [lo0, hi0] = range(s, i0, n), pad = (hi0 - lo0) * 0.04, lo = lo0 - pad, hi = hi0 + pad, l = 30, t = 20, pw = W - l - 8, ph = H - t - 24, f = (v: number) => v.toFixed(1);
  const X = (i: number) => l + (i - i0 + 0.5) / n * pw, Y = (v: number) => t + (hi - v) / (hi - lo) * ph, cw = Math.max(1.5, pw / n * 0.66);
  let g = `<rect width="${W}" height="${H}" fill="#fff"/><text x="${l}" y="14" font-family="Inter,Arial" font-size="13" font-weight="700">${title}</text>`;
  for(let k = 0; k < n; k += 10) g += `<line x1="${f(X(i0 + k))}" x2="${f(X(i0 + k))}" y1="${t}" y2="${t + ph}" stroke="${k % 50 ? '#f1f1f1' : '#dcdcdc'}"/><text x="${f(X(i0 + k))}" y="${H - 8}" text-anchor="middle" font-family="Inter,Arial" font-size="11" fill="#555">${k}</text>`;
  for(let k = 0; k <= 100; k += 10){ const y = Y(lo0 + (hi0 - lo0) * k / 100); g += `<line x1="${l}" x2="${W - 8}" y1="${f(y)}" y2="${f(y)}" stroke="${k % 50 ? '#f1f1f1' : '#dcdcdc'}"/><text x="${l - 4}" y="${f(y + 4)}" text-anchor="end" font-family="Inter,Arial" font-size="11" fill="#555">${k}</text>` }
  for(let i = i0; i < Math.min(s.C.length, i0 + n); i++){ const c = s.C[i] >= s.O[i] ? '#089981' : '#f23645', x = X(i); g += `<line x1="${f(x)}" x2="${f(x)}" y1="${f(Y(s.H[i]))}" y2="${f(Y(s.L[i]))}" stroke="${c}"/><rect x="${f(x - cw / 2)}" y="${f(Y(Math.max(s.O[i], s.C[i])))}" width="${f(cw)}" height="${f(Math.max(1, Math.abs(Y(s.O[i]) - Y(s.C[i]))))}" fill="${c}"/>` }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
if(process.argv.includes('--windows')){
  /* from E7 on a chart is twice as wide, so the turns can be read to a bar or two; stocks of the engine's own galleries are left out too */
  const past = new Set<string>(), BIG = Number(TAG.slice(1)) >= 7, PER = BIG ? 3 : 6;
  /* by E8 nearly every stock has been used once: from there on a stock may come back in another timeframe */
  const again = Number(TAG.slice(1)) >= 8, stockKey = (set: string, ticker: string) => again ? `${set}/${ticker}` : ticker;
  if(BIG) for(const f of fs.readdirSync('verification/chart_patterns/out')) if(/^key-SM.*\.json$/.test(f)) for(const k of JSON.parse(fs.readFileSync(`verification/chart_patterns/out/${f}`, 'utf8')).items) past.add(stockKey(k.set, k.ticker));
  for(const f of fs.existsSync(OUT) ? fs.readdirSync(OUT) : []) if(/^windows-.*\.json$/.test(f) && f !== `windows-${TAG}.json`) for(const w of JSON.parse(fs.readFileSync(`${OUT}/${f}`, 'utf8')).windows) past.add(stockKey(w.set, w.ticker));
  const n = Number(opt('--windows', '30')), r = rng(Number(opt('--seed', '9'))), wins: Win[] = [], used = new Set<string>(), names = SETS.map(set => fs.readdirSync(`verification/chart_patterns/datasets/${set}`).filter(f => f.endsWith('.json') && f !== 'manifest.json').map(f => f.slice(0, -5)).sort()), svgs: string[] = [];
  while(wins.length < n){ const k = wins.length % SETS.length, ticker = names[k][Math.floor(r() * names[k].length)]; if(used.has(ticker) || past.has(stockKey(SETS[k], ticker))) continue; const s = loadFrom(`verification/chart_patterns/datasets/${SETS[k]}`, ticker) as Stock; if(s.C.length < WIN + 60) continue;
    const i0 = Math.floor(r() * (s.C.length - WIN - 1)); let still = 0; for(let i = i0; i < i0 + WIN; i++) if(s.H[i] === s.L[i]) still++; if(still > 0.15 * WIN) continue;
    used.add(ticker); const id = (TAG === 'E1' ? 'e' : 'abcdefghij'[Number(TAG.slice(1)) - 2]) + String(wins.length + 1).padStart(2, '0'); wins.push({ id, set: SETS[k], ticker, i0, from: s.T[i0] }); svgs.push(plain(s, i0, WIN, BIG ? 1500 : 780, 500, id)) }
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/windows-${TAG}.json`, JSON.stringify({ tag: TAG, win: WIN, windows: wins }, null, 1));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1560, height: 1500 } });
  for(let k = 0; k < svgs.length; k += PER){ await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:${BIG ? '1500px' : '780px 780px'}">${svgs.slice(k, k + PER).map(x => `<div style="line-height:0">${x}</div>`).join('')}</body>`); await p.screenshot({ path: `${OUT}/${TAG}-${k / PER + 1}.png` }) }
  await b.close(); console.log(JSON.stringify({ windows: wins.length, sheets: Math.ceil(svgs.length / PER) }));
}
if(process.argv.includes('--gallery')){
  const { FLAG_V0, FLAG_V0_LOOSE, scanPatterns } = await import('../../apps/edge-bff/chartpatterns/src/index.ts'), { renderSvg } = await import('./render.ts'), target = opt('--gallery'), max = Number(opt('--max', '24'));
  const wins: Record<string, Win> = Object.fromEntries(JSON.parse(fs.readFileSync(`${OUT}/windows-${TAG}.json`, 'utf8')).windows.map((w: Win) => [w.id, w])), marks = marksOf(TAG), G = 'S' + TAG, letter = TAG === 'E1' ? 'm' : 'abcdefghij'[Number(TAG.slice(1)) - 2];
  const rows = marks.map((m, k) => { const w = wins[m.window], s = loadFrom(`verification/chart_patterns/datasets/${w.set}`, w.ticker) as Stock, i0 = s.T.indexOf(w.from), [lo, hi] = range(s, i0), px = (v: number) => lo + (hi - lo) * v / 100, a = i0 + m.first, end = i0 + m.last, [up, dn] = snapped(s, a, end, px(m.upper), px(m.lower), TAG);
    /* the breakout: the first close beyond a line from two bars before the last one marked, at most eight after it */
    let t = -1; for(let x = end - 2; x <= Math.min(s.C.length - 1, end + 8); x++) if(s.C[x] > up || s.C[x] < dn){ t = x; break }
    const dir = t < 0 ? 0 : s.C[t] > up ? 1 : -1, stop = t < 0 ? end : t, from = Math.max(0, a - 900), q = Object.fromEntries((['T', 'O', 'H', 'L', 'C', 'V'] as const).map(c => [c, s[c].slice(from, Math.min(s.C.length, stop + 40))])) as unknown as Stock;
    /* the engine on the same bars: every pattern shown that shares at least half of both spans with the box */
    const seen = (cfg: unknown) => scanPatterns(q as never, cfg as never).patterns.filter(p => { const x = p.type.startsWith('continuation') ? p.anchors[1].index : p.anchors[0].index, y = p.times.confirmed ?? p.times.outcome ?? q.C.length - 1, A = a - from, B = stop - from, both = Math.min(B, y) - Math.max(A, x); return !p.duplicateOf && both >= 0.5 * (B - A) && both >= 0.5 * (y - x) });
    const strict = seen(FLAG_V0), loose = seen(FLAG_V0_LOOSE), side = (ps: typeof strict) => ps.filter(p => p.type === 'resistance_breakout' || p.type === 'support_breakdown').map(p => ({ bars: (p.times.confirmed ?? 0) - p.anchors[0].index, starts: p.anchors[0].index - (a - from), breaks: (p.times.confirmed ?? 0) - (stop - from), dir: p.dir }));
    return { k, m, w, s, a, up, dn, t, stop, dir, sideStrict: side(strict), sideLoose: side(loose), other: [...new Set(strict.map(p => p.type).filter(x => x !== 'resistance_breakout' && x !== 'support_breakdown'))], outside: s.C.slice(a, stop).filter(c => c > up || c < dn).length } });
  const r = rng(TAG === 'E1' ? 5 : 100 + Number(TAG.slice(1))), sure = rows.filter(x => x.m.sure === 'P'), rest = rows.filter(x => x.m.sure !== 'P'), most = Number(opt('--sure', TAG === 'E1' ? '99' : '15'));
  /* E1 showed every sure box and few others, and the user refused none: from SE2 on up to 15 sure ones, the rest the agent's doubts, so the answers can mark a limit from both sides */
  for(let i = sure.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); if(TAG !== 'E1') [sure[i], sure[j]] = [sure[j], sure[i]] }
  const pick = sure.slice(0, most); while(pick.length < max && rest.length) pick.push(rest.splice(Math.floor(r() * rest.length), 1)[0]);
  for(let i = pick.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [pick[i], pick[j]] = [pick[j], pick[i]] }
  const pt = (x: number, price: number) => ({ role: 'box', index: x, price, kind: 'H', knownAt: x });
  /* the turns as marked, each moved to the extreme candle body within two bars of the mark; the picture joins them, as the user's sketch does */
  const turns = (x: typeof rows[0]) => (x.m.points ?? []).map(q => { const c = x.a - x.m.first + q.at; let b = Math.max(x.a, Math.min(x.stop - 1, c)); const v = (i: number) => q.k === 1 ? Math.max(i === x.a ? x.s.C[i] : x.s.O[i], x.s.C[i]) : -Math.min(i === x.a ? x.s.C[i] : x.s.O[i], x.s.C[i]); for(let i = Math.max(x.a, c - 2); i <= Math.min(x.stop - 1, c + 2); i++) if(v(i) > v(b)) b = i; return { i: b, p: Math.abs(v(b)), k: q.k } }).filter((q, i, a) => i === 0 || q.i > a[i - 1].i), full = (x: typeof rows[0]) => {
    /* a leg under half the box's height is no turn: its point at the end goes, in the middle both do; two in a row at one line keep the further one */
    let t = turns(x); const h = x.up - x.dn;
    for(let i = 1; i < t.length;){ if(t[i].k === t[i - 1].k){ t.splice(t[i].k * (t[i].p - t[i - 1].p) > 0 ? i - 1 : i, 1); i = 1; continue }
      if(Math.abs(t[i].p - t[i - 1].p) < 0.5 * h){ t = i === t.length - 1 ? t.slice(0, -1) : i === 1 ? t.slice(1) : t.filter((_, j) => j !== i && j !== i - 1); i = 1; continue } i++ }
    return t };
  /* distance 1: bars between two turns at the same line; distance 2: a leg from line to line, as a share of the box's height */
  const LEGS = Number(TAG.slice(1)) >= 8, share = (x: typeof rows[0]) => { let lo = Infinity, hi = -Infinity; for(let i = Math.max(0, x.a - 60); i < x.stop; i++){ lo = Math.min(lo, x.s.L[i]); hi = Math.max(hi, x.s.H[i]) } return Math.round(100 * (x.up - x.dn) / (hi - lo)) };
  const note = (x: typeof rows[0]) => { const t = full(x); if(LEGS) return t.length < 2 ? undefined : `tinggi kotak ${share(x)}% dari rentang harga di sekitarnya · tiap kaki: ${t.slice(1).map((q, i) => q.i - t[i].i).join(', ')} candle (rata-rata ${((t[t.length - 1].i - t[0].i) / (t.length - 1)).toFixed(1).replace('.', ',')})`; return t.length < 3 ? undefined : `${t.length} titik · jarak 1: ${t.slice(2).map((q, i) => q.i - t[i].i).join(', ')} candle · jarak 2: ${t.slice(1).map((q, i) => Math.round(100 * Math.abs(q.p - t[i].p) / (x.up - x.dn)) + '%').join(', ')} tinggi kotak` };
  const svgs = pick.map(x => renderSvg(x.s, { type: 'sideways', dir: x.dir || 1, anchors: x.m.points ? full(x).map(q => pt(q.i, q.p)) : [pt(x.a, x.s.C[x.a])], lines: [{ role: 'upper', a: pt(x.a, x.up), b: pt(x.stop, x.up), slope: 0 }, { role: 'lower', a: pt(x.a, x.dn), b: pt(x.stop, x.dn), slope: 0 }], times: { confirmed: x.t < 0 ? null : x.t }, levels: { breakout: x.dir >= 0 ? x.up : x.dn, target: null, invalidation: null } } as never, { lines: true, hideAfter: x.stop, after: 8, width: 640, height: 380, before: Math.max(LEGS ? 60 : 45, Math.round(1.1 * (x.stop - x.a))), counts: LEGS } as never));
  fs.writeFileSync(path.join(path.dirname(target), `key-${G}.json`), JSON.stringify({ tag: G, items: pick.map((x, i) => ({ turns: x.m.points ? full(x) : undefined, id: letter + String(i + 1).padStart(2, '0'), box: x.k, window: x.m.window, set: x.w.set, sure: x.m.sure, bars: x.stop - x.a, dir: x.dir, outside: x.outside, sideStrict: x.sideStrict, sideLoose: x.sideLoose, other: x.other })) }, null, 1));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 2 }), imgs: string[] = [];
  for(const x of svgs){ await p.setContent(`<body style="margin:0"><div id="g" style="display:inline-block;line-height:0">${x}</div></body>`); imgs.push((await p.locator('#g').screenshot({ type: 'jpeg', quality: 82 })).toString('base64')) }
  await b.close();
  const html = page(G, `Sideways menurut mata saya (${G})`, `${pick.length} kotak yang saya tandai dengan mata di chart polos, bukan oleh mesin, dari harga saham asli tanpa nama dan tanggal. Dua garis hitam = batas atas dan bawah yang saya tarik; ${pick.some(x => x.m.points) ? 'titik biru = titik balik yang saya lihat, disambung garis seperti sketsa Anda' + (LEGS ? '; angka oranye = berapa candle yang dibutuhkan dari satu garis sampai ke garis lawannya' : ' (jarak 1 = titik ke titik di garis yang sama, jarak 2 = kaki dari garis ke garis)') : 'titik biru = awal kotak'}; segitiga ungu = candle breakout. Ekor candle boleh keluar sedikit dari garis. Sebagian kotak saya sendiri ragukan: penolakan Anda sama bergunanya dengan persetujuan. Nilai bentuk kotaknya, bukan hasilnya.`,
    pick.map((x, i) => ({ id: letter + String(i + 1).padStart(2, '0'), tf: TF[x.w.set.slice(4, 6)], n: x.stop - x.a, d: x.dir, a: imgs[i], note: note(x) })), undefined, opt('--tail') ? fs.readFileSync(opt('--tail'), 'utf8') : '');
  fs.writeFileSync(target, html);
  const n = (f: (x: typeof rows[0]) => boolean, of = rows) => `${of.filter(f).length} of ${of.length}`;
  console.log(JSON.stringify({ boxes: rows.length, shown: pick.length, engine_strict: n(x => x.sideStrict.length > 0), engine_strict_sure: n(x => x.sideStrict.length > 0, sure), engine_loose: n(x => x.sideLoose.length > 0), other_name: n(x => !x.sideStrict.length && x.other.length > 0), nothing: n(x => !x.sideStrict.length && !x.other.length), broke: n(x => x.t >= 0) }));
  for(const x of rows) console.log(x.k, x.m.window, x.m.sure, 'bars', x.stop - x.a, 'dir', x.dir, 'closes outside', x.outside, 'strict', JSON.stringify(x.sideStrict), 'other', x.other.join(','));
}
