import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { writeFileSync } from 'node:fs';
const M='/tmp/claude-0/s/880491391793/scratchpad/exh', F='file://'+M+'/EDGE_mockup_exhaustion_koin_v1.html'; const { chromium } = createRequire(execSync('npm root -g',{encoding:'utf8'}).trim()+'/x.js')('playwright'); const b=await chromium.launch();
writeFileSync(M+'/frame.html',`<!doctype html><body style="margin:0"><iframe sandbox="allow-scripts" src="${F}" style="border:0;width:100vw;height:100vh"></iframe>`);
const go=async(url,w,h,dpr=1)=>{const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr}),p=await c.newPage(),bad=[];p.on('pageerror',e=>bad.push('ERR '+e.message.slice(0,160)));p.on('request',r=>{if(/^https?:/.test(r.url()))bad.push('NET '+r.url().slice(0,100))});await p.goto(url);const f=url===F?p:p.frames()[1];await f.waitForSelector('.ind-row[data-def="dv_exh"]',{timeout:20000}).catch(()=>bad.push('not drawn'));await p.waitForTimeout(1500);return{p,f,bad}};
const rows=f=>f.evaluate(()=>[...document.querySelectorAll('.ind-row.in-pane')].map(r=>r.innerText.replace(/\s+/g,' ').trim()));
const cfg=f=>f.evaluate(()=>document.querySelector('.ind-row[data-def="dv_exh"] [data-act="cfg"]').click());
await Promise.all([
 (async()=>{const{p,f,bad}=await go(F,1440,900,2); await p.screenshot({path:M+'/pic/q_first.png'}); console.log('first',await rows(f));
  const t0=await f.evaluate(()=>{const a=performance.now();return a}); 
  for(const t of ['5m','15m','30m','4h','D','W','M']){await f.click(`#timeframeGroup [data-timeframe="${t}"]`);await p.waitForTimeout(900);const r=await rows(f);console.log(t,r.length,r[0]);if(t==='D'||t==='5m')await p.screenshot({path:M+`/pic/q_${t}.png`})}
  await f.click('#timeframeGroup [data-timeframe="1h"]');await p.waitForTimeout(700);
  await cfg(f);await p.waitForTimeout(500);await p.screenshot({path:M+'/pic/q_set.png'});
  const row=t=>f.locator('.idlg-row',{hasText:t}).first(); const n=await f.locator('.idlg-row').count(); await row('Liquidations').locator('.track').first().click(); await p.waitForTimeout(300); console.log('rows',n,'after a sign is off',await f.locator('.idlg-row').count());
  await row('Mark from').locator('input').fill('2');await p.keyboard.press('Tab');await p.waitForTimeout(400);await p.screenshot({path:M+'/pic/q_mark2.png'});await f.locator('.idlg button',{hasText:/^Ok$/}).click();
  await f.click('#symbolPill');await p.waitForTimeout(400);await f.locator('.gp-dialog input').fill('BTC');await p.waitForTimeout(400);await p.keyboard.press('Enter');await p.waitForTimeout(1500);console.log('BTC',await f.textContent('#symText'),(await rows(f))[0]);await p.screenshot({path:M+'/pic/q_btc.png'});console.log('bad',bad)})(),
 (async()=>{const{p,f,bad}=await go('file://'+M+'/frame.html',1280,800);console.log('sandboxed',(await rows(f)).length,bad)})(),
 (async()=>{const{p,f,bad}=await go(F,390,844,2);await p.screenshot({path:M+'/pic/q_phone.png'});console.log('phone',(await rows(f)).length,'sideways',await f.evaluate(()=>document.documentElement.scrollWidth-innerWidth),bad)})(),
 (async()=>{const{p,f,bad}=await go(F,1152,800);console.log('1152 sideways',await f.evaluate(()=>document.documentElement.scrollWidth-innerWidth),bad)})()]);
await b.close();
