/* EXEC-TERMINAL-ALERTS A6 (go user 2026-12-17: "Go 1A 2A"; ALERTS_MOCKUP.html box 1): the three ways into the alert
   dialog on the Terminal, live only (the fixture's toolbar stays the reference's):
   - the toolbar's Alert button (Alt + A, unused before): an alert on the ticker's price;
   - the alarm button of an indicator's legend row: an alert on that indicator, with its parameters as they are now (7A);
   - a drawing's right-click menu, "Add alert on <drawing>…" (drawings.ts): an alert that follows the drawing (decision 5).
   What the dialog can read is the chart's (Ind.alertSources: every output of every indicator) with each output's kind and
   unit from the registries (alertModel.ts). The account's alerts are read once and after each save, for the drawings'
   marks and the confirm before a drawing with an alert is removed (drawings.ts). */
import { alertsApi } from '../data/alertsApi';
import type { Alert, AlertList, AlertTimeframe, Notify, Schedule } from '../data/alertsApi';
import { drawingScope } from '../data/drawingsApi';
import { openAlertDialog } from './alertDialog';
import type { AlertDrawingTarget, AlertSourceOption } from './alertDialog';
import { justLinked } from '../../../shared/telegram-link';
import type { TelegramState } from '../../../shared/telegram-link';
import { OWN_BAND, alertParams, followed, followedParams, isPriceLevel, keptStart, kindOf, ofTheDay, outputLabel, preferred, srcInScope, srcOf, staying } from './alertModel';
import type { LiveIndicator } from './alertModel';
import type { Source } from './alertModel';
import type { Ctx } from './context';
import { afterView, holdView } from './firstView';
import { say } from '../ui/dialogs';
import FLOW_REG from '../data/flowRegistry.json';
import { FOCUS_KEY } from '../../../shared/alert-open';

const ALARM = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="11" r="5.5"/><path d="M10 8.2V11l1.8 1.4M3.6 5.2l2.2-1.8M16.4 5.2l-2.2-1.8"/></svg>';
import { isAssetCode } from '../../../shared/instrument-code';
const FLOW_UNIT: Record<string, string> = Object.fromEntries(((FLOW_REG as any).indicators as any[]).filter(x => x && x.id).map(x => [x.id, String(x.unit)]));
const PRICE: [Source & { kind: 'price' }, string][] = [[{ kind: 'price', field: 'close' }, 'Close'], [{ kind: 'price', field: 'high' }, 'High'],
  [{ kind: 'price', field: 'low' }, 'Low'], [{ kind: 'price', field: 'open' }, 'Open'], [{ kind: 'price', field: 'volume' }, 'Volume']];

/** The Terminal's timeframe as an alert's: D, W, M are 1D, 1W, 1M; an intraday one as it is when the alerts read it. */
export function alertTimeframe(tf: string | undefined, asset = false): AlertTimeframe {
  if (asset && tf === '30m') return '30m';                    // a coin's chart alone has it (the worker's coins.ts ASSET_TIMEFRAMES)
  if (tf === 'W') return '1W';
  if (tf === 'M') return '1M';
  return (['5m', '15m', '1h', '4h'] as string[]).includes(String(tf)) ? tf as AlertTimeframe : '1D';
}

export interface AlertsSurface {
  open(key?: string, drawing?: AlertDrawingTarget): void;
  /** ERRORS M995 (the user 2026-12-19: "kalau di drawing/ apapun itu sudah ada alert, maka klik kanan harusnya merubah jadi
      edit alert, bukan add alert lagi"): the alert a drawing already has on this page (byDrawing: the sets the page shows),
      the newest when it has several; null when it has none */
  alertOf(drawing: AlertDrawingTarget): Alert | null;
  /** every way into a drawing's alert (the drawing's menu, Alt+A): its alert to edit when it has one, a new one otherwise */
  openFor(drawing: AlertDrawingTarget): void;
  edit(a: Alert): void;
  /** EXEC-ALERT-LAYOUTS L4: what an alert reads shown on the chart (its line, its indicator's legend row), or a note naming
      where it is; an alert of another ticker is shown once the Terminal opened on it (`later`) */
  focus(a: Alert): Promise<void>;
  later(a: Alert): void;
  byDrawing(): Map<string, Alert[]>;
  /** UD502 B: the alerts a removal of each drawing on this page deletes (drawingScope.removes), by "<set_id>/<drawing_id>" */
  removedBy(): Map<string, Alert[]>;
  /** UD502 B: the alerts made before RF36 (naming no layout) that read this ticker's set `setId` */
  keptOutside(setId: string): number;
  refresh(): Promise<void>;
  /** the whole list as this page read it last, null when that read failed */
  answer(): AlertList | null;
  onChange(fn: () => void): void;
}

