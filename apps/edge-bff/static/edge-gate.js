/* What a press on something closed opens, and the page of the plans: the two designs the user approved (2027-01-02: "pakai yang ini"; verification/paywall/final_1_guest_v11.html, final_2_user_free_v11.html), loaded by
   edge-app.js when the first one is asked. One layer of the shell blurs and darkens the page behind, which stays as it is and takes no press until the box is closed (`inert`); then the focus goes back to where the press was.
   The words are EdgeLabels.gate. What an account step does and what a refusal says come from edge-app.js (`o.auth`), as on the account pages: one logic for both. The figures of the Money Flow picture are made up.
   Its style stands here, every class with g- and every rule inside .gate: it changes nothing else of EDGE. */
window.EdgeGate = (() => {
'use strict';
const W = () => window.EdgeLabels.gate, esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])), fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const ICON = {check:'<path d="m3.5 8.5 3 3 6-7"/>', x:'<path d="m4 4 8 8M12 4l-8 8"/>', sun:'<circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/>',
  eye:'<path d="M2 2.5l12 11M6.6 4A6.6 6.6 0 0 1 8 3.8c3.6 0 5.7 2.9 6.3 4.2a8 8 0 0 1-1.9 2.4M4.1 5.1A8 8 0 0 0 1.7 8c.6 1.3 2.7 4.2 6.3 4.2a6.7 6.7 0 0 0 2.7-.6M6.7 6.8a1.8 1.8 0 0 0 2.5 2.5"/>'};
