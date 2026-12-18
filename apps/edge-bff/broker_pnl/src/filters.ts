/* The page's filters, defined once (UD142, the user 2026-12-06: the expanded windows get the page's filters so "tidak
   bolak-balik ke halaman utama"): the filter bar (app.ts toolbar) and every window's strip (windows.ts fwStrip) draw them
   from FILTERS by key and wire them with wireFilters. They are the page's filters wherever they are shown: a change goes
   through hooks.setF (app.ts setF: the page and an open window drawn again, the light path), its button pressed in the
   next frame. */
import * as M from './model.ts';
import { S, hooks, period, prefetchPeriod } from './state.ts';
import { closePicker, cusPop, segHtml, uniBox, wireUniBox } from './controls.ts';
import { openBrokerPicker, pickList, pickSummary } from '../../shared/broker-picker.ts';
import { BEH, BSH, W } from './words.ts';
import { fitSegs } from './segfit.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = M.esc;

export type FKey = 'per' | 'st' | 'beh' | 'typ' | 'brk' | 'acc' | 'uni';
/** UD162: Broker All | Chosen (the user 2026-12-08: "Broker: All | Chosen ... hanya klik chose yang membuka pop up box"):
    Chosen says what it holds and opens the shared picker each time it is pressed; All clears it */
function brkControl(F: M.Filters): string {
  const on = F.brk.length > 0, label = on ? `${W.bar.chosen} · ${pickSummary(M.brkPick(F))}` : W.bar.chosen;
  return `<div class="seg sm${on ? ' chg' : ''}" role="radiogroup" aria-label="${esc(W.bar.broker)}" data-f="brk">`
    + `<button type="button" role="radio" aria-checked="${!on}" class="${on ? '' : 'on'}" data-v="all">${esc(W.bar.all)}</button>`
    + `<button type="button" role="radio" aria-checked="${on}" class="${on ? 'on' : ''}" data-v="sel" aria-haspopup="dialog" aria-expanded="false" title="${esc(on ? pickList(M.brkPick(F)) || label : W.bar.chosenTip)}">${esc(label)}</button></div>`;
}
/** the Investor type: All | Domestic | Foreign (UD162: All by default); while Broker is Chosen the type is set per broker,
    so the control shows All with the other two greyed and says where to change it */
function typControl(F: M.Filters): string {
  const per = F.brk.length > 0, tip = per ? W.bar.typPerBroker : undefined;
  return segHtml('typ', [['all', W.bar.all, tip], ['D', W.bar.domestic, tip, per], ['F', W.bar.foreign, tip, per]], per ? 'all' : F.typ, W.bar.investor, 'all');
}
/** the filter bar's filters, in its order */
export const PAGE_FILTERS: readonly FKey[] = ['per', 'st', 'beh', 'typ', 'brk', 'acc', 'uni'];

/** the Accumulation buttons: one per criterion edge-bff serves (catalog/broker_pnl_criteria.json), its label and tooltip
    with the parameters written in (the page names no criterion); a criterion over the group's own net greyed with the
    note while the group is every broker-side (UD152, model.ts accOff) */
function accOpts(F: M.Filters): [string, string, string, boolean][] {
  return S.criteria.map(c => {
    const tip = M.critText(c.tip, c, S.figures), held = c.release ? W.bar.accRelease[c.release] : '', off = M.accOff(c, F, S.figures);
    return [c.id, M.critText(c.label, c, S.figures), off ? W.bar.accNeedsGroupTip : held ? `${tip}. ${held}` : tip, off] as [string, string, string, boolean];
  });
}
const seg = (name: keyof M.Filters, opts: [string, string, string?, boolean?, string?][], val: string, label: string) => segHtml(name, opts, val, label, (M.DEF as any)[name]);
/** the Accumulation control: Any pressed while the chosen criterion is off (the choice is kept: it applies again once an
    Investor type or a broker is picked), the note beside it when any criterion is off (UD152) */
