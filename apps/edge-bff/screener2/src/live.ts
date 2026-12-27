/* The page's questions over HTTP: edge-bff (app/screener2.py) checks the session and the right to the tab, then asks the Screener's service
   (apps/screener-table/CONTRACT.md). Every read goes through the shell's door (shared/opening-ask.ts), every write through the session client. */
import { pageAhead, pageRead } from '../../shared/opening-ask.ts';
import { companyName } from '../../shared/company-name.ts';
import { accessText, edge, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { issuerLogoSrc, readIssuerLogos } from '../../shared/issuer-logos.ts';
import { warmDelay } from '../../shared/warming.ts';
import { FULL, type May } from './rights.ts';
import { Said, type Answer, type Api, type Ask, type Catalog, type Edge, type Meta, type Row } from './api.ts';

edge.ahead = pageAhead();
export const BASE = '/api/screener2/v1', LISTS = '/api/v1/watchlist/lists', TERMINAL_SYMBOL = 'ml.symbol';
const OFFLINE = 'The Screener could not reach EDGE. Check your connection, then try again.', SIGNED_OUT = 'Your EDGE session ended. Sign in again, then open the Screener.', SILENT = 'The Screener did not answer. Try again in a minute.';
async function said<T>(r: Response): Promise<T> {
  let b: any = null; try { b = await r.json() } catch { b = null } if (r.ok) return b as T; if (r.status === 401) throw new Said(SIGNED_OUT);
  const x = readError(r.status, b, r.headers.get('Retry-After')); throw new Said(isAccessRefusal(x) ? accessText(x) ?? SILENT : typeof b?.error?.message === 'string' ? b.error.message : SILENT, x.code, x.retryAfter, r.status === 404);
}
const J = { accept: 'application/json' };
async function get<T>(url: string): Promise<T> { let r: Response; try { r = await pageRead(url, { credentials: 'same-origin', headers: J }) } catch { throw new Said(OFFLINE) } return said<T>(r) }
async function send<T>(method: string, url: string, body?: unknown): Promise<T> { let r: Response; try { r = await edge.send(url, { method, headers: body === undefined ? J : { ...J, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }) } catch { throw new Said(OFFLINE) } return r.status === 204 ? undefined as T : said<T>(r) }
/** the shared rule of a service that is starting or still preparing (shared/warming.ts): asked again after the wait it names, two minutes in all, then
    told; meanwhile the page says so (`preparing`). Any other refusal is told at once */
let preparing = () => {}; export const onPreparing = (fn: () => void) => { preparing = fn };
async function warm<T>(ask: () => Promise<T>): Promise<T> {
  for (let waited = 0; ;) try { return await ask() } catch (e) { const ms = e instanceof Said ? warmDelay(e.code, e.after, waited) : null; if (ms === null) throw e; preparing(); waited += ms; await new Promise(r => setTimeout(r, ms)) }
}
const read = <T>(path: string) => warm(() => get<T>(BASE + path)), post = <T>(path: string, body: unknown) => warm(() => send<T>('POST', BASE + path, body));
/** what the server reads of a screen: a page's own marks (a condition switched on, "today only") stay here */
export const wire = (a: Ask) => ({ ...(a.shape ? { shape: a.shape } : {}), logic: a.logic, need: a.logic === 'some' ? a.need : 1, uni: a.uni, conds: a.conds.map(c => ({ id: c.id, i: c.i, f: c.f, op: c.op, v: c.v, v2: c.v2, n: c.n, p: c.p, sh: c.sh, br: c.br, two: c.two, pick: c.pick, tf: c.tf, ...(c.avg ? { avg: c.avg } : {}), ...(c.g ? { g: c.g } : {}) })) });
/** "24 Dec, 07:42 WIB" of an ISO time */
export const wib = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(d) + ' WIB' };
const named = <T extends Row | null>(r: T): T => (r ? { ...r, name: companyName(r.name ?? null) } : r);
export const api: Api & { catalog(): Promise<Catalog> } = {
  catalog: () => read<Catalog>('/catalog'),
  meta: async (liquid, back = 0) => { const m = await read<Meta>(`/meta?liquid=${liquid ? 1 : 0}${back ? `&radar_day=${back}` : ''}`); return { ...m, published: wib(m.published) } },
  screen: a => post<Answer>('/screen', wire(a)).then(x => ({ ...x, rows: x.rows.map(named) })), counts: xs => post<number[]>('/counts', xs.map(wire)),
  why: (t, a) => post<Row | null>('/why', { ticker: t, ask: wire(a) }).then(named), find: q => read<[string, string][]>(`/find?q=${encodeURIComponent(q)}`).then(xs => xs.map(([t, n]) => [t, companyName(n ?? null)])),
};
/** the star is the first list of the account's Watchlist page, as on the current Screener; without one it is made with the first star */
type List = { id: string; tickers: (string | { ticker: string })[] };
/** undefined: not read yet, so nothing is known of the account's lists and none is made */
let list: List | null | undefined;
const first = async () => { list = (await get<{ lists?: List[] }>(LISTS)).lists?.[0] ?? null; return list?.tickers.map(t => typeof t === 'string' ? t : t.ticker) ?? [] };
async function mark(ts: string[], on: boolean): Promise<void> {
  if (!on) return void (list && await Promise.all(ts.map(t => send('DELETE', `${LISTS}/${list!.id}/tickers/${encodeURIComponent(t)}`))));
  if (list) await send('POST', `${LISTS}/${list.id}/tickers`, { tickers: ts }); else list = (await send<{ list: List }>('POST', LISTS, { name: 'Watchlist', tickers: ts })).list;
}
export const around: Edge = {
  watched: () => first(),
  // a list deleted, or made, on another page since: the lists are read again and the star is put where they are now
  watch: async (ts, on) => { if (list === undefined) await first(); try { await mark(ts, on) } catch (e) { if (!(e instanceof Said) || !e.gone) throw e; await first(); await mark(ts, on) } },
  // the shell opens a page only for its own frame (static/edge-app.js, "edge-nav"); the Terminal opens on the symbol it finds here
  terminal: t => { try { localStorage.setItem(TERMINAL_SYMBOL, t) } catch { /* storage off: its own symbol */ } try { parent.postMessage({ type: 'edge-nav', route: 'terminal' }, location.origin) } catch { /* not framed */ } },
  logos: () => readIssuerLogos(() => get('/api/terminal/v1/reference/logos')), logoSrc: issuerLogoSrc,
};
/** what the account may do here, as the session says it (the server decides again at every question); before a session is read nothing is held back */
export const may = (): May => {
  if (!edge.access()) return FULL;
  const n = (k: string, most: number) => { const v = edge.limit(k); return typeof v === 'number' ? Math.min(v, most) : most };
  return { presets: edge.can('screener2.run_presets'), filters: edge.can('screener2.change_filters'), rows: typeof edge.limit('screener2.rows') === 'number', conditions: n('screener2.conditions', FULL.conditions), saved: n('screener2.saved_screens', FULL.saved), backtest: edge.can('backtest.view') };
};
export const known = (): Promise<unknown> => edge.session().catch(() => null);
