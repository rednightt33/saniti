/* mockup of the new Screener page: ready choices and typed numbers (typed.js); the page compares ready values and joins ready lists */
const $=(q,r=document)=>r.querySelector(q),$$=(q,r=document)=>[...r.querySelectorAll(q)];
const NT=D.T.length,esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ic=(n,c='')=>`<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const unb=s=>{const b=atob(s),o=new Uint8Array(NT);for(let i=0;i<NT;i++)o[i]=b.charCodeAt(i>>3)>>(i&7)&1;return o};
const J=new Map();const job=(set,i)=>{const k=set+i;if(!J.has(k)){const j=D.J[set][i];J.set(k,j?{p:unb(j[0]),v:j[1]}:null)}return J.get(k)};
const TF=['Daily','4h','1h','15m','5m'];
const F=D.F;F.forEach((f,i)=>f.i=i);const byId=Object.fromEntries(F.map(f=>[f.id,f]));
/* ---- state ---- */
let act=[],uid=1,logic='all',need=2,keys=[],openU=null,openG=new Set(),q='',tq='',onRow=null,scr=null,mine=[],own='',menu=false;
const blank=f=>({u:'f'+f.i,f:f.i,s:f.st.map(x=>x.d),tf:0,sel:[],ex:0,...(f.live?{n:f.len,n2:50}:{})});
const draft=new Map();                                     // settings touched before a choice is picked
const instOf=u=>act.find(a=>a.u===u)||draft.get(u)||blank(F[+u.slice(1)]);
/* ---- the list of one choice under an instance's settings: null when the mockup has no figures for it ---- */
function look(a,k){const f=F[a.f];
  if(f.calc)return{p:f.calc(k),v:null};
  if(k===OWN&&!full(a.o))return null;
  if(f.live&&!a.tf)return live(a,k);
  const t=k===OWN?[a.o.m,a.o.op,a.o.v,a.o.v2]:f.t?.[k];
  if(t&&t[1][0]!=='x'){const c=column(a,t[0]);return c&&{...lim(c,t),u:f.m[t[0]].u}}
  if(f.live)return liveTf(a,k);
  if(k===OWN)return null;
  if(a.tf){if(a.tf>2||a.s.some((x,i)=>x!==f.st[i].d))return null;const i=(a.tf===1?f.k4:f.k1)?.[k];return i==null?null:job(a.tf===1?'h4':'h1',k===null?0:i)}
  let s=a.s;const w=f.st.length-1;if(w>=0&&f.st[w].k==='within'&&!f.ev[k])s=s.map((x,i)=>i===w?f.st[w].d:x);
  const i=f.keys[s.join('.')+'|'+k];return i==null?null:job('d',i)}
function pass(a,sel=a.sel){const o=new Uint8Array(NT);let any=false;for(const k of sel){const l=look(a,k);if(!l)continue;any=true;for(let i=0;i<NT;i++)o[i]|=l.p[i]}
  if(!any)return null;if(a.ex)for(let i=0;i<NT;i++)o[i]=1-o[i];return o}
const ownPass=()=>{const w=own.toUpperCase().split(/[^A-Z]+/).filter(Boolean);if(!w.length)return null;const s=new Set(w);return Uint8Array.from(D.T,t=>+s.has(t))};
function lists(skip){const L=[];for(const a of act){if(a.u===skip)continue;const p=pass(a);if(p)L.push([a,p])}return L}
const needOf=n=>logic==='all'?n:logic==='any'?Math.min(1,n):Math.min(need,n);
function run(L){const met=new Uint8Array(NT);for(const[,p]of L)for(let i=0;i<NT;i++)met[i]+=p[i];const n=needOf(L.length),o=ownPass(),r=[];for(let i=0;i<NT;i++)if(met[i]>=n&&(!o||o[i]))r.push(i);return{r,met}}
/* SMA, EMA and RSI on 4h and 1h: only the standard lengths are in the mockup */
function liveTf(a,k){const f=F[a.f],w=a.s[0]===f.st[0].d;let j=null;if(k===OWN||f.ev[k]&&!w&&!(k===11&&a.s[0]===4))return null;
  if(f.live==='rsi'||k<8)j=a.n===f.len?k:null;else if(a.n===20&&a.n2===50)j=k===8?8:null;else if(a.n===50&&a.n2===200)j=k===8?9:k===11&&f.live==='sma'&&a.s[0]===4?10:null;
  const i=j==null?null:(a.tf===1?f.k4:f.k1)?.[j];return i==null?null:job(a.tf===1?'h4':'h1',i)}
/* stocks left when this choice is taken, the other filters as they are */
function left(a,k,base){const l=look(a,k);if(!l)return null;const n=needOf(base.L.length+1),o=base.o;let c=0;for(let i=0;i<NT;i++){const p=a.ex?1-l.p[i]:l.p[i];if(base.met[i]+p>=n&&(!o||o[i]))c++}return c}
/* ---- words ---- */
const bars=(t,a)=>a.tf?t.replace(/(\d+)-day/g,'$1-bar').replace(/\bdays?\b/g,m=>m==='day'?'bar':'bars').replace(/(\d+)D percentile/g,'$1-bar percentile').replace(/^Today$/,'This bar'):t;
const cname=(a,k)=>k===OWN?bars(ownText(a),a):bars(F[a.f].c[k].replace('{n}',a.n).replace('{m}',a.n2),a);
const setText=a=>{const f=F[a.f],o=[];f.st.forEach((s,i)=>{if(s.k==='within'){if(a.sel.some(k=>k===OWN?a.o.op[0]==='x':f.ev[k])&&(a.s[i]!==s.d||a.sel[0]===OWN))o.push(bars(s.o[a.s[i]]==='Today'?'Today':'within '+s.o[a.s[i]],a));return}if(a.s[i]!==s.d||s.k==='who'||s.k==='period'&&!f.fix?.[a.sel[0]])o.push(bars(s.o[a.s[i]],a))});if(a.tf)o.push(TF[a.tf]);return o.join(', ')};
const wit=a=>{const f=F[a.f],i=f.st.findIndex(s=>s.k==='within'),t=f.st[i].o[a.s[i]];return bars(t==='Today'?'Today':'within '+t,a).toLowerCase()};
const choice=a=>(a.ex?'Not ':'')+(a.sel.length>2?`${cname(a,a.sel[0])} +${a.sel.length-1}`:a.sel.map(k=>cname(a,k)).join(', '));
/* a typed length is part of the filter's name: RSI 37 */
const fname=a=>{const f=F[a.f];return f.live&&!(f.two&&a.sel[0]>=8)?`${f.n} ${a.n}`:f.n};
/* ---- the filter panel ---- */
const G=D.G;
const hit=f=>{const s=q.trim().toLowerCase();if(!s)return true;const h=(f.n+' '+(f.a||'')+' '+(f.d||'')+' '+f.c.slice(0,12).join(' ')).toLowerCase();return s.split(/\s+/).every(w=>h.includes(w))};
function row(f,a,no){const on=isOn(a),op=openU===a.u,l=on&&pass(a);
  if(f.off)return `<div class="f off"><button class="m" type="button" aria-disabled="true" data-off="${f.i}"><span class="nm">${esc(f.n)}</span><span class="any">No data yet</span></button></div>`;
  const na=on&&!l,cnt=on?`<span class="lf">${na?'–':''}${ic('chev','r')}</span>`:`<span class="any">Any${ic('chev','r')}</span>`;
  return `<div class="f${on?' act':''}${op?' opn':''}"><button class="m" type="button" data-open="${a.u}" data-fk="o${a.u}" aria-expanded="${op}"><span class="nm">${esc(on?fname(a):f.n)}${no>1?` (${no})`:''}${on?`<small>${esc(choice(a))}${setText(a)?` · ${esc(setText(a))}`:''}</small>`:''}</span>${cnt}</button>${on?`<button class="iconbtn sm x" type="button" data-rm="${a.u}" aria-label="Remove ${esc(f.n)}">${ic('x')}</button>`:''}</div>${op?body(f,a):''}`}
function body(f,a){const L=lists(a.u),met=new Uint8Array(NT);for(const[,p]of L)for(let i=0;i<NT;i++)met[i]+=p[i];const base={L,met,o:ownPass()};
  if(f.own)return `<div class="bd"><p class="ds">${esc(f.d)}</p><input class="inp" id="own" value="${esc(own)}" placeholder="BBCA, BMRI, TLKM" aria-label="Your tickers" autocomplete="off" spellcheck="false"></div>`;
  let h=`<div class="bd"><p class="ds">${esc(f.d)}</p>`;
  const sel=(k,l,opts,v,x='')=>`<label class="set"><span>${esc(l)}</span><select class="sel sm" data-set="${k}" data-u="${a.u}" data-fk="s${a.u}${k}">${opts}</select></label>`;
  f.st.forEach((s,i)=>{const o=(t,j)=>`<option value="${j}"${j===a.s[i]?' selected':''}>${esc(bars(t,a))}</option>`;
    if(f.live&&!i)h+=lenBox(f,a);const body=s.nb!=null?s.o.slice(0,s.nb).map(o).join('')+`<optgroup label="One broker">${s.o.slice(s.nb).map((t,j)=>o(t,j+s.nb)).join('')}</optgroup>`:s.o.map(o).join('');h+=sel(i,s.l,body)});
  if(f.tf)h+=sel('tf','Timeframe',TF.map((t,j)=>`<option value="${j}"${j===a.tf?' selected':''}>${t}</option>`).join(''));
  if(f.multi&&f.exc)h+=`<label class="set"><span>Use the list to</span><select class="sel sm" data-set="ex" data-u="${a.u}" data-fk="s${a.u}ex"><option value="0"${a.ex?'':' selected'}>Include</option><option value="1"${a.ex?' selected':''}>Exclude</option></select></label>`;
  const ks=f.c.map((_,k)=>k).map(k=>[k,left(a,k,base)]);let none=ks.every(x=>x[1]==null);
  const ow=ownBox(f,a,a.sel[0]===OWN?left(a,OWN,base):null);h+=ow+`<div class="ch-h"><span>${ow?'Or pick ':'Pick '}${f.multi?'one or more':'a ready one'}</span>${ow?'':'<span>Stocks left</span>'}</div><div class="chs${f.c.length>9?' long':''}" role="${f.multi?'group':'radiogroup'}" aria-label="${esc(f.n)}">`;
  h+=ks.map(([k,n])=>{const on=a.sel.includes(k);return `<button class="c" type="button" role="${f.multi?'checkbox':'radio'}" aria-checked="${on}" data-c="${k}" data-u="${a.u}" data-fk="c${a.u}.${k}"${n==null&&!on?' disabled':''}><span class="mk">${ic('check')}</span><span>${esc(cname(a,k))}${f.ev&&f.ev[k]?` <i>${esc(wit(a))}</i>`:''}</span><span class="k${n?'':' z'}">${n==null?'–':n}</span></button>`}).join('')+'</div>';
  if(ks.some(x=>x[1]==null)||a.sel[0]===OWN&&full(a.o)&&left(a,OWN,base)==null)h+=`<p class="np">${none?'This combination of settings':'A dash'} is not calculated in this mockup.</p>`;
  if(isOn(a)&&!f.multi)h+=`<button class="btn sm again" type="button" data-again="${f.i}">${ic('plus')}Use this filter twice</button>`;
  return h+'</div>'}
function panel(){const b=$('.fp-b'),fk=document.activeElement?.dataset?.fk||(document.activeElement?.id==='own'?'#own':null),st=b.scrollTop,ls=$('.chs.long',b)?.scrollTop;let h='',tot=0;
  G.forEach((g,gi)=>{const fs=F.filter(f=>f.g===gi&&hit(f));if(!fs.length)return;tot+=fs.length;const na=act.filter(a=>F[a.f].g===gi&&isOn(a)).length+(gi===0&&ownPass()?1:0),op=q.trim()?true:openG.has(gi),us=fs.filter(f=>!f.off).length;
    h+=`<div class="gs"><button class="g" type="button" data-g="${gi}" data-fk="g${gi}" aria-expanded="${op}">${ic('chev')}<span>${esc(g)}</span>${na?`<span class="cnt">${na}</span>`:''}<span class="n">${us?us+(us===1?' filter':' filters'):'No data yet'}</span></button>`;
    if(!op){h+='</div>';return}let sg=null;
    for(const f of fs){if(f.sg&&f.sg!==sg){sg=f.sg;h+=`<div class="sg">${esc(sg)}</div>`}
      const m=act.filter(a=>a.f===f.i);if(!m.length)h+=row(f,instOf('f'+f.i),1);else m.forEach((a,i)=>h+=row(f,a,i+1))}h+='</div>'});
  drawing=true;b.innerHTML=h||`<p class="nohit">No filter matches “${esc(q)}”. Try a shorter word, such as “RSI” or “foreign”.</p>`;drawing=false;fitPanel();b.scrollTop=st;if(ls!=null&&$('.chs.long',b))$('.chs.long',b).scrollTop=ls;snug();
  if(fk){const e=fk==='#own'?$('#own'):$(`[data-fk="${CSS.escape(fk)}"]`,b);e?.focus({preventScroll:true})}}
/* whole rows in the filter list too (UI_TABLES_LAYOUT T2): the few px left under the last whole row are shared out over the rows */
function fitPanel(){const b=$('.fp-b'),lg=$('.chs.long',b);
  if(lg){lg.style.maxHeight='';const t=lg.getBoundingClientRect().top+1-lg.scrollTop,y=$$('.c',lg).map(e=>e.getBoundingClientRect().bottom-t).filter(v=>v<=289);if(y.length&&lg.scrollHeight>lg.clientHeight+1)lg.style.maxHeight=Math.max(...y)+2+'px'}
  b.style.removeProperty('--xr');b.style.height='';b.style.flex='';if(innerWidth<900||$('.bd',b)||b.scrollHeight<=b.clientHeight+1)return;
  const st=b.scrollTop;b.scrollTop=0;const t0=b.getBoundingClientRect().top,H=b.clientHeight,all=$$('.g,.sg,.f,.chs:not(.long) .c',b),R=all.map(e=>e.getBoundingClientRect().bottom-t0),n=R.filter(y=>y<=H+.5);
  if(n.length){const els=all.filter((e,i)=>R[i]<=H+.5),end=els[els.length-1];let x=0;for(let k=0;k<5;k++){const d=H-(end.getBoundingClientRect().bottom-t0);if(Math.abs(d)<.2)break;x+=d/els.length;b.style.setProperty('--xr',x.toFixed(3)+'px')}}b.scrollTop=st}
/* ---- figures ---- */
const M='−',nf=(d)=>new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),n1=(v,d)=>(v<0&&+Math.abs(v).toFixed(d)?M:'')+nf(d).format(Math.abs(v));
const pc=(v,d=2)=>v==null?'–':(+Math.abs(v).toFixed(d)?(v>0?'+':M):'')+nf(d).format(Math.abs(v))+'%';
const rp=v=>{if(v==null)return'–';const a=Math.abs(v),u=a>=1e12?['T',1e12]:a>=1e9?['B',1e9]:a>=1e6?['M',1e6]:['',1],x=a/u[1];return(v<0?M:'')+'Rp '+nf(x>=100||!u[0]?0:x>=10?1:2).format(x)+u[0]};
const cls=v=>v>0?'up':v<0?'down':'';
const T1={b:(v,a)=>({s:-v,h:a.tf?(v?`${v} bar${v>1?'s':''} ago`:'this bar'):v?`${v} day${v>1?'s':''} ago`:'latest day'}),d:v=>({s:v,h:pc(v,1),c:cls(v)}),p:(v,a,f)=>({s:v,h:f.sgn||f.live?pc(v,1):n1(v,1)+'%',c:f.sgn||f.live?cls(v):''}),r:(v,a,f)=>({s:v,h:rp(v),c:f.sgn?cls(v):''}),c:(v,a,f)=>({s:v,h:Math.abs(v)<1000?n1(v,Math.abs(v)>=100?0:1):rp(v).replace('Rp ',''),c:f.sgn?cls(v):''}),x:v=>({s:v,h:n1(v,2)+'×'}),t:(v,a)=>({s:v,h:`${nf(0).format(v)} ${a.tf?'bar':'day'}${v===1?'':'s'}`}),n:v=>({s:v,h:Math.abs(v)>=1e6?rp(v).replace('Rp ',''):n1(v,Math.abs(v)>=100?0:Math.abs(v)>=10?1:Math.abs(v)<.1&&v?3:2),c:''})};
function cell(a,i){const f=F[a.f];for(const k of a.sel){const l=look(a,k);if(!l)continue;if(l.c){if(Number.isNaN(l.c[i]))continue;return T1[l.u](l.c[i],a,f)}if(!l.p[i])continue;if(f.attr)return{s:0,h:f.attr(i)};if(!l.v)return{s:1,h:ic('check')};
    if(!l.x){l.x=new Map();const r=l.v.split(',');let j=0;for(let t=0;t<NT;t++)if(l.p[t])l.x.set(t,r[j++])}const r=l.x.get(i),t=r[0],v=+r.slice(1);if(r===''||t==null)return{s:1,h:ic('check')};
    if(T1[t])return T1[t](v,a,f);return{s:1,h:ic('check')}}
  return{s:-Infinity,h:'<span class="nv">–</span>'}}
const spark=i=>{const s=D.sp[i],y=[...s].map(c=>c.charCodeAt(0)-40),n=y.length-1,p=y.map((v,k)=>`${(k/n*72).toFixed(1)},${(20-v/80*18).toFixed(1)}`).join(' ');return `<svg class="spk" viewBox="0 0 72 22" aria-hidden="true"><polyline points="${p}" fill="none" stroke="var(--${y[n]>=y[0]?'up':'down'})" stroke-width="1.4" stroke-linejoin="round"/></svg>`};
const secv=s=>`var(--sec-${s.toLowerCase().replace(/[^a-z]+/g,'-')},var(--text-3))`;
let cols=[],R={r:[],met:null},order=[];
function columns(){const c=[{k:'t',l:'Stock',text:1,left:1,v:i=>D.T[i],h:i=>`<span class="stk"><span class="logo" aria-hidden="true">${D.T[i].slice(0,2)}</span><span><span class="sym">${D.T[i]}</span><span class="sub">${esc(D.N[i])}</span></span></span>`},
  {k:'p',l:'Last',v:i=>D.last[i],h:i=>nf(0).format(D.last[i])},{k:'c',l:'1D',v:i=>D.chg[i],h:i=>`<span class="${cls(D.chg[i])}">${pc(D.chg[i])}</span>`}],
  end=[{k:'g',l:'3 months',v:i=>D.m3[i],h:spark},{k:'a',l:'Value, 20D',v:i=>D.adv[i],h:i=>rp(D.adv[i])},
  {k:'s',l:'Sector',text:1,left:1,v:i=>D.sectors[D.S[i]],h:i=>`<span class="sec"><i style="background:${secv(D.sectors[D.S[i]])}"></i>${esc(D.sectors[D.S[i]])}</span>`}];
  const L=act.filter(a=>isOn(a)&&pass(a)&&!F[a.f].nocol);
  if(logic!=='all'&&lists().length>1)c.push({k:'m',l:'Met',v:i=>R.met[i],h:i=>`${R.met[i]} of ${lists().length}`});
  for(const a of L){const f=F[a.f],w=f.st.findIndex(s=>s.k==='period');c.push({k:'u'+a.u,l:f.live?`${f.sh} ${a.n}${f.two&&a.sel[0]>=8?`/${a.n2}`:''}${a.tf?' · '+TF[a.tf]:''}`:f.sh+(w>=0&&f.fix&&!a.sel.some(k=>f.fix[k])&&/^\d+$/.test(f.st[w].o[a.s[w]])?' '+f.st[w].o[a.s[w]]:'')+(a.tf?' · '+TF[a.tf]:''),v:i=>cell(a,i).s,h:i=>{const x=cell(a,i);return x.c?`<span class="${x.c}">${x.h}</span>`:x.h},tip:fname(a)+': '+choice(a)})}
  return c.concat(end)}
function results(){const L=lists();R=run(L);cols=columns();keys=keys.filter(k=>cols.some(c=>c.k===k.k));
  const s=tq.trim().toUpperCase(),rows=R.r.filter(i=>!s||D.T[i].includes(s)||D.N[i].toUpperCase().includes(s)),by=Object.fromEntries(cols.map(c=>[c.k,c]));
  const cmp=(x,y,{k,dir})=>{const a=by[k].v(x),b=by[k].v(y);if(a===-Infinity||b===-Infinity)return a===b?0:a===-Infinity?1:-1;return(typeof a==='string'?a.localeCompare(b):a-b)*dir};
  order=orderRows(rows,keys,cmp,(x,y)=>R.met[y]-R.met[x]||D.cap[y]-D.cap[x]);
  const n=R.r.length;$('#big').innerHTML=`${n} ${n===1?'stock':'stocks'} <span>of ${NT}</span>`;
  $$('#lg button').forEach(b=>{const on=b.dataset.l===logic;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  $('#need').hidden=logic!=='n';const nn=Math.max(2,L.length);$('#need').innerHTML=Array.from({length:nn-1},(_,i)=>i+2).map(v=>`<option${v===need?' selected':''}>${v}</option>`).join('');
  const A=act.filter(isOn),o=ownPass();
  $('.chips').hidden=!A.length&&!o;$('.chips').innerHTML=A.map(a=>{const ok=pass(a);return `<span class="chip${ok?'':' na'}"><button type="button" data-go="${a.u}" title="${esc(fname(a)+': '+choice(a)+(setText(a)?' · '+setText(a):''))}"><b>${esc(fname(a))}</b> ${esc(choice(a)).replace(/ (\([^)]*\))/g,'<span class="pz"> $1</span>')}${setText(a)?' · '+esc(setText(a)):''}</button><button class="iconbtn sm" type="button" data-rm="${a.u}" aria-label="Remove ${esc(F[a.f].n)}">${ic('x')}</button></span>`}).join('')+(o?`<span class="chip"><button type="button" data-go="f${byId.own.i}"><b>My tickers</b> ${o.reduce((x,y)=>x+y,0)} found</button><button class="iconbtn sm" type="button" data-rmown aria-label="Remove my tickers">${ic('x')}</button></span>`:'');$('#clr').hidden=!A.length&&!o;
  const rk=$('.rk');rk.hidden=!keys.length;rk.innerHTML=keys.length?`${keys.length>1?sortNote(keys,k=>by[k].l):`Sorted by ${by[keys[0].k].l} ${keys[0].dir>0?'↑':'↓'}`} · <button type="button" data-clrsort>Clear sort</button>`:'';
  const tw=$('.tw'),fk=document.activeElement?.dataset?.th;
  if(!order.length){tw.style.cssText='';tw.innerHTML=empty(L,s);cue();$('.ft').hidden=true}
  else{$('.ft').hidden=false;const sx=tw.scrollLeft;
    tw.innerHTML=`<table class="tbl"><thead><tr>${cols.map(c=>{const k=keys.find(x=>x.k===c.k);return `<th scope="col" class="${c.left?'l':''}" aria-sort="${k?(k.dir>0?'ascending':'descending'):'none'}"${c.tip?` title="${esc(c.tip)}"`:''}><button type="button" data-th="${c.k}">${esc(c.l)}<span class="mk2">${sortMark(keys,c.k)}</span></button></th>`}).join('')}</tr></thead><tbody>${order.map((i,j)=>`<tr data-i="${i}" tabindex="${j?-1:0}"${j?' data-rove':''}${i===onRow?' class="on" aria-selected="true"':''}>${cols.map(c=>`<td class="${c.left?'l':''}">${c.h(i)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    $('.ft').innerHTML=`<span>${order.length<n?`${order.length} of ${n} stocks shown`:`${n} ${n===1?'stock':'stocks'}`}${keys.length?'':', largest market cap first'}</span><span>Common stocks from Rp 50, Rp 1B+ traded a day</span>`;fit();tw.scrollLeft=sx;cue();if(fk)$(`[data-th="${fk}"]`,tw)?.focus({preventScroll:true})}
  $('#sheetgo').textContent=`Show ${n} ${n===1?'stock':'stocks'}`;const na=A.length+(o?1:0);$('.fopen').innerHTML=`${ic('filter')}Filters${na?` <span class="cnt">${na}</span>`:''}`;menuDraw()}
function empty(L,s){if(R.r.length&&s)return `<div class="empty"><strong>No stock in this list matches “${esc(tq)}”</strong>Clear the search to see all ${R.r.length}.<div class="row"><button class="btn" type="button" data-clrq>Clear search</button></div></div>`;
  const alt=L.map(([a])=>[a,run(lists(a.u)).r.length]).filter(x=>x[1]).sort((x,y)=>y[1]-x[1]).slice(0,4);
  return `<div class="empty"><strong>No stock passes ${L.length>1?L.length===2?'both filters':`all ${L.length} filters`:'this filter'}</strong>${alt.length&&L.length>1?'Take one filter away to get stocks back:':'Pick a wider choice, or start from a ready screen.'}<div class="row">${alt.length&&L.length>1?alt.map(([a,n])=>`<button class="btn" type="button" data-rm="${a.u}">Without ${esc(fname(a)+(L.filter(x=>x[0].f===a.f).length>1?' '+choice(a):''))}: ${n} ${n===1?'stock':'stocks'}</button>`).join(''):'<button class="btn" type="button" data-clear>Clear all filters</button>'}</div></div>`}
function fit(){const tw=$('.tw'),t=$('table',tw);if(!t)return;tw.style.height='';tw.style.maxHeight='';tw.style.flex='';
  /* equal gaps between a typical row's columns (UI_TABLES_LAYOUT T1, shared/table-fit.ts gapSpread); when the figures do not
     fit, the table keeps its natural width and scrolls sideways under its fixed first column */
  $('colgroup',t)?.remove();t.style.tableLayout='auto';t.style.width='auto';$$('td.pd,th.pd',t).forEach(x=>{x.style.paddingLeft='';x.classList.remove('pd')});
  const hd=[...t.rows[0].cells],rows=[...t.tBodies[0].rows],w=hd.map(c=>c.getBoundingClientRect().width),left=cols.map(c=>!!c.left),wid=c=>{const e=c.firstElementChild;return e&&e.matches('.spk,.stk')?e.getBoundingClientRect().width:textW(c)};
  const med=cols.map((_,c)=>median(rows.map(r=>wid(r.cells[c])))),pl=hd.map(c=>parseFloat(getComputedStyle(c).paddingLeft)),pr=hd.map(c=>parseFloat(getComputedStyle(c).paddingRight));
  const g=gapSpread(w,med,left,Math.max(0,tw.clientWidth-w.reduce((a,b)=>a+b,0)),pl,pr,true),cg=document.createElement('colgroup');
  cg.innerHTML=w.map((x,c)=>`<col style="width:${(x+g.extra[c]).toFixed(2)}px">`).join('');t.prepend(cg);t.style.tableLayout='fixed';t.style.width=Math.max(tw.clientWidth,w.reduce((a,b)=>a+b,0))+'px';
  g.pad.forEach((p,c)=>{if(p>0)[hd[c],...rows.map(r=>r.cells[c])].forEach(x=>{x.style.paddingLeft=pl[c]+p+'px';x.classList.add('pd')})});
  if(innerWidth>=900)fitList(tw)}
const cue=()=>{const t=$('.tw'),w=$('.twx');w.classList.toggle('xs-r',t.scrollLeft+t.clientWidth<t.scrollWidth-1);w.classList.toggle('xs-l',t.scrollLeft>1)};
/* ---- ready screens ---- */
const P=D.P;
const inst=(f,c,st)=>{const a=blank(f);a.sel=[].concat(c);for(const[k,v]of Object.entries(st||{})){if(k==='n'||k==='m'){a[k==='m'?'n2':'n']=v;continue}if(k==='o'){a.o={...v};continue}const i=f.st.findIndex(s=>s.k===k);if(i>=0)a.s[i]=v}return a};
function apply(p){act=p.f.map(([id,c,st,tf])=>{const f=byId[id],a=inst(f,c,st);a.u='a'+uid++;a.tf=tf||0;return a});logic=p.l||'all';need=p.n||2;keys=[];own=p.own||'';scr=p.n0||null;tq='';$('#tq').value='';onRow=null}
const cnt=p=>{const S=[act,logic,need,own];act=p.f.map(([id,c,st])=>{return inst(byId[id],c,st)});logic=p.l||'all';need=p.n||2;own=p.own||'';const n=run(lists()).r.length;[act,logic,need,own]=S;return n};
function menuDraw(){const m=$('.scr');$('#scrb').setAttribute('aria-expanded',menu);m.hidden=!menu;if(!menu)return;
  const it=(p,i,w)=>`<button class="menu-item" type="button" role="menuitem" data-p="${w}${i}"><span><b>${esc(p.n0)}</b><small>${esc(p.d)}</small></span><em>${cnt(p)}</em></button>`;
  m.innerHTML=`<div class="menu-title">My screens</div>${mine.length?mine.map((p,i)=>it(p,i,'m')).join(''):'<p class="none">Nothing saved yet. Set your filters, then press Save screen.</p>'}<div class="menu-title">Ready screens</div>${P.map((p,i)=>it(p,i,'r')).join('')}`}
const snap=n=>({n0:n,d:act.filter(isOn).map(fname).join(', ')||'All stocks',l:logic,n:need,own,f:act.filter(isOn).map(a=>[F[a.f].id,[...a.sel],{...Object.fromEntries(F[a.f].st.map((s,i)=>[s.k,a.s[i]])),...(F[a.f].live?{n:a.n,m:a.n2}:{}),...(a.sel[0]===OWN?{o:{...a.o}}:{})},a.tf])});
let tt;const toast=t=>{const e=$('.toast');e.textContent=t;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,2600)};
const draw=()=>{panel();results()};
function ensure(u){let a=act.find(x=>x.u===u);if(!a){a=draft.get(u);if(!a){a=blank(F[+u.slice(1)]);draft.set(u,a)}}return a}
function goTo(u){const a=act.find(x=>x.u===u),f=a?F[a.f]:F[+u.slice(1)];openG.add(f.g);openU=u;q='';$('#fq').value='';panel();sheet(true);const el=$(`[data-open="${u}"]`),b=$('.fp-b');if(el){const y=el.getBoundingClientRect().top-b.getBoundingClientRect().top+b.scrollTop;b.scrollTop=Math.max(0,y-36);el.focus({preventScroll:true})}}
const sheet=on=>{if(innerWidth<900){$('.fp').classList.toggle('show',on);document.body.style.overflow=on?'hidden':'';if(!on)$('.fopen').focus()}};
document.addEventListener('click',e=>{const b=e.target.closest('button,tr[data-i]');if(menu&&!e.target.closest('.anch')){menu=false;menuDraw()}if(!b)return;const d=b.dataset;
  if(d.g!=null){const g=+d.g;openG.has(g)?openG.delete(g):openG.add(g);panel()}
  else if(d.off!=null)toast(F[+d.off].why);
  else if(d.open){openU=openU===d.open?null:d.open;panel();reveal()}
  else if(d.c!=null){const k=+d.c,a=ensure(d.u),f=F[a.f];a.raw=null;if(a.sel[0]===OWN)a.sel=[];const i=a.sel.indexOf(k);if(f.multi)i<0?a.sel.push(k):a.sel.splice(i,1);else a.sel=i<0?[k]:[];const was=act.includes(a);
    if(a.sel.length&&!was){draft.delete(a.u);const u='a'+uid++,o=a.u;act.push(Object.assign(a,{u}));if(openU===o)openU=u;document.activeElement?.blur();draw();$(`[data-fk="c${u}.${k}"]`)?.focus({preventScroll:true});reveal()}
    else if(!a.sel.length&&was){act=act.filter(x=>x!==a);const u='f'+a.f+(act.some(x=>x.f===a.f)?'':'');if(!act.some(x=>x.f===a.f)){a.u=u;draft.set(u,a);openU=u}draw();$(`[data-fk="c${a.u}.${k}"]`)?.focus({preventScroll:true})}else draw()}
  else if(d.ql){const a=ensure(d.u);a.n=+d.ql;a.raw=null;act.includes(a)?draw():panel()}
  else if(d.rm){const a=act.find(x=>x.u===d.rm);act=act.filter(x=>x!==a);if(openU===d.rm)openU=null;draw()}
  else if(d.rmown!=null){own='';draw()}
  else if(d.again!=null){const a={...blank(F[+d.again]),u:'a'+uid++};act.push(a);openU=a.u;draw();$(`[data-open="${a.u}"]`)?.focus()}
  else if(d.go)goTo(d.go);
  else if(d.clear!=null){act=[];draft.clear();own='';logic='all';keys=[];openU=null;tq='';$('#tq').value='';scr=null;draw()}
  else if(d.l){logic=d.l;draw()}
  else if(d.th){keys=sortClick(keys,d.th,!!cols.find(c=>c.k===d.th).text);results()}
  else if(d.clrsort!=null){keys=[];results()}
  else if(d.clrq!=null){tq='';$('#tq').value='';results()}
  else if(b.id==='scrb'){menu=!menu;menuDraw()}
  else if(d.p){const p=(d.p[0]==='m'?mine:P)[+d.p.slice(1)];apply(p);menu=false;openU=null;act.forEach(a=>openG.add(F[a.f].g));draw();toast(`Screen loaded: ${p.n0}`)}
  else if(b.id==='save'){$('.backdrop').hidden=false;$('#sn').value=scr||'';$('#sn').focus()}
  else if(b.id==='sno')close();
  else if(b.id==='sok')save();
  else if(b.classList.contains('fopen'))sheet(true),$('#fq').focus({preventScroll:true});
  else if(b.id==='sheetx'||b.id==='sheetgo')sheet(false);
  else if(b.matches('tr')){onRow=onRow===+d.i?null:+d.i;$$('.tw tbody tr').forEach(r=>{const on=+r.dataset.i===onRow;r.classList.toggle('on',on);on?r.setAttribute('aria-selected','true'):r.removeAttribute('aria-selected')});if(onRow!=null)toast(`${D.T[onRow]} opens in the Terminal`)}});
