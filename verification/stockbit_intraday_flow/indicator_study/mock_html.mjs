/* The mockup as one HTML file (the user 2026-12-24: "mockup in HTML"): the real Terminal is opened with the five proposed panes
   added (as mock_terminal.mjs does), then its markup, its stylesheet, its fonts and every value its charts drew are read off it
   and written into one file with the chart library and mock_html_runtime.js, which draws the charts again. Nothing is drawn by
   hand: the page around the charts is the Terminal's own, and mock_html_check.mjs compares the file with the Terminal.
   Needs the same scratch build and data files as mock_terminal.mjs (its header).
   Usage: FLOW_MOCK_DIR=<work folder outside Git> TERMINAL_BUILD=<the scratch build's static/terminal-app> node mock_html.mjs BBRI
   Writes <FLOW_MOCK_DIR>/out/trade-flow-indicators-<T>.html (real market data: never into Git) and expect_<T>.json for the check. */
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { join } from 'node:path'; import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
const W=process.env.FLOW_MOCK_DIR, HERE=new URL('.', import.meta.url).pathname, REPO=HERE+'../../../', T=process.argv[2]||'BBRI', H=+(process.argv[3]||1500), SCALE=+(process.argv[4]||2);
const { serve } = await import(new URL('../../terminal_api/terminal_look/serve.mjs', import.meta.url).href);
const { chromium } = createRequire(join(execSync('npm root -g',{encoding:'utf8'}).trim(),'noop.js'))('playwright');
const TF=JSON.parse(readFileSync(`${W}/data/tf_${T}.json`,'utf8'));
const { origin, close } = await serve(W+'/data',T); const b=await chromium.launch();
const p=await (await b.newContext({viewport:{width:1440,height:H},deviceScaleFactor:SCALE})).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{ localStorage.setItem('ml.broker.collapsed','1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{def:'FL34',params:{display:'rolling'}}])) });
await p.goto(origin+'/terminal-app/'); await p.waitForFunction(()=>!document.querySelector('.ml-boot'),null,{timeout:30000}); await p.waitForTimeout(2500);
const info=await p.evaluate(async TF=>{
  const { ctx, L } = window.__tf, chart=ctx.chart, wrap=document.querySelector('.chart-wrap'), wr=()=>wrap.getBoundingClientRect();
  const tplRow=document.querySelector('.ind-row.in-pane'), pane1=chart.panes()[1].getHTMLElement();
  const off=tplRow.getBoundingClientRect().top-pane1.getBoundingClientRect().top, right=tplRow.style.right;
  const tpl=tplRow.cloneNode(true), fl34=chart.panes()[1].getSeries().map(s=>({t:s.seriesType(),o:(({color,priceScaleId,priceFormat,lastValueVisible,priceLineVisible,base})=>({color,priceScaleId,priceFormat,lastValueVisible,priceLineVisible,base}))(s.options())}));
  tplRow.querySelector('[data-act="del"]').click(); await new Promise(r=>setTimeout(r,600));
  const times=ctx.candle.data().map(x=>x.time), key=t=>typeof t==='string'?t:new Date(t*1000).toISOString().slice(0,10), at=new Map(times.map(t=>[key(t),t]));
  const S=(k,f)=>TF.d.map((d,i)=>TF[k][i]==null||!at.has(d)?null:{ time:at.get(d), value:TF[k][i], ...(f?f(TF[k][i]):{}) }).filter(Boolean);
  const UP='#089981', DN='#f23645', INK='#171717', GREY='#c4c4c4';
  const SPEC=window.__spec=new Map(), fmt=(u,dp)=>({ type:'custom', minMove:10**-dp, formatter:Object.assign(v=>(v<0?'−':'')+Math.abs(v).toFixed(dp)+u,{ spec:{ kind:'unit', u, dp } }) });
  const base={ priceScaleId:'right', priceLineVisible:false, lastValueVisible:true };
  const add=(type,opts,pane,data)=>{ const s=chart.addSeries(type,{ ...base, ...opts },pane); s.setData(data); SPEC.set(s,opts.priceFormat.formatter.spec); return s };
  const line=(s,v,c='#a1a1a1')=>s.createPriceLine({ price:v, color:c, lineWidth:1, lineStyle:L.LineStyle.Dashed, axisLabelVisible:false });
  // 1 Net Ratio: 5-session bars and the 20-session line (the day's own value in the legend)
  add(L.HistogramSeries,{ priceFormat:fmt('%',1), lastValueVisible:false },1,S('net5',v=>({ color:v>=0?UP:DN })));
  add(L.LineSeries,{ color:INK, lineWidth:2, priceFormat:fmt('%',1) },1,S('net20'));
  // 2 Up-Day Net and its mirror
  const a2=add(L.LineSeries,{ color:UP, lineWidth:2, priceFormat:fmt('%',1) },2,S('up20')); add(L.LineSeries,{ color:DN, lineWidth:2, priceFormat:fmt('%',1) },2,S('dn20')); line(a2,0);
  // 3 Price Gap: 20 sessions, and the stock's own median of 120
  add(L.LineSeries,{ color:'#2962ff', lineWidth:2, priceFormat:fmt('%',2) },3,S('gap20')); add(L.LineSeries,{ color:'#a1a1a1', lineWidth:1, lineStyle:L.LineStyle.Dashed, priceFormat:fmt('%',2), lastValueVisible:false },3,S('gapmed'));
  // 4 Unexplained Move: grey inside ±1.5, coloured beyond
  const a4=add(L.HistogramSeries,{ priceFormat:fmt('σ',2) },4,S('unx',v=>({ color:v>=1.5?DN:v<=-1.5?UP:GREY }))); line(a4,1.5); line(a4,-1.5);
  // 5 Ticket Size Ratio around 1
  const a5=add(L.BaselineSeries,{ baseValue:{ type:'price', price:1 }, topLineColor:UP, bottomLineColor:DN, topFillColor1:'rgba(8,153,129,.18)', topFillColor2:'rgba(8,153,129,.02)', bottomFillColor1:'rgba(242,54,69,.02)', bottomFillColor2:'rgba(242,54,69,.18)', lineWidth:2, priceFormat:fmt('×',2) },5,S('size')); line(a5,1);
  chart.panes().slice(1).forEach(x=>x.priceScale('right').applyOptions({ scaleMargins:{ top:.30, bottom:.10 } }));
  const panes=chart.panes(), total=wr().height, each=Math.round((total-30)*0.118);
  const tick=()=>new Promise(r=>setTimeout(r,250)); let hs=[];
  for (let k=0;k<6;k++) { await tick(); hs=panes.map(x=>Math.round(x.getHeight())); if (hs.slice(1).every(h=>Math.abs(h-each)<=2)) break;
    for (let i=panes.length-1;i>=1;i--) panes[i].setHeight(each); panes[0].setHeight(hs.reduce((x,y)=>x+y,0)-each*(panes.length-1)) }
  await tick();
  const last=k=>{ for(let i=TF[k].length-1;i>=0;i--) if(TF[k][i]!=null) return TF[k][i] }, sg=(v,dp,u)=>(v<0?'−':v>0&&u!=='×'&&u!=='%g'?'+':'')+Math.abs(v).toFixed(dp)+(u==='%g'?'%':u), col=v=>v>0?UP:v<0?DN:'#666';
  const sp=(label,txt,c)=>`<span style="color:#666;font-weight:400">${label}</span> <span style="color:${c}">${txt}</span>`;
  const ROWS=[
    ['Trade Flow Net Ratio (5, 20)', sp('Day',sg(last('net1'),1,'%'),col(last('net1')))+' &nbsp; '+sp('5D',sg(last('net5'),1,'%'),col(last('net5')))+' &nbsp; '+sp('20D',sg(last('net20'),1,'%'),col(last('net20')))],
    ['Trade Flow Up-Day Net (20)', sp('Up days',sg(last('up20'),1,'%'),UP)+' &nbsp; '+sp('Down days',sg(last('dn20'),1,'%'),DN)],
    ['Trade Flow Price Gap (20)', sp('20D',sg(last('gap20'),2,'%g'),'#2962ff')+' &nbsp; '+sp('Median 120D',sg(last('gapmed'),2,'%g'),'#666')],
    ['Trade Flow Unexplained Move (5, 60)', sp('',sg(last('unx'),2,'σ'),last('unx')>=1.5?DN:last('unx')<=-1.5?UP:'#171717')],
    ['Trade Flow Ticket Size Ratio (20)', sp('',sg(last('size'),2,'×'),last('size')>=1?UP:DN)] ];
  const made=[];
  ROWS.forEach(([name,vals],i)=>{ const r=tpl.cloneNode(true), el=panes[i+1].getHTMLElement(); r.removeAttribute('data-uid'); r.dataset.def='TF0'+(i+1); r.classList.add('tf-mock');
    const k=r.querySelector('.ind-k'); k.textContent=name; k.title=name; const bv=r.querySelector('b'); bv.removeAttribute('title'); bv.innerHTML=vals;
    r.querySelectorAll('.ind-fltbtn,.fl-pop,.ind-flt').forEach(x=>x.remove());
    r.style.top=(el.getBoundingClientRect().top-wr().top+off)+'px'; r.style.right=right; wrap.appendChild(r); made.push({ name, top:r.style.top, h:el.getBoundingClientRect().height }) });
  return { hs, off, right, n:panes.length, total, each, made, time:times.at(-1), rowHTML:tpl.outerHTML.length, kids:[...tpl.children].map(c=>c.className||c.tagName) };
},TF);
console.log(JSON.stringify(info).slice(0,2500)); console.log('errors',errs);
await p.waitForTimeout(600); await p.screenshot({path:`${W}/live_${T}.png`});
const cap=await p.evaluate(()=>{ const { ctx }=window.__tf, SPEC=window.__spec;
  const ser=c=>({ options:c.options(), range:c.timeScale().getVisibleLogicalRange(), panes:c.panes().map((pn,pi)=>({ h:pn.getHeight(),
    scales:Object.fromEntries(['left','right'].map(id=>{ try { return [id,pn.priceScale(id).options()] } catch { return [id,null] } })),
    series:pn.getSeries().filter(s=>s.options().visible!==false).map(s=>{ const o=s.options(), f=o.priceFormat?.formatter; let sc=null; try { sc=pn.priceScale(o.priceScaleId).options() } catch {}
      const fmt=!f?null:SPEC.get(s)||(s.data().some(x=>/Rp/.test(f(x.value??x.close??0)))?{ kind:'rp' }:{ kind:'int' });
      return { type:s.seriesType(), o, sc:/^(left|right)$/.test(o.priceScaleId)?null:sc, fmt, room:pi===0&&s.seriesType()==='Candlestick'&&c===ctx.chart, data:s.data(), lines:s.priceLines().map(l=>l.options()),
        vr:(()=>{ try { const r=s.priceScale().getVisibleRange(); return r&&[r.from,r.to] } catch { return null } })(), samp:f?s.data().slice(-40).map(x=>x.value??x.close).filter(v=>v!=null).map(v=>[v,f(v)]):null } }) })) });
  const logo=document.querySelector('.tv-logo'); const out={ chart:ser(ctx.chart), flow:ser(ctx.flowChart), logo:logo?logo.outerHTML.replace(/&amp;utm_source=[^"]*/,''):'', tip:document.getElementById('flowTip').innerHTML, vol:document.getElementById('volVal').textContent+'|'+document.getElementById('volVal').className };
  document.querySelectorAll('#chart > *, #flowChart > *, .ev-layer > *, script').forEach(e=>e.remove());
  out.html=document.documentElement.className; out.bodyClass=document.body.className; out.htmlStyle=document.documentElement.getAttribute('style')||''; out.bodyStyle=document.body.getAttribute('style')||''; out.htmlAttrs=[...document.documentElement.attributes].map(x=>x.name+'='+x.value.slice(0,80)); out.bodyAttrs=[...document.body.attributes].map(x=>x.name+'='+x.value.slice(0,80)); out.adopted=document.adoptedStyleSheets.length; out.styleTags=[...document.querySelectorAll('style')].map(s=>s.textContent.length+':'+s.textContent.slice(0,120)); out.body=document.body.innerHTML; out.imgs=[...document.images].map(i=>i.getAttribute('src')).slice(0,5); return out });
cap.rowOff=info.off; await b.close(); close();
const A=REPO+'apps/edge-bff/static/fonts/', B=process.env.TERMINAL_BUILD+'/assets/';
const css=readFileSync(B+readdirSync(B).find(f=>/^style-.*\.css$/.test(f)),'utf8');
const KEEP=['latin','latin-ext','greek'], fonts=readFileSync(A+'inter-400-600.css','utf8').split('@font-face').slice(1).map(x=>'@font-face'+x).filter(x=>KEEP.some(k=>x.includes(`inter-${k}-wght`)))
  .map(x=>x.replace(/url\(\/fonts\/([^)]+)\)/,(m,f)=>`url(data:font/woff2;base64,${readFileSync(A+f).toString('base64')})`)).join('\n');
const lib=readFileSync(REPO+'apps/edge-bff/terminal/node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js','utf8');
const data={ chart:cap.chart, flow:cap.flow, TF, rowOff:cap.rowOff, logo:cap.logo }, last=TF.d.at(-1);
const NOTE=`<div class="tf-note"><b>Mockup</b><span>Five proposed Trade Flow indicators, not built. ${T}, Daily, real data to ${last}. The charts follow the pointer, zoom and move; the buttons do not work. EDGE team only.</span></div>`;
const EXTRA=`html.fit,html.fit body{height:auto!important;overflow:auto!important}html.fit .shell{height:max(calc(100dvh - 30px),1240px)}html.fit .shell:has(.main-col.flow-collapsed){height:max(calc(100dvh - 30px),900px)}
.tf-note{height:30px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 16px;background:#fafafa;border-bottom:1px solid #eaeaea;font:12px/1 Inter,"Segoe UI",sans-serif;color:#666;white-space:nowrap;overflow:hidden}.tf-note b{color:#171717;font-weight:600}.tf-note span{overflow:hidden;text-overflow:ellipsis}`;
const esc=s=>s.replace(/</g,'\\u003c');
const html=`<!doctype html>
<html lang="en" class="${cap.html}" style="${cap.htmlStyle}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mockup · Trade Flow indicators · ${T}</title>
<style>${fonts}</style>
<style>${css}</style>
<style>${EXTRA}</style>
</head>
<body class="${cap.bodyClass}">
${NOTE}
${cap.body}
<script type="application/json" id="tf-data">${esc(JSON.stringify(data))}</script>
<script>${lib.replace(/<\/script/g,'<\\/script')}</script>
<script>${readFileSync(HERE+'mock_html_runtime.js','utf8')}</script>
</body>
</html>
`;
mkdirSync(W+'/out',{recursive:true}); const file=`${W}/out/trade-flow-indicators-${T}.html`; writeFileSync(file,html);
writeFileSync(`${W}/out/expect_${T}.json`,JSON.stringify({ tip:cap.tip, vol:cap.vol, samp:[...cap.chart.panes,...cap.flow.panes].flatMap(p=>p.series.filter(s=>s.samp).map(s=>({ fmt:s.fmt, samp:s.samp }))) }));
console.log(file, (html.length/1024|0)+' KB', 'imgs', cap.imgs, 'series', cap.chart.panes.map(p=>p.series.length), cap.flow.panes.map(p=>p.series.length), 'tip', cap.tip.replace(/<[^>]+>/g,''), cap.vol);
