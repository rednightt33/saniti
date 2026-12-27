/* EXEC-CORP-ACTION F5: the page's pure functions (the tests' target): today in WIB, each event's status, the Remarks
   figure the status picks, the filters, the one-column sort's order and the history of a stock. They read the publisher's
   corp_actions-events file (types.ts) and compute nothing else: every figure is the file's (CORP_ACTION_FORMULAS.md). */
import { companyName } from '../../shared/company-name.ts';
import { MINUS, num as fixed, pct, price } from '../../shared/fmt.ts';          // rule 7 (EXEC-UI-CONSISTENCY decision 7)
import { orderRows, sortClick } from '../../shared/table-sort.ts';                   // T9 multiple (UI-ENHANCE-BATCH 8)
import type { CorpDoc, N, S } from './types.ts';
import { W } from './words.ts';

/* ---------- dates and numbers (en-US digits, U+2212 minus: the design system's rule 7, shared/fmt.ts) ---------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** "9 Nov 26", or "9 Nov" without the year */
export const fd = (s: S | undefined, yr = true) => { if (!isDate(s)) return ''; const [Y, M, D] = s.split('-'); return `${+D} ${MON[+M - 1]}` + (yr ? ` ${Y.slice(2)}` : '') };
/** "9 Nov 2026" */
export const fdl = (s: S | undefined) => { if (!isDate(s)) return ''; const [Y, M, D] = s.split('-'); return `${+D} ${MON[+M - 1]} ${Y}` };
/** "Mon 9 Nov" */
export const fdw = (s: S | undefined) => (isDate(s) ? `${WD[new Date(s + 'T00:00:00Z').getUTCDay()]} ${fd(s, false)}` : '');
/** a figure the source gives with its own decimals, at most `dp`, trailing zeros dropped: a ratio "1 : 5", "2.5 : 1", an
    amount per share "432", "12.5", "0.0125" (a format shared/fmt.ts has no copy of: its num keeps every decimal). en-US
    digits and the U+2212 minus of rule 7; one Intl formatter per decimals (a toLocaleString call builds a new one each
    time: 1.1 s more over the file's 20,000 rows, measured 2026-12-12); '' for none */
const DEC = new Map<number, Intl.NumberFormat>();
export const dec = (v: N | undefined, dp = 2) => {
  if (!isNum(v)) return '';
  let f = DEC.get(dp); if (!f) DEC.set(dp, (f = new Intl.NumberFormat('en-US', { maximumFractionDigits: dp })));
  return (v < 0 ? MINUS : '') + f.format(Math.abs(v));
};
/** a count with thousands commas ("1,250,000"); '' for none */
export const count = (v: N | undefined) => (isNum(v) ? fixed(v, 0) : '');
export { fixed, pct, price };
/** "Rp 432", "USD 0.0123" (a per-share amount keeps its decimals: the shared rp rounds below Rp 1 million) */
export const money = (v: N, cur: S) => (isNum(v) ? (cur && cur !== 'IDR' ? `${cur} ${dec(v, 4)}` : `Rp ${dec(v, 2)}`) : '');