const close=()=>{$('.backdrop').hidden=true;$('#save').focus()},save=()=>{const n=$('#sn').value.trim();if(!n){$('#sn').focus();return}const p=snap(n);mine=mine.filter(x=>x.n0!==n).concat(p);scr=n;close();toast(`Saved: ${n}`);menuDraw()};
document.addEventListener('change',e=>{const t=e.target,d=t.dataset;if(t.id==='need'){need=+t.value;draw()}else if(d.om!=null||d.op!=null){const a=ensure(d.u),f=F[a.f],o=boxes(a);a.raw=null;if(d.om!=null)a.o={m:+t.value,op:opsOf(f,+t.value)[0][0],v:null,v2:null};else{const m=f.m[o.m],keep=flip(m,o.op,o.v);a.o={m:o.m,op:t.value,v:flip(m,t.value,keep),v2:t.value==='between'?o.v2:null}}a.sel=[OWN];settle(a);draw();$(`[data-fk="v${a.u}"]`)?.focus({preventScroll:true});reveal()}
  else if(d.set!=null){const a=ensure(d.u);if(d.set==='tf')a.tf=+t.value;else if(d.set==='ex')a.ex=+t.value;else a.s[+d.set]=+t.value;act.includes(a)?draw():panel();reveal()}});
/* a typed box that is left reads the page's way (7.5B, the last good length); a redraw takes the box away too, and is not a leaving */
let drawing=false;document.addEventListener('focusout',e=>{const t=e.target,d=t.dataset||{};if(drawing||d.own==null&&d.len==null)return;const a=ensure(d.u);if(a.raw&&!(d.own!=null&&a.raw.bad)){a.raw=null;const f=F[a.f];t.value=d.len?a[d.len]:tidy(f,a,d.own);if(t.getAttribute('aria-invalid')){t.removeAttribute('aria-invalid');t.closest('.set')?.nextElementSibling?.matches('.bad')&&t.closest('.set').nextElementSibling.remove()}}});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.own)typeOwn(t);else if(t.dataset.len)typeLen(t);else if(t.id==='fq'){q=t.value;$('.fp-b').scrollTop=0;panel()}else if(t.id==='tq'){tq=t.value;results()}else if(t.id==='own'){own=t.value;const s=[t.selectionStart];results();panel();const o=$('#own');o.focus();o.setSelectionRange(s[0],s[0])}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('.backdrop').hidden)close();else if(menu){menu=false;menuDraw();$('#scrb').focus()}else sheet(false)}
  if(e.key==='Enter'){if(e.target.id==='sn'){e.preventDefault();save()}else if(e.target.matches?.('tr[data-i]'))e.target.click()}
  if((e.key==='ArrowDown'||e.key==='ArrowUp')&&e.target.matches?.('.num')){e.preventDefault();step(e.target,e.key==='ArrowUp'?1:-1)}
  if(e.key==='Tab'&&!$('.backdrop').hidden){const f=$$('.dialog input,.dialog button'),i=f.indexOf(document.activeElement),j=(i+(e.shiftKey?-1:1)+f.length)%f.length;e.preventDefault();f[j].focus()}
  if((e.key==='ArrowDown'||e.key==='ArrowUp')&&e.target.matches?.('.c,.menu-item')){const f=$$(e.target.matches('.c')?'.c:not(:disabled)':'.menu-item'),i=f.indexOf(e.target)+(e.key==='ArrowDown'?1:-1);if(f[i]){e.preventDefault();f[i].focus()}}});
