/* EXEC-VISITOR-LIVE (the user 2026-12-28 to 2027-01-02, EXEC.md UD1047): a page of EDGE as a visitor and the Free plan have it. The page's own script runs as it does for an account; this one stands before it in the page's document (app/visitor.py head) and
   holds what differs: what may be pressed and what asks for the shell's box (`rules`, catalog/visitor_rules.json), where the page's data is read (`api`: app/visitor.py's answers, in which no closed name is), and how a closed name and a covered part look.
   Nothing here keeps a secret: what a reader may not know was never sent. The browser's storage is not the page's (as shared/example-storage.ts): what is tried is gone with the page.
   window.EdgeVisitor is what the page's own additions use (edge-visitor-<tab>.js, and the few places of a page that ask for it). */
window.EdgeVisitor = (() => {
'use strict';
const about = JSON.parse(document.getElementById('edge-visitor').textContent), {tab, name, who, rules, api} = about, NONE = 'x-none', THEME = 'edge-auth-monitor-theme';
const SAY = who === 'free' ? 'Upgrade' : 'Sign in', codes = new Set(), WORDS = {see: 'to see the', stocks: 'more stocks'};

/* ---- the browser's storage: in memory for this load, the shell's light or dark read through ---- */
for (const kind of ['localStorage', 'sessionStorage']) { let real = null; try { real = window[kind] } catch { /* blocked */ } const held = new Map(); const get = k => held.has(k) ? held.get(k) : k === THEME && kind === 'localStorage' ? (() => { try { return real?.getItem(k) ?? null } catch { return null } })() : null;
  try { Object.defineProperty(window, kind, {configurable: true, value: {getItem: k => get(String(k)), setItem: (k, v) => { held.set(String(k), String(v)) }, removeItem: k => { held.delete(String(k)) }, clear: () => held.clear(), key: i => [...held.keys()][i] ?? null, get length() { return held.size }}}) } catch { /* the page keeps the browser's */ } }

/* ---- what the page reads ---- */
const read = window.fetch.bind(window), answers = [], json = (v, status = 200) => new Response(JSON.stringify(v), {status, headers: {'content-type': 'application/json'}});
/** An answer of our own to what the page asks: `method`, the address, and `make(match, the body)` -> the value, or undefined to let it go on. */
const answer = (method, url, make) => answers.push([method, url, make]);
// the session as the page reads it: the reader's own (the shell ends a page that names another account), with everything on the page to be seen; what may be pressed stands in the rules, and what a reader may have is the server's to say
const all = d => ({...d, access: {version: 'visitor', ...d.access, plan: who, capabilities: ['*'], limits: {}}});
answer('GET', /^\/api\/v1\/auth\/session$/, async () => { if (who === 'free') { const r = await read('/api/v1/auth/session', {credentials: 'same-origin'}); if (r.ok) return all(await r.json()) } return all({authenticated: true, login: 'visitor', username: 'visitor', owner_key: 'visitor', csrf_token: 'none', preferences: {}, lab_tabs: []}) });
const told = [];
/** `f(document)` with each answer whose address ends as `end` says, before the page has it. */
const seen = (end, f) => told.push([end, f]);
const whenReady = {list: about.codes || null, wait: null};
const ready = () => whenReady.list ? Promise.resolve() : whenReady.wait ||= read(`/api/v1/visitor/${tab}/codes`, {credentials: 'same-origin'}).then(r => r.ok ? r.json() : []).catch(() => []).then(l => { l.forEach(c => codes.add(c)); whenReady.list = l });
(about.codes || []).forEach(c => codes.add(c));
window.fetch = async (input, init = {}) => { const url = new URL(String(input?.url || input), location.href), method = (init.method || input?.method || 'GET').toUpperCase(); if (url.origin !== location.origin) return read(input, init);
  for (const [m, at, make] of answers) { const hit = m === method && at.exec(url.pathname); if (!hit) continue; const v = await make(hit, init.body ? JSON.parse(init.body) : null, url); if (v !== undefined) return v instanceof Response ? v : json(v) }
  for (const [from, to] of Object.entries(api)) if (from.endsWith('/') ? url.pathname.startsWith(from) : url.pathname === from) { await ready(); const r = await read(to + (from.endsWith('/') ? url.pathname.slice(from.length) : '') + url.search, {...init, credentials: 'same-origin'}), f = r.ok && told.filter(([end]) => end.test(url.pathname)); if (!f || !f.length) return r; const doc = await r.json(); f.forEach(([, g]) => g(doc)); return json(doc) }
  return read(input, init) };

/* ---- what may be pressed ---- */
const at = l => (l || []).join(',') || NONE, BOX = at(rules.box_at), YET = at(rules.yet_at), OPEN = at(rules.free_at), CONTROL = 'button,a,input,select,textarea,label,summary,[role=button],[role=tab],[role=option],[role=menuitem],[role=checkbox],[role=switch],[role=radio],[role=link]';
let own = false;
/** What a script of ours presses for the page never asks. */
const freely = f => { own = true; try { return f() } finally { own = false } };
// only what answers a press on the page may ask (the user 2027-01-01: "hanya mengklik yang memang bisa diklik akan keluar PI"): a control that is not switched off, or what the page gives the pointing hand or, round a field, the writing one
const hand = el => /^(pointer|text)$/.test(getComputedStyle(el).cursor), hot = el => { const c = el.closest?.(CONTROL); return c ? !c.matches(':disabled,[aria-disabled=true]') : !!el.ownerDocument && hand(el) };
/** The part of the page a press on `el` asks for, or null: the press is the page's. */
const asks = el => { if (own || !el?.closest || !hot(el)) return null; const yet = el.closest(YET); if (yet) return yet; if (el.closest(OPEN)) return null; const win = rules.windows && el.closest('.xw'); if (!win) return el.closest(BOX); if (el.closest('.xw-x')) return null; return el.closest('button,select,input,a,th,[role=button],[data-n],[data-t],[data-k]') || (hand(el) ? el : null) };
/** The shell's box over the page (static/edge-app.js gateFor). */
const ask = () => { try { parent.postMessage({source: tab, type: 'locked', kind: 'example', id: tab, name}, location.origin) } catch { /* not in the shell's frame */ } };
const pressed = e => { if (!asks(e.target)) return; const moved = e.target.closest('[data-moved="1"]'); if (moved && e.type === 'click') { moved.dataset.moved = ''; return } e.preventDefault(); e.stopImmediatePropagation(); ask() };
addEventListener('click', pressed, true);
addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') pressed(e) }, true);
// a shortcut asks when the button that shows it asks
addEventListener('keydown', e => { const k = e.altKey && /^Key[A-Z]$/.test(e.code) ? 'Alt+' + e.code[3] : e.key === '/' && !e.target.closest?.('input,textarea,[contenteditable=true]') ? '/' : ''; if (!k) return; const b = [...document.querySelectorAll('kbd,[aria-keyshortcuts]')].find(x => x.getClientRects().length && (x.matches('kbd') ? x.textContent.trim() === k : x.getAttribute('aria-keyshortcuts').split(' ').includes(k))), c = b?.closest('button,a,label,[role=button]') || b; if (c && asks(c)) { e.preventDefault(); e.stopImmediatePropagation(); ask() } }, true);
// a list or a field that asks neither opens nor takes a letter first
const FIELD = 'select,input'; addEventListener('mousedown', e => { if (e.target.closest?.(FIELD) && asks(e.target)) e.preventDefault() }, true);
addEventListener('keydown', e => { if (e.target.closest?.(FIELD) && !/^(checkbox|radio|button)$/.test(e.target.type) && !/^(Tab|Escape|Shift|Enter| )$/.test(e.key) && asks(e.target)) pressed(e) }, true);
// a choice of periods is known by what it holds (5D, 3 months, YTD, 10D ago, EMA50, Custom), wherever it stands: data-pi, which the rules name
const PERIOD = /^(\d+ ?[DWMY]( ago)?|YTD|Custom…?|(EMA ?)?(20|50|100|200))$/, mark = () => { for (const g of document.querySelectorAll('.seg,select')) { const on = g.children.length > 0 && [...g.children].every(x => PERIOD.test(x.textContent.trim())); for (const x of g.matches('select') ? [g] : g.children) if (x.hasAttribute('data-pi') !== on) x.toggleAttribute('data-pi', on) } for (const x of document.querySelectorAll('[data-ur]:not([data-pi])')) x.setAttribute('data-pi', '') };
if (/data-pi/.test(BOX + YET + OPEN)) new MutationObserver(mark).observe(document, {childList: true, subtree: true});

/* ---- what stands closed (the user 2027-01-02, of four looks: "3", and "Samakan semua modul") ---- */
const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.75"/></svg>';
const style = css => { const e = document.createElement('style'); e.textContent = css; (document.head || document.documentElement).append(e); return e };
style(`.veil{position:absolute;z-index:6;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--text,#171717);background:color-mix(in srgb,var(--surface,#fff) 30%,transparent)}
.cl-nm{display:inline-flex;align-items:center;gap:4px;line-height:1;cursor:pointer}.cl-nm svg{position:static!important;width:12px!important;height:12px!important;color:var(--text-2,#666)}.cl-nm:hover svg{color:var(--text,#171717)}.cl-nm em{font-style:normal}
.k-d{letter-spacing:.06em;font-variant-numeric:tabular-nums}
.veil .k-more{pointer-events:none;display:flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid var(--border,#e5e5e5);border-radius:999px;background:var(--surface,#fff);color:var(--text,#171717);box-shadow:0 1px 2px #0000000f,0 4px 12px #00000014;font:400 13px/1.3 Inter,sans-serif;white-space:nowrap;filter:none}.veil .k-more b{font-weight:600}.veil .k-more svg{width:16px;height:16px}.veil .k-more u{text-decoration:none;padding:3px 8px;border-radius:999px;background:var(--text,#171717);color:var(--surface,#fff);font-weight:600;font-size:12px}.veil:hover .k-more{border-color:var(--text-3,#8f8f8f)}.veil.k-slim .k-more{padding:8px}.veil.k-slim .k-more u{display:none}`);
/** what lies on a covered part: the eye, how much is below when it can be said, and the way in */
const pill = (v, say = '') => { if (v.__say === say) return; v.__say = say; let c = v.querySelector(':scope>.k-more'); if (!c) { c = document.createElement('div'); c.className = 'k-more'; v.append(c) } c.innerHTML = `${EYE}${say ? `<b>${say}</b>` : ''}<u>${SAY}</u>` };
/** a cover over `box` {left, top, right, bottom} (window pixels), held by `host`; `scroller` keeps its wheel; `say` is what its pill counts; no `box`, no cover */
const cover = (host, key, box, scroller, say = '') => { let v = [...host.children].find(x => x.dataset?.key === key); if (!box || box.right - box.left < 2 || box.bottom - box.top < 2) return void v?.remove();      // nothing of it in view: a cover without room would widen the page
  if (!v) { v = document.createElement('div'); v.className = 'veil'; v.dataset.key = key; if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.append(v); if (scroller) v.addEventListener('wheel', e => { e.preventDefault(); scroller().scrollTop += e.deltaY; scroller().scrollLeft += e.deltaX }, {passive: false}) }
  const h = host.getBoundingClientRect(), w = Math.round(box.right - box.left), css = `left:${Math.round(box.left - h.left + host.scrollLeft)}px;top:${Math.round(box.top - h.top + host.scrollTop)}px;width:${w}px;height:${Math.max(0, Math.round(box.bottom - box.top))}px`; if (v.style.cssText.replace(/\s/g, '') !== css.replace(/\s/g, '') + ';') v.style.cssText = css; pill(v, w < 250 ? '' : say); if (v.classList.contains('k-slim') !== w < 120) v.classList.toggle('k-slim', w < 120) };
// a closed name: four dots for a stock, two for a broker, and an eye; the letters roll once as the pointer comes to its row and stop as dots. A Q stands first or second among them: no stock's code is rolled through
const AZ = 'ABCDEFGHIKLMNOPRSTUW', dots = (n = 4, cls = '') => { const e = document.createElement('span'); e.className = 'cl-nm cl-eye ' + cls; e.innerHTML = `<em class="k-d">${'•'.repeat(n)}</em>${EYE}`; return e }, closedName = (title, cls) => { const e = dots(title === 'broker' ? 2 : 4, cls); e.title = `${SAY} ${WORDS.see} ${title}`; return e };
const clock = (() => { try { return parent.setInterval ? parent : window } catch { return window } })(), letter = () => AZ[Math.floor(Math.random() * AZ.length)];      // the Terminal ends every interval made in its page when it builds itself again: the shell's keeps ours
const roll = d => { if (d.__on) return; const n = d.textContent.length, D = '•'.repeat(n); let k = 0; d.__on = clock.setInterval(() => { if (!d.isConnected) return clock.clearInterval(d.__on); k++; const q = Math.floor(Math.random() * 2); d.textContent = k > 9 ? D : n === 2 ? 'QXZJV'[Math.floor(Math.random() * 5)] + Math.floor(Math.random() * 10) : [...D].map((c, i) => k > 5 + i ? c : i === q ? 'Q' : letter()).join(''); if (k > 9) { clock.clearInterval(d.__on); d.__on = 0 } }, 55) };
let under = null; addEventListener('pointermove', e => { const v = e.target.closest?.('.veil'), hit = v ? [...v.parentElement.querySelectorAll('.k-d')].filter(d => { const r = d.getBoundingClientRect(); return r.height && Math.abs(e.clientY - (r.top + r.bottom) / 2) < 12 && !d.closest('.cl-un') }) : [...(e.target.closest?.('tr,.wgx,button,[data-s],[data-k],.cl-nm')?.querySelectorAll('.k-d') || [])].slice(0, 2); if (hit[0] === under) return; under = hit[0] || null; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) hit.forEach(roll) }, {passive: true});
const HAS = /\b[A-Z]{4}\b/g;
/** every text and hint that holds a closed code: the code alone gives way to `make()`, a text that holds it among other words loses it */
const unsaid = (make = () => dots()) => { const w = document.createTreeWalker(document.body, 4), hit = []; for (let n; n = w.nextNode();) if (/[A-Z]{4}/.test(n.data) && !n.parentElement.closest('script,style,.cl-nm,.cl-stk')) hit.push(n); for (const n of hit) { const t = n.data.trim(); if (codes.has(t) && !n.parentElement.closest('svg')) n.replaceWith(make(t)); else { const v = n.data.replace(/\b[A-Z]{4}\b ?/g, x => codes.has(x.trim()) ? '' : x); if (v !== n.data) n.data = v } }
  for (const e of document.querySelectorAll('[title],[aria-label]')) for (const a of ['title', 'aria-label']) if ((e.getAttribute(a)?.match(HAS) || []).some(t => codes.has(t))) e.removeAttribute(a) };
/** `f` after every change of the page (once a frame), `f.now` at once with it */
const watch = f => { let on = false; const go = () => { on = false; f() }; new MutationObserver(() => { f.now?.(); if (!on) { on = true; requestAnimationFrame(go) } }).observe(document.body, {childList: true, subtree: true}); addEventListener('resize', go); setInterval(go, 700); f.now?.(); go() };
const drawn = document.readyState === 'loading' ? new Promise(ok => document.addEventListener('DOMContentLoaded', ok, {once: true})) : Promise.resolve();
/** once the page stands and the closed codes are known (they stand in the document, or come before the page's first answer) */
const start = f => Promise.all([ready(), drawn]).then(f);

/* ---- logos: a shown name's own, a closed one's colours without its shape ---- */
const blob = code => { let h = 7; for (const c of code) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; const hue = h % 360, two = (hue + 40 + (h >> 9) % 120) % 360, s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><filter id="b"><feGaussianBlur stdDeviation="3"/></filter></defs><rect width="32" height="32" fill="hsl(${hue} 30% 92%)"/><g filter="url(#b)"><circle cx="${9 + h % 7}" cy="${18 - h % 5}" r="8" fill="hsl(${hue} 62% 48%)"/><circle cx="${20 + h % 5}" cy="${11 + h % 8}" r="6" fill="hsl(${two} 68% 52%)"/></g></svg>`; return 'data:image/svg+xml,' + encodeURIComponent(s) };
const logo = t => about.closed ? blob(t) : `/api/v1/visitor/logo/${encodeURIComponent(t)}`, logos = new Proxy({AAAA: '1'}, {get: (_, t) => typeof t === 'string' && /^[A-Z]{4}$/.test(t) ? '1' : undefined, has: (_, t) => typeof t === 'string' && /^[A-Z]{4}$/.test(t)});
if (tab !== 'watchlist') answer('GET', /^\/api\/v1\/watchlist\/lists$/, () => ({lists: [], limits: []}));
return {tab, who, rules, codes, SAY, EYE, answer, seen, json, asks, ask, pressed, freely, cover, pill, dots, closedName, unsaid, watch, start, style, logo, logos, hooks: {}};
})();
