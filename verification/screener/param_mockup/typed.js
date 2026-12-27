/* ---- numbers a person types (the user 2026-12-25): a limit on any value, and the length of SMA, EMA and RSI ----
   Every stock's value is in the page, so a limit is only a comparison. The three lengths are worked out here from the closing
   prices with the Terminal's own steps (calc/indicators.ts kSma, kEma, kRsi); on the real page each length is a small ready file. */
const OWN=-1,LMAX=250,KEEP=48;
const closes=(()=>{let all=null;return()=>all||(all=D.C.map(([k,s])=>{const b=atob(s),o=[];let i=0,p=0;while(i<b.length){let n=0,m=1,c;do{c=b.charCodeAt(i++);n+=(c&127)*m;m*=128}while(c>127);p+=n%2?-(n+1)/2:n/2;o.push(p/k)}return Float64Array.from(o)}))})();
const steps={
  sma(x,n,o){const N=x.length;let t=0,same=0;for(let i=0;i<N;i++){t+=x[i];same=i&&x[i]===x[i-1]?same+1:1;if(i>=n-1){o(i,same>=n?x[i]:t/n);t-=x[i-n+1]}}},
  ema(x,n,o){const N=x.length;if(N<n)return;const k=2/(n+1);let t=0,flat=true;for(let i=0;i<n;i++){t+=x[i];if(x[i]!==x[0])flat=false}let p=flat?x[0]:t/n;o(n-1,p);for(let i=n;i<N;i++){p=(x[i]-p)*k+p;o(i,p)}},
  rsi(x,n,o){const N=x.length;if(N<=n)return;let g=0,l=0;const r=()=>{const s=g+l;return s<1e-14&&s>-1e-14?0:100*(g/s)};for(let i=1;i<=n;i++){const d=x[i]-x[i-1];d<0?l-=d:g+=d}g/=n;l/=n;o(n,r());for(let i=n+1;i<N;i++){const d=x[i]-x[i-1];l*=n-1;g*=n-1;d<0?l-=d:g+=d;l/=n;g/=n;o(i,r())}}};
/* the last KEEP values of a line, newest last, for every stock */
const lines=new Map();
function line(kind,n){const key=kind+n;let L=lines.get(key);if(!L){L=closes().map(x=>{const y=new Float64Array(KEEP).fill(NaN),from=x.length-KEEP;steps[kind](x,n,(i,v)=>{if(i>=from)y[i-from]=v});return y});if(lines.size>80)lines.delete(lines.keys().next().value);lines.set(key,L)}return L}
let tails=null;const tail=()=>tails||(tails=closes().map(x=>{const y=new Float64Array(KEEP).fill(NaN);for(let i=0;i<KEEP&&i<x.length;i++)y[KEEP-1-i]=x[x.length-1-i];return y}));
const flat=v=>({at:()=>v});
/* bars ago of the last crossing inside the window, or -1 (backtest/src/core/conditions.ts compare) */
const crossed=(a,b,up,w)=>{for(let g=0;g<w;g++){const i=KEEP-1-g;if(i<1)break;const x=a[i],y=b(i),px=a[i-1],py=b(i-1);if(up?px<=py&&x>y:px>=py&&x<y)return g}return -1};
const WD=[1,3,5,10,20],within=a=>WD[a.s[F[a.f].st.findIndex(s=>s.k==='within')]];
const liveKey=(a,k)=>[a.f,k,a.n,a.n2,a.s.join('.'),k===OWN?JSON.stringify(a.o):''].join('|'),made=new Map();
function live(a,k){const key=liveKey(a,k);let r=made.get(key);if(!r){r=liveMake(a,k);if(made.size>900)made.clear();made.set(key,r)}return r}
function liveMake(a,k){const f=F[a.f],L=line(f.live,a.n),p=new Uint8Array(NT),v=new Float64Array(NT).fill(NaN),e=KEEP-1,rsi=f.live==='rsi',t=k===OWN?[a.o.m,a.o.op,a.o.v,a.o.v2]:f.t[k],ev=(u,g)=>({p,c:v,u,g});
  if(t&&(t[1]==='xa'||t[1]==='xb')){for(let i=0;i<NT;i++){const g=crossed(L[i],()=>t[2],t[1]==='xa',within(a));if(g>=0){p[i]=1;v[i]=g}}return ev('b')}
  if(rsi&&!t){for(let i=0;i<NT;i++){const y=L[i],m=j=>{let s=0;for(let q=0;q<14;q++)s+=y[j-q];return s/14};const g=crossed(y,m,true,within(a));if(g>=0){p[i]=1;v[i]=g}}return ev('b')}
  if(rsi)return{...lim(Float64Array.from(L,y=>y[e]),t),u:'n'};
  const C=tail();
  if(t&&t[0]===0)return{...lim(Float64Array.from(L,(y,i)=>(C[i][e]/y[e]-1)*100),t),u:'p'};
  if(k>=8){const M=line(f.live,a.n2);for(let i=0;i<NT;i++){const x=L[i],y=M[i];if(k<10){p[i]=+(k===8?x[e]>y[e]:x[e]<y[e]);v[i]=(x[e]/y[e]-1)*100}else{const g=crossed(x,j=>y[j],k===10,within(a));if(g>=0){p[i]=1;v[i]=g}}}return ev(k<10?'p':'b',1)}
  for(let i=0;i<NT;i++){const y=L[i],c=C[i];if(k<2){p[i]=+(k?c[e]<y[e]:c[e]>y[e]);v[i]=(c[e]/y[e]-1)*100}else if(k<4){const g=crossed(c,j=>y[j],k===2,within(a));if(g>=0){p[i]=1;v[i]=g}}else{p[i]=+(y[e]-y[e-5]>0);v[i]=(c[e]/y[e]-1)*100}}
  return ev(k===2||k===3?'b':'p')}
