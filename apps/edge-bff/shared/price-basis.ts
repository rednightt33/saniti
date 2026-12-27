/* The share basis of the published lots (ERRORS M1401, M1402). A split, a bonus share or a rights issue changes what one
   lot is. The published prices are put on the newest basis; the lots are not always:
   - the broker files keep the lots as they were loaded: a date loaded again after the action is on the new basis, an
     older one is not. The publisher measures it per action and writes it into the events file (`basis`,
     apps/terminal-publisher/publisher.py broker_basis; the Backtest reads the same block, backtest/src/core/datafile.ts
     brokerBasis). A `terms` row says: multiply the lots of every date before `ex` by `factor`;
   - the trade flow files keep the lots as traded, on every date (measured on dev 2026-12-25 over the 125 actions since
     2023-09: all 35 splits and reverse splits and every bonus share of 5 % or more change basis on the ex date itself).
   Rupiah and counts never change; only lots are multiplied, so a price made of Rupiah over lots compares with the close,
   and lots of two dates compare with each other. */

/** one row of an events file's `basis` block */
export interface BasisRow { ex: string; type: string; factor: number; status: string; price: string | null; terms: number | null; stepOf: string | null; decided: string | null }
/** from `ex` on the lots are on the new basis: the lots of every date before it times `factor` */
export interface LotStep { ex: string; factor: number }

const DATE = /^\d{4}-\d{2}-\d{2}/, positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** the basis rows of the events documents, oldest first (a file published without the block has none). A row that is not
    readable is left out: its lots stay as loaded */
export function basisRows(docs: readonly any[]): BasisRow[] {
  const out: BasisRow[] = [];
  for (const doc of docs) {
    const b = doc?.basis; if (!b || !Array.isArray(b.ex)) continue;
    b.ex.forEach((ex: unknown, k: number) => {
      if (typeof ex !== 'string' || !DATE.test(ex)) return;
      const factor = b.factor?.[k], terms = b.terms?.[k];
      out.push({ ex:ex.slice(0, 10), type:String(b.type?.[k] ?? ''), factor:positive(factor) ? factor : 1, status:String(b.status?.[k] ?? ''), price:b.price?.[k] ?? null,
        terms:positive(terms) ? terms : null, stepOf:typeof b.step_of?.[k] === 'string' ? b.step_of[k] : null, decided:typeof b.decided?.[k] === 'string' ? b.decided[k] : null });
    });
  }
  return out.sort((a, b) => a.ex < b.ex ? -1 : a.ex > b.ex ? 1 : 0);
}

/** the factor of a date's lots: the product of the steps after it */
export function lotFactor(steps: readonly LotStep[]): (d: string) => number {
  if (!steps.length) return () => 1;
  let day = '', was = 1;                                   // rows come day by day: the last answer is kept
  return d => { if (d !== day) { day = d; was = steps.reduce((f, s) => s.ex > d ? f * s.factor : f, 1) } return was };
}

/* the types whose terms alone give the lots' factor; a rights issue's is read from prices (publisher.py terms_factor) and
   counts only where the published prices carry it */
const RATIO_TYPES: ReadonlySet<string> = new Set(['STOCK_SPLIT', 'REVERSE_SPLIT', 'BONUS_SHARE', 'STOCK_DIVIDEND']);
/** the steps of lots kept as traded (the trade flow): every action by its terms, on its own ex date */
export const tradedSteps = (rows: readonly BasisRow[]): LotStep[] => rows
  .filter(r => r.stepOf === null && r.terms !== null && r.terms !== 1 && (RATIO_TYPES.has(r.type) || r.price === 'adjusted'))
  .map(r => ({ ex:r.ex, factor:r.terms as number }));

/** the least sessions on each side of a step, and the share of them nearer their own side (publisher.py
    BASIS_MIN_SESSIONS, BASIS_STEP_SHARE); under a jump of 10 % (BASIS_PRICE_MIN) sessions are not told apart */
const MIN_SESSIONS = 3, STEP_SHARE = .8, MIN_JUMP = Math.log1p(.10);
/** the steps of the broker lots: the publisher's decided rows (`terms`), and an action it has not decided yet (`pending`:
    21 days after the ex date must have passed) read here from the sessions themselves, as its broker_step does: each
    session's broker price over the close is near 1 on the new basis and near the action's factor on the old one, and the
    step is the date that splits them best. `sessions`: [date, the Regular board's average price, the close], in date
    order. Without this a stock reads its old lots against its new prices for the three weeks after every split */
export function brokerSteps(rows: readonly BasisRow[], sessions: readonly (readonly [string, number, number])[]): LotStep[] {
  const out: LotStep[] = rows.filter(r => r.status === 'terms' && r.factor !== 1).map(r => ({ ex:r.ex, factor:r.factor }));
  for (const r of rows) {
    if (r.status !== 'pending' || r.terms === null || !RATIO_TYPES.has(r.type) || Math.abs(Math.log(r.terms)) < MIN_JUMP) continue;
    const prev = rows.filter(q => q.ex < r.ex && q.stepOf === null).at(-1)?.ex ?? '', lf = Math.log(r.terms);
    const span = sessions.filter(([d, v, c]) => d >= prev && d < r.ex && positive(v) && positive(c));
    const far = span.map(([, v, c]) => { const x = Math.log(v / c); return [Math.abs(x - lf), Math.abs(x)] });
    /* the cost of a step at k: the sessions before k read on the old basis, those from k on the new one */
    let cost = far.reduce((s, q) => s + q[1], 0), best = cost, k = 0;
    far.forEach((q, i) => { cost += q[0] - q[1]; if (cost < best) { best = cost; k = i + 1 } });
    if (k < MIN_SESSIONS) continue;                        // every session on the new basis, or the prices do not carry it
    const old = far.slice(0, k), now = far.slice(k);
    if (old.filter(q => q[0] < q[1]).length < STEP_SHARE * old.length || now.filter(q => q[1] <= q[0]).length < STEP_SHARE * now.length) continue;
    out.push({ ex:k < span.length ? span[k][0] : r.ex, factor:r.terms });
  }
  return out;
}
/** the lots `x` of the dates `d` on the newest basis; the same array when no step follows a date of it */
export function scaledLots(x: readonly number[], d: readonly string[], factor: (d: string) => number): readonly number[] {
  let out: number[] | null = null;
  for (let k = 0; k < x.length; k++) { const f = factor(d[k]); if (f !== 1) (out ??= x.slice())[k] = x[k] * f }
  return out ?? x;
}
