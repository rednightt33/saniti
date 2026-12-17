/* SECTOR-QA-20261214 (J-03, J-05, J-06, B-08, C-10; PAGE_PERFORMANCE rule 3: "a selection updates only the nodes that show it";
   the keyboard focus never dropped by an activation): a drawing as markup is applied to the elements already on screen. An
   element with the same tag and key (id, data-k, data-n, data-t, data-v, data-lg, data-i, data-card, data-rail …), or the
   next one of the same tag without a key, is kept and its attributes and text brought up to date; only what is new is
   created and what is gone removed. So a selection, a sort or a choice keeps the table, its rows, the rail and the buttons,
   with the focus and the scroll where they were.
   A chart's box (`[data-chart]` in a card) is redrawn by its chart after the markup; its children are taken as the markup
   gives them (empty), so a chart never finds a picture of another mode. A focused element that goes with them (a scatter's
   dot) is remembered by its key and focused again when its chart draws it (`refocus`). */
const KEYS = ['id', 'data-k', 'data-n', 'data-t', 'data-v', 'data-lg', 'data-i', 'data-card', 'data-slot', 'data-rail', 'data-seg', 'data-sel', 'data-tab'];
const keyOf = (n: Node): string | null => {
  if (n.nodeType !== 1) return null;
  const e = n as Element;
  for (const k of KEYS) { const v = e.getAttribute(k); if (v != null) return `${e.tagName}|${k}=${v}` }
  return null;
};
const same = (a: Node, b: Node) => a.nodeType === b.nodeType && (a.nodeType !== 1 || (a as Element).tagName === (b as Element).tagName);

/** the focused element that went with a redrawn part, by its key, until the part draws it again */
let pending: { root: Element; key: string } | null = null;

function attrs(o: Element, n: Element) {
  for (const a of [...o.attributes]) if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
  for (const a of [...n.attributes]) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
}
function fields(o: Element, n: Element) {
  if (o instanceof HTMLInputElement) {
    if (o.type === 'checkbox' || o.type === 'radio') o.checked = (n as HTMLInputElement).hasAttribute('checked');
    else if (document.activeElement !== o) o.value = n.getAttribute('value') ?? '';
  } else if (o instanceof HTMLSelectElement) {
    const sel = (n as HTMLSelectElement).querySelector('option[selected]') as HTMLOptionElement | null;
    o.value = sel ? sel.value : ((n as HTMLSelectElement).querySelector('option') as HTMLOptionElement | null)?.value ?? '';
  }
}
function node(o: Node, n: Node) {
  if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return }
  attrs(o as Element, n as Element);
  kids(o, n);
  fields(o as Element, n as Element);
}
function kids(o: Node, n: Node) {
  const old = [...o.childNodes], byKey = new Map<string, Node>(), used = new Set<Node>();
  for (const c of old) { const k = keyOf(c); if (k && !byKey.has(k)) byKey.set(k, c) }
  /* a list whose keyed children are almost all new (another sector's stocks) is replaced at once: removed and added one by
     one, 80 rows cost about 10 ms more than the markup written whole (SECTOR-QA-20261214 B-10); not while the focus is in it */
  if (byKey.size > 20) {
    let nk = 0, hit = 0;
    for (const c of n.childNodes) { const k = keyOf(c); if (k) { nk++; if (byKey.has(k)) hit++ } }
    const a = document.activeElement;
    if (nk > 20 && hit * 4 < nk && !(a && a !== document.body && o.contains(a))) {
      const f = document.createDocumentFragment(); for (const c of [...n.childNodes]) f.appendChild(document.importNode(c, true));
      (o as Element).replaceChildren(f); return;
    }
  }
  // first which old node each new one keeps, then the old ones nobody keeps go, then the kept ones are placed: a list whose
  // window moves (rows gone at its top, new ones at its foot) moves none of the rows it keeps, so a focused row keeps the
  // focus (moving a node blurs it; SECTOR-QA-20261214 J-06: Tab lost the focus as the pair windows' lists scrolled)
  const news = [...n.childNodes], pair: (Node | undefined)[] = [];
  let i = 0;
  for (const c of news) {
    const k = keyOf(c);
    let m: Node | undefined;
    if (k) { m = byKey.get(k); if (m && (used.has(m) || !same(m, c))) m = undefined }
    else {
      while (i < old.length && (used.has(old[i]) || keyOf(old[i]))) i++;
      if (i < old.length && same(old[i], c)) m = old[i++];
    }
    if (m) used.add(m);
    pair.push(m);
  }
  for (const c of old) if (!used.has(c) && c.parentNode === o) o.removeChild(c);
  let ref: Node | null = o.firstChild;
  news.forEach((c, j) => {
    const m = pair[j];
    if (m) {
      node(m, c);
      if (m !== ref) o.insertBefore(m, ref);          // only a node out of place moves
      ref = m.nextSibling;
    } else o.insertBefore(document.importNode(c, true), ref);
  });
}

/** puts the markup `html` in place of `el`'s children, keeping what stays (see above); the focus stays or is taken again */
export function morph(el: Element, html: string) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const a = document.activeElement, fk = a && a !== document.body && el.contains(a) ? keyOf(a) : null;
  kids(el, t.content);
  if (fk && (!document.activeElement || document.activeElement === document.body || !el.contains(document.activeElement))) {
    const back = find(el, fk);
    if (back) (back as HTMLElement).focus({ preventScroll: true });
    else pending = { root: el, key: fk };           // a chart's own element: its chart focuses it when it draws it (refocus)
  }
}
const find = (root: Element, key: string): Element | null => {
  const [tag, kv] = key.split('|'), [k, v] = kv.split(/=(.*)/s);
  return [...root.querySelectorAll(`${tag}[${k}]`)].find(e => e.getAttribute(k) === v) || null;
};
/** a part drew its elements again (a chart): the element focused before is focused again when it is there */
export function refocus(part: Element) {
  if (!pending) return;
  if (!pending.root.isConnected) { pending = null; return }
  if (!pending.root.contains(part) && !part.contains(pending.root)) return;
  const e = find(part, pending.key);
  if (e) { (e as HTMLElement).focus({ preventScroll: true }); pending = null }
}
/** a part's picture replaced (`swap`: a chart removes its svg and puts the new one): the element focused in it (a dot, a
    tile) is focused again in the new picture by its key, or the focus a card's markup left pending is taken (J-05) */
export function keepFocus<T>(part: Element, swap: () => T): T {
  const a = document.activeElement, fk = a && a !== document.body && part.contains(a) ? keyOf(a) : null;
  const r = swap();
  const lost = !document.activeElement || document.activeElement === document.body;
  if (fk && lost) { const e = find(part, fk); if (e) { (e as HTMLElement).focus({ preventScroll: true }); return r } pending = { root: part, key: fk } }
  refocus(part);
  return r;
}
/** an element whose innerHTML (the drawings write it) keeps what stays: the cards' boxes (app.ts) and the windows' rails */
export function morphing(el: Element) {
  if ((el as any).__morph) return;
  (el as any).__morph = true;
  const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML') as PropertyDescriptor;
  Object.defineProperty(el, 'innerHTML', { configurable: true, get() { return desc.get!.call(this) }, set(v: string) { morph(this, v) } });
}
/** one element brought up to date with the markup `html` of the same element (a table row whose content changed) */
export function morphOne(old: Element, html: string) {
  const t = document.createElement('template'); t.innerHTML = html;
  const n = t.content.firstElementChild;
  if (n && same(old, n)) node(old, n); else if (n) old.replaceWith(document.importNode(n, true));
}