const ic = n => `<svg class="g-ic" viewBox="0 0 16 16" aria-hidden="true">${ICON[n]}</svg>`, line = () => `<p class="g-line">${W().line.map(esc).join('<br>')}</p>`, small = () => innerWidth <= 760;
/* the picture: made-up prices and flow; the band is the mean of the 120 days before, one standard deviation each way */
const cls = v => v > 0 ? 'g-up' : v < 0 ? 'g-down' : '', pct = v => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(1) + '%';
const rnd=s=>{let a=[...String(s)].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
let drawn = null; const flow = () => drawn ||= (() => { const MF=(()=>{const r=rnd('money flow tlkm 3'),P=120,N=190,lerp=(key,i)=>{let k=1;while(key[k][0]<i)k++;const[a,b]=[key[k-1],key[k]],u=(i-a[0])/(b[0]-a[0]);return a[1]+(b[1]-a[1])*(u*u*(3-2*u))},tick=x=>Math.round(x/10)*10;
 const pk=[[0,2680],[9,2760],[18,2610],[27,2700],[36,2860],[41,3190],[46,3060],[54,3120],[62,2980],[68,2900],[74,3160],[82,3360],[90,3420],[98,3300],[106,3340],[112,3640],[114,3240],[121,3330],[127,3350],[134,2980],[141,3060],[149,2760],[154,2620],[158,2440],[163,2660],[169,2520],[176,2640],[183,2600],[189,2650]];
 const fk=[[0,-9],[6,-20],[13,-6],[21,5],[30,15],[40,35],[50,12],[57,-7],[65,5],[71,16],[79,36],[88,43],[99,23],[111,3],[119,-7],[126,3],[133,-10],[142,-33],[150,-44],[159,-35],[168,-18],[175,-6],[183,-3],[189,2]];
 const pre=Array.from({length:P},(_,i)=>10*Math.sin(i/8.5)+5*Math.sin(i/3.7)+(r()-.5)*3),v=pre.concat(Array.from({length:N},(_,i)=>lerp(fk,i)+(r()-.5)*2.4)),up=[],lo=[],f=v.slice(P);
 for(let t=P;t<P+N;t++){const w=v.slice(t-P,t),m=w.reduce((a,b)=>a+b)/P,s=Math.sqrt(w.reduce((a,b)=>a+(b-m)**2,0)/P);up.push(m+s);lo.push(m-s)}
 const c=[],o=[],h=[],l=[];for(let i=0;i<N;i++){const q=tick(lerp(pk,i)+(r()-.5)*46),p=i?tick(c[i-1]+(r()-.5)*24):q-20;c.push(q);o.push(p);h.push(Math.max(p,q)+tick(r()*38));l.push(Math.min(p,q)-tick(r()*38))}
 const t=[],d=new Date('2026-12-30T00:00:00Z');for(let i=0;i<N;i++){while([0,6].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()-1);t.unshift(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()-1)}
 const out=i=>f[i]>up[i]&&f[i]>0?1:f[i]<lo[i]&&f[i]<0?-1:0,back=(s,a,b)=>{let k=a;for(let i=a+1;i<=b;i++)if(out(i-1)===s&&out(i)!==s)k=i;return k},ext=(s,a,b)=>{let k=a;for(let i=a;i<=b;i++)if(s*f[i]>s*f[k])k=i;return k};
 return{N,t,o,h,l,c,f,up,lo,out,top:ext(1,70,111),first:(()=>{let k=70;while(out(k)!==1)k++;return k+2})(),fade:back(1,70,111),low:ext(-1,134,175),ease:back(-1,134,180)}})(); return MF})();
function mfl({w=790,h=270,from=0,to,on,marks=[],arrows=[]}={}){const MF=flow();to??=MF.N-1;const ax=40,iw=w-ax,n=to-from+1,X=i=>(i-from+.5)*iw/n,bw=Math.max(1.3,iw/n*.66),f=x=>x.toFixed(1),ph=(h-18)*.49,y0=ph+18,fh=h-26-y0,D=Array.from({length:n},(_,k)=>from+k),dim=i=>on&&(i<on[0]||i>on[1])?' opacity=".2"':'';
 const a=Math.min(...D.map(i=>MF.l[i]))-30,b=Math.max(...D.map(i=>MF.h[i]))+30,Y=v=>(b-v)/(b-a)*ph,m=Math.max(...D.map(i=>Math.max(Math.abs(MF.f[i]),Math.abs(MF.up[i]),Math.abs(MF.lo[i]))))*1.06,Z=v=>y0+(m-v)/(2*m)*fh;let s='';
 for(let v=Math.ceil(a/200)*200;v<b;v+=200)if(Y(v)>7)s+=`<path d="M0 ${f(Y(v))}H${iw}" class="g-g"/><text x="${w}" y="${f(Y(v)+3.5)}" text-anchor="end">${v.toLocaleString('en-US')}</text>`;
 if(on)s+=`<rect x="${f(X(on[0])-iw/n/2)}" y="0" width="${f(X(on[1])-X(on[0])+iw/n)}" height="${f(h-18)}" class="g-zn"/>`;
 for(const i of D){const c=`var(--${MF.c[i]>=MF.o[i]?'up':'down'})`;s+=`<g${dim(i)}><path d="M${f(X(i))} ${f(Y(MF.h[i]))}V${f(Y(MF.l[i]))}" stroke="${c}"/><rect x="${f(X(i)-bw/2)}" y="${f(Y(Math.max(MF.o[i],MF.c[i])))}" width="${f(bw)}" height="${f(Math.max(1,Math.abs(Y(MF.o[i])-Y(MF.c[i]))))}" fill="${c}"/></g>`}
 for(const i of D){const v=MF.f[i],k=MF.out(i);s+=`<rect x="${f(X(i)-bw/2)}" y="${f(Math.min(Z(v),Z(0)))}" width="${f(bw)}" height="${f(Math.max(.8,Math.abs(Z(v)-Z(0))))}" class="g-${v>0?k?'g2':'g1':k?'r2':'r1'}"${dim(i)}/>`}
 for(const q of [MF.up,MF.lo])s+=`<path d="${D.map((i,k)=>(k?'L':'M')+f(X(i))+' '+f(Z(q[i]))).join('')}" class="g-bn"/>`;s+=`<path d="M0 ${f(Z(0))}H${iw}" class="g-ze"/>`;
 const lim=MF.up[to];s+=`<text x="${w}" y="${f(Z(lim)+3.5)}" text-anchor="end">${W().band}</text>`;
 for(const[p,q]of arrows){const u=MF.f[p]>0?-9:9,x1=X(p)+3,y1=Z(MF.f[p])+u,x2=X(q)+iw/n*3,y2=Z(MF.f[q])+u,g=Math.atan2(y2-y1,x2-x1),e=(t,r=7)=>`${f(x2-r*Math.cos(g+t))} ${f(y2-r*Math.sin(g+t))}`;s+=`<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}M${e(.5)}L${f(x2)} ${f(y2)}L${e(-.5)}" class="g-ar"/>`}
 for(const[i,t]of marks){const top=Math.max(11,Y(MF.h[i])-18);s+=`<path d="M${f(X(i))} ${f(top)}V${f(Z(MF.f[i]))}" class="g-mk2"/><circle cx="${f(X(i))}" cy="${f(top)}" r="10" class="g-mc"/><text x="${f(X(i))}" y="${f(top+4)}" text-anchor="middle" class="g-mt">${t}</text>`}
 let last=-99;for(const i of D)if(i>from&&MF.t[i].slice(5,7)!==MF.t[i-1].slice(5,7)&&X(i)-last>44&&X(i)<iw-12&&X(i)>10){last=X(i);s+=`<text x="${f(X(i))}" y="${h-4}" text-anchor="middle">${new Date(MF.t[i]).toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'}).replace('Sept','Sep')}</text>`}
 return `<div class="g-fl" data-from="${from}" data-n="${n}" data-iw="${iw}" data-w="${w}"><svg class="g-mf" viewBox="0 0 ${w} ${h}" role="img" aria-label="${W().chart}">${s}<path class="g-xh" d=""/></svg><div class="g-ctip" hidden></div></div>`}
const field = (id, label, o = {}) => `<div class="g-af" data-f="${o.as || id}"><label for="gate-${id}">${esc(label)}</label>${o.pw ? `<div class="g-pw"><input id="gate-${id}" type="password" autocomplete="${o.ac || 'new-password'}" maxlength="256"><button type="button" data-act="show">${esc(W().show)}</button></div>`
  : `<input id="gate-${id}" type="${o.type || 'text'}" autocomplete="${o.ac || 'off'}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.im ? `inputmode="${o.im}"` : ''} ${o.more || ''}>`}<small ${o.hint ? '' : 'hidden'} data-hint="${esc(o.hint || '')}">${esc(o.hint || '')}</small></div>`;
const top = (t, l = '') => `${line()}<h1 id="gate-title">${esc(t)}</h1>${l ? `<p class="g-lead">${l}</p>` : ''}`, link = (go, t) => `<button type="button" class="g-tl2" data-go="${go}">${esc(t)}</button>`, mid = h => `<p class="g-mid">${h}</p>`;
const form = (key, body, submit) => `<form novalidate data-form="${key}">${body}<p class="g-err" role="alert" hidden></p><button class="g-go" type="submit">${esc(submit)}</button></form>`;
// each screen of an account step; `s` what the box holds: {open: registration is open, email, notice, taken}
const SCREENS = {
  register: s => { const L = W().register, F = W().fields; return top(L.title) + form('register', `<div class="g-pair">${field('first', F.first, {ac:'given-name', as:'first_name'})}${field('last', F.last, {ac:'family-name', as:'last_name'})}</div>${field('user', F.username, {ac:'username', hint:F.usernameHint, as:'username', more:'maxlength="30" autocapitalize="none"'})}${field('email', F.email, {type:'email', ac:'email'})}${field('phone', F.phone, {type:'tel', ac:'tel', im:'tel', ph:F.phoneHint})}<div class="g-pair">${field('pass', F.password, {pw:1, hint:F.passwordHint, as:'password'})}${field('again', F.repeat, {pw:1, as:'password_repeat'})}</div>`, L.submit) + mid(`${esc(L.have)} ${link('signin', W().signin.submit)}`) },
  signin: s => { const L = W().signin, F = W().fields; return top(L.title, esc(L.lead)) + (s.notice ? `<p class="g-note" role="status">${esc(s.notice)}</p>` : '') + form('signin', field('login', F.login, {ac:'username', more:'autocapitalize="none"'}) + field('spass', F.password, {pw:1, ac:'current-password'}) + `<div class="g-end">${link('forgot', L.forgot)}</div>`, L.submit) + mid(s.open ? `${esc(L.none)} ${link('register', W().register.submit)}` : esc(L.closed)) },
  verify: s => { const L = W().verify, F = W().fields; return top(L.title, fill(esc(L.lead), {email:`<b>${esc(s.email)}</b>`})) + form('verify', (s.taken ? field('newuser', F.newUsername, {ac:'username', hint:F.usernameHint, as:'username', more:'maxlength="30" autocapitalize="none"'}) : '') + field('code', F.code, {ac:'one-time-code', im:'numeric', more:'class="g-code" maxlength="6"'}), L.submit) + mid('<span data-resend></span>') + `<p class="g-mid g-near">${link('register', L.other)}</p>` },
  forgot: () => { const L = W().forgot; return top(L.title, esc(L.lead)) + form('forgot', field('femail', W().fields.email, {type:'email', ac:'email', as:'email'}), L.submit) + mid(link('signin', L.back)) },
  reset: s => { const L = W().reset, F = W().fields; return top(L.title, fill(esc(W().verify.lead), {email:`<b>${esc(s.email)}</b>`})) + form('reset', field('code', F.code, {ac:'one-time-code', im:'numeric', more:'class="g-code" maxlength="6"'}) + `<div class="g-pair">${field('pass', F.newPassword, {pw:1, hint:F.passwordHint, as:'password'})}${field('again', F.repeat, {pw:1, as:'password_repeat'})}</div>`, L.submit) + mid('<span data-resend></span>') + `<p class="g-mid g-near">${link('signin', W().forgot.back)}</p>` },
  done: s => { const L = W().done; return `<div class="g-okb">${ic('check')}</div><h1 id="gate-title">${esc(L.title)}</h1><p class="g-lead">${fill(esc(L.lead), {email:`<b>${esc(s.email)}</b>`})}</p><button type="button" class="g-go g-alone" data-act="close">${esc(L.go)}</button>` },
  flow: () => { const L = W().flow, M = flow(); return `<div class="g-o"><div class="g-top0 g-q0">${line()}<h1 id="gate-title" class="g-dt">${esc(L.title)}</h1><p class="g-lead">${esc(L.lead)}</p></div><div class="g-wd"><div class="g-cap"><span class="g-lgo" aria-hidden="true"><i></i></span><span class="g-ast" role="img" aria-label="${esc(L.hidden)}">****</span><button type="button" class="g-eye" data-act="eye" aria-label="${esc(L.eye)}">${ic('eye')}</button><span class="g-peek" role="status" hidden>${esc(L.peek)}</span></div>${mfl({...(small() ? {w:340, h:204} : {w:790, h:260}), marks:[[M.first, 1], [M.fade, 2], [M.ease, 3]], arrows:[[M.top, M.fade], [M.low, M.ease]]})}</div><div class="g-c3 g-nm">${L.steps.map(([b, p], i) => `<div><b><i>${i + 1}</i>${esc(b)}</b><p>${esc(p)}</p></div>`).join('')}</div><div class="g-foot"><p class="g-asof">${esc(L.made)}</p><div class="g-acts"><button type="button" class="g-btn g-lg g-primary" data-act="plans">${esc(L.plans)}</button><button type="button" class="g-btn g-lg" data-act="close">${esc(L.later)}</button></div></div></div>` },
};
const PAGES = ['overview', 'sector', 'watchlist', 'terminal', 'screener2', 'radar', 'corp_actions', 'broker_pnl', 'leaderboard', 'alerts', 'pattern_scan'];
// the page of the plans: what each plan holds and costs is not decided, so the table says one "Coming soon" (the user 2027-01-02: "no 4 di isi coming soon saja semua") and no plan can be chosen
const plansPage = (names, year) => { const L = W().plans, per = L.per[year ? 1 : 0], plan = (k, p) => `<section class="g-plan"><h2>${esc(p.name)}${k ? '' : `<span class="g-pill">${esc(L.current)}</span>`}</h2><p class="g-for">${esc(p.text)}</p><div class="g-pr">${esc(p.price)}</div><div class="g-per">${esc(k ? fill(L.priceFor, {per}) : p.per)}</div>${k ? `<button type="button" class="g-btn g-lg g-primary" disabled>${esc(fill(L.choose, {name:p.name}))}</button>` : `<button type="button" class="g-btn g-lg" data-act="close">${esc(L.stay)}</button>`}</section>`;
  return `<div class="g-flow"><header class="g-flow-top"><button type="button" class="g-brand" data-act="close" aria-label="${esc(L.back)}">${line()}</button><ol class="g-steps" aria-label="${esc(L.steps)}">${L.stepList.map((x, i) => `<li class="${i ? '' : 'g-on'}" ${i ? '' : 'aria-current="step"'}><span class="g-n">${i + 1}</span><span class="g-lb">${esc(x)}</span></li>`).join('')}</ol><span class="g-r"><button type="button" class="g-btn g-sq" data-act="theme" aria-label="${esc(L.theme)}">${ic('sun')}</button><button type="button" class="g-btn g-sq" data-act="close" aria-label="${esc(W().close)}">${ic('x')}</button></span></header><div class="g-wrap"><h1 id="gate-title">${esc(L.title)}</h1><div class="g-sub"><p>${esc(L.lead)}</p></div><div class="g-card g-clip"><div class="g-plans"><div class="g-per0"><b>${esc(L.period)}</b><span class="g-seg" role="group" aria-label="${esc(L.period)}">${L.periods.map((x, i) => `<button type="button" data-act="period" data-id="${i}" class="${i === +year ? 'g-on' : ''}" aria-pressed="${i === +year}">${esc(x)}</button>`).join('')}</span><p>${esc(L.periodText)}</p></div>${L.list.map((p, i) => plan(i, p)).join('')}</div><div class="g-cmp"><table><colgroup><col class="g-a"><col><col><col></colgroup><thead><tr><th>${esc(L.what)}</th>${L.list.map(p => `<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${PAGES.map((k, i) => `<tr><th scope="row">${esc(names[k] || k)}</th>${i ? '' : `<td class="g-soon" colspan="3" rowspan="${PAGES.length}"><b>${esc(L.soon)}</b></td>`}</tr>`).join('')}</tbody></table></div></div></div></div>` };

const CHECK = {first:v => v ? '' : W().need.first, last:v => v ? '' : W().need.last, user:v => /^[a-z0-9_]{3,30}$/.test(v) ? '' : W().need.username, newuser:v => CHECK.user(v), email:v => /^\S+@\S+\.\S+$/.test(v) ? '' : W().need.email, femail:v => CHECK.email(v), phone:v => v.replace(/\D/g, '').length > 8 ? '' : W().need.phone, login:v => v ? '' : W().need.login, spass:v => v ? '' : W().need.password,
  pass:v => v.length < 8 ? W().need.short : v.length > 256 ? W().need.long : '', again:(v, r) => v && v === r.querySelector('#gate-pass').value ? '' : W().need.same, code:v => /^\d{6}$/.test(v) ? '' : W().need.code};
const style = () => { if (document.getElementById('edge-gate-css')) return; const e = document.createElement('style'); e.id = 'edge-gate-css'; e.textContent = CSS; document.head.append(e) };
// where the press was: an element of the shell, or one inside a page's frame
const focused = () => { let e = document.activeElement; const way = [e]; while (e?.tagName === 'IFRAME') { try { e = e.contentDocument.activeElement } catch { break } way.push(e) } return way };
let now = null;

/** Opens the box. `who`: 'guest' or 'free'; `open`: registration is open; `auth`: the account steps (edge-app.js); `plans()`: the way to the page of the plans; `closed()` after it is gone. Returns close(). */
function open({who, open: registration = false, auth, plans, closed}) {
  now?.(); style();
  const back = focused(), host = document.createElement('div'), rest = [...document.body.children].filter(e => !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName) && !e.inert), s = {open:registration, email:'', notice:'', taken:false, screen:''}; let tick = 0, hush = 0, gone = false;
  host.className = 'gate'; host.dataset.gate = who; host.innerHTML = '<div class="g-ov"></div>'; document.body.append(host); rest.forEach(e => { e.inert = true });
  const ov = host.firstChild, $ = q => host.querySelector(q);
  const close = () => { if (gone) return; gone = true; now = null; clearInterval(tick); clearTimeout(hush); host.remove(); rest.forEach(e => { e.inert = false }); removeEventListener('keydown', key, true); for (const e of back) try { if (e?.isConnected) { e.ownerDocument.defaultView.focus(); e.focus({preventScroll:true}) } } catch { /* its page is gone */ } closed?.() };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }; addEventListener('keydown', key, true); now = close;
  const draw = screen => { const first = !s.screen; s.screen = screen; clearInterval(tick); host.dataset.screen = screen; ov.innerHTML = `<div class="g-dlg ${screen === 'flow' ? 'g-w9' : 'g-tall'} ${first ? 'g-in' : ''}" role="dialog" aria-modal="true" aria-labelledby="gate-title" tabindex="-1"><button type="button" class="g-x" data-act="close" aria-label="${esc(W().close)}">${ic('x')}</button>${SCREENS[screen](s)}</div>`;
    if ($('[data-resend]')) { const again = () => { const e = $('[data-resend]'), left = auth.wait(); if (e) e.innerHTML = left > 0 ? esc(fill(W().verify.wait, {s:left})) : `<button type="button" class="g-tl2" data-act="resend">${esc(W().verify.again)}</button>` }; again(); tick = setInterval(again, 1000) }
    ((matchMedia('(min-width:761px)').matches && $('.g-dlg input')) || $('.g-dlg')).focus({preventScroll:true}) };
  const say = text => { const e = $('.g-err'); if (e) { e.textContent = text || ''; e.hidden = !text } };
  const mark = (input, text) => { const f = input.closest('.g-af'), m = f.querySelector('small'); f.classList.toggle('g-bad', !!text); input.setAttribute('aria-invalid', !!text); m.textContent = text || m.dataset.hint; m.hidden = !m.textContent; return !text };
  const check = input => mark(input, CHECK[input.id.slice(5)]?.(input.value.trim(), host) || ''), val = id => $('#gate-' + id)?.value ?? '';
  const SEND = {
    signin: async () => { const r = await auth.signin(val('login').trim(), val('spass')); if (r === 'mfa') return close(); close(); toast(W().signin.done) },
    register: async () => { s.email = val('email').trim(); await auth.register({username:val('user').trim().toLowerCase(), first_name:val('first').trim(), last_name:val('last').trim(), email:s.email, phone:val('phone').trim(), password:val('pass'), password_repeat:val('again')}); s.taken = false; draw('verify') },
    verify: async () => { await auth.verify(s.email, val('code'), s.taken ? val('newuser').trim().toLowerCase() : undefined); draw('done') },
    forgot: async () => { s.email = val('femail').trim(); await auth.forgot(s.email); draw('reset') },
    reset: async () => { await auth.reset(s.email, val('code'), val('pass'), val('again')); s.notice = W().reset.done; draw('signin') },
  };
  host.addEventListener('submit', async e => { e.preventDefault(); const f = e.target, k = f.dataset.form, b = f.querySelector('.g-go'); if (b.disabled) return; say(''); const bad = [...f.querySelectorAll('input')].filter(i => !check(i)); if (bad.length) return bad[0].focus();
    b.disabled = true; b.innerHTML = `<span class="g-spin"></span>${esc(W()[k].busy)}`; s.notice = '';
    try { await SEND[k]() } catch (x) { if (gone) return; b.disabled = false; b.textContent = W()[k].submit; const code = x?.info?.code; if (code === 'USERNAME_TAKEN' && k === 'verify') { s.taken = true; draw('verify') }
      const by = auth.fields(x); let shown = 0; for (const [n, t] of Object.entries(by)) { const i = host.querySelector(`.g-af[data-f="${n}"] input`); if (i) { mark(i, t); shown++ } } if (!shown) say(auth.text(x)); ($('.g-bad input') || $('.g-dlg input'))?.focus() } });
  host.addEventListener('focusout', e => { if (e.target.matches?.('.g-af input') && e.target.value) check(e.target) });
  host.addEventListener('input', e => { const i = e.target; if (!i.matches('.g-af input')) return; if (i.closest('.g-bad')) mark(i, ''); if (i.classList.contains('g-code')) { i.value = i.value.replace(/\D/g, ''); if (i.value.length === 6 && s.screen === 'verify' && !s.taken) i.form.requestSubmit() } });
  host.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) return draw(g.dataset.go); const b = e.target.closest('[data-act]'), a = b?.dataset.act; if (a === 'close') close(); else if (a === 'plans') { close(); plans() } else if (a === 'show') { const i = b.parentNode.querySelector('input'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? W().hide : W().show }
    else if (a === 'eye') { const p = $('.g-peek'); p.hidden = false; clearTimeout(hush); hush = setTimeout(() => { p.hidden = true }, 3200) } else if (a === 'resend') { b.disabled = true; auth.resend(s.email).then(() => { toast(W().verify.sent); draw(s.screen) }, x => { b.disabled = false; say(auth.text(x)) }) } });
  hover(host); draw(who === 'free' ? 'flow' : registration ? 'register' : 'signin'); return close;
}
// the day under the pointer on the picture
function hover(host) { host.addEventListener('pointermove', e => { const box = e.target.closest?.('.g-fl'), F = host.querySelector('.g-fl'); if (!F) return; const t = F.querySelector('.g-ctip'), x = F.querySelector('.g-xh'), off = () => { t.hidden = true; x.setAttribute('d', '') }; if (!box) return off();
  const D = F.dataset, b = F.getBoundingClientRect(), k = D.w / b.width, j = Math.floor((e.clientX - b.left) * k / (D.iw / D.n)); if (j < 0 || j >= +D.n) return off(); const M = flow(), i = +D.from + j, X = (j + .5) * D.iw / D.n, v = M.f[i], L = W().flow;
  x.setAttribute('d', `M${X} 0V${F.querySelector('svg').viewBox.baseVal.height - 18}`); t.innerHTML = `<span class="g-d">${new Date(M.t[i]).toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short', timeZone:'UTC'}).replace(',', '').replace('Sept', 'Sep')}</span><div class="g-r"><span>${esc(L.price)}</span><b>${M.c[i].toLocaleString('en-US')}</b></div><div class="g-r"><span>${esc(v > 0 ? L.in : L.out)}</span><b class="${cls(v)}">${pct(v)}</b></div><div class="g-r"><span>${esc(M.out(i) ? L.outside : L.inside)}</span></div>`;
  t.hidden = false; const px = X / k; t.style.left = (px > b.width / 2 ? px - t.offsetWidth - 12 : px + 12) + 'px'; t.style.top = '6px' }) }
