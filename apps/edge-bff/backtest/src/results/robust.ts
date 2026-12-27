/* ---- Robustness: Monte Carlo, expected drawdown, parameter sensitivity, overfitting checks (backtest.html section 11).
   The runs, the 25 sensitivity cells and the trial count are the server's (CONTRACT.md section 7); a cell the condition
   refuses was not run and is drawn as the reference draws a heatmap cell without a value (its monthly heatmap: an
   empty cell), outside the colour scale. The warning box and the trial count's scope are the API's words (SourceTexts). ---- */
import type { PageCell } from '../api/adapt.ts';
import { API } from '../env.ts';
import { $, esc, PAL, pctf, pctfu } from '../format.ts';
import { cls, int, num } from '../../../shared/fmt.ts';
import { S } from '../state.ts';
import { catOf } from '../reg.ts';
import { histogram, lineChart, quant, TT, ttH } from './svg.ts';
import { bindTips, TIPS } from './index.ts';
import { legendHtml, wireLegend } from '../../../shared/legend.ts';
import '../../../shared/legend.css';

/* EXEC-UI-CONSISTENCY decision 10: the Monte Carlo chart's legend above it, a click hides or shows a line or the band (only
   the chart is drawn again); kept while the page is open */
const mcHidden = new Set<string>();

