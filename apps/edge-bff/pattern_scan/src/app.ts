/* EXEC-CHART-PATTERNS F3: the Pattern Scan page (mockup v8, locked by the user "Ok locked"; the user's go 2026-12-17: "Gas
   both."). The market is screened on demand for the chart patterns of the EDGE engine on the timeframes the viewer turns
   on beside the Screen button (15m, 1h, 4h, 1D, all four by default since PS-R14; Alt+S), with the detection profile of the settings
   (Strict or Loose); the pattern-worker finds them, edge-bff stores and relays them (src/api.ts) and this page draws,
   filters and sorts them: the filters only hide what the screen found, no score anywhere (the only quality mark is
   Textbook, CP50).
   The page opens with the stored results of its default timeframes (CP56: the scheduled scans' at 11:00, 15:00 and 20:30 WIB, or
   an earlier screen's, kept by edge-bff) and nothing else: a screen runs only on the Screen button or Alt+S (PS-R12, the
   user 2026-12-18: "visiting the pattern scan page harusnya tidak membangunkan worker. hanya melakukan klik screen now (1)
   yang akan membangunkan dan menjalankan screen"); it answers from the stored results while they are of the newest data,
   else scans (the progress shows in the Screen button). Stored results older than the newest data stay with their own date
   (the price pill's "Last screen") and the Screen button is marked ready; with none stored the page says to press Screen.
   Mockup v9 (the user 2026-12-18: "Go bangun semuanya"): a row clicked (or Enter on it) brings the chart into view when the
   page has scrolled past it (PS-R6); Alt+R anywhere resets the chart's view (PS-R4); the Candles switch draws the chosen
   pattern on another timeframe's candles (PS-R5); a count of the heatmap filters the table (PS-R9).
   The user 2026-12-18: 15m shows when the page opens (PS-R14: "pattern 15 menit belum ada ya. By default. Harus dipencet
   screener dulu baru nongol", then "yes"); a filter keeps the page where it is (PS-B1: "Ketika klik 1 heatmap maka auto
   scroll up").
   The layout since 2026-12-26 (EXEC CP238 to CP241, mockup_layout_v3.html; the user: "user itu harus scroll down enough ke table.
   Kemudian dia harus lihat lagi chartnya ke atas bolak-balik"): the chart over the heatmap at the left, the table at the right over
   the whole height, all on one screen; the filters of both in the table's head; the borders between the panels dragged (split.ts).
   CP76 (the user 2026-12-18: "Diubah: halaman tetap memindai timeframe yang tersedia, lalu menulis bahwa 15m sedang tidak
   ada"): a timeframe chosen that the publication does not serve (400 TIMEFRAME_UNAVAILABLE) is left out of the screen and
   the others are screened (api.ts runServedScan); the heatmap's note says which one is not available, its toggle beside
   Screen carries the same words in its title, and the next screen asks it again. */