function toast(text) { style(); document.querySelector('.gate.g-say')?.remove(); const h = document.createElement('div'); h.className = 'gate g-say'; h.innerHTML = `<div class="g-toast" role="status">${ic('check')}${esc(text)}</div>`; document.body.append(h); setTimeout(() => h.remove(), 4200) }
/** The page of the plans, over the shell. `names`: each page's name in the rail; `back()`: where it was opened from; `theme()`: the shell's own switch. Returns its end. */
function plans({names, back, theme}) { now?.(); style(); const host = document.createElement('div'); host.className = 'gate g-page'; host.dataset.gate = 'plans'; host.innerHTML = plansPage(names, false); document.body.append(host); const rest = [...document.body.children].filter(e => e !== host && !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName) && !e.inert); rest.forEach(e => { e.inert = true });
  host.tabIndex = -1; host.focus({preventScroll:true}); host.addEventListener('click', e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'close') back(); else if (a === 'theme') theme(); else if (a === 'period') { const id = e.target.closest('[data-id]').dataset.id; host.innerHTML = plansPage(names, id === '1'); host.querySelector(`[data-id="${id}"]`).focus({preventScroll:true}) } }); const key = e => { if (e.key === 'Escape') back() }; host.addEventListener('keydown', key); return () => { host.remove(); rest.forEach(e => { e.inert = false }) } }
