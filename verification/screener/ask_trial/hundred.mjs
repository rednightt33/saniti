/* A hundred of the thousand questions (thousand/), drawn by chance with a fixed seed: asked with the rules as they are, before a version goes to the beta (EXEC UD1087 stage 1). Read by hand, every answer; hundred.mjs?seed is TRIAL_SEED, another draw another number. */
import fs from 'node:fs'; import path from 'node:path';
const all = [1, 2, 3, 4, 5].flatMap(k => fs.readFileSync(path.join(import.meta.dirname, 'thousand', `a${k}.jsonl`), 'utf8').trim().split('\n').map((l, j) => ({ id: `a${k}-${j + 1}`, ...JSON.parse(l) })));
let seed = Number(process.env.TRIAL_SEED || 1087); const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }, xs = [...all]; for (let k = xs.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [xs[k], xs[j]] = [xs[j], xs[k]] }
export const Q = xs.slice(0, 100).map(x => [x.id, x.q, x.want]);
