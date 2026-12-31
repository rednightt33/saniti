/* The page's style sheets read as text: a class that takes something out of sight is used for nothing else (ERRORS M1834: `.sr` was a row of the settings window and, since UD991, also the words for a screen reader, so the rows went). */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../src/styles/', import.meta.url), css = fs.readdirSync(dir).filter(f => f.endsWith('.css')).map(f => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n').replace(/\/\*[^]*?\*\//g, '');
/** [one selector, its declarations], those inside an @media too */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, s, body]) => s.split(/,(?![^(]*\))/).map(q => [q.trim(), body]));
/** selectors that take whatever wears one class out of sight, wherever it stands */
const hidesAlone = R => R.filter(([s, b]) => /^\.[\w-]+$/.test(s) && /clip-path:\s*inset\(50%\)/.test(b)).map(([s]) => s);
/** the other things a class of that name is given: a layout, or a size; a rule that shows it again on purpose says so (`clip-path:none`) */
const laidOut = (R, name) => R.filter(([s, b]) => (s.split(/[\s>+~]+/).pop().split(/(?=[.:[#])/)).includes(name) && !/clip-path:/.test(b) && /(^|;)\s*(display:\s*(?!none)|grid-template|width:)/.test(b)).map(([s]) => s);

describe('what is out of sight', () => {
  it('reads the sheets', () => expect(rules.length).toBeGreaterThan(500));
  it('tells a class with two uses', () => { const R = [['.sr', 'display:grid;gap:12px'], ['.x', 'color:red'], ['.sr', 'position:absolute;clip-path:inset(50%)']]; expect(hidesAlone(R)).toEqual(['.sr']); expect(laidOut(R, '.sr')).toEqual(['.sr']); expect(laidOut(R, '.x')).toEqual([]) });
  it('no class that hides what wears it is laid out elsewhere', () => expect(hidesAlone(rules).flatMap(n => laidOut(rules, n).map(s => `${n}: ${s}`))).toEqual([]));
});
