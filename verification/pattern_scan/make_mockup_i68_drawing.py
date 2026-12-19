# The mockup of I68's drawing on the Terminal chart (EXEC-CHART-PATTERNS CP82; the user 2026-12-18: "chart pattern masih
# kurang yang di terminal, tulisan target dll.. bandingkan dengan SS terlampir for every pattern", then "langsung kasih saya
# mockup dulu untuk perbaikan ini"). Usage, from anywhere:
#   python3 verification/pattern_scan/make_mockup_i68_drawing.py
# writes verification/pattern_scan/mockup_i68_drawing_v1.html from mockup_i68_drawing_data.json (made-up bars, one instance
# of each of the 36 types, and the drawing I68 built from them on 2026-12-18) and Inter. Every chart is drawn in the browser
# from that data: "Sekarang" redraws what I68 draws today, "Usulan" the proposed rules, with the open choices as switches.
import base64, json, pathlib
R = pathlib.Path(__file__).resolve().parents[2]   # the repository root (this file is in verification/pattern_scan/)
HERE = R / 'verification/pattern_scan'
data = json.loads((HERE / 'mockup_i68_drawing_data.json').read_text())
font = base64.b64encode((R / 'apps/edge-bff/static/fonts/inter-latin-wght-normal.woff2').read_bytes()).decode()

NAME = {'bullish_flag': 'Bullish Flag', 'bearish_flag': 'Bearish Flag', 'bullish_pennant': 'Bullish Pennant', 'bearish_pennant': 'Bearish Pennant',
 'bullish_tight_flag': 'Bullish Tight Flag', 'bearish_tight_flag': 'Bearish Tight Flag', 'double_bottom': 'Double Bottom', 'double_top': 'Double Top',
 'triple_bottom': 'Triple Bottom', 'triple_top': 'Triple Top', 'inverse_head_and_shoulders': 'Inverse Head and Shoulders', 'head_and_shoulders': 'Head and Shoulders',
 'ascending_triangle_up': 'Ascending Triangle', 'ascending_triangle_down': 'Ascending Triangle', 'descending_triangle_up': 'Descending Triangle',
 'descending_triangle_down': 'Descending Triangle', 'symmetrical_triangle_up': 'Symmetrical Triangle', 'symmetrical_triangle_down': 'Symmetrical Triangle',
 'rectangle_up': 'Rectangle', 'rectangle_down': 'Rectangle', 'falling_wedge': 'Falling Wedge', 'rising_wedge': 'Rising Wedge', 'cup_and_handle': 'Cup and Handle',
 'inverted_cup_and_handle': 'Inverted Cup and Handle', 'cup_breakout': 'Cup Breakout', 'inverted_cup_breakout': 'Inverted Cup Breakout',
 'cup_short_handle': 'Cup with Short Handle', 'inverted_cup_short_handle': 'Inverted Cup with Short Handle', 'rally_base_rally': 'Rally-Base-Rally',
 'drop_base_drop': 'Drop-Base-Drop', 'drop_base_rally': 'Drop-Base-Rally', 'rally_base_drop': 'Rally-Base-Drop', 'continuation_up': 'Continuation Up',
 'continuation_down': 'Continuation Down', 'resistance_breakout': 'Resistance Breakout', 'support_breakdown': 'Support Breakdown'}
FAMS = [('Flag and pennant', ['bullish_flag', 'bearish_flag', 'bullish_pennant', 'bearish_pennant', 'bullish_tight_flag', 'bearish_tight_flag']),
 ('Continuation', ['continuation_up', 'continuation_down']),
 ('Base', ['rally_base_rally', 'drop_base_drop', 'drop_base_rally', 'rally_base_drop']),
 ('Sideways channel', ['resistance_breakout', 'support_breakdown']),
 ('Triangle and rectangle', ['ascending_triangle_up', 'ascending_triangle_down', 'descending_triangle_up', 'descending_triangle_down',
   'symmetrical_triangle_up', 'symmetrical_triangle_down', 'rectangle_up', 'rectangle_down', 'falling_wedge', 'rising_wedge']),
 ('Reversal', ['double_bottom', 'double_top', 'triple_bottom', 'triple_top', 'inverse_head_and_shoulders', 'head_and_shoulders']),
 ('Cup', ['cup_and_handle', 'inverted_cup_and_handle', 'cup_breakout', 'inverted_cup_breakout', 'cup_short_handle', 'inverted_cup_short_handle'])]
