/* shared by both mockups: the page behind (EDGE's Radar, made-up figures), the dialog in the middle, the reviewer's strip */
const ICONS=__ICONS__;
const MARK='<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#0f1422"/><path d="M13 9.5h7M13 16h5M13 22.5h7" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';
const I={lock:'<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',check:'<path d="m3.5 8.5 3 3 6-7"/>',back:'<path d="M9.5 3.5 5 8l4.5 4.5"/>',x:'<path d="m4 4 8 8M12 4l-8 8"/>',search:'<circle cx="7" cy="7" r="4"/><path d="m10 10 3.5 3.5"/>',chev:'<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>',cal:'<rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/>',menu:'<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>',down:'<path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10"/>',copy:'<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>',warn:'<path d="M8 2.5 14 13H2zM8 6.5v3M8 11.2v.1"/>',clock:'<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.5"/>',sun:'<circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/>'};
const ic=(n,c='')=>`<svg class="ic ${c}" viewBox="0 0 16 16" aria-hidden="true">${I[n]}</svg>`;
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rnd=s=>{let a=[...String(s)].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const pct=v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(2)+'%';
const cls=v=>v>0?'up':v<0?'down':'';

/* the pages of EDGE, in the rail's order; `sample`: an account without a paid plan sees a sample of it, otherwise nothing */
const PAGES=[
 {id:'overview',name:'Overview',sample:1,lead:'What is happening in the market today, before you pick a stock.',pts:['Market map, sector performance and foreign flow','Any period, from one day to a year','Click a sector or a stock for its details']},
 {id:'sector',name:'Sector Analysis',sample:1,lead:'Which sectors lead, which fall behind, and who is buying them.',pts:['Every sector against the IHSG','Sector rotation map','Foreign and domestic flow per sector']},
 {id:'watchlist',name:'Watchlist',sample:1,lead:'The stocks you follow, with the signals that matter to you.',pts:['Your own lists of stocks','Indicators you choose on every stock','Corporate actions and Radar hits marked on the card']},
 {id:'terminal',name:'Terminal',sample:1,lead:'Charts with the flow of brokers and foreign investors beside the price.',pts:['Every IDX stock, from intraday to monthly','Indicators, drawings and saved layouts','Broker activity and the flow timeline']},
 {id:'screener',name:'Screener',sample:1,lead:'Find the stocks that match the conditions you set.',pts:['Ready-made screens to start from','Your own conditions on price, flow and brokers','Save a screen and open it again any day']},
 {id:'radar',name:'Radar',sample:1,lead:'The stocks EDGE\u2019s filters picked up today, and which filters found them.',pts:['All filters, at Loose, Standard or Strict','Results for the newest trading day','Find a stock and see every filter it is in']},
 {id:'corp',name:'Corporate Actions',lead:'Dividends, rights issues, stock splits and meetings in one place.',pts:['Cum, ex, recording and payment dates','Upcoming, running and past events','What each event is worth per share']},
 {id:'pnl',name:'Broker P&L',lead:'What each broker holds of a stock, its average price, and its profit or loss.',pts:['Position and average price per broker','Brokers that are accumulating','Profit and loss over the period you choose']},
 {id:'leader',name:'Leaderboard',lead:'Where the largest flows are, ranked every trading day.',pts:['Stocks with the largest net buying and selling','Foreign, domestic and broker groups side by side','Negotiated and cash market deals']},
 {id:'alerts',name:'Alerts',lead:'EDGE tells you when a stock reaches the level you set.',pts:['Alerts on price, indicators and drawn lines','A message by email when it happens','Every alert in one list']},
 {id:'pattern',name:'Pattern Scan',lead:'Chart patterns found on every stock, with the breakout level marked.',pts:['Daily, 4-hour, 1-hour and 15-minute charts','Wedges, double tops, cups, ranges and more','Target and invalidation drawn on the chart']},
];
const page=id=>PAGES.find(p=>p.id===id);
const LINE='<p class="line">Understand the market,<br>understand your edge.</p>';   /* the user 2027-01-02: "logo spt ini bagus" */

/* the page behind */
function spark(k,up,w=46,h=18){const r=rnd(k),n=14,v=[];let y=0;for(let i=0;i<n;i++){y+=(r()-.5)*2+(up?.28:-.28);v.push(y)}const a=Math.min(...v),b=Math.max(...v);return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" aria-hidden="true"><path d="${v.map((q,i)=>(i?'L':'M')+(i*(w-2)/(n-1)+1).toFixed(1)+' '+(h-2-(q-a)/(b-a||1)*(h-4)).toFixed(1)).join('')}" stroke="var(--${up?'up':'down'})" stroke-width="1.3" stroke-linejoin="round"/></svg>`}
function bars(k,n=24,w=70,h=18){const r=rnd(k);let s='';for(let i=0;i<n;i++){const q=5+r()*12*(.5+Math.sin(i/n*3.1)*.5);s+=`<rect x="${i*w/n}" y="${h-q}" width="${w/n-1}" height="${q}" fill="${i===n-1?'var(--text)':'var(--border-2)'}"/>`}return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${s}</svg>`}
const FILTERS=[['Heavy foreign accumulation',4,-3],['Strengthening foreign flow',14,1],['Concentrated net buying',29,-2],['Foreign accumulation (5D)',20,4],['Quiet accumulation',10,2],['Breakout with volume',7,1]];
const TICK=['BBCA','TLKM','ASII','ANTM','MDKA','ITMG','PGAS','KLBF','UNTR','ICBP','SMGR','INCO','ADRO','BRPT','CPIN','MEDC','EXCL','JSMR','TINS','ELSA','AKRA','BRIS','ISAT','PTBA'];
function stock(k,t){const r=rnd(k+t),v=Math.round((r()*12-5.5)*100)/100,d=2+Math.floor(r()*6);return `<button type="button" class="card scard" data-act="hit"><span class="m">${t[0]}</span><span class="k"><b>${t}</b><span class="${cls(v)}">${pct(v)}</span></span>${spark(k+t,v>0)}<span class="tag ${r()>.75?'new">New':`">Day ${d}`}</span></button>`}
const fcard=(f,el='button')=>`<${el} class="card fcard" ${el==='button'?'type="button" data-act="hit"':''}><span class="t">${bars(f[0],9,20,16)}<b>${f[1]} stocks</b></span><span class="n">${f[0]}</span><span class="b">${bars(f[0]+'x')}<span class="${cls(f[2])}">${f[2]>0?'+':'\u2212'}${Math.abs(f[2])} vs yday</span></span></${el}>`;
function radar(){return `<div class="head"><div><h1>Radar</h1><p>Stocks picked up by the screener library, and which filters found them. Candidates to study, not buy or sell signals.</p></div><div class="actions"><span class="pill"><span class="dot"></span>Prices to Fri 30 Oct</span><span class="pill"><span class="dot"></span>Broker data to Fri 30 Oct</span><button type="button" class="btn" data-act="hit">${ic('cal')}Results for Fri 30 Oct${ic('chev')}</button></div></div>
<div class="card ctl"><button type="button" class="btn pick" data-act="hit">${ic('search')}<b>All stocks</b><span class="g">Universe</span>${ic('chev')}</button>${[['Gate',['Broad','Liquid'],0],['Level',['Loose','Standard','Strict'],1],['Show',['All hits','New today','In 2+ filters'],0]].map(([l,o,n])=>`<span class="f">${l}<span class="seg">${o.map((x,i)=>`<button type="button" class="${i===n?'on':''}" data-act="hit">${x}</button>`).join('')}</span></span>`).join('')}</div>
${FILTERS.map((f,i)=>{const n=i?16:4,r=rnd(f[0]),a=TICK.slice().sort(()=>r()-.5).slice(0,n);return `<div class="rrow">${fcard(f)}<div class="scards">${a.map(t=>stock(f[0],t)).join('')}</div></div>`}).join('')}`}

const themeBtn=(c='btn')=>`<button type="button" class="${c}" data-act="hit" aria-label="Switch theme">${ic('sun')}</button>`;
function shell(active,body,{banner='',av=''}={}){const b=(p)=>`<button type="button" data-act="hit" data-id="${p.id}" class="${p.id===active?'on':''}" aria-label="${esc(p.name)}" title="${esc(p.name)}" ${p.id===active?'aria-current="page"':''}>${ICONS[p.name]}<span>${esc(p.name)}</span></button>`;
 return `<div class="mtop"><button type="button" class="iconbtn" data-act="hit" aria-label="Menu">${ic('menu')}</button>${MARK}<span class="word">EDGE</span><span style="flex:1"></span>${themeBtn('iconbtn')}</div><div class="shell"><nav class="rail" aria-label="Pages">${MARK}${PAGES.map(b).join('')}<hr><button type="button" data-act="hit" aria-label="Switch theme" title="Switch theme">${ic('sun').replace('class="ic "','class="ic" style="width:20px;height:20px"')}<span>Theme</span></button><button type="button" class="av" data-act="hit" aria-label="Account" title="Account">${av||ICONS['Sign in']}<span>${av?'Account':'Sign in'}</span></button></nav><main>${banner}<div class="page">${body}</div></main></div>`}


/* one dialog at a time over the page; "" is the page alone, where any click opens the dialog again */
const S={screen:'',toast:0};
function go(s){S.screen=s;try{if(location.hash.slice(1)!==s)location.hash=s}catch{}render()}
addEventListener('hashchange',()=>{const s=location.hash.slice(1);if(s!==S.screen&&(!s||SCREENS[s]))go(s)});
function draw(title,extra){const v=SCREENS[S.screen],bg=$('#bg'),ov=$('#ov'),opens=ov.hidden;bg.inert=!!v;ov.hidden=!v;document.body.classList.toggle('locked',!!v);
 if(v)ov.innerHTML=`<div class="dlg ${v.size} ${opens?'in':''}" role="dialog" aria-modal="true" aria-labelledby="dt"><button type="button" class="x" data-act="close" aria-label="Close">${ic('x')}</button>${v.draw()}</div>`;
 $('.mock').innerHTML=`<b>${title}</b>${Object.entries(SCREENS).map(([k,q])=>`<button type="button" data-go="${k}" class="${S.screen===k?'on':''}">${q.mock}</button>`).join('')}<i></i><button type="button" data-act="theme">Terang / gelap</button>${v?extra||'':'<i></i><em>Popup ditutup. Klik apa pun di halaman untuk membukanya lagi.</em>'}`;
 $('.mock .on')?.scrollIntoView({block:'nearest',inline:'nearest'})}
function toast(t){$('.toast')?.remove();document.body.insertAdjacentHTML('beforeend',`<div class="toast" role="status">${ic('check')}${esc(t)}</div>`);clearTimeout(S.toast);S.toast=setTimeout(()=>$('.toast')?.remove(),4200)}
function start(first,behind){$('#app').innerHTML=`<div id="bg">${behind}</div><div id="ov" class="ov" hidden></div>`;document.body.insertAdjacentHTML('beforeend','<div class="mock" role="toolbar" aria-label="Kontrol mockup"></div>');
 document.addEventListener('pointerdown',()=>document.documentElement.dataset.modality='pointer',true);document.addEventListener('keydown',e=>{document.documentElement.dataset.modality='keyboard';if(e.key==='Escape'&&S.screen)go('')},true);
 document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)return go(g.dataset.go);const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;if(a==='theme'){document.documentElement.classList.toggle('dark');return}if(a==='close')return go('');ACT[a]?.(b,e)});
 const h=location.hash.slice(1);go(SCREENS[h]?h:first)}
