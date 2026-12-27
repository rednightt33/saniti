/* A small "!" in a circle: what stands behind a word, on hover, on focus or with a tap (the new Screener's "How to read", the AI Screener's days of its data). A page gives a button the class `why`,
   its text in `data-why` and a heading, if any, in `data-whyt`; one ink box (`.ttip`, the design system's) serves the page. */
let box: HTMLElement, head: HTMLElement, said: HTMLElement, from: HTMLElement | null = null;
/** closes it; true when it was open (Escape then closes nothing else) */
export function hideWhy(): boolean { if (!from) return false; from.removeAttribute('aria-describedby'); from = null; box.hidden = true; return true }
function show(el: HTMLElement): void {
  if (el === from) return; hideWhy(); from = el; head.textContent = el.dataset.whyt ?? ''; box.replaceChildren(...head.textContent ? [head] : [], said); said.textContent = el.dataset.why ?? ''; box.hidden = false; el.setAttribute('aria-describedby', 'whytip');
  const r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, put = (k: 'left' | 'top', v: number) => { box.style[k] = Math.round(v) + 'px' };
  put('left', Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2))); put('top', r.bottom + 6 + h > innerHeight ? r.top - h - 6 : r.bottom + 6);
}
export function whyTips(): void {
  box = Object.assign(document.createElement('div'), { className: 'ttip', id: 'whytip', hidden: true }); box.setAttribute('role', 'tooltip'); head = document.createElement('span'); head.className = 't'; said = document.createElement('span'); document.body.append(box);
  const over = (e: Event) => { const w = e.target instanceof Element ? e.target.closest<HTMLElement>('.why') : null; if (w) show(w); else hideWhy() };
  document.addEventListener('focusin', over); document.addEventListener('pointerover', over); document.addEventListener('scroll', hideWhy, true);
}
