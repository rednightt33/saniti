/* What the kept figures were worked out with, as one short name: another one, and every figure is worked out again (15 minutes, 3 to 4 GB; ERRORS M1662). It is of what decides a figure and of nothing else (UD1019, the user 2026-12-29: "5 OK"):
   the modules the calculation really loads, found by their imports, without their comments and types. A word in a comment, a type put right, or a server's file in the same folder changes no figure and not the name either.

   A module that cannot be read this way is taken as it stands, so a doubt costs a calculation and never keeps a wrong figure. tests/engine.test.ts holds the reading against the TypeScript scanner's own, token by token, on every module. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import * as nodeModule from 'node:module';
import path from 'node:path';
import { ENGINE_SOURCES, REPO_ROOT } from '../../screener-worker/src/version.ts';

const sha = (x: string | Buffer): string => crypto.createHash('sha256').update(x).digest('hex');
const OWN = 'apps/screener-table/src', /** what works a stock's figures out */ ENTRY = `${OWN}/calc-thread.ts`, /** beside the shared engine's folders: this service's own ways of reading a figure, and the list of them */ MINE = [`${OWN}/calc.ts`, 'apps/edge-bff/shared/every-bar.ts', `${OWN}/past.ts`, `${OWN}/place.ts`, `${OWN}/lots.ts`, 'apps/edge-bff/shared/price-basis.ts', ENTRY, 'apps/edge-bff/screener2/src/keys.ts'], LISTS = [`${OWN}/series.json`];
/** the word or sign before a slash after which it begins an expression, not a division */
const WORD = /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|else|do|instanceof|yield|await)$/;
/** The code of a module without comments, with one line break or one space where any white space stood: a line that ends can end a statement. Strings, templates and expressions stay to the letter. `null`: it could not be followed to its end */
export function bare(t: string): string | null {
  let out = '', i = 0; const tight = /[(){}[\],;]/ /* beside these a space says nothing: a type taken out leaves one */; const n = t.length, /** of each template being read: how deep its braces are */ deep: number[] = [], put = (a: number, b: number) => { out += t.slice(a, b) }, space = (line: boolean) => { if (!out || out.endsWith('\n')) return; if (!line) { if (!out.endsWith(' ') && !tight.test(out.at(-1)!)) out += ' ' } else out = `${out.trimEnd()}\n` };
  const template = (): boolean => { const a = i; while (i < n) { if (t[i] === '\\') { i += 2; continue } if (t[i] === '`') { i++; put(a, i); return true } if (t[i] === '$' && t[i + 1] === '{') { i += 2; put(a, i); deep.push(0); return true } i++ } return false };
  while (i < n) { const c = t[i], d = t[i + 1];
    if (/\s/.test(c)) { i++; space(c === '\n'); continue } if (c === '/' && d === '/') { while (i < n && t[i] !== '\n') i++; continue } if (c === '/' && d === '*') { const e = t.indexOf('*/', i + 2); if (e < 0) return null; space(t.slice(i, e).includes('\n')); i = e + 2; continue }
    if (c === '"' || c === "'") { const a = i++; while (i < n && t[i] !== c) { if (t[i] === '\n') return null; i += t[i] === '\\' ? 2 : 1 } if (i >= n) return null; put(a, ++i); continue }
    if (c === '`') { put(i, ++i); if (!template()) return null; continue }
    if (out.endsWith(' ') && (tight.test(c) || c === '.')) out = out.slice(0, -1);
    if (c === '/') { const w = out.trimEnd(), p = w.at(-1) ?? ''; if (!p || /[(,=:[!&|?{};+\-*%~^<>]/.test(p) && !/[\w)\]]!$/.test(w) /* `a[i]! / b`: divided */ || WORD.test(w)) { const a = i++; let set = false; while (i < n && (set || t[i] !== '/')) { if (t[i] === '\n') return null; if (t[i] === '[') set = true; else if (t[i] === ']') set = false; i += t[i] === '\\' ? 2 : 1 } if (i >= n) return null; i++; while (/[a-z]/.test(t[i] ?? '')) i++; put(a, i); continue } }
    if (deep.length) { if (c === '{') deep[deep.length - 1]++; else if (c === '}') { if (deep[deep.length - 1] === 0) { deep.pop(); put(i, ++i); if (!template()) return null; continue } deep[deep.length - 1]-- } } put(i, ++i) } return deep.length ? null : out.trim();
}
const strip = (nodeModule as unknown as { stripTypeScriptTypes?: (t: string, o?: { mode: 'strip' }) => string }).stripTypeScriptTypes;
/** a module as it decides figures: its code alone; a list as its content */
export function meaning(file: string, t: string): string { if (file.endsWith('.json')) return JSON.stringify(JSON.parse(t)); let code: string; try { code = strip ? strip(t, { mode: 'strip' }) : t } catch { return t } return bare(code) ?? t }
/** the modules that are loaded with one, itself among them, by the imports in them that bring a value; without those of `but` and what they alone bring */
export function loadedBy(entry: string, root = REPO_ROOT, but: readonly string[] = []): Set<string> {
  const seen = new Set<string>(), go = (rel: string): void => { if (seen.has(rel) || but.includes(rel)) return; seen.add(rel); if (!/\.(ts|mjs)$/.test(rel)) return; const t = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const m of t.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)) { const x = m[1] === '@edge-lab' ? 'apps/edge-bff/terminal/src/lab/index.ts' : m[1].startsWith('.') ? path.posix.join(path.posix.dirname(rel), m[1]) : ''; if (!x) continue; const f = [x, `${x}.ts`, `${x}/index.ts`].find(y => fs.existsSync(path.join(root, y)) && fs.statSync(path.join(root, y)).isFile()); if (!f) throw new Error(`${rel} brings in ${m[1]}, which is not there.`); go(f) } };
  go(entry); return seen;
}
/** the files a figure is decided by: of the folders the shared engine names (screener-worker version.ts) those the calculation loads, and this service's own */
export function deciding(root = REPO_ROOT): string[] { const loaded = [...loadedBy(ENTRY, root)], within = (f: string) => ENGINE_SOURCES.some(([at, ends]) => (f === at || f.startsWith(`${at}/`)) && ends.test(f)); return [...new Set([...loaded.filter(within), ...MINE, ...LISTS, /* its defaults are read by the formulas, whoever brings it in */ 'apps/edge-bff/terminal/src/data/flowRegistry.json'])].sort() }
/** their name, with the version of Node that ran them */
export const codeOf = (root = REPO_ROOT, node = process.versions.node.split('.')[0]): string => sha([...deciding(root).map(f => `${f}\t${sha(meaning(f, fs.readFileSync(path.join(root, f), 'utf8')))}`), `node\t${node}`].join('\n')).slice(0, 16);
