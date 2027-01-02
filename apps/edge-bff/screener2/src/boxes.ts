/* Three boxes that open by a press: the brokers a condition can be of, the columns beside the stocks, and the settings of one of them (the gear in its head). In the file that is asked for once the page stands (press.ts). */
import { anyClass, brokerRow, brokerTitle, classKeyOf, pickCounted } from '../../shared/broker-picker.ts';
import { GROUPS, MENU, firstOf, keyOf, named, ownOf, startOf, type Figure } from '../../shared/screen-columns.ts';
import { esc } from '../../screener/src/format.ts';
import type { Cond, Ind, Meta } from './api.ts';
import { OWN1, brokersT, choiceT, isOwn, offered } from './choice.ts';
import { DAY } from './keys.ts';

type Brokers = Meta['brokers'];
/** the brokers of one condition; `q`: what is searched for, in small letters */
export function brokerBox(x: { id: string; br: string; brokers: Brokers; q: string; search: string }): string {
  const xs = x.brokers.filter(b => !x.q || b.code.toLowerCase().startsWith(x.q) || b.name.toLowerCase().includes(x.q)), dots = anyClass(x.brokers);
  return `<div class="pop mn pf-win pf-flush brp" role="dialog" aria-label="Choose a broker">${x.search}<div class="lsc"><div class="brow-grid">${xs.map(b => `<button type="button" class="brow${b.code === x.br ? ' on' : ''}" data-key="b-${b.code}" data-a="setbr:${x.id}:${b.code}" aria-pressed="${b.code === x.br}" title="${esc(brokerTitle(b))}">${brokerRow(b, dots)}</button>`).join('')}</div>${xs.length ? '' : '<div class="none">No broker matches the search.</div>'}</div></div>`;
}
/** the Columns menu: what every row has and what is asked about most, or the indicators a search finds. `own`: the row's own columns, `hidden`: one that gave way for room */
export function colsBox(x: { now: string[]; free: boolean; most: number; chosen: boolean; look: string; found: Ind[] | null; by: Map<string, Ind>; own: Record<string, { t: string; w?: string }>; hidden(k: string): boolean; text(k: string): string; gn(sub: string): string; ic(n: string): string }): string {
  const { now, by } = x, on = (k: string) => now.includes(k), full = now.length >= x.most, ti = (t: string) => `<div class="menu-title">${t}</div>`;
  const item = (k: string, t: string, w = '') => `<label data-key="${esc(k)}"${w ? ` title="${esc(w)}"` : ''} class="menu-item"><input ${!on(k) && full ? 'disabled ' : ''}type="checkbox" data-m="${esc('col:' + k)}"${on(k) ? ' checked' : ''}><span>${esc(t)}</span>${on(k) && x.hidden(k) ? '<i>no room</i>' : '<i></i>'}</label>`;
  const foot = `<div class="cl-f"><span>${now.length} of ${x.most} columns</span><button type="button" class="btn ghost sm" data-a="colreset"${x.chosen ? '' : ' disabled'}>Usual columns</button></div>`;
  if (x.found) return `${x.look}<div class="lsc" data-sc="cq">${x.found.map(i => { const f = firstOf(i)!, k = ownOf(f, i) ?? keyOf(f, i), has = on(k); return `<button type="button" class="menu-item" data-key="${esc(k)}" data-a="colturn:${esc(k)}" aria-pressed="${has}" title="${esc(i.desc)}"${!has && full ? ' disabled' : ''}><span>${esc(i.n)}</span><i>${esc(x.gn(i.sub))}</i>${x.ic(has ? 'check' : 'a-plus')}</button>` }).join('') || '<div class="none">No indicator matches the search.</div>'}</div>${foot}`;
  const of = MENU.flatMap(e => { if ('own' in e) return [{ g: e.g, k: e.own as string, t: x.own[e.own].t, w: x.own[e.own].w }]; const f = x.free ? startOf(e, by) : null; return f ? [{ g: e.g, k: keyOf(f, by.get(f.i)!), t: named(f, by.get(f.i)!)!.t, w: e.w }] : [] }), more = now.filter(k => k.includes('?') && !of.some(y => y.k === k));
  return `${x.look}<div class="lsc" data-sc="c">${more.length ? ti('Also added') + more.map(k => item(k, x.text(k))).join('') : ''}${GROUPS.map(g => { const xs = of.filter(y => y.g === g); return xs.length ? ti(esc(g)) + xs.map(y => item(y.k, y.t, y.w)).join('') : '' }).join('')}</div>${foot}`;
}
/** the settings of a column; one that is none of its choices, from the AI Screener, stands first until another is chosen */
export function gearBox(x: { k: string; f: Figure; i: Ind; brokers: Brokers; opts(xs: [string, string][], cur: string): string }): string {
  const { f, i } = x, c = { br: '', tf: DAY, ...f } as unknown as Cond, said = i.f.find(y => y.k === f.f)!.kind !== 'number', ns = i.f.filter(y => (y.kind !== 'number') === said && !y.two), many = !!f.br && !x.brokers.some(b => b.code === f.br);
  const row = (l: string, q: string, xs: [string, string][], cur: string) => `<label class="cs-r" data-key="${q}"><span>${esc(l)}</span><select class="sel" data-cs="${q}" aria-label="${esc(l)}">${x.opts(xs, cur)}</select></label>`;
  const rows = i.p.map(p => { const own = isOwn(c, p), xs = offered(p).flatMap((n): [string, string][] => ownOf({ ...f, x: undefined, dates: undefined, p: { ...f.p, [p.k]: n } }, i) ? [] /* a figure the row has already */ : [[String(n), p.o[n].t]]);
    return row(p.l, 'p.' + p.k, [...(own ? [[OWN1, choiceT(c, i, p)] as [string, string]] : []), ...xs], own ? OWN1 : String(f.p[p.k])) + (p.o[f.p[p.k]].b ? row('Broker', 'br', [...(many ? [[f.br!, brokersT(i, f.br!)] as [string, string]] : []), ...x.brokers.map((b): [string, string] => [b.code, brokerTitle(b)])], f.br ?? '') : '') });
  return `<div class="pop mn pf-win pf-flush hc cs" role="dialog" aria-label="${esc(i.n)}"><div class="hc-h"><b>${esc(i.n)}</b></div><div class="cs-b">${ns.length > 1 ? row('Figure', 'f', ns.map(y => [y.k, y.l]), f.f) : ''}${rows.join('')}<p>Only shown: it picks no stock.</p></div><div class="pf-f"><button type="button" class="btn ghost sm" data-a="coloff:${esc(x.k)}">Remove column</button><button type="button" class="btn sm" data-a="hdone">Done</button></div></div>`;
}
/** several brokers that are counted as one, each with whose clients: the window the Broker P&L and the Leaderboard have */
export const pickBrokers = (o: { owner: HTMLElement; br: string; brokers: Brokers; apply(br: string): void }): void => pickCounted({ ...o, brokers: o.brokers.map(b => ({ code: b.code, name: b.name, cls: classKeyOf(b.cls) })) });
