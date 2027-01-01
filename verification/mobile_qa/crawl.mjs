/* The phone QA of EDGE's pages: every control that can be tapped is tapped, every box that opens is opened, its controls tapped too, and then it is closed again as a
   person with a finger would, by a button on the screen, else by a tap beside it. Each page stands in a frame under a bar of 52 px, as in EDGE (data-phone-bar), with
   the room of an iPhone in Brave or Safari with its bars shown. Nothing is judged from the code: a line of the output is something that was tapped.
     node --experimental-strip-types --no-warnings crawl.mjs <page> [WxH] [seconds] [out folder]
   Writes <page>_<WxH>.json (steps) and a picture of every box. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPlaywright } from '../../docs/known-slop/probe/slop_probe.mjs';
import { sites } from './sites.mjs';
const [name, size = '393x664', secs = '240', OUT = '/tmp/qa'] = process.argv.slice(2), [W, H] = size.split('x').map(Number), t0 = Date.now(), left = () => Number(secs) * 1000 - (Date.now() - t0);
mkdirSync(OUT, { recursive: true });
const LIB = `(() => {
  const CTL = 'button,a[href],input,select,textarea,summary,[role=button],[role=tab],[role=checkbox],[role=radio],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=option],[role=switch],[role=slider],[contenteditable=true],th[aria-sort],tr[tabindex],[data-act],[tabindex="0"]';
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) };
  const label = e => (e.getAttribute('aria-label') || e.innerText || e.value || e.placeholder || e.title || e.className?.baseVal || e.className || e.tagName).toString().replace(/\\s+/g, ' ').trim().slice(0, 50);
  const own = e => e.tagName.toLowerCase() + '.' + [...e.classList].filter(c => !/^(on|active|sel|open|hot|chg|set)$/.test(c)).join('.');
  const sig = e => { let s = '', x = e; for (let i = 0; i < 4 && x && x !== document.body; i++, x = x.parentElement) s = own(x) + '>' + s; return s + [...e.attributes].filter(a => a.name.startsWith('data-')).map(a => a.name).join() };
  const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round) };
  const Q = window.__QA = { errs: 0,
    controls(root) {
      const all = [...root.querySelectorAll(CTL)].filter(e => vis(e) && !e.closest('[aria-hidden=true]') && !(e.matches('[tabindex="0"],[data-act]') && !e.matches('button,a,input,select,tr,th,[role]') && e.querySelector(CTL)));
      const g = new Map(); all.forEach(e => { const s = sig(e); (g.get(s) || g.set(s, []).get(s)).push(e) }); const out = [];
      for (const [s, xs] of g) { const list = !!xs[0].closest('tbody,[role=listbox],ul,ol,.list') || xs.length > 14; xs.forEach((e, k) => { if (!list || k < 2) out.push({ s, k, of: xs.length }) }) }
      return out.map(c => ({ ...c, ...Q.info(g.get(c.s)[c.k]) })) },
    find(root, c) { return [...root.querySelectorAll(CTL)].filter(e => vis(e) && !e.closest('[aria-hidden=true]') && sig(e) === c.s)[c.k] },
    info(e) { const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after'), hx = a.position === 'absolute' && a.content !== 'none' ? 1 : 0; return { l: label(e), tag: e.tagName, type: e.type || '', off: !!e.disabled || e.getAttribute('aria-disabled') === 'true', box: box(e), hit: hx, fs: parseFloat(getComputedStyle(e).fontSize) } },
    /** into sight as a finger can bring it, then whether it can be touched: 'ok', 'outside' or what covers it */
    reach(e) { const at = () => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }; const free = () => { const [x, y] = at(); if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'outside'; const t = document.elementFromPoint(x, y); return t && (e.contains(t) || t.contains(e) || t.closest('label')?.contains(e)) ? 'ok' : 'covered by ' + (t ? own(t) : 'nothing') };
      let f = free(); if (f !== 'ok') { e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); f = free() } const [x, y] = at(); return { f, x, y } },
    mark() { Q.old = new Set([...document.querySelectorAll('body *')].filter(vis)); Q.n = 0; Q.ob?.disconnect(); Q.ob = new MutationObserver(m => { Q.n += m.length }); Q.ob.observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); Q.foc = document.activeElement; Q.sc = scrollY },
    fresh() { const out = []; for (const e of document.querySelectorAll('body *')) { if (Q.old.has(e) || !vis(e) || out.some(o => o.contains(e))) continue; const c = getComputedStyle(e), r = e.getBoundingClientRect(); if (e.matches('[role=tooltip]') || c.pointerEvents === 'none') continue; const box = e.matches('[role=dialog],[role=alertdialog],[role=menu],[role=listbox],dialog'); if ((box || c.position === 'fixed' || c.position === 'absolute' && +c.zIndex > 1) && r.width > 70 && r.height > 36 && (e.innerText || '').trim()) out.push(e) } return out },
    over() { const f = Q.fresh(); return f.sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight)[0] || null },
    CLOSE: /^(×|✕|x|close.*|cancel.*|done|ok|apply.*|dismiss.*|show results|show \\d.*|back.*|not now|got it|hide.*|collapse.*|save.*|clear and close)$/i,
    judge(e) { const r = e.getBoundingClientRect(), bs = [...e.querySelectorAll('button,[role=button],a')].filter(b => vis(b) && Q.CLOSE.test(label(b))); const veil = document.elementFromPoint(3, innerHeight - 3), modal = e.getAttribute('aria-modal') === 'true' || (r.width * r.height) / (innerWidth * innerHeight) > .7 || !!e.closest('[aria-modal=true]');
      const now = bs.filter(b => { const q = b.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false; const t = document.elementFromPoint(x, y); return t && (b.contains(t) || t.contains(b)) });
      const wide = [...e.querySelectorAll('*')].filter(x => vis(x) && x.getBoundingClientRect().right > innerWidth + 1 && !(() => { for (let p = x.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true })()).slice(0, 3).map(own);
      const deep = [...e.querySelectorAll('button,input,select')].filter(vis).map(b => { const s = [...document.querySelectorAll('*')].filter(x => x.scrollTop).map(x => [x, x.scrollTop]); const q = Q.reach(b); s.forEach(([x, t]) => { x.scrollTop = t }); return q.f === 'ok' ? null : label(b) + ': ' + q.f }).filter(Boolean);
      return { what: own(e), name: e.getAttribute('aria-label') || '', role: e.getAttribute('role') || '', box: box(e), modal, inside: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, close: bs.map(label), closeNow: now.map(label), wide, deep: [...new Set(deep)].slice(0, 6), scrolls: e.scrollHeight > e.clientHeight + 2 } },
    page() { const c = [...document.querySelectorAll(CTL)].filter(vis); return { over: document.documentElement.scrollWidth - innerWidth, small: [...new Set(c.filter(e => { const r = e.getBoundingClientRect(); return (r.width < 24 || r.height < 24) && !e.matches('tr,th,input[type=checkbox]') && getComputedStyle(e, '::after').position !== 'absolute' }).map(e => own(e) + ' ' + box(e).slice(2).join('x')))].slice(0, 20),
      zoom: [...new Set(c.filter(e => e.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),textarea,select') && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => label(e) + ' ' + getComputedStyle(e).fontSize))], tiny: [...document.querySelectorAll('body *')].filter(e => vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 10).length } },
  };
})()`;
/* `shell:/address`: EDGE's own frame on the server of shell_site.py (QA_SHELL_FILE), signed in unless the address is an account page's; the page fills the screen itself; `app:/address`: a page of that server alone, under the bar as the others */
const top = name.startsWith('shell:'), live = top || name.startsWith('app:'), LYING = W > 720, BAR = top || LYING ? 0 : 52, ORIGIN = live && readFileSync(process.env.QA_SHELL_FILE, 'utf8').trim(), TAG = name.replace(/\W+/g, '_');
const S = live ? { url: ORIGIN + name.slice(name.indexOf(':') + 1) } : await sites[name](), b = await loadPlaywright().chromium.launch(), url = new URL(S.url), steps = [], seenBoxes = new Map(); let page, f, ctx, errs = [], shots = 0;
if (name === 'terminal') url.search = '?in=edge';
const rest = ms => new Promise(r => setTimeout(r, ms)), out = o => { steps.push(o); if (o.bad) console.log(o.bad, '|', name, size, '|', o.path.join(' > '), '|', o.note ?? '') };
/* what is done first, so that the page has something on it: a question answered, indicators on the chart */
const START = {
  admin: async f => { await f.locator('input').first().fill('123456'); await f.locator('input').first().press('Enter'); await rest(900) },
  ai_screener: async f => { await f.locator('.cp textarea').fill('foreign net buying'); await f.locator('.cp textarea').press('Enter'); await rest(1500) },
  terminal: async f => { await f.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); document.querySelector('#indBtn').click(); await w(500); const q = document.querySelector('.im-search input'); for (const n of ['Exponential Moving Average', 'Relative Strength Index']) { q.value = n; q.dispatchEvent(new Event('input', { bubbles: true })); await w(350); document.querySelector('.im-list [aria-label^="Add ' + n + '"]')?.click(); await w(300) } document.querySelector('.im-x')?.click(); await w(500) }) },
};
let kept;
if (live && !/login|register|forgot|reset|verify/.test(name)) { const c = await b.newContext(), p = await c.newPage(); await p.route('https://fonts.*/*', r => r.abort()); await p.goto(ORIGIN + '/monitor'); await p.locator('#auth-login').fill('owner'); await p.locator('#auth-password').fill('local-test-password'); await p.getByRole('button', { name: 'Sign In', exact: true }).click(); await p.locator('#auth-login').waitFor({ state: 'detached' }); await rest(1200); kept = await c.storageState(); await c.close() }
async function fresh() {
  await ctx?.close(); ctx = await b.newContext({ storageState: kept, viewport: { width: W, height: H }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
  await ctx.addInitScript(LIB); await S.route?.(ctx); page = await ctx.newPage(); page.setDefaultTimeout(6000); page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('browser box: ' + d.message()); d.dismiss() });
  if (live) await page.route('https://fonts.*/*', r => r.abort());
  await page.route(url.origin + '/host', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html ${LYING ? '' : 'data-phone-bar'}><meta name="viewport" content="width=device-width"><style>body{margin:0}iframe{position:fixed;inset:${BAR}px 0 0;width:100%;height:calc(100% - ${BAR}px);border:0}</style><iframe src="${url.pathname + url.search}"></iframe>` }));
  if (top) { await page.goto(url.href); f = page.mainFrame() } else { await page.goto(url.origin + '/host'); f = page.frames()[1] ?? await page.waitForEvent('frameattached'); await f.waitForLoadState('load') }
  let was = -1; for (let i = 0; i < 24; i++) { await rest(400); const n = await f.evaluate(() => window.__QA ? __QA.controls(document.body).length : 0); if (n > 3 && n === was) break; was = n } await rest(300);
  if (START[name]) { await START[name](f); await rest(900) }
}
const ROOT = 'window.__root && window.__root.isConnected && __root.getClientRects().length ? window.__root : null';
/** taps control `c` of the open box (or of the page); says what came of it */
async function tap(c, inBox) {
  const at = await f.evaluate(([c, inBox]) => { const r = inBox ? (window.__root?.isConnected ? window.__root : null) : document.body, e = r && __QA.find(r, c); if (!e) return null; const q = __QA.reach(e); __QA.mark(); return q }, [c, inBox]);
  if (!at) return { gone: true }; if (at.f !== 'ok') return { unreach: at.f }; errs = []; const was = f.url();
  await page.touchscreen.tap(at.x, at.y + BAR); await rest(420);
  if (f.isDetached() || !await f.evaluate(() => !!window.__QA?.old).catch(() => false)) return { left: f.url() };
  const o = await f.evaluateHandle(() => __QA.over()), el = o.asElement(), r = await f.evaluate(() => ({ n: __QA.n, foc: document.activeElement !== __QA.foc, sc: scrollY !== __QA.sc }));
  return { box: el, changed: r.n > 0 || r.foc || r.sc || f.url() !== was, errs: [...errs] };
}
async function openPath(path) { await fresh(); await f.evaluate(() => { window.__root = null }); for (let i = 0; i < path.length; i++) { const r = await tap(path[i], i > 0 && !path[i].page); if (!r.box) return false; await r.box.evaluate(e => { window.__root = e }) } return true }
async function closeIt(path, label) {
  const j = await f.evaluate(() => __QA.judge(window.__root)), res = { ...j };
  if (j.closeNow.length) { const at = await f.evaluate(n => { const b = [...__root.querySelectorAll('button,[role=button],a')].filter(b => __QA.CLOSE.test((b.getAttribute('aria-label') || b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50))); for (const e of b) { const q = __QA.reach(e); if (q.f === 'ok') return q } return null }, 0);
    if (at) { await page.touchscreen.tap(at.x, at.y + BAR); await rest(420); res.byButton = await f.evaluate(() => !(__root.isConnected && __root.checkVisibility({ visibilityProperty: true }) && __root.getBoundingClientRect().height > 1)).catch(() => true) } }
  if (!res.byButton) { const p = await f.evaluate(() => { const r = __root.getBoundingClientRect(), c = [[innerWidth / 2, r.top / 2], [innerWidth / 2, (r.bottom + innerHeight) / 2], [r.left / 2, innerHeight / 2], [(r.right + innerWidth) / 2, innerHeight / 2]]; return c.find(([x, y]) => x > 3 && y > 3 && x < innerWidth - 3 && y < innerHeight - 3 && !__root.contains(document.elementFromPoint(x, y)) && (x < r.left || x > r.right || y < r.top || y > r.bottom)) || null });
    if (p) { await page.touchscreen.tap(p[0], p[1] + BAR); await rest(420); res.byBeside = await f.evaluate(() => !(__root.isConnected && __root.checkVisibility({ visibilityProperty: true }) && __root.getBoundingClientRect().height > 1)).catch(() => true) } else res.byBeside = null }
  return res;
}
async function box(path, r) {
  await r.box.evaluate(e => { window.__root = e }); const key = await f.evaluate(() => { const c = [...__root.querySelectorAll('button,input,select')].slice(0, 6).map(e => e.className + e.tagName).join(); return __root.className + '|' + (__root.getAttribute('aria-label') || '').replace(/[A-Z]{4}\b/g, '') + '|' + c }), names = path.map(c => c.l);
  if (seenBoxes.has(key)) { out({ path: names, kind: 'box', same: seenBoxes.get(key).join(' > ') }); return }
  seenBoxes.set(key, names); const pic = `${TAG}_${size}_${String(++shots).padStart(2, '0')}.png`; await rest(150); await page.screenshot({ path: join(OUT, pic) });
  const inner = await f.evaluate(() => __QA.controls(__root)), j = await closeIt(path), who = { path: names, kind: 'box', pic, ...j };
  if (!j.byButton && !j.byBeside) out({ ...who, bad: 'TRAP', note: `no way out by a finger; buttons named: ${j.close.join(', ') || 'none'}${j.deep.length ? '; out of reach: ' + j.deep.join(', ') : ''}` });
  else if (!j.byButton && j.modal) out({ ...who, bad: 'NO CLOSE', note: `closes only by a tap beside it; ${j.close.length ? 'its ' + j.close.join(', ') + ' not in sight' : 'no closing button'}` });
  else out({ ...who, bad: j.deep.length ? 'OUT OF REACH' : !j.inside ? 'CUT' : j.wide.length ? 'WIDE' : undefined, note: j.deep.join(', ') || j.wide.join(', ') || (!j.inside ? j.box.join() : '') });
  if (path.length >= 3) return;
  let open = false;
  for (const c of inner) {
    if (left() < 0) { out({ path: [...names, c.l], kind: 'control', skipped: 'time' }); continue }
    if (c.off) { out({ path: [...names, c.l], kind: 'control', disabled: true }); continue }
    if (c.tag === 'SELECT' || c.tag === 'INPUT' && !/^(checkbox|radio|button)$/.test(c.type)) { if (!open || !await f.evaluate(() => !!window.__root?.isConnected && __root.getClientRects().length > 0).catch(() => false)) open = await openPath(path); await field([...path, c], true); continue }
    if (!open || !await f.evaluate(() => !!window.__root?.isConnected && __root.checkVisibility({ visibilityProperty: true }) && __root.getBoundingClientRect().height > 1).catch(() => false)) if (!await openPath(path)) { out({ path: names, kind: 'box', bad: 'NOT AGAIN', note: 'could not be opened a second time' }); return }
    open = true; await step([...path, c], true);
  }
}
/** a field is tapped, typed in (a list: another choice taken) and put back */
async function field(path, inBox) {
  const c = path.at(-1), o = { path: path.map(x => x.l), kind: 'field', type: c.type || (c.tag === 'SELECT' ? 'select' : 'text'), fs: c.fs };
  const h = (await f.evaluateHandle(([c, inBox]) => { const r = inBox ? (window.__root?.isConnected ? window.__root : null) : document.body; return r ? __QA.find(r, c) ?? null : null }, [c, inBox])).asElement(); if (!h) { out({ ...o, gone: true }); return }
  errs = [];
  if (c.tag === 'SELECT') { const v = await h.evaluate(e => { const x = [...e.options].find(q => !q.disabled && !q.selected); const was = e.value; return x ? [was, x.value] : null }); if (!v) { out({ ...o, one: true }); return }
    const q = await h.evaluate(e => __QA.reach(e)); if (q.f !== 'ok') { out({ ...o, bad: 'UNREACHABLE', note: q.f }); return } await h.selectOption(v[1]).catch(() => {}); await rest(350); const now = await h.evaluate(e => e.isConnected ? e.value : null).catch(() => null); out({ ...o, typed: true, bad: now !== null && now !== v[1] ? 'NOT CHOSEN' : errs.length ? 'SCRIPT ERROR' : undefined, note: errs[0] }); if (now !== null) await h.selectOption(v[0]).catch(() => {}); await rest(200); return }
  if (/range|color|file|date/.test(o.type)) { const q = await h.evaluate(e => __QA.reach(e)); out({ ...o, only: 'in reach', bad: q.f === 'ok' ? undefined : 'UNREACHABLE', note: q.f === 'ok' ? '' : q.f }); return }
  const q = await h.evaluate(e => __QA.reach(e)); if (q.f !== 'ok') { out({ ...o, bad: 'UNREACHABLE', note: q.f }); return }
  await page.touchscreen.tap(q.x, q.y + BAR); await rest(250); const on = await f.evaluate(e => document.activeElement === e || !e.isConnected, h).catch(() => false); // a field that opens a list of its own (the cursor is the list's): closed again, so that what stands under it can be tapped
  const list = () => f.evaluate(() => [...document.querySelectorAll('.pf-win')].some(e => e !== window.__root && !e.contains(window.__root) && e.getClientRects().length)).catch(() => false);
  if (await list()) { await page.keyboard.press('Escape'); await rest(350); out({ ...o, typed: true, note: 'opens its list', bad: await list() ? 'STAYS OPEN' : undefined }); return }
  if (!on) { out({ ...o, bad: 'NO CURSOR', note: await f.evaluate(() => document.activeElement?.className ?? '') }); return }
  const num = o.type === 'number' || await h.evaluate(e => /numeric|decimal/.test(e.inputMode)).catch(() => false), was = await h.evaluate(e => e.value).catch(() => ''); await page.keyboard.type(num ? '7' : 'ba', { delay: 40 }); await rest(350);
  const now = await f.evaluate(e => e.isConnected ? e.value : document.activeElement?.value ?? '', h).catch(() => ''); out({ ...o, typed: true, bad: now === was ? 'NOT TYPED' : errs.length ? 'SCRIPT ERROR' : undefined, note: errs[0] ?? '' });
  for (let i = 0; i < (num ? 1 : 2); i++) await page.keyboard.press('Backspace'); await rest(250);
}
async function step(path, inBox) {
  const c = path.at(-1), names = path.map(x => x.l), r = await tap(c, inBox), o = { path: names, kind: 'control', size: c.box.slice(2), tag: c.tag };
  if (r.gone) { out({ ...o, gone: true }); return }
  if (r.unreach) { out({ ...o, bad: 'UNREACHABLE', note: r.unreach }); return }
  if (r.left) { out({ ...o, went: r.left }); await fresh(); return }
  if (r.errs.length) out({ ...o, bad: 'SCRIPT ERROR', note: r.errs[0].slice(0, 200) });
  if (r.box && inBox && await r.box.evaluate(e => { const w = window.__root; const same = !!w && (w === e || w.contains(e) && !e.matches('[role=dialog],[role=menu],[role=listbox]') && getComputedStyle(e).position !== 'fixed' || !w.isConnected && w.className.split(' ')[0] === e.className.split(' ')[0] || e.contains(w)); if (same && !w.isConnected) window.__root = e; return same })) { out({ ...o, changed: true }); return }
  if (r.box) { out({ ...o, opened: true }); await box(path, r); return true }
  out({ ...o, changed: r.changed, bad: r.changed ? undefined : 'NO ANSWER', note: r.changed ? '' : `${c.tag} ${c.s.slice(-90)}` });
}
try {
  await fresh(); out({ path: ['page'], kind: 'page', ...await f.evaluate(() => __QA.page()) }); await page.screenshot({ path: join(OUT, `${TAG}_${size}_00.png`) });
  const all = await f.evaluate(() => __QA.controls(document.body)); console.log(name, size, all.length, 'controls'); let dirty = false;
  for (const c of all) {
    if (left() < 0) { out({ path: [c.l], kind: 'control', skipped: 'time' }); continue }
    if (c.off) { out({ path: [c.l], kind: 'control', disabled: true }); continue }
    if (c.tag === 'SELECT' || c.tag === 'INPUT' && !/^(checkbox|radio|button)$/.test(c.type)) { if (dirty) { await fresh(); dirty = false } await field([c], false); continue }
    if (dirty || !await f.evaluate(c => !!__QA.find(document.body, c), c).catch(() => false)) { await fresh(); dirty = false }
    dirty = await step([c], false) === true;
  }
} catch (e) { console.log('STOPPED', name, String(e).slice(0, 300)); steps.push({ path: ['crawl'], bad: 'STOPPED', note: String(e).slice(0, 300) }) }
writeFileSync(join(OUT, `${TAG}_${size}.json`), JSON.stringify(steps)); const n = k => steps.filter(k).length;
console.log(`DONE ${name} ${size}: tapped ${n(s => s.kind === 'control' && !s.disabled && !s.skipped && !s.gone)}, boxes ${n(s => s.kind === 'box' && !s.same)}, bad ${n(s => s.bad)}, not tapped ${n(s => s.skipped)}, ${Math.round((Date.now() - t0) / 1000)} s`);
await b.close(); await S.end?.(); process.exit(0);
