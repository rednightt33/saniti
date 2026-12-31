/* the published figures of HYPE's and BTC's contract, answered as terminal-api and edge-bff do (as derivatives_check.mjs), from the files of 30 December */
import { readFileSync, readdirSync } from 'node:fs'; import { gunzipSync, gzipSync } from 'node:zlib'; import { createHash } from 'node:crypto';
const D0='/tmp/claude-0/s/880491391793/scratchpad/audit3/2/f/', raw=p=>JSON.parse(gunzipSync(readFileSync(D0+readdirSync(D0).find(f=>f.startsWith(p)))));
export const COLUMNS=['t','c','f','fu','s','su','oi','ls','fr','lo','sh','tp','fv','sv','xl','xs','yl','ys','tl','ts','el','es'], LIVE=14, DAY=86400, STEP={'5m':300,'15m':900,'30m':1800,'1h':3600,'4h':14400,'1D':DAY}, READING=new Set([1,6,7,8,11,18,19,20,21]);
const rowsOf=d=>d.t.map((t,i)=>COLUMNS.map(k=>k==='t'?t:d[k]?.[i]??null)), fold=(rows,step)=>{const out=[];for(const r of rows){const t=r[0]-r[0]%step,last=out.at(-1);if(last?.[0]===t){for(let k=1;k<r.length;k++)if(r[k]!==null)last[k]=READING.has(k)?r[k]:(last[k]??0)+r[k]}else out.push([t,...r.slice(1)])}return out};
const KEEP={}; export const store=code=>KEEP[code]??=(()=>{const m=raw(`deriv__CRYPTO__${code}__5m-`),h=raw(`deriv__CRYPTO__${code}__1h-`),d=raw(`deriv__CRYPTO__${code}__1D-`),five=rowsOf(m),hour=rowsOf(h),day=rowsOf(d);return{'5m':five,'15m':fold(five,900),'30m':fold(five,1800),'1h':hour,'4h':fold(hour,14400),'1D':day,paid:m.paid||{t:[],rate:[]},paidDay:d.paid||h.paid||{t:[],rate:[]}}})();
export const END=()=>store('HYPE')['5m'].at(-1)[0]+300;
const gz=x=>gzipSync(Buffer.from(JSON.stringify(x))), sha=b=>createHash('sha256').update(b).digest('hex');
export async function route(page, origin){const bodies=new Map(), CODES=['CRYPTO:HYPE','CRYPTO:BTC'];
 await page.route('**/bucket/deriv/**',r=>r.fulfill({body:bodies.get(new URL(r.request().url()).pathname),contentType:'application/gzip'}));
 await page.route('**/api/terminal/v1/bundle',async r=>{const body=JSON.parse(r.request().postData()), has=CODES.includes(body.ticker);
  if(body.derivatives){const st=store(body.ticker.split(':')[1]), end=END()-END()%DAY, part=st[body.derivatives].filter(x=>x[0]<end), key=`/bucket/deriv/${body.ticker.replace(':','/')}/${body.derivatives}`, file=gz({columns:COLUMNS,...Object.fromEntries(COLUMNS.map((n,k)=>[n,part.map(x=>x[k])])),paid:body.derivatives==='1D'?st.paidDay:st.paid}); bodies.set(key,file);
   return r.fulfill({json:{ticker:body.ticker,datasets:{derivatives:{timeframe:body.derivatives,contract:'X',venue:'BINANCE',spot:true,through:end,files:[{year:null,url:origin+key,sha256:sha(file),bytes:file.length,rows:part.length,part:'current'}]}}}})}
  const a=await r.fetch(), j=await a.json(); return r.fulfill({response:a,json:{...j,...(has?{perpetual:{contract:'X',venue:'BINANCE',spot:true}}:{})}})});
 await page.route('**/api/v1/live/derivatives**',r=>{const q=new URL(r.request().url()).searchParams,st=store(q.get('ticker').split(':')[1]),from=END()-END()%DAY-DAY;return r.fulfill({json:{ticker:q.get('ticker'),columns:COLUMNS.slice(0,LIVE),rows:st['5m'].filter(x=>x[0]>=Math.max(from,+q.get('since')||0)).map(x=>x.slice(0,LIVE)),paid:st.paid,at:END(),poll_s:10}})});
}
export const clock=at=>{const D=Date,real=D.now.bind(D),shift=at*1000-real();globalThis.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(real()+shift)}static now(){return real()+shift}}};
