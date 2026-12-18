/* EXEC-CHART-PATTERNS F3: the Pattern Scan page (mockup v8, locked by the user "Ok locked"; the user's go 2026-12-17: "Gas
   both."). The market is screened on demand for the chart patterns of the EDGE engine on the timeframes the viewer turns
   on beside the Screen button (15m, 1h, 4h, 1D; 1h, 4h and 1D by default, CP63; Alt+S), with the detection profile of the settings
   (Strict or Loose); the pattern-worker finds them, edge-bff stores and relays them (src/api.ts) and this page draws,
   filters and sorts them: the filters only hide what the screen found, no score anywhere (the only quality mark is
   Textbook, CP50).
   The page opens with the stored results of its default timeframes (CP56: the hourly scan's or an earlier screen's, kept
   by edge-bff), then a screen of them, which answers from those results while they are of the newest data, else scans
   (the progress shows in the Screen button).
   Mockup v9 (the user 2026-12-18: "Go bangun semuanya"): a row clicked (or Enter on it) brings the chart into view when the
   page has scrolled past it (PS-R6); Alt+R anywhere resets the chart's view (PS-R4); the Candles switch draws the chosen
   pattern on another timeframe's candles (PS-R5); a count of the heatmap filters the table (PS-R9). */
import { cachedBars, PatternScanError, runScan } from './api.ts';
import { makeChart } from './chart.ts';
import { makeHeat } from './heatmap.ts';
import { logosArrived, wireLogos } from './logos.ts';
import { poleStore } from './poles.ts';
import { ALL_TYPES, defaultFilters, DIRS, esc, FAMS, keyLab, LIQ, match, NEAR, parseKey, dayLab, PATTERNS, PBY, pglyph, plural, QUAL, readRows, rowKey, sectorsOf, STAGES, STG, TFS, tfList, tfOrder, TGT, VOL, type Filters } from './model.ts';
import { makeTable } from './table.ts';
import type { PatternScanApi, Profile, Result, Row, Tf } from './types.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function start(api: PatternScanApi, root: HTMLElement) {
  const bars = cachedBars(api);
  const S = {
    result: null as Result | null, rows: [] as Row[], F: defaultFilters() as Filters, sel: null as string | null,
    scope: new Set<Tf>(['1h', '4h', '1D']), profile: 'strict' as Profile, scanned: new Set<Tf>(), scannedProfile: 'strict' as Profile,
    busy: false, seq: 0, scanAt: null as Date | null, error: '' as string, chartFor: '' as string,
    /** PS-R5: the timeframe of the candles drawn under the chosen row (null: its own), kept while that row stays chosen */
    vtf: null as Tf | null, vtfFor: '' as string,
  };

  /* ---------- the parts ---------- */
  const chart = makeChart({ host: $('cvw'), title: $('cT'), sub: $('cS'), open: $<HTMLButtonElement>('bOpen'), openT: $('bOpenT'), lg: $('lg'), ctf: $('cTf'), note: $('cnote'),
    ohlc: $('ohlc'), lv: $('lv'), mk: $('mk'), steps: $('steps'), msg: $('cMsg'), menu: $('ctx') }, { toast: m => toast(m) }, poleStore());
  const table = makeTable($('tw'), $<HTMLTableElement>('t'), $('tSort'), $('tS'), $('tF'), {
    // PS-R6: a row clicked, or Enter on it, brings the chart into view; the arrow keys keep the page where it is
    select: (r, how) => { S.sel = rowKey(r); drawChart(r); if (how !== 'key') revealChart() },
    sortChanged: () => {},
  });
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
  });

  /* ---------- controls ---------- */
  const seg = (id: string, items: [string, string][], cur: string, off?: (v: string) => string | null) => {
    $(id).innerHTML = items.map(([v, l]) => { const why = off?.(v) || null; return `<button type="button" data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}"${why ? ` disabled title="${esc(why)}"` : ''}>${esc(l)}</button>` }).join('');
  };
  const opts = (id: string, items: [string, string, ...unknown[]][], cur: string, lab: string) => {
    const html = items.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(lab)}: ${esc(l)}</option>`).join('');
    if ($(id).innerHTML !== html) $(id).innerHTML = html;
  };
  function controls() {
    const F = S.F;
    seg('fTf', [['all', 'All'], ...TFS.map(t => [t.k, t.n] as [string, string])], F.tf, v => (v !== 'all' && !S.scanned.has(v as Tf) ? `${v} was not in the last screen: turn it on beside Screen and screen again` : null));
    seg('fQ', QUAL, F.q_); seg('fDir', DIRS, F.dir); seg('fSt', STG, F.st);
    opts('fLiq', LIQ, F.liq, 'Liquidity'); opts('fVol', VOL, F.vol, 'Volume'); opts('fNear', NEAR, F.near, 'To breakout'); opts('fTgt', TGT, F.tgt, 'To target');
    const secs = sectorsOf(S.rows); if (F.sec !== 'all' && !secs.includes(F.sec)) F.sec = 'all';
    opts('fSec', [['all', 'All'], ...secs.map(s => [s, s] as [string, string])], F.sec, 'Sector');
    const n = F.pats.size; $('fPatT').textContent = n === PATTERNS.length ? `All ${PATTERNS.length}` : n === 1 ? PBY[[...F.pats][0]]?.n ?? '1 type' : `${n} of ${PATTERNS.length}`;
    document.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach(b => { const on = S.scope.has(b.dataset.sc as Tf); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) });
    dirtyMark();
  }
  const dirty = () => !S.busy && !!S.result && (S.profile !== S.scannedProfile || S.scope.size !== S.scanned.size || [...S.scope].some(t => !S.scanned.has(t)));
  const dirtyMark = () => $('bScr').classList.toggle('ready', dirty());
  function patPop() {
    $('fPat').innerHTML = FAMS.map(f => `<div class="grp">${esc(f)}</div>` + PATTERNS.filter(p => p.g === f).map(p => `<label class="ck" role="menuitemcheckbox" aria-checked="${S.F.pats.has(p.k)}"><input type="checkbox" data-pk="${p.k}"${S.F.pats.has(p.k) ? ' checked' : ''}>${pglyph(p)}${esc(p.n)}</label>`).join('')).join('')
      + '<div class="pf"><button class="lnk" type="button" data-all="1">Select all</button><button class="lnk" type="button" data-all="0">Only one</button></div>';
  }
  const popOpen = (open: boolean) => { $('fPat').hidden = !open; $('fPatB').setAttribute('aria-expanded', String(open)); if (open) patPop() };

  /* ---------- the header's facts (the price pill and its tooltip: the last screen's facts) ---------- */
  function pill() {
    const r = S.result, p = $('pPrice');
    if (!r) { p.hidden = true; return }
    const tfs = tfOrder(Object.keys(r.timeframes) as Tf[]), d1 = r.timeframes['1D'], newest = tfs.map(t => r.timeframes[t]!.as_of).sort().pop() || '';
    $('pPriceT').textContent = `Prices to ${dayLab(parseKey(d1?.as_of || newest).d)}`;
    const at = S.scanAt ? `${dayLab(new Date(Date.UTC(S.scanAt.getFullYear(), S.scanAt.getMonth(), S.scanAt.getDate())))} ${String(S.scanAt.getHours()).padStart(2, '0')}:${String(S.scanAt.getMinutes()).padStart(2, '0')}` : '—';
    const facts = tfs.map(t => { const x = r.timeframes[t]!, sk = x.skipped.reduce((a, b) => a + b.count, 0); return `${t} bars to ${keyLab(x.as_of)}: ${x.scanned.toLocaleString('en-US')} of ${x.stocks.toLocaleString('en-US')} stocks scanned${sk ? ` (${sk} skipped: ${x.skipped.map(s => `${s.count} ${s.reason.replace(/_/g, ' ')}`).join(', ')})` : ''}` });
    p.title = `Last screen ${at} · ${tfList(tfs)} · profile ${r.profile === 'loose' ? 'Loose' : 'Strict'}. ${facts.join('; ')}. The filters only hide what this screen found.`;
    p.hidden = false;
  }

  /* ---------- drawing ---------- */
  /* the chosen row: its own lines at once (chart.message with the row), its drawing once its bars are read; PS-R5: under the
     Candles switch the bars of that timeframe too, and its own (the formation's length) */
  function drawChart(r: Row | null) {
    if (!r) { S.chartFor = ''; S.vtf = null; S.vtfFor = ''; chart.message(S.result ? 'No pattern matches these filters.' : S.error || 'Screening the market for chart patterns…'); return }
    const k0 = rowKey(r); if (S.vtfFor !== k0) { S.vtf = null; S.vtfFor = k0 }
    const tf = S.vtf || r.tf, k = `${k0}|${tf}`; if (S.chartFor === k) return; S.chartFor = k;
    chart.message(`Loading ${r.ticker}'s ${tf} bars…`, r, tf);
    const own = bars(r.ticker, r.tf, r.t_start), view = tf === r.tf ? own : bars(r.ticker, tf, r.t_start);
    Promise.all([view, own.catch(() => null)]).then(([b, o]) => { if (S.chartFor === k) chart.show(r, b, tf, o || (tf === r.tf ? b : { ...b, t: [] })) },
      e => { if (S.chartFor === k) chart.message(e instanceof PatternScanError ? e.message : 'The bars could not be read. Try again in a minute.', r, tf) });
  }
  /** PS-R5: the Candles switch: the chosen row drawn on another timeframe's candles (its own again: the dot) */
  function candlesOf(tf: Tf) {
    const r = S.rows.find(x => rowKey(x) === S.sel); if (!r) return;
    S.vtf = tf === r.tf ? null : tf; S.vtfFor = rowKey(r); drawChart(r);
  }
  function all(o: { keepScroll?: boolean } = {}) {
    controls();
    const F = S.F;
    // the heatmap counts every timeframe, pattern and direction of the other filters
    const base = S.rows.filter(r => match(r, F, { noTf: true, noPat: true, noDir: true }));
    heat.set(base, S.scanned, F.dir, F.pats);
    const stw = F.st === 'closed' ? 'closed' : F.st === 'act' ? 'active' : (STG.find(x => x[0] === F.st)?.[1] || '').toLowerCase();
    $('mS').textContent = S.result ? `${plural(base.length, `${stw} pattern`)} in the other filters` : '';
    const shown = S.rows.filter(r => match(r, F));
    if (S.sel && !shown.some(r => rowKey(r) === S.sel)) S.sel = null;
    const empty = !S.result ? (S.error ? `${esc(S.error)} Press Screen to try again.` : 'Screening the market for chart patterns…')
      : 'No pattern matches these filters. Widen the stage, timeframe, quality or liquidity, or <button class="lnk" type="button" id="emptyR">reset the filters</button>.';
    table.set(shown, S.sel, { empty, keepScroll: o.keepScroll });
    if (!S.sel && shown.length) S.sel = rowKey(table.first() as Row);
    table.mark(S.sel);
    drawChart(shown.find(r => rowKey(r) === S.sel) || null);
  }

  /* ---------- the screen ---------- */
  async function screen() {
    if (S.busy) return;
    if (!S.scope.size) { toast('Choose at least one timeframe to screen'); return }
    S.busy = true; const my = ++S.seq, tfs = tfOrder(S.scope), prof = S.profile;
    const btn = $('bScrT'); $('bScr').classList.remove('ready'); $('bScr').setAttribute('aria-busy', 'true');
    const prog = (p: number) => { if (my === S.seq) btn.innerHTML = `Screening <span class="pv">${Math.min(99, Math.round(p * 100))}%</span>` };
    prog(0);
    try {
      const res = await runScan(api, tfs, prof, prog, () => my !== S.seq);
      if (!res || my !== S.seq) return;
      const first = !S.result;
      show(res, tfs, prof);
      if (!first) toast(`Screen done: ${tfList(S.scanned)}`);
    } catch (e) {
      const msg = e instanceof PatternScanError ? e.message : 'The screen could not be finished. Try again in a minute.';
      if (!S.result) { S.error = msg; all() }
      toast(msg);
    } finally {
      if (my === S.seq) { S.busy = false; btn.textContent = 'Screen'; $('bScr').removeAttribute('aria-busy'); dirtyMark() }
      root.setAttribute('aria-busy', 'false'); document.body.dataset.ready = '1';
    }
  }

  /** a result on the page: its rows, the timeframes it holds, and when its scans ended (CP56: a stored result's own time,
      the oldest of its timeframes; now when the worker gives none) */
  function show(res: Result, tfs: Tf[], prof: Profile) {
    S.result = res; S.rows = readRows(res.patterns); S.scanned = new Set((Object.keys(res.timeframes) as Tf[]).filter(t => tfs.includes(t)));
    if (!S.scanned.size) S.scanned = new Set(tfs);
    const ends = Object.values(res.timeframes).map(x => x?.finished_at).filter((x): x is string => !!x).sort();
    S.scannedProfile = res.profile || prof; S.scanAt = ends.length ? new Date(ends[0]) : new Date(); S.error = '';
    if (S.F.tf !== 'all' && !S.scanned.has(S.F.tf)) S.F.tf = 'all';
    S.chartFor = ''; pill(); all();
  }

  /* ---------- the settings dialog ---------- */
  let dlgProfile: Profile = 'strict';
  const dlg = $('dlg');
  const profSeg = () => $('pProf').querySelectorAll<HTMLButtonElement>('button').forEach(b => { const on = b.dataset.v === dlgProfile; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) });
  const dlgOpen = () => { dlgProfile = S.profile; profSeg(); dlg.hidden = false; $('dlgS').focus() };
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
    if (sp === 'pProf') { dlgProfile = b.dataset.v as Profile; profSeg(); return }
    if (sp && b.dataset.v) {
      const key = ({ fTf: 'tf', fDir: 'dir', fSt: 'st', fQ: 'q_' } as Record<string, keyof Filters>)[sp]; if (!key) return;
      (S.F as any)[key] = b.dataset.v; if (key === 'tf' || key === 'dir') heat.clearCell(); all(); return;
    }
    switch (b.id) {
      case 'bScr': void screen(); return;
      case 'bSet': dlgOpen(); return;
      case 'dlgX': case 'dlgC': dlgClose(); return;
      case 'dlgS': { const was = S.profile; S.profile = dlgProfile; dlgClose(); dirtyMark(); if (was !== S.profile) toast('Settings saved. Press Screen to apply them'); return }
      case 'fReset': case 'emptyR': S.F = defaultFilters(); heat.clearCell(); ($('q') as HTMLInputElement).value = ''; all(); return;
      case 'fPatB': popOpen($('fPat').hidden); return;
      case 'bOpen': { const r = chart.current(); if (r) api.nav('terminal', r.ticker); return }
    }
    if (b.dataset.all != null) { S.F.pats = b.dataset.all === '1' ? ALL_TYPES() : new Set([[...S.F.pats][0] ?? PATTERNS[0].k]); heat.clearCell(); patPop(); all() }
  });
  document.addEventListener('change', e => {
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    if (t.matches('#fPat input[data-pk]')) { const k = (t as HTMLInputElement).dataset.pk as string; if ((t as HTMLInputElement).checked) S.F.pats.add(k); else if (S.F.pats.size > 1) S.F.pats.delete(k); else (t as HTMLInputElement).checked = true; heat.clearCell(); all(); return }
    const key = ({ fSec: 'sec', fNear: 'near', fTgt: 'tgt', fLiq: 'liq', fVol: 'vol' } as Record<string, keyof Filters>)[t.id];
    if (key) { (S.F as any)[key] = t.value; all() }
  });
  $('q').addEventListener('input', e => { S.F.q = (e.target as HTMLInputElement).value.trim(); all() });
  document.addEventListener('pointerdown', e => { if (!$('fPat').hidden && !(e.target as Element).closest('.dd')) popOpen(false) });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('fPat').hidden) { popOpen(false); $('fPatB').focus() }
    if (e.altKey && (e.code === 'KeyS' || e.key === 's' || e.key === 'S')) { e.preventDefault(); void screen() }
    // PS-R4: Alt+R anywhere on the page gives the chart its default view (the menu's "Reset chart view")
    if (e.altKey && (e.code === 'KeyR' || e.key === 'r' || e.key === 'R')) { e.preventDefault(); chart.resetView() }
  });

  let tT = 0;
  function toast(m: string) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tT); tT = window.setTimeout(() => (t.hidden = true), 3200) }

  return {
    async boot() {
      wireLogos(api.logoSrc);
      api.logos().then(logosArrived).catch(() => {});
      controls(); all();
      // CP56: the stored results at once (a failed read changes nothing), then the screen
      const tfs = tfOrder(S.scope), kept = await api.stored(tfs, S.profile).catch(() => null);
      if (kept && !S.result) show(kept, tfs, S.profile);
      await screen();
    },
    rerender() { chart.redraw() },
    stageWords: STAGES,
  };
}