/** today's date in Jakarta (WIB, UTC+7 all year: Indonesia keeps no summer time) */
export const todayWIB = (now: Date = new Date()) => new Date(now.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
/** the WIB date of a timestamp the publisher writes (ISO with its offset), or the text's own date part */
export function dateWIB(ts: S): S {
  if (!ts) return null;
  const s = String(ts), t = Date.parse(s), day = /^\d{4}-\d{2}-\d{2}/.exec(s)?.[0] ?? null;
  if (day === s) return s;
  return Number.isFinite(t) ? todayWIB(new Date(t)) : day;
}
/** the date m months before (or after) an ISO date, the day kept inside the target month (31 Mar − 1M = 28 or 29 Feb) */
export function addMonths(s: string, m: number) {
  const [Y, M, D] = s.split('-').map(Number), t = Y * 12 + (M - 1) + m, y = Math.floor(t / 12), mo = t - y * 12;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return `${String(y).padStart(4, '0')}-${String(mo + 1).padStart(2, '0')}-${String(Math.min(D, last)).padStart(2, '0')}`;
}

/* ---------- event kinds: the file's types, a structured warrant apart; a type the page does not know shows by its name ---------- */
export type Cat = 'pay' | 'shr' | 'own' | 'dis' | 'oth';
export interface KindInfo { label: string; short?: string; code: string; cat: Cat; icon: string }
export const STRUCTURED = 'STRUCTURED_WARRANT';
export const KNOWN: Record<string, KindInfo> = {
  DIVIDEND: { label: 'Dividend', code: 'DIV', cat: 'pay', icon: 'DIVIDEND' },
  BONUS_SHARE: { label: 'Bonus share', code: 'BON', cat: 'pay', icon: 'BONUS_SHARE' },
  STOCK_DIVIDEND: { label: 'Stock dividend', code: 'SDV', cat: 'pay', icon: 'BONUS_SHARE' },
  STOCK_SPLIT: { label: 'Stock split', code: 'SPL', cat: 'shr', icon: 'STOCK_SPLIT' },
  REVERSE_SPLIT: { label: 'Reverse split', code: 'REV', cat: 'shr', icon: 'REVERSE_SPLIT' },
  RIGHT_ISSUE: { label: 'Rights issue', code: 'RI', cat: 'shr', icon: 'RIGHT_ISSUE' },
  WARRANT: { label: 'Warrant', code: 'WAR', cat: 'shr', icon: 'WARRANT' },
  [STRUCTURED]: { label: 'Structured warrant', code: 'SW', cat: 'shr', icon: 'SWARRANT' },
  TENDER_OFFER: { label: 'Tender offer', code: 'TO', cat: 'own', icon: 'TENDER_OFFER' },
  // the type panel's label is the user's prototype's "AGM / EGM" (ca-check1 V-7: the long name was cut at the panel's width)
  RUPS: { label: 'Shareholder meeting', short: 'AGM / EGM', code: 'GMS', cat: 'dis', icon: 'RUPS' },
  PUBLIC_EXPOSE: { label: 'Public expose', code: 'PE', cat: 'dis', icon: 'PUBLIC_EXPOSE' },
};
export const CATS: Cat[] = ['pay', 'shr', 'own', 'dis', 'oth'];
/** the order of the known kinds in the type panel and in a grouped sort */
const ORDER = Object.keys(KNOWN);
/** off when the page opens (the prototype's default): structured warrants keep Running from being mostly theirs (D16) */
export const DEFAULT_OFF = new Set([STRUCTURED, 'RUPS', 'PUBLIC_EXPOSE']);
/** "STOCK_BUYBACK" -> "Stock buyback" (a type the page does not know shows by its own name, D9) */
export const humanize = (code: string) => { const s = code.replace(/_+/g, ' ').trim().toLowerCase(); return s ? s[0].toUpperCase() + s.slice(1) : code };
export const kindInfo = (k: string): KindInfo => KNOWN[k] ?? { label: humanize(k), code: k.replace(/[^A-Z0-9]/gi, '').slice(0, 3).toUpperCase() || '?', cat: 'oth', icon: 'OTHER' };
const kindOrder = (k: string) => { const i = ORDER.indexOf(k); return i < 0 ? ORDER.length : i };

/* ---------- the rows ---------- */
export type Status = 'up' | 'run' | 'past';
export const STATUSES: Status[] = ['up', 'run', 'past'];
export interface Remark {
  g: 1 | 2 | 3;               // the figure: 1 dividend yield, 2 tender premium, 3 bonus shares (a sort never mixes them)
  v: number | null;           // the figure shown, or null when hidden
  main: string;               // "Yield 2.27%", "−35.6% discount", "+3.3% shares", or "—"
  sub: string;                // "vs close 17 Apr 20", or the short reason under a dash
  tip: string;                // the whole sentence (its basis, or why it is hidden)
  hidden: boolean;
  tone?: 'up' | 'down';
  check?: boolean;            // a tender discount below TENDER_CHECK_BELOW: shown with "check the terms" (UD104 B)
}
/** EXEC-SELECT-HOVER UD104 "go with B" (the user 2026-11-30): a tender premium below -80 % is shown with a mark that asks to
    check the offer's terms (ca-check1 D-5: 19 of 217 figures, PACK -98.15 %; the arithmetic is right, the terms are rare) */
export const TENDER_CHECK_BELOW = -80;
export interface Ev {
  i: number; t: string; type: string; kind: string; ins: S; d: string; role: S;
  cum: S; ex: S; rec: S; pay: S; st: S; en: S; amt: N; cur: S; ro: N; rn: N; ef: S; ee: S; pct: N; sh: N; time: S; venue: S;
  isNew: boolean; outside: boolean; name: S;
  last: string;               // the latest of pay, end, exercise end and key date
  status: Status;
  value: [string, string];
  period: [string, string];
  detail: string;
  remark: Remark | null;
  hay: string;                // the keyword search's text (lower case)
  nameU: string;
}

/** Upcoming: the key date after today. Running: the key date passed (or today), and the latest of payment, period end,
    exercise end and key date is today or later. Past: everything else. (The user's decision, EXEC-CORP-ACTION.) */
export function statusOf(e: { d: string; pay: S; en: S; ee: S }, today: string): Status {
  if (e.d > today) return 'up';
  return latest(e) >= today ? 'run' : 'past';
}
export const latest = (e: { d: string; pay: S; en: S; ee: S }) => [e.pay, e.en, e.ee, e.d].filter(isDate).sort().pop() as string;

/** a ratio as the source gives it; one written in whole share counts ("691,000,000,000 : 2,397,134,055", wider than any cell) reads
    per one share of its smaller side ("288.2609 : 1"), the counts themselves in the cell's tooltip (ratioCounts): a figure is never cut
    (KNOWN SLOP KS-01, the check of 2026-12-23) */
const COUNTS = 1e6;
export const ratio = (ro: N, rn: N) => {
  if (!isNum(ro) || !isNum(rn)) return '';
  const one = Math.max(ro, rn) >= COUNTS && Math.min(ro, rn) > 0 ? Math.min(ro, rn) : 1;
  return `${dec(ro / one, 4)} : ${dec(rn / one, 4)}`;
};
export const ratioCounts = (ro: N, rn: N) => (isNum(ro) && isNum(rn) && Math.max(ro, rn) >= COUNTS ? `${dec(ro, 4)} : ${dec(rn, 4)}` : '');
/** the amount the cells show: a positive one (the source writes 0 for an amount it does not give: ca-check1 I-20) */
export const amountOf = (v: N): N => (isNum(v) && v > 0 ? v : null);
export function valueOf(e: Pick<Ev, 'kind' | 'amt' | 'cur' | 'ro' | 'rn' | 'pct'>): [string, string] {
  const m = money(amountOf(e.amt), e.cur), r = ratio(e.ro, e.rn), V = W.value;
  switch (e.kind) {
    case 'DIVIDEND': return m ? [m, V.perShare] : ['', ''];
    case 'BONUS_SHARE': case 'STOCK_SPLIT': case 'REVERSE_SPLIT': case 'STOCK_DIVIDEND': return r ? [r, V.oldNew] : m ? [m, V.perShare] : ['', ''];
    case 'RIGHT_ISSUE': return m ? [m, r ? V.rights(r) : V.exercise] : r ? [r, V.rights(V.oldNew)] : ['', ''];
    case 'WARRANT': case STRUCTURED: return m ? [m, V.exercise] : r ? [r, V.oldNew] : ['', ''];
    case 'TENDER_OFFER': return m ? [m, isNum(e.pct) ? V.ofShares(dec(e.pct, 4)) : V.offer] : ['', ''];
    case 'RUPS': case 'PUBLIC_EXPOSE': return ['', ''];
    default: return m ? [m, V.amount] : r ? [r, V.oldNew] : ['', ''];
  }
}
/** a meeting's time as the source writes it; "10:00" or "10.00.00" read as "10:00 WIB" (the source's times are WIB) */
export function timeText(s: S) {
  const t = (s || '').trim();
  const m = t.match(/^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?$/);
  return m ? `${m[1].padStart(2, '0')}:${m[2]} WIB` : t;
}
export const range = (a: S, b: S) => (isDate(a) && isDate(b) ? `${fd(a, a.slice(0, 4) !== b.slice(0, 4))} – ${fd(b)}` : isDate(a) ? W.period.from(fd(a)) : isDate(b) ? W.period.to(fd(b)) : '');
export function periodOf(e: Pick<Ev, 'kind' | 'st' | 'en' | 'ef' | 'ee'>): [string, string] {
  const r = range(e.st, e.en), P = W.period;
  switch (e.kind) {
    case 'RIGHT_ISSUE': return [r, r ? P.rights : ''];
    case 'WARRANT': case STRUCTURED: { const x = range(e.ef, e.ee); return [r, x ? P.exercise(x) : r ? P.trading : ''] }
    case 'TENDER_OFFER': return [r, r ? P.offer : ''];
    case 'RUPS': case 'PUBLIC_EXPOSE': return ['', ''];
    default: return [r, ''];
  }
}
/** the Event column's second line: the structured warrant's code, a meeting's time and venue (D11: two meetings of one day
    differ by them), else the value; never a fiscal year (D12: the source has none) */
export function detailOf(e: Pick<Ev, 'kind' | 'ins' | 'time' | 'venue' | 'value' | 'sh'>): string {
  if (e.kind === STRUCTURED) return [e.ins, e.value[0]].filter(Boolean).join(' · ');
  if (e.kind === 'RUPS' || e.kind === 'PUBLIC_EXPOSE') return [timeText(e.time), (e.venue || '').trim()].filter(Boolean).join(' · ');
  if (e.kind === 'DIVIDEND') return e.value[0] ? `${e.value[0]} ${e.value[1]}` : '';
  if (e.kind === 'TENDER_OFFER') return [e.value[0], isNum(e.sh) ? W.shares(count(e.sh)) : ''].filter(Boolean).join(' · ');
  return [e.value[0], e.value[1]].filter(Boolean).join(' · ');
}

/** the short label and the sentence of a hidden figure (CORP_ACTION_FORMULAS.md section 6) */
export function reasonOf(status: S): [string, string] {
  const s = status || 'none';
  return [W.reasonShort[s] ?? s.replace(/_/g, ' '), W.reason[s] ?? W.unknownReason(s)];
}
/** The Remarks figure of a payout event, chosen by its status (the user's decisions UD93, EXEC-CORP-ACTION): a past event
    shows the file's figure on the price traded that day (day_*: the cum date's close for a dividend, the offer period
    end's for a tender), an upcoming or running one the figure on the last close (last_*); a bonus share its new shares per
    100 held. A status other than ok shows a dash with its reason. No other figure is computed. */
/** how old a close a figure may stand on, in calendar days (public.corporate_action_payout: `ref_date - 10`) */
export const STALE_DAYS = 10;
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export function remarkOf(doc: CorpDoc, i: number, kind: string, status: Status, outside: boolean): Remark | null {
  const R = W.remark;
  if (kind === 'BONUS_SHARE') {
    const b = doc.bonus?.[i], ro = doc.ro[i], rn = doc.rn[i];
    // "2,401 new per 304,890 held" is wider than the cell: per one new share there, the counts in the tooltip
    const one = isNum(ro) && isNum(rn) && ro >= 1e5 && rn > 0 ? rn : 1;
    if (isNum(b)) { const v = `${fixed(b, 1)}%`; return { g: 3, v: b, main: R.bonus(v), sub: isNum(ro) && isNum(rn) ? R.bonusSub(dec(rn / one, 4), dec(ro / one, one > 1 ? 1 : 4)) : '', tip: isNum(ro) && isNum(rn) ? R.bonusTip(dec(rn, 4), dec(ro, 4), v) : R.bonus(v), hidden: false } }
    return { g: 3, v: null, main: '—', sub: W.reasonShort.no_ratio, tip: R.hidden(R.what.BONUS_SHARE, R.noRatio), hidden: true };
  }
  if (kind !== 'DIVIDEND' && kind !== 'TENDER_OFFER') return null;
  const g = kind === 'DIVIDEND' ? 1 : 2, what = R.what[kind];
  const hide = (s: string): Remark => { const [short, why] = reasonOf(s); return { g, v: null, main: '—', sub: short, tip: R.hidden(what, why), hidden: true } };
  if (outside) return hide('outside');
  const past = status === 'past', p = past ? 'day' : 'last';
  let s = (doc as any)[`${p}_s`]?.[i] as S;
  const v = (doc as any)[`${p}_v`]?.[i] as N, d = (doc as any)[`${p}_d`]?.[i] as S, c = (doc as any)[`${p}_c`]?.[i] as N;
  // ca-check1 D-1: a file before the function's fix calls "upcoming" a reference day the stock's prices stop before; the
  // event's own status (from today) says that day has passed, so the figure is hidden for want of a price
  if (past && s === 'upcoming') s = 'no_price';
  /* an upcoming event's figure stands on the last close, which must be the market's: a stock whose prices stopped (a suspension) has none
     to stand on, by the rule of a past event's reference day (no close in the STALE_DAYS before it; check round agents_20261226-all-r1 B6-F1:
     IBST's yield on a close of eight months before) */
  if (!past && s === 'ok' && isDate(d) && isDate(doc.prices_through) && daysFrom(d, doc.prices_through) > STALE_DAYS) s = 'no_price';
  if (s !== 'ok' || !isNum(v)) return hide(s === 'ok' ? 'none' : s);
  const sub = past ? R.vsClose(fd(d)) : R.vsLast(fd(d)), amt = money(doc.amt[i], doc.cur[i]), cl = price(c);
  const basis = past ? basisOf(doc, i, kind, d) : '';
  if (g === 1) { const t = `${fixed(v, 2)}%`; return { g, v, main: R.yield(t), sub, tip: R.yieldTip(amt, cl, fdl(d), past, t, basis), hidden: false } }
  const t = pct(v, 1), word = R.premium(t, v >= 0), check = v < TENDER_CHECK_BELOW;
  const tip = R.premiumTip(amt, cl, fdl(d), past, word, basis) + (check ? ' ' + R.checkTip : '');
  return { g, v, main: word, sub, tip, hidden: false, tone: v >= 0 ? 'up' : 'down', ...(check ? { check } : {}) };
}
/** what the reference session of a past figure was (ca-check1 I-5, D-2): the cum date (or the offer period's end) itself,
    or the last close before it (a holiday, a suspension), or, for a dividend the source gives no cum date, the last close
    before the ex date; the date the figure used is named either way */
export function basisOf(doc: CorpDoc, i: number, kind: string, used: S): string {
  const B = W.remark.basis, cum = col<S>(doc, 'cum', i), ex = col<S>(doc, 'ex', i), en = col<S>(doc, 'en', i);
  if (kind === 'TENDER_OFFER') return isDate(en) && used !== en ? B.beforeEnd(fdl(en)) : B.end;
  if (isDate(cum)) return used === cum ? B.cum : B.beforeCum(fdl(cum));
  return isDate(ex) ? B.beforeEx(fdl(ex)) : B.cum;
}

const col = <T>(doc: CorpDoc, k: string, i: number): T => ((doc as any)[k]?.[i] ?? null) as T;
/** a company name for the search: upper case, without the legal words every name carries ("PT", "Tbk"; ca-check1 I-1:
    "PT" or "Tbk" alone matched every company) */
export const nameKey = (name: S) => ` ${(name || '').toUpperCase()} `.replace(/[^A-Z0-9&]+/g, ' ').replace(/ (PT|TBK|PERSERO|PERSERODA)(?= )/g, ' ').replace(/\s+/g, ' ').trim();
/** the file's rows `from` to `to` (every row by default) as the page's events, for today's date; a range is how the rows the
    older part added are built, in slices (ERRORS M653 item 5) */
export function buildRows(doc: CorpDoc, today: string, from = 0, to = Infinity): Ev[] {
  const out: Ev[] = [], n = Math.min(doc.t?.length ?? 0, to);
  for (let i = from; i < n; i++) {
    const t = doc.t[i], type = doc.type[i], d = doc.d[i];
    if (!t || !type || !isDate(d)) continue;
    const ins = col<S>(doc, 'ins', i), kind = type === 'WARRANT' && ins ? STRUCTURED : type;
    const stock = doc.stocks?.[t], outside = !stock, name = stock ? companyName(stock[0] ?? null) : null;
    const e = {
      i, t, type, kind, ins, d, role: col<S>(doc, 'role', i),
      cum: col<S>(doc, 'cum', i), ex: col<S>(doc, 'ex', i), rec: col<S>(doc, 'rec', i), pay: col<S>(doc, 'pay', i), st: col<S>(doc, 'st', i), en: col<S>(doc, 'en', i),
      amt: col<N>(doc, 'amt', i), cur: col<S>(doc, 'cur', i), ro: col<N>(doc, 'ro', i), rn: col<N>(doc, 'rn', i), ef: col<S>(doc, 'ef', i), ee: col<S>(doc, 'ee', i),
      pct: col<N>(doc, 'pct', i), sh: col<N>(doc, 'sh', i), time: col<S>(doc, 'time', i), venue: col<S>(doc, 'venue', i),
      isNew: col<number>(doc, 'new', i) === 1, outside, name,
    } as Ev;
    e.last = latest(e);
    e.status = statusOf(e, today);
    e.value = valueOf(e);
    e.period = periodOf(e);
    e.detail = detailOf(e);
    e.remark = remarkOf(doc, i, kind, e.status, outside);
    const info = kindInfo(kind);
    e.hay = [info.label, info.short, type, kind, ins, e.venue, e.time, W.roles[e.role || ''] || e.role].filter(Boolean).join(' ').toLowerCase();
    e.nameU = nameKey(name);
    out.push(e);
  }
  return out;
}

/** the kinds present in the file, by group, in the panel's order: the file's `types` (and a structured warrant when a
    warrant row names one); a type the page does not know goes to Other under its own name (D9) */
export function kindsOf(doc: CorpDoc, rows: Ev[]): [Cat, string[]][] {
  // a warrant row is a Warrant or a Structured warrant by its own row (ins), so WARRANT comes from the rows only
  const present = new Set<string>(rows.map(e => e.kind));
  for (const t of doc.types || []) if (t && t !== 'WARRANT') present.add(t);
  const sorted = [...present].sort((a, b) => kindOrder(a) - kindOrder(b) || a.localeCompare(b));
  return CATS.map(c => [c, sorted.filter(k => kindInfo(k).cat === c)] as [Cat, string[]]).filter(([, ks]) => ks.length);
}
export const defaultKinds = (groups: [Cat, string[]][]) => new Set(groups.flatMap(([, ks]) => ks).filter(k => !DEFAULT_OFF.has(k)));

/* ---------- filters ---------- */
export type Period = '1m' | '3m' | '1y' | 'all' | 'custom';
export const PERIODS: [Period, string, number][] = [['1m', '1M', 1], ['3m', '3M', 3], ['1y', '1Y', 12], ['all', 'All', 0], ['custom', 'Custom', 0]];
export interface Filters { kinds: Set<string>; status: Set<Status>; period: Period; from: string; to: string; q: string; kw: string }
/** what the current searches leave in force (D4): a ticker or company search shows every date (the user's decision UD92),
    a keyword search every type and date; the status always applies */
export const scopeOf = (f: Pick<Filters, 'q' | 'kw'>) => ({ period: !f.q.trim() && !f.kw.trim(), kinds: !f.kw.trim() });
/** the key-date window [from, to] of the Period ('' = open); a preset window keeps every upcoming event */
export function periodWindow(f: Pick<Filters, 'period' | 'from' | 'to'>, today: string) {
  if (f.period === 'custom') return { from: f.from, to: f.to };
  const p = PERIODS.find(x => x[0] === f.period);
  return p && p[2] ? { from: addMonths(today, -p[2]), to: '' } : { from: '', to: '' };
}
/** ERRORS M653 item 5: whether rows that reach back to `from` (the recent part's first date; null = every row is held)
    answer these filters completely: the Period is in force (no search, which shows every date) and its window starts on or
    after that date. The page shows no count and no list it cannot answer yet. */
export function coveredBy(from: string | null, f: Pick<Filters, 'period' | 'from' | 'to' | 'q' | 'kw'>, today: string) {
  if (from === null) return true;
  if (!scopeOf(f).period) return false;
  const w = periodWindow(f, today);
  return isDate(w.from) && w.from >= from;
}
type Opt = { anyKind?: boolean; anyStatus?: boolean };
const TICKERS = new WeakMap<Ev[], Set<string>>();
/** the tickers of the rows (kept per rows array: the file's rows are built once per day) */
export const tickersOf = (rows: Ev[]) => { let t = TICKERS.get(rows); if (!t) TICKERS.set(rows, (t = new Set(rows.map(e => e.t)))); return t };
/** the ticker a search names exactly, or null (ca-check1 I-1: "BUMI" shows BUMI, not every company named "...bumi...") */
export const exactTicker = (q: string, tickers: Set<string>) => { const t = q.trim().toUpperCase(); return t && tickers.has(t) ? t : null };
/** the filters as one test, its window and search words read once (the file holds about 20,000 rows); `tickers` (the
    rows' tickers) makes a search that equals a ticker match that ticker only */
export function matcher(f: Filters, today: string, tickers?: Set<string>) {
  const sc = scopeOf(f), q = nameKey(f.q), kw = f.kw.trim().toLowerCase(), w = sc.period ? periodWindow(f, today) : { from: '', to: '' };
  const exact = tickers ? exactTicker(f.q, tickers) : null, qt = f.q.trim().toUpperCase();
  return (e: Ev, o: Opt = {}) => {
    if (!o.anyKind && sc.kinds && !f.kinds.has(e.kind)) return false;
    if (!o.anyStatus && !f.status.has(e.status)) return false;
    if (w.from && e.d < w.from) return false;
    if (w.to && e.d > w.to) return false;
    if (exact) { if (e.t !== exact) return false }
    else if (qt && !(e.t.includes(qt) || (q && e.nameU.includes(q)))) return false;
    if (kw && !e.hay.includes(kw)) return false;
    return true;
  };
}
export const matches = (e: Ev, f: Filters, today: string, o: Opt = {}) => matcher(f, today)(e, o);
export const filterRows = (rows: Ev[], f: Filters, today: string, o: Opt = {}) => { const m = matcher(f, today, tickersOf(rows)); return rows.filter(e => m(e, o)) };
/** how many rows each status would show under the other filters (the Status buttons' counts) */
export function statusCounts(rows: Ev[], f: Filters, today: string): Record<Status, number> {
  const c: Record<Status, number> = { up: 0, run: 0, past: 0 };
  const m = matcher(f, today, tickersOf(rows));
  for (const e of rows) if (m(e, { anyStatus: true })) c[e.status]++;
  return c;
}
/** rows a ticker search finds in the types not selected (the scope note's "N more in types not selected") */
export function hiddenByKind(rows: Ev[], f: Filters, today: string) {
  if (!f.q.trim() || !scopeOf(f).kinds) return 0;
  const m = matcher(f, today, tickersOf(rows));
  return rows.filter(e => !f.kinds.has(e.kind) && m(e, { anyKind: true })).length;
}

/* ---------- the sort: multiple columns (UI_TABLES_LAYOUT.md T9, multiple; UI-ENHANCE-BATCH item 8, the user 2026-12-12:
   "Saya mau fungsi ini diaktifin", which ends UD92's single mode): the click rule is the shared one (shared/table-sort.ts
   sortClick): a click adds the column (figures and dates newest or largest first, names A to Z; at most three), a second
   turns it round, a third takes it out; no column chosen is the table's default order (the newest key date first), whose
   column shows its mark from the start; a first click on that column turns it round (never a click that changes nothing).
   What a column's order is stays here (blanks last, a value within its type). ---------- */
export type SortKey = 'tk' | 'ev' | 'key' | 'val' | 'rmk' | 'stat' | 'cum' | 'ex' | 'rec' | 'pay' | 'per';
export interface Sort { k: SortKey; dir: 1 | -1 }
export const DEFAULT_SORT: Sort = { k: 'key', dir: -1 };
const ASC_FIRST = new Set<SortKey>(['tk', 'ev', 'stat', 'per']);
/** whether a column's first click sorts A to Z (names, the status, the period) rather than newest or largest first */
export const textFirst = (k: SortKey) => ASC_FIRST.has(k);
/** a header click: the shared rule in multiple mode; an empty order is the table's default */
export function sortBy(cur: Sort[], k: SortKey): Sort[] {
  if (!cur.length && k === DEFAULT_SORT.k) return [{ k, dir: (-DEFAULT_SORT.dir) as 1 | -1 }];
  return sortClick(cur, k, textFirst(k), 'multiple') as Sort[];
}
export const isDefaultSort = (s: Sort[]) => !s.length;
/** the keys the headers mark: the chosen ones, else the default */
export const shownSort = (s: Sort[]): Sort[] => (s.length ? s : [DEFAULT_SORT]);
const STAT_ORDER: Record<Status, number> = { up: 0, run: 1, past: 2 };
/** the kinds whose Value cell shows the ratio first (valueOf) */
const RATIO_FIRST = new Set(['BONUS_SHARE', 'STOCK_SPLIT', 'REVERSE_SPLIT', 'STOCK_DIVIDEND']);
type Key = string | number | { g: number; v: number } | null;
const SORTK: Record<SortKey, (e: Ev) => Key> = {
  tk: e => e.t, ev: e => kindInfo(e.kind).label, key: e => e.d, cum: e => e.cum, ex: e => e.ex, rec: e => e.rec, pay: e => e.pay,
  // ca-check1 I-2: each key is what its cell shows: a blank Period (meetings, exposes) sorts last in both directions
  per: e => (e.period[0] ? e.st || e.en : null),
  // a value is ranked only against the same kind (Rp per share of a dividend is never compared with an offer price), by
  // the figure its cell shows first (a ratio for a split or a bonus share, else the amount); a blank cell sorts last
  val: e => {
    if (!e.value[0]) return null;
    const a = amountOf(e.amt), r = isNum(e.ro) && isNum(e.rn) && e.ro ? e.rn / e.ro : null;
    const ratioFirst = RATIO_FIRST.has(e.kind) || a == null;
    return ratioFirst && r != null ? { g: kindOrder(e.kind) * 2 + 1, v: r } : a != null ? { g: kindOrder(e.kind) * 2, v: a } : null;
  },
  // within one figure only: yield, then premium, then bonus shares
  rmk: e => (e.remark && !e.remark.hidden && isNum(e.remark.v) ? { g: e.remark.g, v: e.remark.v } : null),
  stat: e => STAT_ORDER[e.status],
};
const blank = (x: Key) => x == null || x === '';
/** the rows in the order of the chosen columns (each with its blanks last in both directions), else the default; ties: the
    newest key date, then the ticker */
export function sortRows(rows: Ev[], keys: Sort | Sort[]): Ev[] {
  const ks = shownSort(Array.isArray(keys) ? keys : [keys]);
  const dec = rows.map(e => ({ e, k: Object.fromEntries(ks.map(s => [s.k, SORTK[s.k](e)])) as Record<string, Key> }));
  // two keys or more add their ranks (orderRows, UD250)
  return orderRows(dec, ks, (A, B, s) => {
    const x = A.k[s.k], y = B.k[s.k];
    if (blank(x) || blank(y)) return blank(x) && blank(y) ? 0 : blank(x) ? 1 : -1;
    if (typeof x === 'object' && typeof y === 'object') { if (x!.g !== y!.g) return x!.g - y!.g; return (x!.v - y!.v) * s.dir }
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * s.dir;
  }, ({ e: a }, { e: b }) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.t < b.t ? -1 : a.t > b.t ? 1 : a.i - b.i)).map(x => x.e);
}

