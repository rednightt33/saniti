/* UD185 (the user 2026-12-09/10, EXEC.md register): the right panel's section "Institutional vs Retail" and its window.
   - "Untuk panel yang kanan bisa buat rolling saja spt F6 dan SS terlampir": FL34 (institutional-heavy net minus
     retail-heavy net over the buy value of every broker, rolling) as a histogram, green above 0 and red below.
   - "yang di show sama seperti broker inventory jadi semakin zoom out maka akan semakin lebar": the bars are the candles in
     the chart's view, so a wider view draws more of them (recomputed when the view settles, app/viewFollow.ts).
   - "toggle rolling 20D 40D dan 60D dan opsi untuk display Rolling (R1) atau as STD (R8)": the rolling window, and the
     display: the bars alone, or with the band of their mean ± 1 standard deviation over the sessions before each day
     ("B"; FL34's own band, calc/flow.ts pastBand; the look-back is FL34's default), the bars outside it solid.
   - "Kemudian W1": its window (⤢): the score of 1D, 5D, 20D and 60D, the daily institutional and retail nets with the
     close and the score's line, and each group's brokers over the period.
   Every number is FL34's formula (calc/flow.ts computeFlow) or a sum of the same broker rows on the same lists (today's
   classification, as FL34's default), so the section, the window and the indicator read the same figures. Live, daily,
   weekly and monthly charts; an intraday chart and an index say why there is nothing. */
import type { Ctx } from './context';
import { $, nfCompact, store, visibleBars } from './context';
import { boardIndex, computeFlow, investorIndex, pastBand, type FlowContext, type FlowRows } from '../calc/flow';
import { followPointer, viewFollower } from './viewFollow';
import { getWin, isWinOpen, openWin, type Win } from '../ui/floatwin';
import { dateFormat, numberFormat } from '../data/intlCache';
import { lifeId } from './life';

const WINDOWS = [20, 40, 60] as const;
const SD_LEN = 120;                                   // FL34's default STD look-back (flowRegistry.json FL34 sd_len)
const INST = 'Institutional-heavy', RETAIL = 'Retail-heavy';
const UP = '#089981', DOWN = '#f23645', UP_FADED = '#9fd5cb', DOWN_FADED = '#f8b2b8', INST_C = '#3861e8', RET_C = '#df8a1e';
const POP = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9"/></svg>';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
const pctText = (v: number) => { const r = +v.toFixed(1); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(1)}%` };
const rp = (v: number) => { const c = nfCompact.format(Math.abs(v)); return c === '0' ? 'Rp 0' : `${v < 0 ? '−' : '+'}Rp ${c}` };
const price = (v: number) => numberFormat('en-US', { maximumFractionDigits:0 }).format(v);
const cls = (v: number) => v > 0 ? 'up' : v < 0 ? 'down' : '';
const dayText = (d: string) => dateFormat('en-GB', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(d.slice(0, 10) + 'T00:00:00Z')).replace('Sept', 'Sep');
const seg = (k: string, cur: string, opts: [string, string][], label: string) =>
  `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}" class="${v === cur ? 'active' : ''}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;

/** the rows' net (buy value − sell value) per candle of the brokers in `set`, on the chosen investor and board (null: all) */
export function groupNets(R: FlowRows, set: Set<string>, inv: string | null, board: string | null): number[] {
  const out = new Array(R.N).fill(0), ii = inv ? investorIndex(inv) : -1, bi = board ? boardIndex(board) : -1;
  const want = R.brokers.map(b => set.has(b));
  for (let k = 0; k < R.n; k++) {
    if (!want[R.b[k]] || (ii >= 0 && R.inv[k] !== ii) || (bi >= 0 && R.brd[k] !== bi)) continue;
    out[R.t[k]] += R.bv[k] - R.sv[k];
  }
  return out;
}
/** each broker's net over the candles a..b (both included), on the chosen investor and board */
export function brokerNets(R: FlowRows, a: number, b: number, inv: string | null, board: string | null): Map<string, number> {
  const m = new Map<string, number>(), ii = inv ? investorIndex(inv) : -1, bi = board ? boardIndex(board) : -1;
  for (let k = 0; k < R.n; k++) {
    const t = R.t[k]; if (t < a || t > b || (ii >= 0 && R.inv[k] !== ii) || (bi >= 0 && R.brd[k] !== bi)) continue;
    const code = R.brokers[R.b[k]]; m.set(code, (m.get(code) || 0) + R.bv[k] - R.sv[k]);
  }
  return m;
}