/* a value against a limit; a stock without the value never passes */
function lim(c,[,op,v,w]){const p=new Uint8Array(NT);for(let i=0;i<NT;i++){const x=c[i];p[i]=+(op==='gt'?x>v:op==='ge'?x>=v:op==='lt'?x<v:op==='le'?x<=v:x>=v&&x<=w)}return{p,c}}
const kept=new Map();
function values(set,i){const k=set+i;if(!kept.has(k)){const s=D.V[set][i];kept.set(k,s==null?null:Float64Array.from(s.split(','),x=>x===''?NaN:+x))}return kept.get(k)}
/* the values of measure m of a filter under its settings; null when the mockup does not hold them */
function column(a,m){const f=F[a.f];if(a.tf){if(a.tf>2||a.s.some((x,i)=>x!==f.st[i].d&&f.st[i].k!=='within')||f.live&&a.n!==f.len)return null;const i=f.v4?.[m];return i==null?null:values(a.tf===1?'h4':'h1',i)}
  const i=f.v[a.s.map((x,j)=>f.st[j].k==='within'?f.st[j].d:x).join('.')+'|'+m];return i==null?null:values('d',i)}
/* ---- a typed limit: how it is read, said and turned into a test ---- */
const isOn=a=>a.sel.length>0&&(a.sel[0]!==OWN||full(a.o));
const full=o=>!!o&&o.v!=null&&(o.op!=='between'||o.v2!=null&&o.v<=o.v2);
const typed=f=>(f.m||[]).map((m,i)=>i).filter(i=>f.m[i].w);
/* what the person sees against what is tested: "at most 5% below the high" is a value above -5; "top 15%" is a rank above 85 */
const flip=(m,op,v)=>v==null?null:m.x==='high'?-v:m.x==='rank'&&op!=='lt'&&op!=='le'?100-v:v;
const opsOf=(f,m)=>{const x=f.m[m];if(x.x==='rank')return[['gt','Top'],['lt','Bottom']];const hi=x.i?'ge':'gt',lo=x.i?'le':'lt',o=x.x==='high'?[[hi,'At most'],[lo,'At least'],['between','Between']]:[[hi,x.i?'At least':'Above'],[lo,x.i?'At most':'Below'],['between','Between']];if(f.live==='rsi')o.push(['xa','Rises above'],['xb','Falls below']);return o};
const same=(f,m,op)=>opsOf(f,m).some(x=>x[0]===op)?op:op==='gt'||op==='ge'?opsOf(f,m)[0][0]:op==='lt'||op==='le'?opsOf(f,m)[1][0]:'between';
const unitOf=(f,m)=>{const x=f.m[m],u=x.u;return x.x==='high'?'% below':u==='p'||x.x==='rank'?'%':u==='x'?'×':u==='t'?'days':''};
/* the numbers in the boxes: those being typed, else the picked ready choice's, else empty */
function boxes(a){const f=F[a.f];if(a.sel[0]===OWN)return a.o;const t=a.sel.length===1&&f.t?.[a.sel[0]];if(t&&f.m[t[0]].w)return{m:t[0],op:same(f,t[0],t[1]),v:t[2],v2:t[3]??null};const m=a.o?.m??typed(f)[0];return{m,op:a.o?.op&&same(f,m,a.o.op)||opsOf(f,m)[0][0],v:null,v2:null}}
const num=(v,u)=>{if(v==null)return'';const s=v<0?'−':'',x=Math.abs(v);if(u==='r'||u==='c')for(const[k,n]of[['T',1e12],['B',1e9],['M',1e6]])if(x>=n)return s+String(+(x/n).toFixed(3))+k;return s+(x>=1000?x.toLocaleString('en-US',{maximumFractionDigits:2}):String(+x.toFixed(4)))};
/* "27,5", "5B", "Rp 500M", "−3" -> a number; null when it is not one */
function read(s){const t=s.trim().replace(/^rp\.?\s*/i,'').replace(/[−–]/g,'-').replace(/\s|%|×/g,'');const m=/^(-?)(\d*(?:[.,]\d+)*[.,]?)([kmbt]?)$/i.exec(t);if(!m||!/\d/.test(m[2]))return null;let d=m[2];
  if(/^\d{1,3}([.,]\d{3}){2,}$/.test(d)||/^\d{1,3},\d{3}$/.test(d))d=d.replace(/[.,]/g,'');else d=d.replace(',','.');const v=+d*({k:1e3,m:1e6,b:1e9,t:1e12}[m[3].toLowerCase()]||1);return Number.isFinite(v)?(m[1]?-v:v):null}