export const tabRobust = (el: HTMLElement) => {
  const R = S.result, mc = R.mc, G = R.grid;
  const mcChart = () => { const b = mc.bands, labels: [number, string][] = [[0,'0'],[Math.floor(mc.n/2),String(Math.floor(mc.n/2))],[mc.n,String(mc.n)]];
    const L = ([['med',{v:b[2],c:PAL.navy,w:2}],['p5',{v:b[0],c:PAL.dn,w:1,dash:true}],['p95',{v:b[4],c:PAL.up,w:1,dash:true}]] as [string, {v:number[];c:string;w:number;dash?:boolean}][]).filter(([k]) => !mcHidden.has(k)).map(([,l]) => l);
    if (!L.length) L.push({v:b[2],c:'transparent',w:0});   // the band alone: the median's scale, undrawn
    return lineChart(L,{H:230,zero:false,fmt:v=>num((v-1)*100,0)+'%',labels,xl:k=>`${k} trade${k===1?'':'s'}`,area:mcHidden.has('band') ? null : [b[3],b[1],`rgba(${PAL.navyRgb},.12)`], tip:k => ttH(`After ${k} trade${k===1?'':'s'}`, [['95th percentile', pctf(b[4][k]-1,1), 'up'], ['75th percentile', pctf(b[3][k]-1,1)], ['Median', pctf(b[2][k]-1,1), cls(b[2][k]-1)], ['25th percentile', pctf(b[1][k]-1,1)], ['5th percentile', pctf(b[0][k]-1,1), 'down'], ['Actual order (backtest)', pctf(mc.actual[k]-1,1), cls(mc.actual[k]-1)], ['Runs below start', pctfu(mc.below[k],0), mc.below[k]>.25?'down':'']], mc.actual[k] > b[3][k] ? 'The real trade order did better than 75% of reshuffles — some luck in the sequence.' : mc.actual[k] < b[1][k] ? 'The real trade order did worse than 75% of reshuffles.' : '')}) };
  const mcHtml = mc ? `<div id="mcLg">${legendHtml([{key:'med', label:'Median', color:PAL.navy}, {key:'p5', label:'5th percentile', color:PAL.dn, dash:true}, {key:'p95', label:'95th percentile', color:PAL.up, dash:true}, {key:'band', label:'25th–75th percentile', color:`rgba(${PAL.navyRgb},.25)`}].map(i => ({ ...i, on:!mcHidden.has(i.key) })), 'Monte Carlo series')}</div><div id="mcCh">${mcChart()}</div>` : '<div class="empty">Need at least 3 trades</div>';
  // what x varies (EXEC-SENSITIVITY-FLAGS): the condition's value; a yes/no condition's setting, by its registry label;
  // nothing (a yes/no condition without a numeric setting: one column, the run's own)
  const xName = G ? esc(catOf(G.cond).label) : '', xOf = !G ? '' : G.x === 'setting' ? `${xName} ${esc(G.xLabel || 'setting')}` : xName;
  const xWhat = G && G.x === 'setting' ? xOf : `${xName} value`;
  const heat = G ? (() => { const m = S.heatMetric, val = (c: PageCell) => c[m]===Infinity?3:c[m], vals = G.cells.flat().filter(c => c).map(val).filter(isFinite), lo = Math.min(...vals), hi = Math.max(...vals);
    const col = (v: number) => { const t = (v-lo)/((hi-lo)||1), d = (t-.5)*2; return d>=0 ? `rgba(${PAL.upRgb},${(.08+d*.72).toFixed(2)})` : `rgba(${PAL.dnRgb},${(.08-d*.72).toFixed(2)})` };
    const f = (v: number) => m==='cagr'||m==='mdd'? pctf(v,1) : v===Infinity?'∞':num(v);
    const head = G.x === 'none' ? `${G.yk.lbl} ↓ · ${xName}: no numeric setting to vary` : `${G.yk.lbl} ↓ · ${xWhat} →`;
    const cellTitle = (j: number, y: number) => `${G.x === 'none' ? '' : `${xOf} ${esc(G.xs[j])} · `}${G.yk.lbl} ${num(y, y%1?1:0)}`;
    return `<div class="seg" id="hm" style="margin-bottom:8px">${[['sharpe','Sharpe'],['cagr','CAGR'],['pf','Profit factor'],['mdd','Max DD']].map(([k,l])=>`<button class="${m===k?'on':''}" data-m="${k}">${l}</button>`).join('')}</div>
      <table class="heat"><tr><th style="text-align:left;font-size:11px">${head}</th>${G.x === 'none' ? '<th>As run</th>' : G.xs.map(x=>`<th>${esc(x)}</th>`).join('')}</tr>${G.ys.map((y,i)=>`<tr><td class="y">${num(y, y%1?1:0)}${G.yk.u}</td>${G.cells[i].map((c,j)=>!c ? '<td></td>' : `<td style="background:${col(val(c))};${G.xs[j]===G.cond.val&&y===S.exit[G.yk.k]?'outline:2px solid var(--text)':''}" ${TT(ttH(cellTitle(j, y), [['Sharpe', num(c.sharpe), c.sharpe>=1?'up':c.sharpe<0?'down':''], ['CAGR', pctf(c.cagr,1), cls(c.cagr)], ['Profit factor', c.pf===Infinity?'∞':num(c.pf)], ['Max drawdown', pctf(c.mdd,1), 'down'], ['Trades', c.n]], G.xs[j]===G.cond.val&&y===S.exit[G.yk.k] ? 'Your current settings.' : ''))}>${f(c[m])}</td>`).join('')}</tr>`).join('')}</table>
      <div class="note">Outlined cell = your current settings. A good strategy sits on a broad “plateau” of similar colours, not a single bright cell.</div>` })() : '<div class="empty">Add a condition with a numeric value to see sensitivity</div>';
  // the grid's own size and axes: 25 cells (5 for a yes/no condition without a numeric setting)
  const gridSub = !G || G.x === 'value' ? '25 extra backtests: the first numeric condition × the active stop setting'
    : G.x === 'setting' ? `${G.cells.length * G.xs.length} extra backtests: ${xWhat} (a yes/no condition varies its setting) × the active stop setting`
    : `${G.cells.length} extra backtests: the active stop setting only (${xName} is yes/no and has no numeric setting)`;
  const fin = mc ? mc.fin : [], mdd = mc ? mc.mdds : [];
  el.innerHTML = `<div class="grid2"><div class="panel"><h4>Monte Carlo — 1,000 reshuffled trade sequences</h4><div class="sub">Same trades, random order with replacement. Shaded = 25th–75th percentile, dashed = 5th / 95th</div>${mcHtml}
      ${mc?`<div class="legend"><span>Median outcome <b>${pctf(quant(fin,.5))}</b></span><span>5th percentile <b class="down">${pctf(quant(fin,.05))}</b></span><span>95th percentile <b class="up">${pctf(quant(fin,.95))}</b></span><span>Chance of loss <b>${pctfu(fin.filter(x=>x<0).length/fin.length,0)}</b></span></div>`:''}</div>
    <div class="panel"><h4>Max drawdown you should expect</h4><div class="sub">Distribution of the worst drawdown across the Monte Carlo runs — plan for the 95th percentile, not the backtest’s single number</div>${mc?histogram(mdd,{bins:30,unit:'Runs',fmt:v=>num(v*100,0)+'%',marks:[[R.st.mdd,'backtest',PAL.navy],[quant(mdd,.05),'95% worst',PAL.dn]], tip:(a,b,c,x)=>ttH(`Max drawdown ${x.range}`, [['Runs', c], ['Share of runs', pctfu(c/x.tot,1)], ['Runs this deep or deeper', pctfu(x.cum/x.tot,0), 'down'], ['Backtest max DD', pctf(R.st.mdd,1)]], R.st.mdd>=a && R.st.mdd<b ? 'The backtest’s own drawdown falls in this bin.' : '')}):'<div class="empty">—</div>'}
      ${mc?`<div class="legend"><span>Backtest max DD <b>${pctf(R.st.mdd)}</b></span><span>Median MC max DD <b>${pctf(quant(mdd,.5))}</b></span><span>95% worst <b class="down">${pctf(quant(mdd,.05))}</b></span></div>`:''}</div></div>
  <div class="grid2" style="margin-top:16px"><div class="panel"><h4>Parameter sensitivity</h4><div class="sub">${gridSub}</div>${heat}</div>
    <div class="panel"><h4>Is the edge real? (overfitting checks)</h4><div class="sub">The more variants you try, the higher the Sharpe you get by luck alone</div>
      <table class="mt"><tbody><tr><td data-tip="${esc(TIPS['PSR'])}">Probabilistic Sharpe (vs 0)</td><td><b>${pctfu(R.st.psr(0),1)}</b></td></tr><tr><td>Variants tried ${R.ds.owner ? `across your strategies, last ${R.ds.owner} days` : esc(API.texts.trials)}</td><td><b>${int(R.ds.trials)}</b></td></tr><tr><td>Sharpe expected from luck</td><td><b>${num(R.ds.sr0)}</b></td></tr><tr><td data-tip="${esc(TIPS['Deflated Sharpe'])}">Deflated Sharpe ratio</td><td><b class="${R.ds.dsr>.95?'up':R.ds.dsr>.8?'':'down'}">${pctfu(R.ds.dsr,1)}</b></td></tr>
      ${R.oos?`<tr><td>Sharpe in-sample → out-of-sample</td><td><b>${num(R.ins.sharpe)} → <span class="${R.oos.sharpe>=R.ins.sharpe*.5?'up':'down'}">${num(R.oos.sharpe)}</span></b></td></tr><tr><td>Win rate in-sample → out-of-sample</td><td><b>${R.tsIn.n ? pctfu(R.tsIn.wr,0) : '—'} → ${R.tsOut.n ? pctfu(R.tsOut.wr,0) : '—'}</b></td></tr>`:''}</tbody></table>
      <div class="gauge"><i style="left:${num(R.ds.dsr*100,0)}%"></i></div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-3)"><span>Likely luck</span><span>95% = significant</span></div>
      <div class="warnbox">${esc(API.texts.robustnessWarning(R.raw))}</div></div></div>`;
  const lg = $('mcLg'); if (lg && mc) wireLegend(lg, (k, on) => { if (on) mcHidden.delete(k); else mcHidden.add(k); $('mcCh').innerHTML = mcChart() });
  const hm = $('hm'); if(hm) hm.onclick = (e: MouseEvent) => { const b = (e.target as HTMLElement).closest('[data-m]') as HTMLElement; if(!b) return; S.heatMetric = b.dataset.m; tabRobust(el); bindTips() };
};
