/* The stop and the target of a trade that is open, moved by the person (UD1179, mockup v17; the user 2027-01-02: "saya mau dikasih opsi di mana saya bisa adjust baik stop loss dan target"): the badge at the right of the chart is the handle,
   a press on it opens the same card, and nothing holds before Save. This file is the card: what stands in its fields, what the trade would lose and make there, and why a level cannot stand where it was put. */
import { num } from '../../shared/fmt.ts';
import { sg, usdSigned } from './model.ts';
import type { Trade } from './types.ts';

export interface Put { stop: number; target: number | null }
const off = (t: Trade, v: number) => 100 * (v / t.entry! - 1), q = (t: Trade) => t.side === 'long' ? 1 : -1;
/** what the trade makes where it ends at v, in dollars, after the fee of both sides */
export const at = (t: Trade, v: number, fee: number): number => t.size_usd! * (q(t) * off(t, v) - fee) / 100;
/** why a level cannot be put there: one the price has passed already would end the trade at once. One that is left where it is may be passed, as a stop that waits for the close of its candle (the server judges the same: strategy.py checked_levels) */
export function wrong(t: Trade, p: Put, price: (v: number) => string): { k: 'stop' | 'target'; why: string } | null {
  const now = t.price ?? t.entry!, up = q(t) > 0; if (!(p.stop > 0) || p.target !== null && !(p.target > 0)) return { k: p.stop > 0 ? 'target' : 'stop', why: 'Write a price.' };
  if (p.stop !== t.stop && (up ? p.stop >= now : p.stop <= now)) return { k: 'stop', why: `The price is ${price(now)}. A stop of this trade stands ${up ? 'under' : 'over'} it.` };
  if (p.stop !== t.stop && t.emergency !== null && (up ? p.stop <= t.emergency : p.stop >= t.emergency)) return { k: 'stop', why: `The emergency stop at ${price(t.emergency)} stays where it is: the stop stands between it and the price.` };
  if (p.target !== null && p.target !== t.target && (up ? p.target <= now : p.target >= now)) return { k: 'target', why: `The price is ${price(now)}. A target of this trade stands ${up ? 'over' : 'under'} it.` }; return null;
}
export function adjustCard(host: HTMLElement, o: { price: (v: number, t: Trade) => string; fee: () => number; put: (p: Put) => void; save: (t: Trade, p: Put) => Promise<unknown>; done: () => void; from: (t: Trade) => string }) {
  let T: Trade | null = null, P: Put = { stop: 0, target: null }, busy = false;
  const plain = (s: string) => s.replace(/,/g, ''), rule = () => T!.rule ?? { stop: T!.stop!, target: T!.target }, same = (a: Put, b: Put) => o.price(a.stop, T!) === o.price(b.stop, T!) && (a.target === null) === (b.target === null) && (a.target === null || o.price(a.target, T!) === o.price(b.target!, T!));
  function told() {
    const t = T!, fee = o.fee(), w = wrong(t, P, v => o.price(v, t)), loss = at(t, P.stop, fee), gain = P.target === null ? null : at(t, P.target, fee), rr = (p: Put) => p.target === null ? null : Math.abs(p.target - t.entry!) / Math.abs(p.stop - t.entry!), R = rule(), was = (a: number, b: number) => Math.abs(a - b) < .005 ? '' : `, rule ${usdSigned(b)}`;
    const cell = (k: string, v: number | null, m: number | null, r: number | null) => { const a = host.querySelector(`[data-o=${k}]`)!, b = host.querySelector(`[data-m=${k}]`)!; b.innerHTML = m === null ? '—' : `<b class="${m > 0 ? 'up' : 'dn'}">${usdSigned(m)}</b>`; a.textContent = v === null ? '' : (w => `${sg(off(t, v), 1)}%${w || ' from entry'}`)(r === null || m === null ? '' : was(m, r)) };
    cell('stop', P.stop, w?.k === 'stop' ? null : loss, at(t, R.stop, fee)); cell('target', P.target, w?.k === 'target' ? null : gain, R.target === null ? null : at(t, R.target, fee));
    const a = rr(P), b = rr(R), bad = w ? w.why : ''; host.querySelector('.aj-w')!.textContent = bad; host.querySelector('.aj-r')!.innerHTML = bad ? '' : P.stop * q(t) >= t.entry! * q(t) ? 'The stop locks in a profit' : a === null ? '' : `Reward <b>${num(a, 1)}x</b> the risk${b !== null && Math.abs(a - b) >= .05 ? `, rule ${num(b, 1)}x` : ''}`;
    for (const k of ['stop', 'target']) host.querySelector(`[data-f=${k}]`)?.setAttribute('aria-invalid', String(w?.k === k)); host.querySelector<HTMLButtonElement>('[data-a=save]')!.disabled = busy || !!w || same(P, { stop: t.stop!, target: t.target }); host.querySelector<HTMLButtonElement>('[data-a=rule]')!.hidden = same(P, R); host.querySelector('[data-h]')!.textContent = `Holds from ${o.from(t)}.`;
  }
  const write = (k: 'stop' | 'target') => { const f = host.querySelector<HTMLInputElement>(`[data-f=${k}]`), v = P[k]; if (f && v !== null && document.activeElement !== f) f.value = plain(o.price(v, T!)) };
  function open(t: Trade) {
    T = t; P = { stop: t.stop!, target: t.target }; busy = false; const row = (k: string, name: string, has: boolean) => `<div class="aj-g"><label for="ad-${k}">${name}</label>${has ? `<input id="ad-${k}" data-f="${k}" inputmode="decimal" autocomplete="off" spellcheck="false">` : '<span class="mut">none</span>'}<span class="aj-o"><span data-m="${k}"></span><small data-o="${k}"></small></span></div>`;
    host.innerHTML = `<div class="aj-f">${row('stop', 'Stop loss', true)}${row('target', 'Take profit', t.target !== null)}</div><div class="aj-b"><p><span class="aj-r"></span><span class="aj-w" role="alert"></span><small><span data-h></span> ${t.close_tf === 'touch' ? 'The stop ends it at a touch.' : `The stop ends it when a ${t.close_tf ?? '1h'} candle closes past it.`}</small></p><div class="aj-a"><button type="button" class="btn ghost sm" data-a="rule">Back to the rule</button><button type="button" class="btn sm" data-a="no">Cancel</button><button type="button" class="btn sm primary" data-a="save">Save</button></div></div>`;
    host.hidden = false; write('stop'); write('target'); told();
  }
  const close = () => { if (!T) return; T = null; host.hidden = true; host.innerHTML = ''; o.done() };
  host.addEventListener('input', e => { const f = e.target as HTMLInputElement, k = f.dataset.f as 'stop' | 'target'; if (!T || !k) return; const v = Number(plain(f.value).replace(/[^\d.]/g, '')); P = { ...P, [k]: Number.isFinite(v) ? v : 0 }; told(); if (v > 0) o.put(P) });
  host.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close() } if (e.key === 'Enter' && (e.target as HTMLElement).matches('input')) { e.preventDefault(); host.querySelector<HTMLButtonElement>('[data-a=save]:enabled')?.click() } });
  host.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-a]'); if (!b || !T) return; if (b.dataset.a === 'no') return close(); if (b.dataset.a === 'rule') { const r = rule(); P = { stop: r.stop, target: r.target }; write('stop'); write('target'); told(); o.put(P); return }
    const t = T; busy = true; told(); void o.save(t, P).then(close, (x: Error) => { busy = false; told(); host.querySelector('.aj-r')!.textContent = ''; host.querySelector('.aj-w')!.textContent = x.message }) });
  return { open, close, /** the badge was dragged */ drag(t: Trade, k: 'stop' | 'target', v: number) { if (T?.id !== t.id) open(t); P = { ...P, [k]: Number(plain(o.price(v, t))) }; write(k); told(); return P }, focus(k: string) { const f = host.querySelector<HTMLInputElement>(`[data-f=${k}]`); f?.focus(); f?.select() }, of: () => T?.id ?? null, put: () => P, /** the trade as the newest state tells it: its price moves on while the card is open */ see(t: Trade) { if (T?.id === t.id) { T = t; told() } } };
}