assert sorted(k for _, ks in FAMS for k in ks) == sorted(NAME) == sorted(data['types']), 'every type once'
# what the proposal changes in a family beyond the rules for all (shown under its cards)
NOTE = {
 'Flag and pennant': 'The flag or pennant between its two lines; the pole solid (the price drew it), not dotted.',
 'Continuation': 'The pullback shaded up to the breakout line (CP80); the line dotted and carried to the breakout bar.',
 'Base': 'The base shaded as a box from the leg\'s end to the breakout bar, between the breakout line and the base\'s far side. Drop-Base-Rally and Rally-Base-Drop were a strip of a few rupiah apart from their line (ERRORS M958).',
 'Sideways channel': 'The box between its two lines up to the breakout bar; no diagonal across it.',
 'Triangle and rectangle': 'The area closed by its first leg, not by a line drawn back over bars the price never reached; the lines run to the breakout (or the apex).',
 'Reversal': 'With "Lead-in leg": the leg before the first bottom (top) drawn and the area started where it crosses the neckline, as in the reference. That point is not an output of the engine yet: it needs the engine (and the pattern-worker) to give it.',
 'Cup': 'The rim dotted and carried to the breakout bar; the handle joined to the breakout by a dotted line.',
}
FAMCOL = {'Flag and pennant': '#e8890c', 'Continuation': '#7928ca', 'Base': '#17348c', 'Sideways channel': '#a16207',
          'Triangle and rectangle': '#2962ff', 'Reversal': '#0e8f7e', 'Cup': '#c026d3'}
cards = []
for fam, ks in FAMS:
    cards.append(f'<h2 class="fam">{fam}</h2><p class="fnote">{NOTE[fam]}</p><div class="grid">')
    for k in ks:
        d = data['types'][k]['dir']
        cards.append(f'<figure class="card" data-k="{k}"><figcaption><b>{NAME[k]}</b><span class="dir {"up" if d == 1 else "dn"}">{"&#9650; bullish" if d == 1 else "&#9660; bearish"}</span><code>{k}</code></figcaption><svg class="ch" viewBox="0 0 560 300" role="img" aria-label="{NAME[k]}"></svg></figure>')
    cards.append('</div>')

SW = [  # key, label, options [(value, text)], default (the recommendation first)
 ('view', 'Tampilan', [('new', 'Usulan'), ('now', 'Sekarang (I68 hari ini)')], 'new'),
 ('name', 'Nama pola', [('potential', 'Potential + nama'), ('plain', 'Nama saja (seperti SS)'), ('off', 'Tanpa nama')], 'potential'),
 ('price', 'Label target', [('word', 'Target (tanpa harga, seperti SS)'), ('price', 'Target + harga')], 'word'),
 ('inval', 'Invalidation', [('hide', 'Tidak digambar (seperti SS)'), ('show', 'Digambar')], 'hide'),
 ('color', 'Warna', [('family', 'Satu warna per keluarga'), ('dir', 'Menurut arah (hijau naik, merah turun)')], 'family'),
 ('lead', 'Kaki awal (pola reversal)', [('on', 'Ya (seperti SS)'), ('off', 'Tidak')], 'on'),
]
sw_html = ''.join(
    f'<div class="sw"><span class="swl">{lab}</span><div class="seg" role="group" aria-label="{lab}" data-sw="{key}">' +
    ''.join(f'<button type="button" data-v="{v}" aria-pressed="{str(v == dflt).lower()}">{t}</button>' for v, t in opts) + '</div></div>'
    for key, lab, opts, dflt in SW)

