// node build.mjs <folder>: jobs.json and calc.mjs into a folder outside Git (README.md, stage 0)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { esbuild } from '../../old_refined_mockup/shared.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(process.argv[2]); fs.mkdirSync(out, { recursive: true });
const lab = path.join(here, '../../../../apps/edge-bff/terminal/src/lab/index.ts'), plugins = [{ name: 'lab', setup(b) { b.onResolve({ filter: /^@edge-lab$/ }, () => ({ path: lab })) } }];
for (const f of ['jobs', 'calc', 'pack', 'serve']) if (fs.existsSync(path.join(here, f + '.ts'))) { const r = await esbuild.build({ entryPoints: [path.join(here, f + '.ts')], bundle: true, write: false, platform: 'node', format: 'esm', target: 'node22', loader: { '.json': 'json', '.css': 'empty' }, logLevel: 'warning', plugins }); fs.writeFileSync(path.join(out, f + '.mjs'), r.outputFiles[0].text) }
console.log(execFileSync('node', [path.join(out, 'jobs.mjs'), path.join(out, 'jobs.json')], { encoding: 'utf8' }).trim());
