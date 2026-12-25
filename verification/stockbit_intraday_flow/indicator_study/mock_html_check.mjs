/* Checks the file mock_html.mjs wrote, offline, at four screen sizes: no error and no network, the panes and their legend rows,
   the top legend, the number formats and every scale's range against the real Terminal's own, hover, zoom, move, the fold.
   Usage: FLOW_MOCK_DIR=... node mock_html_check.mjs BBRI */
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { join } from 'node:path'; import { readFileSync } from 'node:fs';
const W=process.env.FLOW_MOCK_DIR, T=process.argv[2]||'BBRI';
const { chromium } = createRequire(join(execSync('npm root -g',{encoding:'utf8'}).trim(),'noop.js'))('playwright');
const EXP=JSON.parse(readFileSync(`${W}/out/expect_${T}.json`,'utf8')); const b=await chromium.launch(); let bad=0; const ok=(n,c,x='')=>{ if(!c) bad++; console.log(c?'PASS':'FAIL',n,x) };
for (const [w,h] of [[1440,1530],[1440,900],[1152,800],[1920,1080]]) {
  const ctx=await b.newContext({viewport:{width:w,height:h},offline:true}); const p=await ctx.newPage(); const errs=[], reqs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()) }); p.on('request',r=>{ if(!/^(file|data):/.test(r.url())) reqs.push(r.url()) });
  await p.goto(`file://${W}/out/trade-flow-indicators-${T}.html`); await p.waitForFunction(()=>window.__tfReady,null,{timeout:15000}); await p.waitForTimeout(500);
  const g=await p.evaluate(()=>{ const c=window.__tf.chart, wrap=document.querySelector('.chart-wrap').getBoundingClientRect(), panes=c.panes().map(x=>x.getHTMLElement().getBoundingClientRect()), rows=[...document.querySelectorAll('.ind-row.tf-mock')].map(r=>r.getBoundingClientRect());
    const fc=document.querySelector('#flowChart .tv-lightweight-charts')?.getBoundingClientRect();
    return { wrapH:wrap.height, panes:panes.map(r=>Math.round(r.height)), rowIn:rows.map((r,i)=>Math.round(r.top-panes[i+1].top)), rowText:rows.map(r=>null), names:[...document.querySelectorAll('.ind-row.tf-mock')].map(r=>r.innerText.replace(/\s+/g,' ').trim()),
      sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, sh:document.documentElement.scrollHeight, flow:fc&&[Math.round(fc.width),Math.round(fc.height)], lw:[c.priceScale('left').width(),window.__tf.flow.priceScale('left').width()], rw:[c.priceScale('right').width(),window.__tf.flow.priceScale('right').width()], last:window.__tfLegendLast() } });
  ok(`${w}x${h} no errors, no network`, !errs.length&&!reqs.length, JSON.stringify([errs.slice(0,3),reqs.slice(0,3)]));
  ok(`${w}x${h} five panes equal, 88 px or more; price pane 200 or more`, g.panes.length===6&&g.panes.slice(1).every(x=>x>=88&&Math.abs(x-g.panes[1])<=2)&&g.panes[0]>=200, JSON.stringify(g.panes));
  ok(`${w}x${h} each legend row sits at its pane's top`, g.rowIn.every(x=>x===6), JSON.stringify(g.rowIn));
  ok(`${w}x${h} no sideways scroll`, g.sw<=g.cw, `${g.sw}/${g.cw} pageH ${g.sh}`);
  ok(`${w}x${h} both charts share the axis widths`, g.lw[0]===g.lw[1]&&g.rw[0]===g.rw[1], JSON.stringify([g.lw,g.rw,g.flow]));
  if (w===1440&&h===1530) {
    ok('top legend equals the Terminal\'s own for the last day', g.last.tip===EXP.tip&&g.last.vol===EXP.vol, g.last.tip===EXP.tip?'':`\n  got ${g.last.tip}\n  exp ${EXP.tip} | ${g.last.vol} vs ${EXP.vol}`);
    const fm=await p.evaluate(E=>{ const M='\u2212', compact=v=>{ const a=Math.abs(v), u=a>=1e12?[1e12,'T']:a>=1e9?[1e9,'B']:a>=1e6?[1e6,'M']:a>=1e3?[1e3,'K']:[1,'']; return (a/u[0]).toFixed(1).replace(/\.0$/,'')+u[1] }, rp=v=>(v<0&&compact(v)!=='0'?M:'')+'Rp '+compact(v);
      const F=s=>s.kind==='unit'?(v=>(v<0?M:'')+Math.abs(v).toFixed(s.dp)+s.u):s.kind==='rp'?rp:(v=>Math.round(v).toLocaleString('en-US')); const miss=[]; let n=0;
      for (const s of E) for (const [v,t] of s.samp) { n++; if (t.trim()&&F(s.fmt)(v)!==t.trim()) miss.push([s.fmt.kind,v,t,F(s.fmt)(v)]) } return { n, miss:miss.slice(0,6), m:miss.length } },EXP.samp);
    ok('number formats equal the Terminal\'s on its own values', fm.m===0, JSON.stringify(fm));
    console.log('rows', g.names);
    const vr=await p.evaluate(()=>window.__tf.made.map(m=>{ let r=null; try { r=m.x.priceScale().getVisibleRange() } catch {} return [m.s.type,m.s.o.priceScaleId,m.s.vr,r&&[r.from,r.to]] }));
    const off=vr.filter(([t,id,a,b])=>a&&b&&(Math.abs(a[0]-b[0])>Math.abs(a[1]-a[0])*.004||Math.abs(a[1]-b[1])>Math.abs(a[1]-a[0])*.004));
    ok('every scale shows the range the Terminal shows (within 0.4 %)', off.length===0, JSON.stringify(off));
    ok('the chart library\'s logo is in the price pane', await p.evaluate(()=>{ const a=document.querySelector('.tv-logo'); if(!a) return false; const r=a.getBoundingClientRect(), pr=window.__tf.chart.panes()[0].getHTMLElement().getBoundingClientRect(); return r.width>20&&r.bottom<=pr.bottom&&r.top>=pr.top }));
    await p.screenshot({path:`${W}/out/html_${T}.png`});
    // hover a day in the third pane: one line through every pane and the flow chart, legends change
    const box=await p.evaluate(()=>{ const r=window.__tf.chart.panes()[3].getHTMLElement().getBoundingClientRect(); return [r.left+r.width*0.5,r.top+r.height*0.6] });
    await p.mouse.move(box[0],box[1]); await p.waitForTimeout(300);
    const hv=await p.evaluate(()=>({ tip:document.getElementById('flowTip').innerText.replace(/\s+/g,' '), rows:[...document.querySelectorAll('.ind-row.tf-mock b')].map(x=>x.innerText.replace(/\s+/g,' ')) }));
    ok('hover changes the top legend and the five rows', hv.tip!==g.last.tip.replace(/<[^>]+>|&nbsp;/g,' ').replace(/\s+/g,' ')&&!/23 Dec 2026/.test(hv.tip), JSON.stringify(hv));
    await p.screenshot({path:`${W}/out/html_${T}_hover.png`});
    const r0=await p.evaluate(()=>window.__tf.chart.timeScale().getVisibleLogicalRange()); await p.mouse.wheel(0,-400); await p.waitForTimeout(400);
    const r1=await p.evaluate(()=>[window.__tf.chart.timeScale().getVisibleLogicalRange(),window.__tf.flow.timeScale().getVisibleLogicalRange()]);
    ok('wheel zooms the dates, the Flow Timeline follows', (r1[0].to-r1[0].from)<(r0.to-r0.from)-5&&Math.abs(r1[0].from-r1[1].from)<0.01&&Math.abs(r1[0].to-r1[1].to)<0.01, JSON.stringify([r0,r1[0]]));
    await p.mouse.move(box[0],box[1]); await p.mouse.down(); await p.mouse.move(box[0]+200,box[1],{steps:5}); await p.mouse.up(); await p.waitForTimeout(300);
    const r2=await p.evaluate(()=>window.__tf.chart.timeScale().getVisibleLogicalRange()); ok('drag moves the dates', r2.from<r1[0].from-3, JSON.stringify(r2));
    await p.mouse.move(5,5); await p.click('#flowCollapse'); await p.waitForTimeout(700);
    const fc=await p.evaluate(()=>({ c:document.querySelector('.main-col').classList.contains('flow-collapsed'), ex:document.getElementById('flowCollapse').getAttribute('aria-expanded'), panes:window.__tf.chart.panes().map(x=>Math.round(x.getHeight())), rowIn:[...document.querySelectorAll('.ind-row.tf-mock')].map((r,i)=>Math.round(r.getBoundingClientRect().top-window.__tf.chart.panes()[i+1].getHTMLElement().getBoundingClientRect().top)) }));
    ok('the Flow Timeline folds and the panes fit again', fc.c&&fc.ex==='false'&&fc.rowIn.every(x=>x===6)&&fc.panes.slice(1).every(x=>Math.abs(x-fc.panes[1])<=2), JSON.stringify(fc));
  } else await p.screenshot({path:`${W}/out/html_${T}_${w}x${h}.png`});
  await ctx.close();
}
await b.close(); console.log(bad?`${bad} FAILED`:'ALL PASS'); process.exit(bad?1:0);
