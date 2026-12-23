/* EXEC-REFINE-23DEC D17 (the user 2026-12-23: "seharusnya alert page > klik alert > langsung buka layout yang ada alert
   drawingnya disitu"): one rule for every way an alert's chart is opened from outside the Terminal (the Alerts page's row and
   its Open chart, a toast's Open chart, a browser notification): the Terminal opens on the alert's ticker and timeframe, in
   the layout that holds its drawing or its indicator. The shell opens it (static/edge-app.js openAlertChart) and hands the
   Terminal this request on its frame (HAND, a property of the iframe element: it survives the frame's own reload and no
   other tab reads it); the Terminal opens the layout as its Layout menu does (terminal/src/app/layouts.ts takeAlert). */

export interface AlertChart { alert: string; ticker: string; tf: string | null; layout: string | null }

/** the property of the Terminal's frame that carries the request, and the message that tells an open Terminal to read it */
export const HAND = 'edgeAlert';
export const HAND_MESSAGE = 'alert-chart';
/** the session key naming the alert whose line the Terminal shows once its chart is there (terminal/src/app/alerts.ts) */
export const FOCUS_KEY = 'edge-alert-focus';
const TICKER = /^[A-Z0-9]{1,12}$/, LAYOUT = /^lay_[0-9a-f]{32}$/, TF = /^(?:\d{1,2}[mh]|[DWM])$/;

/** an alert's timeframe as the Terminal names it (1D, 1W, 1M are its D, W, M) */
export const terminalTf = (tf: string) => ({ '1D':'D', '1W':'W', '1M':'M' } as Record<string, string>)[tf] || tf;

const isRec = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
/** the layout an alert's conditions name: the one its drawing is in, else the one its indicator is in; null: none */
export function layoutOf(conditions: unknown): string | null {
  const all = Array.isArray(conditions) ? conditions.filter(isRec) : [];
  const named = [...all.map(c => isRec(c.drawing) ? c.drawing.layout_id : null),
    ...all.flatMap(c => Array.isArray(c.src) ? c.src.map((r: unknown) => isRec(r) ? r.layout_id : null) : [])];
  return named.find((l): l is string => typeof l === 'string' && LAYOUT.test(l)) ?? null;
}
/** the request of an alert ({alert_id, ticker, timeframe, conditions}, as /api/v1/alerts gives it); null when it names no
    ticker. A firing whose alert is gone has no conditions: no layout */
export function alertChart(a: unknown): AlertChart | null {
  if (!isRec(a) || typeof a.ticker !== 'string' || !TICKER.test(a.ticker)) return null;
  const tf = typeof a.timeframe === 'string' ? terminalTf(a.timeframe) : '';
  return { alert:typeof a.alert_id === 'string' ? a.alert_id : '', ticker:a.ticker, tf:TF.test(tf) ? tf : null, layout:layoutOf(a.conditions) };
}
