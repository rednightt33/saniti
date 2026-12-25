/* EXEC-CHART-PATTERNS CP214 (the user 2026-12-25: "Indikator lower TF itu paling kecil harus 1 jam, tidak boleh di bawah
   1 jam"; "Potential Resistance Breakout Lower TF 15 mins --> ini tidak boleh ada"): on bars shorter than one hour a
   pattern small enough to carry the mark Lower TF is no pattern: not listed, no event, no signal, and it hides no other.
   The same synthetic walk is read with keys of 15 minutes, of one hour, of four hours and of days. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG_V0, FLAG_V0_LOOSE, configProblems, knownBy, patternSignals, scanPatterns } from '../src/index.ts';

function rng(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
/** the key of bar i on bars of `m` minutes: a session of six hours from 09:00 (a day: a date) */
const key = (i: number, m: number) => { const per = m >= 1440 ? 1 : Math.max(2, Math.floor(360 / m)), day = new Date(Date.UTC(2020, 0, 1 + Math.floor(i / per))).toISOString().slice(0, 10), at = 540 + (i % per) * m;
  return m >= 1440 ? day : `${day} ${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}` };
function walk(seed: number, n: number, m: number) {
  const r = rng(seed), B = { T: [] as string[], O: [] as number[], H: [] as number[], L: [] as number[], C: [] as number[], V: [] as number[] };
  let p = 1000, left = 0, drift = 0, size = 8;
  for(let i = 0; i < n; i++){
    if(left-- <= 0){ left = 6 + Math.floor(r() * 40); drift = r() < .5 ? 0 : (r() - .5) * 24; size = 3 + r() * 10 }
    const o = p; p = Math.max(50, p + drift + (r() - .5) * 2 * size);
    B.T.push(key(i, m)); B.O.push(o); B.C.push(p); B.H.push(Math.max(o, p) + r() * size); B.L.push(Math.min(o, p) - r() * size); B.V.push(1000);
  }
  return B;
}
const MARKED = ['wave', 'sideways', 'reversal'], CONFIGS = [FLAG_V0, FLAG_V0_LOOSE];
const at = (p: { type: string; anchors: { index: number }[]; times: { confirmed: number | null } }) => `${p.type}:${p.anchors.map(a => a.index).join(',')}:${p.times.confirmed}`;

test('Lower TF: on 15 minute bars none is listed, fires or speaks; from one hour on they are as they were', () => {
  const held: Record<string, number> = {}; let kept = 0;
  for(const config of CONFIGS) for(let seed = 1; seed <= 6; seed++){
    const n = 700, [quarter, hour, four, day] = [15, 60, 240, 1440].map(m => scanPatterns(walk(seed * 104729, n, m), config));
    assert.deepEqual([quarter, hour, four, day].map(r => r.input.barMinutes), [15, 60, 240, 1440]);
    assert.deepEqual(quarter.patterns.filter(p => p.flags.lowerTimeframe), [], 'a Lower TF pattern on 15 minute bars');
    /* one hour, four hours and a day read the same bars alike */
    assert.deepEqual(four.patterns.map(p => [at(p), p.flags.lowerTimeframe]).sort(), hour.patterns.map(p => [at(p), p.flags.lowerTimeframe]).sort());
    assert.deepEqual(day.patterns.map(at).sort(), hour.patterns.map(at).sort());
    /* the ones without the mark that broke out or still wait are there, each with its breakout on the same bar (the tight
       flags aside: CP68; one that ended before its breakout is listed only if it was shown after it outgrew the mark) */
    const now = new Set(quarter.patterns.map(at)), all = hour.patterns.filter(p => !p.type.endsWith('tight_flag'));
    for(const p of all) if(!p.flags.lowerTimeframe && (p.times.confirmed !== null || p.stage === 'forming' || p.stage === 'awaiting')) { assert.ok(now.has(at(p)), `${at(p)} is gone`); kept++ }
    const marked = all.filter(p => p.flags.lowerTimeframe); for(const p of marked) held[p.family ?? p.type] = (held[p.family ?? p.type] ?? 0) + 1;
    /* a signal of 15 minute bars belongs to a pattern without the mark, and no event speaks of a breakout that is none */
    /* one shown before it shrank to the mark (a triple judged by its other way) is withdrawn when it ends, not listed as failed */
    for(const e of quarter.events) if(e.type === 'outcome' && ['failed', 'expired'].includes(e.stage)) assert.ok(quarter.patterns.some(p => p.id === e.id), `${e.id} ended with an outcome and is not listed`);
    const fires = new Set(quarter.patterns.filter(p => p.times.confirmed !== null).map(p => p.id)), sig = patternSignals(quarter);
    for(const e of quarter.events) if(e.type === 'confirmed') assert.ok(fires.has(e.id), `${e.id} broke out and is not listed`);
    for(const [type, s] of Object.entries(sig)) s.forEach((x, t) => { if(x) assert.ok(quarter.patterns.some(p => p.type === type && p.times.confirmed === t && !p.flags.lowerTimeframe)) });
  }
  assert.ok(kept > 100, `${kept} patterns kept`);
  assert.ok(Object.values(held).reduce((a, b) => a + b, 0) > 30, JSON.stringify(held));
});

test('Lower TF: a pattern that waits past the mark is listed on 15 minute bars from that bar on, as one hour bars then show it', () => {
  let grew = 0;
  for(let seed = 1; seed <= 8 && grew < 3; seed++) for(let n = 200; n <= 420; n += 4){
    const cfg = { ...FLAG_V0, families: ['wave'] }, open = (m: number) => scanPatterns(walk(seed * 7919, n, m), cfg).patterns.filter(p => p.times.confirmed === null && (p.stage === 'forming' || p.stage === 'awaiting'));
    const q = open(15), h = open(60);
    assert.deepEqual(q.map(at).sort(), h.filter(p => !p.flags.lowerTimeframe).map(at).sort(), `walk ${seed}, ${n} bars`);
    if(q.some(p => p.id.includes(':ltf'))) grew++;
  }
  assert.ok(grew > 0, 'no short reading that outgrew its mark in these walks');
});

test('Lower TF: the limit is the profile\'s, 0 leaves every bar length as before, and a wrong value is refused', () => {
  const B = walk(3 * 104729, 700, 15), off = scanPatterns(B, { ...FLAG_V0, families: MARKED, minBarMinutesLowerTf: 0 });
  assert.ok(off.patterns.some(p => p.flags.lowerTimeframe));
  for(const bad of [-1, 1.5, 1441, NaN]) assert.ok(configProblems({ ...FLAG_V0, minBarMinutesLowerTf: bad }).length > 0, String(bad));
});

test('Lower TF causal: on 15 minute bars a scan of the bars so far says what the full scan fixes by then', () => {
  for(const config of CONFIGS) for(let seed = 1; seed <= 2; seed++){
    const B = walk(seed * 104729, 420, 15), full = scanPatterns(B, config);
    for(let t = 90; t < 420; t += 11){
      const head = Object.fromEntries(Object.entries(B).map(([k, v]) => [k, v.slice(0, t + 1)])) as unknown as typeof B;
      assert.deepEqual(knownBy(scanPatterns(head, config), t), knownBy(full, t), `walk ${seed}, cut ${t}`);
    }
  }
});
