/* The page's only data path: edge-bff's /api/strategy/v1 routes on this origin with this EDGE session (app/strategy.py). A read of the
   candles is answered again from the browser's cache while the engine has no newer one (ETag). */
import { accessText, edge, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { pageAhead, pageRead } from '../../shared/opening-ask.ts';
import type { LinkCode } from '../../shared/telegram-link.ts';
import { quiet } from './ai-money.ts';
import type { AiApi, AiEntry, AiReplay, AiState, AiTalks } from './ai-types.ts';
import type { Api, BarsAnswer, StatsAnswer, ThesisAnswer, ChartAnswer, Offer, OfferCoin, Past, Settings, State, Telegram } from './types.ts';

edge.ahead = pageAhead();
export const BASE = '/api/strategy/v1';
export class Said extends Error { code: string; field?: string; constructor(message: string, code = '', field?: string) { super(message); this.code = code; this.field = field } }
const OFFLINE = 'EDGE could not be reached. Check your connection; the page asks again by itself.', SIGNED_OUT = 'Your EDGE session ended. Sign in again, then open the Strategy Monitor.', SILENT = 'The Strategy Monitor did not answer. The page asks again by itself.';
const J = { accept: 'application/json' };
async function said<T>(r: Response): Promise<T> {
  let b: any = null; try { b = await r.json() } catch { b = null } if (r.ok) return b as T; if (r.status === 401) throw new Said(SIGNED_OUT, 'SIGNED_OUT');
  const x = readError(r.status, b, r.headers.get('Retry-After')); throw new Said(isAccessRefusal(x) ? accessText(x) ?? SILENT : typeof b?.error?.message === 'string' ? b.error.message : SILENT, b?.error?.code ?? '', b?.error?.field);
}
async function get<T>(path: string): Promise<T> { let r: Response; try { r = await pageRead(BASE + path, { credentials: 'same-origin', headers: J }) } catch { throw new Said(OFFLINE, 'OFFLINE') } return said<T>(r) }
async function send<T>(method: string, path: string, body: unknown = {}): Promise<T> { let r: Response; try { r = await edge.send(BASE + path, { method, headers: { ...J, 'content-type': 'application/json' }, body: JSON.stringify(body) }) } catch { throw new Said(OFFLINE, 'OFFLINE') } return said<T>(r) }
const q = (o: Record<string, string | number | null>) => '?' + Object.entries(o).filter(([, v]) => v !== null).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
export const api: Api & AiApi = {
  ai: () => get<AiState>('/ai').then(quiet),
  aiBars: (ticker, tf) => get<BarsAnswer>('/ai/bars' + q({ ticker, tf })),
  aiReplay: (trader, name, version) => get<AiReplay>('/ai/replay' + q({ trader, name, version })),
  aiEntry: (trader, trade) => get<AiEntry>('/ai/entry' + q({ trader, trade })),
  aiPause: (trader, paused) => send('POST', '/ai/pause', { trader, paused }),
  aiLimit: (trader, calls_per_day) => send('POST', '/ai/limit', { trader, calls_per_day }),
  aiCall: (trader, o) => send('POST', '/ai/call', { trader, ...o }),
  aiUncall: (trader, id) => send('POST', '/ai/uncall', { trader, id }),
  aiTalk: (trader, talk) => get<AiTalks>('/ai/talk' + q({ trader, talk })).then(quiet),
  aiSay: (trader, message, talk, about) => send('POST', '/ai/say', { trader, message, ...(talk ? { talk } : {}), ...(about ? { about } : {}) }),
  aiTheme: (trader, o) => send('POST', '/ai/theme', { trader, ...o }),
  state: () => get<State>('/state'),
  past: () => get<Past>('/trades'),
  bars: (ticker, trade) => get<BarsAnswer>('/bars' + q(trade === null ? { ticker } : { trade })),
  stats: (ticker, setup) => get<StatsAnswer>('/stats' + q({ ticker, setup })), thesis: setup => get<ThesisAnswer>('/thesis' + q({ setup })),
  chart: (ticker, setup, trade) => get<ChartAnswer>('/chart' + q(trade === null ? { ticker, setup } : { trade })),
  save: (settings: Settings, revision) => send('PUT', '/settings', { settings, revision }),
  pause: (side, paused) => send('POST', '/pause', { side, paused }),
  adjust: (id, stop, target) => send('POST', '/levels', { id, stop, target }),
  trade: (ticker, setup, on) => send('POST', '/trade', { ticker, setup, on }),
  offer: (trader, name) => get<Offer>('/added/offer' + q({ trader, name })),
  count: (trader, name, ticker) => get<OfferCoin>('/added/count' + q({ trader, name, ticker })),
  add: o => send('POST', '/added', o),
  takeOff: setup => send('DELETE', '/added' + q({ setup })),
  telegram: () => get<Telegram>('/telegram'),
  telegramLink: () => send<LinkCode>('POST', '/telegram/link'),
  telegramTest: () => send('POST', '/telegram/test'),
  telegramOff: () => send<Telegram>('DELETE', '/telegram'),
  async ask(path, body) { try { const r = await edge.send(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { ok: r.ok, status: r.status, text: await r.text() } } catch { return { ok: false, status: 0, text: '' } } },
  // the shell opens a page only for its own frame (static/edge-app.js "edge-nav"); the Terminal opens on the ticker stored here
  terminal: ticker => { try { localStorage.setItem('ml.symbol', ticker) } catch { /* storage off: the Terminal opens on its own */ } try { parent.postMessage({ type: 'edge-nav', route: 'terminal', tf: '5m' }, location.origin) } catch { /* not framed */ } },
};
