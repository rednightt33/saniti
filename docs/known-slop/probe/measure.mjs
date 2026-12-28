/* The measurements of the KNOWN SLOP probe (docs/known-slop/KNOWN_SLOP.md; EXEC-TERMINAL-REFINE R2, the user 2026-12-15).
   `measure` runs inside the page (page.evaluate) and returns one row per suspect: { cls, kind, level, at, text, px }.
   level 'fail' is a measured defect of its class; level 'look' is a measured fact the main agent judges against the
   page's own rule (a wrapped label may be allowed, a blank right may be the layout's choice). Nothing here knows a page:
   a page's own look check measures its own rules (UI_TABLES_LAYOUT.md section 4); this finds the classes everywhere.

   opts: { root: CSS selector of the part to measure (default the whole page), frame: CSS selector of a box that stands
   for the screen (default the window; the probe's self-test draws a small screen inside its fixture) } */
export function measure(opts = {}) {
  const out = [];
  const root = opts.root ? document.querySelector(opts.root) : document.body;
  if (!root) return [{ cls:'probe', kind:'root-not-found', level:'fail', at:String(opts.root), text:'', px:0 }];
  const frameEl = opts.frame ? document.querySelector(opts.frame) : null;
  const fr = frameEl ? frameEl.getBoundingClientRect() : { left:0, top:0, right:innerWidth, bottom:innerHeight, width:innerWidth };
  const r1 = x => Math.round(x * 10) / 10;
  const visible = el => {
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse' || +s.opacity === 0) return false;
    }
    // a visually hidden label (1 px with its overflow hidden, or clipped away) is for a screen reader, not a slop
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if ((r.width <= 1 || r.height <= 1) && /(hidden|clip)/.test(s.overflow)) return false;
    if (/inset\(50%\)|inset\(100%\)/.test(s.clipPath) || /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(s.clip)) return false;
    return r.width > 0 && r.height > 0;
  };
  const label = el => {
    const id = el.id ? '#' + el.id : '';
    const cl = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return el.tagName.toLowerCase() + id + cl;
  };
  const textOf = el => (el.innerText || el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const add = (cls, kind, level, el, px, text) => out.push({ cls, kind, level, at:label(el), text:text ?? textOf(el), px:r1(px) });
  const all = [root, ...root.querySelectorAll('*')].filter(el => !(el instanceof SVGElement && !(el instanceof SVGSVGElement)) && visible(el));
  const ownText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  const textRects = el => {
    const rs = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const g = document.createRange(); g.selectNodeContents(n);
      for (const q of g.getClientRects()) if (q.width > 0.5 && q.height > 0.5) rs.push(q);
    }
    return rs;
  };
  /* EXEC-TERMINAL-REFINE R23 (KS-29: the check counted what is not drawn): the boxes that clip an element's own text, as CSS
     clips it: the element itself and every ancestor whose overflow is not visible (a scroller, a hidden overflow, a
     line-clamped box with its overflow hidden), each its client box (inside the border, without the scrollbar) on the
     axes it clips; an absolutely positioned box escapes the boxes between it and its containing block (the nearest
     positioned ancestor), a fixed one every box. A line-clamped text whose overflow is visible still paints its later
     lines (measured in Chromium 2026-12-16: they lie over what follows), so only its overflow clips it. */
  const clipBoxes = el => {
    const out = [];
    let pos = 'static';
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (a !== el) {
        if (pos === 'fixed') break;
        if (pos === 'absolute' && s.position === 'static') continue;
      }
      const x = s.overflowX !== 'visible', y = s.overflowY !== 'visible';
      if (x || y) {
        const q = a.getBoundingClientRect(), l = q.left + a.clientLeft, t = q.top + a.clientTop;
        out.push({ x, y, left:l, top:t, right:l + a.clientWidth, bottom:t + a.clientHeight });
      }
      pos = s.position === 'absolute' || s.position === 'fixed' ? s.position : 'static';
    }
    return out;
  };
  /* the parts of an element's own text boxes that are drawn: each cut to its clipping boxes (a row scrolled out of its list,
     the lines a clamp hides) */
  const drawnTextRects = el => {
    const boxes = clipBoxes(el), out = [];
    for (const q of textRects(el)) {
      let l = q.left, t = q.top, r = q.right, b = q.bottom;
      for (const c of boxes) {
        if (c.x) { l = Math.max(l, c.left); r = Math.min(r, c.right) }
        if (c.y) { t = Math.max(t, c.top); b = Math.min(b, c.bottom) }
      }
      if (r - l > 0.5 && b - t > 0.5) out.push({ left:l, top:t, right:r, bottom:b, width:r - l, height:b - t });
    }
    return out;
  };
  const scrollsX = a => { const s = getComputedStyle(a); return /(auto|scroll)/.test(s.overflowX) && a.scrollWidth > a.clientWidth + 1 };
  const scrollsY = a => { const s = getComputedStyle(a); return /(auto|scroll)/.test(s.overflowY) && a.scrollHeight > a.clientHeight + 1 };
  const clipsX = a => /(hidden|clip)/.test(getComputedStyle(a).overflowX);
  const clipsY = a => /(hidden|clip)/.test(getComputedStyle(a).overflowY);

  // KS-04: the page itself scrolls sideways (only when the whole page is measured)
  if (!opts.root && !opts.frame) {
    const sw = document.scrollingElement.scrollWidth;
    if (sw > innerWidth + 1) out.push({ cls:'KS-04', kind:'page-scrolls-sideways', level:'fail', at:'document', text:'', px:r1(sw - innerWidth) });
  }

  for (const el of all) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    const fixedOrAbs = s.position === 'fixed' || s.position === 'absolute';
    // KS-04: a control, a text or a pop past the screen, with no ancestor that scrolls it into view
    const control = el.matches('button,a[href],input,select,textarea,[role="button"],[role="tab"],[role="option"],[tabindex]');
    const inFrame = !frameEl || frameEl.contains(el);
    if (inFrame && (control || ownText(el) || (fixedOrAbs && +s.zIndex > 0)) && ![...ancestors(el)].some(scrollsX)) {
      const past = Math.max(r.right - fr.right, fr.left - r.left);
      if (past > 1) add('KS-04', 'outside-the-screen-x', 'fail', el, past);
    }
    // a pop or a dialog: fixed over the page (or inside a fixed layer), or any layer inside the self-test's stand-in screen
    const pop = frameEl ? fixedOrAbs && +s.zIndex > 0 : fixedOrAbs && [el, ...ancestors(el)].some(a => getComputedStyle(a).position === 'fixed');
    if (inFrame && pop && r.height > 24 && !(el instanceof HTMLCanvasElement)) {
      const below = Math.max(r.bottom - fr.bottom, fr.top - r.top);
      if (below > 1) add('KS-04', 'pop-past-the-screen-y', 'fail', el, below);
    }
    // KS-01: text cut by its own box (an ellipsis or a hidden overflow) or by an ancestor that clips and does not scroll
    if (ownText(el)) {
      if (el.scrollWidth > el.clientWidth + 1 && (s.textOverflow === 'ellipsis' || /(hidden|clip)/.test(s.overflowX))) {
        // a hard cut always fails; an ellipsis fails on a figure, a header, a control or a tab, and is a fact to judge on a
        // name or a subtitle (some pages end a long name in "…" by their rule: design system rule 8, ERRORS M693)
        const hard = s.textOverflow !== 'ellipsis';
        const figure = /^[−+\-]?[\d.,]+/.test(textOf(el)) || el.matches('th,button,[role="button"],[role="tab"],label,.pill,[data-one-line]');
        add('KS-01', hard ? 'text-clipped' : 'text-cut', hard || figure ? 'fail' : 'look', el, el.scrollWidth - el.clientWidth);
      }
      // (a text a box hides whole is not cut: a chip on the hidden lines of a row clamped to one line with its expand
      // button, a row scrolled out of its list; only a text partly drawn is, R23)
      else if (drawnTextRects(el).length) {
        const rs = textRects(el);
        for (const a of ancestors(el)) {
          if (scrollsX(a) || scrollsY(a)) break;   // what a scroller holds is reached by scrolling (KS-03 reads its foot)
          const q = a.getBoundingClientRect();
          const cutX = clipsX(a) ? Math.max(0, ...rs.map(t => Math.max(t.right - q.right, q.left - t.left))) : 0;
          const cutY = clipsY(a) && !/(auto|scroll)/.test(getComputedStyle(a).overflowY) ? Math.max(0, ...rs.map(t => Math.max(t.bottom - q.bottom, q.top - t.top))) : 0;
          if (cutX > 1 || cutY > 1) { add('KS-01', 'text-clipped-by-its-box', 'fail', el, Math.max(cutX, cutY)); break }
          if (a === root) break;
        }
      }
      // KS-01: a label that should read on one line wraps (a control, a header, a tab, a heading, or data-one-line)
      const lines = new Set(textRects(el).map(t => Math.round(t.top))).size;
      if (lines > 1 && el.matches('button,[role="button"],[role="tab"],th,label,.pill,.seg *,[data-one-line]'))
        add('KS-01', 'label-wraps', 'fail', el, lines);
      else if (lines > 1 && el.matches('h1,h2,h3,h4,h5,h6,legend'))
        add('KS-01', 'heading-wraps', 'look', el, lines);
      // KS-01: a short sentence that wraps and leaves a short last line (an orphan such as "its mean")
      else if (lines === 2 && textOf(el).length <= 100) {
        const rs = textRects(el), top = Math.min(...rs.map(t => t.top));
        const w1 = rs.filter(t => Math.round(t.top) === Math.round(top)).reduce((x, t) => x + t.width, 0);
        const w2 = rs.filter(t => Math.round(t.top) !== Math.round(top)).reduce((x, t) => x + t.width, 0);
        if (w2 > 0 && w2 < 0.3 * w1) add('KS-01', 'sentence-wraps-an-orphan', 'look', el, w2);
      }
    }
    // KS-01: a field's placeholder longer than the field
    if (el.matches('input[placeholder]:not([type="checkbox"]):not([type="radio"])') && !el.value) {
      const c = document.createElement('canvas').getContext('2d'); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const room = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      const need = c.measureText(el.placeholder).width;
      if (need > room + 1) add('KS-01', 'placeholder-cut', 'fail', el, need - room, el.placeholder);
    }
    // KS-03: a scrolling list that shows part of a row at its foot
    if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) {
      const rows = [...el.querySelectorAll('tbody > tr, [role="row"], li')].filter(visible);
      const bottom = r.top + el.clientTop + el.clientHeight;
      const cut = rows.map(x => x.getBoundingClientRect()).find(q => q.top < bottom - 0.5 && q.bottom > bottom + 0.5);
      if (cut) add('KS-03', 'last-row-cut', 'fail', el, cut.bottom - bottom);
    }
    // KS-02: a row of controls whose last item ends far from the row's end (a blank right)
    if (s.display.includes('flex') && !s.flexDirection.startsWith('column') && r.width >= 200 &&
        el.querySelector(':scope > button, :scope > select, :scope > input, :scope > [role="radiogroup"], :scope > [role="tablist"], :scope > .seg, :scope > * > button')) {
      const kids = [...el.children].filter(visible);
      if (kids.length && !/(end|center|space-|right)/.test(s.justifyContent)) {
        const inner = r.right - parseFloat(s.paddingRight) - el.clientLeft;
        const free = inner - Math.max(...kids.map(k => k.getBoundingClientRect().right));
        if (free > Math.max(40, 0.2 * r.width)) add('KS-02', 'blank-right-of-controls', 'look', el, free);
      }
    }
    // KS-02: two columns side by side whose bottoms differ (a blank under the shorter one)
    if ((s.display.includes('grid') || s.display.includes('flex')) && !s.flexDirection.startsWith('column')) {
      const kids = [...el.children].filter(visible).map(k => k.getBoundingClientRect());
      if (kids.length === 2 && Math.abs(kids[0].top - kids[1].top) < 2 && kids[1].left >= kids[0].right - 1) {
        const d = Math.abs(kids[0].bottom - kids[1].bottom);
        if (d > 24) add('KS-02', 'blank-under-a-column', 'look', el, d);
      }
    }
    // KS-06: a blue line (border, outline, ring) on a selected, pressed, open or focused element
    if (el.matches('.on,.open,.active,.sel,[aria-pressed="true"],[aria-selected="true"],[aria-expanded="true"],[aria-current]:not([aria-current="false"]),:focus')) {
      const blue = blueLine(s);
      if (blue) add('KS-06', 'blue-state-line', 'fail', el, 0, `${textOf(el)} (${blue})`);
    }
    // KS-06: a native checkbox or radio in the browser's own (blue) colour, or in a blue the page sets (R22: the Screener's
    // Flow multi-select had accent-color:var(--blue); the design system's is the ink, spec-v1.2.css)
    if (el.matches('input[type="checkbox"],input[type="radio"]') && s.appearance !== 'none') {
      const what = el.closest('label') ? textOf(el.closest('label')) : '';
      if (s.accentColor === 'auto' || !s.accentColor) add('KS-06', 'native-checkbox-colour', 'fail', el, 0, what);
      else if (isBlue(rgba(s.accentColor))) add('KS-06', 'native-checkbox-blue', 'fail', el, 0, `${what} (accent ${s.accentColor})`);
    }
  }

  /* KS-36 (EXEC-REFINE-17DEC RF22; UI_TABLES_LAYOUT.md L9): a row of controls that wraps keeps its lines on one start
     edge (no group alone at the far side of a line, no line starting at another edge than the line above it), and a group
     of controls (a segmented control, a radio group, a tab list, or a flex row of controls only) is never split across
     lines. Measured at every width the probe runs (--widths laptop: 1152 to 1536 px in 32 px steps, 1280 and 1366). The
     sticky heads' part (rows showing above or inside a stuck head) needs scrolling: slop_probe.mjs stickyBands. */
  const isCtl = k => k.matches('button,select,input:not([type="hidden"]),textarea,[role="button"],[role="radiogroup"],[role="tablist"],[role="group"],.seg') || !!k.querySelector('button,select,input:not([type="hidden"])');
  const inFlow = k => !/^(absolute|fixed)$/.test(getComputedStyle(k).position);
  const linesOf = kids => {
    const q = kids.map(k => ({ k, r:k.getBoundingClientRect() })).filter(x => x.r.width > 0 && x.r.height > 0).sort((a, b) => a.r.top - b.r.top);
    const out = [];
    // one flex line: the items' heights overlap (a line's items share its cross axis, whatever their alignment); the next
    // line starts below the previous one's tallest item
    for (const x of q) { const l = out.find(l => x.r.top < l.bottom - 1 && l.top < x.r.bottom - 1);
      if (l) { l.items.push(x); l.left = Math.min(l.left, x.r.left); l.right = Math.max(l.right, x.r.right); l.top = Math.min(l.top, x.r.top); l.bottom = Math.max(l.bottom, x.r.bottom) }
      else out.push({ items:[x], top:x.r.top, bottom:x.r.bottom, left:x.r.left, right:x.r.right }) }
    return out;
  };
  for (const el of all) {
    const s = getComputedStyle(el);
    if (!s.display.includes('flex') || s.flexDirection.startsWith('column') || s.flexWrap !== 'wrap') continue;
    const kids = [...el.children].filter(visible).filter(inFlow);
    if (kids.length < 2 || kids.filter(isCtl).length < 1) continue;
    const lines = linesOf(kids);
    if (lines.length < 2) continue;
    const off = Math.max(...lines.map(l => Math.abs(l.left - lines[0].left)));
    if (off > 1.5) add('KS-36', 'control-row-lines-apart', 'fail', el, off, lines.map(l => l.items.map(x => textOf(x.k).slice(0, 14) || label(x.k)).join(' + ')).join(' / '));
  }
  /* a bar of filters (six controls or more side by side) on two lines on a laptop or a desktop (ERRORS M1511, the user 2026-12-27: "jangan sampai tumpang
     tindih atas bawah begini ya"): what is in it gives way first, in an order that was designed. A fact to judge: a bar of many choices may be two lines by design */
  if (innerWidth >= 1152) for (const el of all) {
    const s = getComputedStyle(el);
    if (!s.display.includes('flex') || s.flexDirection.startsWith('column')) continue;
    const kids = [...el.children].filter(visible).filter(inFlow);
    if (kids.filter(k => k.matches('button,select,[role="button"]')).length < 6) continue;
    const lines = linesOf(kids);
    if (lines.length > 1) add('KS-36', 'filter-bar-on-two-lines', 'look', el, lines.length, lines.map(l => l.items.map(x => textOf(x.k).slice(0, 14) || label(x.k)).join(' + ')).join(' / '));
  }
  for (const g of all) {
    const s = getComputedStyle(g);
    if (!s.display.includes('flex') || s.flexDirection.startsWith('column')) continue;
    const kids = [...g.children].filter(visible).filter(inFlow);
    /* a labelled control (its label and its control) is one group too; a row of chips or of buttons alone (a legend, quick
       picks, templates) is a list that may wrap, not a group */
    const lab = k => k.matches('label,.lbl') || (!isCtl(k) && !k.children.length && !!textOf(k));
    const group = g.matches('.seg,[role="radiogroup"],[role="tablist"]') || (kids.length >= 2 && kids.length <= 3 && kids.some(lab) && kids.some(isCtl)
      && kids.every(k => lab(k) || k.matches('button,select,input:not([type="hidden"]),.seg,[role="radiogroup"],[role="tablist"]')));
    if (!group || kids.length < 2) continue;
    const lines = linesOf(kids);
    if (lines.length > 1) add('KS-36', 'control-group-split', 'fail', g, lines.length, lines.map(l => l.items.map(x => textOf(x.k).slice(0, 12)).join(' ')).join(' / '));
  }

  /* KS-34 (ERRORS M851, the user 2026-12-17: "apabila icon ada di dalam badge, maka harus dipastikan alignment horizontally
     dan vertically"): an icon alone in a badge (a box of at most 48 px drawn as a shape: rounded with a fill, a border or a
     shadow) sits in its middle on both axes. The icon's drawn box is its shapes' (each SVG shape's box on the screen, half
     its stroke around it), so an icon whose own drawing is off its viewBox is caught too, as is a default button padding
     that pushes it aside (M851: 3 px). More than 1 px off on either axis fails. */
  for (const el of all) {
    if (el instanceof SVGElement) continue;
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width < 8 || r.height < 8 || r.width > 48 || r.height > 48 || ownText(el)) continue;
    const bg = rgba(s.backgroundColor), shaped = parseFloat(s.borderTopLeftRadius) > 0 &&
      ((bg && bg.a > 0) || parseFloat(s.borderTopWidth) > 0 || (s.boxShadow && s.boxShadow !== 'none'));
    if (!shaped) continue;
    const kids = [...el.children].filter(visible);
    if (kids.length !== 1 || !(kids[0] instanceof SVGSVGElement || kids[0] instanceof HTMLImageElement)) continue;
    const ink = inkBox(kids[0]);
    if (!ink) continue;
    const dx = (ink.left + ink.right) / 2 - (r.left + r.width / 2), dy = (ink.top + ink.bottom) / 2 - (r.top + r.height / 2);
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 1)
      add('KS-34', 'icon-off-centre-in-badge', 'fail', el, Math.max(Math.abs(dx), Math.abs(dy)), `${textOf(el)} (dx ${r1(dx)}, dy ${r1(dy)})`);
  }

  /* KS-35 (ERRORS M850, the user 2026-12-17: "di alert box masih ada tulisan {{}}?"): a template's codes ({{ticker}}) shown
     where the person reads words: in a text, a field's value or its placeholder. */
  const CODE = /\{\{\s*[\w.]+\s*\}\}/;
  for (const el of all) {
    if (el instanceof SVGElement) continue;
    const field = el.matches('input,textarea') ? (el.value || el.placeholder || '') : '';
    const own = ownText(el) ? [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ') : '';
    const hit = (field.match(CODE) || own.match(CODE) || [])[0];
    if (hit) add('KS-35', 'template-code-shown', 'fail', el, 0, `${hit} in ${textOf(el) || field.slice(0, 60)}`);
  }

  // KS-08: one text drawn over another (the drawn parts of the text boxes of two elements that are not each other's
  // ancestor: a row scrolled out of its list or a clamped line is not drawn, R23)
  const boxes = all.filter(ownText).map(el => ({ el, rs:drawnTextRects(el) })).filter(b => b.rs.length);
  for (let i = 0; i < boxes.length && out.length < 400; i++) for (let j = i + 1; j < boxes.length; j++) {
    const A = boxes[i], B = boxes[j];
    if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
    let best = 0;
    for (const a of A.rs) for (const b of B.rs) {
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2) best = Math.max(best, Math.min(w, h));
    }
    if (best > 2) add('KS-08', 'text-over-text', 'fail', A.el, best, `${textOf(A.el)} | ${textOf(B.el)}`);
  }

  /* KS-01: a closed select that cuts its choice (its text is not in the page's own text boxes): the chosen text's width in the
     select's font against its room, the browser's arrow (about 18 px) left out where the page draws it itself */
  const pen = document.createElement('canvas').getContext('2d');
  for (const el of all) {
    if (!(el instanceof HTMLSelectElement) || el.multiple || el.size > 1 || !el.selectedOptions[0]) continue;
    const s = getComputedStyle(el); pen.font = s.font;
    const need = pen.measureText(el.selectedOptions[0].textContent.trim()).width, room = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - (s.appearance === 'none' ? 0 : 18);
    if (need > room + 1) add('KS-01', 'select-choice-cut', 'look', el, need - room, el.selectedOptions[0].textContent.trim());
  }

  /* KS-40 (EXEC-REFINE-23DEC D18, D20): a table's columns, as drawn. The gap between two columns is the median over the rows of
     the empty room from one cell's content to the next one's; a head stands on the edge its figures share (its sort mark and
     its info icon left out). A row, a head and a cell are counted as drawn, so a hidden column is no column. */
  for (const t of all) {
    if (!(t instanceof HTMLTableElement) || !t.tHead) continue;
    const rows = [...t.tBodies].flatMap(b => [...b.rows]).filter(r => r.getBoundingClientRect().height > 4 && ![...r.cells].some(c => c.colSpan > 1) && getComputedStyle(r).display === 'table-row').slice(0, 40);
    const head = [...t.tHead.rows].pop();
    if (rows.length < 3 || !head || rows.some(r => r.cells.length !== head.cells.length) || [...head.cells].some(c => c.colSpan > 1) || getComputedStyle(head).display !== 'table-row') continue;
    // a pill, a badge or a circle is drawn to its own edge, not to its text's
    const boxed = n => { const c = getComputedStyle(n), bg = rgba(c.backgroundColor); return (bg && bg.a > 0.02) || (parseFloat(c.borderLeftWidth) > 0 && c.borderLeftStyle !== 'none' && (rgba(c.borderLeftColor)?.a ?? 0) > 0.02) || (/inset/.test(c.boxShadow) && parseFloat(c.borderRadius) > 0) };
    const ink = (cell, marks) => {
      let l = Infinity, r = -Infinity;
      const w = document.createTreeWalker(cell, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (n.nodeType === 3) {
          if (!n.textContent.trim() || !n.parentElement || getComputedStyle(n.parentElement).visibility === 'hidden' || (marks && /^\s*[▲▼↑↓]\s*\d?\s*$/.test(n.textContent))) continue;
          const g = document.createRange(); g.selectNodeContents(n);
          if (marks) { const m = n.textContent.search(/\s*[▲▼↑↓]\s*\d?\s*$/); if (m > 0) g.setEnd(n, m) }
          // as drawn: a name cut with "…" ends at its own box, not where its whole text would (UD540 A)
          let L = -Infinity, R = Infinity;
          for (let e = n.parentElement; e && e !== cell; e = e.parentElement) if (getComputedStyle(e).overflowX !== 'visible' && getComputedStyle(e).display !== 'inline') { const q = e.getBoundingClientRect(); L = Math.max(L, q.left); R = Math.min(R, q.right) }
          for (const q of g.getClientRects()) if (q.width > 0.5 && Math.min(q.right, R) > Math.max(q.left, L)) { l = Math.min(l, Math.max(q.left, L)); r = Math.max(r, Math.min(q.right, R)) }
        } else if (!marks && (n instanceof SVGSVGElement || n instanceof HTMLImageElement || n instanceof HTMLCanvasElement || boxed(n))) { const q = n.getBoundingClientRect(); if (q.width > 0.5) { l = Math.min(l, q.left); r = Math.max(r, q.right) } }
      }
      const b = cell.getBoundingClientRect();
      return l < r ? [Math.max(l, b.left), Math.min(r, b.right)] : null;
    };
    const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] };
    // a column of buttons (its head marked data-action, UI_TABLES_LAYOUT T1) holds no text
    const cols = [...head.cells].map((h, k) => ({ h, x:h.dataset.action !== undefined ? [] : rows.map(r => (r.cells[k] && r.cells[k].offsetWidth > 1 ? ink(r.cells[k]) : null)) })).filter(c => c.x.filter(Boolean).length >= 3);
    const gaps = cols.slice(1).map((c, k) => med(c.x.map((q, i) => (q && cols[k].x[i] ? q[0] - cols[k].x[i][1] : null)).filter(v => v !== null).concat([]))).filter(v => v !== undefined);
    if (gaps.length >= 2) {
      const d = Math.max(...gaps) - Math.min(...gaps);
      if (d > 24) add('KS-40', 'column-gaps-uneven', 'look', t, d, gaps.map(v => Math.round(v)).join(' '));
    }
    for (const { h, x } of cols) {
      const hd = ink(h, true); if (!hd) continue;
      const ls = x.filter(Boolean).map(q => q[0]), rs = x.filter(Boolean).map(q => q[1]), dl = Math.max(...ls) - Math.min(...ls), dr = Math.max(...rs) - Math.min(...rs);
      if (dr <= 1 && dl > 1 && Math.abs(hd[1] - med(rs)) > 2) add('KS-40', 'head-off-its-figures', 'fail', h, Math.abs(hd[1] - med(rs)));
      else if (dl <= 1 && dr > 1 && Math.abs(hd[0] - med(ls)) > 2) add('KS-40', 'head-off-its-figures', 'look', h, Math.abs(hd[0] - med(ls)));
    }
  }
  return out;

  /** an icon's drawn box on the screen: an SVG's shapes (half the stroke around each), an image's box */
  function inkBox(icon) {
    if (icon instanceof HTMLImageElement) return icon.getBoundingClientRect();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const sh of icon.querySelectorAll('circle,ellipse,path,line,rect,polyline,polygon,use,text')) {
      let bb; try { bb = sh.getBBox() } catch { continue }
      const m = sh.getScreenCTM(); if (!m || (!bb.width && !bb.height)) continue;
      const cs = getComputedStyle(sh), half = cs.stroke && cs.stroke !== 'none' ? (parseFloat(cs.strokeWidth) || 0) / 2 : 0;
      for (const [px, py] of [[bb.x - half, bb.y - half], [bb.x + bb.width + half, bb.y - half], [bb.x - half, bb.y + bb.height + half], [bb.x + bb.width + half, bb.y + bb.height + half]]) {
        const X = m.a * px + m.c * py + m.e, Y = m.b * px + m.d * py + m.f;
        x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y);
      }
    }
    return x0 < x1 && y0 < y1 ? { left:x0, top:y0, right:x1, bottom:y1 } : icon.getBoundingClientRect();
  }
  function* ancestors(el) { for (let a = el.parentElement; a && a !== document.body.parentElement; a = a.parentElement) yield a }
  function rgba(str) {
    // a color-mix() is computed to `color(srgb 0.7 0.9 0.8 / 0.5)`: a ground like any other (UD988: a bar of tinted steps read as bare text)
    const c = str.match(/^color\(srgb ([^)]+)\)/); if (c) { const [r, g, b, a = 1] = c[1].split(/[ /]+/).filter(Boolean).map(Number); return { r: r * 255, g: g * 255, b: b * 255, a } }
    const m = str.match(/rgba?\(([^)]+)\)/); if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  }
  function isBlue(c) {
    if (!c || c.a < 0.25) return false;
    const r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return false;
    const d = mx - mn, sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
    return h >= 190 && h <= 260 && sat >= 0.35 && l >= 0.15 && l <= 0.85;
  }
  function blueLine(s) {
    for (const side of ['Top', 'Right', 'Bottom', 'Left'])
      if (parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== 'none' && isBlue(rgba(s[`border${side}Color`]))) return `border ${s[`border${side}Color`]}`;
    if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && isBlue(rgba(s.outlineColor))) return `outline ${s.outlineColor}`;
    for (const c of (s.boxShadow.match(/rgba?\([^)]+\)/g) || [])) if (isBlue(rgba(c))) return `shadow ${c}`;
    return '';
  }

}
