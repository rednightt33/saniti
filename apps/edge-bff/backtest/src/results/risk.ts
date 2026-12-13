/* ---- Risk & ratios table (All / IS / OOS / Benchmark) and the five deepest drawdowns (backtest.html section 11) ---- */
import { esc, keyText, pctf, pctfu } from '../format.ts';
import { num } from '../../../shared/fmt.ts';
import { S } from '../state.ts';
import type { PageResult } from '../api/adapt.ts';
import { DAYS } from './svg.ts';
import { TIPS } from './index.ts';

/* EXEC-MULTI-TIMEFRAME F4c (CONTRACT.md 14.5): an intraday result's statistics are per bar, annualised with its bars a
   year (meta.bars_per_year): its rows say bar where the daily ones say day */
const BAR_WORDS: Record<string, [string, string?]> = {
  'Best day':['Best bar'], 'Worst day':['Worst bar'], 'Positive days':['Positive bars'],
  'VaR 95% (1D)':['VaR 95% (1 bar)', 'Loss per bar exceeded on 5% of bars.'], 'CVaR 95% (1D)':['CVaR 95% (1 bar)', 'Average loss on the worst 5% of bars.'],
};
export const tabRisk = (el: HTMLElement) => {
  const R = S.result, cols: [string, any][] = [['Strategy',R.st],['In-sample',R.ins],['Out-of-sample',R.oos],['Benchmark',R.bst]];
  const tf = R.raw.meta.timeframe, bpy = R.raw.meta.bars_per_year, intra = !!tf && !!bpy;
  const name = (l: string) => intra && BAR_WORDS[l] ? BAR_WORDS[l][0] : l, tip = (l: string) => intra && BAR_WORDS[l]?.[1] ? BAR_WORDS[l][1] : TIPS[l];
  const g = (title: string, rows: [string, (s: any) => string][]) => `<tr class="grp"><td colspan="5">${title}</td></tr>` + rows.map(([l,f])=>`<tr><td ${tip(l)?`data-tip="${esc(tip(l)!)}"`:''}>${name(l)}</td>${cols.map(([,s])=>`<td>${s?f(s):'—'}</td>`).join('')}</tr>`).join('');
  el.innerHTML = `<div class="grid2" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)"><div class="panel"><h4>Risk-adjusted performance</h4><div class="sub">${intra ? `${esc(tf!)} series, annualised with ${esc(String(bpy))} bars a year` : 'Daily series, annualised with 252 trading days'} · rf = 0</div><table class="mt"><thead><tr><th></th>${cols.map(c=>`<th>${c[0]}</th>`).join('')}</tr></thead><tbody>
    ${g('Return',[['Total return',s=>pctf(s.tot)],['CAGR',s=>pctf(s.cagr)],['Best day',s=>pctf(s.best,2)],['Worst day',s=>pctf(s.worst,2)],['Positive days',s=>pctfu(s.pos,0)]])}
    ${g('Risk',[['Volatility (ann.)',s=>pctfu(s.vol)],['Max drawdown',s=>pctf(s.mdd)],['Longest drawdown',s=>s.maxDur+(intra?' bars':' days')],['Ulcer index',s=>pctfu(s.ulcer,2)],['VaR 95% (1D)',s=>pctf(s.var95,2)],['CVaR 95% (1D)',s=>pctf(s.cvar95,2)],['Skew',s=>num(s.skew)],['Kurtosis',s=>num(s.kurt)]])}
    ${g('Ratios',[['Sharpe',s=>num(s.sharpe)],['Sortino',s=>num(s.sortino)],['Calmar',s=>num(s.calmar)],['PSR',s=>pctfu(s.psr(0),0)]])}
    ${g('Versus benchmark',[['Beta',s=>s.beta==null?'—':num(s.beta)],['Alpha (ann.)',s=>s.alpha==null?'—':pctf(s.alpha)],['Correlation',s=>s.corr==null?'—':num(s.corr)]])}
    </tbody></table></div>
    <div class="panel"><h4>Drawdown periods</h4><div class="sub">Five deepest peak-to-trough declines</div>${ddTable(R, intra)}</div></div>`;
};
const ddTable = (R: PageResult, intra: boolean) => { const v = R.vals, out: { s: number; t: number; e: number | null; d: number }[] = []; let pk = 0, inDD = false, st = 0, trough = 0;
  for(let k=1;k<v.length;k++){ if(v[k]>=v[pk]){ if(inDD){ out.push({s:st, t:trough, e:k, d:v[trough]/v[st]-1}); inDD=false } pk = k } else { if(!inDD){ inDD = true; st = pk; trough = k } if(v[k]<v[trough]) trough = k } }
  if(inDD) out.push({s:st, t:trough, e:null, d:v[trough]/v[st]-1});
  out.sort((a,b)=>a.d-b.d);
  return `<table class="mt"><thead><tr><th>Peak</th><th>Trough</th><th>Recovered</th><th>Depth</th><th>${intra?'Bars':'Days'}</th></tr></thead><tbody>${out.slice(0,5).map(d=>`<tr><td>${esc(keyText(DAYS[R.eq[d.s][0]]))}</td><td>${esc(keyText(DAYS[R.eq[d.t][0]]))}</td><td>${d.e!=null?esc(keyText(DAYS[R.eq[d.e][0]])):'<span class="pill warn">Not yet</span>'}</td><td class="down">${pctf(d.d)}</td><td>${(d.e??R.eq.length-1)-d.s}</td></tr>`).join('')}</tbody></table>` };
