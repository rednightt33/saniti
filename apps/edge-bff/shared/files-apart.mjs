/* The files of a page beside its one script: what is asked for once the page stands, or by the press that opens it (shared/load-apart.ts), so what a page needs to stand stays small. Each is a classic script that puts what it
   exports on one name of the window, and is named by its content, so it is kept for good. `files`: [its source, its name, its name on the window, the word of the page's code that becomes its file name]; a file may ask for those
   listed before it. `bundle` is esbuild's build, handed over by the page's vite.config.ts: this folder has no packages of its own. */
import { createHash } from 'node:crypto';
export function filesApart(bundle, files, more = {}) {
  let made = []; const names = xs => Object.fromEntries(xs.map(x => [x.word, JSON.stringify(x.name)]));
  return { name: 'files-apart',
    async config() {
      made = []; for (const [entry, name, globalName, word] of files) {
        const code = (await bundle({ ...more, entryPoints: [entry], bundle: true, format: 'iife', globalName, minify: true, target: 'es2022', charset: 'utf8', write: false, legalComments: 'none', define: names(made) })).outputFiles[0].text;
        made.push({ word, name: `${name}-${createHash('sha256').update(code).digest('hex').slice(0, 8)}.js`, code }) }
      return { define: names(made) } },
    generateBundle() { for (const x of made) this.emitFile({ type: 'asset', fileName: `assets/${x.name}`, source: x.code }) } };
}
