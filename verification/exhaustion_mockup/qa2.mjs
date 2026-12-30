import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const M='/tmp/claude-0/s/880491391793/scratchpad/exh', F='file://'+M+'/EDGE_mockup_exhaustion_koin_v1.html'; const { chromium } = createRequire(execSync('npm root -g',{encoding:'utf8'}).trim()+'/x.js')('playwright'); const b=await chromium.launch();
writeFileSync(M+'/frame.html',`<!doctype html><body style="margin:0"><iframe sandbox="allow-scripts" src="${F}" style="border:0;width:100vw;height:100vh"></iframe>`);
const go=async(url,w,h,dpr=1)=>{const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr}),p=await c.newPage(),bad=[];p.on('pageerror',e=>bad.push('ERR '+e.message.slice(0,160)));p.on('request',r=>{if(/^https?:/.test(r.url()))bad.push('NET '+r.url().slice(0,100))});await p.goto(url);const f=url===F?p:p.frames()[1];await f.waitForSelector('.ind-row[data-def="dv_exh"]',{timeout:20000}).catch(()=>bad.push('not drawn'));await p.waitForTimeout(1500);return{p,f,bad}};
const rows=f=>f.evaluate(()=>[...document.querySelectorAll('.ind-row.in-pane')].map(r=>r.innerText.replace(/\s+/g,' ').trim()));
const cfg=f=>f.evaluate(()=>document.querySelector('.ind-row[data-def="dv_exh"] [data-act="cfg"]').click());

{const{p,f,bad}=await go(F,1440,900,2); p.setDefaultTimeout(5000); await cfg(f); await p.waitForTimeout(400);
 const row=t=>f.locator('.idlg-row',{hasText:t}).first(), tap=async t=>{await row(t).scrollIntoViewIfNeeded(); await row(t).locator('.thumb').click({force:true}); await p.waitForTimeout(300)}, n=await f.locator('.idlg-row:visible').count();
 await tap('Liquidations'); console.log('rows',n,'-> with Liquidations off',await f.locator('.idlg-row:visible').count(),'|',(await rows(f))[0]); await tap('Liquidations');
 await tap('Crowded side'); console.log('Crowded off:',(await rows(f))[0]); await tap('Crowded side');
 await row('Mark from').locator('input').fill('2'); await p.keyboard.press('Tab'); await p.waitForTimeout(400); await f.locator('.idlg button',{hasText:/^Ok$/}).click(); await p.waitForTimeout(400); await p.screenshot({path:M+'/pic/q_mark2.png'});
 await f.click('#symbolPill');await p.waitForTimeout(400);await f.locator('.gp-dialog input').fill('BTC');await p.waitForTimeout(400);await p.keyboard.press('Enter');await p.waitForTimeout(1500);console.log('BTC',await f.textContent('#symText'),(await rows(f))[0]);await p.screenshot({path:M+'/pic/q_btc.png'});
 const ms=await f.evaluate(()=>{const t=performance.now(); document.querySelector('#timeframeGroup [data-timeframe="5m"]').click(); return performance.now()-t}); await p.waitForTimeout(1200); await p.screenshot({path:M+'/pic/q_btc5.png'}); console.log('5m click',Math.round(ms),'ms | bad',bad)}
await b.close();
