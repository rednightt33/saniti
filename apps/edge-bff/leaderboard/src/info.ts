/* EXEC-REFINE-23DEC D16 (the user 2026-12-23: "Penjelasan pindah ke ikon ⓘ di judul kolom, tanpa paragraf"): a term's one
   sentence behind an ⓘ (the design system's i-info), read on hover, on a tap and with the keyboard through the page's one
   tooltip (app.ts). On a column's header it is part of the header (a tap on it reads it and does not sort); beside a
   panel's title it lists the panel's terms, one sentence each. */
import { esc } from './fmt.ts';

const SVG = '<svg class="ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 7.2V11M8 5v.1"/></svg>';
/** a term's tooltip: its name, then its sentence */
export const tipOf = (label: string, text: string) => `<b>${esc(label)}</b><br>${esc(text)}`;
/** a header's ⓘ (the whole header carries the tooltip, table.ts; the mark is the sign that it has one) */
export const INFO = (_label: string, text: string) => `<span class="inf">${SVG}<span class="sr-only">${esc(text)}</span></span>`;
/** the terms of a panel whose body has no column heads, beside its title */
export const infoHtml = (terms: [string, string][]) => terms.map(([t, x]) => `<div class="inft"><b>${esc(t)}</b> ${esc(x)}</div>`).join('');
export const INFO_BTN = SVG;