/* ---------- counts, history ---------- */
export function summary(rows: Ev[]) {
  const stocks = new Set(rows.map(e => e.t)).size, up = rows.filter(e => e.status === 'up').length;
  return W.rows.summary(count(rows.length), rows.length === 1, count(stocks), stocks === 1, count(up));
}
/** a stock's events by year, newest first, the upcoming ones in their own group on top; all dates (not limited by the Period,
    the status or a search); only the selected kinds unless `all` */
export function historyOf(rows: Ev[], tk: string, kinds: Set<string> | null): { label: string; items: Ev[] }[] {
  const mine = rows.filter(e => e.t === tk && (!kinds || kinds.has(e.kind))).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.i - b.i));
  const out: { label: string; items: Ev[] }[] = [];
  for (const e of mine) {
    const label = e.status === 'up' ? W.hist.upcoming : e.d.slice(0, 4);
    if (!out.length || out[out.length - 1].label !== label) out.push({ label, items: [] });
    out[out.length - 1].items.push(e);
  }
  return out;
}
/** a stock's last close: the file's `closes` (every stock of EDGE's list; ca-check1 I-4), else as the file carries it on the
    stock's payout rows (last_c on last_d, a file before `closes`); none for a ticker outside EDGE's list */
export function lastClose(doc: CorpDoc, rows: Ev[], tk: string): { c: number; d: string } | null {
  const own = doc.closes?.[tk];
  if (own && isDate(own[0]) && isNum(own[1]) && own[1] > 0) return { c: own[1], d: own[0] };
  if (doc.closes && !doc.stocks?.[tk]) return null;
  let best: { c: number; d: string } | null = null;
  for (const e of rows) {
    if (e.t !== tk || e.outside) continue;
    const c = doc.last_c?.[e.i], d = doc.last_d?.[e.i];
    if (isNum(c) && isDate(d) && (!best || d > best.d)) best = { c, d };
  }
  return best;
}
/** the date the header's "Events to" names (ca-check1 B-1): the end of the latest committed Stockbit round (loaded_round,
    whether or not it added events), else the end of the latest round that added events (a file before loaded_round), else
    the load date */
