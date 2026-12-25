/* Card 3: the results (the prototype's renderResults, sortedRows, visibleRows, toggleWatch, exportCsv), on the run's
   rows, or on the universe rows while the screen has no condition (report 6c.4 S5). Kept: meta line, near toggle,
   search, columns, sort, pagination, selection and bulk bar, empty states. Changed (report 9.2): real values with cell
   tooltips (evaluation date, event date, bars ago, NA reason, cell remark); a row's remarks (P4) as one badge on the
   ticker's top-right corner, the Sector column only when chosen in "Add column" (EXEC-SCREENER-QUICK-UI, user
   2026-11-25; the Remark column before it); Market cap (EXEC-MCAP M5-4) a column of "Add column" too, after Avg value,
   from the row's market_cap (offered while the catalog offers the cap entry); the default tie-break is market cap, then
   ADV20 (the prototype's, as the core's screen.ts); pagination
   returns to page 1 only when the row set or its order changes; rows are keyboard-reachable; aria-sort on sortable
   headers; the watchlist is the server's (P12 a). Sort, page, search, near toggle and CSV never call the server. */
import { FLOW_DATA_WORDS, type Cell } from './core/contract.ts';
import { capText, compact, esc, fmtValue, nf, sectorTag, slug } from './format.ts';
import { cls, pct, price } from '../../shared/fmt.ts';
import { IC, ico } from './icons.ts';
import { activeCards, ctx, DEFAULT_SORT, entryOf, evalDate, freshUniverse, S, ui, type Row, type SortKey, type TableSort } from './state.ts';
import { orderRows, sortClick, sortMark, sortNote } from '../../shared/table-sort.ts';
import { condText, isCustom, optOf, paramSummary, shortName, shortParts, shortPv, type Card, cardReads } from './forms.ts';
import { onBuilderClick } from './builder.ts';
import { cellTitle, chg1dBreakText, extraCellView, extraColumnTitle, flowDateShown, rowRemarkLabel, rowRemarkTitle, sideOf, staleValueText, T } from './texts.ts';
import { flowDataOfEntry, formatOfOpt, formatOfSide, shownParams } from './entries.ts';
import { pageCardOf, screenedCards } from './run.ts';
import { colorOf } from './builder.ts';
import { csvText, metaOf } from './csv.ts';
import { toast } from './dialogs.ts';
import { spin } from '../../terminal/src/ui/spin.ts';
import { ApiFailure } from './api/types.ts';
import { availableColumns, chosenColumns, extraCell, extraSortKey, localHeader, shownColumns, shownLocal, type ExtraColumnDef } from './extra-columns.ts';
import { applyTable } from './layout/table.ts';
import { layoutHooks } from './layout/prefs.ts';
import { afterPress } from './press.ts';
import { keepField } from './keep-field.ts';
import { cellNote, cellText, kindOfCard as kindOf, readsFlow } from './cell-text.ts';
import { tap } from '../../shared/touch-words.ts';   // UD81: touch words on a touch screen
import { logo } from './logos.ts';   // the issuer logo beside the ticker (the user 2026-12-06)
import { screenedTf, tfName } from './timeframes.ts';

const $ = (id: string) => document.getElementById(id)!;

/** the cell of a condition on a row */
export const cellOf = (r: Row, id: string) => r.cells.find(c => c.id === id);
/** a cell's sort key (report 6.9 Sort): the value for VALUE, pass then lhs for STATE, 1000 − bars_ago for EVENT; null last */
export function cellKey(c: Cell | undefined, kind: string | undefined): number | null {
  if (!c || c.status === 'na' || c.status === 'not_evaluated') return null;
  if (kind === 'event') return c.bars_ago == null ? (c.status === 'pass' ? 1000 : null) : 1000 - c.bars_ago;
  if (kind === 'state') return (c.status === 'pass' ? 1 : 0) * 1e15 + (c.lhs ?? 0) / 1e3;
  return c.value ?? null;
}
const kindOfCard = (c: Card) => kindOf(c, entryOf(c));
function rowVal(r: Row, key: string): number | string | null {
  switch (key) {
    case 'match': return r.met + (r.status === 'match' ? 100 : 0);
    case 'sym': return r.ticker;
    case 'last': return r.last;
    case 'd1': return r.chg_1d_pct;
    case 'adv': return r.adv20_idr;
    case 'cap': return r.market_cap;
  }
  const id = key.slice(2);
  if (id.startsWith('x:')) return extraSortKey(r.ticker, id.slice(2));    // an extra column (extra-columns.ts)
  const c = screenedCards().find(x => x.id === id);          // the table's conditions, not pending edits (EXEC-SCREENER-V21)
  return cellKey(cellOf(r, id), c ? kindOfCard(c) : undefined);
}
/** the shown rows in the table's sort (EXEC-UI-CONSISTENCY 1A: one key or more, in order, shared/table-sort.ts; none =
    DEFAULT_SORT): matches always above near rows; a missing value last in both directions; ties by market cap
    descending, then ADV20 descending, then ticker (report 6.9, the prototype's tie-break; EXEC-MCAP M5-4: the core's
    screen.ts orders the result rows the same way; without market caps ADV20 alone). The order of the keys and the clicks are
    the shared rule's; only how a row's value is read (and a missing one placed) is the table's own. */