/* the open filter is shown whole when the list has the room, under its group's stuck head, and no row half hidden under that head */
function snug(){const bx=$('.fp-b'),bd=$('.bd',bx);if(!bd||innerWidth<900)return;const y=e=>e.getBoundingClientRect(),v=y(bx);bd.style.paddingBottom='';
  const low=$$('.g,.f,.sg',bx).map(y).find(r=>r.top<v.bottom-1&&r.bottom>v.bottom+1);if(low&&y(bd).bottom<=v.bottom+1)bd.style.paddingBottom=parseFloat(getComputedStyle(bd).paddingBottom)+(v.bottom-low.top)+'px'}
function reveal(){const bx=$('.fp-b'),bd=$('.bd',bx),f=bd?.previousElementSibling;if(!bd||innerWidth<900)return;
  const y=e=>e.getBoundingClientRect(),v=y(bx),gh=$('.g',bd.closest('.gs')),over=y(bd).bottom-v.bottom,room=y(f).top-v.top-37;
  if(over>.5&&room>0)bx.scrollTop+=Math.min(over,room);else if(room<0)bx.scrollTop+=room;
  const top=v.top+(y(gh).top<=v.top+1?y(gh).height:0),cut=$$('.g,.f,.sg',bx).filter(e=>e!==gh).map(y).find(r=>r.top<top-1&&r.bottom>top+1);
  if(cut){const d=cut.bottom-top;bx.scrollTop+=y(f).top-d>=top-1?d:cut.top-top}
  snug()}
