/* EXEC-BROKER-PNL P5: broker groups and pinned cost lines (the prototype's lines 2194-2248, 2292-2305). Status groups:
   Underwater / In profit (a broker-side with no lots left is not listed). The viewer's groups: Ctrl/⌘-click brokers, then
   Group (the bar or the right-click menu); right-click a group to rename, ungroup or collapse it. A group holds broker-side
   keys, so it follows the viewer across stocks. D-14: right-clicking a broker that is not selected opens its menu without
   changing the selection (the menu offers to select it), and a member row's menu can collapse its group too. */
import * as M from './model.ts';
import { BG, GCOL, GSEL, PINS, hooks } from './state.ts';
import { W } from './words.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
export const gk = (sc: string, id: string) => `${sc}:${id}`;
const BGS: Record<string, string> = { uw: W.groups.uw, pf: W.groups.pf };
export const bgStatus = (p: M.Pos) => (!p.inv ? 'ex' : p.st === 'uw' ? 'uw' : 'pf');
export const bgOf = (p: M.Pos) => { const c = BG.custom.find(g => g.keys.has(p.key)); return c ? c.id : bgStatus(p) };
export const bgName = (id: string) => { const c = BG.custom.find(g => g.id === id); return c ? c.name : BGS[id] ?? id };
export interface Grp { id: string; name?: string; custom?: boolean; flat?: boolean; ps: M.Pos[] }
/** the groups of a list of positions: the viewer's groups first, then Underwater and In profit (`flat`: the card, where only
    the viewer's groups are rows and the rest stays one flat list) */
