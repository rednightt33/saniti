/* EXEC-TERMINAL-ALERTS A6 (the user 2026-12-17: "di sebelah kanan terminal - ada fungsi watchlist (ini link ke watchlist
   page yang sudah ada, yang ada di watchlist page akan appear disini vice versa)"): the account's watchlists for the
   Terminal's Watchlist panel, the same lists the Watchlist page reads and writes (app/watchlist.py, /api/v1/watchlist), and
   the publisher's watchlist-stocks file for the figures (last close, the session's change). Through the one client of the
   account's saved objects (layoutsApi.ts savedClient: session, CSRF, a plan's refusal in its own words). */
import { savedClient } from './layoutsApi';

export interface ListTicker { ticker: string; position: number }
export interface WList { id: string; name: string; position: number; indicators: string[] | null; tickers: ListTicker[] }
export interface WLimit { name: string; value: number; unit: string; rule: string }
export interface StocksFile { prices_through: string; ticker: string[]; name: string[]; last: (number | null)[]; r1d: (number | null)[] }

const call = savedClient('/api/v1/watchlist', 'list');
export const watchlistApi = {
  lists: () => call<{ lists: WList[]; limits: WLimit[] }>('GET', '/lists'),
  create: (name: string, tickers: string[] = []) => call<{ list: WList }>('POST', '/lists', { name, tickers }),
  rename: (id: string, name: string) => call<{ list: WList }>('PATCH', `/lists/${encodeURIComponent(id)}`, { name }),
  remove: (id: string) => call<{ deleted: boolean }>('DELETE', `/lists/${encodeURIComponent(id)}`),
  add: (id: string, tickers: string[]) => call<{ added: string[]; already: string[]; list: WList }>('POST', `/lists/${encodeURIComponent(id)}/tickers`, { tickers }),
  drop: (id: string, ticker: string) => call<void>('DELETE', `/lists/${encodeURIComponent(id)}/tickers/${encodeURIComponent(ticker)}`),
  index: () => call<{ finished_at: string | null; files: Record<string, { sha256?: string; sha?: string }> }>('GET', '/index'),
  file: (name: string, sha: string) => call<StocksFile>('GET', `/file/${encodeURIComponent(name)}?sha=${encodeURIComponent(sha)}`),
};

/** A ticker's figures from the stocks file: the last close, its change against the session before and in percent. */
export function figuresOf(f: StocksFile | null): Map<string, { name: string; last: number | null; chg: number | null; pct: number | null }> {
  const out = new Map<string, { name: string; last: number | null; chg: number | null; pct: number | null }>();
  if (!f) return out;
  f.ticker.forEach((t, i) => {
    const last = f.last[i], r = f.r1d[i];
    const prev = typeof last === 'number' && typeof r === 'number' && r > -100 ? last / (1 + r / 100) : null;
    out.set(t, { name: f.name[i] ?? '', last: last ?? null, chg: prev === null || last === null ? null : last - prev, pct: r ?? null });
  });
  return out;
}
