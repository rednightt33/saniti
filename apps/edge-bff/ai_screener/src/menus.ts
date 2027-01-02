/* A menu is there before its chip is pressed (ERRORS M2090; the user 2027-01-02: "klik satu, membuka drop down sedikit ada lambat, tidak langsung instan"). A press that asked the service waited for the way there and back, and a choice for two of them one after the other.
   All the chips of an answer are asked for in one request, once for each version of it: of the newest as it comes, of an older one when the pointer, a finger or the focus comes to its chips (page.ts). Part of press.ts, which comes once the page stands. */
import type { Api, Change, Menu, Menus, Version } from './api.ts';

const held = new WeakMap<object, { of: string; m: Promise<Menus> }>(), print = (v: Version): string => JSON.stringify(v), has = (a: object, v: Version): boolean => held.get(a)?.of === print(v);
const keep = (a: object, v: Version, m: Promise<Menus>): void => { const x = { of: print(v), m }; held.set(a, x); m.catch(() => { if (held.get(a) === x) held.delete(a) /* the press asks for its own, and says what is wrong */ }) };
/** the chips of an answer that open a menu, each once */
const partsOf = (e: HTMLElement): { k: string; v: string }[] => [...new Set([...e.querySelectorAll<HTMLElement>('.un [data-p]')].map(x => `${x.dataset.p} ${x.dataset.v ?? ''}`))].map(t => ({ k: t.split(' ')[0], v: t.slice(t.indexOf(' ') + 1) }));
/** the menus of an answer as it stands, asked for where they are not yet */
export function ahead(a: { e: HTMLElement }, v: Version | null, api: Api): void { const parts = partsOf(a.e); if (v && !v.measure && parts.length && !has(a, v)) keep(a, v, api.menus({ ...v, parts })) }
/** those of the version a change makes, asked for beside the change; what comes back is told that version once it stands */
export function beside(a: { e: HTMLElement }, v: Version, change: Change, api: Api): (now: Version) => void { const m = api.menus({ ...v, change, parts: partsOf(a.e) }); m.catch(() => {}); return now => keep(a, now, m) }
/** the menu of one part of an answer as it stands: one that was asked for, else asked for now */
export function menuAt(a: object, v: Version, part: { k: string; v: string }, api: Api): Promise<Menu> { const get = () => api.parts({ ...v, part: { ...part } }); return has(a, v) ? held.get(a)!.m.then(xs => xs.find(x => x.k === part.k && x.v === part.v)?.menu ?? get(), get) : get() }
