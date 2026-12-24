/* The result views' SVG charts and their hover layer (backtest.html section 11: svg helpers, histogram, scatter, bars,
   line chart, one tooltip for every chart), the trade tooltip, and the small statistics the renderers derive for
   display (mean, sd, skew, kurtosis, quantile: the reference's section 9 helpers). */
import { $, esc, fmtD, PAL, pctf, pctfu } from '../format.ts';
import { cls, num, rp } from '../../../shared/fmt.ts';
import { S } from '../state.ts';
import { axHover, type AxLayer } from '../../../shared/chart-zoom.ts';

/** the calendar of the result on screen (the reference's DAYS): the renderers index it with the result's days */
export let DAYS: string[] = [];
export const setDays = (d: string[]) => { DAYS = d };

export const mean = (a: number[]) => a.reduce((s,x)=>s+x,0)/(a.length||1);
export const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/((a.length-1)||1)) };
export const skew = (a: number[]) => { const m=mean(a), s=sd(a); return a.reduce((t,x)=>t+((x-m)/s)**3,0)/a.length };
export const kurt = (a: number[]) => { const m=mean(a), s=sd(a); return a.reduce((t,x)=>t+((x-m)/s)**4,0)/a.length };
export const quant = (a: number[], q: number) => { const s=[...a].sort((x,y)=>x-y); return s[Math.min(s.length-1, Math.max(0, Math.floor(q*(s.length-1))))] };

/* ---- svg helpers ---- */
export const svgW = 640;
/* ---- hover layer: one tooltip for every chart; content is built per chart from what that chart is for ---- */
/* EXEC-UI-CONSISTENCY decision 5 (the user 2026-12-12: "5 OK"): the read-out is the canonical .ctip card (its date or title
   line, one row per figure) and every chart with axes answers the pointer with C1 (CHART_INTERACTIONS.md): two dashed 1 px
   --text-3 lines cross at the pointer and the values sit as dark chips on the axes (shared/chart-zoom.ts axHover); on a
   point, bar or bin within 12 px the lines and chips read it. */
