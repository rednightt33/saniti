/* EXEC-TERMINAL-REFINE R26 (UD293, the owner 2026-12-16: "293 = ok setuju"): a side panel section's hint (its period, its
   filters, its count: `.st-head small`) sat beside its title and ended in "…" where the panel is narrow (the 280 px panel
   under a 1400 px screen: Broker inventory "5/7 · Regular · …", Foreign × Domestic map "07 Dec –…"). A hint that does not
   fit beside its title takes the line under it, whole (terminal.css `.st-head.hint-under`; the design system's card
   header puts a subtitle under its title); one that fits stays beside it. Measured, not guessed: each head is read again
   when its width or its words change (a panel resized or opened, a period moved, a filter chosen). Live only: the
   fixture keeps the reference's heads (1:1 check). PAGE_PERFORMANCE.md rule 3: a head is read only when its width or its
   words changed; the panel writes its hints at rest (it follows the chart 120 ms after it stops) or on a choice. */

export const UNDER = 'hint-under';

/** puts the head's hint under its title when it does not fit beside it (a hint with no text stays beside it) */
export function fitHint(head: HTMLElement): boolean {
  const hint = head.querySelector<HTMLElement>(':scope > small');
  if (!hint) return false;
  if (head.classList.contains(UNDER)) head.classList.remove(UNDER);     // read it beside the title, in the same frame
  const under = !!hint.textContent?.trim() && hint.clientWidth > 0 && hint.scrollWidth > hint.clientWidth + 0.5;
  if (under) head.classList.add(UNDER);
  return under;
}

/** every section head of the page with a hint, fitted now and again on a change of its width or its words */
export function initHeadHints(root: ParentNode = document) {
  const heads = [...root.querySelectorAll<HTMLElement>('.st-head')].filter(h => h.querySelector(':scope > small'));
  if (!heads.length) return;
  const seen = new WeakMap<HTMLElement, string>();
  const fit = (h: HTMLElement) => {
    const key = `${Math.round(h.getBoundingClientRect().width)}|${h.textContent ?? ''}`;     // its width, its title and hint
    if (seen.get(h) === key) return;                                     // the same width and text: nothing to read
    seen.set(h, key); fitHint(h);
  };
  const ro = new ResizeObserver(es => es.forEach(e => fit(e.target as HTMLElement)));
  const mo = new MutationObserver(ms => new Set(ms.map(m => (m.target instanceof Element ? m.target : m.target.parentElement)?.closest<HTMLElement>('.st-head'))).forEach(h => h && fit(h)));
  for (const h of heads) {
    ro.observe(h);
    mo.observe(h, { childList:true, characterData:true, subtree:true });
    fit(h);
  }
}
