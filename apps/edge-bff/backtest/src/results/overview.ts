/* ---- Overview: equity + underwater (Lightweight Charts), comparison lines, monthly heatmap, annual returns ----
   (backtest.html section 11). The comparison lines (S.cmp, up to 2) are display only: the published closes of those
   tickers as of each day of the result (BacktestApi.closes, CONTRACT.md D-X2); KPIs stay against the primary benchmark. */
import * as L from 'lightweight-charts';
import { $, CMP_COLORS, css, esc, fmtD, ico, MONTHS, PAL, pctf, pctfu, toastError } from '../format.ts';
import { cls, num, rp } from '../../../shared/fmt.ts';
import { wholeLabels } from '../../../shared/lw-axis.ts';
import { API, STOCKS } from '../env.ts';
import { S } from '../state.ts';
import type { PageResult } from '../api/adapt.ts';
import { bars, DAYS, TT, ttH } from './svg.ts';
import { bindTips } from './index.ts';
import { chartTime } from '../../../shared/bar-time.ts';
import { legendHtml, wireLegend, type LegendItem } from '../../../shared/legend.ts';
import '../../../shared/legend.css';

/* benchmark series: one function for the primary benchmark and the comparison lines */
export const primaryBench = () => S.mode==='single' ? (S.bench==='ihsg' ? 'IHSG' : S.ticker) : 'IHSG';
/** markup (legends, the hover legend, tooltips): the ticker escaped */
export const primaryBenchLabel = () => S.mode==='single' && S.bench!=='ihsg' ? 'Buy & hold '+esc(S.ticker) : 'IHSG';

/** the published closes of the comparison tickers on the result's days (loaded once per result) */
export const ensureCmp = async (R: PageResult, keys: string[]) => {
  await Promise.all(keys.filter(k => !R.cmp.has(k)).map(async k => { R.cmp.set(k, await API.closes(k, R.days, R.raw.meta.timeframe)) }));
};

/** the primary benchmark's name as text (the legend escapes it itself) */
const primaryBenchText = () => S.mode==='single' && S.bench!=='ihsg' ? 'Buy & hold '+S.ticker : 'IHSG';
/* EXEC-UI-CONSISTENCY decision 10 (the user 2026-12-12: "10 OK"): the legends sit above their charts and a click on an item
   hides or shows its series (shared/legend.ts); only that chart is drawn again. Kept while the page is open. */
