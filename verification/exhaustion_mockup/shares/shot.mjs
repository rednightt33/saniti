import { createRequire } from 'node:module'; import { execSync } from 'node:child_process';
const S='/tmp/claude-0/s/880491391793/scratchpad', T=S+'/wt_exs/verification/terminal_api/terminal_look'; process.env.TERMINAL_BUILD=S+'/exs/build';
const { serve } = await import(T+'/serve.mjs'); const { chromium } = createRequire(execSync('npm root -g',{encoding:'utf8'}).trim()+'/x.js')('playwright'); const s=await serve(S+'/exs/data','BBRI'); s.shelf.on=true; const b=await chromium.launch(), W=+(process.env.W||1440);
const c=await b.newContext({viewport:{width:W,height:W<500?844:1000},deviceScaleFactor:W<500?2:1.5}), p=await c.newPage(); p.on('pageerror',e=>console.log('ERR',String(e).slice(0,300))); p.on('console',m=>m.type()==='error'&&console.log('con',m.text().slice(0,200)));
const list=JSON.parse(process.env.LIST||'[{"def":"VOL","params":{}},{"def":"FL63","params":{}},{"def":"FL63","params":{"show":"signs","marks":false}}]'), tf=process.env.TF||'D';
await p.addInitScript(([l,tf])=>{localStorage.setItem('ml.symbol','BBRI');localStorage.setItem('ml.tf',tf);localStorage.setItem('ml.stats.collapsed','1');localStorage.setItem('ml.ind.v1',l)},[JSON.stringify(list),tf]);
await p.goto(s.origin+'/terminal-app/'); await p.waitForFunction(()=>!document.querySelector('.ml-boot'),null,{timeout:20000}); await p.waitForTimeout(2500);
await p.screenshot({path:S+`/exs/pic/${process.env.NAME||'first'}.png`}); console.log(await p.evaluate(()=>[...document.querySelectorAll('.ind-row')].map(r=>r.innerText.replace(/\s+/g,' ')))); await b.close(); s.close(); process.exit(0);
