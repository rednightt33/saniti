/* UD664: the bars of EDGE Volatile's "Market temperature" are computed by the publisher (apps/terminal-publisher/volatile.py), so the
   page never holds how. Its fixture is written from the Terminal's own formula at its defaults and held equal to it here; the
   publisher's tests hold volatile.py to the same file. Written again with:
     VOLATILE_FIXTURE=write npx vitest run tests/calc/volatile_served.test.ts */
// @ts-ignore node types are not part of the app's compile
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DEFAULTS, F } from '../../src/calc/indicators';

declare const process: any;
const FILE = new URL('../../../../terminal-publisher/tests/volatile_fixture.json', import.meta.url), r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** made-up closes (no market data): a walk with two crashes, a run up, a suspended stretch and whole prices */
function closes(): number[] {
  let seed = 7, p = 1000; const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296), out: number[] = [];
  for (let i = 0; i < 900; i++) {
    if (i >= 420 && i < 560) { out.push(out[419]); continue }          // no trade: the same close for 140 sessions
    p *= 1 + (rnd() - 0.5) * 0.04 + (i === 200 || i === 640 ? -0.22 : i > 700 && i < 712 ? 0.06 : 0);
    out.push(Math.max(50, Math.round(p)));
  }
  return out;
}
/** how far each distance stands beyond its band, in standard deviations (volatile.py `excess`) */
function excess(C: number[]): (number | null)[] {
  const z = (DEFAULTS.alpha_volatile as any).z_multiplier, o = F.alpha_volatile({ T:C.map((_, i) => String(i)), O:C, H:C, L:C, C, V:C } as any, {}) as Record<string, (number | null)[]>;
  return C.map((_, i) => { const d = o.distance[i], u = o.upper_z[i], l = o.lower_z[i]; if (d === null || u === null || l === null) return null;
    const sd = (u - l) / 2 / z; return o.outside_up[i] ? r6((d - u) / sd) : o.outside_down[i] ? -r6((l - d) / sd) : 0 });
}

it("the publisher's fixture is the Terminal's formula", () => {
  const C = closes(), now = { closes:C, excess:excess(C) };
  if (process.env.VOLATILE_FIXTURE === 'write') writeFileSync(FILE, JSON.stringify(now) + '\n');
  const kept = JSON.parse(readFileSync(FILE, 'utf8'));
  expect(kept).toEqual(now);
  expect(now.excess.filter(v => v && v > 0).length).toBeGreaterThan(8); expect(now.excess.filter(v => v && v < 0).length).toBeGreaterThan(8);
});
