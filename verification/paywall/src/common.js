/* shared by both mockups: made-up data, the drawings and the strip of the reviewer */
const ICONS=__ICONS__;
const MARK='<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="mk" x1="0" y1="0" x2="1" y2="1"><stop offset=".3" stop-color="#0b0f1a"/><stop offset="1" stop-color="#6b7ea6"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="url(#mk)"/><path d="M13 9.5h7M13 16h5M13 22.5h7" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';
const I={lock:'<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',check:'<path d="m3.5 8.5 3 3 6-7"/>',back:'<path d="M9.5 3.5 5 8l4.5 4.5"/>',x:'<path d="m4 4 8 8M12 4l-8 8"/>',search:'<circle cx="7" cy="7" r="4"/><path d="m10 10 3.5 3.5"/>',chev:'<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>',cal:'<rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/>',menu:'<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>',down:'<path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10"/>',copy:'<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>',warn:'<path d="M8 2.5 14 13H2zM8 6.5v3M8 11.2v.1"/>',clock:'<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.5"/>',sun:'<circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/>'};
const ic=(n,c='')=>`<svg class="ic ${c}" viewBox="0 0 16 16" aria-hidden="true">${I[n]}</svg>`;
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rnd=s=>{let a=[...String(s)].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const pct=v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(2)+'%';
const cls=v=>v>0?'up':v<0?'down':'';

/* the pages of EDGE, in the rail's order; `sample`: an account without a paid plan sees a sample of it, otherwise nothing */
const PAGES=[
 {id:'overview',name:'Overview',sample:1,view:'map',lead:'What is happening in the market today, before you pick a stock.',pts:['Market map, sector performance and foreign flow','Any period, from one day to a year','Click a sector or a stock for its details']},
 {id:'sector',name:'Sector Analysis',sample:1,view:'sector',lead:'Which sectors lead, which fall behind, and who is buying them.',pts:['Every sector against the IHSG','Sector rotation map','Foreign and domestic flow per sector']},
 {id:'watchlist',name:'Watchlist',sample:1,view:'cards',lead:'The stocks you follow, with the signals that matter to you.',pts:['Your own lists of stocks','Indicators you choose on every stock','Corporate actions and Radar hits marked on the card']},
 {id:'terminal',name:'Terminal',sample:1,view:'candle',lead:'Charts with the flow of brokers and foreign investors beside the price.',pts:['Every IDX stock, from intraday to monthly','Indicators, drawings and saved layouts','Broker activity and the flow timeline']},
 {id:'screener',name:'Screener',sample:1,view:'rows',lead:'Find the stocks that match the conditions you set.',pts:['Ready-made screens to start from','Your own conditions on price, flow and brokers','Save a screen and open it again any day']},
 {id:'radar',name:'Radar',sample:1,view:'cards',lead:'The stocks EDGE\u2019s filters picked up today, and which filters found them.',pts:['All filters, at Loose, Standard or Strict','Results for the newest trading day','Find a stock and see every filter it is in']},
 {id:'corp',name:'Corporate Actions',view:'events',lead:'Dividends, rights issues, stock splits and meetings in one place.',pts:['Cum, ex, recording and payment dates','Upcoming, running and past events','What each event is worth per share']},
 {id:'pnl',name:'Broker P&L',view:'bars',lead:'What each broker holds of a stock, its average price, and its profit or loss.',pts:['Position and average price per broker','Brokers that are accumulating','Profit and loss over the period you choose']},
 {id:'leader',name:'Leaderboard',view:'bars',lead:'Where the largest flows are, ranked every trading day.',pts:['Stocks with the largest net buying and selling','Foreign, domestic and broker groups side by side','Negotiated and cash market deals']},
 {id:'alerts',name:'Alerts',view:'alert',lead:'EDGE tells you when a stock reaches the level you set.',pts:['Alerts on price, indicators and drawn lines','A message by email when it happens','Every alert in one list']},
 {id:'pattern',name:'Pattern Scan',view:'pattern',lead:'Chart patterns found on every stock, with the breakout level marked.',pts:['Daily, 4-hour, 1-hour and 15-minute charts','Wedges, double tops, cups, ranges and more','Target and invalidation drawn on the chart']},
];
const page=id=>PAGES.find(p=>p.id===id);

/* drawings: svg text, no library */
function spark(k,up,w=46,h=18){const r=rnd(k),n=14,v=[];let y=0;for(let i=0;i<n;i++){y+=(r()-.5)*2+(up?.28:-.28);v.push(y)}const a=Math.min(...v),b=Math.max(...v);return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><path d="${v.map((q,i)=>(i?'L':'M')+(i*(w-2)/(n-1)+1).toFixed(1)+' '+(h-2-(q-a)/(b-a||1)*(h-4)).toFixed(1)).join('')}" stroke="var(--${up?'up':'down'})" stroke-width="1.3" stroke-linejoin="round"/></svg>`}
function bars(k,n=24,w=70,h=18){const r=rnd(k);let s='';for(let i=0;i<n;i++){const q=5+r()*12*(.5+Math.sin(i/n*3.1)*.5);s+=`<rect x="${i*w/n}" y="${h-q}" width="${w/n-1}" height="${q}" fill="${i===n-1?'var(--text)':'var(--border-2)'}"/>`}return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${s}</svg>`}
function series(k,n,path){const r=rnd(k),o=[];let p=path?path(0):100;for(let i=0;i<n;i++){const t=path?path(i/(n-1)):p+(r()-.46)*2.2,op=i?o[i-1].c:t,c=t+(r()-.5)*(path?1.1:1.6);o.push({o:op,c,h:Math.max(op,c)+r()*1.1,l:Math.min(op,c)-r()*1.1});p=c}return o}
function candles(d,{w=560,h=250,flow=0,over=()=>'',scale=44,pad=0}={}){
 const ph=flow?h-82:h-18,a=Math.min(...d.map(x=>x.l))-pad,b=Math.max(...d.map(x=>x.h))+pad,iw=w-scale,X=i=>(i+.5)*iw/d.length,Y=v=>8+(b-v)/(b-a)*(ph-16),bw=Math.max(2,iw/d.length-2.4);
 let s='';for(let i=0;i<4;i++){const v=a+(b-a)*(i+.5)/4;s+=`<path d="M0 ${Y(v).toFixed(1)}H${iw}" stroke="var(--chart-grid)"/><text x="${w}" y="${(Y(v)+3.5).toFixed(1)}" text-anchor="end">${(Math.round(v*80/5)*5).toLocaleString('en-US')}</text>`}
 d.forEach((x,i)=>{const u=x.c>=x.o,c=`var(--${u?'up':'down'})`;s+=`<path d="M${X(i).toFixed(1)} ${Y(x.h).toFixed(1)}V${Y(x.l).toFixed(1)}" stroke="${c}"/><rect x="${(X(i)-bw/2).toFixed(1)}" y="${Y(Math.max(x.o,x.c)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,Math.abs(Y(x.o)-Y(x.c))).toFixed(1)}" fill="${c}"/>`});
 if(flow){const r=rnd('flow'+d.length),z=h-28;s+=`<path d="M0 ${ph}H${iw}" stroke="var(--border)"/><text x="0" y="${ph+13}">Foreign net</text><path d="M0 ${z}H${iw}" stroke="var(--chart-base)"/>`;d.forEach((x,i)=>{const v=(x.c-x.o)*5+(r()-.42)*14,q=Math.min(24,Math.abs(v)*1.5);s+=`<rect x="${(X(i)-bw/2).toFixed(1)}" y="${(v>0?z-q:z).toFixed(1)}" width="${bw.toFixed(1)}" height="${q.toFixed(1)}" fill="var(--${v>0?'up':'down'})"/>`})}
 return `<svg class="ch" viewBox="0 0 ${w} ${h}" role="img" aria-label="Sample price chart">${s}${over(X,Y,iw)}</svg>`}

const FILTERS=[['Heavy foreign accumulation',4,-3],['Strengthening foreign flow',14,1],['Concentrated net buying',29,-2],['Foreign accumulation (5D)',20,4],['Quiet accumulation',10,2],['Breakout with volume',7,1]];
const TICK=['BBCA','TLKM','ASII','ANTM','MDKA','ITMG','PGAS','KLBF','UNTR','ICBP','SMGR','INCO','ADRO','BRPT','CPIN','MEDC','EXCL','JSMR','TINS','ELSA','AKRA','BRIS','ISAT','PTBA'];
function stock(k,t){const r=rnd(k+t),v=Math.round((r()*12-5.5)*100)/100,d=2+Math.floor(r()*6);return `<div class="card scard"><span class="m">${t[0]}</span><span class="k"><b>${t}</b><span class="${cls(v)}">${pct(v)}</span></span>${spark(k+t,v>0)}<span class="tag ${r()>.75?'new">New':`">Day ${d}`}</span></div>`}
const fcard=f=>`<div class="card fcard"><span class="t">${bars(f[0],9,20,16)}<b>${f[1]} stocks</b></span><span class="n">${f[0]}</span><span class="b">${bars(f[0]+'x')}<span class="${cls(f[2])}">${f[2]>0?'+':'\u2212'}${Math.abs(f[2])} vs yday</span></span></div>`;
const themeBtn=()=>`<button type="button" class="btn sq" data-act="theme" aria-label="Switch theme">${ic('sun')}</button>`;
/* one screen at a time; the address's # keeps the browser's Back working */
const S={screen:'',toast:0};
function go(s,why){S.screen=s;try{if(location.hash.slice(1)!==s)location.hash=s}catch{}render();if(!why)scrollTo(0,0)}
addEventListener('hashchange',()=>{const s=location.hash.slice(1);if(SCREENS[s]&&s!==S.screen)go(s)});
function toast(t){$('.toast')?.remove();document.body.insertAdjacentHTML('beforeend',`<div class="toast" role="status">${ic('check')}${esc(t)}</div>`);clearTimeout(S.toast);S.toast=setTimeout(()=>$('.toast')?.remove(),4200)}
function mock(title,extra=''){$('.mock').innerHTML=`<b>${title}</b>${Object.entries(SCREENS).filter(([,v])=>v.mock).map(([k,v])=>`<button type="button" data-go="${k}" class="${S.screen===k?'on':''}">${v.mock}</button>`).join('')}${extra}`;$('.mock .on')?.scrollIntoView({block:'nearest',inline:'nearest'})}
function start(first){document.body.insertAdjacentHTML('beforeend','<div class="mock" role="toolbar" aria-label="Kontrol mockup"></div>');
 document.addEventListener('pointerdown',()=>document.documentElement.dataset.modality='pointer',true);document.addEventListener('keydown',()=>document.documentElement.dataset.modality='keyboard',true);
 document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)return go(g.dataset.go);const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;if(a==='theme'){document.documentElement.classList.toggle('dark');return}if(a==='out'){toast('Kembali ke halaman EDGE sebelumnya (di luar mockup)');return}ACT[a]?.(b,e)});
 const h=location.hash.slice(1);go(SCREENS[h]?h:first)}