JS = r'''
const D = DATA.types, FAMCOL = __FAMCOL__, FAMOF = __FAMOF__, NAME = __NAME__;
const S = {view:'new', name:'potential', price:'word', inval:'hide', color:'family', lead:'on'};
const UP = '#089981', DN = '#f23645', W = 560, H = 300, L = 8, R = 62, T = 12, B = 22;
const fmt = v => Math.round(v).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function lineAt(l, x) { const [r, x0, p0, x1, p1] = l; return x1 === x0 ? p0 : p0 + (p1 - p0) * (x - x0) / (x1 - x0) }
function textW(t, px, w = 600) { const c = textW.c || (textW.c = document.createElement('canvas').getContext('2d')); c.font = `${w} ${px}px Inter`; return c.measureText(t).width }
/* a filled label: a box with text and, when `tail` names a corner, a small tail at that corner pointing at (ax, ay) */
function badge(x, y, text, col, o = {}) {
  const px = o.px || 12, padX = o.padX || 8, h = o.h || 22, w = Math.ceil(textW(text, px)) + 2 * padX;
  let bx = o.anchor === 'start' ? x : o.anchor === 'end' ? x - w : x - w / 2, by = y - h / 2;
  let s = `<g class="bdg"><rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${w}" height="${h}" rx="4" fill="${col}"/>`;
  if (o.tail) { const [tx, ty] = o.tail, cx = tx < bx + w / 2 ? bx + 6 : bx + w - 6, cy = ty < by ? by : by + h;
    s += `<path d="M${(cx - 5).toFixed(1)} ${cy.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(cx + 5).toFixed(1)} ${cy.toFixed(1)}Z" fill="${col}"/>` }
  return s + `<text x="${(bx + w / 2).toFixed(1)}" y="${(by + h / 2 + px * 0.36).toFixed(1)}" text-anchor="middle" font-size="${px}" font-weight="600" fill="#fff">${esc(text)}</text></g>`;
}
function draw(svg, k) {
  const d = D[k], A = d.A, bars = d.bars, n = bars.length, fam = FAMOF[k], up = d.dir === 1, bi = d.confirmed - A, lv = d.levels;
  const an = d.anchors.map(([r, x, p, kind]) => ({r, x: x - A, p, kind})).sort((a, b) => a.x - b.x);
  const lines = d.lines.map(([r, x0, p0, x1, p1]) => [r, x0 - A, p0, x1 - A, p1]), get = r => lines.find(l => l[0] === r);
  const now = S.view === 'now', nw = d.now, slots = n + 9;
  // the price range: the bars, the target, the invalidation when drawn
  let lo = Infinity, hi = -Infinity; for (const b of bars) { lo = Math.min(lo, b[2]); hi = Math.max(hi, b[1]) }
  const tgt = lv.target, inv = lv.invalidation; lo = Math.min(lo, tgt); hi = Math.max(hi, tgt);
  if (now || S.inval === 'show') { lo = Math.min(lo, inv); hi = Math.max(hi, inv) }
  const rg = hi - lo; lo -= rg * (now ? 0.16 : 0.2); hi += rg * (now ? 0.16 : 0.34);   // room for the labels above (the name, a top's) and below
  const pw = W - L - R, ph = H - T - B, X = i => L + (i + 0.5) / slots * pw, Y = p => T + (hi - p) / (hi - lo) * ph, bw = Math.max(1.5, pw / slots * 0.62);
  let o = '';
  // grid and price axis (the Terminal's: light lines, the labels at the right)
  const step = (() => { const r = (hi - lo) / 5, m = Math.pow(10, Math.floor(Math.log10(r))); for (const f of [1, 2, 2.5, 5, 10]) if (f * m >= r) return f * m; return 10 * m })();
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) o += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#f0f0f0"/><text x="${W - R + 6}" y="${(Y(v) + 4).toFixed(1)}" font-size="11" fill="#6b6b6b">${fmt(v)}</text>`;
  o += `<line x1="${W - R}" x2="${W - R}" y1="${T}" y2="${H - B}" stroke="#e5e5e5"/>`;
  const col = now ? nw.color : S.color === 'dir' ? (up ? UP : DN) : FAMCOL[fam];
  let bg = '', mid = '', top = '';
  const P = q => `${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`, poly = (pts, a) => `<polygon points="${pts.map(P).join(' ')}" fill="${col}" fill-opacity="${a}"/>`;
  const seg = (x0, p0, x1, p1, w, dash) => `<line x1="${X(x0).toFixed(1)}" y1="${Y(p0).toFixed(1)}" x2="${X(x1).toFixed(1)}" y2="${Y(p1).toFixed(1)}" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`;
  const path = (pts, w, dash) => `<polyline points="${pts.map(P).join(' ')}" fill="none" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
  if (now) {
    /* I68 today (DRAWINGS.chart_patterns, app/indicators.ts cpPaint), from the drawing it built: the area, the lines (the pole
       dotted), the points, the breakout dot, the target and the invalidation with their prices, the name centred above */
    const I = i => i - A;
    if (nw.fill.length) bg += poly(nw.fill.map(q => [I(q[0]), q[1]]), 0.14);
    for (const l of nw.lines) mid += seg(I(l.i0), l.v0, I(l.i1), l.v1, 1.5, l.dash ? '2 3' : '');
    if (nw.zig.length > 1) mid += path(nw.zig.map(q => [I(q[0]), q[1]]), 1.5);
    if (nw.breakout) mid += `<circle cx="${X(I(nw.breakout.i)).toFixed(1)}" cy="${Y(nw.breakout.v).toFixed(1)}" r="3.5" fill="${col}"/>`;
    if (nw.target) { const tx = X(I(nw.target.i)), ty = Y(nw.target.v1);
      mid += `<polyline points="${tx},${Y(nw.target.v0).toFixed(1)} ${tx},${ty.toFixed(1)} ${tx + 64},${ty.toFixed(1)}" fill="none" stroke="${col}" stroke-width="1.2" stroke-dasharray="1.5 2.5"/>`;
      top += badge(tx + 64, ty + (up ? -14 : 14), 'Target ' + fmt(nw.target.v1), col, {anchor: 'end', px: 11, h: 20, tail: [tx + 64, ty]}) }
    if (nw.inval) { const ix = X(I(nw.inval.i)), iy = Y(nw.inval.v);
      mid += `<line x1="${ix}" x2="${ix + 64}" y1="${iy.toFixed(1)}" y2="${iy.toFixed(1)}" stroke="#787b86" stroke-width="1.2" stroke-dasharray="4 3"/>`;
      top += badge(ix + 64, iy + (up ? 14 : -14), 'Invalidation ' + fmt(nw.inval.v), '#5d606b', {anchor: 'end', px: 11, h: 20, tail: [ix + 64, iy]}) }
    for (const q of nw.pts) top += badge(X(I(q.i)), Y(q.v) + (q.below ? 16 : -16), q.label, col, {px: 11, h: 20});
    top += badge(X(I(nw.mid)), Y(nw.top) - 16, nw.name + '  ' + (nw.dir === 1 ? '▲' : '▼') + (nw.suffix || ''), col, {px: 11, h: 20});
  } else {
    const brk = lv.breakout, upper = get('upper'), lower = get('lower'), neck = get('neckline'), pole = get('pole');
    const zig = an.filter(a => !/pole_start|leg_start|box_start/.test(a.r)), last = an[an.length - 1];
    const fill = [], brLine = up ? (upper || neck) : (lower || neck);
    let x0name = an[0].x;
    if (upper && lower) {
      /* two lines (flags, pennants, triangles, wedges, rectangles, the sideways box): closed by the first leg, run to the
         breakout bar, or to the apex where the lines meet before it */
      let xe = bi; const du = (upper[4] - upper[2]) / ((upper[3] - upper[1]) || 1), dl = (lower[4] - lower[2]) / ((lower[3] - lower[1]) || 1);
      if (du !== dl) { const xa = (lineAt(lower, 0) - lineAt(upper, 0)) / (du - dl); if (xa > Math.max(upper[1], lower[1]) && xa < xe) xe = xa }
      /* each line from its first touch (the first high on the upper line, the first low on the lower one), so the area's
         left side is the pattern's first leg, never a line drawn back over bars the price did not reach */
      let ux = Math.max(upper[1], (an.find(a => a.kind === 'H' && !/pole/.test(a.r)) || {x: upper[1]}).x), lx = Math.max(lower[1], (an.find(a => a.kind === 'L' && !/pole/.test(a.r)) || {x: lower[1]}).x);
      if (fam === 'Sideways channel') ux = lx = Math.min(upper[1], lower[1]);   // a box: from its start, square
      fill.push([ux, lineAt(upper, ux)], [xe, lineAt(upper, xe)], [xe, lineAt(lower, xe)], [lx, lineAt(lower, lx)]);
      mid += seg(ux, lineAt(upper, ux), xe, lineAt(upper, xe), 2) + seg(lx, lineAt(lower, lx), xe, lineAt(lower, xe), 2);
      if (!pole) x0name = Math.min(ux, lx);
      if (zig.length > 1) mid += path(zig.map(a => [a.x, a.p]), 1.6);
    } else if (/_base_/.test(k)) {
      /* the base: a box from the leg's end to the breakout bar, between the breakout line and the base's far side (M958) */
      const e = an.find(a => a.r === 'leg_end'), b = an.find(a => a.r === 'base_low'), far = Math.abs(b.p - brk) > Math.abs(e.p - brk) ? b.p : e.p;
      fill.push([e.x, brk], [bi, brk], [bi, far], [e.x, far]);
      mid += seg(e.x, brk, bi, brk, 2, '2 4');
    } else {
      /* a neckline or a rim (reversals, cups, continuation waves, tight flags): the points, then dotted to the breakout; the area
         between them and the line, from where the first leg crosses the line (with the lead-in leg) or from the first point */
      const lineP = x => (neck ? lineAt(neck, x) : lineAt(brLine, x));
      let pts = zig.map(a => [a.x, a.p]);
      if (fam === 'Reversal' && S.lead === 'on') {
        const f = zig[0], w = Math.max(5, Math.round((zig[1].x - f.x) * 1.4)); let lx = f.x - 1, lp = up ? -Infinity : Infinity;
        for (let i = Math.max(0, f.x - w); i < f.x; i++) { const v = up ? bars[i][1] : bars[i][2]; if (up ? v > lp : v < lp) { lp = v; lx = i } }
        mid += seg(lx, lp, f.x, f.p, 2);
        const t = (lineP(lx) - lp) / ((f.p - lp) - (lineP(f.x) - lineP(lx)) || 1), cx = lx + t * (f.x - lx);
        if (t > 0 && t < 1) pts = [[cx, lineP(cx)], ...pts]; x0name = lx;
      }
      if (zig.length > 1) mid += path(zig.map(a => [a.x, a.p]), 2);
      if (last.x < bi) mid += seg(last.x, last.p, bi, brk, 2, '2 4');
      fill.push(...pts, [bi, brk], [pts[0][0], lineP(pts[0][0])]);
      const nx0 = Math.min(pts[0][0], neck ? neck[1] : brLine[1]);
      mid += seg(nx0, lineP(nx0), bi, lineP(bi), 2, '2 4');
    }
    if (pole) mid += seg(pole[1], pole[2], pole[3], pole[4], 2);
    if (fill.length > 2) bg += poly(fill, 0.16);
    // the target: dotted from the breakout to its level, a short run, the label with a tail (the reference)
    const bx = X(bi), by = Y(brk), ty = Y(tgt), ex = bx + 28;
    mid += `<polyline points="${bx.toFixed(1)},${by.toFixed(1)} ${bx.toFixed(1)},${ty.toFixed(1)} ${ex.toFixed(1)},${ty.toFixed(1)}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/>`;
    top += badge(ex - 4, ty + (up ? -18 : 18), S.price === 'price' ? 'Target ' + fmt(tgt) : 'Target', col, {anchor: 'end', px: 13, h: 26, padX: 10, tail: [ex, ty]});
    if (S.inval === 'show') { const iy = Y(inv);
      mid += `<line x1="${bx.toFixed(1)}" x2="${ex.toFixed(1)}" y1="${iy.toFixed(1)}" y2="${iy.toFixed(1)}" stroke="#787b86" stroke-width="1.6" stroke-dasharray="4 3"/>`;
      top += badge(ex - 4, iy + (up ? 18 : -18), S.price === 'price' ? 'Invalidation ' + fmt(inv) : 'Invalidation', '#5d606b', {anchor: 'end', px: 13, h: 26, padX: 10, tail: [ex, iy]}) }
    // the points' names (a double, a triple, the shoulders and the head) in the pattern's colour, under a low and over a high
    const PT = /double|triple/.test(k) ? (/bottom/.test(k) ? 'Bottom' : 'Top') : '';
    const ext = /head_and_shoulders/.test(k) ? an.filter(a => /shoulder|head/.test(a.r)) : PT ? an.filter(a => /^extreme/.test(a.r)) : [];
    ext.forEach((a, j) => { const below = a.kind === 'L'; top += badge(X(a.x), Y(a.p) + (below ? 22 : -22), PT ? `${PT} ${j + 1}` : ['Left shoulder', 'Head', 'Right shoulder'][j], col, {px: 13, h: 26, padX: 10}) });
    if (S.name !== 'off') {
      /* the name above the pattern's first point (the reference's triangle), clear of the candles and the lines under it */
      const nm = (S.name === 'potential' ? 'Potential ' : '') + NAME[k], wpx = textW(nm, 13) + 20, x1 = x0name + wpx / (pw / slots);
      let tp = -Infinity; for (let i = Math.max(0, Math.floor(x0name)); i <= Math.min(n - 1, Math.ceil(x1)); i++) tp = Math.max(tp, bars[i][1]);
      for (const a of an) if (a.x >= x0name - 1 && a.x <= x1) tp = Math.max(tp, a.p);
      for (const l of [upper, lower, neck].filter(Boolean)) for (const x of [Math.max(l[1], x0name), Math.min(Math.max(l[3], bi), x1)]) if (x >= l[1] && x <= Math.max(l[3], bi)) tp = Math.max(tp, lineAt(l, x));
      top += badge(X(x0name), Math.max(T + 14, Y(tp) - 22), nm, col, {px: 13, h: 26, padX: 10, anchor: 'start'}) }
  }
  // the candles
  let cu = '', cd = '';
  bars.forEach((b, i) => { const [op, h, l, c] = b, x = X(i), upc = c >= op, yt = Y(Math.max(op, c)), bh = Math.max(1, Math.abs(Y(op) - Y(c)));
    const s = `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Y(h).toFixed(1)}" y2="${Y(l).toFixed(1)}"/><rect x="${(x - bw / 2).toFixed(1)}" y="${yt.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}"/>`;
    if (upc) cu += s; else cd += s });
  svg.innerHTML = `<defs><clipPath id="c-${k}"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath></defs><g clip-path="url(#c-${k})">${o.replace(/<text[^>]*>[^<]*<\/text>/g, '')}${bg}<g stroke="${UP}" fill="${UP}">${cu}</g><g stroke="${DN}" fill="${DN}">${cd}</g>${mid}</g>${o.match(/<text[^>]*>[^<]*<\/text>/g)?.join('') || ''}${top}`;
}
function all() { document.querySelectorAll('svg.ch').forEach(s => draw(s, s.closest('.card').dataset.k));
  document.body.classList.toggle('isnow', S.view === 'now') }
document.querySelectorAll('[data-sw]').forEach(g => g.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  S[g.dataset.sw] = b.dataset.v; g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); all() }));
document.fonts.ready.then(all);
'''
famof = {k: f for f, ks in FAMS for k in ks}
JS = JS.replace('__FAMCOL__', json.dumps(FAMCOL)).replace('__FAMOF__', json.dumps(famof)).replace('__NAME__', json.dumps(NAME))

html = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>EDGE · I68 Chart Patterns drawing · mockup v1</title>
<style>@font-face{{font-family:Inter;font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,{font}) format("woff2")}}
*{{box-sizing:border-box}}body{{margin:0;font:13px/1.45 Inter,system-ui,sans-serif;color:#171717;background:#fafafa}}
header{{background:#fff;padding:14px 24px 6px}}.bar{{position:sticky;top:0;z-index:2;background:#fff;border-bottom:1px solid #e5e5e5;padding:8px 24px}}
h1{{font-size:18px;margin:0 0 4px}}header p{{margin:0 0 10px;color:#525252;max-width:1100px}}
.sws{{display:flex;flex-wrap:wrap;gap:8px 18px}}.sw{{display:flex;align-items:center;gap:8px}}.swl{{font-weight:600;font-size:12px;color:#525252}}
.seg{{display:inline-flex;background:#f0f0f0;border-radius:8px;padding:2px}}.seg button{{border:0;background:none;font:inherit;font-size:12px;padding:4px 10px;border-radius:6px;color:#525252;cursor:pointer}}
.seg button[aria-pressed="true"]{{background:#fff;color:#171717;box-shadow:0 1px 2px rgba(0,0,0,.12);font-weight:600}}
main{{padding:8px 24px 40px;max-width:1800px}}h2.fam{{font-size:15px;margin:22px 0 2px}}.fnote{{margin:0 0 10px;color:#525252;max-width:1100px}}
.isnow .fnote{{opacity:.45}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(520px,100%),1fr));gap:12px}}
.card{{margin:0;background:#fff;border:1px solid #e5e5e5;border-radius:10px;padding:10px 12px 6px}}
.card figcaption{{display:flex;align-items:baseline;gap:10px;margin-bottom:4px}}.card code{{margin-left:auto;font-size:11px;color:#8a8a8a}}
.dir{{font-size:12px}}.dir.up{{color:#089981}}.dir.dn{{color:#f23645}}svg.ch{{width:100%;height:auto;display:block}}
.rules{{margin:8px 0 0;padding-left:18px;color:#404040;max-width:1200px}}.rules li{{margin:2px 0}}
</style></head><body>
<header><h1>I68 Chart Patterns di Terminal: usulan gambar (mockup v1)</h1>
<p>Data buatan (bukan data pasar): satu contoh untuk tiap 36 tipe, dipotong beberapa bar sesudah breakout. "Sekarang" menggambar ulang apa yang I68 gambar hari ini dari data yang sama; "Usulan" memakai aturan di bawah. Saklar yang terpilih pertama adalah rekomendasi.</p>
<ul class="rules">
<li>Satu warna per pola; garis yang dilalui harga tegas (2 px), garis breakout (neckline, rim) dan proyeksi bertitik; semuanya diteruskan sampai bar breakout (sekarang berhenti di titik terakhir pola, sampai 44 bar sebelum breakout). Tanpa titik breakout.</li>
<li>Target: titik-titik dari breakout ke level target, lalu pendek ke kanan, label "Target" berekor seperti SS; ukuran label 26 px, teks 13 px (sekarang 20 px, 11 px).</li>
<li>Arsiran tidak melewati tempat yang tidak pernah dilalui harga (sekarang sisi kiri segitiga ditarik balik ke atas/bawah harga). Nama pola di atas titik pertama, bukan di tengah (sekarang sering di atas bar volume).</li>
</ul></header>
<div class="bar"><div class="sws">{sw_html}</div></div>
<main>{"".join(cards)}</main>
<script>const DATA = {json.dumps(data, separators=(",", ":"))};{JS}</script>
</body></html>
'''
out = HERE / 'mockup_i68_drawing_v1.html'
out.write_text(html)
print(out.relative_to(R), len(html))
