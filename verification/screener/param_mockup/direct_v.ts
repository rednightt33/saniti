// the values of the price measures the current Screener does not offer as a limit (a band's distance, Aroon Down, an average of BOP), with its own formulas
import '@edge-lab';
import fs from 'node:fs'; import zlib from 'node:zlib';
const { indicator, resolveParams, calculate } = await import('/home/user/saniti/apps/edge-bff/backtest/src/core/registry.ts');
const O='/tmp/claude-0/s/499767158357/scratchpad/cat/';
const p=JSON.parse(zlib.gunzipSync(fs.readFileSync('/tmp/claude-0/s/499767158357/scratchpad/data/price.json.gz')).toString());
const uni=new Set(JSON.parse(fs.readFileSync(O+'universe.json','utf8'))); const B=new Map<string,any>(); let i=0;
for(const e of p.tickers){ if(uni.has(e.t)){ const s=(c:string)=>p[c].slice(i,i+e.rows); const d=s('d'); B.set(e.t,{T:d,D:d,O:s('o'),H:s('h'),L:s('l'),C:s('c'),V:s('v')}) } i+=e.rows }
const memo=new Map<string,any>();
const ser=(t:string,b:any,r:any):any=>{ if(typeof r.value==='number') return r.value; if(r.kind==='price') return b[({close:'C',high:'H',low:'L',open:'O',volume:'V'} as any)[r.field]];
  if(r.kind==='indicator'){ const k=t+r.indicator+JSON.stringify(r.params??{}); if(!memo.has(k)){ const R=indicator(r.indicator); memo.set(k,calculate(R,b,resolveParams(R,r.params??{}))) } return memo.get(k)[r.output] }
  if(r.kind==='transform'){ const x=ser(t,b,r.of); if(r.fn==='pct_distance') return b.C.map((c:number,j:number)=>(c/x[j]-1)*100); if(r.fn==='ma'){ const n=r.args.length; return x.map((_:any,j:number)=>{ let s=0; for(let q=j-n+1;q<=j;q++) s+=q>=0?x[q]:NaN; return s/n }) } } throw new Error('ref '+JSON.stringify(r)) };
const at=(s:any,j:number)=>typeof s==='number'?s:(s[j]==null?NaN:s[j]);
const check=(t:string,b:any,c:any)=>{ const n=b.C.length-1; if(c.kind==='value'){ const x=at(ser(t,b,c.metric),n); if(!Number.isFinite(x)) return null; return c.op==='gt'?x>c.value:c.op==='lt'?x<c.value:c.op==='ge'?x>=c.value:c.op==='le'?x<=c.value:x>=c.value&&x<=c.value2 }
  if(c.kind==='state'){ const l=ser(t,b,c.lhs),r=ser(t,b,c.rhs),x=at(l,n),y=at(r,n); if(!Number.isFinite(x)||!Number.isFinite(y)) return null; return c.op==='gt'?x>y:x<y }
  const l=ser(t,b,c.signal.lhs),r=ser(t,b,c.signal.rhs); let seen=false; for(let j=n;j>n-c.within;j--){ const a=at(l,j),q=at(l,j-1),y=at(r,j),z=at(r,j-1); if([a,q,y,z].every(Number.isFinite)){ seen=true; if(c.signal.op==='crosses_above'?(a>y&&q<=z):(a<y&&q>=z)) return true } } return seen?false:null };

const M='/tmp/claude-0/s/499767158357/scratchpad/mock/', J=JSON.parse(fs.readFileSync(M+'jobs-v.json','utf8')), R=JSON.parse(fs.readFileSync(M+'r-v.json','utf8')); let n=0,left=0,same=0,off=0;
for(let k=0;k<J.length;k++){ const m=J[k].metric, flow=JSON.stringify(m).includes('"flow"'); if(flow||m.kind==='universe'||m.kind==='xsection') { if(!R[k]?.m) left++; continue } const refused=!R[k]?.m; if(!refused&&(k%37||m.fn&&!['pct_distance','ma'].includes(m.fn))) continue;
  const o:any={m:[],v:[],u:m.fn==='pct_distance'?'%':'dimensionless'}; try{ for(const [t,b] of B){ const x=at(ser(t,b,m),b.C.length-1); if(Number.isFinite(x)){ o.m.push(t); o.v.push(['v',+x.toPrecision(9),o.u]) } } }catch(e){ if(refused) console.log('no',JSON.stringify(m).slice(0,120),String(e).slice(0,100)); continue }
  if(refused){ R[k]=o; n++ } else { const w=new Map(R[k].m.map((t:string,i:number)=>[t,R[k].v[i][1]])); o.m.forEach((t:string,i:number)=>{ if(!w.has(t)) return; Math.abs(o.v[i][1]-(w.get(t) as number))<=1e-6*Math.max(1,Math.abs(o.v[i][1]))?same++:off++ }) } }
fs.writeFileSync(M+'r-v.json',JSON.stringify(R)); console.log('worked out here',n,'still without',left,'| against the worker: same',same,'different',off);
