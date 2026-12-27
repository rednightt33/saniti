import { createRequire } from 'module'; import fs from 'fs';
let pw; try { pw = createRequire('/usr/lib/node_modules/')('playwright'); } catch { pw = createRequire(import.meta.url)('playwright'); }
// argv: pages rounds out name=port name=port ... (the versions, opened in turns)
const [,,pagesArg,reps,out,...sites]=process.argv; const S=Object.fromEntries(sites.map(x=>{const [n,p]=x.split('=');return [n,`http://localhost:${p}`]}));
const b=await pw.chromium.launch();
async function one(site,pg){ const c=await b.newContext({viewport:{width:1440,height:900}}); const g=await c.newPage(); const res=[];
  const cdp=await c.newCDPSession(g); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:200,downloadThroughput:20e6/8,uploadThroughput:5e6/8});
  for(const visit of ['first','again']){ const R=new Map(); let t0=0,last=0;
    const on={}; on.s=e=>{ if(!t0)t0=e.timestamp; R.set(e.requestId,{u:e.request.url.replace(S[site],'').replace(/[0-9a-f]{16,}/g,'#').slice(0,64),a:Math.round((e.timestamp-t0)*1000)}); last=Date.now(); };
    on.f=e=>{const r=R.get(e.requestId); if(r)r.z=Math.round((e.timestamp-t0)*1000); last=Date.now();}; on.c=e=>{const r=R.get(e.requestId); if(r)r.k=1;};
    cdp.on('Network.requestWillBeSent',on.s); cdp.on('Network.loadingFinished',on.f); cdp.on('Network.loadingFailed',on.f); cdp.on('Network.requestServedFromCache',on.c);
    const t=Date.now(); let shown=null; await g.goto(S[site]+'/'+pg,{waitUntil:'commit'});
    while(Date.now()-t<15000){ const f=g.frames().find(f=>f.url().includes('-app/')); let ok=false;
      if(f) ok=await f.evaluate(pg=>{ if(pg==='terminal') return !document.documentElement.classList.contains('view-pending')&&[...document.querySelectorAll('canvas')].some(c=>{if(c.width<600||c.height<300)return false;try{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=388)if(d[i+3]>0&&Math.abs(d[i]-d[i+1])>60)n++;return n>40}catch{return false}});
        const x=document.body?document.body.innerText:''; return x.length>250 && !/^\s*Loading/i.test(x)},pg).catch(()=>false);
      if(ok&&shown===null){shown=Date.now()-t;} if(shown!==null&&Date.now()-last>700)break; await new Promise(r=>setTimeout(r,30)); }
    const rs=[...R.values()]; res.push({site,pg,visit,shown,done:Math.max(...rs.map(r=>r.z||0)),n:rs.length,net:rs.filter(r=>!r.k).length,rs});
    for(const [e,h] of [['requestWillBeSent',on.s],['loadingFinished',on.f],['loadingFailed',on.f],['requestServedFromCache',on.c]]) cdp.off('Network.'+e,h); }
  await c.close(); return res; }
for(let r=0;r<+reps;r++) for(const pg of pagesArg.split(',')) for(const site of (r%2?Object.keys(S).reverse():Object.keys(S))) for(const x of await one(site,pg)) fs.appendFileSync(out,JSON.stringify({r,...x})+'\n');
await b.close();
