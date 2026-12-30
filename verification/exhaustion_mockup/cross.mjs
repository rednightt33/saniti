/* the page's own formula, run here on the same rows, against the count of make.py/data.py written apart (python): how many candles have the same score */
import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { execSync } from 'node:child_process';
const M='/tmp/claude-0/s/880491391793/scratchpad/exh', F='file://'+M+'/EDGE_mockup_exhaustion_koin_v1.html'; const { chromium } = createRequire(execSync('npm root -g',{encoding:'utf8'}).trim()+'/x.js')('playwright'); const b=await chromium.launch(), p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto(F); await p.waitForSelector('.ind-row[data-def="dv_exh"]'); await p.waitForTimeout(1200);
const X=JSON.parse(readFileSync(M+'/data/exh.json','utf8')).HYPE, box=await p.locator('#chart').boundingBox(), seen=new Map();
for(let x=box.x+170;x<box.x+box.width-90;x+=2){ await p.mouse.move(x,box.y+200); await p.waitForTimeout(12); const [lab,t]=await p.evaluate(()=>[document.querySelector('.ind-row[data-def="dv_exh"]').innerText.replace(/\s+/g,' '),document.querySelector('#chart').innerText.slice(0,0)]); seen.set(Math.round(x),lab) }
const got=[...seen.values()].map(l=>{const m=/(Buyer|Seller) exhaustion (\d)/.exec(l);return m?(m[1][0]==='B'?1:-1)*+m[2]:0}); const runs=a=>a.filter((v,i)=>v&&v!==a[i-1]).join(' ');
const n=X.t.length, from=X.t.findIndex(t=>t>=Date.UTC(2026,11,12,3)/1000), py=X.t.slice(from).map((_,i)=>X.b[from+i]||-X.s[from+i]||0); console.log('page  ',runs(got)); console.log('python',runs(py)); await b.close();