/** RF36 (UD500 A): the alerts of this ticker by the drawing they read ("<set_id>/<drawing_id>"), each condition counted only
    where it reads a set this page shows (drawingScope.reads: the open layout's, or one shown from the sets kept without a
    layout): a copy of a layout holds drawings with the same ids, whose alerts are the source layout's, not its own. */
export function alertsByShownDrawing(alerts: readonly Alert[], ticker: string, reads = drawingScope.reads): Map<string, Alert[]> {
  const out = new Map<string, Alert[]>();
  for (const a of alerts) {
    if (a.ticker !== ticker) continue;
    for (const c of a.conditions) if (c.kind === 'drawing' && reads(ticker, c.drawing as { set_id: string; layout_id?: string })) {
      const k = `${c.drawing.set_id}/${c.drawing.drawing_id}`, l = out.get(k) ?? [];
      if (!l.includes(a)) l.push(a);
      out.set(k, l);
    }
  }
  return out;
}

/** ERRORS M995: the alert a drawing already has on this page (the sets it shows), the newest when it has several, or null */
export function alertOfDrawing(alerts: readonly Alert[], ticker: string, setId: string, drawingId: string, reads = drawingScope.reads): Alert | null {
  const list = alertsByShownDrawing(alerts, ticker, reads).get(`${setId}/${drawingId}`) ?? [];
  return list.reduce<Alert | null>((m, a) => !m || Date.parse(a.created_at) > Date.parse(m.created_at) ? a : m, null);
}

/** UD502 B (the user 2026-12-19: "B: alert tetap pada gambar lama yang tidak terikat layout, dan tandanya hilang dari layout
    yang sudah mengubah gambar itu."): the note when a layout takes a set that alerts made before RF36 read. Not a question:
    nothing of theirs is deleted; they stay on the drawing kept outside layouts and their marks leave this layout. */
export function keptNote(n: number): string {
  return `${n === 1 ? 'An alert made' : `${n} alerts made`} before drawings were kept per layout ${n === 1 ? 'stays' : 'stay'} on the drawing outside this layout, `
    + `so ${n === 1 ? 'its mark no longer shows' : 'their marks no longer show'} here. Manage ${n === 1 ? 'it' : 'them'} on the Alerts page.`;
}
const refOf = (c: { drawing: unknown }) => c.drawing as { set_id: string; drawing_id: string; layout_id?: string };

/** the toolbar's Alert button, after Events (the fitted bar keeps it on its line: toolbarFit.ts) */
function alertButton(): void {
  const ev = document.getElementById('evBtn');
  if (!ev || document.getElementById('alertBtn')) return;
  const b = document.createElement('button');
  b.className = 'tool-btn ind-btn'; b.id = 'alertBtn'; b.type = 'button'; b.title = 'Create alert (Alt + A)';
  b.setAttribute('aria-keyshortcuts', 'Alt+A'); b.setAttribute('aria-haspopup', 'dialog');
  b.innerHTML = `${ALARM}<span data-text="Alert">Alert</span>`;
  ev.after(b);
}