const CSS = `.gate{--bg:#fafafa;--surface:#ffffff;--surface-2:#f7f7f7;--hover:#f3f3f3;--sel:#efefef;--border:#eaeaea;--border-2:#dcdcdc;--text:#171717;--text-2:#4d4d4d;--text-3:#8f8f8f;--green:#087f5b;--green-bg:rgba(8,153,129,.10);--red:#d62839;--up:#089981;--down:#f23645;--blue:#0070f3;--blue-bg:rgba(0,112,243,.08);--sans:Inter,"Segoe UI",system-ui,-apple-system,sans-serif;--fs-xs:11px;--fs-sm:11.5px;--fs-12:12px;--fs-md:12.5px;--fs-base:13px;--fs-lg:14px;--fs-xl:15px;--fs-2xl:18px;--fs-3xl:22px;--fw-medium:500;--fw-semibold:600;--ls-title:-.01em;--s-3:6px;--s-4:8px;--s-5:10px;--s-6:12px;--s-7:14px;--s-8:16px;--r-sm:6px;--r-md:8px;--r-xl:12px;--r-pill:999px;--h-md:32px;--h-th:36px;--h-row:44px;--shadow:0 1px 2px rgba(0,0,0,.06),0 8px 20px -8px rgba(0,0,0,.22);--shadow-lg:0 12px 40px -12px rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.06);--z-toast:99;color-scheme:light}
.dark .gate{--bg:#141414;--surface:#212121;--surface-2:#282828;--hover:#2f2f2f;--sel:#363636;--border:#3f3f3f;--border-2:#4b4b4b;--text:#f0f0f0;--text-2:#c8c8c8;--text-3:#a0a0a0;--green:#45d497;--green-bg:rgba(69,212,151,.12);--red:#ff6b70;--blue:#52a8ff;--blue-bg:rgba(82,168,255,.12);--shadow:0 1px 2px rgba(0,0,0,.5),0 8px 24px -8px rgba(0,0,0,.7);--shadow-lg:0 16px 48px -12px rgba(0,0,0,.8),0 0 0 1px #2a2a2a;color-scheme:dark}
.gate{--gray-900:#171717;--accent:var(--text);--accent-fg:var(--surface);--dur:.12s;--ease:cubic-bezier(.2,.6,.2,1);--fk:1;--focus-border:color-mix(in srgb,var(--text) 38%,transparent);--focus-shadow:0 1px 2px rgba(0,0,0,calc(.06*var(--fk))),0 6px 14px -4px rgba(0,0,0,calc(.14*var(--fk)))}
.dark .gate{--fk:3}
.gate *,.gate ::before,.gate ::after{box-sizing:border-box}
.gate h1{margin:0;font-size:var(--fs-3xl);font-weight:var(--fw-semibold);letter-spacing:var(--ls-title);line-height:1.25}
.gate p{margin:0}
.gate small{font-size:var(--fs-sm);color:var(--text-3)}
.gate :focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.gate ::selection{background:var(--blue-bg)}
.gate button{font:inherit;color:inherit;cursor:pointer;height:var(--h-md);padding:0 var(--s-6);border-radius:var(--r-md);border:1px solid var(--border);background:var(--surface);font-weight:var(--fw-medium);display:inline-flex;align-items:center;justify-content:center;gap:var(--s-3);white-space:nowrap}
.gate button:hover:not(:disabled){border-color:transparent;box-shadow:var(--shadow)}
.gate button:disabled{cursor:not-allowed;opacity:0.45}
.gate input{font:inherit;color:var(--text);height:var(--h-md);min-width:0;border:1px solid var(--border);border-radius:var(--r-md);background:var(--surface);padding:0 var(--s-5);font-size:var(--fs-base);outline:none}
.gate input:focus{border-color:var(--focus-border);box-shadow:var(--focus-shadow)}
.gate label{font-size:var(--fs-sm);color:var(--text-3);font-weight:var(--fw-medium)}
.gate h2{margin:0;font-size:var(--fs-xl);font-weight:var(--fw-semibold);line-height:1.3}
.gate table{width:100%;border-collapse:separate;border-spacing:0;font-size:var(--fs-md);background:var(--surface)}
.gate th{height:var(--h-th);padding:0 var(--s-5);text-align:right;font-weight:var(--fw-medium);color:var(--text-3);border-bottom:1px solid var(--border);white-space:nowrap;background:var(--surface)}
.gate td{height:var(--h-row);padding:0 var(--s-5);text-align:right;border-bottom:1px solid var(--border);white-space:nowrap}
.gate th:first-child{text-align:left}
.gate tbody tr:hover td{background:var(--surface-2)}
.gate .g-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:var(--z-toast);background:var(--text);color:var(--surface);border-radius:var(--r-pill);padding:var(--s-4) var(--s-7);font-size:var(--fs-md);box-shadow:var(--shadow-lg)}
.gate .g-btn{height:var(--h-md);padding:0 var(--s-6);border-radius:var(--r-md);border:1px solid var(--border);background:var(--surface);color:var(--text);font-weight:var(--fw-medium);font-size:var(--fs-base);display:inline-flex;align-items:center;justify-content:center;gap:var(--s-3);white-space:nowrap}
.gate .g-btn:hover:not(:disabled){border-color:transparent;box-shadow:var(--shadow)}
.gate .g-btn.g-primary{background:var(--text);color:var(--surface);border-color:var(--text)}
.gate .g-btn.g-primary{background:var(--accent);color:var(--accent-fg);border-color:var(--accent)}
.gate .g-btn{transition:background var(--dur) var(--ease),border-color var(--dur) var(--ease),box-shadow var(--dur) var(--ease),color var(--dur) var(--ease)}
.gate .g-btn.g-lg{height:40px;padding:0 var(--s-8);font-size:var(--fs-lg)}
.gate .g-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--r-xl);min-width:0}
.gate .g-seg{display:inline-flex;flex-wrap:wrap;border:1px solid var(--border);border-radius:var(--r-md);padding:2px;gap:2px;background:var(--surface)}
.gate .g-seg button{height:26px;padding:0 var(--s-5);border:0;border-radius:var(--r-sm);background:none;box-shadow:none;font-size:var(--fs-md);font-weight:var(--fw-medium);color:var(--text-2)}
.gate .g-seg button:hover{color:var(--text);box-shadow:none}
.gate .g-seg button.g-on,.gate .g-seg button[aria-pressed="true"]{background:var(--sel);color:var(--text)}
.gate .g-pill{display:inline-flex;align-items:center;gap:5px;height:20px;padding:0 var(--s-4);border-radius:var(--r-pill);font-size:var(--fs-xs);font-weight:var(--fw-semibold);background:var(--sel);color:var(--text-2);white-space:nowrap}
.gate .g-btn svg{width:1.15em;height:1.15em;flex:0 0 auto}
.gate .g-up{color:var(--green)}
.gate .g-down{color:var(--red)}
.gate{--focus-border:transparent;--focus-shadow:var(--shadow);--raise:0 1px 2px rgba(0,0,0,.08),0 0 0 1px var(--border-2);--h-row:36px}
.gate{--text-3:#6b6b6b;--green-tag:#087855}
.dark .gate{--text-3:#a0a0a0;--green-tag:var(--green)}
.gate{--focus-ring:var(--text-3)}
.gate :focus-visible{outline:2px solid var(--focus-ring);outline-offset:2px}
.gate :is(input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"], [type="button"], [type="submit"], [type="reset"], [type="image"]), select, textarea):focus-visible{outline:none}
.gate .g-ic{width:16px;height:16px;fill:none;stroke:currentcolor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto}
.gate .g-ctip{position:absolute;z-index:5;pointer-events:none;min-width:150px;padding:var(--s-3) var(--s-5);background:var(--surface);border:1px solid var(--border);border-radius:var(--r-md);box-shadow:var(--shadow-lg);font-size:var(--fs-12);line-height:1.5}
.gate .g-ctip .g-d{display:block;color:var(--text-3);font-size:var(--fs-xs);margin-bottom:2px}
.gate .g-ctip .g-r{display:flex;align-items:center;gap:var(--s-3)}
.gate .g-ctip .g-r span{flex:1 1 0%;color:var(--text-2)}
.gate .g-ctip .g-r b{font-weight:var(--fw-medium);margin-left:var(--s-6)}
.gate{--chart-grid:#f0f0f0}
.dark .gate{--chart-grid:#1f1f1f}
.gate .g-ctip[hidden]{display:none}
.gate .g-xh{stroke:var(--text-3);stroke-width:1}
.gate .g-seg{background:var(--surface-2)}
.gate .g-seg button.g-on,.gate .g-seg button[aria-pressed="true"]{background:var(--surface);color:var(--text);box-shadow:var(--raise)}
.gate *{box-sizing:border-box}
.gate button{font-family:inherit}
.gate .g-ov{position:fixed;inset:0;z-index:70;display:grid;place-items:center;padding:20px;background:rgba(15, 17, 22, 0.38);-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);overflow:auto}
.dark .gate .g-ov{background:rgba(0, 0, 0, 0.58)}
.gate .g-dlg{position:relative;width:100%;max-height:100%;overflow:auto;background:var(--surface);border-radius:16px;box-shadow:rgba(0, 0, 0, 0.5) 0 32px 80px -20px, rgba(0, 0, 0, 0.06) 0 0 0 1px}
.dark .gate .g-dlg{box-shadow:0 32px 80px -16px rgba(0,0,0,.8),0 0 0 1px var(--border)}
.gate .g-dlg.g-tall{max-width:420px;padding:26px 28px 24px}
.gate .g-x{position:absolute;right:14px;top:14px;z-index:2;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;box-shadow:none;color:var(--text-3);display:grid;place-items:center}
.gate .g-x:hover{background:var(--hover);color:var(--text);box-shadow:none}
.gate .g-dlg h1{font-size:22px;line-height:29px;letter-spacing:-0.015em}
.gate .g-line{margin:0;font-weight:600;letter-spacing:-0.02em;font-size:24px;line-height:30px;color:var(--text)}
.gate .g-tall{--in:#f3f3f5;--ink:#030213}
.dark .gate .g-tall{--in:#2f2f2f;--ink:#fafafa}
.gate .g-line + h1{font-size:var(--fs-xl);line-height:21px;letter-spacing:0;margin-top:18px}
.gate .g-tall form{display:grid;gap:12px;margin-top:14px}
.gate .g-af{display:grid;gap:6px;align-content:start;min-width:0}
.gate .g-af label{color:inherit;font-size:12.25px;font-weight:500;line-height:18px}
.gate .g-af input,.gate .g-pw{width:100%;height:38px;border:1px solid transparent;border-radius:7px;background:var(--in);font-size:14px;padding:0 12px;color:inherit;font-family:inherit;outline:none;min-width:0}
.gate .g-af input::placeholder{color:var(--text-3);opacity:1}
.gate .g-af input:focus,.gate .g-pw:focus-within{border-color:transparent;box-shadow:var(--shadow)}
.gate .g-pw{display:flex;align-items:center;padding:0 4px 0 0}
.gate .g-pw input,.gate .g-pw input:focus{flex:1 1 0%;border:0;background:none;box-shadow:none;height:36px}
.gate .g-pw button{height:32px;padding:0 8px;border:0;background:none;box-shadow:none;color:var(--text-3);font-size:12.25px}
.gate .g-af small{color:var(--text-3);font-size:12px;line-height:16px}
.gate .g-af.g-bad input:not(.g-pw input){border-color:var(--red)}
.gate .g-af.g-bad small{color:var(--red)}
.gate .g-pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.gate .g-go{height:40px;width:100%;border-radius:7px;border:0;background:var(--ink);color:rgb(255, 255, 255);font-size:12.25px;font-weight:500;justify-content:center}
.dark .gate .g-go{color:rgb(23, 23, 23)}
.gate .g-go:hover:not(:disabled){box-shadow:var(--shadow)}
.gate .g-go:disabled{opacity:0.6}
.gate .g-tl2{border:0;background:none;box-shadow:none;padding:0;height:auto;font-size:12.25px;font-weight:500;color:inherit}
.gate .g-tl2:hover{text-decoration:underline;box-shadow:none}
.gate .g-mid{text-align:center;margin:20px 0 0;font-size:12.25px;color:var(--text-3)}
.gate .g-mid .g-tl2{color:var(--text)}
.gate .g-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:var(--z-toast);background:var(--text);color:var(--surface);border-radius:8px;padding:10px 14px;font-size:var(--fs-base);box-shadow:var(--shadow-lg);display:flex;gap:8px;align-items:center;max-width:calc(-32px + 100vw)}
.gate .g-spin{width:14px;height:14px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:g-sp .7s linear infinite;flex:none}
@keyframes g-sp{to{transform:rotate(360deg)}}
@keyframes g-up{from{opacity:0;transform:translateY(6px)}}
.gate .g-dlg.g-in{animation:g-up .18s var(--ease)}
@media (prefers-reduced-motion:reduce){.gate .g-dlg.g-in{animation:none}}
@media (prefers-reduced-motion: reduce){
.gate .g-spin{animation-duration:2.4s}
}
@media (max-height: 740px) and (min-width: 761px){
.gate .g-ov{padding:10px 20px}
.gate .g-dlg.g-tall{padding:18px 26px 16px}
.gate .g-line{font-size:20px;line-height:25px}
.gate .g-line + h1{margin-top:10px}
.gate .g-tall form{gap:8px;margin-top:10px}
.gate .g-af{gap:4px}
.gate .g-af input,.gate .g-pw,.gate .g-go{height:36px}
.gate .g-pw input{height:34px}
.gate .g-mid{margin-top:12px}
}
@media (max-width: 760px){
.gate .g-ov{padding:12px}
.gate .g-dlg.g-tall{padding:20px 18px}
.gate .g-line{font-size:22px;line-height:28px}
}
.gate .g-tall .g-lead{margin:4px 0 0;color:var(--text-2);font-size:var(--fs-base);line-height:19px}
.gate .g-line + h1 + .g-lead{margin-top:2px}
.gate .g-end{display:flex;justify-content:flex-end;margin-top:-6px}
.gate .g-code{letter-spacing:0.42em;text-align:center;font-weight:600;font-variant-numeric:tabular-nums;font-size:22px !important;height:52px !important;padding-left:calc(0.42em + 12px) !important}
.gate .g-okb{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;margin-bottom:16px;background:var(--green-bg);color:var(--green-tag)}
.gate .g-okb .g-ic{width:22px;height:22px}
.gate .g-lg{height:40px;padding:0 var(--s-8);font-size:var(--fs-base)}
.gate .g-x:hover,.gate .g-eye:hover{background:var(--hover);color:var(--text);box-shadow:none}
@media (max-height: 740px) and (min-width: 761px){
.gate .g-go{height:36px}
}
.gate .g-dlg.g-w9{max-width:860px}
.gate .g-o{--px:34px}
.gate .g-o .g-line{font-size:17px;line-height:22px;letter-spacing:-0.015em}
.gate .g-o h1{font-size:27px;line-height:34px;letter-spacing:-0.022em;margin:14px 0 8px;text-wrap:balance}
.gate .g-o .g-lead{margin:0;color:var(--text-2);font-size:var(--fs-lg);line-height:21px;text-wrap:pretty}
.gate .g-o .g-acts{margin-top:24px}
.gate .g-o .g-asof{color:var(--text-3);font-size:var(--fs-12);margin:12px 0 0;line-height:17px}
.gate .g-top0{padding:30px var(--px) 24px}
.gate .g-top0 .g-line{margin-bottom:22px}
.gate .g-foot{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:18px var(--px) 24px}
.gate .g-foot .g-acts{margin:0;flex-direction:row-reverse}
.gate .g-foot .g-asof,.gate .g-sub p{margin:0}
.gate .g-c3{display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));border-top:1px solid var(--border);border-bottom:1px solid var(--border);background:var(--surface-2)}
.gate .g-c3 > div{padding:20px 22px 22px;border-left:1px solid var(--border)}
.gate .g-c3 > div:first-child{border-left:0;padding-left:var(--px)}
.gate .g-c3 b{display:block;font-size:var(--fs-xl);font-weight:600;margin-bottom:4px}
.gate .g-c3 p{margin:0;color:var(--text-2);line-height:19px;text-wrap:balance}
.gate svg.g-mf{display:block;width:100%;height:auto}
.gate .g-mf text{font-size:10px;fill:var(--text-3);font-family:var(--sans);font-variant-numeric:tabular-nums}
.gate .g-mf .g-g{stroke:var(--chart-grid)}
.gate .g-mf .g-r2{fill:var(--down)}
.gate .g-mf .g-r1{fill:color-mix(in srgb,var(--down) 38%,var(--surface))}
.gate .g-mf .g-g1{fill:color-mix(in srgb,var(--up) 38%,var(--surface))}
.gate .g-mf .g-g2{fill:var(--up)}
.gate .g-mf .g-mc{fill:var(--text)}
.gate .g-mf .g-mt{font-weight:600;fill:var(--surface) !important;font-size:11px !important}
.gate .g-wd{padding:0 var(--px) 4px}
.gate .g-o .g-line + h1{margin-top:0}
.gate .g-q0{padding-top:26px;padding-bottom:16px}
.gate .g-q0 .g-line{margin-bottom:16px}
.gate .g-mf .g-xh{stroke:var(--text-3);fill:none}
.gate .g-cap{display:flex;align-items:center;gap:8px;margin-bottom:8px;min-height:20px;color:var(--text-2);font-size:var(--fs-12)}
.gate .g-cap{position:relative}
.gate .g-lgo{position:relative;width:28px;height:28px;border-radius:50%;overflow:hidden;background:rgb(223, 229, 238);flex:0 0 auto;box-shadow:inset 0 0 0 1px var(--border)}
.gate .g-lgo i{position:absolute;inset:-4px;filter:blur(4.5px);background:radial-gradient(circle at 34% 62%, rgb(47, 93, 158) 0, rgb(47, 93, 158) 34%, transparent 36%), radial-gradient(circle at 70% 34%, rgb(224, 166, 58) 0, rgb(224, 166, 58) 26%, transparent 28%), rgb(201, 211, 226)}
.dark .gate .g-lgo{background:rgb(58, 66, 80)}
.dark .gate .g-lgo i{opacity:0.85}
.gate .g-ast{font-weight:700;font-size:20px;line-height:20px;letter-spacing:0.06em;color:var(--text);padding-top:9px}
.gate .g-eye{width:28px;height:28px;padding:0;border:0;border-radius:7px;background:none;box-shadow:none;color:var(--text-3);display:grid;place-items:center;flex:0 0 auto;margin-left:-4px}
.gate .g-cap .g-ct{margin-left:auto}
.gate .g-peek{position:absolute;left:134px;top:-1px;background:var(--gray-900);color:rgb(255, 255, 255);border-radius:7px;padding:6px 10px;font-size:var(--fs-12);line-height:17px;box-shadow:var(--shadow-lg);white-space:nowrap;z-index:3}
.gate .g-peek[hidden],.gate .g-ov[hidden]{display:none}
.gate .g-ctip{font-variant-numeric:tabular-nums;color:var(--text)}
.gate .g-nm b,.gate .g-steps li{display:flex;align-items:center;gap:8px}
.gate .g-nm b i{width:20px;height:20px;border-radius:50%;background:var(--text);color:var(--surface);display:grid;place-items:center;font-style:normal;font-size:var(--fs-xs);flex:0 0 auto}
@media (max-height: 740px) and (min-width: 761px){
.gate .g-q0{padding-top:20px;padding-bottom:10px}
.gate .g-q0 .g-line{margin-bottom:10px}
.gate .g-foot{padding-top:14px;padding-bottom:18px}
}
.gate .g-fl{position:relative;touch-action:pan-y}
.gate .g-mf .g-bn{fill:none;stroke:var(--text-2);stroke-dasharray:3, 3}
.gate .g-mf .g-ze{stroke:var(--border-2)}
.gate .g-mf .g-ar{fill:none;stroke:var(--text);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.gate .g-mf .g-mk2{stroke:var(--text-3);stroke-dasharray:3, 3}
.gate .g-acts{display:flex;gap:8px;flex-wrap:wrap}
@media (max-width: 760px){
.gate .g-o{--px:18px}
.gate .g-o h1{font-size:23px;line-height:30px;margin:12px 0 6px}
.gate .g-o .g-acts{margin-top:18px}
.gate .g-c3{grid-template-columns:minmax(0, 1fr)}
.gate .g-o .g-foot .g-acts{margin:0}
.gate .g-peek{left:0;top:34px}
.gate .g-top0{padding:22px 18px 18px}
.gate .g-top0 .g-line{margin-bottom:18px}
.gate .g-foot{padding:16px 18px 20px}
.gate .g-c3 > div{border-left:0;padding:14px 18px}
.gate .g-c3 > div + div,.gate .g-cmp{border-top:1px solid var(--border)}
.gate .g-q0{padding-top:18px;padding-bottom:12px}
.gate .g-q0 .g-line{margin-bottom:12px}
.gate .g-nm > div{padding:10px 18px}
.gate .g-o .g-foot{flex-direction:column-reverse;align-items:stretch;gap:10px;padding:14px 18px 16px}
.gate .g-foot .g-acts .g-btn{flex:1 1 0%;justify-content:center}
.gate .g-foot .g-asof{text-align:center}
.gate .g-nm > div{padding:8px 18px}
.gate .g-nm p{text-wrap:wrap !important;font-size:var(--fs-12) !important;line-height:17px !important}
.gate .g-o .g-lead{font-size:var(--fs-base);line-height:19px}
}
.gate .g-brand{justify-self:start;justify-content:flex-start;display:flex;align-items:center;gap:var(--s-5);border:0;background:none;padding:0;color:inherit;box-shadow:none;height:auto}
.gate .g-brand:hover{box-shadow:none;background:none}
.gate .g-plan .g-for,.gate .g-per0 p,.gate .g-sub p{text-wrap:balance}
.gate .g-sq{width:36px;height:36px;padding:0;justify-content:center;flex:0 0 auto}
.gate .g-flow-top .g-line{font-size:13px;line-height:16px;letter-spacing:-0.01em;text-align:left}
.gate .g-flow{min-height:100vh;background:var(--bg)}
.gate .g-flow-top{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;padding:12px 24px;background:var(--surface);border-bottom:1px solid var(--border)}
.gate .g-flow-top .g-r{display:flex;gap:8px;justify-content:flex-end}
.gate .g-steps{display:flex;align-items:center;gap:10px;list-style:none;margin:0;padding:0;font-size:var(--fs-base);color:var(--text-3);font-weight:500}
.gate .g-steps li + li::before{content:"";width:24px;height:1px;background:var(--border-2);margin-right:2px}
.gate .g-steps .g-n{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:var(--fs-xs);font-weight:600;background:var(--sel);color:var(--text-2)}
.gate .g-steps .g-on{color:var(--text)}
.gate .g-steps .g-on .g-n{background:var(--text);color:var(--surface)}
.gate .g-wrap{max-width:1000px;margin:0 auto;padding:36px 24px 56px}
.gate .g-wrap > h1{font-size:26px;line-height:34px;letter-spacing:-0.02em}
.gate .g-sub{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:6px 0 20px;color:var(--text-2);font-size:var(--fs-lg)}
.gate .g-plans{display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));border-bottom:1px solid var(--border)}
.gate .g-per0{padding:20px;display:flex;flex-direction:column;gap:10px;align-items:flex-start}
.gate .g-per0 b{font-weight:600}
.gate .g-per0 p{margin:0;color:var(--text-2);line-height:20px}
.gate .g-plan{padding:20px;display:flex;flex-direction:column;gap:4px;border-left:1px solid var(--border)}
.gate .g-plan h2{font-size:var(--fs-2xl);font-weight:600;margin:0;display:flex;align-items:center;gap:8px}
.gate .g-plan .g-for{color:var(--text-2);margin:0;min-height:40px;line-height:20px}
.gate .g-plan .g-pr{font-size:22px;line-height:30px;font-weight:600;letter-spacing:-0.01em;margin-top:8px}
.gate .g-plan .g-per{color:var(--text-3);font-size:var(--fs-12);margin-bottom:14px;min-height:18px}
.gate .g-plan .g-btn{width:100%;justify-content:center}
.gate .g-cmp table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:var(--fs-base)}
.gate .g-cmp th,.gate .g-cmp td{height:36px;padding:0 20px;text-align:left;border-bottom:1px solid var(--border);font-weight:400}
.gate .g-cmp thead th{font-weight:600;color:var(--text-3);font-size:var(--fs-12);background:var(--surface-2)}
.gate .g-cmp tbody tr:last-child > *{border-bottom:0}
.gate .g-cmp td{color:var(--text-2);border-left:1px solid var(--border)}
.gate .g-cmp td.g-soon{text-align:center;vertical-align:middle;border-left:1px solid var(--border);border-bottom:0;background:repeating-linear-gradient(135deg,transparent 0 7px,var(--surface-2) 7px 14px);color:var(--text-2)}
.gate .g-cmp td.g-soon b{display:inline-block;background:var(--surface);border:1px solid var(--border);border-radius:99px;padding:5px 12px;font-weight:600;color:var(--text)}
@media (max-width: 760px){
.gate .g-flow-top{grid-template-columns:auto 1fr auto;padding:10px 12px}
.gate .g-steps li:not(.g-on) .g-lb,.gate .g-steps li + li::before{display:none}
.gate .g-steps{justify-content:center;gap:6px}
.gate .g-wrap{padding:22px 16px 40px}
.gate .g-plan{border-left:0;border-top:1px solid var(--border);padding:16px}
.gate .g-per0{padding:16px;gap:8px}
.gate .g-plans{grid-template-columns:minmax(0, 1fr);border-bottom:0}
.gate .g-plan .g-for{min-height:0}
.gate .g-cmp th,.gate .g-cmp td{padding:0 10px}
.gate .g-cmp col.g-a{width:38%}
}
/* what the designs do not show: a refusal of the server, a note, the page of the plans over the shell */
.gate{font:400 var(--fs-base)/1.5 var(--sans);color:var(--text);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;text-align:left}
.gate input[type=tel]{font-variant-numeric:normal}.gate .g-btn.g-lg{font-size:var(--fs-base)}.gate .g-btn .g-ic{width:16px;height:16px}.gate .g-pw input,.gate .g-pw button{font-variant-numeric:inherit}
.gate .g-dlg:focus{outline:none}
.gate .g-err{color:var(--red);font-size:12px;line-height:16px;margin:0}.gate .g-err[hidden]{display:none}
.gate .g-note{margin:10px 0 0;font-size:12px;line-height:16px;color:var(--green-tag)}
.gate .g-lead b{color:var(--text)}.gate .g-near{margin-top:8px}.gate .g-alone{margin-top:18px}.gate .g-clip{overflow:hidden}
.gate .g-ov{z-index:1200}.gate.g-page{position:fixed;inset:0;z-index:1200;overflow:auto;background:var(--bg);outline:none}.gate.g-say .g-toast{z-index:1300}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.gate .g-ov{background:rgba(15,17,22,.62)}}`;
return {open, plans, close:() => now?.()};
})();
