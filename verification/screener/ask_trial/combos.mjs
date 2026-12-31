/* The user's own kind of question, ten of them (combos.json, 30 December 2026: "Mirip-mirip pertanyaan yang tadi saya drop di atas"), for trial.ts: [id, the question, what a right answer is, , , , the chart]. */
import fs from 'node:fs';
export const Q = JSON.parse(fs.readFileSync(new URL('./combos.json', import.meta.url), 'utf8')).questions.map(x => [x.id, x.q, x.want, undefined, '', undefined, x.chart]);
