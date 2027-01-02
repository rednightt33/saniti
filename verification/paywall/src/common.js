/* EDGE: what a click on something locked opens. One file stands alone: no page is drawn behind it.
   Put it over a page: whatever is behind the dialog is dimmed and blurred by it. What the person does is told to the page as an event
   on window, 'edge-gate', detail {action, ...}: open, close, register, signin, verify, forgot, resend, plan, pay, paid, support.
   Until those are connected the steps after them are played, nothing is sent and nothing is charged. */
const I={lock:'<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',check:'<path d="m3.5 8.5 3 3 6-7"/>',back:'<path d="M9.5 3.5 5 8l4.5 4.5"/>',x:'<path d="m4 4 8 8M12 4l-8 8"/>',search:'<circle cx="7" cy="7" r="4"/><path d="m10 10 3.5 3.5"/>',chev:'<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>',cal:'<rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/>',menu:'<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>',down:'<path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10"/>',copy:'<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>',warn:'<path d="M8 2.5 14 13H2zM8 6.5v3M8 11.2v.1"/>',clock:'<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.5"/>',sun:'<circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/>'};
const ic=(n,c='')=>`<svg class="ic ${c}" viewBox="0 0 16 16" aria-hidden="true">${I[n]}</svg>`;
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rnd=s=>{let a=[...String(s)].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const pct=v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(2)+'%';
const cls=v=>v>0?'up':v<0?'down':'';

/* the pages of EDGE, in the rail's order; `sample`: an account without a paid plan sees a sample of it, otherwise nothing */
const PAGES=[
 {id:'overview',name:'Overview',sample:1},
 {id:'sector',name:'Sector Analysis',sample:1},
 {id:'watchlist',name:'Watchlist',sample:1},
 {id:'terminal',name:'Terminal',sample:1},
 {id:'screener',name:'Screener',sample:1},
 {id:'radar',name:'Radar',sample:1},
 {id:'corp',name:'Corporate Actions'},
 {id:'pnl',name:'Broker P&L'},
 {id:'leader',name:'Leaderboard'},
 {id:'alerts',name:'Alerts'},
 {id:'pattern',name:'Pattern Scan'},
];
const LINE='<p class="line">Understand the market,<br>understand your edge.</p>';   /* the user 2027-01-02: "logo spt ini bagus" */

/* one screen at a time; "" is closed (a click on the empty page opens it again) */
const S={screen:'',toast:0};
const tell=(action,more={})=>dispatchEvent(new CustomEvent('edge-gate',{detail:{action,...more}}));
function go(s){const from=S.screen;S.screen=s;if(from!==s){scrollTo(0,0);tell(s?'open':'close',{screen:s||from})}try{if(location.hash.slice(1)!==s)history[s&&from?'pushState':'replaceState'](null,'',s?'#'+s:location.pathname+location.search)}catch{}render()}
addEventListener('popstate',()=>{const s=location.hash.slice(1);if(s!==S.screen&&(!s||SCREENS[s])){S.screen=s;render()}});
function draw(){const v=SCREENS[S.screen],ov=$('#ov'),opens=ov.hidden,fu=$('#full'),pop=!!v&&!v.full;ov.hidden=!pop;fu.hidden=!v?.full;fu.innerHTML=v?.full?v.draw():'';document.body.classList.toggle('locked',pop);
 if(pop)ov.innerHTML=`<div class="dlg ${v.size} ${opens?'in':''}" role="dialog" aria-modal="true" aria-labelledby="dt"><button type="button" class="x" data-act="close" aria-label="Close">${ic('x')}</button>${v.draw()}</div>`}
function toast(t){$('.toast')?.remove();document.body.insertAdjacentHTML('beforeend',`<div class="toast" role="status">${ic('check')}${esc(t)}</div>`);clearTimeout(S.toast);S.toast=setTimeout(()=>$('.toast')?.remove(),4200)}
const KEY='edge-auth-monitor-theme',root=document.documentElement;                      /* EDGE's own theme */
function start(first){try{root.classList.toggle('dark',localStorage.getItem(KEY)==='dark')}catch{}
 $('#app').innerHTML='<div id="full" hidden></div><div id="ov" class="ov" hidden></div>';
 document.addEventListener('pointerdown',()=>root.dataset.modality='pointer',true);document.addEventListener('keydown',e=>{root.dataset.modality='keyboard';if(e.key==='Escape'&&S.screen&&!SCREENS[S.screen].full)go('')},true);
 document.addEventListener('click',e=>{if(!S.screen)return go(first);const g=e.target.closest('[data-go]');if(g)return go(g.dataset.go);const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;if(a==='theme'){const d=root.classList.toggle('dark');try{localStorage.setItem(KEY,d?'dark':'light')}catch{}return}if(a==='close')return go('');ACT[a]?.(b,e)});
 const h=location.hash.slice(1);go(SCREENS[h]?h:first)}
