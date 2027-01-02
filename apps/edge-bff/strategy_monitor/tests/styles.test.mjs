/* The page's style sheets read as text: a class that takes something out of sight is used for nothing else (ERRORS M1871: `.sr` was a row of the settings window and, since UD991, also the words for a screen reader, so the rows went;
   M2090: `.wn{display:none}` of a table of Setups took the head of a column of the AI Trader's positions with it). */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../src/styles/', import.meta.url), sheets = fs.readdirSync(dir).filter(f => f.endsWith('.css')).map(f => [f, fs.readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[^]*?\*\//g, '')]), css = sheets.map(s => s[1]).join('\n');
/** [one selector, its declarations], those inside an @media too */
const read = text => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, s, body]) => s.split(/,(?![^(]*\))/).map(q => [q.trim(), body])), rules = read(css);
/** selectors that take whatever wears one class out of sight, wherever it stands */
const hidesAlone = R => R.filter(([s, b]) => /^\.[\w-]+$/.test(s) && /clip-path:\s*inset\(50%\)/.test(b)).map(([s]) => s);
/** the other things a class of that name is given: a layout, or a size; a rule that shows it again on purpose says so (`clip-path:none`) */
const laidOut = (R, name) => R.filter(([s, b]) => (s.split(/[\s>+~]+/).pop().split(/(?=[.:[#])/)).includes(name) && !/clip-path:/.test(b) && /(^|;)\s*(display:\s*(?!none)|grid-template|width:)/.test(b)).map(([s]) => s);
/** a sheet that hides whatever wears one class (`.x{display:none}`), and the rules of another sheet that dress what wears it: two things of one name on one page. S: [sheet, its rules] */
const goneElsewhere = S => S.flatMap(([f, R]) => R.filter(([s, b]) => /^\.[\w-]+$/.test(s) && /(^|;)\s*display:\s*none/.test(b)).flatMap(([n]) => S.filter(([g]) => g !== f).flatMap(([g, Q]) => Q.filter(([s]) => s.split(/[\s>+~]+/).pop().split(/(?=[.:[#])/).includes(n)).map(([s]) => `${f} ${n}: ${g} ${s}`))));

describe('what is out of sight', () => {
  it('reads the sheets', () => expect(rules.length).toBeGreaterThan(500));
  it('tells a class with two uses', () => { const R = [['.sr', 'display:grid;gap:12px'], ['.x', 'color:red'], ['.sr', 'position:absolute;clip-path:inset(50%)']]; expect(hidesAlone(R)).toEqual(['.sr']); expect(laidOut(R, '.sr')).toEqual(['.sr']); expect(laidOut(R, '.x')).toEqual([]) });
  it('tells a class one sheet hides and another dresses', () => { const S = [['a.css', [['.wn', 'display:none'], ['.outs .k', 'display:none']]], ['b.css', [['#t .tw .wn', 'font-weight:500'], ['.k', 'color:red'], ['.wnx', 'color:red']]]]; expect(goneElsewhere(S)).toEqual(['a.css .wn: b.css #t .tw .wn']) });
  it('no class that one sheet hides is dressed by another', () => expect(goneElsewhere(sheets.map(([f, t]) => [f, read(t)]))).toEqual([]));
  it('no class that hides what wears it is laid out elsewhere', () => expect(hidesAlone(rules).flatMap(n => laidOut(rules, n).map(s => `${n}: ${s}`))).toEqual([]));
});