const ownText=a=>{const f=F[a.f],o=a.o,m=f.m[o.m],w=opsOf(f,o.m).find(x=>x[0]===o.op)[1],u=unitOf(f,o.m),z=v=>(m.u==='r'?'Rp ':'')+num(flip(m,o.op,v),m.u);
  let[x,y]=[o.v,o.v2];if(m.x==='high'&&o.op==='between')[x,y]=[y,x];const t=(o.op==='between'?`between ${z(x)} and ${z(y)}`:`${w.toLowerCase()} ${z(x)}`)+(u==='×'?'×':u[0]==='%'?u:u?' '+(o.op!=='between'&&Math.abs(o.v)===1?'day':u):'');return m.l&&typed(f).length>1?`${m.l} ${t}`:t[0].toUpperCase()+t.slice(1)};
/* the box above the ready choices */
function ownBox(f,a,left){const T=typed(f);if(!T.length)return'';const o=boxes(a),m=f.m[o.m],on=a.sel[0]===OWN,u=unitOf(f,o.m),r=a.raw||{},z=v=>num(flip(m,o.op,v),m.u);let[x,y]=[o.v,o.v2];if(m.x==='high'&&o.op==='between')[x,y]=[y,x];
  const box=(k,v,l)=>`<input class="inp num" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-own="${k}" data-u="${a.u}" data-fk="${k}${a.u}" value="${esc(r[k]??z(v))}" placeholder="${m.u==='r'?'5B':'0'}" aria-label="${esc(l)}"${r.bad===k?' aria-invalid="true"':''}>`;
  const sel=(k,opts,v,l)=>`<select class="sel sm" data-${k} data-u="${a.u}" data-fk="${k}${a.u}" aria-label="${l}">${opts.map(([i,t])=>`<option value="${i}"${String(i)===String(v)?' selected':''}>${esc(t)}</option>`).join('')}</select>`;
  return `<div class="ch-h"><span>Type your own limit${u&&o.op==='between'?`, ${u}`:''}</span><span>Stocks left</span></div><div class="own${on&&full(a.o)?' on':''}">${T.length>1?`<div class="ow1">${sel('om',T.map(i=>[i,f.m[i].l]),o.m,'What to limit')}</div>`:''}<div class="ow2">${sel('op',opsOf(f,o.m),o.op,'How to compare')}${box('v',x,o.op==='between'?'From':'Limit')}${o.op==='between'?`<span class="un">to</span>${box('w',y,'To')}`:''}${u&&o.op!=='between'?`<span class="un">${u}</span>`:''}<span class="k${left?'':' z'}">${on?left==null?'–':left:''}</span></div>${r.msg?`<p class="bad" role="alert">${esc(r.msg)}</p>`:''}</div>`}
