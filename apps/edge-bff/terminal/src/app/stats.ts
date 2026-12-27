/* LEFT PANEL — Statistics (visible-range, collapsible, accordion), reference lines 1400-1655. */
import { holdView, nextFrameOnce } from './firstView';
import { dayWords, monthReturns, monthsApart, periodsPerYear, UNIT } from '../data/timeframe';
import type { Ctx } from './context';
import { $, avgOf, cls, empty, foldedAtStart, median, minus, pct, row, spin, store } from './context';
import { askLocked, LockedData, lockMark, lockWord, type LockedItem } from './locked';
import { dateFormat } from '../data/intlCache';

export function initStats(ctx: Ctx) {
  const { chart, dates, closes, volume, N, SYMBOL } = ctx;
  const ws = ctx.ws = $('workspace');
  const LEFT_MIN = 240, LEFT_MAX = 560;
  let leftW = parseInt(store.get('ml.stats.w') as string,10) || 0;           // 0 = use the CSS default
  const clampW = (w: number) => Math.max(LEFT_MIN, Math.min(LEFT_MAX, Math.round((ws.clientWidth||1400)*.45), w));
  const applyLeftW = () => {
    if(leftW && !ws.classList.contains('left-collapsed')) ws.style.setProperty('--left-w', leftW+'px');
    else ws.style.removeProperty('--left-w');
  };
  const afterLeftResize = () => { scheduleStats() };
  const setLeftCollapsed = (c: boolean) => {
    ws.classList.toggle('left-collapsed', c);
    applyLeftW();
    $('statsCollapse').setAttribute('aria-expanded', String(!c));
    $('statsExpand').setAttribute('aria-expanded', String(!c));
    store.set('ml.stats.collapsed', c?'1':'0');
    if(!c) scheduleStats();
    tellEdge();
  };
  $('statsCollapse').onclick = () => setLeftCollapsed(true);
  $('statsExpand').onclick = () => setLeftCollapsed(false);
  /* UD491 B (the user 2026-12-19: "B Terminal punya tombol Statistics kecil sendiri di sisi kiri"): inside EDGE the Terminal's
     folded rail is dropped and EDGE's menu (which holds its Statistics button) hides on the Terminal (RF30), so the Terminal
     shows its own small opener at its left, above the drawing tools (index.html #statsOpen, shown with html.edge-rail only).
     It works the panel's own buttons (a lock or Full screen's hold sees the same click) and shows the panel's state, read from
     the workspace's class whoever set it (this panel, the fold in main.ts drawRights); EDGE's button follows
     through tellEdge as for any change */
  function showOpener(open: boolean) {
    const opener = document.getElementById('statsOpen');
    if(!opener) return;
    opener.setAttribute('aria-expanded', String(open)); opener.classList.toggle('active', open);
    const t = open ? 'Close Statistics' : 'Open Statistics'; opener.title = t; opener.setAttribute('aria-label', t);
  }
  { const opener = document.getElementById('statsOpen');
    if(opener) {
      opener.onclick = () => (ws.classList.contains('left-collapsed') ? $('statsExpand') : $('statsCollapse')).click();
      const sync = () => showOpener(!ws.classList.contains('left-collapsed'));
      new MutationObserver(sync).observe(ws, { attributes:true, attributeFilter:['class'] });    // this life's (app/life.ts disconnects it)
      sync();
    } }
  /* EXEC-NAV-LEFT (user 2026-11-09: "kalau diterminal dia ada statistics bisa buat seperti terlampir"): inside EDGE the
     Statistics button sits in EDGE's left menu. EDGE (the same origin) says so with {source:'edge', type:'rail'}; the
     Terminal then drops its own folded rail, opens or closes the panel when EDGE asks ({type:'stats', open}) and tells
     EDGE each change, so both show the same state. Outside EDGE nothing changes. */
  const parentWin = window.parent !== window ? window.parent : null;
  function tellEdge() { if(parentWin && document.documentElement.classList.contains('edge-rail')) parentWin.postMessage({ source:'terminal', type:'stats', open:!ws.classList.contains('left-collapsed') }, location.origin) }
  tellEdge();                                                // the panel's state as soon as the Terminal can act on it
  if(parentWin) addEventListener('message', (e: MessageEvent) => {
    if(e.origin !== location.origin || e.source !== parentWin || e.data?.source !== 'edge') return;
    if(e.data.type === 'rail') { document.documentElement.classList.add('edge-rail'); tellEdge() }
    if(e.data.type === 'stats') setLeftCollapsed(!e.data.open);
  });

  {
    const rz = $('statsResize'), side = $('statsPanel');
    const setW = (w: number) => { leftW = clampW(w); applyLeftW(); afterLeftResize() };
    rz.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault(); rz.setPointerCapture(e.pointerId);
      const x0 = e.clientX, w0 = side.getBoundingClientRect().width;
      ws.classList.add('resizing'); rz.classList.add('active');
      const mv = (ev: PointerEvent) => setW(w0 + ev.clientX - x0);
      const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); rz.removeEventListener('pointercancel', up);
        ws.classList.remove('resizing'); rz.classList.remove('active'); store.set('ml.stats.w', String(leftW)) };
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up); rz.addEventListener('pointercancel', up);
    });
    rz.addEventListener('dblclick', () => { leftW = 0; applyLeftW(); store.set('ml.stats.w','0'); afterLeftResize() });
    rz.addEventListener('keydown', (e: KeyboardEvent) => {
      const cur = side.getBoundingClientRect().width;
      if(e.key==='ArrowLeft'){ setW(cur-16); e.preventDefault() } else if(e.key==='ArrowRight'){ setW(cur+16); e.preventDefault() }
      else if(e.key==='Home'){ setW(LEFT_MIN); e.preventDefault() } else if(e.key==='End'){ setW(LEFT_MAX); e.preventDefault() }
      store.set('ml.stats.w', String(leftW));
    });
  }

  /* ---- hover tip shared by every statistic ---- */
  const stTip = document.createElement('div'); stTip.className = 'st-tip'; stTip.hidden = true; document.body.appendChild(stTip);
  const hideStTip = ctx.hideStTip = () => { stTip.hidden = true };
  const showStTip = ctx.showStTip = (x, y, html) => {
    stTip.innerHTML = html; stTip.hidden = false;
    const w = stTip.offsetWidth, h = stTip.offsetHeight;
    let l = x + 14, t = y + 14;
    if(l + w > innerWidth - 8) l = x - w - 14;
    if(t + h > innerHeight - 8) t = y - h - 14;
    stTip.style.left = Math.max(8,l)+'px'; stTip.style.top = Math.max(8,t)+'px';
  };
  const tipHtml = ctx.tipHtml = s => { const [a,...r] = s.split('|'); return `<b>${a}</b>${r.length?' '+r.join(' '):''}` };
  $('statsPanel').addEventListener('pointermove', (e: any) => {
    if(e.target.closest('.lc-plot')) return;                       // line charts drive their own tip
    const t = e.target.closest('[data-tip]');
    t ? showStTip(e.clientX, e.clientY, tipHtml(t.dataset.tip)) : hideStTip();
  });
  $('statsPanel').addEventListener('pointerleave', hideStTip);
  $('leftScroll').addEventListener('scroll', hideStTip, {passive:true});

  let secState: Record<string, boolean> = {};
  try{ secState = JSON.parse(store.get('ml.stats.sections') || '{}') || {} }catch(e){}
  document.querySelectorAll<HTMLElement>('.st').forEach(sec => {
    const head = sec.querySelector('.st-head') as HTMLElement, key = sec.dataset.sec as string;
    const apply = (collapsed: boolean) => { sec.classList.toggle('collapsed', collapsed); head.setAttribute('aria-expanded', String(!collapsed)) };
    apply(!!secState[key]);
    head.onclick = () => {
      const c = !sec.classList.contains('collapsed');
      apply(c); secState[key] = c; store.set('ml.stats.sections', JSON.stringify(secState));
    };
  });

  /* ---- series derived once over the full history ---- */
  /* EXEC-TERMINAL-WM: weekly and monthly candles annualise with 52 and 12 periods and say weeks / months; the weekday
     seasonality has no meaning there and is switched off; daily (and the fixture) keep the reference's words */
  /* EXEC-CRYPTO-PAGES T2 (D7): the days of a year and of a week, and the benchmark, are the market's own (ctx.M.market, from
     its data); an IDX security keeps the exchange's 252 days, Monday to Friday and IHSG */
  const MK = ctx.M.market, NAME = MK?.label ?? SYMBOL;
  const BENCH = MK ? MK.benchmark?.label ?? '' : 'IHSG', BENCH_HEAD = MK ? MK.benchmark?.pair || BENCH : 'IHSG';
  const WEEK_DAYS = MK?.daysPerWeek ?? 5;                 // the days of a weekday table, from Monday
  const TF = ctx.M.tf || 'D', DW = dayWords(TF, WEEK_DAYS), U = { ...DW, one:UNIT[TF].one }, ONE = DW.one, PER = periodsPerYear(TF, ctx.M.intraday?.barsPerYear, MK?.daysPerYear);   // intraday: the manifest's bars per year
  if(TF === 'D' && ONE !== 'session') ([['dist', 'Daily returns'], ['vol', `20-${ONE} annualized`]] as const).forEach(([sec, text]) => { const el = document.querySelector(`#statsPanel .st[data-sec="${sec}"] .st-head small`); if(el) el.textContent = text });
  if(TF !== 'D'){
    const small = (sec: string, text: string) => { const el = document.querySelector(`#statsPanel .st[data-sec="${sec}"] .st-head small`); if(el) el.textContent = text };
    // EXEC-INTRADAY-FEATURES C3: an intraday candle is a bar of its timeframe ("20-bar annualized", "Volume / 20 bars")
    const bar = !!ctx.M.intraday, short = TF === 'W' ? 'W' : 'M', word = bar ? 'bar' : TF === 'W' ? 'week' : 'month';
    small('dist', `${word[0].toUpperCase() + word.slice(1)} returns`); small('vol', `20-${word} annualized`); small('vdist', bar ? 'Volume / 20-bar average' : `Volume / 20${short} average`);
    const wd = document.querySelector('#seasToggle [data-mode="weekday"]') as HTMLElement | null; if(wd) wd.hidden = true;
  }
  /* EXEC-FI-TERMINAL (user go 2026-11-01, Opsi A "Statistics dalam bps"): a bond's yield moves in basis points (1 bp =
     0.01 percentage point): its changes, seasonality, change from peak and volatility read in bp; a bond's price keeps
     returns in %. Relative performance vs IHSG and the volume distribution do not apply to a bond and are hidden. */
  const FI = ctx.M.fixedIncome, BPS = FI?.metric === 'yield';
  const bp = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)} bp`;
  const chg = (v: number, d = 2) => BPS ? bp(v, Math.min(d, 1)) : pct(v, d);
  if(FI) ['rel', 'vdist'].forEach(k => { const el = document.querySelector(`#statsPanel .st[data-sec="${k}"]`) as HTMLElement | null; if(el) el.hidden = true });
  /* an instrument with nothing to compare with (the benchmark of its class itself, a class without one) has no Relative
     performance; one with a benchmark names it in the section's head */
  const NO_REL = !!FI || !BENCH;
  { const rel = document.querySelector('#statsPanel .st[data-sec="rel"]') as HTMLElement | null, small = rel?.querySelector('.st-head small');
    if(rel && !FI && !BENCH) rel.hidden = true;
    if(small && MK && BENCH) small.textContent = `Benchmark · ${BENCH_HEAD}` }
  if(BPS){
    const head = (sec: string, title: string, small: string) => { const h = document.querySelector(`#statsPanel .st[data-sec="${sec}"] .st-head`); if(!h) return; (h.querySelector('span') as HTMLElement).textContent = title; (h.querySelector('small') as HTMLElement).textContent = small };
    head('dist', 'Change distribution', `${U.one[0].toUpperCase() + U.one.slice(1)} change, bp`);
    head('seas', 'Seasonality', 'Avg change, bp'); head('dd', 'Change from peak', 'From running peak, bp');
    head('vol', 'Realized volatility', `20-${U.one} annualized, bp`);
  }
  const dayRet = new Float64Array(N);                 // simple daily return (a yield: its change in percentage points)
  const logRet = new Float64Array(N);
  for(let i=1;i<N;i++){
    dayRet[i] = BPS ? closes[i]-closes[i-1] : closes[i]/closes[i-1]-1;
    logRet[i] = BPS ? closes[i]-closes[i-1] : Math.log(closes[i]/closes[i-1]);
  }
  const vol20 = new Float64Array(N).fill(NaN);        // 20-session annualized realized vol, %
  for(let i=20;i<N;i++){
    let m=0; for(let k=i-19;k<=i;k++) m+=logRet[k]; m/=20;
    let v=0; for(let k=i-19;k<=i;k++) v+=(logRet[k]-m)**2;
    vol20[i] = Math.sqrt(v/19*PER)*100;
  }
  const volRatio = new Float64Array(N).fill(NaN);     // volume / trailing 20D average
  for(let i=19;i<N;i++){ let s=0; for(let k=i-19;k<=i;k++) s+=volume[k].value; volRatio[i] = volume[i].value/(s/20); }
  /* EXEC-IDX-REDIS-PILOT tahap 1 (D-2, the user 2026-12-10: "sesuai saran"): a live change of candle `from` (app/liveBar.ts,
     closes and volume changed in place) computes the series above again from it, by the same formulas (a candle's return
     reads its previous close, a 20-candle window reads the 19 before it); IHSG, once read, is read again with its live
     bars; the panel draws once (scheduleStats, nothing while it is folded) */
  ctx.liveStats = (from: number, ihsg: boolean) => {
    for(let i=Math.max(1, from);i<N;i++){
      dayRet[i] = BPS ? closes[i]-closes[i-1] : closes[i]/closes[i-1]-1;
      logRet[i] = BPS ? closes[i]-closes[i-1] : Math.log(closes[i]/closes[i-1]);
    }
    for(let i=Math.max(20, from);i<N;i++){
      let m=0; for(let k=i-19;k<=i;k++) m+=logRet[k]; m/=20;
      let v=0; for(let k=i-19;k<=i;k++) v+=(logRet[k]-m)**2;
      vol20[i] = Math.sqrt(v/19*PER)*100;
    }
    for(let i=Math.max(19, from);i<N;i++){ let s=0; for(let k=i-19;k<=i;k++) s+=volume[k].value; volRatio[i] = volume[i].value/(s/20); }
    if(ihsg && ihsgSeries.length && ctx.M.live && !NO_REL)
      ctx.M.live.ihsg().then(sr => { if (sr.some(p => Number.isFinite(p.value))) { ihsgSeries = sr; scheduleStats() } }, () => {});
    scheduleStats();
  };
  /* live: IHSG is read the first time the open panel draws Relative performance (EXEC-TERMINAL-UI-1026 U5) */
  let ihsgSeries = ctx.M.ihsg, ihsgAsked = false, ihsgFailed = false, ihsgNone = false;
  // 3e: IHSG the principal does not hold (LockedData): its row says Locked and opens the lock box
  let ihsgLocked: LockedItem | null = null;
  $('relStats').addEventListener('click', e => { if (ihsgLocked && (e.target as Element).closest('.st-lock-btn')) askLocked(ihsgLocked) });
  const monthKey = (i: number) => dates[i].slice(0,7);

  /* ---- inline-SVG chart helpers (viewBox is fixed, so they scale with the panel) ---- */
  const SW = 272, SH = 64;
  const histogram = (vals: number[], bins: number, colorFor: (c: number) => string, fmtEdge: (v: number) => string, unit=U.many, mark?: { v: number; label: string }) => {
    // range is clipped to the 2nd–98th percentile so a few extreme sessions don't squash the shape; outliers land in the edge bins
    const sorted = [...vals].sort((x,y)=>x-y), q = (p: number) => sorted[Math.min(sorted.length-1, Math.floor(p*(sorted.length-1)))];
    let lo = q(.02), hi = q(.98);
    if(hi-lo < 1e-9){ lo = sorted[0]-.5; hi = sorted.at(-1)!+.5 }
    const clipLo = sorted[0] < lo-1e-9, clipHi = sorted.at(-1)! > hi+1e-9;
    const counts = new Array(bins).fill(0);
    vals.forEach(v => counts[Math.max(0, Math.min(bins-1, Math.floor((v-lo)/(hi-lo)*bins)))]++);
    const cmax = Math.max(...counts), bw = SW/bins;
    const bars = counts.map((c,i) => {
      const h = c/cmax*(SH-4), center = lo+(i+.5)*(hi-lo)/bins;
      return `<rect x="${(i*bw+1).toFixed(1)}" y="${(SH-h).toFixed(1)}" width="${(bw-2).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${colorFor(center)}"/>`;
    }).join('');
    const step = (hi-lo)/bins;
    const hits = counts.map((c,i) => {
      const e0 = lo+i*step, e1 = e0+step;
      const range = (i===0 && clipLo) ? `≤ ${fmtEdge(e1)}` : (i===bins-1 && clipHi) ? `≥ ${fmtEdge(e0)}` : `${fmtEdge(e0)} to ${fmtEdge(e1)}`;
      return `<rect class="hit" x="${(i*bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${SH}" data-tip="${minus(range)}|${c} ${unit} · ${(c/vals.length*100).toFixed(1)}%"/>`;
    }).join('');
    // dotted vertical marker where the latest observation sits (clamped into the clipped range)
    let line = '', tag = '';
    if(mark){
      const f = Math.min(1, Math.max(0, (mark.v-lo)/(hi-lo))), x = (f*SW).toFixed(1);
      line = `<line class="mark" x1="${x}" x2="${x}" y1="0" y2="${SH}" vector-effect="non-scaling-stroke"/>`;
      const al = f < .14 ? 'l' : f > .86 ? 'r' : 'c';
      tag = `<span class="mark-tag ${al}" style="left:${(f*100).toFixed(1)}%">${mark.label}</span>`;
    }
    return { lo, hi, clipLo, clipHi, svg:`<div class="hist"><svg class="spark" viewBox="0 0 ${SW} ${SH}" preserveAspectRatio="none" aria-hidden="true">${bars}${hits}${line}</svg>${tag}</div>` };
  };
  const polyline = (data: number[], lo: number, hi: number, color: string, {dash='',width=1.5}={}) => {
    const span = (hi-lo)||1, n = data.length-1 || 1;
    const pts = data.map((v,i)=>`${(i/n*SW).toFixed(1)},${(SH-4-(v-lo)/span*(SH-8)).toFixed(1)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="${width}" ${dash?`stroke-dasharray="${dash}"`:''} stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  };
  const areaPath = (data: number[], lo: number, hi: number, fill: string) => {
    const span = (hi-lo)||1, n = data.length-1 || 1;
    const pts = data.map((v,i)=>`${(i/n*SW).toFixed(1)},${(SH-4-(v-lo)/span*(SH-8)).toFixed(1)}`);
    return `<polygon points="0,${SH-4-(0-lo)/span*(SH-8)} ${pts.join(' ')} ${SW},${SH-4-(0-lo)/span*(SH-8)}" fill="${fill}"/>`;
  };
  const fmtDay = (i: number) => dateFormat('en-GB',{day:'2-digit',month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(dates[i].slice(0,10)+'T00:00:00Z')).replace('Sept', 'Sep');
  const fmtTick = (i: number, long: boolean) => { const d = new Date(dates[i].slice(0,10)+'T00:00:00Z');
    return long ? dateFormat('en-US',{month:'short',year:'2-digit',timeZone:'UTC'}).format(d).replace(' ', " '")
                : dateFormat('en-GB',{day:'2-digit',month:'short',timeZone:'UTC'}).format(d).replace('Sept', 'Sep') };
  const yPct = (v: number, lo: number, hi: number) => (SH-4-(v-lo)/((hi-lo)||1)*(SH-8))/SH*100;
  // c: { series:[{vals,color,dash}], idx:[session index per point], lo, hi, ticks:[...], zero?, area?, fmtY, tipFn(k) }
  const lineChart = (host: HTMLElement, c: any) => {
    const n = c.series[0].vals.length, last = n-1 || 1, long = (c.idx.at(-1)-c.idx[0]) >= 60;
    const grid = c.ticks.map((t: number) => { const y = (SH-4-(t-c.lo)/((c.hi-c.lo)||1)*(SH-8)).toFixed(1), z = c.zero!==undefined && Math.abs(t-c.zero)<1e-9;
      return `<line x1="0" x2="${SW}" y1="${y}" y2="${y}" stroke="${z?'#d4d4d4':'#f0f0f0'}" ${z?'stroke-dasharray="3 3"':''} vector-effect="non-scaling-stroke"/>` }).join('');
    const lines = c.series.map((s: any) => polyline(s.vals, c.lo, c.hi, s.color, {dash:s.dash||''})).join('');
    host.innerHTML = `<div class="lc"><div class="lc-y">${c.ticks.map((t: number)=>`<span style="top:${yPct(t,c.lo,c.hi).toFixed(1)}%">${minus(c.fmtY(t))}</span>`).join('')}</div>`
      + `<div class="lc-plot"><svg class="spark" viewBox="0 0 ${SW} ${SH}" preserveAspectRatio="none" aria-hidden="true">${grid}${c.area||''}${lines}</svg><div class="xh"></div>${c.series.map((s: any)=>`<i class="dot" style="background:${s.color}"></i>`).join('')}</div>`
      + `<div class="lc-x"><span class="l">${fmtTick(c.idx[0],long)}</span><span class="c">${fmtTick(c.idx[Math.floor(last/2)],long)}</span><span class="r">${fmtTick(c.idx[last],long)}</span></div></div>`;
    const plot = host.querySelector('.lc-plot') as HTMLElement, xh = plot.querySelector('.xh') as HTMLElement, dots = [...plot.querySelectorAll<HTMLElement>('.dot')];
    const off = () => { xh.style.display = 'none'; dots.forEach(d => d.style.display = 'none'); hideStTip() };
    plot.onpointermove = e => {
      const r = plot.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX-r.left)/r.width)), k = Math.round(f*last);
      xh.style.left = (k/last*100)+'%'; xh.style.display = 'block';
      dots.forEach((d,j) => { d.style.left = (k/last*100)+'%'; d.style.top = yPct(c.series[j].vals[k], c.lo, c.hi)+'%'; d.style.display = 'block' });
      showStTip(e.clientX, e.clientY, `<b>${fmtDay(c.idx[k])}</b> ${minus(c.tipFn(k))}`);
    };
    plot.onpointerleave = off;
  };
  const axisLabels = (lo: number, hi: number, fmt: (v: number) => string, zero?: number, clip: { lo?: boolean; hi?: boolean }={}) => {
    let mid = '';
    const pos = zero===undefined ? -1 : (zero-lo)/(hi-lo);
    if(pos > .14 && pos < .86) mid = `<span class="c" style="left:${(pos*100).toFixed(1)}%">${fmt(zero as number)}</span>`;   // skip if it would collide with an edge label
    return minus(`<span class="l">${clip.lo?'≤ ':''}${fmt(lo)}</span>${mid}<span class="r">${clip.hi?'≥ ':''}${fmt(hi)}</span>`);
  };

  /* ---- visible range ---- */
  const visRange = () => {
    const r = chart.timeScale().getVisibleLogicalRange();
    let a = 0, b = N-1;
    if(r){ a = Math.max(0, Math.ceil(r.from)); b = Math.min(N-1, Math.floor(r.to)); }
    if(b-a < 3) a = Math.max(0, b-3);
    return [a,b];
  };

  let seasMode = 'month';
  const renderSeasonality = (a: number, b: number) => {
    const el = $('seasBody');
    let rows: { k: string; v: number | null; n: number; unit: string }[] = [];
    if(seasMode === 'month'){
      // month return = last close of month / last close of previous month, using months that END inside the visible window
      const buckets: number[][] = Array.from({length:12},()=>[]);
      const D = TF === 'W' ? ctx.M.dailyClose : undefined, from = dates[a].slice(0,10), to = String(ctx.endDates[b]).slice(0,10);
      // a weekly candle spans two months: its months come from the daily closes (ERRORS M1098)
      if(D) monthReturns(D.d, D.c).forEach(m => { if(m.end >= from && m.end <= to) buckets[m.month].push(BPS ? m.to-m.from : m.to/m.from-1) });
      else {
      const byMonth = new Map<string, { first: number; last: number }>();
      for(let i=1;i<N;i++){ const k = monthKey(i); const m = byMonth.get(k) || {first:i,last:i}; m.last = i; byMonth.set(k,m) }
      byMonth.forEach(m => {
        if(m.last < a || m.last > b || m.first-1 < 0 || monthsApart(dates[m.first-1], dates[m.last]) !== 1) return;   // M1474: no return over months without a candle
        buckets[+dates[m.last].slice(5,7)-1].push(BPS ? closes[m.last]-closes[m.first-1] : closes[m.last]/closes[m.first-1]-1);
      });
      }
      const names = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
      rows = buckets.map((x,i)=>({k:names[i], v:x.length ? avgOf(x)*100 : null, n:x.length, unit:'monthly observations'}));
    } else {
      const names = ['MON','TUE','WED','THU','FRI','SAT','SUN'].slice(0, WEEK_DAYS);
      const buckets: number[][] = names.map(() => []);
      for(let i=Math.max(1,a);i<=b;i++){ const d = (new Date(dates[i].slice(0,10)+'T00:00:00Z').getUTCDay() + 6) % 7; if(d < WEEK_DAYS) buckets[d].push(dayRet[i]) }
      rows = buckets.map((x,i)=>({k:names[i], v:x.length ? avgOf(x)*100 : null, n:x.length, unit:U.many}));
    }
    const mx = Math.max(.05, ...rows.map(r=>Math.abs(r.v||0)));
    el.innerHTML = rows.map(r => {
      if(r.v === null) return `<div class="sz-row" data-tip="${r.k}|no data in range"><span class="k">${r.k}</span><div class="sz-track"></div><span class="sz-v">—</span></div>`;
      const w = Math.abs(r.v)/mx*50, left = r.v>=0 ? 50 : 50-w, c = r.v>=0 ? 'var(--up)' : 'var(--down)';
      return `<div class="sz-row" data-tip="${r.k}|avg ${chg(r.v,2)} · ${r.n} ${r.unit}"><span class="k">${r.k}</span><div class="sz-track"><div class="sz-bar" style="left:${left}%;width:${w}%;background:${c}"></div></div><span class="sz-v ${cls(r.v)}">${chg(r.v,1)}</span></div>`;
    }).join('');
  };
  $('seasToggle').onclick = (e: any) => {
    const btn = e.target.closest('button'); if(!btn) return;
    seasMode = btn.dataset.mode;
    document.querySelectorAll('#seasToggle button').forEach(x=>x.classList.toggle('active', x===btn));
    const [a,b] = visRange(); renderSeasonality(a,b);
  };

  const shortDate = (d: string) => dateFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d.slice(0,10)+'T00:00:00Z')).replace('Sept', 'Sep');
  /* ERRORS M979 (KS-01; found 2026-12-19, fixed with EXEC-CRYPTO-PAGES T2): the head's range line ("184 sessions · 09 Mar 2026 –
     10 Dec 2026") was written whatever its width and cut at the panel's default width (144 px beside the view's select). It is
     now the longest of its readings that fits the line, measured: the count with both dates; the dates; the dates with the
     year once (or the months, across years); the count. Every reading is whole, and the tooltip keeps the exact range */
  const rangeTexts = (n: number, from: string, to: string): string[] => {
    const f = shortDate(from), t = shortDate(to), count = `${n} ${U.many}`;
    const brief = from.slice(0, 4) === to.slice(0, 4) ? `${f.slice(0, -5)} – ${t}` : `${f.slice(3)} – ${t.slice(3)}`;   // "17 Apr – 24 Dec 2026" · "Apr 2025 – Dec 2026"
    return [`${count} · ${f} – ${t}`, `${f} – ${t}`, brief, count];
  };
  /* a reading's width is read from the page itself (a hidden copy of the line: its font, its tabular digits), in parts of a
     pixel: a canvas measured the digits 3 px narrower than the page draws them, and a text 0.1 px wider than its line is cut */
  let rangeParts: string[] = [], rangeProbe: HTMLElement | null = null;
  const rangeWidths = new Map<string, number>();
  const rangeWidth = (el: HTMLElement, text: string) => {
    let w = rangeWidths.get(text);
    if(w === undefined) {
      if(!rangeProbe || !rangeProbe.isConnected) { rangeProbe = el.cloneNode(false) as HTMLElement; rangeProbe.removeAttribute('id'); rangeProbe.removeAttribute('title'); rangeProbe.setAttribute('aria-hidden', 'true');
        rangeProbe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;width:auto;max-width:none;overflow:visible'; el.parentElement!.appendChild(rangeProbe) }
      rangeProbe.textContent = text; w = rangeProbe.getBoundingClientRect().width;
      if(rangeWidths.size > 200) rangeWidths.clear();
      rangeWidths.set(text, w);
    }
    return w;
  };
  const fitRange = () => {
    const el = $('statsRange'), room = el.getBoundingClientRect().width;
    if(!rangeParts.length) return;
    // a line not laid out yet (the panel folded) keeps its longest reading: it is fitted when the panel opens
    const text = !room ? rangeParts[0] : rangeParts.find(x => rangeWidth(el, x) <= room - .5) ?? rangeParts[rangeParts.length - 1];
    if(el.textContent !== text) el.textContent = text;
  };
  new ResizeObserver(() => fitRange()).observe($('statsRange').parentElement as HTMLElement);
  document.fonts?.ready.then(() => { rangeWidths.clear(); fitRange() }, () => {});       // measured again in the page's own font once it is there
  const renderStats = () => {
    if(ws.classList.contains('left-collapsed')) return;
    const [a,b] = visRange();
    // EXEC-TERMINAL-1026C C1 (user 2026-10-26: "date covered ... tanggal berapa sampai tanggal berapa"): live shows the dates
    rangeParts = ctx.M.mode === 'live' ? rangeTexts(b-a+1, dates[a], String(ctx.endDates[b])) : [`${b-a+1} ${U.many}`];
    fitRange();
    $('statsRange').title = `Visible range: ${dates[a]} → ${ctx.endDates[b]}`;

    /* 1 · Return distribution */
    const rets: number[] = []; for(let i=Math.max(1,a);i<=b;i++) rets.push(dayRet[i]*100);
    if(rets.length >= 3){
      const word = BPS ? 'change' : 'return';
      const h = histogram(rets, 10, () => 'rgba(23,52,140,.9)', v=>chg(v,2), U.many, {v:rets.at(-1)!, label:'Current'});
      $('distChart').innerHTML = h.svg;
      $('distAxis').innerHTML = axisLabels(h.lo, h.hi, v=>chg(v,1), 0, {lo:h.clipLo, hi:h.clipHi});
      $('distStats').innerHTML = row('Mean', chg(avgOf(rets)), cls(avgOf(rets)), `Average ${ONE} ${word} in the visible range`)
        + row('Median', chg(median(rets)), cls(median(rets)), `Middle ${ONE} ${word}; less affected by outliers`)
        + row(BPS ? `${U.many[0].toUpperCase() + U.many.slice(1)} up` : `Positive ${U.many}`, (rets.filter(x=>x>0).length/rets.length*100).toFixed(1)+'%', '', BPS ? `Share of ${U.many} the yield rose` : `Share of ${U.many} that closed up`)
        + row('Observations', rets.length, '', `Number of ${U.many} counted`);
    } else { $('distChart').innerHTML = ''; $('distAxis').innerHTML = ''; $('distStats').innerHTML = empty(`Not enough ${U.many} in range`) }

    /* 2 · Seasonality */
    renderSeasonality(a,b);

    /* 3 · Drawdown (from running peak, measured inside the visible window) */
    const dd: number[] = []; let peak = -Infinity;
    for(let i=a;i<=b;i++){ peak = Math.max(peak, closes[i]); dd.push(BPS ? (closes[i]-peak)*100 : (closes[i]/peak-1)*100) }
    const ddMin = Math.min(...dd, -.01);
    lineChart($('ddChart'), { series:[{vals:dd,color:'#f23645'}], idx:dd.map((_,k)=>a+k), lo:ddMin, hi:0, ticks:[0, ddMin/2, ddMin], zero:0,
      area:areaPath(dd, ddMin, 0, 'rgba(242,54,69,.14)'), fmtY:(v: number)=>v===0?(BPS?'0 bp':'0%'):BPS?v.toFixed(0)+' bp':v.toFixed(1)+'%', tipFn:(k: number)=>`${chg(dd[k])} from peak` });
    $('ddStats').innerHTML = row(BPS ? 'Current from peak' : 'Current drawdown', chg(dd.at(-1)!), cls(dd.at(-1)!), 'Latest close vs the running peak')
      + row(BPS ? 'Largest fall from peak' : 'Maximum drawdown', chg(Math.min(...dd)), 'down', 'Deepest peak-to-trough fall in the visible range') + row('Period', 'Visible range', '', `${BPS ? 'The change from peak' : 'Drawdown'} is measured inside the visible window`);

    /* 4 · Realized volatility */
    const vv: number[] = [], vi: number[] = []; for(let i=a;i<=b;i++) if(Number.isFinite(vol20[i])){ vv.push(vol20[i]); vi.push(i) }
    if(vv.length >= 3){
      const lo = Math.min(...vv), hi = Math.max(...vv), dp = hi-lo>5 ? 0 : 1;
      const u = BPS ? ' bp' : '%', vd = BPS ? 0 : 1;
      lineChart($('volChart'), { series:[{vals:vv,color:'#0070f3'}], idx:vi, lo, hi, ticks:[hi,(hi+lo)/2,lo], fmtY:(v: number)=>v.toFixed(BPS ? 0 : dp)+u, tipFn:(k: number)=>`${vv[k].toFixed(vd)}${u} annualized` });
      $('volStats').innerHTML = row('Current', vv.at(-1)!.toFixed(vd)+u, '', `Latest 20-${ONE} annualized volatility${BPS ? ' of the yield, in bp' : ''}`) + row('Median', median(vv).toFixed(vd)+u, '', 'Middle volatility reading in the visible range')
        + row('Range', `${lo.toFixed(vd)}${u}–${hi.toFixed(vd)}${u}`, '', 'Lowest to highest reading in the visible range');
    } else { $('volChart').innerHTML = ''; $('volStats').innerHTML = empty(`Not enough ${U.many} in range`) }

    /* 5 · Relative performance vs IHSG (both rebased to the first visible session); not for a bond (hidden) */
    if(NO_REL){ /* hidden */ } else if(!ihsgSeries.length){
      if(ctx.M.loadIhsg && !ihsgAsked){
        ihsgAsked = true;
        // ERRORS M565: IHSG without a close on this chart's candles is said, not drawn as NaN lines
        // the panel open from the start: its comparison is in the page's first picture (ERRORS M1080)
        holdView(ctx.M.loadIhsg().then(sr => { if (sr.some(p => Number.isFinite(p.value))) ihsgSeries = sr; else ihsgNone = true; scheduleStats() },
          e => { if (e instanceof LockedData) ihsgLocked = e.item; else ihsgFailed = true; scheduleStats() }));
      }
      $('relChart').innerHTML = '';
      $('relStats').innerHTML = ihsgLocked ? `<div class="st-row st-lock-row"><span>${BENCH} comparison</span><button class="st-lock-btn" type="button">${lockMark('st-lock')}<span>${lockWord()}</span></button></div>`
        : ihsgFailed ? empty(`${BENCH} could not be loaded`) : ihsgNone ? empty(`No ${BENCH} data for this chart`) : `<div class="st-row">${spin(`Loading ${BENCH}`)}</div>`;
    } else {
      const m0 = closes[a], i0 = ihsgSeries[a].value, mp: number[] = [], ip: number[] = [];
      for(let i=a;i<=b;i++){ mp.push((closes[i]/m0-1)*100); ip.push((ihsgSeries[i].value/i0-1)*100) }
      const rlo = Math.min(...mp,...ip), rhi = Math.max(...mp,...ip);
      const zpos = (0-rlo)/((rhi-rlo)||1), rdp = rhi-rlo>5 ? 0 : 1;
      const rticks = (zpos>.18 && zpos<.82) ? [rhi,0,rlo] : [rhi,(rhi+rlo)/2,rlo];
      lineChart($('relChart'), { series:[{vals:ip,color:'#a1a1a1',dash:'4 3'},{vals:mp,color:'#0070f3'}], idx:mp.map((_,k)=>a+k), lo:rlo, hi:rhi, ticks:rticks, zero:0,
        fmtY:(v: number)=>Number(v.toFixed(rdp))===0 ? '0%' : (v>0?'+':'')+v.toFixed(rdp)+'%', tipFn:(k: number)=>`${NAME} ${pct(mp[k],1)} · ${BENCH} ${pct(ip[k],1)} · Δ ${(mp[k]-ip[k]).toFixed(1)} pp` });
      const diff = mp.at(-1)!-ip.at(-1)!;
      $('relStats').innerHTML = `<div class="st-legend"><span><i style="border-color:#0070f3"></i>${NAME}</span><span><i style="border-color:#a1a1a1;border-top-style:dashed"></i>${BENCH}</span></div>`
        + row(NAME, pct(mp.at(-1)!,1), cls(mp.at(-1)!), `${NAME} return since the first visible ${ONE}`) + row(BENCH, pct(ip.at(-1)!,1), cls(ip.at(-1)!), `${BENCH} return since the first visible ${ONE}`)
        + row('Difference', `${diff>=0?'+':''}${diff.toFixed(1)} pp`, cls(diff), `${NAME} minus ${BENCH}, in percentage points`);
    }

    /* 6 · Volume distribution */
    const vr: number[] = []; for(let i=a;i<=b;i++) if(Number.isFinite(volRatio[i])) vr.push(volRatio[i]);
    if(vr.length >= 3){
      const h = histogram(vr, 10, () => 'rgba(0,112,243,.72)', v=>v.toFixed(2)+'×', U.many, {v:vr.at(-1)!, label:'Current'}), cur = vr.at(-1)!;
      $('vdChart').innerHTML = h.svg;
      $('vdAxis').innerHTML = axisLabels(h.lo, h.hi, v=>v.toFixed(1)+'×', 1, {lo:h.clipLo, hi:h.clipHi});
      $('vdStats').innerHTML = row('Current', cur.toFixed(2)+'×', '', `Latest volume ÷ its 20-${U.one} average`) + row('Median', median(vr).toFixed(2)+'×', '', 'Middle volume ratio in the visible range')
        + row('Percentile', Math.round(vr.filter(x=>x<=cur).length/vr.length*100), '', `Share of ${U.many} with a volume ratio at or below the current one`) + row('Observations', vr.length, '', `Number of ${U.many} counted`);
    } else { $('vdChart').innerHTML = ''; $('vdAxis').innerHTML = ''; $('vdStats').innerHTML = empty(`Not enough ${U.many} in range`) }
  };
  const scheduleStats = ctx.scheduleStats = nextFrameOnce(renderStats);
  chart.timeScale().subscribeVisibleLogicalRangeChange(scheduleStats);
  // live: closed until the user opens it (remembered); the fixture keeps the reference's open panel
  setLeftCollapsed(foldedAtStart('stats', !!ctx.M.later));        // ERRORS M821: main.ts drawRights's rule
  scheduleStats();
}
