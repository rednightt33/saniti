// Block money: the marking page checked in a browser at four widths (layout, texts, buttons, the answer line). Usage: node neutral_page_check.mjs /abs/path/block-money-tandai.html
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const f='file://'+process.argv[2]; const b=await chromium.launch(); let bad=0; const say=(ok,m)=>{ if(!ok) bad++; console.log((ok?'PASS ':'FAIL ')+m) };
for (const w of [1440,1152,390,360]) {
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; const reqs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('request',r=>{ if(!r.url().startsWith('file:')) reqs.push(r.url()) });
  await p.goto(f); if (w===1440) await p.screenshot({path:'page_top.png'}); const m=await p.evaluate(()=>{ const de=document.documentElement; const cs=[...document.querySelectorAll('.card')];
    const over=cs.filter(c=>c.scrollWidth>c.clientWidth+1).length; const r=cs.slice(0,8).map(c=>c.getBoundingClientRect()); const row=r.filter(x=>Math.abs(x.top-r[0].top)<1);
    const texts=[...document.querySelectorAll('svg text')].filter(t=>{const bb=t.getBBox(), vb=t.ownerSVGElement.viewBox.baseVal; return bb.x<-0.5||bb.x+bb.width>vb.width+0.5}).length;
    const btn=[...document.querySelectorAll('.btns button')].map(x=>x.getBoundingClientRect().height);
    const tops=new Set(row.map((x,i)=>Math.round(cs[i].querySelector('svg').getBoundingClientRect().top))).size; const cut=[...document.querySelectorAll('.what span')].filter(s=>s.scrollWidth>s.clientWidth+1).length;
    return {sw:de.scrollWidth,cw:de.clientWidth,n:cs.length,over,cols:row.length,sameH:new Set(row.map(x=>Math.round(x.height))).size,texts,tops,cut,minBtn:Math.min(...btn)} });
  say(errs.length===0&&reqs.length===0,`${w}: no page error, no request (${errs.length}, ${reqs.length})`); say(m.sw<=m.cw,`${w}: no sideways scroll (${m.sw} <= ${m.cw})`);
  say(m.n===54&&m.over===0,`${w}: 54 cards, none clipped (${m.n}, ${m.over})`); say(m.sameH===1&&m.tops===1,`${w}: first row ${m.cols} cards of one height, charts on one line`); say(m.cut===0,`${w}: no card text cut (${m.cut})`); say(m.texts===0,`${w}: no axis text outside its chart`); say(m.minBtn>=36,`${w}: buttons ${m.minBtn}px tall`);
  if (w===1440) { await p.click('.card[data-k="3"] button[data-v="y"]'); await p.click('.card[data-k="5"] button[data-v="n"]'); await p.click('.card[data-k="R2"] button[data-v="y"]'); await p.click('.card[data-k="7"] button[data-v="y"]'); await p.click('.card[data-k="7"] button[data-v="y"]');
    const v=await p.inputValue('#out'); const c=await p.textContent('#cnt'); say(v.startsWith('Block money: 3, R2 | Bukan: 5 | Belum: 1, 2, 4, 6, 7,')&&c==='3 dari 54 ditandai','marks: '+v.slice(0,60)+' / '+c);
    const pr=await p.evaluate(()=>[...document.querySelectorAll('.card[data-k="3"] button')].map(x=>x.getAttribute('aria-pressed')).join()); say(pr==='true,false','aria-pressed follows ('+pr+')');
    await p.screenshot({path:'page_1440.png'}); await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight)); await p.screenshot({path:'page_1440_end.png'}) }
  if (w===390) await p.screenshot({path:'page_390.png'});
  await p.close() }
await b.close(); console.log(bad?`FAILED ${bad}`:'ALL PASS'); process.exit(bad?1:0);