export const eventsTo = (doc: CorpDoc): { d: S; src: 'loaded' | 'round' | 'file' } => {
  const l = dateWIB(doc.loaded_round?.finished ?? null);
  if (l) return { d: l, src: 'loaded' };
  const r = dateWIB(doc.round?.finished ?? null);
  return r ? { d: r, src: 'round' } : { d: dateWIB(doc.events_loaded), src: 'file' };
};
/** milliseconds to the next midnight in Jakarta (WIB, UTC+7): the statuses move then (ca-check1 I-19) */
export const msToMidnightWIB = (now: Date) => { const t = now.getTime() + 7 * 3600e3, day = 86400e3; return day - (t % day) };
/** the events, stocks and outside tickers the publication holds (the footnote): counted from the rows once every row is
    held, and from the recent part's header before (its `part` and its lists are the whole document's, ERRORS M653 item 5) */
export function totals(doc: CorpDoc, rows: Ev[], complete: boolean): { events: number; stocks: number; outside: number } {
  if (!complete && doc.part) return { events: doc.part.rows + (doc.part.older_rows ?? 0), stocks: Object.keys(doc.stocks || {}).length, outside: (doc.outside || []).length };
  return { events: rows.length, stocks: new Set(rows.filter(e => !e.outside).map(e => e.t)).size, outside: new Set(rows.filter(e => e.outside).map(e => e.t)).size };
}
/** whether `older` is the older part of the publication `recent` is of, with aligned columns */
export function olderOk(older: any, recent: CorpDoc): older is CorpDoc {
  if (!older || typeof older !== 'object' || !Array.isArray(older.t) || !recent.part) return false;
  const n = older.t.length, p = older.part;
  return !!p && p.of === 'older' && p.set === recent.part.set && p.from === recent.part.from
    && (recent.columns || []).every(c => Array.isArray(older[c]) && older[c].length === n);
}
/** the recent part with the older part's rows after its own: the header stays, row i of the recent part stays row i */
export function withOlder(recent: CorpDoc, older: CorpDoc): CorpDoc {
  const out: any = { ...recent };
  for (const c of recent.columns || []) out[c] = ((recent as any)[c] as unknown[]).concat((older as any)[c]);
  delete out.part;
  return out as CorpDoc;
}
/** checks the document's shape before the page reads it (a file of another schema shows a plain error, not a broken page) */
export function shapeOk(doc: any): doc is CorpDoc {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.t)) return false;
  const n = doc.t.length;
  return ['type', 'd'].every(k => Array.isArray(doc[k]) && doc[k].length === n) && typeof doc.stocks === 'object';
}
