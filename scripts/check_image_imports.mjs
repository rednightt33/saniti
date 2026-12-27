/* ERRORS M405 (2026-11-08): a Node service image built from a fixed list of COPY lines holds every module its start
   command loads. calc/flow.ts started importing data/brokerAgg.ts; the screener-worker image copies terminal/src/calc and
   two JSON files only, so the deployed worker stopped at start (ERR_MODULE_NOT_FOUND) while every test passed in the full
   repository. This walks the imports from the image's own start command (CMD's entry and its --import loader), resolved
   as the workers' loader does (as written, then .ts, then /index.ts), and lists every module outside the COPY sources.
   Derived from the Dockerfile, so a new COPY line or a new import is covered without a list here.
   Usage: node scripts/check_image_imports.mjs apps/<service>/Dockerfile   (exit 1 when a module is missing)
          node scripts/check_image_imports.mjs --stages apps/edge-bff/Dockerfile   (the page build stages, ERRORS M919) */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** the COPY sources (repository paths), the final WORKDIR inside the image and the start command's local modules */
export function imageOf(dockerfile) {
  const lines = readFileSync(join(ROOT, dockerfile), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  const copies = [], cmd = [];
  let workdir = '/';
  for (const l of lines) {
    const [op, ...rest] = l.split(/\s+/);
    if (op === 'WORKDIR') workdir = posix.resolve(workdir, rest[0]);
    if (op === 'COPY' && !rest.some(a => a.startsWith('--from'))) {
      const args = rest.filter(a => !a.startsWith('--'));
      copies.push(...args.slice(0, -1).map(a => posix.normalize(a).replace(/\/$/, '')));
    }
    if (op === 'CMD' || op === 'ENTRYPOINT') cmd.splice(0, cmd.length, ...JSON.parse(l.slice(op.length).trim()));
  }
  const appRoot = '/app';                                     // the images copy the repository's paths under /app
  const local = a => /\.(m?[jt]s)$/.test(a) && !a.startsWith('-');
  const entries = cmd.filter(local).map(a => posix.relative(appRoot, posix.resolve(workdir, a)));
  return { copies, entries, workdir };
}

const SPEC = [/(?:^|\n)\s*import\s+(?!type\b)[^'"`;]*?from\s*['"]([^'"]+)['"]/g, /(?:^|\n)\s*export\s+(?!type\b)[^'"`;]*?from\s*['"]([^'"]+)['"]/g,
  /(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g, /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  // a module started as a thread or a process of its own (new Worker, fork): new URL('./x.ts', import.meta.url)
  /\bnew URL\(\s*['"](\.\.?\/[^'"]+\.m?[jt]s)['"]\s*,\s*import\.meta\.url\s*\)/g];
/** the relative modules a file loads at run time (type-only imports are erased by the type stripping and do not load) */
export function importsOf(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out = new Set();
  for (const re of SPEC) for (const m of code.matchAll(re)) if (/^\.\.?\//.test(m[1]) || ALIASES[m[1]]) out.add(m[1]);
  return [...out];
}
/** the bare specifiers the workers' loader maps to a file of the repository (apps/backtest-worker/loader/resolve.mjs;
    3f TR-2: '@edge-lab', the lab formulas' one registration point): followed like a relative import, so a mapped module
    the image lacks is found before the worker stops at its start (ERRORS M405) */
const ALIASES = { '@edge-lab': 'apps/edge-bff/terminal/src/lab/index.ts' };
/** a relative specifier as the workers' loader resolves it (apps/backtest-worker/loader/resolve.mjs) */
function resolveSpec(from, spec) {
  if (ALIASES[spec]) return ALIASES[spec];
  const base = join(dirname(join(ROOT, from)), spec);
  for (const c of [base, `${base}.ts`, join(base, 'index.ts')]) if (existsSync(c) && statSync(c).isFile()) return relative(ROOT, c).split('\\').join('/');
  return null;
}

/** every module the start command loads (`files`, from the repository root), and those the image does not hold (or that
    do not exist at all) */
export function checkImage(dockerfile) {
  const { copies, entries } = imageOf(dockerfile);
  const inImage = p => copies.some(c => p === c || p.startsWith(c + '/'));
  const seen = new Set(), missing = [], queue = [...entries];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!inImage(file)) missing.push({ file, why: 'not copied into the image' });
    if (!/\.(m?[jt]s)$/.test(file)) continue;              // JSON and other data: nothing imported
    for (const spec of importsOf(readFileSync(join(ROOT, file), 'utf8'))) {
      const to = resolveSpec(file, spec);
      if (!to) { missing.push({ file:`${file} -> ${spec}`, why: 'does not resolve' }); continue }
      queue.push(to);
    }
  }
  return { entries, modules: seen.size, files: [...seen].sort(), missing };
}

/* ERRORS M919 (and M461, the same mechanism at build time): a page build stage of a multi-stage Dockerfile
   (apps/edge-bff/Dockerfile: `FROM node:… AS <page>`, its WORKDIR, COPY lines from the build context, `RUN npm run build`)
   holds every file its build reads through an import. The Alerts page imported terminal/src/app/alertModel.ts, which its
   stage does not copy: tsc stopped the beta's image build (TS2307) while every local build and test, run in the whole
   repository, passed. This rebuilds each stage's files as Docker lays them out (the COPY lines, less .dockerignore) and
   walks, in that layout, every import (type-only ones too: tsc --noEmit reads them) from the stage's tsconfig `include`
   folders, its `paths` targets and its vite config. A file the repository has but the stage lacks is missing. Derived from
   the Dockerfile, the .dockerignore and the tsconfig, so a new stage, COPY line or import is covered without a list here.
   A specifier that resolves nowhere (a file a RUN step writes, or a typo tsc reports anyway) is listed apart, not failed. */
const BUILD_SPEC = [/(?:^|[\n;])\s*(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g, /(?:^|[\n;])\s*import\s*['"]([^'"]+)['"]/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g];
const SRC = /\.(?:m?[jt]sx?|cts)$/;
function dockerignoreOf(context) {
  const f = join(context, '.dockerignore');
  if (!existsSync(f)) return () => false;
  const pats = readFileSync(f, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#') && !l.startsWith('!'));
  const re = pats.map(p => new RegExp('^' + p.replace(/\/$/, '').split('/').map(seg => seg === '**' ? '(?:.*)' :
    seg.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]')).join('/').replace('(?:.*)/', '(?:.*/)?') + '(?:/.*)?$'));
  return rel => re.some(r => r.test(rel));
}
function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.isFile()) out.push(p);
  }
  return out;
}
/** each build stage: its name, WORKDIR and files (image path -> repository path), as Docker copies them from the context */
export function buildStagesOf(dockerfile) {
  const df = resolve(ROOT, dockerfile), context = dirname(df), ignored = dockerignoreOf(context);
  const stages = [];
  let st = null;
  for (const raw of readFileSync(df, 'utf8').split('\n')) {
    const l = raw.trim();
    if (!l || l.startsWith('#')) continue;
    const [op, ...rest] = l.split(/\s+/);
    if (op === 'FROM') { st = { name: (rest[2] || rest[0]), workdir: '/', files: new Map(), builds: false }; stages.push(st); continue }
    if (!st) continue;
    if (op === 'WORKDIR') st.workdir = posix.resolve(st.workdir, rest[0]);
    if (op === 'RUN' && /\bnpm run build\b/.test(l)) st.builds = true;
    if (op === 'COPY' && !rest.some(a => a.startsWith('--from'))) {
      const args = rest.filter(a => !a.startsWith('--')), dest = args.at(-1), srcs = args.slice(0, -1);
      const to = posix.resolve(st.workdir, dest), intoDir = dest.endsWith('/') || srcs.length > 1;
      for (const s of srcs) {
        const abs = join(context, s);
        if (!existsSync(abs)) continue;
        if (statSync(abs).isDirectory()) {
          for (const f of walk(abs)) {
            const rel = relative(context, f).split('\\').join('/');
            if (!ignored(rel)) st.files.set(posix.join(to, relative(abs, f).split('\\').join('/')), relative(ROOT, f).split('\\').join('/'));
          }
        } else {
          const rel = relative(context, abs).split('\\').join('/');
          if (!ignored(rel)) st.files.set(intoDir ? posix.join(to, posix.basename(s)) : to, relative(ROOT, abs).split('\\').join('/'));
        }
      }
    }
  }
  return { context: relative(ROOT, context).split('\\').join('/'), stages: stages.filter(s => s.builds) };
}
function tsconfigOf(st) {
  const f = st.files.get(posix.join(st.workdir, 'tsconfig.json'));
  if (!f) return { include: ['src'], paths: {} };
  const j = JSON.parse(readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''));
  return { include: j.include || ['src'], paths: j.compilerOptions?.paths || {} };
}
/** the files a page build stage's `npm run build` reads through imports, and those it lacks (`missing`: the repository has
    them, the stage does not) */
export function checkBuildStages(dockerfile) {
  const { context, stages } = buildStagesOf(dockerfile);
  const contextAbs = resolve(ROOT, context);
  const out = [];
  for (const st of stages) {
    const { include, paths } = tsconfigOf(st);
    const has = p => st.files.has(p);
    const find = base => [base, `${base}.ts`, `${base}.tsx`, `${base}.d.ts`, `${base}.js`, `${base}.mjs`, `${base}.json`,
      base.replace(/\.js$/, '.ts'), posix.join(base, 'index.ts')];
    const inRepo = img => {                                   // the stages lay the context out under /build (the mirror)
      if (!img.startsWith('/build/')) return null;
      for (const c of find(img)) { const a = join(contextAbs, c.slice('/build/'.length)); if (existsSync(a) && statSync(a).isFile()) return relative(ROOT, a).split('\\').join('/') }
      return null;
    };
    // what the build reads: tsc the tsconfig's `include` folders, vite its config (its entries are in src); a script the
    // build does not run (screener/scripts) is no root
    const roots = [...st.files.keys()].filter(p => posix.dirname(p) === st.workdir && /^vite\.config\./.test(posix.basename(p)));
    for (const inc of include) {
      const dir = posix.resolve(st.workdir, inc);
      roots.push(...[...st.files.keys()].filter(p => (p === dir || p.startsWith(dir + '/')) && SRC.test(p)));
    }
    for (const targets of Object.values(paths)) for (const t of targets) roots.push(posix.resolve(st.workdir, t));
    const seen = new Set(), missing = [], unresolved = [], queue = roots.map(r => ({ file: r, from: null }));
    while (queue.length) {
      const { file, from } = queue.shift();
      if (seen.has(file)) continue;
      seen.add(file);
      if (!has(file)) {
        const repo = inRepo(file);
        if (repo) missing.push({ file: repo, from: from && st.files.get(from), why: `stage ${st.name} does not copy it` });
        else unresolved.push({ file, from: from && st.files.get(from) });
        continue;
      }
      if (!SRC.test(file)) continue;
      const code = readFileSync(join(ROOT, st.files.get(file)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      // ERRORS M1462: a file the page's own config reads from the disk is no import, so this walk cannot tell whether the stage holds it
      if (/^vite\.config\./.test(posix.basename(file)) && /\b(readFile|readdir)(Sync)?\s*\(/.test(code))
        missing.push({ file: st.files.get(file), from: st.files.get(file), why: 'it reads a file from the disk, which this check cannot follow: import the file instead' });
      const specs = new Set();
      for (const re of BUILD_SPEC) for (const m of code.matchAll(re)) specs.add(m[1].replace(/\?.*$/, ''));
      for (const spec of specs) {
        const alias = paths[spec];
        const base = alias ? posix.resolve(st.workdir, alias[0]) : /^\.\.?\//.test(spec) ? posix.resolve(posix.dirname(file), spec) : null;
        if (!base) continue;                                  // a package: npm ci installs it
        const hit = find(base).find(has);
        queue.push({ file: hit || find(base).find(c => inRepo(c) === inRepo(base) && inRepo(c)) || base, from: file });
      }
    }
    out.push({ stage: st.name, files: seen.size, missing, unresolved });
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  if (process.argv[2] === '--stages') {
    const df = process.argv[3] || 'apps/edge-bff/Dockerfile';
    const rs = checkBuildStages(df);
    let bad = 0;
    for (const r of rs) {
      for (const m of r.missing) { bad++; console.log(`MISSING ${r.stage}: ${m.file} (imported by ${m.from}): ${m.why}`) }
      console.log(`${df} stage ${r.stage}: ${r.files} files read; ${r.missing.length ? `${r.missing.length} missing` : 'all in the stage'}${r.unresolved.length ? `; ${r.unresolved.length} resolve nowhere (written by a RUN step?)` : ''}`);
    }
    process.exit(bad ? 1 : 0);
  }

  const df = process.argv[2];
  if (!df) { console.error('usage: node scripts/check_image_imports.mjs apps/<service>/Dockerfile'); process.exit(2) }
  const r = checkImage(df);
  for (const m of r.missing) console.log(`MISSING ${m.file}: ${m.why}`);
  console.log(`${df}: ${r.modules} modules from ${r.entries.join(', ')}; ${r.missing.length ? `${r.missing.length} missing` : 'all in the image'}`);
  process.exit(r.missing.length ? 1 : 0);
}
