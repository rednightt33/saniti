/* round4-u (the user 2026-12-18, with a screenshot of the Leaderboard's Universe dialog: three columns Sector 12, Industry 58,
   Index 33, the names cut "Consumer Non-Cy…", "Real Estate Manag…", each column's scrollbar 12 px from the next column's
   ticks, the last row of each cut: "table perlu diperbaiki bagian leader board, yang terimpact.. kamu liat scrollbar
   sampingnya ada 3", then "terlalu dempet"): the body of the Universe picker, one design for the Leaderboard
   (leaderboard/src/dialogs.ts universePicker) and Broker P&L (broker_pnl/src/controls.ts openUniPicker), which drew the same
   picker two ways (KNOWN SLOP KS-23, KS-24). Since round 5 the frame around them is one too (shared/uni-frame.ts: UD497 B);
   each page keeps its own choices and counts; this module draws the three groups and fits them:
   - the dialog 760 px wide (`.ugp-dlg`, uni-picker.css), three columns with a divider between them, each with its head row
     (the group, how many choices it has, how many are picked), the Index group's "Members as of" note, one column on a phone;
   - every name whole: a name that does not fit wraps to a second line inside its column, never "…" (KS-01);
   - each column's list scrolls inside itself, its scrollbar inside its own column, 4 px from the divider (`scrollbar-gutter:
     stable` and a margin; the counts 8 px from the bar);
   - each list ends on a whole row at rest (UI_TABLES_LAYOUT.md T2, KS-03): its rows are of any height (one line or two), so
     the list is cut after the last row that fits in its room (`wholeRows`), each row grown by the same few px (at most half
     its height) to fill the room;
   - the room is 256 px (144 px a list when the groups stand one under another; side by side, a list under a note gives the
     note's height, so the three lists end on one line), less what the dialog would run past the window (KS-04), again after
     each drawing and each resize;
   - a tick redraws nothing but the ticks and the heads' counts: the lists keep their scroll, their nodes and the focus (KS-10;
     a search that changes the rows draws them anew). */

/** one choice: `value` its checkbox's value, `label` its name, `code` a grey code after the name (an index whose name is not
    its code), `n` how many of the page's stocks it holds, `on` ticked, `zero` muted (no stock passes the page's other
    filters) */
export interface UniRow { value: string; label: string; code?: string; n: number; on: boolean; zero?: boolean }
/** one group: `key` (the section's and its checkboxes' `data-g`), `title`, `total` its choices (before the search), `picked`
    its ticked choices (the hidden ones too), `rows` the choices shown, `note` a line under the head (the index lists' date),
    `empty` what the list says when the group has no choice at all (a search that hides every choice says "No match") */
export interface UniGroupView { key: string; title: string; total: number; picked: number; rows: UniRow[]; note?: string; empty?: string }

/** a list's room: beside the other groups, and stacked (a phone) */
export const UNI_ROOM = 256, UNI_ROOM_STACKED = 144;
/** the least room a list keeps when the dialog does not fit the window: two one-line rows */
export const UNI_ROOM_MIN = 60;
/** the body's words, one home for both pages: a group's picked count, a search that hides every choice, the index lists' date */
export const UNI_WORDS = { picked: (n: number) => `${n} picked`, noMatch: 'No match', asOf: (d: string) => `Members as of ${d}` };

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/** the rows of heights `hs` (px, in order) that a list of height `room` shows whole under its top padding `pad`: `k` rows,
    each grown by `extra` (at most half its own height, so a row grows at most 1.5 times) so that they fill the room, and the
    list's `height` (its padding and the k rows). Every row fits: k is their number, no growth. A first row taller than the
    room: that one row (the list scrolls) */
export function wholeRows(hs: readonly number[], room: number, pad = 0): { k: number; extra: number; height: number } {
  let k = 0, used = pad;
  while (k < hs.length && used + hs[k] <= room + 0.01) used += hs[k++];
  if (k === hs.length) return { k, extra: 0, height: used };
  if (k === 0) return { k: 1, extra: 0, height: pad + hs[0] };
  const extra = Math.max(0, Math.min((room - used) / k, ...hs.slice(0, k).map(h => h / 2)));
  return { k, extra, height: used + extra * k };
}

/** a scrolling list `list` of rows `.ugp-r` of any height in `room` px: the rows that fit whole, grown to fill it, the list
    ending on the foot of its last whole row as the browser lays it out; a list whose rows all fit keeps its room */
export function fitWhole(list: HTMLElement, room: number): void {
  const rows = [...list.children].filter(e => e.classList.contains('ugp-r')) as HTMLElement[];
  rows.forEach(r => (r.style.height = ''));
  list.style.height = room + 'px';
  if (!rows.length) return;
  const cs = getComputedStyle(list), fr = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  const hs = rows.map(r => r.getBoundingClientRect().height), f = wholeRows(hs, room - fr, parseFloat(cs.paddingTop) || 0);
  if (f.k >= rows.length) return;
  if (f.extra > 0) rows.forEach((r, i) => (r.style.height = hs[i] + f.extra + 'px'));
  // the k-th row's foot where the browser put it (the rows sit on the layout's 1/64 px grid), in the list's own content
  const top = list.getBoundingClientRect().top + list.clientTop, end = rows[f.k - 1].getBoundingClientRect().bottom - top + list.scrollTop;
  list.style.height = end + fr + 'px';
}

/** how far the dialog `frame` runs past the window (8 px kept free at its top and foot): its own height past the window,
    and what a box between it and `grid` hides by scrolling */
