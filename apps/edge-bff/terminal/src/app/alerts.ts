/* EXEC-TERMINAL-ALERTS A6 (go user 2026-12-17: "Go 1A 2A"; ALERTS_MOCKUP.html box 1): the three ways into the alert
   dialog on the Terminal, live only (the fixture's toolbar stays the reference's):
   - the toolbar's Alert button (Alt + A, unused before): an alert on the ticker's price;
   - the alarm button of an indicator's legend row: an alert on that indicator, with its parameters as they are now (7A);
   - a drawing's right-click menu, "Add alert on <drawing>…" (drawings.ts): an alert that follows the drawing (decision 5).
   What the dialog can read is the chart's (Ind.alertSources: every output of every indicator) with each output's kind and
   unit from the registries (alertModel.ts). The account's alerts are read once and after each save, for the drawings'
   marks and the confirm before a drawing with an alert is removed (drawings.ts). */
import { alertsApi, alertsByDrawing } from '../data/alertsApi';
import type { Alert, AlertTimeframe, Notify } from '../data/alertsApi';
import { openAlertDialog } from './alertDialog';
import type { AlertDrawingTarget, AlertSourceOption } from './alertDialog';
import { kindOf } from './alertModel';
import type { Source } from './alertModel';
import type { Ctx } from './context';
import FLOW_REG from '../data/flowRegistry.json';

const ALARM = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="11" r="5.5"/><path d="M10 8.2V11l1.8 1.4M3.6 5.2l2.2-1.8M16.4 5.2l-2.2-1.8"/></svg>';
const FLOW_UNIT: Record<string, string> = Object.fromEntries(((FLOW_REG as any).indicators as any[]).filter(x => x && x.id).map(x => [x.id, String(x.unit)]));
const PRICE: [Source & { kind: 'price' }, string][] = [[{ kind: 'price', field: 'close' }, 'Close'], [{ kind: 'price', field: 'high' }, 'High'],
  [{ kind: 'price', field: 'low' }, 'Low'], [{ kind: 'price', field: 'open' }, 'Open'], [{ kind: 'price', field: 'volume' }, 'Volume']];

/** The Terminal's timeframe as an alert's: D, W, M are 1D, 1W, 1M; an intraday one as it is when the alerts read it. */
export function alertTimeframe(tf: string | undefined): AlertTimeframe {
  if (tf === 'W') return '1W';
  if (tf === 'M') return '1M';
  return (['5m', '15m', '1h', '4h'] as string[]).includes(String(tf)) ? tf as AlertTimeframe : '1D';
}

export interface AlertsSurface {
  open(key?: string, drawing?: AlertDrawingTarget): void;
  edit(a: Alert): void;
  byDrawing(): Map<string, Alert[]>;
  refresh(): Promise<void>;
  onChange(fn: () => void): void;
}

export function initAlerts(ctx: Ctx, tf: string | undefined): AlertsSurface {
  const ticker = ctx.SYMBOL, timeframe = alertTimeframe(tf);
  let alerts: Alert[] = [], notify: Partial<Notify> | undefined;
  const watchers: (() => void)[] = [];
  const refresh = async () => {
    try { alerts = (await alertsApi.list(ticker)).alerts } catch { alerts = [] }      // no account, no plan: no marks
    watchers.forEach(f => f());
  };
  alertsApi.settings().then(s => { const n = (s.settings as { notify?: Partial<Notify> }).notify; if (n && typeof n === 'object') notify = n }, () => {});

  function sources(): AlertSourceOption[] {
    const out: AlertSourceOption[] = PRICE.map(([s, label]) => ({ id: `price:${s.field}`, label, source: s, unit: s.field === 'volume' ? 'raw_volume' : 'price', kind: 'value' }));
    for (const x of ctx.Ind.alertSources?.() ?? []) {
      const params = Object.fromEntries(Object.entries(x.params).filter(([, v]) => v !== undefined));
      const source: Source = x.flowId ? { kind: 'flow', metric: x.flowId, output: x.output, params } : { kind: 'indicator', indicator: x.reg.id, output: x.output, params };
      const kind = kindOf(source);
      if (kind === 'none') continue;
      const o = x.reg?.outs?.find((y: any) => y.k === x.output);
      const label = x.title.endsWith(x.label) || x.label === x.title ? x.title : `${x.title} · ${x.label}`;
      out.push({ id: x.key, label, source, kind, unit: x.flowId ? FLOW_UNIT[x.flowId] ?? null : x.reg?.unit ?? null, flow: !!x.flowId,
        ...(Array.isArray(o?.categories) ? { categories: o.categories.map((c: any) => ({ key: String(c.key), label: String(c.label) })) } : {}) });
    }
    return out;
  }
  function open(key?: string, drawing?: AlertDrawingTarget) {
    const all = sources(), pick = key ? all.find(s => s.id === key) ?? all.find(s => s.id.startsWith(key)) : undefined;
    openAlertDialog({ ticker, timeframe, sources: all, priceNow: ctx.closes[ctx.closes.length - 1] ?? null, ...(pick ? { source: pick.id } : {}), ...(drawing ? { drawing } : {}), ...(notify ? { notify } : {}),
      onSaved: () => { refresh() } });
  }

  // the toolbar's Alert button, after Events (the fitted bar keeps it on its line: toolbarFit.ts)
  const ev = document.getElementById('evBtn');
  if (ev && !document.getElementById('alertBtn')) {
    const b = document.createElement('button');
    b.className = 'tool-btn ind-btn'; b.id = 'alertBtn'; b.type = 'button'; b.title = 'Create alert (Alt + A)';
    b.setAttribute('aria-keyshortcuts', 'Alt+A'); b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = `${ALARM}<span data-text="Alert">Alert</span>`;
    b.onclick = () => open();
    ev.after(b);
  }
  document.addEventListener('keydown', e => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.key.toLowerCase() !== 'a' || (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (document.querySelector('.idlg-back:not([hidden]), .lay-back')) return;
    e.preventDefault(); open();
  });
  ctx.Ind.addAlert = (key?: string) => open(key);
  refresh();
  const edit = (a: Alert) => openAlertDialog({ ticker, timeframe: a.timeframe, sources: sources(), edit: a, onSaved: () => { refresh() } });
  /* EXEC-TERMINAL-ALERTS A8: the Alerts page's New alert and Edit open this dialog (one dialog for both pages) through the
     session key edge-alert-open ('new' or an alert's id), read at the start and when the page sets it while this Terminal
     is already open (a storage event of the tab's frames). Taken only on the alert's own ticker: when the page also
     changed the ticker, the Terminal built again on it takes the key. */
  const OPEN_KEY = 'edge-alert-open';
  const takeOpen = () => {
    let v: string | null = null;
    try { v = sessionStorage.getItem(OPEN_KEY) } catch { return }
    if (!v) return;
    const take = () => { try { sessionStorage.removeItem(OPEN_KEY) } catch { /* storage off */ } };
    if (v === 'new') { take(); open(); return }
    alertsApi.get(v).then(a => { if (a.ticker === ticker) { take(); edit(a) } }, () => take());
  };
  setTimeout(takeOpen, 0);
  addEventListener('storage', e => { if (e.key === OPEN_KEY && e.newValue) setTimeout(takeOpen, 300) });
  return { open, edit, byDrawing: () => alertsByDrawing(alerts, ticker), refresh, onChange: fn => { watchers.push(fn) } };
}
