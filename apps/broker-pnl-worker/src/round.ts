/* The rounding of the two terminal-api routes this worker answers in their place (verification/broker_pnl/CONTRACT.md
   section 3 "Rounding"; apps/terminal-api/app/broker_pnl.py), so a value the page reads is the value terminal-api would
   have sent:

   - pyRound(x, d): the aggregate route rounds in Python (broker_pnl.py num(): int(round(f)) for 0 decimals, round(f, d)
     otherwise): the decimal nearest to the double's exact binary value, a tie to the even digit, given back as the
     double nearest to that decimal.
   - pgRound(x, d): the Custom route lets PostgreSQL write each number (CUSTOM_SIDES_SQL, CUSTOM_STOCKS_SQL:
     trim_scale(round(x::numeric, d))). A float8 becomes numeric through 15 significant digits (float8_numeric prints
     "%.15g", correctly rounded with ties to even), and round(numeric, d) rounds that decimal half away from zero. So
     2.675 is 2.68 here and 2.67 in Python.

   Both answer null for null, NaN and an infinity (terminal-api: None; PostgreSQL never has them in these columns).
   The fast path decides with the double arithmetic whenever the value is farther from a tie than every rounding error
   of the path can move it (the product x * 10^d: half an ulp; the 15-digit step: 5e-15 relative); only a value that
   close to a tie is decided exactly, with BigInt arithmetic on the double's exact value. */

const POW10 = Array.from({ length: 23 }, (_, k) => 10 ** k);            // exact as doubles up to 10^22
const F64 = new Float64Array(1), U64 = new BigUint64Array(F64.buffer);

/** |x| = m * 2^e exactly (x finite). */
function exact(x: number): { m: bigint; e: number } {
  F64[0] = x;
  const bits = U64[0], ex = Number((bits >> 52n) & 0x7ffn);
  let m = bits & 0xfffffffffffffn;
  if (ex === 0) return { m, e: -1074 };
  m |= 1n << 52n;
  return { m, e: ex - 1075 };
}
const big10 = (k: number): bigint => 10n ** BigInt(k);

/** m * 2^e * 10^k as a fraction n / den (den a power of 2). */
function scaled(m: bigint, e: number, k: number): { n: bigint; den: bigint } {
  let n = m, den = 1n;
  if (k >= 0) n *= big10(k); else den *= big10(-k);
  if (e >= 0) n <<= BigInt(e); else den <<= BigInt(-e);
  return { n, den };
}

/** The decimal digits q * 10^-d as text, with its sign. */
function decimal(neg: boolean, q: bigint, d: number): string {
  let s = q.toString();
  if (d > 0) { s = s.padStart(d + 1, '0'); s = `${s.slice(0, -d)}.${s.slice(-d)}` }
  return (neg && q !== 0n ? '-' : '') + s;
}

function finite(x: unknown): x is number { return typeof x === 'number' && Number.isFinite(x) }

/** The nearest double to the decimal of the fast path: r * 10^-d (r a whole number). */
const back = (r: number, d: number): number => (d === 0 ? r : r / POW10[d]);

/** Python's round(x, d) of a float (int(round(x)) for d = 0), as the double Python gives back; null for no value. */
export function pyRound(x: number | null | undefined, d: number): number | null {
  if (!finite(x)) return null;
  if (x === 0) return 0;
  const y = d === 0 ? x : x * POW10[d];
  if (Number.isFinite(y)) {
    const fl = Math.floor(y), f = y - fl;
    if (Math.abs(f - 0.5) > Math.abs(y) * 2.3e-16 + 1e-300) return back(f < 0.5 ? fl : fl + 1, d) + 0;
  }
  // exact: the value times 10^d, its floor and remainder, a tie to the even digit
  const neg = x < 0, { m, e } = exact(x), { n, den } = scaled(m, e, d);
  let q = n / den;
  const twice = 2n * (n % den);
  if (twice > den || (twice === den && (q & 1n) === 1n)) q += 1n;
  return Number(decimal(neg, q, d));
}

/** |x| written with 15 significant digits, ties to even (C's "%.15g"): its digits Q and exponent k, |x| ~ Q * 10^-k
    with 10^14 <= Q < 10^15. */
function digits15(x: number): { Q: bigint; k: number } {
  const { m, e } = exact(x);
  let k = 14 - Math.floor(Math.log10(Math.abs(x)));
  for (;;) {
    const { n, den } = scaled(m, e, k);
    let Q = n / den;
    if (Q < 10n ** 14n) { k++; continue }               // the logarithm's estimate was one digit short
    if (Q >= 10n ** 15n) { k--; continue }
    const twice = 2n * (n % den);
    if (twice > den || (twice === den && (Q & 1n) === 1n)) Q += 1n;
    if (Q === 10n ** 15n) return { Q: 10n ** 14n, k: k - 1 };   // 999999999999999.5 rounded up a digit
    return { Q, k };
  }
}

/** PostgreSQL's round(x::numeric, d) of a float8 (trim_scale only drops zeros), as the double the page parses; null
    for no value. */
export function pgRound(x: number | null | undefined, d: number): number | null {
  if (!finite(x)) return null;
  if (x === 0) return 0;
  const y = d === 0 ? x : x * POW10[d];
  if (Number.isFinite(y)) {
    const fl = Math.floor(y), f = y - fl;
    if (Math.abs(f - 0.5) > Math.abs(y) * 6e-15 + 1e-300) return back(f < 0.5 ? fl : fl + 1, d) + 0;
  }
  // exact: the 15-digit decimal Q * 10^-k, then rounded half away from zero at d decimals
  const neg = x < 0, { Q, k } = digits15(x);
  let q: bigint;
  if (d >= k) q = Q * big10(d - k);
  else {
    const unit = big10(k - d);
    q = Q / unit;
    if (2n * (Q % unit) >= unit) q += 1n;
  }
  return Number(decimal(neg, q, d));
}

/** A rounded value as JSON text: the shortest text of the double, `null` for no value (JSON.stringify's own form; -0
    is written 0, as PostgreSQL's numeric and Python's int have no negative zero). */
export const jsonNumber = (v: number | null): string => (v === null ? 'null' : String(v));