export function initAlerts(ctx: Ctx, tf: string | undefined): AlertsSurface {
  const ticker = ctx.SYMBOL, timeframe = alertTimeframe(tf, isAssetCode(ctx.SYMBOL)), coin = ctx.M.market ? { currency:ctx.M.market.quote, label:ctx.M.market.label, price:(v: number) => ctx.priceText ? ctx.priceText(v) : String(v) } : {};
  let alerts: Alert[] = [], notify: Partial<Notify> | undefined, schedule: Schedule | undefined;
  let telegram: TelegramState | null = null;                 // EXEC-ALERT-TELEGRAM: the account's Telegram, read with its defaults
  const watchers: (() => void)[] = [];
  let answer: AlertList | null = null;
  const refresh = async () => {
    // the whole list, the one the Alerts panel and the indicators ask for: one request for all of them (ERRORS M1081)
    try { answer = await alertsApi.list() } catch { answer = null }      // no account, no plan: no marks
    alerts = answer ? answer.alerts.filter(a => a.ticker === ticker) : [];
    watchers.forEach(f => f());
  };
  alertsApi.settings().then(s => { const st = s.settings as { notify?: Partial<Notify>; schedule?: Schedule };
    if (st.notify && typeof st.notify === 'object') notify = st.notify;
    if (st.schedule && typeof st.schedule === 'object') schedule = st.schedule }, () => {});
  // only the alert dialog says it: read once the page is on the screen, not beside what the page waits for (UD601)
  afterView(() => { alertsApi.telegram().then(s => { telegram = s }, () => {}) });
  const tg = () => ({ telegram, onTelegram: (s: TelegramState) => { if (notify && justLinked(telegram, s)) notify = { ...notify, telegram: true }; telegram = s } });

  function sources(): AlertSourceOption[] {
    const out: AlertSourceOption[] = PRICE.map(([s, label]) => ({ id: `price:${s.field}`, label, source: s, unit: s.field === 'volume' ? 'raw_volume' : 'price', kind: 'value',
      group: 'price', groupLabel: 'Price', outLabel: label, pid: null }));
    for (const x of ctx.Ind.alertSources?.() ?? []) {
      const params = alertParams(x.flowId, x.params);
      const source: Source = x.flowId ? { kind: 'flow', metric: x.flowId, output: x.output, params } : { kind: x.unit ? 'contract' : 'indicator', indicator: x.reg.id, output: x.output, params };
      const kind = kindOf(source);
      if (kind === 'none') continue;
      const o = x.reg?.outs?.find((y: any) => y.k === x.output);
      const label = x.title.endsWith(x.label) || x.label === x.title ? x.title : `${x.title} · ${x.label}`;
      // UD548: a direction code or a percent of an indicator in price units is no price level (isPriceLevel): it has no unit here
      const own = x.unit ?? (x.flowId ? FLOW_UNIT[x.flowId] ?? null : x.reg?.unit ?? null), unit = own === 'price' && !isPriceLevel(source, own) ? null : own;
      out.push({ id: x.key, label, source, kind, unit, flow: ofTheDay(source), ...(x.bands ? { bands: x.bands } : {}), ...(x.ownBand ? { ownBand: true } : {}), ...(x.height !== undefined ? { height: x.height } : {}),
        group: `ind:${x.uid}`, groupLabel: x.base, outLabel: outputLabel(x.label, x.title, x.base), pid: x.pid, iid: x.iid, starts: keptStart(params, x.moves), ...(x.moves?.length ? { moves: x.moves } : {}),
        ...(Array.isArray(o?.categories) ? { categories: o.categories.map((c: any) => ({ key: String(c.key), label: String(c.label) })) } : {}) });
    }
    return out;
  }
  /* what a drawing's condition can read (ERRORS M845): on the price chart a price field or a line drawn on the price scale
     (an overlay); on an indicator's pane (set pane_<pid>) that pane's lines, the ones this view draws (ERRORS M2073) */
  const subjectsOf = (all: AlertSourceOption[], setId: string) => all.filter(s => s.kind === 'value' && (setId.startsWith('pane_')
    ? s.pid === setId.slice(5) && s.height !== null : (s.source.kind === 'price' && s.source.field !== 'volume') || (!s.pid && s.unit === 'price')));
  /* UD548 (the user 2026-12-24: "Seharusnya hanya VWAP rolling saja, karena kita add alertnya dari indikator VWAP rolling"): opened
     from an indicator (its key), the dialog's lists are the price's and that indicator's (`scope`); from the toolbar, Alt+A or
     the Alerts panel, every indicator's on the chart */
  function open(key?: string, drawing?: AlertDrawingTarget) {
    const all = sources(), pick = key ? all.find(s => s.id === key) ?? preferred(all.filter(s => s.id.startsWith(key))) : undefined;
    const target = drawing ? { ...drawing, subjects: subjectsOf(all, drawing.setId).map(s => s.id) } : undefined;
    if (target && !target.subjects.length) { say('This view has no line an alert can compare with your drawing. Choose another view in the indicator\'s settings.'); return }
    openAlertDialog({ ticker, timeframe, ...coin, existing: alerts, sources: all, priceNow: ctx.closes[ctx.closes.length - 1] ?? null, ...(pick ? { source: pick.id, ...(pick.group ? { scope: pick.group } : {}) } : {}), ...(target ? { drawing: target } : {}), ...(notify ? { notify } : {}), ...(schedule ? { schedule } : {}), ...tg(),
      layoutId: drawingScope.layout(),
      onSaved: (a: Alert) => {
        // EXEC-ALERT-LAYOUTS L1: an alert names its indicators by their ids: they are saved with the chart's indicators now
        if (a?.conditions?.some(c => srcOf(c).length)) ctx.Ind.keepIds?.();
        /* RF36: an alert made in a layout on a drawing it shows from the set kept without a layout made that set the
           layout's own (apps/edge-bff/app/alerts.py drawing_exists); the older alerts on it stay there (UD502 B) */
        if (target?.layoutId && drawingScope.isInherited(ticker, target.setId)) {
          drawingScope.inherit(ticker, target.setId, false);
          const n = keptOutside(target.setId); if (n) say(keptNote(n));
        }
        refresh();
      } });
  }
  const keptOutside = (setId: string) => alerts.filter(a => a.ticker === ticker
    && a.conditions.some(c => c.kind === 'drawing' && refOf(c).set_id === setId && !refOf(c).layout_id)).length;

  // the toolbar's Alert button, after Events (the fitted bar keeps it on its line: toolbarFit.ts)
  alertButton();
  const ab = document.getElementById('alertBtn');
  if (ab) ab.onclick = () => open();
  document.addEventListener('keydown', e => {
    // ERRORS I-08: the key's place (KeyA), as every other Alt shortcut: Option+A on a Mac types "å"
    if (!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyA' || (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (document.querySelector('.idlg-back:not([hidden]), .lay-back')) return;
    // UD349 A (the user 2026-12-18): with one drawing chosen that an alert can read, Alt+A opens that drawing's alert
    // ERRORS M995: a chosen drawing that already has an alert opens that alert to edit
    e.preventDefault(); const t = ctx.alertTarget?.(); if (t) openFor(t); else open();
  });
  ctx.Ind.addAlert = (key?: string) => open(key);
  // ERRORS I-03: the indicators ask how many alerts read the lines drawn on a pane before it goes (its drawings go with it)
  // RF36, UD502 B: the alerts a removal of the pane deletes (those of this layout's pane; with no layout open, those naming none)
  ctx.Ind.alertsOnPane = (pid: string) => alerts.filter(a => a.ticker === ticker && a.conditions.some(c => c.kind === 'drawing' && c.drawing.set_id === `pane_${pid}`
    && drawingScope.removes(refOf(c)))).length;
  ctx.Ind.alertsChanged = () => { setTimeout(() => refresh(), 1500) };
  /* ERRORS M845, the user 2026-12-17 ("Alert mengikuti aturan panel yang baru ... yang still adalah letak horizontal
     linenya"): an alert on a line drawn on an indicator's pane reads the pane as it is set. After the pane's settings
     change, each such alert gets the pane's series with its new settings (CONTRACT.md 2.1: PATCH with the new conditions,
     which edge-bff and the worker check again); the line and its level stay. A pane that is gone, or no longer draws the
     series the alert reads, leaves the alert as it is. */
  let followTimer: ReturnType<typeof setTimeout> | undefined;
  const sameSeries = (a: Source, b: Record<string, unknown>) => a.kind === b.kind && (a.kind === 'indicator' || a.kind === 'contract' ? a.indicator === b.indicator
    : a.kind === 'flow' ? a.metric === b.metric : false) && (a as { output?: string }).output === b.output;
  async function followPanes() {
    const now = sources();
    let patched = 0;
    for (const a of alerts) {
      if (a.ticker !== ticker) continue;
      let changed = false;
      const conditions = a.conditions.map(c => {
        if (c.kind !== 'drawing' || !c.drawing.set_id.startsWith('pane_') || srcOf(c).some(r => r.at === 'subject')) return c;
        const pid = c.drawing.set_id.slice(5), subject = c.subject as Record<string, unknown>;
        const cur = now.find(s => s.pid === pid && s.kind === 'value' && sameSeries(s.source, subject));
        // ERRORS M1026: compared on the settings the alert holds (the worker keeps no setting that only draws the pane)
        const params = cur && cur.source.kind !== 'price' ? followedParams((subject.params ?? {}) as Record<string, unknown>, staying(cur.source.params, cur.moves)) : null;   // UD541 A: nor a start that moved with the view
        if (!params) return c;
        changed = true; return { ...c, subject: { ...subject, params } };
      });
      if (!changed) continue;
      try { await alertsApi.patch(a.alert_id, { conditions: conditions as Alert['conditions'] }, a.revision); patched++ } catch { /* refused or gone: read again below */ }
    }
    if (patched) refresh();
  }
  /* EXEC-ALERT-LAYOUTS L1 (UD464 nomor 5, the user 2026-12-19: "Kalau value indikator berubah karena settingsnya berubah,
     otomatis ya alert ngikut valuenya. Jadi alert should stick to value."): an alert whose condition names the chart's
     indicator it reads (`src`: its iid on this page's layout) takes that indicator's new settings when they change here, on
     every ticker (an indicator's settings are the chart's, not one ticker's): PATCH with the new parameters (edge-bff and the
     worker check them again; the worker reads the alert anew), and its default name and message with the new title. Only
     an indicator whose settings changed in this page is followed (a copy of the layout, or another tab holding the same
     indicator, never sends its own settings back on an unrelated save). An alert made before L1 (no `src`) keeps its own;
     a line drawn on a pane keeps following the pane (followPanes, ERRORS M845). */
  type Live = LiveIndicator & { params: Record<string, unknown>; own?: Record<string, unknown> };          // UD548: with its Deviation bands, and the STD band it is drawn with, so a change of the bands alone is one too
  const indicatorsNow = () => {
    const out = new Map<string, Live>();
    for (const x of ctx.Ind.alertSources?.() ?? []) {
      if (!x.iid) continue;
      // ERRORS M1022: the settings a condition reads; M1026: one that moves with the chart's view (a start date on "view") is not
      // the user's change
      const params = staying(alertParams(x.flowId, x.params), x.moves);
      const e: Live = out.get(x.iid) ?? { params, titleOf: x.titleOf, base: x.base, outs: new Map() };
      if (x.bands) e.bands = x.bands;
      if (x.ownBand) e.own = params;
      e.outs.set(`${x.flowId ? 'flow' : x.unit ? 'contract' : 'indicator'}:${x.flowId ?? x.reg?.id}:${x.output}${x.ownBand ? OWN_BAND : ''}`, params);
      out.set(x.iid, e);
    }
    return out;
  };
  let seen = new Map<string, string>();
  const keyOf = (v: Live) => JSON.stringify([v.params, v.bands ?? null, v.own ?? null]);
  const snapshot = (now: Map<string, Live>) => new Map([...now].map(([k, v]) => [k, keyOf(v)]));
  async function followIndicators() {
    const now = indicatorsNow(), changed = new Map<string, { live: Live; was: string }>();
    for (const [iid, live] of now) { const w = seen.get(iid); if (w !== undefined && w !== keyOf(live)) changed.set(iid, { live, was: w }) }
    seen = snapshot(now);
    if (!changed.size) return;
    const layout = drawingScope.layout();
    let all: Alert[];
    try { all = (await alertsApi.list()).alerts } catch { return }          // no account, no plan: nothing to follow
    let patched = 0, refused = 0;
    const live = new Map([...changed].map(([k, v]) => [k, v.live])), stays: Alert[] = [];
    for (const a of all) {
      const f = followed(a, live, layout, x => { stays.push(x as Alert) });
      if (!f) continue;
      try { await alertsApi.patch(a.alert_id, { conditions: f.conditions, ...(f.name !== a.name ? { name: f.name } : {}), ...(f.message !== a.message ? { message: f.message } : {}) }, a.revision); patched++ }
      catch (e: any) { if (e?.status !== 409) refused++ /* the worker's check: it keeps its settings; read again below */ }
    }
    // ERRORS M1782: an alert that does not follow is said, not left to be found out
    const n = stays.length;
    if (n || refused) say([n ? `${n === 1 ? `The alert "${stays[0].name}" keeps` : `${n} alerts keep`} the settings ${n === 1 ? 'its number was' : 'their numbers were'} given in. Make a new alert to read the new ones.` : '',
      refused ? `${refused === 1 ? 'One alert' : `${refused} alerts`} could not take the new settings and ${refused === 1 ? 'keeps' : 'keep'} the old ones.` : ''].filter(Boolean).join(' '));
    if (patched || refused) refresh();
  }
  seen = snapshot(indicatorsNow());
  (ctx.Ind.saved ||= []).push(() => { clearTimeout(followTimer); followTimer = setTimeout(() => { followPanes(); followIndicators() }, 600) });
  /* L1: the alerts that read the indicators themselves (their iid on this layout), every ticker's: asked about and deleted
     when the indicators are removed (indicators.ts okToRemove), as a drawing's alerts go with it */
  ctx.Ind.alertsOfIndicators = async (iids: string[]) => {
    if (!iids.length) return [];
    let all: Alert[];
    try { all = (await alertsApi.list()).alerts } catch { return [] }
    const layout = drawingScope.layout(), set = new Set(iids);
    return all.filter(a => a.conditions.some(c => srcOf(c).some(r => set.has(r.iid) && srcInScope(r, layout)))).map(a => ({ id: a.alert_id, ticker: a.ticker }));
  };
  ctx.Ind.deleteAlerts = (ids: string[]) => { if (ids.length) alertsApi.bulk('delete', ids).then(() => refresh(), () => refresh()) };
  holdView(refresh());                                       // the marks of the drawings with an alert (ERRORS M1080)
  const edit = (a: Alert) => openAlertDialog({ ticker, timeframe: a.timeframe, ...coin, sources: sources(), edit: a, ...(schedule ? { schedule } : {}), ...tg(), layoutId: drawingScope.layout(), onSaved: () => { refresh() } });
  /* EXEC-TERMINAL-ALERTS A8: the Alerts page's New alert and Edit open this dialog (one dialog for both pages) through the
     session key edge-alert-open ('new' or an alert's id), read at the start and when the page sets it while this Terminal
     is already open (a storage event of the tab's frames). Taken only on the alert's own ticker: when the page also
     changed the ticker, the Terminal built again on it takes the key. */
  const OPEN_KEY = 'edge-alert-open';
  /* ERRORS P2-01: every Terminal frame of the tab shares the key; only the one the user is shown takes it (a frame in a
     hidden workspace tab has no box), and an id is taken before its alert is read, so two frames on one ticker do not both
     open it. The frame the shell shows after the page's request takes it then (its resize, or the next look within 8 s). */
  const shown = () => {
    if (document.visibilityState !== 'visible' || innerWidth < 1 || innerHeight < 1) return false;
    try { const fe = window.frameElement as HTMLElement | null; return !fe || (fe.getClientRects().length > 0 && getComputedStyle(fe).visibility !== 'hidden') }
    catch { return true }                                       // not framed by EDGE: the page itself
  };
  const takeOpen = () => {
    let v: string | null = null;
    try { v = sessionStorage.getItem(OPEN_KEY) } catch { return }
    if (!v || !shown()) return;
    const known = v === 'new' ? null : alerts.find(a => a.alert_id === v);
    if (known && known.ticker !== ticker) return;              // another ticker's alert: the Terminal built on it takes it
    try { sessionStorage.removeItem(OPEN_KEY) } catch { /* storage off */ }
    if (v === 'new') { open(); return }
    alertsApi.get(v).then(a => { if (a.ticker === ticker) edit(a); else try { sessionStorage.setItem(OPEN_KEY, v!); looks = 99 } catch { /* storage off */ } }, () => { /* gone: nothing to open */ });
  };
  let looks = 0, lookT = 0;
  const lookFor = () => { clearTimeout(lookT); looks = 0; const go = () => { takeOpen(); let v: string | null = null; try { v = sessionStorage.getItem(OPEN_KEY) } catch { /* off */ }
    if (v && ++looks < 32) lookT = window.setTimeout(go, 250) }; lookT = window.setTimeout(go, 0) };
  afterView(lookFor);
  addEventListener('storage', e => { if (e.key === OPEN_KEY && e.newValue) lookFor() });
  addEventListener('resize', () => takeOpen());
  /* EXEC-ALERT-LAYOUTS L4 (the user 2026-12-19: "ketika di klik maka akan auto hover/ mengarahkan langsung ke respective alert
     linenya"; plan answer L4 "ya": a line in another layout is named with an Open layout button): a click on an alert in the
     Alerts panel shows what it reads. A drawing this page shows: the chart moves to it, it is chosen and its mark marked for
     a moment (drawings.ts revealDrawing). An indicator (its `src`, L1): its legend row marked. A line or an indicator of
     another layout: a note naming that layout, with Open layout (the page opens it and shows the alert there). A price alert
     reads no line: nothing to show. Another ticker's alert: the Terminal opens on its ticker (rail.ts) and shows it then
     (the session key edge-alert-focus, read once the chart's drawings and indicators are built). */
  const later = (a: Alert) => { try { sessionStorage.setItem(FOCUS_KEY, a.alert_id) } catch { /* storage off: the chart opens without it */ } };
  const elsewhere = async (a: Alert, layoutId: string | undefined, what: 'line' | 'indicator') => {
    if (!layoutId) { say(`This alert's ${what} is on the chart without a layout. Close the layout to see it.`); return }
    const name = await ctx.layoutNameOf?.(layoutId);
    if (!name || !ctx.openLayout) { say(`This alert's ${what} is on a layout that no longer exists.`); return }
    say(`This alert's ${what} is on the layout “${name}”.`, false, { label: 'Open layout', run: () => { later(a); ctx.openLayout!(layoutId) } });
  };
  async function focus(a: Alert, tries = 0): Promise<void> {
    if (a.ticker !== ticker) { later(a); return }
    const layout = drawingScope.layout();
    const drawn = a.conditions.find(c => c.kind === 'drawing') as Extract<Alert['conditions'][number], { kind: 'drawing' }> | undefined;
    if (drawn) {
      const ref = refOf(drawn);
      if (!drawingScope.reads(ticker, ref)) return elsewhere(a, ref.layout_id, 'line');
      if (ctx.revealDrawing?.(ref.set_id, ref.drawing_id)) return;
      // the drawings may still be on their way (a reload): asked again for a few seconds, then said
      if (tries < 12) { setTimeout(() => focus(a, tries + 1), 300); return }
      say('This alert\'s line is not on the chart any more.'); return;
    }
    const refs = a.conditions.flatMap(c => srcOf(c));
    if (refs.length) {
      const r = refs.find(x => srcInScope(x, layout));
      if (!r) return elsewhere(a, refs[0].layout_id, 'indicator');
      if (ctx.Ind.revealIndicator?.(r.iid)) return;
      if (tries < 12) { setTimeout(() => focus(a, tries + 1), 300); return }
      say('This alert\'s indicator is no longer on the chart.');
    }
  }
  /* the alert to show after the page opened on its ticker or its layout (taken once, when this ticker's alerts are read) */
  const takeFocus = () => {
    let id: string | null = null;
    try { id = sessionStorage.getItem(FOCUS_KEY) } catch { return }
    if (!id || !shown()) return;
    const a = alerts.find(x => x.alert_id === id);
    if (!a || a.ticker !== ticker) return;                     // another ticker's (the Terminal built on it takes it)
    try { sessionStorage.removeItem(FOCUS_KEY) } catch { /* storage off */ }
    setTimeout(() => focus(a), 600);                          // after the chart's first view is set
  };
  watchers.push(takeFocus);
  const alertOf = (d: AlertDrawingTarget): Alert | null => alertOfDrawing(alerts, ticker, d.setId, d.drawingId);
  const openFor = (d: AlertDrawingTarget) => { const a = alertOf(d); if (a) edit(a); else open(undefined, d) };
  return { open, edit, focus: a => focus(a), later, alertOf, openFor, byDrawing: () => alertsByShownDrawing(alerts, ticker),
    removedBy: () => alertsByShownDrawing(alerts, ticker, (_t, ref) => drawingScope.removes(ref)), keptOutside,
    refresh, answer: () => answer, onChange: fn => { watchers.push(fn) } };
}
