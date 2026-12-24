/* ---- Returns & distribution (backtest.html section 11) ---- */
import { esc, fmtD, keyText, PAL, pctf, pctfu } from '../format.ts';
import { cls, int, num, rp } from '../../../shared/fmt.ts';
import { S } from '../state.ts';
import { DAYS, histogram, labelsFor, lineChart, bars, mean, quant, sd, skew, ttH } from './svg.ts';

export const tabReturns = (el: HTMLElement) => {
  const R = S.result, T = R.trades, tr = T.map(t=>t.ret), ts = R.ts, st = R.st;
  // EXEC-MULTI-TIMEFRAME F4c (CONTRACT.md 14.5): an intraday result's statistics are per bar, annualised with its bars a
  // year; the rolling Sharpe's window is half of them (the daily 126), and the weekday table takes one value per session
  const tf = R.raw.meta.timeframe, bpy = R.raw.meta.bars_per_year, intra = !!tf && !!bpy, u = intra ? 'bars' : 'days';
  // the last bar of each session (a daily result: every bar), so a weekday's value is the session's whole return
  const sessionEnd = (k: number) => !intra || k === R.eq.length - 1 || DAYS[R.eq[k+1][0]].slice(0,10) !== DAYS[R.eq[k][0]].slice(0,10);
  const ends = R.eq.map((_,k) => k).filter(sessionEnd);
  const dow = [1,2,3,4,5].map(d => { const rr: number[] = []; if(!intra) R.eq.forEach(([i],k) => { if(k && new Date(DAYS[i]).getUTCDay()===d) rr.push(R.vals[k]/R.vals[k-1]-1) });
    else ends.forEach((k,j) => { if(j && new Date(DAYS[R.eq[k][0]].slice(0,10)).getUTCDay()===d) rr.push(R.vals[k]/R.vals[ends[j-1]]-1) }); const l = ['Monday','Tuesday','Wednesday','Thursday','Friday'][d-1], mu = mean(rr);
    return {l:l.slice(0,3), v:mu, tt:ttH(l, [['Average return', pctf(mu,3), cls(mu)], ['Median', pctf(quant(rr,.5),3)], ['Positive days', pctfu(rr.filter(x=>x>0).length/(rr.length||1),0)], ['Days counted', rr.length], ['Best / worst', `${pctf(Math.max(...rr),1)} / ${pctf(Math.min(...rr),1)}`]], 'Small differences between weekdays are usually noise.')} });
  const roll: number[] = []; const W = intra ? Math.round(bpy!/2) : 126, A = intra ? bpy! : 252; for(let k=0;k<st.r.length;k++){ if(k<W){ roll.push(NaN); continue } const s = st.r.slice(k-W,k); roll.push(sd(s)?mean(s)/sd(s)*Math.sqrt(A):0) }
  // the days without a result would be one bar over all others: the chart leaves them out and says so; the figures under it read every day
  const flat = st.r.filter(x => x === 0).length;
  el.innerHTML = `<div class="grid2"><div class="panel"><h4>Return per trade</h4><div class="sub">${T.length} trades after costs · green = win, red = loss</div>${histogram(tr,{unit:'Trades', marks:[[0,'0','var(--text-3)'],[mean(tr),'mean',PAL.navy],[quant(tr,.5),'median','#7928ca']], tip:(a,b,c,x)=>{ const inb = T.filter(t=>t.ret>=a&&t.ret<b), pnl = inb.reduce((s,t)=>s+t.pnl,0); return ttH(x.range, [['Trades', c], ['Share of trades', pctfu(c/x.tot,1)], ['At or below this bin', pctfu(x.cum/x.tot,0)], ['P&L of these trades', rp(pnl), cls(pnl)], ['Avg days held', inb.length?num(mean(inb.map(t=>t.bars)),1):'—']]) }})}
      <div class="legend"><span>Mean <b>${pctf(mean(tr),2)}</b></span><span>Median <b>${pctf(quant(tr,.5),2)}</b></span><span>Std dev <b>${pctfu(sd(tr),2)}</b></span><span>Skew <b>${T.length>3?num(skew(tr)):'—'}</b></span><span>Best <b class="up">${pctf(ts.best)}</b></span><span>Worst <b class="down">${pctf(ts.worst)}</b></span></div></div>
    <div class="panel"><h4>${intra ? `${esc(tf!)} returns` : 'Daily returns'} vs normal</h4><div class="sub">Dashed curve = normal distribution with the mean and volatility of the ${u} drawn; fat tails show up outside it${flat ? ` · ${int(flat)} flat ${u} (no money in the market or no change) of ${int(st.r.length)} left out` : ''}</div>${histogram(st.r.filter(x=>x!==0),{bins:40,normal:true,unit:intra?'Bars':'Days',fmt:v=>num(v*100,1)+'%',marks:[[st.var95,'VaR 95%',PAL.dn]]})}
      <div class="legend">${flat ? `<span>All ${int(st.r.length)} ${u}:</span>` : ''}<span>Skew <b>${num(st.skew)}</b></span><span>Kurtosis <b>${num(st.kurt)}</b></span><span>VaR 95% <b class="down">${pctf(st.var95,2)}</b></span><span>CVaR 95% <b class="down">${pctf(st.cvar95,2)}</b></span><span>Positive ${u} <b>${pctfu(st.pos,0)}</b></span></div></div></div>
    <div class="grid2" style="margin-top:16px"><div class="panel"><h4>Rolling Sharpe (6 months)</h4><div class="sub">Is the edge stable over time, or concentrated in one period?</div>${lineChart([{v:roll,c:PAL.navy}],{fmt:v=>num(v,1),labels:labelsFor(R.eq.slice(1)), xl:k=>keyText(DAYS[R.eq[k+1][0]]), tip:k => { const v = roll[k], d = esc(fmtD(DAYS[R.eq[k+1][0]])); if(!isFinite(v)) return ttH(d, [], intra ? `Not enough history yet — needs ${W} bars (half a year).` : 'Not enough history yet — needs 126 trading days.');
        const win = st.r.slice(Math.max(0,k-W),k), ret = win.reduce((p,x)=>p*(1+x),1)-1; return ttH(d, [['6-month Sharpe', num(v,2), v>=1?'up':v<0?'down':''], ['6-month return', pctf(ret,1), cls(ret)], ['Share of time above 1', pctfu(roll.filter(x=>x>=1).length/roll.filter(isFinite).length,0)]], v>=1?'Strong period for the strategy.':v<0?'Losing period — the edge was absent here.':'Weak but positive.') }})}</div>
    <div class="panel"><h4>Average return by weekday</h4><div class="sub">Mean daily strategy return${intra ? ' (one value per session)' : ''}</div>${bars(dow,{fmt:v=>num(v*100,2)+'%', series:[['v','sign']]})}</div></div>`;
};
