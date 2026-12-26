// the page's own SMA, EMA and RSI against the worker, at fourteen lengths
import fs from 'node:fs'; import vm from 'node:vm';
const D=JSON.parse(fs.readFileSync('data-closes.json')); const T=D.T, NT=T.length, src=fs.readFileSync('typed.js','utf8');
const ctx={D,NT,F:[],atob,console,Float64Array,Uint8Array}; vm.createContext(ctx); vm.runInContext(src+';globalThis.X={line,tail,crossed,KEEP}',ctx); const {line,tail,crossed,KEEP}=ctx.X;
const chk=JSON.parse(fs.readFileSync('chk.json')), R=JSON.parse(fs.readFileSync('r-chk.json')), e=KEEP-1, C=tail(), kind={I01:'sma',I02:'ema',I13:'rsi'};
let n=0,bad=0,vals=0,worst=0,err=0; const ex=[];
chk.forEach((c,q)=>{const r=R[q]; if(!r||r.e){err++; if(err<4)console.log('worker refused',JSON.stringify(c).slice(0,150),r?.e); return}
  const L=line(kind[c.ind],c.n), want=new Map(r.m.map((t,i)=>[t,r.v[i]])), M=c.n2?line(kind[c.ind],c.n2):null; let f;
  if(c.k==='dist'||c.k==='val'){ T.forEach((t,i)=>{const y=L[i][e], x=c.k==='val'?y:(C[i][e]/y-1)*100, w=want.get(t); if(Number.isNaN(x)!==!w){bad++; ex.push([c.ind,c.n,c.k,t,x,w]); return} if(w){vals++; worst=Math.max(worst,Math.abs(x-w[1])/(Math.abs(w[1])+1e-6)); if(Math.abs(x-w[1])>1e-6*Math.max(1,Math.abs(w[1]))) {bad++; ex.push([c.ind,c.n,c.k,t,x,w[1]])}}}); n++; return }
  if(c.k===0)f=i=>C[i][e]>L[i][e]; if(c.k===1)f=i=>C[i][e]<L[i][e]; if(c.k===2)f=i=>crossed(C[i],j=>L[i][j],true,c.w)>=0; if(c.k===3)f=i=>crossed(C[i],j=>L[i][j],false,c.w)>=0;
  if(c.k===7)f=i=>L[i][e]-L[i][e-5]>0; if(c.k===8)f=i=>L[i][e]>M[i][e]; if(c.k===9)f=i=>L[i][e]<M[i][e]; if(c.k===10)f=i=>crossed(L[i],j=>M[i][j],true,c.w)>=0;
  if(c.k===11)f=c.ind==='I13'?i=>crossed(L[i],j=>{let s=0;for(let z=0;z<14;z++)s+=L[i][j-z];return s/14},true,c.w)>=0:i=>crossed(L[i],j=>M[i][j],false,c.w)>=0;
  if(c.k==='xa')f=i=>crossed(L[i],()=>c.v,true,c.w)>=0; if(c.k==='xb')f=i=>crossed(L[i],()=>c.v,false,c.w)>=0;
  const g=T.filter((t,i)=>f(i)), h=T.filter(t=>want.has(t)); n++; const d=[...g.filter(x=>!want.has(x)),...h.filter(x=>!g.includes(x))]; if(d.length){bad++; ex.push([c.ind,c.n,c.k,c.n2,c.w,c.v,d.slice(0,4),g.length,h.length])} });
console.log('tests',n,'wrong',bad,'values compared',vals,'largest relative difference',worst.toExponential(1),'refused by the worker',err); ex.slice(0,12).forEach(x=>console.log(JSON.stringify(x)));
