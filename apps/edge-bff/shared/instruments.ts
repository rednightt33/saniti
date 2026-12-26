/* The instruments a search of EDGE lists, and which of them a typed text finds, best first: one rule for the Terminal's search (terminal/src/app/search.ts)
   and the search of a new tab (shared/workspace-tabs.ts). They were two copies until 2026-12-26; the coins came to the Terminal's alone (register UD715 b,
   the user: "Kerjakan pencarian koin"), as did the order of ERRORS M1108. What is listed comes from the published lists: another class of assets needs no
   line here. Pure: no DOM, no storage, no network. */
import { codeText, isAssetCode } from './instrument-code.ts';

/** one instrument: its code (BBRI, CRYPTO:BTC), its name, and what the search writes at the right (`place` or else `sector` above `market`). `group`: the
    market it stands under in the Terminal's choices. An instrument of the asset door is read by its `label`, the pair its prices are of as the exchange names
    it (BTCUSDT; UD714), and found by its own `symbol` (BTC) too; `decimals`: the ones its source writes its price with */
export interface Instrument { ticker: string; name: string; sector: string; market: string; group: string; place?: string; label?: string; symbol?: string; decimals?: number }
type Row = Record<string, any>;

/** the exchange's own market, the bonds', and the market of an asset whose list names none */
export const HOME_MARKET = 'IDX', BOND_MARKET = 'Fixed income', OTHER_MARKET = 'Other';
/** a pair as its exchange names it (BTCUSDT): a manifest from before 2026-12-26 writes the exchange before it (BINANCE:BTCUSDT; ERRORS M1166) */
export const pairText = (pair: unknown): string => typeof pair === 'string' ? codeText(pair) : '';
/** the decimals a source gives, or null for none (a price drawn with more than MOST_DECIMALS is beyond a number's own digits) */
const MOST_DECIMALS = 15;
export const decimalsOf = (n: unknown): number | null => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MOST_DECIMALS ? n : null;
/** a logo list's versions (sha256 prefix, as the image address carries it), by code */
export const logoVersions = (rows: Row[]): Record<string, string> => Object.fromEntries(rows.filter(r => r.sha256).map(r => [r.ticker, String(r.sha256).slice(0, 12)]));

const typeWord = (t?: string) => t === 'stock' || !t ? 'Equity' : t[0]!.toUpperCase() + t.slice(1);
/** EXEC-UNIVERSE-BROKER S1.4: a security that is no common share names itself ('etf' -> ETF); 'common' and 'Undefined' say nothing */
const detail = (i?: string | null) => i && i !== 'common' && i !== 'Undefined' ? String(i).toUpperCase() : '';
const sectorOf = (t: Row): string => t.sector && t.sector !== 'Undefined' ? t.sector : detail(t.instrument) || (t.type === 'index' ? 'Index' : 'Other');

/** the published lists as instruments: ref/tickers, then ref/fixed_income (a bond's upper line names its country), then the asset door's ref/assets
    (EXEC-CRYPTO-PAGES T2: its class as the list names it, and the exchange its candles come from) */
export function instrumentsOf(tickers: Row[], bonds: Row[], assets: Row[] = []): Instrument[] {
  const named = (r: Row) => typeof r?.ticker === 'string';
  return [
    ...tickers.filter(named).map(t => ({ ticker:t.ticker, name:t.name || t.ticker, sector:sectorOf(t), market:`${HOME_MARKET} · ${detail(t.instrument) || typeWord(t.type)}`, group:HOME_MARKET })),
    ...bonds.filter(named).map(b => ({ ticker:b.ticker, name:b.name || b.ticker, sector:BOND_MARKET, market:BOND_MARKET, group:BOND_MARKET, ...(b.country ? { place:String(b.country) } : {}) })),
    ...assets.filter(a => isAssetCode(a?.ticker)).map(a => {
      const symbol = a.symbol || codeText(a.ticker), market = a.market || OTHER_MARKET, decimals = decimalsOf(a.price_decimals);
      return { ticker:a.ticker, name:a.name || symbol, sector:market, market, group:market, ...(a.venue ? { place:String(a.venue) } : {}),
        label:pairText(a.pair) || symbol, symbol, ...(decimals === null ? {} : { decimals }) };
    }),
  ];
}
/** what a person reads as the instrument's ticker */
export const tickerText = (i: { ticker: string; label?: string }): string => i.label || i.ticker;

/** `rows` that a typed text finds, best first (ERRORS M1108: BUMI and Enter opened BBSS, whose company is Bumi Benowo Sukses Sejahtera): the ticker typed
    whole, tickers it starts, names with a word it starts, then every other row that holds the text (a company, a sector, a market). A person types the ticker
    they read, never an asset's code (CRYPTO:BTC): its pair or its own symbol. Equal rows keep the list's order; an empty text finds all. `read`: the
    instrument in a row */
export function findInstruments<T>(rows: readonly T[], query: string, read: (row: T) => Pick<Instrument, 'ticker' | 'name' | 'sector'> & Partial<Instrument>): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...rows];
  const rank = (i: ReturnType<typeof read>): number => {
    const t = tickerText(i).toLowerCase(), own = i.symbol?.toLowerCase();
    if (t === q || own === q) return 0;
    if (own?.startsWith(q) || t.startsWith(q)) return 1;
    if (` ${i.name.toLowerCase()}`.includes(` ${q}`)) return 2;
    return `${t} ${own || ''} ${i.name} ${i.sector} ${i.market || ''} ${i.place || ''}`.toLowerCase().includes(q) ? 3 : 4;
  };
  return rows.map((r, i) => ({ r, i, k:rank(read(r)) })).filter(x => x.k < 4).sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.r);
}