export function sortRows(list: Row[], sort: TableSort): Row[] {
  const keys = sort.length ? sort : DEFAULT_SORT;
  // two keys or more add their ranks (orderRows, UD250); matches stay above near rows in every key's ranks, so in the sum
  return orderRows(list, keys, (a, b, { k, dir }) => {
    if ((a.status === 'match') !== (b.status === 'match')) return a.status === 'match' ? -1 : 1;
    const x = rowVal(a, k), y = rowVal(b, k);
    if (x === y) return 0;
    if (x == null) return 1; if (y == null) return -1;
    return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * dir;
  // EXEC-MCAP M5-4: ties by market cap, then ADV20, then ticker (both missing: NaN, falsy, the next key decides)
  }, (a, b) => ((b.market_cap ?? -Infinity) - (a.market_cap ?? -Infinity)) || ((b.adv20_idr ?? -Infinity) - (a.adv20_idr ?? -Infinity)) || a.ticker.localeCompare(b.ticker));
}
/** a column's name in the "Ranked by" line */
function sortLabel(k: string): string {
  const fixed: Record<string, string> = { match:'Met', sym:'Symbol', last:'Last', d1:'1D', adv:'Avg value', cap:localHeader('local:cap') };
  if (fixed[k]) return fixed[k];
  if (k.startsWith('c:x:')) { const d = availableColumns().find(x => x.id === k.slice(4)); return d ? d.short || d.label : 'Column' }
  const c = screenedCards().find(x => x.id === k.slice(2));
  return c ? shortParts(entryOf(c), c).base : 'Column';
}
/** whether a sort key's column is in the table: a condition removed since leaves its key behind, which orders nothing and was
    named "Column" (ERRORS M1107) */
const inTable = (k: string) => !k.startsWith('c:') || (k.startsWith('c:x:') ? chosenColumns().includes(k.slice(4)) : screenedCards().some(x => x.id === k.slice(2)));
/** T9 as the Leaderboard's tables: "Ranked by Last ↓ + 1D ↓ · Clear sort" with two keys or more, "Clear sort" alone
    with one (its header mark names it) */
function sortLine(): string {
  if (!S.sort.length) return '';
  const t = sortNote(S.sort, sortLabel);
  return `<span class="snote" role="status">${t ? `<span class="snt" title="${esc(t)}">${esc(t)}</span><span aria-hidden="true">·</span>` : ''}<button type="button" class="link" data-act="clearsort">Clear sort</button></span>`;
}
export function visibleRows(): Row[] {
  const R = ctx.R; if (!R) return [];
  const screen = !!R.run && R.run.mode === 'screen';
  const list = screen ? R.rows.filter(r => r.status === 'match' || (S.nearMiss && r.status === 'near')) : R.rows;
  const q = S.q.trim().toLowerCase(), all = sortRows(list, S.sort);
  return q ? all.filter(r => (r.ticker + ' ' + (r.name || '')).toLowerCase().includes(q)) : all;
}

/* the page returns to 1 only when the row set or its order changes (report 9.2) */
let orderKey = ''; let lastOrder = '';
const orderOf = () => `${ctx.R?.defHash}|${ctx.R?.run?.versions.price_data}|${S.q}|${S.nearMiss}|${S.sort.map(x => x.k + ':' + x.dir).join(',')}`;

/** A condition's cell. The value is written in the format the catalog gives the condition's output or metric
    (entries.ts formatOfOpt), never from the wire's coarse Cell.unit ('dimensionless' for a percent: data audit D-1). */
function cellHtml(r: Row, c: Card): string {
  const x = cellOf(r, c.id), e = entryOf(c), o = e && optOf(e, c), kind = kindOfCard(c);
  if (!x) return `<td class="fail" title="Not in this result"><span>—</span></td>`;
  // the one cell text (cell-text.ts): an event that did not happen within reach fails as "No", like a state (user
  // 2026-11-06: "Dengan tulisan no"); one that happened, but earlier than the window, keeps "N sessions ago"
  const tf = screenedTf(c), txt = cellText(e, c, x, tf);
  const side = formatOfSide(e, o);
  // a flow condition (P5c): of the stock's last session with broker data, the worker's summary says so (flow_date)
  const flow = ctx.R?.run?.conditions.find(s => s.id === c.id)?.eval_date_basis === 'flow_date' || readsFlow(c, e);
  const tip = [
    kind === 'state' && x.lhs != null ? `${fmtValue(x.lhs, side)} vs ${fmtValue(x.rhs, side)}` : '',
    // a window operator's count in words ("Detected on 3 of the last 10 sessions"; QA of unit C item 1)
    cellNote(e, c, x, tf),
    // a flow value's date against the stock's own prices (a stale stock's are of its last session)
    cellTitle(x, r.remarks, flow ? (r.last_bar_date || evalDate()) : evalDate(), flow ? flowDataOfEntry(e) : null, tf),
  ].filter(Boolean).join('\n');
  const mark = x.remark ? ` <i class="rmk" aria-label="Distorted value">${ico(IC.warn, 's')}</i>` : '';
  const fd = flow ? flowDateShown(x, r.last_bar_date || evalDate()) : null;
  const date = fd ? ` <small class="fdate" aria-label="${FLOW_DATA_WORDS[flowDataOfEntry(e)]} of ${esc(x.eval_date)}">${esc(fd)}</small>` : '';
  return `<td class="${x.status === 'pass' ? '' : 'fail'}" title="${esc(tip)}"><span>${esc(txt)}</span>${date}${mark}</td>`;
}
/* ---- EXEC-SCREENER-V21 extra columns: header and cells from extra-columns.ts, nothing computed here ---------- */
const extraDefs = (): ExtraColumnDef[] => { const all = new Map(availableColumns().map(d => [d.id, d])); return shownColumns().map(id => all.get(id)).filter((d): d is ExtraColumnDef => !!d) };
function extraTh(d: ExtraColumnDef, sortTh: (key: string, label: string, cls?: string, title?: string) => string): string {
  const title = `${extraColumnTitle(d.label, d.format, d.paramText)}\nDrag to move`;
  return sortTh('c:x:' + d.id, `<b class="xbadge">${esc(d.short || d.label)}</b>`, 'xcol g-' + slug(d.group).split('-')[0], title)
    .replace('<th ', `<th data-xid="${esc(d.id)}" `)
    .replace(/<\/th>$/, `<button type="button" class="xcol-x" data-xdel="${esc(d.id)}" aria-label="Remove column ${esc(d.label)}" title="Remove column">×</button></th>`);
}
/** An extra column's cell: the worker's cell of a value test, in the column's catalog format (texts.ts extraCellView),
    never the test's pass or fail; NA with its reason, loading, failed or missing are never written as a number. */
