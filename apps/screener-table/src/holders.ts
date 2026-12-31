/* What each broker holds of some stocks, at what price, and what it has won or lost with them (EXEC UD1141; ERRORS M1878, the user 2026-12-31: "keluarin top 3 broker yang nyangkut", "Data ini harusnya ada di modul broker P&L"): the rows of the Broker P&L page's own
   file, kept with the table by broker, period and kind of client (page-pnl.ts `beside`). The indicators pnl_* tell the same of a stock, for everybody or for one broker named beforehand; here the brokers are what is asked for: as the rows of the one table
   (free.ts), or by name beside each stock (top-brokers.ts).

   The AI Screener's page and the Terminal's chat have it; no route of the connector has (the user 2026-12-28: "Saya tidak mau data raw broker summary bisa ditarik melalui konektor."; tests/holders.test.ts holds that). */
import { CLASS } from './average.ts';
import { charge } from './charge.ts';
import { HELD, heldKey } from './page-pnl.ts';
import { Refused, type Screener } from './screen.ts';
import { shortSpan } from './words.ts';

export type Clients = 'Foreign' | 'Domestic';
/** the periods the page counts over, as a sentence and a head say them; without a word the page's own three months */
export const PERIOD: Record<string, [id: string, en: string]> = { '1m': ['1 bulan', '1 month'], '3m': ['3 bulan', '3 months'], '6m': ['6 bulan', '6 months'], ytd: ['tahun ini', 'this year'] }, USUAL_PERIOD = '3m';
const ACTION: Record<string, string> = { STOCK_SPLIT: 'stock split', REVERSE_SPLIT: 'reverse split', BONUS_SHARE: 'bonus share issue', RIGHT_ISSUE: 'rights issue', STOCK_DIVIDEND: 'stock dividend' };

export const periodOf = (S: Screener, x: unknown, at: string): string => {
  const p = x == null ? USUAL_PERIOD : String(x), there = (S.table.file.meta as any).held as Record<string, string | null> | undefined; if (!(p in PERIOD)) throw new Refused(at, `What brokers hold is counted over ${Object.values(PERIOD).map(y => y[1]).join(', ')}, and ${JSON.stringify(x)?.slice(0, 40)} is none of them. Write "period=3 months".`);
  if (!codesIn(S, heldKey(p, '')).length) throw new Refused(at, there ? 'What brokers hold is kept of the newest day alone.' : 'The figures of the Broker P&L page are not here yet. Ask again later.'); if (!there || !(p in there)) throw new Refused(at, 'The figures of the Broker P&L page for this period are not here yet. Ask again later.'); return p;
};
/** the first day of a period */
export const heldFrom = (S: Screener, period: string): string | null => (S.table.file.meta as any).held?.[period] ?? null;
/** The corporate action of a stock inside the period whose new number of shares the broker data does not carry yet: what its brokers paid would be of other shares than the price is (PRDA, 1 for 5 on 18 Dec 2026). Where the page's own list of them is not here, any day
    on which the stock's lots change their basis */
export function openAt(S: Screener, k: number, period: string): { ex: string; name: string } | null {
  const M = S.table.file.meta as any, t = S.stock(k).ticker, from = heldFrom(S, period) ?? '', x = M.held_open ? (M.held_open[t] ?? []).find((y: any) => y.ex > from && y.ex <= M.price) : ((d?: string) => d && { ex: d, type: '' })((M.basis?.[t] ?? []).find((d: string) => d > from)); return x ? { ex: x.ex, name: ACTION[x.type] ?? (x.type ? String(x.type).toLowerCase().replaceAll('_', ' ') : 'corporate action') } : null;
}

/** a broker over the stocks asked for: rupiah of the shares it holds at what it paid, what they stand above or below that, what it made on those it sold, and bought minus sold; `of`: the same of each stock it has traded */
export interface Holding { code: string; lots: number; paid: number; floating: number; taken: number; net: number; of: { k: number; lots: number; paid: number; floating: number; taken: number; net: number }[] }
/** the shares of a lot */
const LOT = 100;
export function holdings(S: Screener, ks: readonly number[], o: { period: string; clients?: Clients; type?: string; codes?: readonly string[] }): Holding[] {
  const T = S.table, want = new Uint8Array(S.n + 1), cls = S.classes(), pre = heldKey(o.period, ''), n = HELD.length, sides = o.clients ? [o.clients === 'Foreign' ? 0 : 1] : [0, 1], out: Holding[] = []; for (const k of ks) want[k] = 1; charge(20);
  for (const code of codesIn(S, pre)) {
    if (o.type && cls[code] !== CLASS[o.type] || o.codes && !o.codes.includes(code)) continue; const e = T.read(heldKey(o.period, code), 2 * n); if (!e) continue; const h: Holding = { code, lots: 0, paid: 0, floating: 0, taken: 0, net: 0, of: [] }; let seen = false;
    for (let j = 0; j < e.n; j++) { const k = e.t[j]; if (!want[k]) continue; const x = { k, lots: 0, paid: 0, floating: 0, taken: 0, net: 0 }; let had = false; for (const s of sides) { const v = (c: number) => e.v[(s * n + c) * e.n + j], lots = v(0); if (Number.isNaN(v(3)) && Number.isNaN(lots)) continue; seen = had = true; if (lots > 0 && v(1) > 0) { x.lots += lots; x.paid += lots * LOT * v(1); x.floating += v(2) || 0 } x.taken += v(3) || 0; x.net += v(4) || 0 } if (had) { h.lots += x.lots; h.paid += x.paid; h.floating += x.floating; h.taken += x.taken; h.net += x.net; h.of.push(x) } }
    if (seen) out.push(h);
  }
  return out;
}
const kept = new WeakMap<object, Map<string, string[]>>(), codesIn = (S: Screener, pre: string): string[] => { const f = S.table.file; let m = kept.get(f); if (!m) kept.set(f, m = new Map()); let xs = m.get(pre); if (!xs) m.set(pre, xs = Object.keys(f.index).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length)).sort()); return xs };
export const costOf = (x: { paid: number; lots: number }): number => x.lots ? x.paid / (x.lots * LOT) : NaN;
/** said of the stocks it is not told of. `one`: the answer is of it alone */
export const tornT = (xs: readonly { t: string; ex: string; name: string }[], one: boolean, now: string): string => { const at = (d: string) => shortSpan({ from: d, to: d }, now); return one ? `${xs[0].t}: what its brokers paid is not known here. Its ${xs[0].name} of ${at(xs[0].ex)} lies in this period, and the broker data is not yet on the new number of shares.` : `Left out: ${xs.slice(0, 6).map(x => `${x.t} (${x.name}, ${at(x.ex)})`).join(', ')}${xs.length > 6 ? ` and ${xs.length - 6} more` : ''}. The broker data is not yet on the new number of shares.` };
