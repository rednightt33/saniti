import '@edge-lab';
import http from 'node:http'; import fs from 'node:fs'; import zlib from 'node:zlib'; import crypto from 'node:crypto';
const W='/home/user/saniti/apps/screener-worker/';
const { createApp } = await import(W+'src/server.ts'); const { configFor, call, auth, PROXY, OWNER_A, captureLogs } = await import(W+'tests/helpers.ts');
const logs = captureLogs();
const DD='/tmp/claude-0/s/499767158357/scratchpad/data/', OUT='/tmp/claude-0/s/499767158357/scratchpad/cat/';
const st = JSON.parse(fs.readFileSync(DD+'state.json','utf8'));
const have = new Set(fs.readdirSync(DD));
const idx: any = {}; const file: any = {};
for (const [n,e] of Object.entries(st.xsection) as any) if (have.has(n+'.json.gz')) { idx[n]=e; file[e.key]=DD+n+'.json.gz' }
st.xsection=idx; const ref=(n:string)=>{ const b=fs.readFileSync(DD+n+'.json.gz'); return {b, sha: crypto.createHash('sha256').update(b).digest('hex')} };
const refs:any={tickers:ref('tickers'),brokers:ref('brokers'),stock_lists:ref('stock_lists')};
const cut=process.argv[4];
let price=JSON.parse(zlib.gunzipSync(fs.readFileSync(DD+'price.json.gz')).toString());
if(cut){ const cols=price.columns as string[]; const keep=price.d.map((x:string)=>x<=cut); for(const c of cols) price[c]=price[c].filter((_:any,i:number)=>keep[i]); const by:any={}; price.t.forEach((t:string,i:number)=>{ const e=by[t]??={rows:0,first:price.d[i],last:''}; e.rows++; e.last=price.d[i] }); price.tickers=price.tickers.filter((t:any)=>by[t.t]).map((t:any)=>({...t,...by[t.t]}));
 const b=zlib.gzipSync(JSON.stringify(price),{level:1}); const sha=crypto.createHash('sha256').update(b).digest('hex'); const key=`v1/xsection/price.${sha.slice(0,16)}.json.gz`; const pth='/tmp/claude-0/s/499767158357/scratchpad/cat/price-cut.json.gz'; fs.writeFileSync(pth,b); idx.price={...idx.price,key,sha256:sha,bytes:b.length,rows:price.t.length,as_of:cut}; file[key]=pth; st.price_through=cut; st.broker_behind_sessions=0; for(const n of Object.keys(idx)) if(n.startsWith('intraday')) delete idx[n]; delete st.intraday } const man:any={}; for (const t of price.tickers) man[t.t]=t;
let base='';
const srv=http.createServer((q,r)=>{ const u=new URL(q.url!,'http://x'); let b=''; q.on('data',c=>b+=c); q.on('end',()=>{
  const js=(x:any,s=200)=>{ r.writeHead(s,{'content-type':'application/json'}); r.end(JSON.stringify(x)) };
  if(u.pathname.startsWith('/bucket/')){ const k=u.pathname.slice(8); const o=k.startsWith('ref/')?refs[k.slice(4)].b:fs.readFileSync(file[k]); r.writeHead(200,{'content-type':'application/gzip','content-length':String(o.length)}); return r.end(o) }
  const p=u.pathname.replace('/api/terminal/v1','');
  if(p==='/state') return js(st);
  if(p==='/xsection'){ const names=JSON.parse(b).names; const miss=names.filter((n:string)=>!idx[n]); if(miss.length) return js({error:'xsection_not_published'},404); return js({finished_at:st.finished_at,expires_in_seconds:600,encoding:'gzip json',files:names.map((n:string)=>({name:n,url:`${base}/bucket/${idx[n].key}?X-Amz-Expires=600&X-Amz-Signature=x`,sha256:idx[n].sha256,bytes:idx[n].bytes,rows:idx[n].rows,as_of:idx[n].as_of}))}) }
  if(p.startsWith('/manifest/')){ const t=man[decodeURIComponent(p.slice(10))]; return t?js({ticker:t.t,published_at:st.finished_at,datasets:{price:{years:{all:{rows:t.rows,last:t.last}}}}}):js({error:'unknown_ticker'},404) }
  if(p.startsWith('/reference/')){ const n=p.slice(11), f=refs[n]; if(!f) return js({},404); const d=JSON.parse(zlib.gunzipSync(f.b).toString()); return js({url:`${base}/bucket/ref/${n}?X-Amz-Expires=600&X-Amz-Signature=x`,expires_in_seconds:600,encoding:'gzip json',sha256:f.sha,bytes:f.b.length,rows:(d.code||d.ticker||[]).length}) }
  js({},404) }) });
