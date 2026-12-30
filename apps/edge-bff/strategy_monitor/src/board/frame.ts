/* EXEC-INDICATOR-BOARD stage 3: one picture of the tab, from the coins and what the page shows. Pure: the worker (worker.ts) gives it both. */
import { TIMEFRAMES } from '../../../terminal/src/app/lab/board/coin.ts';
import type { Feed, Need } from '../../../terminal/src/app/lab/board/feed.ts';
import { alsoColumn, type Column, HOME, ruleOf } from './model.ts';
import type { Frame, Want } from './protocol.ts';
import type { Sheet } from './sheet.ts';

const DAY = 86400, HOUR = 3600;
/** what the files are asked for: every column of every ticker it is shown for, the conditions beside it, and the chart's own candles. A contract's column asks nothing of a coin without one.
    Of each as far back as it is read: the candles it may still say Y of and those of the last day (Latest, the 24h map); under the chart those it opens with */
export function needsOf(w: Want, sheet: Sheet): Need[] {
  const needs: Need[] = [], add = (ticker: string, c: Pick<Column, 'key' | 'tf' | 'p' | 'also'>, back: number) => {
    needs.push({ ticker, key: c.key, tf: c.tf, p: c.p, back }); for (const a of c.also) { const o = alsoColumn(a); needs.push({ ticker, key: o.key, tf: o.tf, p: o.p, back: Math.ceil((back + 1) * TIMEFRAMES[c.tf] / TIMEFRAMES[o.tf]) }) } };
  for (const ticker of w.tickers) for (const column of w.columns) if (sheet.shown(column, ticker)) {
    const c = ruleOf(column, ticker); add(ticker, c, Math.max(c.keep, DAY / TIMEFRAMES[c.tf] - 1)); if (w.pick?.ticker === ticker && w.pick.u === c.u) add(ticker, { ...c, tf: w.tf ?? c.tf }, HOME);
  }
  return needs.length ? needs : w.tickers.map(ticker => ({ ticker, key: 'ema', tf: '5m', p: {}, back: 0 }));       // a table without a column still says each ticker's price
}
let before = '';
/** `now` in seconds. The chart is sent only when it changed: what it draws is most of a picture's weight */
export function frameOf(w: Want, sheet: Sheet, feed: Pick<Feed, 'state' | 'link'>, now: number, again = false): Frame {
  sheet.begin(); const cells: Frame['cells'] = {}, about: Frame['about'] = {}; for (const t of w.tickers) { about[t] = sheet.about(t, now); for (const c of w.columns) cells[`${c.u}|${t}`] = sheet.cell(c, t, () => feed.state(t, c.tf), w.now) }
  const pick = w.pick, column = pick && w.columns.find(c => c.u === pick.u), from = Math.floor(now / HOUR) * HOUR - 23 * HOUR, tf = column && (w.tf ?? column.tf);
  const key = column ? JSON.stringify([pick.ticker, ruleOf(column, pick.ticker), tf, sheet.coins.get(pick.ticker)?.version, feed.state(pick.ticker, tf!)]) : '', same = key === before && !again; before = key;
  const all = Object.values(cells); return { of: w.id, about, cells, wait: all.filter(q => q.s === 'wait').length, lost: all.filter(q => q.s === 'lost').length, events: w.list === 'ev' ? w.columns.flatMap(c => w.tickers.flatMap(t => sheet.events(c, t, now - DAY))) : null,
    map: w.list === 'map' && column ? { u: column.u, from, rows: w.tickers.map(t => sheet.hours(column, t, from, now, () => feed.state(t, column.tf))).filter(r => r !== null) } : null,
    detail: column ? sheet.detail(column, pick.ticker) : null, ...(same ? {} : { drawn: column ? sheet.drawn(column, pick.ticker, tf!) : null }), priced: Math.max(0, ...[...sheet.coins.values()].map(c => c.priced())), link: feed.link };
}
