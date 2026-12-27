/* Moves the line pointers of SCREENER_ONBOARDING.md (apps/screener-worker/tests/doc-pointers.ts) after the code they cite moved (ERRORS M370, M467). A pointer that is wrong now is carried over
   git's own line diff, from the commit that wrote its line of the document to the files as they are; one whose line of code itself changed is named, to be set by hand.

     node --experimental-strip-types --import ./apps/backtest-worker/loader/register.mjs scripts/move-pointers.ts            (from the root; --check: says, writes nothing)

   It stands here and not beside the parser: a file pushed to main under apps/screener-worker deploys that service, which the live site uses too. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../apps/screener-worker/src/version.ts';
import { DOC, pointerProblems, pointersOf, readFrom, repositoryFiles, type Read } from '../apps/screener-worker/tests/doc-pointers.ts';

const git = (...a: string[]): string => execFileSync('git', ['-C', REPO_ROOT, ...a], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
/** the number a line has after the edits of a `git diff -U0`, or null where the line itself was changed */
export function moved(diff: string, line: number): number | null {
  let by = 0;
  for (const [, a, an = '1', , bn = '1'] of diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    const from = +a, n = +an; if (n === 0 ? line <= from : line < from) break; if (n && line < from + n) return null; by += +bn - n;
  }
  return line + by;
}
/** the document with its wrong pointers moved, and those that could not be; `diffOf`: a file's diff since that line of the document was written */
export function movePointers(text: string, files: readonly string[], read: Read, diffOf: (file: string, line: number) => string): { text: string; moved: number; left: string[] } {
  const wrong = new Set(pointerProblems(text, files, read).map(p => /^\S+?:(\d+) `([^`]+)`/.exec(p)?.slice(1).join(' '))), lines = text.split('\n'); let n = 0;
  for (const p of pointersOf(text, files, read)) {
    if (!p.file || !wrong.has(`${p.line} ${p.span}`)) continue; const at = p.span.lastIndexOf(':') + 1, diff = diffOf(p.file, p.line); let whole = true;
    const to = p.span.slice(0, at) + p.span.slice(at).replace(/\d+/g, x => { const y = moved(diff, +x); if (y === null) whole = false; return String(y ?? x) });
    if (whole && to !== p.span && lines[p.line - 1].includes(`\`${p.span}\``)) { lines[p.line - 1] = lines[p.line - 1].replace(`\`${p.span}\``, `\`${to}\``); n++ }
  }
  const out = lines.join('\n'); return { text: out, moved: n, left: pointerProblems(out, files, read) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const file = path.join(REPO_ROOT, DOC), text = fs.readFileSync(file, 'utf8'), files = repositoryFiles(), read = readFrom(REPO_ROOT), bad = pointerProblems(text, files, read).length;
  if (!bad) console.log('every pointer is right');
  else {
    const by = [...git('blame', '--porcelain', '--', DOC).matchAll(/^([0-9a-f]{40}) \d+ (\d+)/gm)].reduce((m, [, rev, line]) => m.set(+line, /^0+$/.test(rev) ? 'HEAD' : rev), new Map<number, string>()), had = new Map<string, string>();
    const r = movePointers(text, files, read, (f, line) => { const rev = by.get(line) ?? 'HEAD', k = `${rev} ${f}`; if (!had.has(k)) had.set(k, git('diff', '-U0', rev, '--', f)); return had.get(k)! }), check = process.argv.includes('--check');
    if (!check) fs.writeFileSync(file, r.text); console.log(`${bad} wrong: ${r.moved} moved, ${r.left.length} left${r.left.length ? ', to be set by hand:\n' + r.left.join('\n') : ''}`); if (r.left.length || check) process.exitCode = 1;
  }
}