await new Promise<void>(ok=>srv.listen(0,'127.0.0.1',()=>ok())); base=`http://127.0.0.1:${(srv.address() as any).port}`;
const app=createApp(configFor(base,{SCREENER_THREADS:'4',SCREENER_THREAD_HEAP_MB:'2048',SCREENER_CACHE_BYTES:String(2**31),SCREENER_MAX_CPU_MS:'9000000',SCREENER_CAP_BUDGET_MS:'9000000',SCREENER_DEADLINE_MS:'900000',SCREENER_QUEUE:'2000',SCREENER_OWNER_INFLIGHT:'64',SCREENER_OWNER_CPU_MS:'999999999',SCREENER_MAX_FILE_BYTES:String(2**27),SCREENER_MAX_INFLATED_BYTES:String(2**30),SCREENER_MAX_REFRESH_BYTES:String(2**30),SCREENER_HTTP_TIMEOUT_MS:'100000',SCREENER_MAX_RESPONSE_BYTES:String(2**27)}),{pollMs:3_600_000});
const port=await app.listen(0,'127.0.0.1'); let t0=Date.now(); await app.refresher.tick();
const cat=await call(port,'GET','/v1/catalog',undefined,auth(OWNER_A));
console.log('refresh ms',Date.now()-t0, cat.status, JSON.stringify(cat.body?.data??cat.body).slice(0,400)); if(cat.status!==200){ console.log(JSON.stringify(logs.lines.slice(-5)).slice(0,2500)); process.exit(1) }

const ctx={rights:['flow_point_in_time'],allow:{indicator:'*',flow_indicator:'*',candle_pattern:'*',screener_metric:'*',timeframe:'*'}};
const M='/tmp/claude-0/s/499767158357/scratchpad/mock/'; const tests=JSON.parse(fs.readFileSync(M+process.argv[2],'utf8')); const tf=process.argv[3]&&process.argv[3]!=='-'?process.argv[3]:''; const out=process.argv[5];
let i=0, seq=0; const res:any[]=new Array(tests.length).fill(null); const t1=Date.now(); const sg=(x:any)=>x==null?null:+Number(x).toPrecision(5);
const work=async(w:number)=>{ for(;;){ const k=i++; if(k>=tests.length) return; if(!tests[k]) continue;
  const r=await call(port,'POST','/v1/run',{schema_version:1,client_order:{page:`p${w}`,seq:++seq},context:ctx,definition:{universe:{security_types:['stock'],price_min:50,adv20_min_idr:1e9},conditions:[{id:'a',enabled:true,test:tests[k]}],logic:'all',...(tf?{timeframe:tf}:{})},options:{exhaustive:true,explain:false}},auth(OWNER_A));
  const b=r.body; if(r.status!==200) res[k]={e:(b?.error?.code??r.status)+': '+String(b?.error?.message).slice(0,160)}; else { const m=b.rows.filter((x:any)=>x.status==='match'); if(k<3) console.log(JSON.stringify(m[0]??null).slice(0,900));
    res[k]={m:m.map((x:any)=>x.ticker),v:m.map((x:any)=>{ const c=x.cells[0]; return c.bars_ago!=null?['b',c.bars_ago]:c.value!=null?['v',sg(c.value),c.unit]:c.lhs!=null&&c.rhs!=null?['r',sg(c.lhs),sg(c.rhs)]:null }),u:b.conditions?.[0]?.unit??null} }
  if(k%800===0) console.log(k,Date.now()-t1) } };
await Promise.all(Array.from({length:6},(_,w)=>work(w)));
fs.writeFileSync(M+out,JSON.stringify(res)); console.log('done',tests.length,'ms',Date.now()-t1,'errors',res.filter(x=>x?.e).length); const seen:any={}; for(const x of res) if(x?.e){ const s=x.e.slice(0,110); seen[s]=(seen[s]??0)+1 } console.log(Object.entries(seen).slice(0,40)); process.exit(0);