function extraTd(r: Row, d: ExtraColumnDef): string {
  const st = extraCell(r.ticker, d.id);
  if (st.kind === 'loading') return `<td class="xcol" title="Loading this column">${spin('')}</td>`;
  const v = extraCellView(st, d.format, r.remarks, evalDate());
  const mark = v.mark ? ` <i class="rmk" aria-label="Distorted value">${ico(IC.warn, 's')}</i>` : '';
  const hid = st.kind === 'error' ? `<span class="vh">${esc(v.title)}</span>` : '';
  return `<td class="xcol${v.muted ? ' muted' : ''}${v.tone ? ' ' + v.tone : ''}" title="${esc(v.title)}"><span>${esc(v.text)}</span>${mark}${hid}</td>`;
}

export function renderResults() {
  if (afterPress('results', renderResults)) return;   // never under a pressed pointer (press.ts, ERRORS M357)
  // the condition columns are the table's own conditions (the definition it answers), not the page's pending edits
  const R = ctx.R, A = screenedCards(), screen = !!R?.run && R.run.mode === 'screen';
  const rows = visibleRows(), ok = orderOf();
  if (ok !== orderKey) { orderKey = ok; S.page = 1 }
  const pages = Math.max(1, Math.ceil(rows.length / S.perPage)); S.page = Math.min(Math.max(1, S.page), pages);
  const pr = rows.slice((S.page - 1) * S.perPage, S.page * S.perPage);
  const conds = screen ? A.filter(c => R!.run!.conditions.some(s => s.id === c.id)) : [];
  if (R && !ctx.running && S.sort.some(x => !inTable(x.k))) S.sort = S.sort.filter(x => inTable(x.k));
  const shownSort = S.sort.length ? S.sort : DEFAULT_SORT;
  const th = (key: string, label: string, cls = '', title = '', chip = '') => {
    // T9: ▼ or ▲ after the label (with its rank when two keys or more sort), nothing on an unsorted header
    const mk = sortMark(shownSort, key), sortAttr = !mk ? 'none' : mk.includes('▲') ? 'ascending' : 'descending';
    const ar = `<span class="ar" aria-hidden="true">${mk}</span>`;
    // EXEC-SCREENER-V21: an indicator header is [name: sort] [parameters chip: edit] [arrow: sort] (reference 1102-1343)
    /* user 2026-11-08 (option 2 of the header options): a condition's header on two lines, centred both ways: its colour
       and name (sorts), then its rule in grey and its parameters chip; the column as wide as its values need */
    if (cls === 'cond2') { const [l1, l2] = label.split('\u0001'); return `<th class="cond2" data-hcond="${esc(key.slice(2))}" aria-sort="${sortAttr}"><div class="hs2"><button data-sort="${esc(key)}" title="${esc(title || 'Sort')}">${l1}${ar}</button>${l2 || chip ? `<span class="hs2b">${l2 ? `<span class="hr">${l2}</span>` : ''}${chip}</span>` : ''}</div></th>` }
    if (chip) return `<th class="${cls} hsplit" aria-sort="${sortAttr}"><div class="hs"><button data-sort="${esc(key)}" title="${esc(title || 'Sort')}">${label}</button>${chip}<button class="hs-ar" data-sort="${esc(key)}" title="Sort" aria-label="Sort">${ar}</button></div></th>`;
    return `<th class="${cls}" aria-sort="${sortAttr}"><button data-sort="${esc(key)}" title="${esc(title || 'Sort')}">${label}${ar}</button></th>`;
  };
  const xdefs = R && rowsShown(R) ? extraDefs() : [];
  const m = R?.rows.filter(r => r.status === 'match') || [], near = R?.rows.filter(r => r.status === 'near') || [];
  const allSel = pr.length > 0 && pr.every(r => S.sel.has(r.ticker));
  const lg = R?.def?.logic ?? S.logic;                        // the logic of the definition the table answers
  const logicTxt = lg === 'all' ? 'all' : lg === 'any' ? 'any' : 'at least ' + (R?.run?.need ?? S.atLeast);
  const watchOk = ctx.watch != null;
  // a disabled star or bulk button says why: the watchlist is loading, or it could not be loaded (and how to fix)
  // MC22 a (the user 2026-12-15: "Teks terlihat"): the reasons of the disabled bulk buttons as visible text after them
  const watchWhy = watchOk ? '' : ctx.watchError ? `Watchlist unavailable: ${ctx.watchError}` : 'Loading your watchlist…';
  const watchNo = watchOk ? '' : 'disabled aria-describedby="bulkWhy"';
  const bulkWhy = `<span class="note bulk-why" id="bulkWhy">${esc([watchWhy, T.sendPhase].filter(Boolean).join(' · '))}</span>`;
  $('bulk').innerHTML = S.sel.size ? `<div class="bulk"><strong>${S.sel.size} selected</strong><span class="sp"></span><button class="btn sm" data-act="watchsel" ${watchNo}>${ico(IC.plus, 's')}Add to Watchlist</button><button class="btn sm" data-act="send" disabled aria-describedby="bulkWhy">${ico(IC.send, 's')}Send to Backtest</button><button class="btn sm" data-act="csvsel">${ico(IC.dl, 's')}Export CSV</button><button class="btn sm" data-act="clearsel">Clear selection</button>${bulkWhy}</div>` : '';
  const busy = ctx.running ? `<span class="sbox">${spin(ctx.preparing ? T.preparingShort : T.running)}</span>` : '';
  const out = ctx.stale && R ? `<span class="pill t-warning" title="The screen changed since this result. Press Screen now to update the table.">${T.outOfDate}</span>` : '';
  const warns = (R?.run?.warnings || []).filter(w => w.code !== 'NO_PRUNING_FOR_ANY').map(w => `<span class="pill t-warning" title="${esc(w.message)}">${esc(w.code === 'PRICE_BREAKS_IN_RESULT' ? 'Price breaks shown' : w.code === 'FLOW_LAGGED' ? 'Flow lags price' : w.code)}</span>`).join('');
  const metaL = !R ? `<strong>…</strong><small class="muted">${ctx.runError ? '' : T.loadingResults}</small>${busy}`
    : `<strong>${screen ? `${nf(m.length)} match${m.length === 1 ? '' : 'es'}` : `${nf(R.eligible)} instruments`}</strong><small class="muted">${screen ? `meet ${logicTxt} of ${conds.length} condition${conds.length > 1 ? 's' : ''} · ${nf(R.eligible)} in universe` : 'in the universe · pick a preset to screen them'}${S.q ? ` · filtered by “${esc(S.q)}”` : ''}</small>
      ${screen ? `<span class="stats"><span>Near misses <b>${nf(near.length)}</b></span></span>` : ''}${out}${warns}${busy}${rows.length ? sortLine() : ''}`;
  const nx = chosenColumns().length, showSector = shownLocal().includes('local:sector'), showCap = shownLocal().includes('local:cap');
  const colBtn = `<button type="button" class="btn sm colbtn" data-act="cols" aria-haspopup="dialog" aria-controls="colPop" aria-expanded="${!$('colPop').hidden}"><span class="colbtn-ic" aria-hidden="true">${ico(IC.cols, 's')}<i>+</i></span>Add column${nx ? ` <span class="count">${nx}</span>` : ''}</button>`;
  const nmInfo = `<button type="button" class="nm-info" aria-label="What are near misses?" aria-describedby="nmTip"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${IC.info}</svg></button>`;
  const metaR = `${colBtn}${screen ? `<label><span class="sw"><input type="checkbox" id="nearT" ${S.nearMiss ? 'checked' : ''}><span></span></span>Near misses</label>${nmInfo}` : ''}${S.preview ? '' : `<button class="btn sm" data-act="pvopen">${ico(IC.eye, 's')}Show preview</button>`}`;
  let body: string;
  /* a note above the rows (the worker being prepared, EXEC-MULTI-TIMEFRAME F4; a run that failed while older rows stay)
     shares a box with the table (.res-body): on a wide screen every child of #resPane takes the same grid cell, so a note
     beside the table was drawn under it and never seen */
  const resNote = !rows.length ? '' : ctx.preparing ? `<div class="note" role="status" style="padding:8px 16px">${T.preparing}. ${T.preparingNote}</div>` : ctx.runError ? `<div class="note down" role="alert" style="padding:8px 16px">${esc(ctx.runError)} <button class="link" data-act="retry">${T.retry}</button></div>` : '';
  // EXEC-MULTI-TIMEFRAME F4: the worker is being prepared and the run is sent again by itself: a status, not an alert
  if (ctx.preparing && (!R || !rows.length)) body = `<div class="empty prep">${spin(T.preparing)}<span class="prep-note">${T.preparingNote}</span></div>`;
  else if (ctx.runError && (!R || !rows.length)) body = `<div class="empty" role="alert"><strong>The screen could not run</strong>${esc(ctx.runError)}<div class="acts"><button class="btn sm" data-act="retry">${ico(IC.reset, 's')}${T.retry}</button></div></div>`;
  else if (!R) body = `<div class="empty">${spin(T.loadingResults)}</div>`;
  else if (rows.length) body = `${resNote ? `<div class="res-body">${resNote}` : ''}<div class="tbl-wrap"><table class="res"><thead><tr><th class="l" style="width:34px"><span><input type="checkbox" id="selAll" ${allSel ? 'checked' : ''} aria-label="Select visible rows"></span></th><th class="l" style="width:54px"><span>Watch</span></th>${th('sym', 'Symbol', 'l')}<th class="l"><span>Company</span></th>${showSector ? '<th class="l"><span>Sector</span></th>' : ''}${th('last', 'Last')}${th('d1', '1D')}${th('adv', 'Avg value', '', 'Average daily traded value over 20 sessions, in billions of rupiah (Rp B)')}${showCap ? th('cap', localHeader('local:cap'), '', 'Market cap at the evaluation date: close × shares outstanding (T = trillion, B = billion rupiah)') : ''}${conds.length ? th('match', 'Met', '', 'Conditions met') : ''}${conds.map(c => {
      const e = entryOf(c), pv = shortPv(e, c), cus = e && isCustom(e, c) ? 'cus' : '';
      // a card with parameters (not a My metric, whose parameters are its own) gets the editor chip, only when the page
      // has this same condition (pageCardOf: same id, entry and form; a preset reuses ids, QA M1)
      // every indicator with parameters, a flow one too (its lists, dates and broker codes have fields in the box; user
      // 2026-11-08: "Klik 5 maka harusnya yang nongol adalah seperti versi simple moving average")
      const ed = !!(e && e.params.length && pageCardOf(c)), lb = pv || (ed ? shownParams(e!, c.params, cardReads(e, c)).map(p => String(c.params[p.key])).join('/') : '');   // EXEC-FL-SD-REF: the fields the card shows
      const chip = ed ? `<button type="button" class="pvchip ${cus}" data-pedit="${esc(c.id)}" aria-haspopup="dialog" aria-expanded="false" aria-label="Change parameters: ${esc(paramSummary(e!, c.params))}"><span class="pv ${cus}">${esc(lb)}</span></button>` : '';
      const sp = shortParts(e, c), ctf = screenedTf(c);
      // EXEC-MULTI-TIMEFRAME F4: a column on an intraday timeframe names it beside the indicator
      const tfTag = ctf === 'daily' ? '' : ` <span class="tfh" title="Read on ${esc(tfName(ctf))} bars">${esc(tfName(ctf))}</span>`;
      return th('c:' + c.id, `<i class="cdot" style="background:${colorOf(c)}"></i>${esc(sp.base)}${tfTag}\u0001${esc(sp.rule)}${!ed && pv ? ` <span class="pv ${cus}">${esc(pv)}</span>` : ''}`, 'cond2', `${sideOf(e) ? sideOf(e)!.title + '\n' : ''}${condText(e, c, screenedTf(c))} · ${e?.params.length ? (isCustom(e, c) ? 'custom parameters: ' : 'default parameters: ') + paramSummary(e, c.params) : 'fixed definition'}`, chip);
    }).join('')}${xdefs.map(d => extraTh(d, th)).join('')}</tr></thead>
      <tbody>${pr.map(r => {
        const w = ctx.watch?.has(r.ticker) ?? false, nearRow = r.status === 'near';
        return `<tr data-tk="${esc(r.ticker)}" tabindex="0" class="${nearRow ? 'near' : ''} ${S.pick === r.ticker && S.preview ? 'on' : ''}${r.stale ? ' stale' : ''}" aria-selected="${S.pick === r.ticker && S.preview}"><td class="l"><input type="checkbox" data-sel="${esc(r.ticker)}" ${S.sel.has(r.ticker) ? 'checked' : ''} aria-label="Select ${esc(r.ticker)}"></td><td class="l"><button class="watch-dot ${w ? 'on' : ''}" data-watch="${esc(r.ticker)}" ${watchOk ? `title="${w ? `In Watchlist — ${tap('click', 'tap')} to remove` : 'Add to Watchlist'}"` : watchNo} aria-label="${w ? 'Remove ' + esc(r.ticker) + ' from' : 'Add ' + esc(r.ticker) + ' to'} Watchlist" aria-pressed="${w}">${ico(w ? IC.check : IC.plus, 's')}</button></td>
          ${symbolTd(r, conds.length)}<td class="l co" title="${esc(r.name || '')}">${esc(r.name || '')}</td>${showSector ? `<td class="l">${sectorTag(r.sector)}</td>` : ''}${lastTd(r)}${d1Td(r)}<td title="Rp ${r.adv20_idr == null ? '—' : nf(r.adv20_idr / 1e9, 1) + ' billion'} a session (20-session average)">${r.adv20_idr == null ? '—' : nf(r.adv20_idr / 1e9, 1) + 'B'}</td>${showCap ? `<td title="${r.market_cap == null ? 'No market cap for this stock' : `Market cap ${capText(r.market_cap)}`}">${capText(r.market_cap)}</td>` : ''}
          ${conds.length ? `<td><span class="dots">${conds.map(c => `<i class="${cellOf(r, c.id)?.status === 'pass' ? 'y' : ''}" style="--c:${colorOf(c)}"></i>`).join('')}</span> <b style="margin-left:4px">${r.met}/${conds.length}</b></td>` : ''}${conds.map(c => cellHtml(r, c)).join('')}${xdefs.map(d => extraTd(r, d)).join('')}</tr>`;
      }).join('')}</tbody></table></div>${resNote ? '</div>' : ''}
    <div class="tbl-foot"><span>Showing ${nf((S.page - 1) * S.perPage + 1)}–${nf(Math.min(S.page * S.perPage, rows.length))} of ${nf(rows.length)}</span><div class="acts"><label style="display:flex;align-items:center;gap:6px">Rows per page<select class="sel" id="perPage">${[10, 25, 50, 100].map(n => `<option value="${n}" ${n === S.perPage ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button class="iconbtn sm" data-pg="-1" ${S.page === 1 ? 'disabled' : ''} title="Previous page" aria-label="Previous page">${ico(IC.left, 's')}</button><span>${S.page} / ${pages}</span><button class="iconbtn sm" data-pg="1" ${S.page === pages ? 'disabled' : ''} title="Next page" aria-label="Next page">${ico(IC.right, 's')}</button></div></div>`;
  else if (S.q) body = `<div class="empty"><strong>No stock matches “${esc(S.q)}”</strong>The search only looks inside the current results.<div class="acts"><button class="btn sm" data-act="tqclear2">Clear search</button></div></div>`;
  else if (screen) body = `<div class="empty"><strong>No stock meets ${conds.length === 1 ? 'the condition' : lg === 'all' ? `all ${conds.length} conditions` : `${logicTxt} of ${conds.length} conditions`}</strong>Loosen a threshold, switch the match to Any / At least, or show near misses.<div class="acts"><button class="btn sm" data-act="near">Show near misses (${nf(near.length)})</button>${conds.length > 1 ? `<button class="btn sm" data-act="any">Match at least ${Math.max(1, conds.length - 1)}</button>` : ''}</div></div>`;
  else body = `<div class="empty"><strong>The universe is empty</strong>Every listing is filtered out. Loosen a filter or reset the universe.<div class="acts"><button class="btn sm" data-act="resetU2">Reset universe</button></div></div>`;
  // the table keeps its scroll position across a re-render (values arriving, a sort, an extra column)
  const ow = $('resPane').querySelector('.tbl-wrap') as HTMLElement | null, sx = ow?.scrollLeft ?? 0, sy = ok === lastOrder ? ow?.scrollTop ?? 0 : 0; lastOrder = ok;
  keepField($('resTools'), () => { $('resTools').innerHTML = metaR });   // keep-field.ts, ERRORS M373
  $('resMeta').innerHTML = metaL; keepField($('resPane'), () => { $('resPane').innerHTML = body }); $('tqClear').hidden = !S.q;
  // the table's scroll is put back only when it was scrolled: writing a scroll offset lays the new table out at once, and
  // at 0 (the boot, most redraws) that layout was half of a long task (ERRORS M364)
  const nw = $('resPane').querySelector('.tbl-wrap') as HTMLElement | null; if (nw && (sx || sy)) { nw.scrollLeft = sx; nw.scrollTop = sy }
  $('preview').hidden = !S.preview; document.body.classList.toggle('has-pv', S.preview); sizePreview();
  const tbl = $('resPane').querySelector('table.res') as HTMLTableElement | null; if (tbl) applyTable(tbl);
  layoutHooks.afterResults();
}
/** a row's Symbol cell: the issuer logo (its monogram where there is none; logos.ts, the user 2026-12-06), the ticker,
    the row's remarks badge on the ticker's top-right corner and a near miss's dot; `n` is the number of conditions */
export function symbolTd(r: Row, n: number): string {
  const near = r.status === 'near';
  return `<td class="l">${logo(r.ticker)}<span class="sym">${esc(r.ticker)}</span>${r.remarks.length ? `<span class="rmark" role="img" tabindex="0" aria-label="${esc(rowRemarkLabel(r.remarks))}" title="${esc(rowRemarkTitle(r.remarks))}">${ico(IC.warn, 's')}</span>` : ''}${near ? `<span class="neard" role="img" aria-label="Near miss" title="Near miss: ${r.met} of ${n} conditions met"></span>` : ''}</td>`;
}
/** the 1-day change, marked when the stock's last session is the ex-date of an unadjusted corporate action (the move
    is distorted; texts.ts chg1dBreakText) */
/** the date the rows are of: the run's evaluation date, else the catalog's */
const rowsDate = () => ctx.R?.run?.data.evaluation_date ?? evalDate();
/** a stale row's value (Last, 1D) says the date it is of, in its title and to a screen reader (QA M4) */
const staleNote = (r: Row, what: 'close' | 'change') => r.stale ? staleValueText(what, r.last_bar_date, rowsDate()) : null;
function d1Td(r: Row): string {
  const why = chg1dBreakText(r.remarks, r.last_bar_date), old = staleNote(r, 'change');
  const title = [old, why].filter(Boolean).join('\n');
  return `<td class="${cls(r.chg_1d_pct)}"${title ? ` title="${esc(title)}"` : ''}>${pct(r.chg_1d_pct)}${why ? ` <i class="rmk" aria-label="Distorted value">${ico(IC.warn, 's')}</i>` : ''}${old ? `<span class="vh">, ${esc(old)}</span>` : ''}</td>`;
}
function lastTd(r: Row): string {
  const old = staleNote(r, 'close');
  return `<td${old ? ` title="${esc(old)}"` : ''}>${price(r.last)}${old ? `<span class="vh">, ${esc(old)}</span>` : ''}</td>`;
}
/** whether the table holds rows (extra columns are shown beside a table only) */
const rowsShown = (R: NonNullable<typeof ctx.R>) => R.rows.length > 0;
/** the detail panel runs from its top edge to the bottom of the window (the prototype). It reads the layout, so it
    runs once per frame after the frame's DOM writes, never as a forced layout inside a render (6c.9 long tasks). */
let sizeFrame = 0;
export function sizePreview() {
  if (!sizeFrame) sizeFrame = requestAnimationFrame(() => { sizeFrame = 0; sizeNow() });
}
function sizeNow() {
  const el = $('preview');
  if (el.hidden || innerWidth <= 900) { el.style.height = ''; return }
  const top = Math.max(16, el.getBoundingClientRect().top);
  el.style.height = Math.max(320, innerHeight - top - 16) + 'px';
}

/** add or remove tickers in the server watchlist (P12 a): shown at once, put back when the server refuses */
export async function toggleWatch(list: string[], addOnly = false) {
  const W = ctx.watch; if (!W || !list.length) return;
  const add = addOnly || !W.has(list[0]);
  const changed = list.filter(k => W.has(k) !== add);
  changed.forEach(k => add ? W.add(k) : W.delete(k)); renderResults();
  try {
    await Promise.all(changed.map(k => ctx.api.watch(k, add)));
    toast(list.length > 1 ? `${list.length} stocks added to Watchlist` : `${list[0]} ${add ? 'added to' : 'removed from'} Watchlist`);
  } catch (e) {
    changed.forEach(k => add ? W.delete(k) : W.add(k)); renderResults();
    toast(e instanceof ApiFailure ? e.message : 'The watchlist could not be changed.');
  }
}

/** CSV of the visible rows (or the selected ones) in the current sort (report 9.6) */
export function exportCsv(onlySel = false) {
  const R = ctx.R; if (!R) { toast('Nothing to export yet'); return }
  const all = visibleRows(), rows = onlySel ? sortRows(R.rows.filter(r => S.sel.has(r.ticker)), S.sort) : all;
  if (!rows.length) { toast('Nothing to export yet'); return }
  const conds = R.run?.mode === 'screen' ? screenedCards().filter(c => R.run!.conditions.some(s => s.id === c.id)).map(c => ({ id:c.id, text:condText(entryOf(c), c, screenedTf(c)) })) : [];
  // the file describes its rows: an out-of-date table is named after the screen it answers (its date and versions are
  // the run's already, csv.ts metaOf); a table that answers the page takes the page's name, renamed or not (QA M2)
  const name = ctx.stale ? R.name ?? S.name : S.name;
  const meta = metaOf(name, R.run, { evaluation_date:evalDate(), published_at:ctx.catalog?.data.published_at ?? null, versions:ctx.catalog?.versions ?? null });
  download(`${slug(name)}-${meta.evaluation_date || 'undated'}.csv`, csvText(rows, conds, meta));
  toast(`${rows.length} rows exported`);
}
export function download(name: string, text: string, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* user 2026-11-08 (option 7 of the header menu): a right click on a condition's header opens a small toolbar under it:
   sort up, sort down, change its parameters (the chip's own editor), turn it off (its card stays), remove it (Undo in
   the toast). The table follows at Screen now, as every edit. */
let hbar: HTMLElement | null = null, hbarAt = 0;
export function closeHeaderBar() { hbar?.remove(); hbar = null }
export function openHeaderBar(th: HTMLElement, x: number) {
  closeHeaderBar();
  const id = th.dataset.hcond!, c = S.cards.find(k => k.id === id), chip = th.querySelector<HTMLElement>('[data-pedit]');
  hbar = document.createElement('div'); hbar.className = 'hbar'; hbar.setAttribute('role', 'toolbar'); hbar.setAttribute('aria-label', 'Column');
  hbar.innerHTML = `<button type="button" data-hb="asc" title="Sort ascending" aria-label="Sort ascending">${ico(IC.up, 's')}</button><button type="button" data-hb="desc" title="Sort descending" aria-label="Sort descending">${ico(IC.down, 's')}</button>`
    + `<button type="button" data-hb="edit" title="Change parameters" aria-label="Change parameters"${chip ? '' : ' disabled'}>✎</button>`
    + `<button type="button" data-hb="off" title="${c?.on === false ? 'Turn the condition on' : 'Turn the condition off (its card stays)'}"${c ? '' : ' disabled'}>${c?.on === false ? 'On' : 'Off'}</button>`
    + `<button type="button" class="del" data-hb="remove" title="Remove the condition"${c ? '' : ' disabled'}>${ico(IC.x, 's')} Remove</button>`;
  document.body.appendChild(hbar); hbarAt = performance.now();
  const r = th.getBoundingClientRect(), w = hbar.offsetWidth;
  hbar.style.left = `${Math.round(Math.min(Math.max(8, x - w / 2), innerWidth - w - 8))}px`; hbar.style.top = `${Math.round(r.bottom + 4)}px`;
  hbar.addEventListener('click', ev => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-hb]'); if (!b || (b as HTMLButtonElement).disabled) return;
    const k = b.dataset.hb, key: SortKey = `c:${id}`;
    closeHeaderBar();
    if (k === 'asc' || k === 'desc') {   // the column's direction set; added to the order when it was not in it (T9: at most three)
      const dir: 1 | -1 = k === 'asc' ? 1 : -1, i = S.sort.findIndex(x => x.k === key);
      S.sort = i < 0 ? [...S.sort, { k:key, dir }].slice(-3) : S.sort.map((x, j) => (j === i ? { k:key, dir } : x)); renderResults(); return }
    if (k === 'edit') { document.querySelector<HTMLElement>(`#resPane th[data-hcond="${CSS.escape(id)}"] [data-pedit]`)?.click(); return }
    if (k === 'off' && c) { c.on = !c.on; ui.markDirty(); ui.refresh('conds'); toast(`${shortName(entryOf(c) ?? undefined, c)} turned ${c.on ? 'on' : 'off'}`); return }
    if (k === 'remove') { const d = document.createElement('button'); d.dataset.del = id; onBuilderClick(d) }
  });
  hbar.querySelector<HTMLElement>('button')?.focus();
}
if (typeof document !== 'undefined') {
  document.addEventListener('contextmenu', e => {
    const th = (e.target as HTMLElement).closest<HTMLElement>('#resPane th[data-hcond]'); if (!th) return;
    e.preventDefault(); openHeaderBar(th, e.clientX);
  });
  document.addEventListener('pointerdown', e => { if (hbar && !hbar.contains(e.target as Node)) closeHeaderBar() }, true);
  document.addEventListener('keydown', e => { if (hbar && e.key === 'Escape') closeHeaderBar() });
  // a scroll moves the header away: the bar closes (not the scroll the opening click itself may cause)
  document.addEventListener('scroll', e => { if (hbar && !hbar.contains(e.target as Node) && performance.now() - hbarAt > 400) closeHeaderBar() }, true);
}
export function onResultsClick(e: Event) {
  const t = e.target as HTMLElement;
  const s = t.closest('[data-sort]') as HTMLElement | null;
  if (s) { const k = s.dataset.sort!; S.sort = sortClick(S.sort, k, k === 'sym'); renderResults(); return }
  if (t.matches('input,select,label,.sw,.sw *')) return;
  const pg = t.closest('[data-pg]') as HTMLElement | null;
  if (pg) { S.page += +pg.dataset.pg!; renderResults(); $('cardR').scrollIntoView({ block:'nearest' }); return }
  const a = t.closest('[data-act]') as HTMLElement | null;
  if (a) {
    switch (a.dataset.act) {
      case 'watchsel': toggleWatch([...S.sel], true); return;
      case 'csvsel': exportCsv(true); return;
      case 'clearsel': S.sel.clear(); renderResults(); return;
      case 'near': S.nearMiss = true; renderResults(); return;
      case 'any': S.logic = 'at_least'; S.atLeast = Math.max(1, activeCards().length - 1); ui.markDirty(); ui.refresh('conds'); return;
      case 'pvopen': ui.togglePreview(true); return;
      case 'clearsort': S.sort = []; renderResults(); return;
      case 'tqclear2': S.q = ''; ($('tq') as HTMLInputElement).value = ''; renderResults(); return;
      case 'resetU2': S.universe = freshUniverse(); ui.markDirty(); ui.refresh('universe'); return;
      case 'retry': ui.schedule(true); return;
    }
  }
  const w = t.closest('[data-watch]') as HTMLElement | null;
  if (w) { toggleWatch([w.dataset.watch!]); return }
  const tr = t.closest('tr[data-tk]') as HTMLElement | null;
  if (tr) ui.pickStock(tr.dataset.tk!);
}
export function onResultsChange(e: Event) {
  const t = e.target as HTMLInputElement;
  if (t.id === 'nearT') { S.nearMiss = t.checked; renderResults(); return }
  if (t.id === 'perPage') { S.perPage = +t.value; S.page = 1; renderResults(); return }
  if (t.dataset.sel) { const k = t.dataset.sel; t.checked ? S.sel.add(k) : S.sel.delete(k); renderResults(); return }
  if (t.id === 'selAll') { visibleRows().slice((S.page - 1) * S.perPage, S.page * S.perPage).forEach(r => t.checked ? S.sel.add(r.ticker) : S.sel.delete(r.ticker)); renderResults() }
}
export function onResultsKey(e: KeyboardEvent) {
  const tr = (e.target as HTMLElement).closest?.('tr[data-tk]') as HTMLElement | null;
  if (!tr || e.target !== tr) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ui.pickStock(tr.dataset.tk!) }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ((e.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling) as HTMLElement | null)?.focus() }
}