function overflow(grid: HTMLElement, frame: HTMLElement): number {
  let over = Math.max(0, frame.getBoundingClientRect().height - (innerHeight - 16));
  for (let e = grid.parentElement; e; e = e.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(e).overflowY)) over += Math.max(0, e.scrollHeight - e.clientHeight);
    if (e === frame) break;
  }
  return over;
}

/** fits every list of the picker `grid` (`.ugp`) to whole rows in its room; with `frame`, the room shrinks by what the dialog
    would run past the window (each list by all of it beside the others, by its share when they are stacked) */
export function fitUni(grid: HTMLElement, frame?: HTMLElement | null): void {
  const lists = [...grid.querySelectorAll<HTMLElement>('.ugp-list')];
  if (!lists.length || !grid.isConnected) return;
  const stacked = getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length < 2;
  /* side by side, a group with a note under its head (the Index group's "Members as of") gives the note's height from its
     list's room, so the three lists end on one line and no column leaves a blank band above the foot line (KS-02) */
  const at = lists.map(l => (stacked ? 0 : l.getBoundingClientRect().top - (l.parentElement as HTMLElement).getBoundingClientRect().top)), base = Math.min(...at);
  const fit = (room: number) => lists.forEach((l, i) => fitWhole(l, Math.max(UNI_ROOM_MIN, room - (at[i] - base))));
  /* a fit can change the width it was measured at: the dialog's body showed its scrollbar while the lists were too tall for
     the window and drops it once they fit, and a name that wrapped at the narrower width fits on one line at the wider (a
     row grown to two lines, a sliver of the next row shown: 1384 x 440, found by the look check). So: again at the width the
     fit leaves, until neither the room nor the width moves (at most three times) */
  let room = stacked ? UNI_ROOM_STACKED : UNI_ROOM;
  for (let pass = 0; pass < 3; pass++) {
    const w = grid.getBoundingClientRect().width;
    fit(room);
    const over = frame ? overflow(grid, frame) : 0, next = over > 0.5 ? Math.max(UNI_ROOM_MIN, room - (stacked ? over / lists.length : over)) : room;
    if (next === room && Math.abs(grid.getBoundingClientRect().width - w) < 0.01) return;
    room = next;
  }
}

const sectionHtml = (g: UniGroupView) => {
  const list = g.rows.length
    ? g.rows.map(r => `<label class="ugp-r${r.zero ? ' zero' : ''}"><input type="checkbox" data-g="${esc(g.key)}" value="${esc(r.value)}"${r.on ? ' checked' : ''}><span class="ugp-l">${esc(r.label)}${r.code ? ` <i>${esc(r.code)}</i>` : ''}</span><span class="ugp-c">${r.n}</span></label>`).join('')
    : `<div class="ugp-e">${esc(g.total ? UNI_WORDS.noMatch : g.empty ?? '')}</div>`;
  return `<div class="ugp-h"><span><b>${esc(g.title)}</b> <span class="ugp-n">${g.total}</span></span><span class="ugp-on">${g.picked ? esc(UNI_WORDS.picked(g.picked)) : ''}</span></div>`
    + (g.note ? `<div class="ugp-as">${esc(g.note)}</div>` : '') + `<div class="ugp-list" role="group" aria-label="${esc(g.title)}">${list}</div>`;
};
/** what a section draws, its ticks and picked count left out (they change in place) */
const sigOf = (g: UniGroupView) => JSON.stringify([g.title, g.total, g.note ?? '', g.empty ?? '', g.rows.map(r => [r.value, r.label, r.code ?? '', r.n, !!r.zero])]);
const SIG = new WeakMap<HTMLElement, string>(), WATCHED = new WeakSet<HTMLElement>();

/** draws the groups into `grid` (`.ugp`) and fits its lists. A group whose choices did not change keeps its nodes: only its
    ticks and its head's picked count are set. `frame`: the dialog, kept inside the window (fitUni) */
export function drawUni(grid: HTMLElement, groups: readonly UniGroupView[], o: { frame?: HTMLElement | null } = {}): void {
  const secs = [...grid.children] as HTMLElement[];
  if (secs.length !== groups.length || groups.some((g, i) => secs[i].dataset.g !== g.key))
    grid.innerHTML = groups.map(g => `<section class="ugp-s" data-g="${esc(g.key)}" aria-label="${esc(g.title)}"></section>`).join('');
  let drawn = false;
  groups.forEach((g, i) => {
    const s = grid.children[i] as HTMLElement, sig = sigOf(g);
    if (SIG.get(s) !== sig) { s.innerHTML = sectionHtml(g); SIG.set(s, sig); drawn = true; return }
    s.querySelectorAll<HTMLInputElement>('.ugp-r input').forEach((c, j) => { c.checked = !!g.rows[j]?.on });
    (s.querySelector('.ugp-on') as HTMLElement).textContent = g.picked ? UNI_WORDS.picked(g.picked) : '';
  });
  if (drawn) fitUni(grid, o.frame);
  if (WATCHED.has(grid)) return;
  WATCHED.add(grid);
  // again on a resize (a narrower window wraps other names, a lower one leaves less room) and once the fonts are in
  const refit = () => { if (!grid.isConnected) { removeEventListener('resize', refit); return } fitUni(grid, o.frame) };
  addEventListener('resize', refit);
  void document.fonts?.ready.then(() => { if (grid.isConnected) fitUni(grid, o.frame) });
}
