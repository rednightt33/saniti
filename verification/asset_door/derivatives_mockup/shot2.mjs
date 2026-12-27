import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { readFileSync } from 'node:fs';
const M='/tmp/claude-0/s/880491391793/scratchpad/mock'; process.env.TERMINAL_BUILD=M+'/apps/edge-bff/static/terminal-app'; process.env.LOOK_ASSET_CLASS='CRYPTO';
const { serve } = await import(M+'/serve.mjs'); const { chromium } = createRequire(execSync('npm root -g',{encoding:'utf8'}).trim()+'/x.js')('playwright');
const s=await serve(M+'/data','BBRI'); s.shelf.on=true; const b=await chromium.launch();
const open=async(L,tf='5m')=>{const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2}),p=await c.newPage(); p.on('pageerror',e=>console.log('ERR',e.message.slice(0,300)));
 await p.addInitScript(([st,tf,L])=>{window.__DERIV=st;localStorage.setItem('ml.symbol','CRYPTO:BTC');localStorage.setItem('ml.tf',tf);localStorage.setItem('ml.stats.collapsed','1');localStorage.setItem('ml.ind.v1',JSON.stringify(L))},[JSON.parse(readFileSync(M+'/data/store.json','utf8')),tf,L]);
 await p.goto(s.origin+'/terminal-app/'); await p.waitForFunction(()=>!document.querySelector('.ml-boot'),null,{timeout:30000}); await p.waitForTimeout(1800); const x=await p.locator('#chart').boundingBox(); await p.mouse.move(x.x+x.width*.86,x.y+x.height*.2); await p.waitForTimeout(300); return p};
const V={def:'VOL',params:{}};
await Promise.all([
 (async()=>{const p=await open([V,{def:'dv_cvd_futures',params:{show:'Per candle'}},{def:'dv_cvd_spot',params:{show:'Per candle',unit:'USDT'}},{def:'dv_open_interest',params:{show:'Change %'}},{def:'dv_funding',params:{show:'Paid rate'}},{def:'dv_liquidations',params:{unit:'USDT',ref:'Standard deviation'}},{def:'dv_long_short',params:{show:'Short %'}}],'15m'); await p.screenshot({path:M+'/c.png'})})(),
 (async()=>{const p=await open([V,{def:'dv_open_interest',params:{}},{def:'dv_funding',params:{}}]); const r=p.locator('.ind-row[data-def="dv_open_interest"]'); await r.evaluate(e=>e.querySelector('[data-act="cfg"]').click()); await p.waitForTimeout(600); await p.screenshot({path:M+'/d.png'})})(),
 (async()=>{const p=await open([V]); await p.click('#indBtn'); await p.waitForTimeout(900); await p.screenshot({path:M+'/e.png'})})()]);
await b.close(); process.exit(0);