const eqHidden = new Set<string>(), annHidden = new Set<string>();
const lgItems = (items: Omit<LegendItem, 'on'>[], hid: Set<string>): LegendItem[] => items.map(i => ({ ...i, on:!hid.has(i.key) }));
let eqc: L.IChartApi | null = null;
export const getEqc = () => eqc;
/* a line point; a day without a value (before the ticker's first bar) is left empty */
const pt = (time: L.Time, value: number) => isFinite(value) ? {time, value} : {time};
/* a result bar's time on the chart (EXEC-MULTI-TIMEFRAME F4c: an intraday key on the exchange's clock, shared/bar-time.ts) */
const T = (i: number) => chartTime(DAYS[i]) as L.Time;
export const tabOverview = (el: HTMLElement) => {
  S.cmp = S.cmp.filter(k => k!==primaryBench());   // a comparison line never duplicates the primary benchmark
  const R = S.result, st = R.st, ts = R.ts;
  const good = [st.sharpe>1, ts.pf>1.3, st.cagr>R.bst.cagr, R.ds.dsr>.9, (R.oos?R.oos.sharpe>0.5:true)];
  const score = good.filter(Boolean).length, tone = score>=4?'pos':score>=2?'warn':'neg';
  void tone;
  el.innerHTML = `
    <div class="panel" style="padding:0;overflow:hidden"><div style="display:flex;align-items:center;gap:14px;padding:10px 14px;border-bottom:1px solid var(--border)"><h4 style="margin:0">Equity vs benchmark</h4><div id="eqLg">${legendHtml(lgItems([{key:'se', label:'Strategy', color:PAL.navy}, {key:'bm', label:primaryBenchText(), color:PAL.bm}, ...S.cmp.map((k,j)=>({key:'c'+j, label:k, color:CMP_COLORS[j], dash:true})), ...(R.oos?[{key:'oos', label:'Out-of-sample', color:'rgba(245,166,35,.35)'}]:[]), {key:'dd', label:'Drawdown (lower pane)', color:`rgba(${PAL.dnRgb},.5)`}], eqHidden), 'Equity chart series')}</div><span style="flex:1"></span><div class="cmpbox" id="cmpBox"></div></div><div style="position:relative"><div class="eqleg" id="eqLeg"></div><div id="eqChart"></div></div></div>
    <div class="grid2" style="margin-top:16px"><div class="panel"><h4>Monthly returns</h4><div class="sub">Strategy return per month (%), with the yearly total</div><div id="heat"></div></div>
    <div class="panel"><h4>Annual returns</h4><div class="sub">Strategy vs benchmark per calendar year</div><div id="annLg">${legendHtml(lgItems([{key:'v', label:'Strategy', color:PAL.navy}, {key:'b', label:primaryBenchText(), color:'#c4c4c4'}, ...S.cmp.map((k,j)=>({key:'c'+j, label:k, color:CMP_COLORS[j]}))], annHidden), 'Annual returns series')}</div><div id="annual"></div></div></div>`;
  // comparison benchmarks (up to 2): drawn next to the primary benchmark; KPIs stay against the primary benchmark
  const cmpSeries = S.cmp.map(k => { const c = R.cmp.get(k) || [], c0 = c[R.eq[0][0]]; return R.eq.map(([i]) => c[i]==null||c0==null ? NaN : c[i]/c0*R.cap0) });
  const opts = [...STOCKS(), 'IHSG'].filter(k => k!==primaryBench() && !S.cmp.includes(k));
  $('cmpBox').innerHTML = S.cmp.map((k,j)=>`<span class="cmpchip"><i style="background:${CMP_COLORS[j]}"></i>${esc(k)}<button data-cdel="${esc(k)}" title="Remove ${esc(k)}">${ico('<path d="M6 6l12 12M18 6 6 18"/>')}</button></span>`).join('')
    + (S.cmp.length<2 ? `<select class="sel cmpadd" id="cmpAdd" title="Compare with up to 2 more tickers"><option value="">+ Compare with…</option>${opts.map(k=>`<option value="${esc(k)}">${esc(k)}</option>`).join('')}</select>` : `<span class="cmpmax">Max 2</span>`);
  const reTab = () => { if(S.result!==R || S.tab!=='overview') return; tabOverview(el); bindTips() };
  const ca = $('cmpAdd'); if(ca) ca.onchange = () => { if(ca.value){ S.cmp.push(ca.value); ensureCmp(R, S.cmp).then(reTab, e => { toastError(e.message); S.cmp = S.cmp.filter(k => R.cmp.has(k)); reTab() }) } };
  $('cmpBox').querySelectorAll('[data-cdel]').forEach((b: HTMLElement) => b.onclick = () => { S.cmp = S.cmp.filter(k=>k!==b.dataset.cdel); reTab() });
  // equity chart
  if(eqc){ eqc.remove(); eqc = null }
  eqc = L.createChart($('eqChart'), wholeLabels({autoSize:true, localization:{locale:'en-US'}, layout:{background:{type:L.ColorType.Solid,color:css('--surface')}, textColor:css('--text-3'), fontFamily:'Inter, "Segoe UI", system-ui, sans-serif', attributionLogo:false, panes:{separatorColor:css('--border')}}, grid:{vertLines:{visible:false},horzLines:{color:css('--border')+'80'}}, rightPriceScale:{borderColor:css('--border')}, timeScale:{borderColor:css('--border'), timeVisible:!!R.raw.meta.timeframe}}));
  // the out-of-sample band: one stepped area on a hidden 0-1 scale (0 before the cut, 1 from it), a solid fill at any
  // bar width; one histogram column per bar left gaps once a bar was wider than about a pixel (ERRORS M630, UD181 A)
  const ser = new Map<string, L.ISeriesApi<any>>();
  if(R.oos){ const sh = eqc.addSeries(L.AreaSeries, {visible:!eqHidden.has('oos'), lineType:L.LineType.WithSteps, lineVisible:false, lineColor:'rgba(245,166,35,0)', topColor:'rgba(245,166,35,.07)', bottomColor:'rgba(245,166,35,.07)', crosshairMarkerVisible:false, priceScaleId:'shade', priceLineVisible:false, lastValueVisible:false}); eqc.priceScale('shade').applyOptions({visible:false, scaleMargins:{top:0,bottom:0}}); sh.setData(R.eq.map(([i],k)=>({time:T(i), value:k>=R.cut?1:0}))); ser.set('oos', sh) }
  const bm = eqc.addSeries(L.LineSeries, {visible:!eqHidden.has('bm'), color:PAL.bm, lineWidth:1.5 as L.LineWidth, priceLineVisible:false, priceFormat:{type:'custom', formatter:(v: number)=>rp(v)}});
  bm.setData(R.eq.map(([i],k)=>({time:T(i), value:R.bench[k]}))); ser.set('bm', bm);
  cmpSeries.forEach((cs,j) => { const ln = eqc.addSeries(L.LineSeries, {visible:!eqHidden.has('c'+j), color:CMP_COLORS[j], lineWidth:1.5 as L.LineWidth, lineStyle:2, priceLineVisible:false, priceFormat:{type:'custom', formatter:(v: number)=>rp(v)}}); ln.setData(R.eq.map(([i],k)=>pt(T(i), cs[k]))); ser.set('c'+j, ln) });
  const se = eqc.addSeries(L.AreaSeries, {visible:!eqHidden.has('se'), lineColor:PAL.navy, topColor:`rgba(${PAL.navyRgb},.16)`, bottomColor:`rgba(${PAL.navyRgb},0)`, lineWidth:2, priceLineVisible:false, priceFormat:{type:'custom', formatter:(v: number)=>rp(v)}});
  se.setData(R.eq.map(([i,v])=>({time:T(i), value:v}))); ser.set('se', se);
  const dd = eqc.addSeries(L.AreaSeries, {visible:!eqHidden.has('dd'), lineColor:PAL.dn, topColor:`rgba(${PAL.dnRgb},0)`, bottomColor:`rgba(${PAL.dnRgb},.30)`, lineWidth:1, priceLineVisible:false, invertFilledArea:true, priceFormat:{type:'custom', formatter:(v: number)=>num(v*100,1)+'%'}}, 1);
  dd.setData(R.eq.map(([i],k)=>({time:T(i), value:R.st.dd[k]}))); ser.set('dd', dd);
  wireLegend($('eqLg'), (k, on) => { if(on) eqHidden.delete(k); else eqHidden.add(k); ser.get(k)?.applyOptions({visible:on}) });
  eqc.panes()[1].setHeight(90); eqc.timeScale().fitContent();
  // hover legend: what the equity curve is for = how the strategy stands vs the benchmark on any date
  const kOf = new Map<unknown, number>(R.eq.map(([i],k) => [T(i), k]));
  const eqLeg = (k: number) => { const v = R.vals[k], b = R.bench[k], sr = v/R.cap0-1, br = b/R.cap0-1;
    $('eqLeg').innerHTML = `<b>${esc(fmtD(DAYS[R.eq[k][0]]))}</b>${R.oos && k>=R.cut ? '<span class="pill warn">Out-of-sample</span>' : ''}<span>Strategy <b>${rp(v)}</b> <em class="${cls(sr)}">${pctf(sr)}</em></span><span>${primaryBenchLabel()} <b>${rp(b)}</b> <em class="${cls(br)}">${pctf(br)}</em></span>${cmpSeries.map((ser,j)=>{ const r = ser[k]/R.cap0-1; return `<span><i class="lgd" style="background:${CMP_COLORS[j]}"></i>${esc(S.cmp[j])} <em class="${cls(r)}">${pctf(r)}</em></span>` }).join('')}<span>Excess <b class="${cls(sr-br)}">${(sr-br>=0?'+':'')+num((sr-br)*100,1)} pp</b></span><span>Drawdown <b class="down">${pctf(R.st.dd[k],1)}</b></span>` };
  eqLeg(R.eq.length-1);
  eqc.subscribeCrosshairMove(p => { const k = p.time ? kOf.get(p.time) : undefined; eqLeg(k==null ? R.eq.length-1 : k) });
  // monthly heatmap
  const m: Record<string, { s: number; e: number; bs: number; be: number }> = {}; R.eq.forEach(([i,v],k) => { const ym = DAYS[i].slice(0,7); const o = (m[ym] ||= {s:k?R.eq[k-1][1]:v, e:v, bs:k?R.bench[k-1]:R.bench[0], be:R.bench[k]}); o.e = v; o.be = R.bench[k] });
  const years = [...new Set(Object.keys(m).map(k=>k.slice(0,4)))];
  const col = (v: number) => v==null?'transparent':v>=0?`rgba(${PAL.upRgb},${Math.min(.85,.12+v*6)})`:`rgba(${PAL.dnRgb},${Math.min(.85,.12-v*6)})`;
  $('heat').innerHTML = `<table class="heat"><tr><th></th>${['J','F','M','A','M','J','J','A','S','O','N','D'].map(x=>`<th>${x}</th>`).join('')}<th>Year</th></tr>${years.map(y=>{ let yr=1; const ms: [string, number][]=[]; const cells = Array.from({length:12},(_,k)=>{ const e = m[`${y}-${String(k+1).padStart(2,'0')}`]; if(!e) return '<td></td>'; const r = e.e/e.s-1, br = e.be/e.bs-1; yr *= 1+r; ms.push([MONTHS[k], r]); return `<td style="background:${col(r)}" ${TT(ttH(`${MONTHS[k]} ${esc(y)}`, [['Strategy', pctf(r,2), cls(r)], ['Benchmark', pctf(br,2), cls(br)], ['Excess', (r-br>=0?'+':'')+num((r-br)*100,1)+' pp', cls(r-br)], ['Year to date', pctf(yr-1,1), cls(yr-1)]]))}>${num(r*100,1)}</td>` }).join('');
    const ys = Object.keys(m).filter(k=>k.startsWith(y)), b0 = m[ys[0]].bs, b1 = m[ys.at(-1)].be, by = b1/b0-1, best = ms.reduce((a,b)=>b[1]>a[1]?b:a, ms[0]), worst = ms.reduce((a,b)=>b[1]<a[1]?b:a, ms[0]), up = ms.filter(x=>x[1]>0).length;
    return `<tr><td class="y">${esc(y)}</td>${cells}<td class="tot ${cls(yr-1)}" ${TT(ttH(`${esc(y)} total`, [['Strategy', pctf(yr-1,1), cls(yr-1)], ['Benchmark', pctf(by,1), cls(by)], ['Excess', (yr-1-by>=0?'+':'')+num((yr-1-by)*100,1)+' pp', cls(yr-1-by)], ['Best month', `${best[0]} ${pctf(best[1],1)}`, 'up'], ['Worst month', `${worst[0]} ${pctf(worst[1],1)}`, 'down'], ['Positive months', `${up} of ${ms.length}`]]))}>${num(Math.round((yr-1)*1000)/10,1)}</td></tr>` }).join('')}</table>`;
  const ann = years.map(y => { const ks = R.eq.map((e,k)=>[e,k] as [[number, number], number]).filter(([e])=>DAYS[e[0]].startsWith(y)); const a = ks[0][1], b = ks.at(-1)[1]; const s0 = a? R.vals[a-1] : R.vals[0], b0 = a? R.bench[a-1] : R.bench[0]; let pk = s0, mdd = 0; for(let k=a;k<=b;k++){ pk = Math.max(pk, R.vals[k]); mdd = Math.min(mdd, R.vals[k]/pk-1) }
    const v = R.vals[b]/s0-1, bb = R.bench[b]/b0-1, tr = R.trades.filter(t=>DAYS[t.xi].startsWith(y));
    const cx = cmpSeries.map(ser => ser[b]/(a? ser[a-1] : ser[0])-1);
    return {l:y.slice(2), v, b:bb, c0:cx[0], c1:cx[1], tt:ttH(esc(y), [['Strategy', pctf(v,1), cls(v)], [primaryBenchLabel(), pctf(bb,1), cls(bb)], ...cx.map((r,j)=>[esc(S.cmp[j]), pctf(r,1), cls(r)] as [string, string, string]), ['Excess', (v-bb>=0?'+':'')+num((v-bb)*100,1)+' pp', cls(v-bb)], ['Max drawdown in year', pctf(mdd,1), 'down'], ['Trades closed', tr.length], ['Win rate', tr.length?pctfu(tr.filter(t=>t.ret>0).length/tr.length,0):'—']])} });
  const annual = () => { const all: [string, string][] = [['v',PAL.navy],['b','#c4c4c4'], ...S.cmp.map((k,j)=>['c'+j, CMP_COLORS[j]] as [string, string])];
    $('annual').innerHTML = bars(ann, {series:all.filter(([k]) => !annHidden.has(k))}) };
  annual();
  wireLegend($('annLg'), (k, on) => { if(on) annHidden.delete(k); else annHidden.add(k); annual() });
};