/* attribute filters */
const mem=(id,L)=>{const f=byId[id];f.c=L.map(x=>x.n);f.calc=k=>L[k].p};
const inSet=ix=>{const o=new Uint8Array(NT);ix.forEach(i=>o[i]=1);return o};
{const S=D.sectors.map((n,k)=>({n,p:Uint8Array.from(D.S,x=>+(x===k))}));mem('sektor',S);byId.sektor.nocol=1;
 const I=[...new Set(D.I)].sort().map(n=>({n,p:Uint8Array.from(D.I,x=>+(x===n))}));mem('industri',I);byId.industri.attr=i=>esc(D.I[i]);
 mem('konglo',D.groups.map(g=>({n:g[0],p:inSet(g[1])})));mem('index_membership',D.index.map(g=>({n:g[0],p:inSet(g[1])})));
 byId.konglo.nocol=byId.index_membership.nocol=1;byId.last.nocol=byId.chg_1d_pct.nocol=byId.adv20_idr.nocol=1}
if(new URLSearchParams(location.search).get('theme')==='dark')document.documentElement.classList.add('dark'),document.documentElement.dataset.theme='dark';
apply(P[0]);openG=new Set([1]);const pq=new URLSearchParams(location.search);
draw();document.fonts?.ready.then(()=>{fit();cue();fitPanel()});let rz;addEventListener('resize',()=>{cancelAnimationFrame(rz);rz=requestAnimationFrame(()=>{if(innerWidth>=900){$('.fp').classList.remove('show');document.body.style.overflow=''}fit();cue();fitPanel()})});
$('.tw').addEventListener('scroll',cue,{passive:true});cue();trackTableRove(window);