/* ttH's title, labels and values are markup (the tooltip shows them as HTML): a caller passes a server string through esc() */
export const ttH = (title: string, rows: [string, string | number, string?][] = [], foot='') => `<span class="d">${title}</span>${rows.map(([l,v,c])=>`<div class="r"><span>${l}</span><b class="${c||''}">${v}</b></div>`).join('')}${foot?`<div class="f">${foot}</div>`:''}`;
export const TT = (h: string) => `data-tt="${esc(h)}"`;
const LC = new Map<string, any>(); let lcSeq = 0;
/** a chart's C1 reading: its plot box, the x labels' baseline and what the pointer reads at (x, y) in the svg's units */
interface C1 { W: number; H: number; pad: { l: number; r: number; t: number; b: number }; xy: number; read(x: number, y: number, tg: Element, near: number): { x: number; y: number; xt: string; yt: string } | null }
const C1S = new Map<string, C1>(); let c1Seq = 0;
const c1 = (d: C1) => { const id = 'c'+(++c1Seq); C1S.set(id, d); return `data-c1="${id}"` };
const axisY = (lo: number, hi: number, H: number, pad: any, fmt: (v: number) => string | number, ticks=4, W=svgW) => { let g=''; for(let k=0;k<=ticks;k++){ const v=lo+(hi-lo)*k/ticks, y=pad.t+(1-(v-lo)/(hi-lo||1))*(H-pad.t-pad.b); g+=`<line x1="${pad.l}" x2="${W-pad.r}" y1="${y}" y2="${y}" stroke="var(--border)"/><text data-ax="yl" x="${pad.l-6}" y="${y+3}" text-anchor="end" font-size="11" fill="var(--text-3)">${fmt(v)}</text>` } return g };
/** the value at a height of the plot (the inverse of the charts' y) */
const yInv = (y: number, lo: number, hi: number, H: number, pad: { t: number; b: number }) => lo + (1 - (y - pad.t) / (H - pad.t - pad.b)) * (hi - lo);
/* histogram: each bin is a hover column; tooltip = range, count, share, cumulative share (+ normal expectation when drawn) */
export const histogram = (vals: number[], {bins=24, W=svgW, H=220, fmt=(v: number)=>num(v*100,0)+'%', normal=false, marks=[] as [number, string, string][], unit='Trades', tip=null as null | ((a: number, b: number, c: number, x: { tot: number; cum: number; range: string }) => string)}={}) => {
  if(!vals.length) return '<div class="empty">No data</div>';
  const lo = quant(vals,.01), hi = quant(vals,.99), span = (hi-lo)||1e-6, bw = span/bins, cnt = new Array(bins).fill(0), tot = vals.length;
  vals.forEach(v => cnt[Math.max(0,Math.min(bins-1,Math.floor((v-lo)/bw)))]++);
  // a count's axis: whole steps, at most four (a tallest bin of 2 read 0, 1, 1, 2, 2: ERRORS M1107)
  const step = Math.max(1, Math.ceil(Math.max(...cnt)/4)), pad = {l:36,r:10,t:10,b:24}, mx = step*Math.max(1, Math.ceil(Math.max(...cnt)/step)), x = (v: number) => pad.l+(v-lo)/span*(W-pad.l-pad.r), y = (c: number) => pad.t+(1-c/mx)*(H-pad.t-pad.b);
  const m = mean(vals), s = sd(vals), pdf = (v: number) => Math.exp(-(((v-m)/s)**2)/2)/(s*Math.sqrt(2*Math.PI));
  let g = axisY(0,mx,H,pad,v=>Math.round(v),mx/step,W), cum = 0;
  cnt.forEach((c,k) => { const a = lo+k*bw, b = a+bw, x0 = x(a), x1 = x(b), mid = a+bw/2; cum += c;
    const range = k===0 ? `≤ ${fmt(b)}` : k===bins-1 ? `≥ ${fmt(a)}` : `${fmt(a)} to ${fmt(b)}`, exp = normal ? pdf(mid)*tot*bw : null;
    const html = tip ? tip(a,b,c,{tot,cum,range}) : ttH(range, [[unit, num(c,0)], ['Share', pctfu(c/tot,1)], ['At or below this bin', pctfu(cum/tot,0)],
      ...(normal ? [['Normal would expect', num(exp,1)], ['Actual ÷ expected', exp>.05 ? num(c/exp,1)+'×' : '—', exp>.05 && c/exp>1.5 ? 'down' : '']] as [string, string, string?][] : [])], normal && exp>.05 && c/exp>1.5 ? 'More days here than a normal curve predicts — a fat tail.' : '');
    g += `<g class="hbin" data-k="${k}" ${TT(html)}><rect class="hhit" x="${x0}" y="${pad.t}" width="${Math.max(1,x1-x0)}" height="${H-pad.t-pad.b}"/><rect class="hbar" x="${x0+1}" y="${y(c)}" width="${Math.max(1,x1-x0-2)}" height="${H-pad.b-y(c)}" rx="2" fill="${mid>=0?PAL.up:PAL.dn}"/></g>` });
  if(normal){ let d = ''; for(let k=0;k<=80;k++){ const v = lo+span*k/80; d += (k?'L':'M')+x(v).toFixed(1)+' '+y(pdf(v)*tot*bw).toFixed(1) } g += `<path d="${d}" fill="none" stroke="var(--text)" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>` }
  marks.forEach(([v,l,col],mi) => { if(v<lo||v>hi) return; g += `<g pointer-events="none"><line x1="${x(v)}" x2="${x(v)}" y1="${pad.t}" y2="${H-pad.b}" stroke="${col}" stroke-width="1.5" stroke-dasharray="${l==='0'?'':'4 3'}"/><text x="${x(v)+4}" y="${pad.t+10+mi*12}" font-size="11" fill="${col}">${l}</text></g>` });
  for(let k=0;k<=4;k++){ const v = lo+span*k/4; g += `<text data-ax="x" x="${x(v)}" y="${H-6}" text-anchor="middle" font-size="11" fill="var(--text-3)">${fmt(v)}</text>` }
  // C1: a bin under the pointer is read (its middle, its count); elsewhere the pointer's value and count
  const C = c1({W, H, pad, xy:H-6, read:(px, py, tg) => { const b = tg.closest('.hbin') as HTMLElement | null, k = b ? +b.dataset.k! : -1;
    if (k >= 0) return { x:x(lo+(k+.5)*bw), y:y(cnt[k]), xt:fmt(lo+(k+.5)*bw), yt:String(cnt[k]) };
    return { x:px, y:py, xt:fmt(lo+(px-pad.l)/(W-pad.l-pad.r)*span), yt:String(Math.round(yInv(py, 0, mx, H, pad))) } }});
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" ${C}>${g}</svg>` };
/* scatter: every point carries its own tooltip (p.tt) and grows on hover */
export const scatter = (pts: { x: number; y: number; tt?: string }[], {W=svgW, H=260, xl='', yl='', fx=(v: number)=>num(v*100,0)+'%', fy=(v: number)=>num(v*100,0)+'%', diag=false}={}) => {
  if(!pts.length) return '<div class="empty">No trades</div>';
  const pad = {l:42,r:12,t:10,b:30}, xs = pts.map(p=>p.x), ys = pts.map(p=>p.y);
  let xlo = Math.min(0,...xs), xhi = Math.max(0,...xs), ylo = Math.min(0,...ys), yhi = Math.max(0,...ys); const xp=(xhi-xlo)*.05||.01, yp=(yhi-ylo)*.05||.01; xlo-=xp; xhi+=xp; ylo-=yp; yhi+=yp;
  const x = (v: number) => pad.l+(v-xlo)/(xhi-xlo)*(W-pad.l-pad.r), y = (v: number) => pad.t+(1-(v-ylo)/(yhi-ylo))*(H-pad.t-pad.b);
  let g = axisY(ylo,yhi,H,pad,fy,4,W);
  g += `<line x1="${x(0)}" x2="${x(0)}" y1="${pad.t}" y2="${H-pad.b}" stroke="var(--border-2)"/><line x1="${pad.l}" x2="${W-pad.r}" y1="${y(0)}" y2="${y(0)}" stroke="var(--border-2)"/>`;
  if(diag){ const a = Math.max(xlo,ylo), b = Math.min(xhi,yhi); g += `<line x1="${x(a)}" y1="${y(a)}" x2="${x(b)}" y2="${y(b)}" stroke="var(--text-3)" stroke-dasharray="4 3"/>` }
  pts.forEach(p => g += `<circle class="pt" cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="3.6" fill="${p.y>=0?PAL.up:PAL.dn}" ${p.tt?TT(p.tt):''}/>`);
  for(let k=0;k<=4;k++){ const v = xlo+(xhi-xlo)*k/4; g += `<text data-ax="x" x="${x(v)}" y="${H-12}" text-anchor="middle" font-size="11" fill="var(--text-3)">${fx(v)}</text>` }
  // C1: the point nearest the pointer within 12 px is read; elsewhere the values at the pointer
  const C = c1({W, H, pad, xy:H-12, read:(px, py, _tg, near) => { let best = null as null | { x: number; y: number }, bd = near;
    pts.forEach(p => { const d = Math.hypot(x(p.x)-px, y(p.y)-py); if(d <= bd){ bd = d; best = p } });
    return best ? { x:x(best.x), y:y(best.y), xt:fx(best.x), yt:fy(best.y) } : { x:px, y:py, xt:fx(xlo+(px-pad.l)/(W-pad.l-pad.r)*(xhi-xlo)), yt:fy(yInv(py, ylo, yhi, H, pad)) } }});
  g += `<text x="${(W+pad.l)/2}" y="${H}" text-anchor="middle" font-size="11" fill="var(--text-2)">${xl}</text><text transform="translate(10 ${H/2}) rotate(-90)" text-anchor="middle" font-size="11" fill="var(--text-2)">${yl}</text>`;
  return `<svg class="ch scat" viewBox="0 0 ${W} ${H}" ${C}>${g}</svg>` };
/* bars: each category is one hover column (whole height), tooltip from it.tt or the series values */
export const bars = (items: any[], {W=svgW, H=220, fmt=(v: number)=>num(v*100,0)+'%' as string | number, series=[['v',PAL.navy]] as [string, string][], names=null as string[] | null}={}) => {
  const pad = {l:40,r:10,t:10,b:24}, vals = items.flatMap(it=>series.map(([k])=>it[k]||0)), lo = Math.min(0,...vals), hi = Math.max(0,...vals), y = (v: number) => pad.t+(1-(v-lo)/((hi-lo)||1))*(H-pad.t-pad.b);
  const gw = (W-pad.l-pad.r)/items.length, bw = gw*.7/series.length;
  let g = axisY(lo,hi,H,pad,fmt,4,W);
  items.forEach((it,i) => { const html = it.tt || ttH(esc(it.l), series.map(([k],j)=>[names?names[j]:'Value', fmt(it[k]||0), (it[k]||0)>=0?'up':'down'] as [string, string | number, string]));
    g += `<g class="bgrp" data-i="${i}" ${TT(html)}><rect class="bhit" x="${pad.l+i*gw}" y="${pad.t}" width="${gw}" height="${H-pad.t-pad.b}"/>`;
    series.forEach(([k,col],j) => { const v = it[k]||0, x0 = pad.l+i*gw+gw*.15+j*bw; g += `<rect class="bbar" x="${x0}" y="${Math.min(y(0),y(v))}" width="${bw-2}" height="${Math.abs(y(v)-y(0))}" rx="2" fill="${col==='sign'?(v>=0?PAL.up:PAL.dn):col}"/>` });
    g += `</g><text data-ax="x" x="${pad.l+i*gw+gw/2}" y="${H-6}" text-anchor="middle" font-size="11" fill="var(--text-3)" pointer-events="none">${esc(it.l)}</text>` });
  // C1: the category under the pointer (its middle, its name); the height of the bar nearest the pointer within 12 px, else
  // the value at the pointer
  const C = c1({W, H, pad, xy:H-6, read:(px, py, _tg, near) => { const i = Math.max(0, Math.min(items.length-1, Math.floor((px-pad.l)/gw))), it = items[i];
    let yy = py, yt = String(fmt(yInv(py, lo, hi, H, pad))), bd = near;
    series.forEach(([k]) => { const v = it[k]||0, d = Math.abs(y(v)-py); if(d <= bd){ bd = d; yy = y(v); yt = String(fmt(v)) } });
    return { x:pad.l+i*gw+gw/2, y:yy, xt:String(it.l), yt } }});
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" ${C}>${g}</svg>` };
/* line chart: crosshair snaps to the nearest point, dots mark each series, tooltip from opts.tip(k) */
export const lineChart = (lines: { v: number[]; c: string; w?: number; dash?: boolean }[], {W=svgW, H=200, fmt=(v: number)=>num(v,2), zero=true, labels=null as [number, string][] | null, area=null as [number[], number[], string] | null, tip=null as null | ((k: number) => string), xl=(k: number)=>String(k)}={}) => {
  const pad = {l:40,r:10,t:10,b:22}, all = lines.flatMap(l=>l.v.filter(isFinite)); let lo = Math.min(...all), hi = Math.max(...all); if(zero){ lo = Math.min(lo,0); hi = Math.max(hi,0) }
  const n = Math.max(...lines.map(l=>l.v.length)), x = (k: number) => pad.l+k/(n-1||1)*(W-pad.l-pad.r), y = (v: number) => pad.t+(1-(v-lo)/((hi-lo)||1))*(H-pad.t-pad.b);
  let g = axisY(lo,hi,H,pad,fmt,4,W);
  if(area){ const [a,b,col] = area; let d = ''; a.forEach((v,k)=> d += (k?'L':'M')+x(k).toFixed(1)+' '+y(v).toFixed(1)); for(let k=b.length-1;k>=0;k--) d += 'L'+x(k).toFixed(1)+' '+y(b[k]).toFixed(1); g += `<path d="${d}Z" fill="${col}"/>` }
  lines.forEach(l => { let d = ''; l.v.forEach((v,k) => { if(isFinite(v)) d += (d?'L':'M')+x(k).toFixed(1)+' '+y(v).toFixed(1) }); g += `<path d="${d}" fill="none" stroke="${l.c}" stroke-width="${l.w||1.6}" ${l.dash?'stroke-dasharray="4 3"':''}/>` });
  if(labels) labels.forEach(([k,t]) => g += `<text data-ax="x" x="${x(k)}" y="${H-5}" text-anchor="middle" font-size="11" fill="var(--text-3)">${esc(t)}</text>`);
  let hov = '';
  const ys = lines.map(l=>l.v.map(v=>isFinite(v)?y(v):null)), kOf = (px: number) => Math.max(0, Math.min(n-1, Math.round((px - pad.l) / (W - pad.l - pad.r) * (n-1))));
  if(tip){ const id = 'lc'+(++lcSeq); LC.set(id, {n, W, pad, tip, ys, cols:lines.map(l=>l.c), x, kOf});
    hov = `<g class="lc-ui" data-for="${id}" style="display:none" pointer-events="none">${lines.map(l=>`<circle r="4" fill="${l.c}" stroke="var(--surface)" stroke-width="2"/>`).join('')}</g><rect class="lc-hit" data-lc="${id}" x="${pad.l}" y="${pad.t}" width="${W-pad.l-pad.r}" height="${H-pad.t-pad.b}" fill="transparent"/>` }
  // C1: the day (or step) under the pointer; the line point nearest the pointer within 12 px, else the value at the pointer
  const C = c1({W, H, pad, xy:H-5, read:(px, py, _tg, near) => { const k = kOf(px); let yy = py, bd = near;
    ys.forEach(s => { const v = s[k]; if(v!=null && Math.abs(v-py) <= bd){ bd = Math.abs(v-py); yy = v } });
    return { x:x(k), y:yy, xt:xl(k), yt:String(fmt(yInv(yy, lo, hi, H, pad))) } }});
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" ${C}>${g}${hov}</svg>` };
/* delegated handlers: one place shows / positions / hides the tooltip */
const tipShow = (html: string, e: MouseEvent) => { const t = $('tip'); t.innerHTML = html; t.hidden = false; t.classList.add('ctip');
  const w = t.offsetWidth, h = t.offsetHeight; let L = e.clientX + 14, T = e.clientY + 14; if(L + w > innerWidth - 8) L = e.clientX - w - 14; if(T + h > innerHeight - 8) T = e.clientY - h - 14; t.style.left = Math.max(8,L)+'px'; t.style.top = Math.max(8,T)+'px' };
const tipHide = () => { const t = $('tip'); if(t.classList.contains('ctip')){ t.hidden = true; t.classList.remove('ctip') } };
/* C1 on the chart under the pointer: the crosshair and the chips (axHover, made once per drawing) */
let c1Svg: (SVGSVGElement & { __ax?: AxLayer }) | null = null;
const c1Hide = () => { c1Svg?.__ax?.hide(); c1Svg = null };
function c1Move(e: MouseEvent, tg: Element) {
  const svg = tg.closest?.('svg[data-c1]') as (SVGSVGElement & { __ax?: AxLayer }) | null, d = svg && C1S.get(svg.dataset.c1!);
  if (svg !== c1Svg) c1Hide();
  if (!svg || !d) return;
  const r = svg.getBoundingClientRect(), sx = d.W / r.width, px = (e.clientX - r.left) * sx, py = (e.clientY - r.top) * (d.H / r.height), p = d.pad;
  if (px < p.l || px > d.W - p.r || py < p.t || py > d.H - p.b) { c1Hide(); return }
  const v = d.read(px, py, tg, 12 * sx); if (!v) { c1Hide(); return }
  c1Svg = svg; svg.__ax ||= axHover(svg, [p.l, d.W - p.r]);
  svg.__ax.show({ lines:[[v.x, p.t, v.x, d.H - p.b], [p.l, v.y, d.W - p.r, v.y]],
    chips:[{ ax:'yl', x:p.l - 6, y:v.y + 3, a:'end', t:v.yt }, { ax:'x', x:v.x, y:d.xy, a:'middle', t:v.xt }] });
}
export const bindHover = () => {
  document.addEventListener('mousemove', e => {
    const tg = e.target as Element, hit = tg.closest && tg.closest('.lc-hit') as SVGElement;
    c1Move(e, tg);
    document.querySelectorAll<HTMLElement>('.lc-ui').forEach((u: HTMLElement) => { if(!hit || u.dataset.for!==hit.dataset.lc) u.style.display = 'none' });
    if(hit){ const d = LC.get(hit.dataset.lc); if(!d) return; const svg = (hit as SVGGraphicsElement).ownerSVGElement, r = svg.getBoundingClientRect(), lx = (e.clientX - r.left) / r.width * d.W;
      const k = d.kOf(lx), ui = svg.querySelector(`.lc-ui[data-for="${hit.dataset.lc}"]`) as HTMLElement, px = d.x(k);
      ui.style.display = '';
      ui.querySelectorAll('circle').forEach((c: SVGCircleElement,j) => { const yy = d.ys[j][k]; c.style.display = yy==null ? 'none' : ''; if(yy!=null){ c.setAttribute('cx', px); c.setAttribute('cy', yy) } });
      tipShow(d.tip(k), e); return }
    const el = tg.closest && tg.closest('[data-tt]') as HTMLElement;
    if(el) tipShow(el.dataset.tt, e); else tipHide() }, {passive:true});
  document.addEventListener('scroll', () => { tipHide(); c1Hide() }, true);
};
/* shared trade tooltip (used by every trade-level chart) */
export const tradeTT = (t: any, extra: [string, string | number, string?][] = []) => ttH(`${esc(t.tk)} · ${esc(fmtD(DAYS[t.ei]))} → ${esc(fmtD(DAYS[t.xi]))}`, [['Return', pctf(t.ret,2), cls(t.ret)], ['P&L', rp(t.pnl), cls(t.pnl)], ['Worst move against (MAE)', pctf(t.mae,1), 'down'], ['Best move in favour (MFE)', pctf(t.mfe,1), 'up'], ...extra, [S.result?.raw.meta.timeframe ? 'Bars held' : 'Days held', t.bars], ['Exit', esc(t.why)]]);
export const labelsFor = (eq: [number, number][]) => { const out: [number, string][] = []; let last = ''; eq.forEach(([i],k) => { const y = DAYS[i].slice(0,4); if(y!==last){ last = y; out.push([k, y]) } }); return out };