import { openExpandWindow } from '../../shared/expand-window.ts';
import { makeAhead } from './ahead.ts';
import { cachedBars, PatternScanError, runServedScan, unservedOf } from './api.ts';
import { makeChart } from './chart.ts';
import { makeHeat } from './heatmap.ts';
import { headRow, watchHeadRow } from './headrow.ts';
import { logosArrived, wireLogos } from './logos.ts';
import { poleStore } from './poles.ts';
import { makeSplit } from './split.ts';
import { ALL_TYPES, andList, defaultFilters, DIRS, esc, FAMS, keyLab, LIQ, leftWords, listCols, match, NEAR, parseKey, dayLab, PATTERNS, PBY, pglyph, plural, PROFS, readRows, rowKey, scanLeft, wibTime, waiting, sectorsOf, STAGES, STG, STG_G, TFS, tfList, tfOrder, TGT, VOL, type Filters } from './model.ts';
import { makeTable } from './table.ts';
import { ownHead } from '../../shared/phone-own-head.ts';
import type { Bars, PatternScanApi, Profile, Result, Row, Shares, Tf } from './types.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function start(api: PatternScanApi, root: HTMLElement) {
  const bars = cachedBars(api), ahead = makeAhead(api), poles = poleStore();
  const S = {
    result: null as Result | null, rows: [] as Row[], F: defaultFilters() as Filters, sel: null as string | null,
    // PS-R14 (the user 2026-12-18): every timeframe by default, 15m with them (PS-R3 had 15m off)
    scope: new Set<Tf>(TFS.map(t => t.k)), profile: 'strict' as Profile, scanned: new Set<Tf>(), scannedProfile: 'strict' as Profile,
    busy: false, seq: 0, scanAt: null as Date | null, error: '' as string, chartFor: '' as string,
    /** PS-R12: no result stored when the page opened (`none`); the timeframes of the result shown that a Screen would bring
        up to the newest data (`stale`: older stored scans) */
    none: false, stale: new Set<Tf>(),
    /** PS-R5: the timeframe of the candles drawn under the chosen row (null: its own), kept while that row stays chosen */
    vtf: null as Tf | null, vtfFor: '' as string,
    /** CP76: the timeframes chosen that the publication did not serve at the last screen (left out; asked again on the next) */
    /** the profile the running screen reads (the segment may be moved meanwhile) */
    scanning: 'strict' as Profile,
    unserved: new Set<Tf>(),
  };

  /* ---------- the parts ---------- */
  const chart = makeChart({ host: $('cvw'), title: $('cT'), sub: $('cS'), open: $<HTMLButtonElement>('bOpen'), openT: $('bOpenT'), lg: $('lg'), ctf: $('cTf'), note: $('cnote'),
    ohlc: $('ohlc'), lv: $('lv'), mk: $('mk'), steps: $('steps'), msg: $('cMsg'), menu: $('ctx') }, { toast: m => toast(m) }, poles);
  const table = makeTable($('tw'), $<HTMLTableElement>('t'), $('tSort'), $('tS'), $('tF'), {
    // PS-R6: a row clicked, or Enter on it, brings the chart into view; the arrow keys keep the page where it is
    select: (r, how) => {
      S.sel = rowKey(r); const y = $('tw').getBoundingClientRect().top; drawChart(r); if (how !== 'key') { revealChart(); return }
      // the chart's card over the list (a phone) may take more or fewer lines of figures: the list stays where it was
      const d = $('tw').getBoundingClientRect().top - y; if (Math.abs(d) > 0.5) scrollBy({ top: d, behavior: 'instant' as ScrollBehavior });
    },
    sortChanged: () => {}, seen: rs => ahead.want(rs),
  }, { cols: listCols($('tw').clientWidth || 640), fill: true, brief: true });
  /* the columns the list's width holds, chosen again once a drag rests (CP239), and before a result is drawn: the list was drawn and
     measured once for the width the page had before its layout stood and again for the right one (110 ms of an opening) */
  const cols = () => { const w = $('tw').clientWidth; if (w) table.setCols(listCols(w)) };
  { let wait = 0; const pick = () => { clearTimeout(wait); if (document.documentElement.classList.contains('spl-drag')) wait = window.setTimeout(pick, 80); else cols() };
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(pick).observe($('tw')) }
  /* "All columns": the same rows with every column in EDGE's one window (UI_TABLES_LAYOUT L6); a row clicked there is drawn and the
     window closes, the arrow keys draw and stay */
  function openAll() {
    const w = openExpandWindow({ title: 'Patterns', cls: 'allc', width: 1320, height: 780, from: $('bAll'), onResize: () => every.refit() });
    w.body.innerHTML = '<div class="hint" hidden></div><div class="tw stk"><table></table></div><div class="ft"></div>';
    const q = <T extends HTMLElement>(s: string) => w.body.querySelector(s) as T, sub = w.head.querySelector('.xw-s') as HTMLElement;
    const every = makeTable(q('.tw'), q<HTMLTableElement>('table'), q('.hint'), sub, q('.ft'), {
      select: (r, how) => { S.sel = rowKey(r); table.mark(S.sel); table.reveal(S.sel); drawChart(r); if (how !== 'key') w.close() }, sortChanged: () => {}, seen: rs => ahead.want(rs) }, { fill: true });
    every.set(S.rows.filter(r => match(r, S.F)), S.sel); if (S.sel) every.reveal(S.sel);
  }
  /** PS-R6 (the user 2026-12-18: "Ketika kita mengklik jati, maka page automatically scroll ke atas"): the chart's card back in
      view, 12 px under the top, when the page has scrolled past its top (a glide; at once with reduced motion) */
  function revealChart() {
    const b = ($('cvw').closest('.pn') as HTMLElement).getBoundingClientRect();
    if (b.top < 0) scrollTo({ top: scrollY + b.top - 12, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  const heat = makeHeat($('mxw'), $<HTMLTableElement>('mx'), $('mSort'), $<HTMLButtonElement>('mxAll'), {
    pick(types, tf, cell) {
      if (!types) { S.F.tf = 'all'; S.F.pats = ALL_TYPES(); heat.state.cell = null }
      else { S.F.tf = tf || 'all'; S.F.pats = new Set(types); S.F.dir = 'all'; heat.state.cell = cell }
      all();
    },
    shape(types) {
      const two = new Set(types), same = S.F.pats.size === 2 && types.every(k => S.F.pats.has(k));
      S.F.pats = same ? ALL_TYPES() : two; all();
    },
    // CP239, CP240: the bar over every timeframe lists its types on all of them; a timeframe's head keeps the page to it
    every(types) {
      const same = S.F.tf === 'all' && S.F.dir === 'all' && S.F.pats.size === types.length && types.every(k => S.F.pats.has(k));
      S.F.pats = same ? ALL_TYPES() : new Set(types); S.F.tf = 'all'; S.F.dir = 'all'; all();
    },
    tf(t) { S.F.tf = S.F.tf === t ? 'all' : t; all() },
  });

  watchHeadRow($('mS').parentElement as HTMLElement);
  makeSplit($('wk'), $('lc'), $('splV'), $('splH'), (which, rests) => { if (which === 'v') table.hold(!rests); if (rests) heat.roomed(which === 'h') });
  /* the filters in the table's head on one line, in the first of these shapes that holds every word chosen: each from its least width,
     and only while it fits (a longer pattern or stage cut the last list's words, ERRORS M1429). What a shape needs is measured once
     for the words it holds; a resize only compares */
  const SHAPES_OF_BAR: [string, number][] = [['wide', 1010], ['', 800], ['snug', 800], ['nar', 610], ['two', 0]];
  let barFor = '', barNeeds: number[] = [];
  const barShape = (m: string) => {
    const row = $('tfl'), nar = m === 'nar' || m === 'two', c = `fw-k tfl${m ? ` ${m}` : ''}${m === 'two' ? ' nar' : ''}`; if (row.className !== c) row.className = c;
    if (nar !== !!$('fLiq').closest('#mLiq')) { if (nar) $('mLiq').appendChild($('fLiq')); else $('moreD').before($('fLiq')); $('mLiq').hidden = !nar }
  };
  function fitBar() {
    const row = $('tfl'), W = row.offsetWidth; if (!W) return;
    const words = [...row.querySelectorAll<HTMLElement>('.sel-b')].map(e => e.textContent).concat(['fTfS', 'fLiq'].map(id => ($(id) as HTMLSelectElement).selectedOptions[0]?.text ?? ''), String($('fReset').hidden)).join('|');
    if (words !== barFor) { barFor = words; row.style.width = 'max-content'; barNeeds = SHAPES_OF_BAR.map(([m]) => (m === 'two' ? 0 : (barShape(m), row.offsetWidth))); row.style.width = '' }
    barShape(SHAPES_OF_BAR[SHAPES_OF_BAR.findIndex(([, least], k) => W >= least && barNeeds[k] <= W)][0]);
    /* two lines: Reset never alone on the second (KR1): where it is the only one that did not fit, More goes down with it */
    const reset = $('fReset'); if (row.classList.contains('two') && !reset.hidden && reset.offsetTop > $('moreD').offsetTop + 4) row.classList.add('brk');
  }
  if (typeof ResizeObserver !== 'undefined') { let was = 0; new ResizeObserver(() => {
    const W = $('tfl').offsetWidth; if (!W || W === was) return; was = W;
    const c = $('tfl').className; fitBar(); if (S.result && $('tfl').className !== c) controls();
  }).observe($('tfl')) }

  /* ---------- controls ---------- */
  const seg = (id: string, items: [string, string][], cur: string, off?: (v: string) => string | null) => {
    $(id).innerHTML = items.map(([v, l]) => { const why = off?.(v) || null; return `<button type="button" data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}"${why ? ` disabled title="${esc(why)}"` : ''}>${esc(l)}</button>` }).join('');
  };
  const opts = (id: string, items: [string, string, ...unknown[]][], cur: string, lab: string, off?: (v: string) => boolean) => {
    const html = items.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}${off?.(v) ? ' disabled' : ''}>${esc(lab)}: ${esc(l)}</option>`).join('');
    if ($(id).innerHTML !== html) $(id).innerHTML = html;
  };
  function controls() {
    const F = S.F;
    seg('fTf', [['all', 'All'], ...TFS.map(t => [t.k, t.n] as [string, string])], F.tf, v => (v === 'all' || S.scanned.has(v as Tf) ? null
      : S.unserved.has(v as Tf) ? naWords(v as Tf) : `${v} was not in the last screen: turn it on beside Screen and screen again`));
    opts('fTfS', [['all', 'All'], ...TFS.map(t => [t.k, t.n] as [string, string])], F.tf, 'TF', v => v !== 'all' && !S.scanned.has(v as Tf));
    seg('fProf', PROFS, S.profile); seg('fDir', DIRS, F.dir);
    // the directions as the heatmap's arrows; their words beside them where the line has room
    $('fDir').querySelectorAll<HTMLButtonElement>('button').forEach((b, i) => { if (!i) return; const w = b.textContent as string; b.title = w; b.setAttribute('aria-label', w); b.innerHTML = `<span class="${i === 1 ? 'ar-u' : 'ar-d'}">${i === 1 ? '▲' : '▼'}</span><span class="wd">${esc(w)}</span>` });
    $('fStT').textContent = `Stage: ${STG.find(x => x[0] === F.st)?.[1]}`;
    opts('fLiq', LIQ, F.liq, 'Liquidity'); opts('fVol', VOL, F.vol, 'Volume'); opts('fNear', NEAR, F.near, 'To breakout'); opts('fTgt', TGT, F.tgt, 'To target');
    const secs = sectorsOf(S.rows); if (F.sec !== 'all' && !secs.includes(F.sec)) F.sec = 'all';
    opts('fSec', [['all', 'All'], ...secs.map(s => [s, s] as [string, string])], F.sec, 'Sector');
    const n = F.pats.size; $('fPatT').textContent = n === PATTERNS.length ? 'All patterns' : n === 1 ? PBY[[...F.pats][0]]?.n ?? '1 type' : `${n} of ${PATTERNS.length}`;
    if (!$('fPat').hidden) patMarks();
    document.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach(b => { const k = b.dataset.sc as Tf, on = S.scope.has(k), na = S.unserved.has(k) && on;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      // CP76: a timeframe the publication did not serve, marked as the page marks a timeframe it cannot use (a title saying
      // why); it stays chosen, so the next screen asks it again
      b.classList.toggle('na', na); if (na) b.title = naWords(k) + '. The next screen asks it again.'; else b.removeAttribute('title') });
    /* a filter says its choice in its own words, on the same border as the others (CP245, EDGE's design system: no page marks one with an
       ink border); those changed under More are counted, and Reset shows only when one differs from the page's own */
    { const d = defaultFilters(), of: [string, keyof Filters][] = [['fTfS', 'tf'], ['fStB', 'st'], ['fLiq', 'liq'], ['fSec', 'sec'], ['fVol', 'vol'], ['fNear', 'near'], ['fTgt', 'tgt']], chg = of.filter(([, k]) => F[k] !== d[k]), in2 = chg.filter(([id]) => $('fMore').contains($(id))).length, pats = n !== PATTERNS.length;
      $('fMoreT').textContent = in2 ? `More · ${in2}` : 'More'; $('fReset').hidden = !(chg.length || pats || F.dir !== d.dir || F.q);
      const liq = !!$('fLiq').closest('#mLiq'); fitBar(); if (liq !== !!$('fLiq').closest('#mLiq') && F.liq !== d.liq) { const n2 = in2 + (liq ? -1 : 1); $('fMoreT').textContent = n2 ? `More · ${n2}` : 'More' } }
    unservedNote();
    dirtyMark();
  }
  /** CP76: the chosen timeframes the publication does not serve are not a change a screen could bring */
  const wanted = () => [...S.scope].filter(t => !S.unserved.has(t));
  const dirty = () => !S.busy && !!S.result && (S.stale.size > 0 || S.profile !== S.scannedProfile || wanted().length !== S.scanned.size || wanted().some(t => !S.scanned.has(t)));
  /** CP76: "15m data is not available right now; screened 1h, 4h and 1D." */
  const naWords = (t: Tf) => { const read = tfOrder(S.scanned).filter(x => !S.unserved.has(x)); return `${t} data is not available right now${read.length ? `; the last screen read ${andList(read)}` : ''}` };
  function unservedNote() {
    const off = tfOrder(S.unserved).filter(t => S.scope.has(t)), n = $('mNote');
    /* a timeframe named as missing is not named as read as well: the patterns shown may hold an older screen of it (E4-5) */
    const read = tfOrder(S.scanned).filter(t => !off.includes(t));
    n.textContent = off.length && S.result ? `${andList(off)} data is not available right now${read.length ? `; screened ${andList(read)}` : ''}.` : '';
    n.hidden = !n.textContent;
  }
  /** the words of the table and the chart before a result shows: a screen running, none stored (PS-R12), the stored read */
  const waitWords = () => (S.busy && S.scanning === S.profile ? 'Screening the market for chart patterns…' : S.none ? `No screen of ${tfList(S.scope)} is stored yet. Press Screen to find the market's chart patterns.` : 'Loading the patterns…');
  const profName = (p: Profile) => (p === 'loose' ? 'Loose' : 'Strict');
  const dirtyMark = () => $('bScr').classList.toggle('ready', dirty());
  /* D6 (EXEC-REFINE-23DEC, the user 2026-12-23: "pindah ke atas tulisan select all dan only one"): Select all and Only one
     stand over the list and stay there while it scrolls (they were under its last pattern), first in the Tab order too */
  function patPop() {
    $('fPat').innerHTML = '<div class="pf"><button class="lnk" type="button" role="menuitem" data-all="1">Select all</button><button class="lnk" type="button" role="menuitem" data-all="0">Only one</button></div><div class="pl">'
      + FAMS.map(f => `<div class="grp">${esc(f)}</div>` + PATTERNS.filter(p => p.g === f).map(p => `<label class="ck" role="menuitemcheckbox"><input type="checkbox" data-pk="${p.k}">${pglyph(p)}${esc(p.n)}</label>`).join('')).join('') + '</div>';
    patMarks(); patRows();
  }
  /** the marks of the list as chosen, written in place: the list keeps its scroll and the control used keeps the focus */
  function patMarks() {
    $('fPat').querySelectorAll<HTMLInputElement>('input[data-pk]').forEach(e => { e.checked = S.F.pats.has(e.dataset.pk as string); e.parentElement?.setAttribute('aria-checked', String(e.checked)) });
  }
  /** UI_TABLES_LAYOUT T2: the list ends on the foot of a whole row (the sheet's max-height is the most it may take) */
  function patRows() {
    const l = $('fPat').querySelector<HTMLElement>('.pl'); if (!l) return;
    l.style.maxHeight = '';
    // and stays in the window, whose foot it passed (KS-04): the list scrolls instead
    const top = l.getBoundingClientRect().top, room = Math.max(120, Math.min(l.clientHeight, innerHeight - top - 14)); if (l.scrollHeight <= room + 1) return;
    let h = 0; for (const e of l.children) { const b = e.getBoundingClientRect().bottom - top + l.scrollTop; if (b > room + 0.5) break; h = b }
    if (h) l.style.maxHeight = h + 'px';
  }
  /** a panel under its button stays in the window, 8 px from its sides (a phone: it opened past the right edge) */
  const popIn = (e: HTMLElement) => { e.style.translate = ''; const q = e.getBoundingClientRect(), dx = q.left < 8 ? 8 - q.left : Math.max(8 - q.left, Math.min(0, innerWidth - 8 - q.right)); if (dx) e.style.translate = `${dx.toFixed(1)}px 0` };
  /** the stages in their groups, side by side: the whole group first, its stages under it with the mark they carry in the table (CP245, CP246) */
  function stgPop() {
    const item = (k: string, n: string, c = '') => { const on = S.F.st === k; return `<button class="si${c ? '' : ' all'}${on ? ' on' : ''}" type="button" role="menuitemradio" aria-checked="${on}" tabindex="-1" data-st="${k}">${c ? `<i class="qd ${c}"></i>` : ''}${esc(n)}</button>` };
    $('fSt').innerHTML = item('all', 'All stages') + `<div class="sgs">${STG_G.map(g => `<div class="sg" role="group" aria-label="${esc(g.n)}">${item(g.k, `All ${g.n.toLowerCase()}`)}${g.in.map(x => item(...x)).join('')}</div>`).join('')}</div>`;
  }
  /** the panels under the filters' buttons (the button's id is the panel's and a B) */
  const POPS: Record<string, (() => void) | null> = { fPat: patPop, fSt: stgPop, fMore: null };
  const popOpen = (id: string, open: boolean) => {
    const e = $(id); e.hidden = !open; $(id + 'B').setAttribute('aria-expanded', String(open)); if (!open) return;
    POPS[id]?.(); popIn(e); if (id === 'fSt') e.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
  };

  /* on a phone EDGE's bar draws the title and the date (EXEC-MOBILE-LOOK stage 5) */
  ownHead({ watch: document.querySelector<HTMLElement>('.head')!, about: () => document.querySelector<HTMLElement>('.head h1')!.title, pills: () => [$('pPrice')] });

  /* ---------- the header's facts (the price pill and its tooltip: the last screen's facts) ---------- */
  function pill() {
    const r = S.result, p = $('pPrice');
    if (!r) { p.hidden = true; return }
    const tfs = tfOrder(Object.keys(r.timeframes) as Tf[]), d1 = r.timeframes['1D'], newest = tfs.map(t => r.timeframes[t]!.as_of).sort().pop() || '';
    $('pPriceT').textContent = `Prices to ${dayLab(parseKey(d1?.as_of || newest).d)}`;
    const at = S.scanAt ? wibTime(S.scanAt) : '—';
    const facts = tfs.map(t => { const x = r.timeframes[t]!, sk = x.skipped.reduce((a, b) => a + b.count, 0); return `${t} bars to ${keyLab(x.as_of)}: ${x.scanned.toLocaleString('en-US')} of ${x.stocks.toLocaleString('en-US')} stocks scanned${sk ? ` (${sk} skipped: ${x.skipped.map(s => `${s.count} ${s.reason.replace(/_/g, ' ')}`).join(', ')})` : ''}` });
    p.title = `Last screen ${at} · ${tfList(tfs)} · profile ${r.profile === 'loose' ? 'Loose' : 'Strict'}. ${facts.join('; ')}. The filters only hide what this screen found.`;
    p.hidden = false;
  }

  /* ---------- drawing ---------- */
  /* the chosen row: its own lines at once (chart.message with the row), its drawing once its bars are read; PS-R5: under the
     Candles switch the bars of that timeframe too, and its own (the formation's length) */
  function drawChart(r: Row | null) {
    if (!r) { S.chartFor = ''; S.vtf = null; S.vtfFor = ''; chart.message(S.result ? 'No pattern matches these filters.' : S.error || waitWords(), undefined, undefined, !S.result && !!S.error); return }
    const k0 = rowKey(r); if (S.vtfFor !== k0) { S.vtf = null; S.vtfFor = k0 }
    const tf = S.vtf || r.tf, k = `${k0}|${tf}`; if (S.chartFor === k) return; S.chartFor = k;
    /* CP241: the candles kept since the scan, read before the click (ahead.ts), are drawn at once; the stock's whole history is read
       only when the person goes to the chart (whole, below), so browsing the list reads no file and spends no account limit */
    const since = [r.t_start, poles.get(k0)?.t ?? null].filter((x): x is string => !!x).sort()[0] ?? null;
    const near = tf === r.tf ? ahead.get(r, since) : null;
    short = null;
    const draw = (b: Bars) => { chart.show(r, b, tf); short = { k, r, tf } };
    if (!(near instanceof Promise) && near) return draw(near);
    chart.message(`Loading ${r.ticker}'s ${tf} bars…`, r, tf);
    if (near instanceof Promise) { void near.then(b => { if (S.chartFor === k) (b ? draw(b) : published(r, tf, k)) }); return }
    published(r, tf, k);
  }
  /** the row drawn on its kept candles whose whole history is not read yet */
  let short: { k: string; r: Row; tf: Tf } | null = null;
  function whole() {
    const x = short; if (!x || x.k !== S.chartFor) return; short = null;
    // a read that fails leaves the chart as it is: the candles its first view needs are there
    bars(x.r.ticker, x.tf, x.r.t_start).then(b => { if (S.chartFor === x.k) chart.more(x.r, b, x.tf) }, () => {});
  }
  for (const ev of ['pointermove', 'pointerdown', 'wheel', 'focusin']) $('cvw').addEventListener(ev, whole, { passive: true });
  /** the row on its stock's published files (CP70 B) */
  function published(r: Row, tf: Tf, k: string) {
    const own = bars(r.ticker, r.tf, r.t_start), view = tf === r.tf ? own : bars(r.ticker, tf, r.t_start);
    Promise.all([view, own.catch(() => null)]).then(([b, o]) => { if (S.chartFor === k) chart.show(r, b, tf, o || (tf === r.tf ? b : { ...b, t: [] })) },
      e => { if (S.chartFor === k) chart.message(e instanceof PatternScanError ? e.message : 'The bars could not be read. Try again in a minute.', r, tf) });
  }
  /** PS-R5: the Candles switch: the chosen row drawn on another timeframe's candles (its own again: the dot) */
  function candlesOf(tf: Tf) {
    const r = S.rows.find(x => rowKey(x) === S.sel); if (!r) return;
    S.vtf = tf === r.tf ? null : tf; S.vtfFor = rowKey(r); drawChart(r);
  }
  /* ---------- PS-B1: a filter keeps the page where it is ----------
     (the user 2026-12-18: "bug, Ketika klik 1 heatmap maka auto scroll up"). Measured: the table holds 5 to 12 rows by its
     count (UI_TABLES_LAYOUT T2), so a filter that leaves few rows made the page shorter (1440: 1,388 → 1,080 px) and the
     browser clamped the scroll to the shorter page: a heatmap count clicked with the heatmap's foot in view moved the page
     up 64 px (1152: 19 px). Now the control the person used stays where it was on the screen: the page keeps the height the
     scroll needs (a min-height on the page, given back as the person scrolls up or the page grows again) and a change of
     height above the control (the chart's card in the stacked layout) is made up by the scroll. A change no person started
     (a screen's result) keeps the scroll where it is. */
  let hit: Element | null = null, hitT = 0, held = 0;
  for (const k of ['click', 'keydown', 'change', 'input']) document.addEventListener(k, e => { hit = e.target as Element; clearTimeout(hitT); hitT = window.setTimeout(() => (hit = null)) }, true);
  /** the page's own height (document px): where its last part ends, whatever the min-height holds */
  const ownH = () => { const last = root.lastElementChild as HTMLElement | null; if (!last) return 0; const cs = getComputedStyle(root);
    return last.getBoundingClientRect().bottom + scrollY + parseFloat(getComputedStyle(last).marginBottom) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth) };
  /** the page at least `h` px tall (document px; border-box sizing), or its own height when that is enough */
  function holdTo(h: number) {
    if (h <= ownH() + 0.5) { if (held) { root.style.minHeight = ''; held = 0 } return }
    root.style.minHeight = (h - (root.getBoundingClientRect().top + scrollY)).toFixed(1) + 'px'; held = h;
  }
  // the held height given back as the person scrolls up (never below what the scroll needs), and at a new window size
  addEventListener('scroll', () => { if (held && scrollY + innerHeight < held - 0.5) holdTo(scrollY + innerHeight) }, { passive: true });
  addEventListener('resize', () => { if (held) holdTo(scrollY + innerHeight) });
  /** where the control just used (else the page) is now; the function returned puts it there again after a change */
  function keepPlace(): () => void {
    const y0 = scrollY, src = hit && root.contains(hit) && !hit.closest('#tw,#tF') ? hit : null, chain: [Element, number][] = [];
    // the control and its parents: one of them is still on the page after the change (a redrawn button's group, the heatmap)
    for (let e = src; e && e !== root; e = e.parentElement) chain.push([e, e.getBoundingClientRect().top]);
    return () => {
      const a = chain.find(([e]) => e.isConnected && e.getClientRects().length);
      const want = Math.max(0, a ? a[0].getBoundingClientRect().top + scrollY - a[1] : y0);
      holdTo(want + innerHeight);
      if (Math.abs(scrollY - want) > 0.5) scrollTo({ top: want, behavior: 'instant' as ScrollBehavior });
    };
  }
  function all(o: { keepScroll?: boolean } = {}) {
    const back = keepPlace();
    controls();
    const F = S.F;
    // the heatmap counts every timeframe, pattern and direction of the other filters
    const base = S.rows.filter(r => match(r, F, { noTf: true, noPat: true, noDir: true }));
    heat.state.tf = F.tf; heat.set(base, S.scanned, F.dir, F.pats, S.unserved);
    const stw = F.st === 'all' ? '' : `${STG.find(x => x[0] === F.st)![1].toLowerCase()} `;
    $('mS').textContent = S.result ? plural(base.length, `${stw}pattern`) : '';
    headRow($('mS').parentElement as HTMLElement);   // CP77: the heatmap's title row (its count's length varies)
    const shown = S.rows.filter(r => match(r, F));
    if (S.sel && !shown.some(r => rowKey(r) === S.sel)) S.sel = null;
    const empty = !S.result ? (S.error ? `${esc(S.error)}<br><button class="btn sm" type="button" data-again style="margin-top:12px">Try again</button>` : esc(waitWords()))
      : 'No pattern matches these filters. Widen the timeframe, pattern, stage or liquidity, or <button class="lnk" type="button" id="emptyR">reset the filters</button>.';
    table.set(shown, S.sel, { empty, keepScroll: o.keepScroll });
    if (!S.sel && shown.length) S.sel = rowKey(table.first() as Row);
    table.mark(S.sel);
    drawChart(shown.find(r => rowKey(r) === S.sel) || null);
    back();
  }

  /* ---------- the screen ---------- */
  let ranLast = false;                                         // what failed last, for Try again: the screen, or the read of the stored ones
  async function screen() {
    if (S.busy) return;
    if (!S.scope.size) { toast('Choose at least one timeframe to screen'); return }
    S.busy = true; const my = ++S.seq, tfs = tfOrder(S.scope), prof = S.scanning = S.profile;
    const btn = $('bScrT'); $('bScr').classList.remove('ready'); $('bScr').setAttribute('aria-busy', 'true');
    /* CP246: the share of each timeframe fills its button beside Screen, the words before them say how long it still takes, and the
       patterns of a timeframe show as soon as it is finished: the others go on */
    const seen: { t: number; by: Shares }[] = []; let ready: Tf[] = [], left: number | null = null;
    const prog = (p: number, by?: Shares) => {
      if (my !== S.seq) return;
      btn.innerHTML = `Screening <span class="pv">${Math.min(99, Math.round(p * 100))}%</span>`;
      if (!by) return;
      seen.push({ t: performance.now(), by }); left = scanLeft(seen) ?? left; { const then = tfOrder(waiting(by)); scanMarks(by, leftWords(left, then, tfs.filter(t => (by[t] ?? 0) < 1 && !then.includes(t)))) }
      const now = tfs.filter(t => (by[t] ?? 0) >= 1), more = now.filter(t => !ready.includes(t)), rest = tfs.filter(t => !now.includes(t));
      ready = now; if (more.length && rest.length) void part(more, rest);
    };
    const part = async (more: Tf[], rest: Tf[]) => {
      try {
        const kept = await api.stored(tfs, prof); if (!kept || my !== S.seq || !S.busy || S.profile !== prof) return;
        show(kept.result, tfs, prof, kept.stale, more); toast(`${andList(more)} ready, still screening ${andList(rest)}`);
      } catch { /* the whole result comes at the end */ }
    };
    prog(0); scanMarks({}, 'Starting…');
    if (!S.result) { S.error = ''; all() }   // the empty page says the screen runs
    try {
      const res = await runServedScan(api, tfs, prof, prog, () => my !== S.seq);
      if (!res || my !== S.seq) return;
      const first = !S.result, mine = S.profile === prof;
      // CP76: the timeframes left out are marked until a screen reads them again
      for (const t of tfs) if (res.missing.includes(t)) S.unserved.add(t); else S.unserved.delete(t);
      if (mine) show(res.result, tfs.filter(t => !res.missing.includes(t)), prof); else { controls(); toast(`${profName(prof)} screen done and stored`); return }
      if (res.missing.length) toast($('mNote').textContent || '');
      else if (!first) toast(`Screen done: ${tfList(S.scanned)}`);
    } catch (e) {
      const msg = e instanceof PatternScanError ? e.message : 'The screen could not be finished. Try again in a minute.';
      for (const t of unservedOf(e, tfs)) S.unserved.add(t);
      controls();
      if (!S.result) { S.error = msg; ranLast = true; all() }
      toast(msg);
    } finally {
      if (my === S.seq) { S.busy = false; scanMarks(null); btn.textContent = 'Screen'; $('bScr').removeAttribute('aria-busy'); dirtyMark() }
      root.setAttribute('aria-busy', 'false'); document.body.dataset.ready = '1';
    }
  }

  /** a result on the page: its rows, the timeframes it holds, and when its scans ended (CP56: a stored result's own time,
      the oldest of its timeframes; now when the worker gives none); `fresh`: while a screen runs, the timeframes this result brings new:
      the chart of a pattern of another one stays as the person left it, and so does the list's place (CP246) */
  function show(res: Result, tfs: Tf[], prof: Profile, stale: Tf[] = [], fresh: Tf[] | null = null) {
    S.result = res; S.none = false; S.stale = new Set(stale.filter(t => tfs.includes(t))); S.rows = readRows(res.patterns); S.scanned = new Set((Object.keys(res.timeframes) as Tf[]).filter(t => tfs.includes(t)));
    if (!S.scanned.size) S.scanned = new Set(tfs);
    const ends = Object.values(res.timeframes).map(x => x?.finished_at).filter((x): x is string => !!x).sort();
    S.scannedProfile = res.profile || prof; S.scanAt = ends.length ? new Date(ends[0]) : new Date(); S.error = '';
    if (S.F.tf !== 'all' && !S.scanned.has(S.F.tf)) S.F.tf = 'all';
    if (!fresh || !S.rows.some(x => rowKey(x) === S.sel && !fresh.includes(x.tf))) S.chartFor = '';
    ahead.reset(S.scannedProfile, Object.fromEntries(Object.entries(res.timeframes).map(([t, f]) => [t, f?.data_version]).filter(x => x[1]))); pill(); cols(); all({ keepScroll: !!fresh });
  }
  /** the timeframe buttons beside Screen while a screen runs (null: it ended) */
  function scanMarks(by: Shares | null, words = 'Screen') {
    $('scL').textContent = words;
    document.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach(b => { const v = by?.[b.dataset.sc as Tf]; b.classList.toggle('scn', v != null && v < 1); if (v != null) { b.style.setProperty('--p', String(v)); b.title = v < 1 ? `${Math.round(v * 100)}% of the stocks scanned` : 'Finished' } else if (b.style.getPropertyValue('--p')) { b.style.removeProperty('--p'); b.removeAttribute('title') } });
  }

  /* ---------- CP95 A (the user 2026-12-20): Strict | Loose over the matrix shows at once the stored screen of that profile (the
     matrix and the table); none stored, the page says to press Screen. The settings dialog keeps the fixed rules only ---------- */
  async function setProfile(v: Profile) {
    if (v === S.profile) return;
    /* while a screen runs it goes on as it is (its own sequence): the list shows the stored screen of the profile chosen, and the
       screen's answer shows only while its profile is still the one chosen (check round 2026-12-26, E4-2: the segment said Loose
       over Strict's patterns, during the screen and after it) */
    const was = S.scannedProfile; S.profile = v; controls();
    const my = S.busy ? S.seq : ++S.seq, tfs = tfOrder(S.scope), here = () => my === S.seq && S.profile === v;
    try {
      const kept = await api.stored(tfs, v);
      if (!here()) return;
      if (kept) show(kept.result, tfs, v, kept.stale);
      else { S.result = null; S.rows = []; S.none = true; S.chartFor = ''; all(); toast(`No ${profName(v)} screen is stored yet: press Screen${S.busy ? ' once this one is done' : ''}`) }
    } catch (e) {
      if (!here()) return;
      if (S.result) { S.profile = was; controls() }          // what the list shows is still the other profile's: the segment says so
      toast(e instanceof PatternScanError ? e.message : 'The stored screens could not be read. Try again in a minute.');
    }
  }
  const dlg = $('dlg');
  const dlgOpen = () => { dlg.hidden = false; $('dlgX').focus() };
  const dlgClose = () => { dlg.hidden = true; $('bSet').focus() };
  dlg.addEventListener('click', e => { if (e.target === dlg) dlgClose() });
  dlg.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); dlgClose(); return }
    if (e.key !== 'Tab') return;   // the focus stays inside the dialog
    const f = [...dlg.querySelectorAll<HTMLElement>('button:not([disabled])')], i = f.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus() } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus() }
  });

  /* ---------- events ---------- */
  document.addEventListener('click', e => {
    const b = (e.target as Element).closest('button') as HTMLButtonElement | null; if (!b || b.disabled) return;
    if (b.dataset.ctf) { candlesOf(b.dataset.ctf as Tf); return }
    const sp = b.parentElement?.classList.contains('seg') ? b.parentElement.id : '';
    if (b.dataset.sc) { const k = b.dataset.sc as Tf; if (S.scope.has(k)) S.scope.delete(k); else S.scope.add(k); controls(); return }
    if (sp === 'fProf') { void setProfile(b.dataset.v as Profile); return }
    if (sp && b.dataset.v) {
      const key = ({ fTf: 'tf', fDir: 'dir' } as Record<string, keyof Filters>)[sp]; if (!key) return;
      (S.F as any)[key] = b.dataset.v; if (key === 'tf' || key === 'dir') heat.clearCell(); all(); return;
    }
    switch (b.id) {
      case 'bScr': void screen(); return;
      case 'bSet': dlgOpen(); return;
      case 'dlgX': dlgClose(); return;
      case 'fReset': case 'emptyR': S.F = defaultFilters(); heat.clearCell(); ($('q') as HTMLInputElement).value = ''; all(); return;
      case 'fPatB': case 'fStB': case 'fMoreB': { const id = b.id.slice(0, -1); popOpen(id, $(id).hidden); return }
      case 'bAll': openAll(); return;
      case 'bOpen': { const r = chart.current(); if (r) api.nav('terminal', r.ticker); return }
    }
    if (b.dataset.st) { S.F.st = b.dataset.st; popOpen('fSt', false); $('fStB').focus({ preventScroll: true }); all(); return }
    if (b.dataset.all != null) { S.F.pats = b.dataset.all === '1' ? ALL_TYPES() : new Set([[...S.F.pats][0] ?? PATTERNS[0].k]); heat.clearCell(); all() }
  });
  document.addEventListener('change', e => {
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    if (t.matches('#fPat input[data-pk]')) { const k = (t as HTMLInputElement).dataset.pk as string; if ((t as HTMLInputElement).checked) S.F.pats.add(k); else if (S.F.pats.size > 1) S.F.pats.delete(k); else (t as HTMLInputElement).checked = true; heat.clearCell(); all(); return }
    const key = ({ fTfS: 'tf', fSec: 'sec', fNear: 'near', fTgt: 'tgt', fLiq: 'liq', fVol: 'vol' } as Record<string, keyof Filters>)[t.id];
    if (key) { (S.F as any)[key] = t.value; if (key === 'tf') heat.clearCell(); all() }
  });
  $('q').addEventListener('input', e => { S.F.q = (e.target as HTMLInputElement).value.trim(); all() });
  document.addEventListener('pointerdown', e => { const dd = (e.target as Element).closest('.dd'); for (const id in POPS) if (!$(id).hidden && !dd?.contains($(id))) popOpen(id, false) });
  document.addEventListener('keydown', e => {
    const id = Object.keys(POPS).find(k => !$(k).hidden);
    if (id && e.key === 'Escape') { popOpen(id, false); $(id + 'B').focus() }
    // the Stage menu by the arrows, as a list of the browser's own had them; Tab leaves it
    if (id === 'fSt') {
      if (e.key === 'Tab') popOpen(id, false);
      const all = [...$(id).querySelectorAll<HTMLElement>('[data-st]')], at = all.indexOf(document.activeElement as HTMLElement), to = ({ ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at < 0 ? -1 : at - 1, ArrowLeft: at < 0 ? -1 : at - 1, Home: 0, End: -1 } as Record<string, number>)[e.key];
      if (to !== undefined) { e.preventDefault(); all.at(to % all.length)!.focus({ preventScroll: true }) }
    }
    if (e.altKey && (e.code === 'KeyS' || e.key === 's' || e.key === 'S')) { e.preventDefault(); void screen() }
    // PS-R4: Alt+R anywhere on the page gives the chart its default view (the menu's "Reset chart view")
    if (e.altKey && (e.code === 'KeyR' || e.key === 'r' || e.key === 'R')) { e.preventDefault(); chart.resetView() }
  });

  /** a pattern another page asks this one to show (the AI Screener's rows, UD929): taken once, at the start or when it is put there. The list is narrowed to the stock on its timeframe, every
      stage and any liquidity, and the pattern's row is chosen */
  function handed() {
    let x: any = null; try { x = JSON.parse(sessionStorage.getItem('pscan.open') ?? 'null'); sessionStorage.removeItem('pscan.open') } catch { return }
    if (typeof x?.ticker !== 'string' || !(Date.now() - x.at < 60_000) || !S.result) return;
    const r = S.rows.find(y => y.ticker === x.ticker && y.tf === x.tf && y.type === x.type) ?? S.rows.find(y => y.ticker === x.ticker); if (!r) { toast(`${x.ticker} has no pattern in this screen`); return }
    S.F = { ...defaultFilters(), tf: r.tf, liq: 'all', st: 'all', q: x.ticker }; $<HTMLInputElement>('q').value = x.ticker; heat.clearCell(); S.sel = rowKey(r); all();
  }

  let tT = 0;
  function toast(m: string) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tT); tT = window.setTimeout(() => (t.hidden = true), 3200) }

  return {
    async boot() {
      wireLogos(api.logoSrc);
      api.logos().then(logosArrived).catch(() => {});
      controls(); all();
      /* CP56, PS-R12: the stored results, and no screen (a Screen wakes the pattern-worker; opening the page does not): older
         than the newest data, they show with their own date and the Screen button is marked ready; none stored, the page
         says to press Screen; a refused read says why */
      const read = async () => { const tfs = tfOrder(S.scope); try {
        const kept = await api.stored(tfs, S.profile);
        if (S.result || S.busy) { /* a screen pressed meanwhile answers */ } else if (kept) show(kept.result, tfs, S.profile, kept.stale); else { S.none = true; S.error = ''; all() }
      } catch (e) { if (!S.result && !S.busy) { ranLast = false; S.error = e instanceof PatternScanError ? e.message : 'The stored screens could not be read. Try again in a minute.'; all() } } };
      document.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLButtonElement>('[data-again]'); if (!b || S.busy) return; if (ranLast) void screen(); else { b.disabled = true; void read().then(() => { b.disabled = false }) } });
      await read(); handed(); addEventListener('storage', e => { if (e.key === 'pscan.open' && e.newValue) handed() });
      root.setAttribute('aria-busy', 'false'); document.body.dataset.ready = '1';
    },
    rerender() { chart.redraw() },
    stageWords: STAGES,
  };
}
