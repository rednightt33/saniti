/* UD1044 (the user 2026-12-29: "ada harga update, kayak nge-freeze sedikit dan tidak smooth"; ERRORS M1698): a series is given what changed, and a series given that way holds what one given everything holds */
import { describe, expect, it } from 'vitest';
import { MOST, setOptions, setPoints, type Point } from '../../src/app/seriesPoints';

/** the library's own rules for a series' points (lightweight-charts 5.2 DataLayer): a point without a value takes its row away, an older one replaces the row in its place among those with a value */
class Series {
  rows: { t: number; v: number; c?: string }[] = []; all = 0; one = 0; last = -Infinity; asked = 0; now: any = { visible:true, color:'#111', priceFormat:{ type:'price' } };
  setData(p: Point[]) { this.all++; this.rows = p.filter(x => x.value !== undefined).map(x => ({ t:x.time, v:x.value!, c:x.color })); this.last = p.length ? p.at(-1)!.time : -Infinity; for (const x of p) if (typeof x.time === 'string') x.time = { day:x.time } }
  update(p: Point, old = false) { this.one++; const row = p.value === undefined ? null : { t:p.time, v:p.value, c:p.color };
    if (old) { const at = this.rows.findIndex(r => r.t >= p.time); if (row) this.rows[at < 0 ? this.rows.length : at] = row; else this.rows.splice(at, 1); return }
    if (p.time < this.last) throw new Error('Cannot update oldest data'); const end = this.rows.at(-1); this.last = p.time;
    if (!end || p.time > end.t) { if (row) this.rows.push(row) } else if (row) this.rows[this.rows.length - 1] = row; else this.rows.pop() }
  options() { return this.now } applyOptions(o: any) { this.asked++; this.now = { ...this.now, ...o } }
}
const line = (n: number, f = (i: number): number | null => i): Point[] => Array.from({ length:n }, (_, i) => { const v = f(i); return v === null ? { time:i } : { time:i, value:v } });
const fresh = (p: Point[]) => { const s = new Series(); s.setData(p.map(x => ({ ...x }))); return s.rows };

describe('the points of a series', () => {
  it('are given once; then the changed ones alone, and nothing where none did', () => {
    const s = new Series(); setPoints(s, line(9000)); expect([s.all, s.one]).toEqual([1, 0]); setPoints(s, line(9000)); expect([s.all, s.one]).toEqual([1, 0]);
    const next = line(9000, i => i === 8999 ? 5 : i); setPoints(s, next); expect([s.all, s.one, s.rows]).toEqual([1, 1, fresh(next)]);
    const two = line(9000, i => i > 8997 ? -i : i === 40 ? 7 : i); setPoints(s, two); expect([s.all, s.one, s.rows]).toEqual([1, 1 + 3, fresh(two)]);
  });
  it('are all given again where more changed, a colour everywhere, their number, or a candle in between that had no value or loses it', () => {
    const s = new Series(); let all = 0; const again = (p: Point[]) => { setPoints(s, p); all++; expect([s.all, s.one, s.rows]).toEqual([all, 0, fresh(p)]) };
    again(line(50)); again(line(50, i => i >= 50 - MOST - 1 ? -1 : i)); again(line(51)); again(line(51).map(p => ({ ...p, color:'red' }))); again(line(51, i => i === 20 ? null : i)); again(line(51)); again([]); again(line(3));
  });
  it('hold what a series given everything holds, whatever changes at the end', () => {
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, s = new Series(); let now = line(60, i => i > 57 ? null : i); setPoints(s, now);
    for (let k = 0; k < 400; k++) { const next = now.map(p => ({ ...p })); for (let m = 0; m < 1 + rnd() * 4; m++) { const i = rnd() < .5 ? 59 : Math.floor(50 + rnd() * 10), p = next[i]; if (rnd() < .3) delete p.value; else p.value = Math.round(rnd() * 50); if (rnd() < .1) p.color = 'red' } setPoints(s, next); now = next; expect(s.rows, `step ${k}`).toEqual(fresh(next)) }
    expect(s.one).toBeGreaterThan(100);
  });
  it('are told apart by their own days though the library writes another form of them', () => { const s = new Series(), days = (v: number) => [{ time:'2026-12-23', value:1 }, { time:'2026-12-24', value:v }]; setPoints(s, days(2)); setPoints(s, days(3)); expect([s.all, s.one]).toEqual([1, 1]) });
});
it('an option that is so already is not set again; the page\'s own price format is the same while its step is', () => {
  const s = new Series(), f = (step: number) => ({ type:'custom', formatter:() => '', minMove:step }); setOptions(s, { visible:true, color:'#111' }); expect(s.asked).toBe(0); setOptions(s, { visible:true, color:'#222' }); setOptions(s, { priceFormat:f(.01) }); expect(s.asked).toBe(2); setOptions(s, { priceFormat:f(.01) }); expect(s.asked).toBe(2); setOptions(s, { priceFormat:f(.1) }); expect(s.asked).toBe(3);
});
