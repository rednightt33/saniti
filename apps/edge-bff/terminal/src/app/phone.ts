/* EXEC-MOBILE-LOOK stage 3 (the user 2026-12-31: "bagian terminal terlalu sempit"; "Untuk terminal kalau bisa pentok kiri aja"; the mock-up of that
   day, verification/mobile_look/mockup_final_v2.html): the Terminal on a phone, while EDGE's bar draws its head. The chart takes the whole width; its
   toolbar is one row at the foot (the instrument, the timeframe, Draw, Indicators, More) and the drawing tools stand above it when asked for.

   Nothing here does a thing of its own: every button presses the toolbar's or the legend row's own, and the lists are read from them when they open,
   so what a part adds to the toolbar or to an indicator's row is on a phone too, without a word here. The look: styles/phone.css. */
import { phoneHead } from '../../../shared/phone-head.ts';
import { closeSheet, phoneSheet, pullDown, SHEET_ICON } from '../../../shared/phone-sheet.ts';
import { dateFormat } from '../data/intlCache';
import type { Ctx } from './context';
import { $ } from './context';
import { onPhone, phoneHooks, type OpenedSettings } from './phoneMode';

const ABOUT = 'One stock, its indicators and who bought and sold it.';
const say = phoneHead(() => {});                             // once a page: a build in place keeps it (life.ts PAGE_ATTRS)
const ic = (d: string) => `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  down: SHEET_ICON.down, draw: ic('<path d="M4 16l.8-3.2L13.500 4.100l2.400 2.400-8.700 8.700z"/>'), more: ic('<path d="M4.500 10h.01M10 10h.01M15.500 10h.01" stroke-width="2.600"/>'),
  off: ic('<path d="M3.500 3.500l13 13M8 5.200A8 8 0 0 1 17.500 10a10 10 0 0 1-2 2.600M5.200 6.600A10 10 0 0 0 2.500 10a8 8 0 0 0 10 4.500M8.400 8.500a2.200 2.200 0 0 0 3 3.100"/>'),
  on: ic('<path d="M2.500 10a8.200 8.200 0 0 1 15 0 8.200 8.200 0 0 1-15 0z"/><circle cx="10" cy="10" r="2.300"/>'), list: ic('<path d="M4 5h12M4 10h12M4 15h12"/>'),
  tune: ic('<path d="M3 6h9M16 6h1M3 14h1M8 14h9"/><circle cx="14" cy="6" r="2"/><circle cx="6" cy="14" r="2"/>'),
  bin: ic('<path d="M4 5.500h12M8 5.500V3.500h4v2M5.500 5.500l.7 11h7.600l.7-11"/>'), plus: ic('<path d="M10 4v12M4 10h12"/>'), up: ic('<path d="M10 16V4M5 9l5-5 5 5"/>'), dn: ic('<path d="M10 4v12M5 11l5 5 5-5"/>'), bell: ic('<circle cx="10" cy="11" r="5.500"/><path d="M10 8v3l2 1.500M4 4.500L6 3M16 4.500L14 3"/>'),
};
/** a timeframe held this long opens the strip, as a slide this far does at once; each step of the finger is one timeframe */
const HOLD_MS = 250, SLIDE_PX = 16, STEP_PX = 24;
const button = (cls: string, html: string, press: (e: MouseEvent) => void, label = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html; b.onclick = press; if (label) b.setAttribute('aria-label', label); return b };
const text = (t: string) => { const s = document.createElement('span'); s.textContent = t; return s };
const shown = (e: Element) => !(e as HTMLElement).hidden && getComputedStyle(e).display !== 'none';
const nameOf = (b: Element) => (b.querySelector('[data-text]')?.getAttribute('data-text') || b.getAttribute('data-text') || b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim();

export function initPhone(ctx: Ctx): void {
  const root = document.documentElement, tools = document.querySelector('.main-col .tvbar') as HTMLElement, wrap = document.querySelector('.chart-wrap') as HTMLElement;
  const legend = wrap.querySelector('.chart-legend') as HTMLElement, frames = $('timeframeGroup') as HTMLElement;

  /* ---- the row at the foot ---- */
  const bar = document.createElement('nav'); bar.className = 'ph-bar'; bar.setAttribute('aria-label', 'Chart tools');
  const sym = button('ph-sym', '', () => ($('symbolPill') as HTMLElement).click()), tf = button('ph-tf', '', () => { if (!held()) timeframes() });
  const draw = button('', `${I.draw}<span>Draw</span>`, () => drawing(!root.classList.contains('ph-draw')));
  const ind = button('', `${$('indBtn').querySelector('svg')?.outerHTML ?? ''}<span>Indicators</span>`, () => indicators()), more = button('', `${I.more}<span>More</span>`, () => rest());
  tf.setAttribute('aria-haspopup', 'dialog'); ind.setAttribute('aria-haspopup', 'dialog'); more.setAttribute('aria-haspopup', 'dialog');
  bar.append(sym, tf, draw, ind, more); document.body.append(bar);
  const drawing = (on: boolean) => { root.classList.toggle('ph-draw', on); draw.setAttribute('aria-expanded', String(on)) };
  drawing(false);
  const paint = () => {
    sym.innerHTML = $('symText').innerHTML; sym.setAttribute('aria-label', `Change symbol: ${sym.textContent?.trim()}`);
    const at = frames.querySelector('button.active')?.textContent?.trim() || 'D'; tf.innerHTML = `<b></b>${I.down}`; tf.querySelector('b')!.textContent = at; tf.setAttribute('aria-label', `Timeframe: ${at}`);
  };
  paint(); const redraw = new MutationObserver(paint);
  redraw.observe($('symText'), { childList: true, subtree: true, characterData: true }); redraw.observe(frames, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

  /* a group of the toolbar's choices (the timeframes, candles or line) as the same choices in a sheet */
  const choices = (group: Element, done: () => void) => {
    const g = document.createElement('div'); g.className = 'ph-ops'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', group.getAttribute('aria-label') || '');
    for (const b of group.querySelectorAll<HTMLButtonElement>('button')) {
      const c = button(b.classList.contains('active') ? 'on' : '', b.innerHTML, () => { b.click(); done() }, b.getAttribute('aria-label') || '');
      c.disabled = b.disabled; c.setAttribute('aria-pressed', String(b.classList.contains('active'))); if (b.title) c.title = b.title; g.append(c);
    }
    return g;
  };
  const timeframes = () => phoneSheet({ title: 'Timeframe', body: (at, close) => at.append(choices(frames, close)) });

  /* the timeframe held (the user 2027-01-01: "D, kalau di hold kemudian di fingertipnya dinaikin diturunin, akan merubah time frame"): the timeframes
     stand in a strip above the row, the one under the finger in its middle; up is longer, down is shorter; the release takes it */
  const held = (() => {
    const strip = document.createElement('div'), row = document.createElement('div'); strip.className = 'ph-strip'; strip.hidden = true; strip.setAttribute('aria-hidden', 'true'); strip.append(row); document.body.append(strip);
    let id = -1, y = 0, from = 0, at = 0, timer = 0, all: string[] = [], quiet = 0;
    const show = () => {
      const b = [...frames.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]; if (!b.length) return;
      all = b.map(x => x.dataset.timeframe!); from = at = Math.max(0, b.findIndex(x => x.classList.contains('active')));
      row.replaceChildren(...b.map(x => text(x.textContent!.trim()))); strip.hidden = false; mark();
    };
    const mark = () => { row.style.setProperty('--at', String(at)); [...row.children].forEach((c, i) => c.classList.toggle('on', i === at)) };
    const end = (take: boolean) => {
      clearTimeout(timer); id = -1; if (strip.hidden) return;
      strip.hidden = true; quiet = performance.now() + 400;
      if (take && at !== from) frames.querySelector<HTMLButtonElement>(`button[data-timeframe="${CSS.escape(all[at])}"]`)?.click();
    };
    tf.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary) return; id = e.pointerId; y = e.clientY; tf.setPointerCapture(id); clearTimeout(timer); timer = window.setTimeout(show, HOLD_MS) });
    tf.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      if (strip.hidden) { if (Math.abs(e.clientY - y) > SLIDE_PX) { clearTimeout(timer); show() } else return }
      const want = from + Math.round((y - e.clientY) / STEP_PX), to = Math.max(0, Math.min(all.length - 1, want));
      if (want !== to) y = e.clientY + (to - from) * STEP_PX;     // past the last one: the way back starts here
      if (to !== at) { at = to; mark() }
    });
    tf.addEventListener('pointerup', e => { if (e.pointerId === id) end(true) }); tf.addEventListener('pointercancel', e => { if (e.pointerId === id) end(false) });
    tf.addEventListener('contextmenu', e => e.preventDefault());
    return () => performance.now() < quiet;                  // the click a browser sends after the hold
  })();

  /* what else is on the toolbar, in its order: a button is a line, a group its choices on a line. Left out: what stands on the row at the foot
     itself, and the opener of a panel this width does not have (terminal.css hides Statistics at 900 px and below) */
  const rest = () => phoneSheet({ title: 'More', body: (at, close) => {
    for (const c of [...tools.children] as HTMLElement[]) {
      if (c.matches('.divider,#symbolPill,#symSearch,#timeframeGroup,#indBtn') || !shown(c)) continue;
      const panel = c.getAttribute('aria-controls'); if (c.id === 'statsOpen' && panel && !shown($(panel))) continue;
      if (c.matches('nav,[role=group]')) { const l = document.createElement('div'); l.className = 'ph-grp'; l.append(text(c.getAttribute('aria-label') || ''), choices(c, close)); at.append(l); continue }
      for (const b of c.matches('button') ? [c as HTMLButtonElement] : [...c.querySelectorAll<HTMLButtonElement>('button')].filter(shown)) {
        const l = button('ps-li', b.getAttribute('aria-haspopup') === 'menu' ? I.list : b.querySelector('svg')?.outerHTML || I.plus, () => { close(); b.click() }); l.append(text(nameOf(b))); l.disabled = b.disabled; at.append(l);
      }
    }
  } });

  /* ---- a drawing chosen by a tap: its name and its removal above the row (the user 2027-01-01: "should appear option untuk remove. Ini berlaku
     untuk semua drawing") ---- */
  const picked = document.createElement('div'); picked.className = 'ph-pick'; picked.hidden = true; picked.setAttribute('role', 'toolbar'); picked.setAttribute('aria-label', 'Chosen drawing');
  const what = text(''); picked.append(what, button('', `${I.bin}<span>Remove</span>`, () => phoneHooks.drawings?.remove())); document.body.append(picked);
  phoneHooks.chose = () => { const n = phoneHooks.drawings?.chosen() ?? []; picked.hidden = !n.length; if (!n.length) return; what.textContent = n.length > 1 ? `${n.length} drawings` : n[0];
    /* a low chart at the foot (the Flow Timeline) would stand under it, with the line just chosen: then it stands above that chart */
    const on = phoneHooks.drawings!.on()?.getBoundingClientRect(); picked.style.bottom = ''; if (on && on.height < innerHeight * .4 && on.bottom > picked.getBoundingClientRect().top) picked.style.bottom = `${innerHeight - on.top + 4}px` };
  phoneHooks.chose();

  /* ---- the indicators on the chart: a line each, its settings and its eye ---- */
  const rows = () => [...wrap.querySelectorAll<HTMLElement>('.ind-row')].filter(r => !r.hidden && r.style.display !== 'none');
  const eyeOf = (r: HTMLElement) => r.querySelector<HTMLButtonElement>(':scope > [data-act=eye], :scope > .ind-eye[aria-pressed]:not([data-act])');
  const seen = (r: HTMLElement) => eyeOf(r)?.getAttribute('aria-pressed') !== 'false';
  const words = (r: HTMLElement) => { const k = r.querySelector('.ind-k'), set = k?.querySelector('.ind-set')?.textContent?.trim() ?? ''; return { name: (set ? k!.querySelector('.ind-own')?.textContent : k?.textContent)?.trim() ?? '', set: set.replace(/^\((.*)\)$/, '$1') } };
  const ink = (r: HTMLElement) => { const s = r.querySelector<HTMLElement>(':scope > b > span[style*="color"]'); return s && !/--text-/.test(s.style.color) ? s.style.color : r.style.getPropertyValue('--ink') };
  function indicators(): void {
    let list: HTMLElement;
    const lines = () => rows().map((r, i) => {
      const { name, set } = words(r), on = seen(r), l = document.createElement('div'); l.className = `ph-ind${on ? '' : ' off'}`;
      const cfg = r.querySelector<HTMLButtonElement>(':scope > [data-act=cfg]'), x = r.querySelector<HTMLButtonElement>(':scope > .ind-x'), eye = eyeOf(r);
      const settings = () => { closeSheet(); fromList = true; cfg!.click(); fromList = false };
      const n = button('ph-name', '<i></i>', () => cfg && settings()); n.disabled = !cfg; if (ink(r)) (n.firstChild as HTMLElement).style.background = ink(r);
      const t = document.createElement('span'); t.append(name); if (set) { const s = document.createElement('small'); s.textContent = set; t.append(s) } n.append(t); l.append(n);
      if (cfg) l.append(button('ph-ib', cfg.innerHTML, settings, `Settings of ${name}`));
      else if (x) l.append(button('ph-ib', x.innerHTML, () => { x.click(); fill() }, `Remove ${name}`));
      if (eye) { const e = button('ph-ib', on ? I.on : I.off, () => { eye.click(); fill(i) }, `${on ? 'Hide' : 'Show'} ${name}`); e.dataset.eye = String(i); l.append(e) }
      return l;
    });
    const fill = (at?: number) => { const y = list.scrollTop, all = lines(); list.replaceChildren(...all); if (!all.length) { const p = document.createElement('p'); p.className = 'ph-none'; p.textContent = 'No indicator on the chart yet.'; list.append(p) }
      list.scrollTop = y; if (at !== undefined) list.querySelector<HTMLElement>(`[data-eye="${at}"]`)?.focus({ preventScroll: true }) };
    phoneSheet({ title: 'Indicators', body: at => { list = at; fill() },
      foot: (at, close) => at.append(button('ps-btn pri', `${I.plus}Add indicator`, () => { close(); ($('indBtn') as HTMLElement).click() })) });
  }

  /* ---- the settings of one: from the list with a way back, what its line on the chart does besides, and a number with − and + ---- */
  let fromList = false;
  phoneHooks.settings = ({ host, row, moves, alert }: OpenedSettings) => {
    if (!onPhone()) return;
    const dlg = host.querySelector('.idlg') as HTMLElement, head = dlg.querySelector('.idlg-head') as HTMLElement, body = dlg.querySelector('.idlg-body') as HTMLElement;
    const act = (a: string) => (dlg.querySelector(`.idlg-foot [data-act="${a}"]`) as HTMLElement | null)?.click();
    dlg.tabIndex = -1; dlg.focus({ preventScroll: true });    // a field's focus would bring the keyboard over the chart
    if (fromList) head.prepend(button('ph-back', SHEET_ICON.back, () => { act('cancel'); indicators() }, 'Back to the indicators'));
    head.insertAdjacentHTML('afterbegin', '<i class="ps-grip" aria-hidden="true"></i>'); pullDown(head, dlg, () => (dlg.querySelector('.idlg-x') as HTMLElement).click());
    const info = dlg.querySelector('.idlg-info') as HTMLElement | null;
    if (info) { info.classList.add('ph-cut'); if (info.scrollHeight > info.clientHeight + 1) { const m = button('ph-all', 'More', () => { const cut = info.classList.toggle('ph-cut'); m.textContent = cut ? 'More' : 'Less'; m.setAttribute('aria-expanded', String(!cut)) }); m.setAttribute('aria-expanded', 'false'); info.after(m) } }
    /* the buttons of its line and of its pane that the phone's line does not show */
    const extras = () => {
      const at = document.createElement('div'); at.className = 'ph-acts';
      const add = (html: string, label: string, run: () => void, cls = '') => { const b = button(cls, html, () => { act('ok'); if (host.hidden) run() }); b.append(text(label)); at.append(b) };
      if (alert) add(I.bell, 'Add alert', alert);
      for (const m of moves?.querySelectorAll<HTMLButtonElement>('button[data-dir]') ?? []) if (!m.disabled) add(m.innerHTML, m.dataset.label || '', () => m.click());
      for (const b of row.querySelectorAll<HTMLButtonElement>(':scope > .ind-eye[data-act]')) if (!/^(eye|cfg|more|preset|del)$/.test(b.dataset.act!) && !b.disabled) add(b.innerHTML, b.dataset.label || nameOf(b), () => b.click());
      const x = row.querySelector<HTMLButtonElement>(':scope > .ind-x'); if (x) add(x.innerHTML, 'Remove', () => x.click(), 'down');
      return at;
    };
    const fit = () => {
      for (const n of body.querySelectorAll<HTMLInputElement>('input.idlg-in')) {
        if (n.parentElement?.classList.contains('ph-step') || !(n.type === 'number' || n.type === 'text' && /^(numeric|decimal)$/.test(n.inputMode))) continue;
        const s = document.createElement('span'); s.className = 'ph-step'; n.replaceWith(s);
        const name = n.closest('.idlg-row')?.querySelector('span')?.textContent ?? '';
        const step = (up: boolean) => button('', up ? '+' : '−', e => { e.preventDefault();
          if (n.type === 'number') { up ? n.stepUp() : n.stepDown(); n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })) }
          else n.dispatchEvent(new KeyboardEvent('keydown', { key: up ? 'ArrowUp' : 'ArrowDown', cancelable: true })) }, `${name}: ${up ? 'more' : 'less'}`);
        s.append(step(false), n, step(true));
      }
      if (!body.querySelector(':scope > .ph-acts')) body.append(extras());
      seenBody.takeRecords();
    };
    const seenBody = new MutationObserver(fit); seenBody.observe(body, { childList: true, subtree: true }); fit();
  };

  /* ---- the names on the price chart: a press opens the list; beside the date how many are hidden. A pane's line folds it ---- */
  const hidden = button('ph-hid', '', () => indicators()); legend.append(hidden);
  let had = -1;                                              // written on a change only: it stands in what is watched
  const count = () => { const n = rows().filter(r => !seen(r)).length; if (n === had) return; had = n; hidden.hidden = !n; hidden.innerHTML = `${I.off}${n}`; hidden.setAttribute('aria-label', `${n} hidden: open the indicators`) };
  new MutationObserver(() => count()).observe(wrap, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed'] }); count();
  wrap.addEventListener('click', e => {
    const r = (e.target as HTMLElement).closest<HTMLElement>('.ind-row');
    if (!onPhone() || !r || (e.target as HTMLElement).closest('button,input,select,.fl')) return;
    // its pane's chevron: the same place among those of its kind (two RSI panes have two)
    const kin = (q: string) => [...wrap.querySelectorAll<HTMLElement>(`:scope > ${q}[data-def="${CSS.escape(r.dataset.def || '')}"]`)];
    const fold = r.classList.contains('in-pane') ? kin('.ind-fold')[kin('.ind-row.in-pane').indexOf(r)] : null;
    if (fold) fold.click(); else indicators();
  });

  /* ---- the Flow Timeline's head on one line: its net on the day under the finger; its figures and choices behind a button ---- */
  const fh = $('flowHead') as HTMLElement, net = document.createElement('b'), choose = button('ph-flt', I.tune, () => flow(), 'Flow Timeline: figures and filters');
  net.className = 'ph-net'; fh.querySelector('.flow-title')!.append(net); fh.insertBefore(choose, $('flowCollapse')); choose.setAttribute('aria-haspopup', 'dialog');
  const tip = $('flowTip') as HTMLElement, readNet = () => { const b = tip.querySelector('.lg-i b'), none = tip.querySelector('.flow-nodata-tip'); const last = none && ctx.lastTipIdx === ctx.N - 1 ? $('flowSummary').querySelector('.flow-stat-val') as HTMLElement | null : null;
    net.className = `ph-net ${b?.className ?? last?.className.replace('flow-stat-val', '') ?? 'none'}`; net.textContent = b?.textContent ?? last?.textContent ?? (none ? 'No data yet' : '') };
  /* a day the broker data has not reached: at rest its newest day (the first figure of the panel), under the finger said so */
  const netSeen = new MutationObserver(readNet); for (const n of [tip, $('flowSummary')]) netSeen.observe(n, { childList: true, subtree: true, characterData: true }); readNet();
  const flow = () => {
    const parts = [$('flowSummary'), $('flowFilters'), document.querySelector('#flowBody .pill-toggle')].filter(Boolean) as HTMLElement[], homes = parts.map(p => { const c = document.createComment('phone'); p.before(c); return c });
    phoneSheet({ title: 'Flow Timeline', body: at => { at.classList.add('ph-flow'); at.append(...parts) }, closed: () => parts.forEach((p, i) => homes[i].replaceWith(p)) });
  };

  /* ---- its head in EDGE's bar: the last days of its data, the chart's own notes behind its name ---- */
  const day = (k: string, whole: boolean) => dateFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(whole ? { weekday: 'short', year: 'numeric' } : {}) }).format(new Date(k.slice(0, 10) + 'T00:00:00Z')).replace(',', '');
  const head = () => {
    const keyAt = (i: number) => { const d: any = ctx.dates[i]; return typeof d === 'string' ? d : typeof d === 'number' ? new Date(d * 1000).toISOString() : d ? `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` : '' };
    const p = keyAt(ctx.N - 1), b = ctx.brokerEnd >= 0 && shown($('flowPanel')) ? keyAt(ctx.brokerEnd) : '';
    const notes = [...wrap.querySelectorAll('.tf-notes > *')].map(n => n.textContent?.replace(/\s+/g, ' ').trim() ?? '').filter(Boolean);
    say({ about: ABOUT, acts: [], notes, dates: [...(p ? [{ name: 'Prices', at: `to ${day(p, true)}`, short: `Prices ${day(p, false)}`, tone: 'pos' as const }] : []),
      ...(b ? [{ name: 'Broker', at: `to ${day(b, true)}`, short: `Broker ${day(b, false)}`, tone: b.slice(0, 10) < p.slice(0, 10) ? 'warn' as const : 'pos' as const }] : [])] });
  };
  head(); const told = new MutationObserver(head); const notesAt = () => { const n = wrap.querySelector('.tf-notes'); if (n) told.observe(n, { childList: true, subtree: true, characterData: true }) };
  notesAt(); new MutationObserver(() => { notesAt(); head() }).observe(wrap, { childList: true });

  /* turned from upright to lying (or back) past EDGE's own limit: the row, the axes and the Flow's height follow */
  let was = onPhone();
  new MutationObserver(() => { if (onPhone() === was) return; was = onPhone(); closeSheet(); ctx.fitSides?.(); ctx.fitLeft?.(); ctx.refitFlow?.() }).observe(root, { attributes: true, attributeFilter: ['data-head'] });
}