export function initInstRetail(ctx: Ctx) {
  const M = ctx.M, sec = document.querySelector('.st[data-sec="ir"]') as HTMLElement | null, body = $('irBody') as HTMLElement | null;
  if (!sec || !body || M.mode !== 'live' || (M.lockedData || []).includes('broker')) return;
  sec.hidden = false;
  const life = lifeId();
  const st = { w:WINDOWS.includes(+store.get('ml.ir.w') as any) ? +store.get('ml.ir.w')! : 20, view:store.get('ml.ir.view') === 'std' ? 'std' : 'rolling' };
  const ws = { p:store.get('ml.ir.win.p') || '120', inv:store.get('ml.ir.win.inv') || 'All', board:store.get('ml.ir.win.board') || 'Regular' };
  let classes: Record<string, string> | null = M.brokerClass ? null : {};
  M.brokerClass?.then(c => { classes = c || {}; if (life === lifeId()) drawAll() }, () => { classes = {}; if (life === lifeId()) drawAll() });

  /* FL34 through the Flow engine, memoised per rows, classification and parameters */
  const memo = new Map<string, { rows: FlowRows; cls: Record<string, string>; out: Record<string, (number | null)[]> }>();
  const fl34 = (p: Record<string, unknown>) => {
    const rows = ctx.flowRows; if (!rows || !classes) return null;
    const key = JSON.stringify(p); let m = memo.get(key);
    if (!m || m.rows !== rows || m.cls !== classes) {
      const c: FlowContext = { rows, dates:ctx.dates.map(d => String(d).slice(0, 10)), close:ctx.closes, volume:ctx.closes.map(() => null), insider:[], classification:classes };
      if (memo.size > 24) memo.clear();
      m = { rows, cls:classes, out:computeFlow('FL34', c, { ...p, inst:`class:${INST}`, retail:`class:${RETAIL}`, sd_len:SD_LEN }) as any }; memo.set(key, m);
    }
    return m.out;
  };
  const why = (): string | null => M.intraday ? 'Institutional vs Retail is drawn on a daily, weekly or monthly chart.' : M.index ? 'An index has no broker classes.'
    : ctx.brokerFailed ? 'Broker data could not be loaded.' : !ctx.flowRows || !classes ? 'Loading broker data…'
    : !Object.values(classes).some(v => v === INST || v === RETAIL) ? 'The broker classification is not available.' : null;
  const view = (): [number, number] => visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), ctx.N);
  /* CHK1210-A1-3: FL34 counts candles: on a weekly or monthly chart its windows are weeks or months, and a candle's date at
     the right is its last session (ctx.endDates), as the other panels write it */
  const U = M.tf === 'W' ? 'W' : M.tf === 'M' ? 'M' : 'D', UNITS = U === 'W' ? 'weeks' : U === 'M' ? 'months' : 'sessions', ROLL = U === 'W' ? 'Rolling weeks' : U === 'M' ? 'Rolling months' : 'Rolling days';
  const endDay = (i: number) => dayText(String(ctx.endDates?.[i] || ctx.dates[i]));
  /* CHK1210-A1-6: a value shown as 0.0% is neither side */
  const lead = (v: number, long = true) => +v.toFixed(1) === 0 ? 'Balanced' : v > 0 ? (long ? 'Institutional brokers lead' : 'Institutional lead') : (long ? 'Retail brokers lead' : 'Retail lead');
  const cls1 = (v: number) => cls(+v.toFixed(1));
  /* CHK1210-A1-5: a choice redrawn keeps the keyboard focus on the same control */
  const refocus = (root: HTMLElement, sel: string | null) => { if (sel) (root.querySelector(sel) as HTMLElement | null)?.focus() };
  const focusSel = (el: Element | null) => { const b = el as HTMLElement | null; if (!b || !b.dataset?.k) return null;
    return b.tagName === 'SELECT' ? `select[data-k="${b.dataset.k}"]` : `button[data-k="${b.dataset.k}"][data-v="${b.dataset.v}"]` };

  /* ---- the section: FL34 rolling over the candles in view ---- */
  /* CHK1210-A5-5 (PAGE_PERFORMANCE rule 3): a view change redraws the figures of the candles in view, never the controls:
     they are rebuilt only when what they show changes (a choice, the timeframe's unit). The last draw's time is kept on
     the section for the look check's timing guard. */
  let ctlKey = '';
  const paint = (ctl: string, out: string) => {
    if (!body!.querySelector(':scope > .ir-ctls')) { body!.innerHTML = '<div class="ir-ctls"></div><div class="ir-out"></div>'; ctlKey = '' }
    if (ctl !== ctlKey) { body!.querySelector('.ir-ctls')!.innerHTML = ctl; ctlKey = ctl; wireSection() }
    body!.querySelector('.ir-out')!.innerHTML = out;
  };
  function drawSection() { const t0 = performance.now(); drawSection0(); body!.dataset.drawMs = (performance.now() - t0).toFixed(1) }
  function drawSection0() {
    const msg = why();
    /* the user 2026-12-10: "ini filter mesti di tambah label, otherwise user gak tau ini adalah rolling days": each choice
       named on its row */
    const ctl = `<div class="rp-ctl ir-ctl"><span class="ir-lab">${ROLL}</span>${seg('w', String(st.w), WINDOWS.map(n => [String(n), `${n}${U}`] as [string, string]), ROLL)}</div>`
      + `<div class="rp-ctl ir-ctl"><span class="ir-lab">Display</span>${seg('view', st.view, [['rolling', 'Rolling'], ['std', 'STD band']], 'Display')}</div>`;
    ($('irHint') as HTMLElement).textContent = `FL34 · ${st.w}${U}${st.view === 'std' ? ' · STD' : ''}`;
    if (msg) { paint(ctl, `<div class="rp-empty">${msg}</div>`); return }
    const o = fl34({ window:st.w })!, v = o.value, [a0, b] = view(), a = Math.max(0, a0);
    const idx: number[] = []; for (let i = a; i <= b; i++) idx.push(i);
    const vals = idx.map(i => v[i]), have = vals.filter((x): x is number => x !== null);
    if (!have.length) { paint(ctl, '<div class="rp-empty">No broker data in the chart’s view.</div>'); return }
    const std = st.view === 'std', up = o.upper, lo = o.lower, band = o.band;
    const all = have.concat(std ? idx.flatMap(i => [up[i], lo[i]]).filter((x): x is number => x !== null) : []);
    const m = Math.max(1e-9, ...all.map(Math.abs)), W = 272, H = 112, z = H / 2, y = (x: number) => z - x / m * (z - 4), bw = W / idx.length;
    let last = -1; for (let k = idx.length - 1; k >= 0; k--) if (vals[k] !== null) { last = k; break }
    const lv = vals[last] as number, li = idx[last];
    const color = (k: number) => { const x = vals[k] as number, bi = band[idx[k]]; return !std || bi === null ? (x >= 0 ? UP : DOWN) : [UP, DOWN, UP_FADED, DOWN_FADED][bi] };
    const bars = idx.map((i, k) => { const x = vals[k]; if (x === null) return ''; const h = Math.max(.6, Math.abs(y(x) - z));
      return `<rect x="${(k * bw + .15).toFixed(2)}" y="${(x >= 0 ? z - h : z).toFixed(2)}" width="${Math.max(.5, bw - .3).toFixed(2)}" height="${h.toFixed(2)}" fill="${color(k)}"/>` }).join('');
    const line = (s: (number | null)[]) => { let d = '', pen = false; idx.forEach((i, k) => { const x = s[i]; if (x === null) { pen = false; return } d += `${pen ? 'L' : 'M'}${((k + .5) * bw).toFixed(1)} ${y(x).toFixed(1)}`; pen = true }); return d };
    const bandLines = std ? `<path d="${line(up)}" fill="none" stroke="#8f8f8f" stroke-dasharray="3 2" vector-effect="non-scaling-stroke"/><path d="${line(lo)}" fill="none" stroke="#8f8f8f" stroke-dasharray="3 2" vector-effect="non-scaling-stroke"/>` : '';
    const hits = idx.map((i, k) => { const x = vals[k]; if (x === null) return '';
      const extra = std && up[i] !== null ? `<br>Band ${pctText(lo[i] as number)} to ${pctText(up[i] as number)}${band[i] !== null && band[i]! < 2 ? ' · outside' : ''}` : '';
      return `<rect class="hit" x="${(k * bw).toFixed(2)}" y="0" width="${bw.toFixed(2)}" height="${H}" data-tip="${endDay(i)}|FL34 ${st.w}${U} ${pctText(x)}${extra}"></rect>` }).join('');
    const sdNote = std && up[li] !== null ? (() => { const mid = ((up[li] as number) + (lo[li] as number)) / 2, sd = ((up[li] as number) - (lo[li] as number)) / 2; if (!(sd > 0)) return ''; const z = +((lv - mid) / sd).toFixed(1); return ` · ${z < 0 ? '−' : z > 0 ? '+' : ''}${Math.abs(z).toFixed(1)} SD from its mean` })() : '';
    /* CHK1210-A1-4: the headline names its candle (the last in view with broker data, which may be before the axis' end) */
    paint(ctl, `<div class="ir-now"><b class="${cls1(lv)}">${pctText(lv)}</b><span>${lead(lv)} · ${endDay(li)}${sdNote}</span></div>
      <div class="rp-invwrap"><span class="rp-ymax">${pctText(m)}</span><span class="rp-ymin">${pctText(-m)}</span>
        <svg class="rp-inv ir-hist" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px" role="img" aria-label="FL34 ${st.w}${U} rolling, ${idx.length} candles in view">
          <line x1="0" x2="${W}" y1="${z}" y2="${z}" stroke="#d4d4d4" vector-effect="non-scaling-stroke"/>${bars}${bandLines}${hits}</svg></div>
      <div class="axis"><span class="l">${dayText(ctx.dates[a] as any)}</span><span class="r">${endDay(b)}</span></div>
      <div class="rp-sub"><span>${std ? `Band: mean ± 1 SD of the ${SD_LEN} ${UNITS} before each candle; solid bars are outside it` : '(Institutional net − retail net) ÷ buy value of all brokers'}</span></div>`);
  }
  function wireSection() {
    body!.querySelectorAll('button[data-k]').forEach((b: any) => b.onclick = () => {
      if (b.dataset.k === 'w') { st.w = +b.dataset.v; store.set('ml.ir.w', String(st.w)) } else { st.view = b.dataset.v; store.set('ml.ir.view', st.view) }
      const f = document.activeElement === b ? focusSel(b) : null; drawSection(); refocus(body!, f);
    });
  }

  /* ---- the window (W1) ---- */
  const PERIODS: [string, string][] = [['20', `20${U}`], ['60', `60${U}`], ['120', `120${U}`], ['view', 'Chart']];
  const span = (): [number, number] | null => {
    const R = ctx.flowRows; if (!R) return null;
    let last = R.N - 1; while (last >= 0 && !R.has[last]) last--;
    if (last < 0) return null;
    /* CHK1210-A1-1: a view that holds no session with broker data (after the last, or before the first) is no period */
    if (ws.p === 'view') { const [a0, b0] = view(), a = Math.max(0, a0), b = Math.min(b0, last); for (let i = a; i <= b; i++) if (R.has[i]) return [a, b]; return null }
    let a = last, n = 1; while (a > 0 && n < +ws.p) { a--; if (R.has[a]) n++ }
    return [a, last];
  };
  function drawWin(w: Win) {
    const msg = why(), inv = ws.inv === 'All' ? null : ws.inv, board = ws.board === 'All' ? null : ws.board;
    const sel = (k: string, cur: string, opts: [string, string][], label: string) => `<select class="rp-sel" data-k="${k}" aria-label="${label}">${opts.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const head = `<div class="pw-ctl">${seg('p', ws.p, PERIODS, 'Period')}${sel('inv', ws.inv, [['All', 'All investors'], ['Foreign', 'Foreign'], ['Domestic', 'Domestic']], 'Investor type')}${sel('board', ws.board, [['All', 'All boards'], ['Regular', 'Regular'], ['Nego', 'Nego'], ['Cash', 'Cash']], 'Board')}</div>`;
    const sp = msg ? null : span();
    w.setSub(`${esc(ctx.SYMBOL)}${sp ? ` · ${dayText(ctx.dates[sp[0]] as any)} – ${endDay(sp[1])}` : ''}`);
    if (msg || !sp) { w.body.innerHTML = head + `<div class="rp-empty">${msg || 'No broker session in the period.'}</div>`; wireWin(w); return }
    const R = ctx.flowRows!, [a, b] = sp, c = classes!;
    const instSet = new Set(Object.keys(c).filter(k => c[k] === INST)), retSet = new Set(Object.keys(c).filter(k => c[k] === RETAIL));
    const p = { ...(inv ? { investors:[inv] } : { investors:['Foreign', 'Domestic'] }), boards:board ? [board] : ['Regular', 'Nego', 'Cash'] };
    /* the score of the last 1, 5, 20 and 60 sessions, at the period's end */
    const cards = [1, 5, 20, 60].map(n => { const v = fl34({ ...p, window:n })!.value[b];
      return `<div class="ir-card"><small>${n}${U} score</small><b class="${v === null ? '' : cls1(v)}">${v === null ? '—' : pctText(v)}</b><small>${v === null ? 'no value' : lead(v, false)}</small></div>` }).join('');
    const ni = groupNets(R, instSet, inv, board), nr = groupNets(R, retSet, inv, board), f = fl34({ ...p, window:20 })!.value;
    const idx: number[] = []; for (let i = a; i <= b; i++) if (R.has[i]) idx.push(i);
    /* CHK1210-A1-2: a narrow window puts the broker tables under the chart, the chart as wide as the window */
    const narrow = w.body.clientWidth < 780, W = narrow ? Math.max(280, w.body.clientWidth - 28) : Math.max(420, w.body.clientWidth - 360), H = 300, L = 54, Rt = 54, T = 8, Bt = 22, iw = W - L - Rt, top = (H - T - Bt) * .6, bw = iw / Math.max(1, idx.length);
    const mx = Math.max(1, ...idx.flatMap(i => [Math.abs(ni[i]), Math.abs(nr[i])])), ys = (v: number) => T + top / 2 - v / mx * (top / 2 - 3);
    const fv = idx.map(i => f[i]).filter((x): x is number => x !== null), f0 = Math.min(0, ...fv), f1 = Math.max(0, ...fv), fy = (v: number) => T + top + 14 + (1 - (v - f0) / ((f1 - f0) || 1)) * (H - T - Bt - top - 18);
    const cl = idx.map(i => ctx.closes[i]), c0 = Math.min(...cl), c1 = Math.max(...cl), cy = (v: number) => T + 3 + (1 - (v - c0) / ((c1 - c0) || 1)) * (top - 6);
    let s = `<line x1="${L}" x2="${L + iw}" y1="${ys(0)}" y2="${ys(0)}" stroke="#e5e5e5"/>`;
    idx.forEach((i, k) => { const x = L + k * bw; for (const [v, col, off] of [[ni[i], INST_C, 0], [nr[i], RET_C, bw / 2]] as [number, string, number][]) s += `<rect x="${(x + off).toFixed(1)}" y="${(v >= 0 ? ys(v) : ys(0)).toFixed(1)}" width="${Math.max(.6, bw / 2 - .3).toFixed(1)}" height="${Math.max(.5, Math.abs(ys(v) - ys(0))).toFixed(1)}" fill="${col}" opacity=".85"/>` });
    const path = (vals: (number | null)[], yf: (v: number) => number) => { let d = '', pen = false; vals.forEach((v, k) => { if (v === null) { pen = false; return } d += `${pen ? 'L' : 'M'}${(L + (k + .5) * bw).toFixed(1)} ${yf(v).toFixed(1)}`; pen = true }); return d };
    s += `<path d="${path(cl, cy)}" fill="none" stroke="#171717" stroke-width="1.2"/><path d="${path(idx.map(i => f[i]), fy)}" fill="none" stroke="#7c5cd6" stroke-width="1.5"/>`;
    if (f0 < 0 && f1 > 0) s += `<line x1="${L}" x2="${L + iw}" y1="${fy(0)}" y2="${fy(0)}" stroke="#e5e5e5" stroke-dasharray="3 3"/>`;
    s += `<text x="${L - 6}" y="${ys(mx) + 4}" class="ir-ax" text-anchor="end">${rp(mx)}</text><text x="${L - 6}" y="${ys(-mx) + 4}" class="ir-ax" text-anchor="end">${rp(-mx)}</text>`
      + `<text x="${L - 6}" y="${fy(f1) + 4}" class="ir-ax" text-anchor="end">${pctText(f1)}</text><text x="${L - 6}" y="${fy(f0) + 4}" class="ir-ax" text-anchor="end">${pctText(f0)}</text>`
      + `<text x="${L + iw + 6}" y="${cy(c1) + 4}" class="ir-ax">${price(c1)}</text><text x="${L + iw + 6}" y="${cy(c0) + 4}" class="ir-ax">${price(c0)}</text>`;
    s += idx.map((i, k) => `<rect class="hit" x="${(L + k * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H - Bt}" fill="transparent" data-tip="${endDay(i)}|Institutional ${rp(ni[i])}<br>Retail ${rp(nr[i])}<br>FL34 20${U} ${f[i] === null ? '—' : pctText(f[i] as number)}<br>Close ${price(ctx.closes[i])}"></rect>`).join('');
    /* CHK1210-A1-6: no date label twice (one or two bars) */
    for (const k of [...new Set([0, Math.floor(idx.length / 2), idx.length - 1])]) if (idx[k] !== undefined) s += `<text x="${L + (k + .5) * bw}" y="${H - 6}" class="ir-ax" text-anchor="${k === 0 ? 'start' : k === idx.length - 1 ? 'end' : 'middle'}">${endDay(idx[k])}</text>`;
    const nets = brokerNets(R, a, b, inv, board);
    const table = (set: Set<string>, col: string, title: string) => {
      const rows = [...nets].filter(([k]) => set.has(k)).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])), tot = rows.reduce((t, r) => t + Math.abs(r[1]), 0) || 1, sum = rows.reduce((t, r) => t + r[1], 0);
      return `<div class="rp-sub"><span><i class="ir-dot" style="background:${col}"></i><b>${title}</b> · ${rows.length} brokers</span><b class="${cls(sum)}">${rp(sum)}</b></div>
        <table class="ir-t"><thead><tr><th>Broker</th><th>Net</th><th>Share</th></tr></thead><tbody>${rows.slice(0, 8).map(([k, v]) => `<tr data-b="${esc(k)}" tabindex="0" role="button" title="Add ${esc(k)} to Broker inventory"><td><b>${esc(k)}</b></td><td class="${cls(v)}">${rp(v)}</td><td>${(100 * Math.abs(v) / tot).toFixed(0)}%</td></tr>`).join('') || '<tr><td colspan="3" class="rp-empty">No trade</td></tr>'}</tbody></table>`;
    };
    w.body.innerHTML = head + `<div class="ir-win${narrow ? ' narrow' : ''}"><div><div class="ir-cards">${cards}</div>
        <svg class="ir-chart" width="${W}" height="${H}" role="img" aria-label="Daily institutional and retail nets, the close and FL34 20${U}">${s}</svg>
        <div class="ir-legend"><span><i style="background:${INST_C}"></i>Institutional net</span><span><i style="background:${RET_C}"></i>Retail net</span><span><i class="ln" style="background:#171717"></i>Close</span><span><i class="ln" style="background:#7c5cd6"></i>FL34 20${U}</span></div></div>
      <div class="ir-side">${table(instSet, INST_C, 'Institutional-heavy')}${table(retSet, RET_C, 'Retail-heavy')}</div></div>`;
    wireWin(w);
  }
  function wireWin(w: Win) {
    const redraw = (el: Element) => { const f = document.activeElement === el ? focusSel(el) : null; drawWin(w); refocus(w.body, f) };
    w.body.querySelectorAll('button[data-k=p]').forEach((b: any) => b.onclick = () => { ws.p = b.dataset.v; store.set('ml.ir.win.p', ws.p); redraw(b) });
    w.body.querySelectorAll('select[data-k]').forEach((s: any) => s.onchange = () => { (ws as any)[s.dataset.k] = s.value; store.set('ml.ir.win.' + s.dataset.k, s.value); redraw(s) });
    w.body.querySelectorAll('tr[data-b]').forEach((tr: any) => { tr.onclick = () => ctx.brokerShared?.pick(tr.dataset.b);
      tr.onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.brokerShared?.pick(tr.dataset.b) } } });
  }
  const openWindow = () => {
    if (isWinOpen('ir')) { getWin('ir')!.front(); return }
    const rpx = $('brokerPanel').getBoundingClientRect();
    const w = openWin({ id:'ir', title:'Institutional vs Retail', w:960, h:560, x:Math.max(16, (rpx.left > 400 ? rpx.left : innerWidth) - 984), y:72, minW:640, minH:360,
      onClose:() => { win = null; store.set('ml.ir.win.open', '0') }, onResize:() => { if (rz) return; rz = requestAnimationFrame(() => { rz = 0; if (win) drawWin(win) }) } });
    w.el.addEventListener('pointermove', e => { const t = (e.target as HTMLElement).closest('[data-tip]') as HTMLElement | null; t ? ctx.showStTip(e.clientX, e.clientY, ctx.tipHtml(t.dataset.tip!)) : ctx.hideStTip() });
    w.el.addEventListener('pointerleave', ctx.hideStTip);
    win = w; store.set('ml.ir.win.open', '1'); drawWin(w);
  };
  let win: Win | null = null, rz = 0;
  if (!sec.querySelector('.st-pop')) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'icon-btn st-pop'; b.innerHTML = POP;
    b.title = 'Open Institutional vs Retail in a window'; b.setAttribute('aria-label', b.title);
    b.onclick = openWindow; sec.classList.add('has-pop'); sec.appendChild(b);
  }

  /* redrawn when the view settles (the section, and the window on "Chart"), when the broker rows or the classes arrive */
  const drawAll = () => { drawSection(); if (win) drawWin(win) };
  const follow = viewFollower(() => { if (life !== lifeId()) return; drawSection(); if (win && ws.p === 'view') drawWin(win) }, { quiet:150 });
  followPointer(follow);
  ctx.chart.timeScale().subscribeVisibleLogicalRangeChange(() => follow.moved());
  ctx.brokerShared?.listen(() => { if (life === lifeId()) drawAll() });
  drawSection();
  if (store.get('ml.ir.win.open') === '1') openWindow();
}
