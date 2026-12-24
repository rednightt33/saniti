/** The filter and preset bar, two rows: the first of the ten layouts offered on 2026-12-24 (the user: "pake opsi 1").
    It takes the facts (BarModel) and returns only markup; app.ts owns the state, the menus and the clicks. */
export type Filt = { k: string; l: string; v: string; t: string; m: string; on: boolean; clr: string };
export type Pre = { id: string; name: string; why: string; cat: string; n: number | null; act: string; cur: boolean; ok: boolean };
export type BarModel = {
  f: Filt[]; extra: { t: string; l: string; v: string; m: string; clr: string }[]; more: number; stale: { on: boolean; n: number }; brk: { on: boolean; n: number }; na: number;
  eligible: string; total: string; upTo: boolean; hits: string; stalled: boolean; cats: { k: string; t: string; ok: number; all: number }[]; cat: string; all: Pre[]; list: Pre[]; mine: Pre[]; cur: Pre | null; title: string; changed: boolean;
  esc: (s: string) => string; ic: (n: string, c?: string) => string };
type M = BarModel;

/* ---- the parts every option shares ---- */
const menuB = (m: M, k: string, inner: string, c = '', title = '') => `<button type="button" class="btn ${c}" data-a="${k}" aria-haspopup="${k.startsWith('more') ? 'dialog' : 'menu'}"${k.startsWith('more') ? '' : ' aria-expanded="false"'}${title ? ` title="${m.esc(title)}"` : ''}>${inner}</button>`;
const fB = (m: M, f: Filt, c = '') => menuB(m, 'menu:' + f.m, m.esc(f.t.replace(/ a day$/, '')) + m.ic('chev'), `${c}${f.on ? ' set' : ''}`, `${f.l}: ${f.v}`);
const extraB = (m: M) => m.extra.map(x => menuB(m, x.m, m.esc(x.t) + m.ic('chev'), 'set', `${x.l}: ${x.v}`)).join('');
const moreB = (m: M, t = 'More filters') => menuB(m, 'more', `${m.ic('filter')}${t}${m.more ? `<span class="cnt">${m.more}</span>` : ''}`);
const count = (m: M) => `<span class="bx-n" id="cnt">${m.upTo ? 'up to ' : ''}<b>${m.eligible}</b> of ${m.total} stocks</span>`;
const fold = (m: M) => `<button type="button" class="iconbtn" data-a="fold" aria-expanded="true" aria-label="Fold the filters and presets" title="Fold the filters and presets"><svg class="ic" style="transform:rotate(180deg)" aria-hidden="true"><use href="#i-chev"/></svg></button>`;
const tick = (m: M, on: boolean, t: string, n: number, k: string, title: string) => `<label class="bx-t" title="${m.esc(title)}"><input type="checkbox" data-uq="${k}"${on ? ' checked' : ''}>${t} <i>${n}</i></label>`;
const ticks = (m: M) => tick(m, m.stale.on, 'Hide stale', m.stale.n, 'traded_on_eval_date', 'Stocks that did not trade on the last session') + tick(m, m.brk.on, 'Hide price breaks', m.brk.n, 'exclude_price_breaks', 'Stocks with a price break (a split or a rights issue the prices do not carry yet)');
const naB = (m: M) => `<button type="button" class="bx-a" data-a="menu:na" aria-haspopup="dialog" aria-expanded="false" title="Filters, indicators and presets that wait for data">Not available yet <i>${m.na}</i></button>`;
const reset = (m: M) => m.changed ? `<button type="button" class="bx-a" data-a="ureset" title="Back to the default filters">Reset filters</button>` : '';
// a preset's chip: the chip itself, and on its right end the circled "!" that says what the preset screens (the user
// 2026-12-24: the sentence under the bar becomes a hover box on the preset's name). Two buttons in one grid cell, not one
// button inside the other
const pill = (m: M, p: Pre) => `<span class="pcw"><button type="button" class="btn pc pcx${p.cur ? ' on' : ''}" aria-pressed="${p.cur}"${p.ok ? ` data-a="${p.act}:${p.id}"` : ' disabled'}>${m.esc(p.name)}${p.n == null ? '' : `<i>${p.n}</i>`}</button><button type="button" class="why" data-why="${m.esc(p.ok ? p.why : p.why + ' Not available yet: its data is not loaded.')}" data-whyt="${m.esc(p.name)}" aria-label="What ${m.esc(p.name)} screens"><svg class="ic" aria-hidden="true"><use href="#i-why"/></svg></button></span>`;
const pills = (m: M, xs: Pre[]) => `<div class="bx-p" id="pfl">${xs.map(p => pill(m, p)).join('') || '<span class="bx-q">No saved screens yet. Build a screen, then press Save screen.</span>'}</div>`;
const allB = (m: M, t = 'All presets', c = '') => menuB(m, 'menu:preset', `${t}${m.ic('chev')}`, c);
const L = (t: string) => `<span class="bx-l">${t}</span>`;

// two rows. The checkboxes and "Not available yet" stand on the filters' line; where that line has no room for them,
// app.ts gives them a line of their own, so the presets keep the whole of theirs
export const barHtml = (m: M) => `<div class="bx-r">${L('Filters')}<div class="bx-f">${m.f.map(f => fB(m, f)).join('')}${extraB(m)}${moreB(m, 'More')}</div><div class="bx-e">${ticks(m)}${reset(m)}${naB(m)}</div>${count(m)}${fold(m)}</div>
<div class="bx-r">${L('Presets')}${pills(m, m.all.filter(p => p.ok))}${allB(m)}</div>`;