function accControl(F: M.Filters): string {
  const opts = accOpts(F), applied = M.accApplied(F, S.criteria, S.figures), anyOff = opts.some(o => o[3]);
  const note = anyOff ? `<span class="acc-note" role="note">${esc(W.bar.accNeedsGroup)}</span>` : '';
  return g(W.bar.accumulation, seg('acc', [['all', W.bar.any], ...opts], applied ? applied.id : 'all', W.bar.accumulation) + note);
}
const g = (label: string, inner: string, tip = '') => `<div class="g"${tip ? ` title="${esc(tip)}"` : ''}><span class="plab">${esc(label)}</span>${inner}</div>`;
/** each filter's control (its label and its buttons, picker or box) for the filters F */
const FILTERS: Record<FKey, (F: M.Filters) => string> = {
  per: F => {
    const per: [string, string, string?][] = M.PRESETS.map(p => [p, p]);
    if (S.canCustom) per.push(['CUS', W.bar.custom, F.cus ? W.bar.customSet(M.fDY(F.cus.from), M.fDY(F.cus.to)) : W.bar.customTip]);
    return g(W.bar.period, seg('per', per, F.per, W.bar.period));
  },
  st: F => g(W.bar.show, seg('st', [['all', W.bar.all], ['uw', W.bar.uw], ['pf', W.bar.pf]], F.st, W.bar.show)),
  // UD450 B c: on a narrow strip the behaviours take the short words the cost card's list writes (BSH), their full names kept
  beh: F => g(W.bar.behaviour, seg('beh', [['all', W.bar.all], ...(M.BKEYS.map(k => [k, BEH[k], undefined, undefined, BSH[k]]) as [string, string, undefined, undefined, string][])], F.beh, W.bar.behaviour)),
  typ: F => g(W.bar.investor, typControl(F)),
  brk: F => g(W.bar.broker, brkControl(F)),
  acc: F => accControl(F),
  uni: F => g(W.uni.label, uniBox(F.uni), W.uni.tip),
};
/** the controls of these filters, in this order */
export const filterHtml = (keys: readonly FKey[], F: M.Filters = S.F) => keys.map(k => FILTERS[k](F)).join('');
/** after the next painted frame (a pressed button shows before the work it starts) */
export const afterPaint = (f: () => void) => requestAnimationFrame(() => setTimeout(f, 0));
/** where a strip's filters go: the page's (the filter bar), or a window's own (the user 2026-12-06: a window does not
    change the page, "as light as possible"; windows.ts SINK) */
export interface FilterSink { F: () => M.Filters; set: (k: keyof M.Filters, v: unknown) => void; patch: (p: Partial<M.Filters>) => void; setCustom: (r: { from: string; to: string }) => void }
const PAGE: FilterSink = { F: () => S.F, set: (k, v) => hooks.setF(k, v), patch: p => hooks.setFs(p), setCustom: r => hooks.setCustom(r) };
/** the filters' controls inside `root` wired: a radio button pressed at once, the filter applied after the next frame
    (the user 2026-12-06: "pas ngefilter disini juga kayaknya rada berat, ada delay"); Custom's dates, the Broker picker
    and the Universe picker */
export function wireFilters(root: HTMLElement, to: FilterSink = PAGE) {
  // check C1207-H04: a period pressed reads its files at once (the press is a click's worth before the click)
  $$('.seg[data-f="per"] button', root).forEach(b => b.addEventListener('pointerdown', e => { if (e.button === 0) prefetchPeriod(b.dataset.v as string, to.F()) }));
  $$('.seg[data-f] button', root).forEach(b => b.addEventListener('click', e => {
    const sg = b.parentNode as HTMLElement, f = sg.dataset.f as keyof M.Filters, v = b.dataset.v as string;
    if (v === 'CUS') { e.stopPropagation(); const per = period(to.F()); cusPop(b, S.meta?.sessions ?? [], per ? { from: per.from, to: per.to } : null, r => to.setCustom(r), M.mainCustomMax(S.meta?.periods)); return }
    if (f === 'brk') { e.stopPropagation(); brkPress(b, v, to); return }
    $$('button', sg).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)) });
    afterPaint(() => { if ((to.F() as any)[f] !== v) to.set(f, v) });
  }));
  const ub = $('.unq', root); if (ub) wireUniBox(ub, v => to.set('uni', v), to.F().uni);
  fitSegs(root);                       // UD450 B c: each control whole on its line, its label beside it or above it
}

/** Broker: Chosen opens the shared picker on what the filter holds (UD162); All clears the brokers and their class */
function brkPress(b: HTMLElement, v: string, to: FilterSink) {
  const u = S.u as M.Universe | null;
  if (v !== 'sel') { if (to.F().brk.length) to.patch({ brk: [], bcl: '' }); return }
  if (!u) return;
  closePicker();
  // UD188 (the user 2026-12-10: "tidak ada logic yang membuat dia di grayed out"): every switch on offer (UD165 b undone);
  // a broker-side chosen without a trade or a position in the period is named on the toolbar once its figures are read
  openBrokerPicker({ brokers: u.profile, start: M.brkPick(to.F()), classes: u.classes, owner: b, apply: p => to.patch(M.brkFilters(p, u.profile)) });
}