export function bgList(ps: M.Pos[], o: { flat?: boolean } = {}): Grp[] {
  if (o.flat) {
    const cu = BG.custom.map(g => ({ id: g.id, name: g.name, custom: true, ps: ps.filter(p => p.inv > 0 && g.keys.has(p.key)) })).filter(g => g.ps.length);
    const rest = ps.filter(p => p.inv > 0 && !BG.custom.some(g => g.keys.has(p.key)));
    return rest.length ? [...cu, { id: '_', flat: true, ps: rest }] : cu;
  }
  const m = new Map<string, M.Pos[]>(); ps.forEach(p => { const id = bgOf(p); (m.get(id) ?? m.set(id, []).get(id) as M.Pos[]).push(p) });
  return [...BG.custom.map(g => g.id), 'uw', 'pf'].filter(id => m.has(id)).map(id => ({ id, name: bgName(id), custom: id[0] === 'c', ps: (m.get(id) as M.Pos[]).filter(p => p.inv > 0) })).filter(g => g.ps.length);
}
export const bgPill = (g: Grp) => `<span class="bgp ${g.custom ? 'c' : g.id}">${M.esc(g.name)}</span>`;
/** a group's line colour (the pill's): the viewer's groups navy, Underwater red, In profit green */
export const GCOLV = (id: string) => (id[0] === 'c' ? 'var(--navy)' : id === 'uw' ? 'var(--red)' : 'var(--green)');
/** the broker keys a selection key stands for: one broker-side ('BK-F') or a whole group ('g:c1', 'g:uw') */
export function grpSet(k: string | null, ps: M.Pos[]): Set<string> {
  if (!k) return new Set(); if (!k.startsWith('g:')) return new Set([k]);
  const id = k.slice(2); return new Set(ps.filter(p => p.inv > 0 && bgOf(p) === id).map(p => p.key));
}
export function grpLine(k: string, ps: M.Pos[], PS: ArrayLike<number>, last: number) {
  if (!k || !k.startsWith('g:')) return null;
  const id = k.slice(2), m = ps.filter(p => p.inv > 0 && bgOf(p) === id); if (!m.length) return null;
  const a = M.groupAgg(m, last); if (!M.fin(a.avg)) return null;
  return { id, m, avg: a.avg, name: bgName(id), col: GCOLV(id), start: Math.max(0, Math.min(PS.length - 2, M.costCross(PS, a.avg))) };
}
/* ---- pins: a pinned broker (per stock) or group stays drawn, tagged and highlighted until it is clicked again ---- */
const pinGlobal = (k: string) => k.startsWith('g:c');
export function pinsFor(t: string): Set<string> {
  PINS.g.forEach(id => { if (!BG.custom.some(g => g.id === id)) PINS.g.delete(id) });
  return new Set([...[...PINS.g].map(id => 'g:' + id), ...(PINS.b.get(t) ?? [])]);
}
export function pinToggle(t: string, k: string) {
  if (!k) return;
  if (pinGlobal(k)) { const id = k.slice(2); if (PINS.g.has(id)) PINS.g.delete(id); else PINS.g.add(id); return }
  let s = PINS.b.get(t); if (!s) PINS.b.set(t, (s = new Set()));
  if (s.has(k)) s.delete(k); else s.add(k);
}
/** a stock's pins cleared (and the viewer's group pins): Escape in the stock window (its lots pane back to the group) */
export function pinClear(t: string) { PINS.b.delete(t); PINS.g.clear() }
type Pinned = HTMLElement & { _pinSync?: () => void };
export function pinSync() { $$<Pinned>('[data-pin]').forEach(e => { if (e.isConnected && e._pinSync) e._pinSync() }) }
/* ---- the selection bar and the menu ---- */
export function bgSync() { $$('[data-id],[data-k]').forEach(x => { const k = x.dataset.id || x.dataset.k; if (x.matches('tr,.lr')) x.classList.toggle('gsel', GSEL.has(k as string)) }); bgBar() }
export function bgBar() {
  let b = document.getElementById('bgbar'); const n = GSEL.size;
  if (!n) { if (b) b.hidden = true; return }
  if (!b) {
    b = document.createElement('div'); b.id = 'bgbar'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', W.groups.group); document.body.appendChild(b);
    b.addEventListener('click', e => { e.stopPropagation(); const a = (e.target as HTMLElement).closest('button'); if (!a) return; if (a.dataset.a === 'group') { const r = (b as HTMLElement).getBoundingClientRect(); bgGroup(r.left, r.top - 8, true) } if (a.dataset.a === 'clear') { GSEL.clear(); bgSync() } });
  }
  b.innerHTML = `<span>${M.esc(W.groups.selected(n))}</span><button type="button" class="btn sm bgb-g" data-a="group"${n < 2 ? ` disabled title="${W.groups.atLeast}"` : ''}>${W.groups.group}</button><button type="button" class="btn sm" data-a="clear">${W.groups.clear}</button>`;
  b.hidden = false;
}
let BGM: HTMLElement | null = null;
export function bgClose() { if (BGM) { BGM.remove(); BGM = null } }
export const menuOpen = () => !!BGM;
export function bgGroup(x: number, y: number, up = false) {
  BG.custom.forEach(g => GSEL.forEach(k => g.keys.delete(k)));
  BG.custom = BG.custom.filter(g => g.keys.size);
  const g = { id: 'c' + ++BG.seq, name: W.groups.name(BG.seq), keys: new Set(GSEL) };
  BG.custom.push(g); PINS.g.add(g.id); GSEL.clear(); hooks.groups(); bgSync(); bgRename(g, x, y, up);
}
function place(el: HTMLElement, x: number, y: number, up = false) {
  const w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px';
  el.style.top = Math.max(8, Math.min(up ? y - h : y, innerHeight - h - 8)) + 'px';
}
export function bgRename(g: { name: string }, x: number, y: number, up = false) {
  bgClose(); BGM = document.createElement('div'); BGM.className = 'bgm'; BGM.addEventListener('click', e => e.stopPropagation());
  BGM.innerHTML = `<label class="bgm-r">${W.groups.nameL}<input type="text" maxlength="24" value="${M.esc(g.name)}"></label>`;
  document.body.appendChild(BGM); place(BGM, x, y, up);
  const i = $('input', BGM) as HTMLInputElement; i.focus(); i.select();
  i.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') { g.name = i.value.trim() || g.name; bgClose(); hooks.groups() } if (ev.key === 'Escape') bgClose() };
}
export function bgMenu(e: MouseEvent, o: { key?: string; gid?: string; gs?: string }) {
  e.preventDefault(); e.stopPropagation(); bgClose();
  const { key, gid } = o, ck = gid && o.gs ? gk(o.gs, gid) : null;
  const n = GSEL.size, sel = !!key && GSEL.has(key), withIt = key && !sel ? n + 1 : n;
  const c = key ? BG.custom.find(g => g.keys.has(key)) : null, cg = gid && gid[0] === 'c' ? BG.custom.find(g => g.id === gid) : null;
  const it: [string, string][] = [];
  if (key) {
    if (!sel) it.push(['select', W.groups.select(key)]);
    if (withIt >= 2) it.push(['group', W.groups.groupN(withIt)]);
    if (c) it.push(['out', W.groups.out(key, c.name)]);
    if (n) it.push(['clear', W.groups.clearN(n)]);
  }
  if (cg) it.push(['rename', W.groups.rename], ['ungroup', W.groups.ungroup(cg.name)]);
  if (ck) it.push(['col', GCOL.has(ck) ? W.groups.expand : W.groups.collapse]);
  if (!it.length) return;
  BGM = document.createElement('div'); BGM.className = 'bgm'; BGM.setAttribute('role', 'menu');
  BGM.innerHTML = it.map(([a, l]) => `<button type="button" role="menuitem" data-a="${a}">${M.esc(l)}</button>`).join('') + (key && withIt < 2 ? `<div class="bgm-h">${W.groups.hint}</div>` : '');
  document.body.appendChild(BGM); place(BGM, e.clientX, e.clientY);
  ($('button', BGM) as HTMLElement).focus();
  BGM.onkeydown = ev => {
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return; ev.preventDefault();
    const bs = $$('button', BGM as HTMLElement), i = bs.indexOf(document.activeElement as HTMLElement);
    bs[(i + (ev.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus();
  };
  BGM.onclick = ev => {
    ev.stopPropagation(); const b = (ev.target as HTMLElement).closest('button'); if (!b) return; const a = b.dataset.a;
    if (a === 'select' && key) { GSEL.add(key); bgSync(); bgClose(); return }
    if (a === 'group') { if (key) GSEL.add(key); const r = (BGM as HTMLElement).getBoundingClientRect(); bgGroup(r.left, r.top); return }
    if (a === 'out' && c && key) { c.keys.delete(key); if (!c.keys.size) BG.custom = BG.custom.filter(g => g !== c); GSEL.delete(key); bgClose(); hooks.groups(); return }
    if (a === 'ungroup' && cg) { BG.custom = BG.custom.filter(g => g !== cg); bgClose(); hooks.groups(); return }
    if (a === 'rename' && cg) { const r = (BGM as HTMLElement).getBoundingClientRect(); bgRename(cg, r.left, r.top); return }
    if (a === 'clear') { GSEL.clear(); bgSync(); bgClose(); return }
    if (a === 'col' && ck) { if (GCOL.has(ck)) GCOL.delete(ck); else GCOL.add(ck); bgClose(); hooks.group(ck) }
  };
}
/** wires a grouped table or list: a group row's body runs `onSel('g:<id>')` (pin its line) or, without onSel, opens or
    closes it; its chevron opens or closes it; Ctrl/⌘-click a broker row adds it to the selection; right-click = menu */
export function bgWire(root: ParentNode, rowSel: string, headSel: string, onSel?: (k: string) => void) {
  $$(headSel, root).forEach(hd => {
    const key = gk(hd.dataset.gs as string, hd.dataset.gid as string);
    hd.addEventListener('click', e => { if (onSel && !(e.target as HTMLElement).closest('.tw')) { onSel('g:' + hd.dataset.gid); return } if (GCOL.has(key)) GCOL.delete(key); else GCOL.add(key); hooks.group(key) });
    hd.addEventListener('contextmenu', e => bgMenu(e, { gid: hd.dataset.gid, gs: hd.dataset.gs }));
  });
  $$(rowSel, root).forEach(r => {
    const k = (r.dataset.id || r.dataset.k) as string; r.classList.toggle('gsel', GSEL.has(k));
    r.addEventListener('click', e => { if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest('td.fw-dc')) return; e.stopImmediatePropagation(); if (GSEL.has(k)) GSEL.delete(k); else GSEL.add(k); bgSync() }, true);
    const gs = (r.closest('[data-tb]') as HTMLElement | null)?.dataset.tb ?? (r.closest('.ls') ? 'trap' : undefined);
    r.addEventListener('contextmenu', e => bgMenu(e, { key: k, gid: r.dataset.gid, gs }));
  });
}