/* the length boxes of SMA, EMA and RSI */
function lenBox(f,a){const r=a.raw||{},box=(k,l,v)=>`<label class="set"><span>${l}</span><input class="inp num" type="text" inputmode="numeric" autocomplete="off" data-len="${k}" data-u="${a.u}" data-fk="${k}${a.u}" value="${esc(r[k]??v)}"${r.bad===k?' aria-invalid="true"':''}></label>${r.bad===k?`<p class="bad" role="alert">Type a whole number from 1 to ${LMAX}.</p>`:''}`;
  return box('n','Length',a.n)+`<div class="qk" role="group" aria-label="Common lengths">${f.q.map(n=>`<button class="btn xs${n===a.n?' on':''}" type="button" data-ql="${n}" data-u="${a.u}" data-fk="q${n}${a.u}" aria-pressed="${n===a.n}">${n}</button>`).join('')}</div>`+(f.two?box('n2','Second length',a.n2):'')}
/* an instance takes its place among the active filters once it has something to test */
function settle(a){if(!act.includes(a)&&isOn(a)){draft.delete(a.u);const u='a'+uid++;if(openU===a.u)openU=u;a.u=u;act.push(a)}}
function typeOwn(t){const a=ensure(t.dataset.u),f=F[a.f],k=t.dataset.own;if(a.sel[0]!==OWN){a.o={...boxes(a)};a.sel=[OWN]}const m=f.m[a.o.m],s=t.value,r=a.raw={...(a.raw||{}),[k]:s,bad:null,msg:''},v=read(s),x=flip(m,a.o.op,v),hi=m.x==='high'&&a.o.op==='between';
  a.o={...a.o,[(k==='v')!==hi?'v':'v2']:x};if(s.trim()&&v==null&&!/^[-−.,]$|^rp\.?$/i.test(s.trim())){r.bad=k;r.msg=m.u==='r'?'Type an amount, such as 500M, 5B or 1.5T.':'Type a number, such as 27.5.'}
  else if(a.o.op==='between'&&a.o.v!=null&&a.o.v2!=null&&a.o.v>a.o.v2){r.bad=k;r.msg='The first number must be the smaller one.'}
  redraw(a,k)}
function typeLen(t){const a=ensure(t.dataset.u),k=t.dataset.len,s=t.value.trim(),n=+s,r=a.raw={...(a.raw||{}),[k]:t.value,bad:null,msg:''};if(/^\d+$/.test(s)&&n>=1&&n<=LMAX)a[k]=n;else if(s)r.bad=k;redraw(a,k)}
/* draws again and gives the box its caret back; the filter's id changes when it becomes active */
function redraw(a,k){const e=document.activeElement,c=e&&e.selectionStart;settle(a);draw();const n=$(`[data-fk="${k}${a.u}"]`);if(n){n.focus({preventScroll:true});if(c!=null&&n.setSelectionRange)n.setSelectionRange(c,c)}}
function step(t,d){const len=t.dataset.len,v=read(t.value);if(v==null)return;const x=Math.abs(v),q=len?1:/[.,]\d/.test(t.value)||x<1?.1:1;let n;const m=/[kmbt]$/i.exec(t.value.trim());if(m){const b=+t.value.trim().slice(0,-1).replace(',','.').replace('−','-');n=String(+(b+d).toFixed(4))+m[0].toUpperCase()}else n=String(+(v+d*q).toFixed(4));if(len)n=String(Math.min(LMAX,Math.max(1,+n)));t.value=n.replace('-','−');t.dispatchEvent(new Event('input',{bubbles:true}))}
/* a box as it reads when it is left: the number written the page's way */
function tidy(f,a,k){const o=boxes(a),m=f.m[o.m],hi=m.x==='high'&&o.op==='between';return num(flip(m,o.op,(k==='v')!==hi?o.v:o.v2),m.u)}
