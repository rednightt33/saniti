/* What a press opens, a file beside the page's one script (cards-load.ts): the Columns menu, "Save screen", the list of models, and the screen handed to the Screener. */
import type { Reply } from './api.ts';
export { openCols } from './cols.ts';
export { modelList } from './models.ts';
export { askSave } from './save.ts';
export { forScreener } from './view.ts';
/** an answer of the history whose conditions are no longer the Screener's: an indicator or a list that has gone */
export const lapsed = (l: 'id' | 'en'): Reply => ({ kind: 'cannot', language: l, missing: [], note: l === 'id' ? 'Salah satu syaratnya sudah tidak ada. Tulis lagi pertanyaannya.' : 'One of its conditions is no longer there. Ask it again.' });
/** a line of a stock's card, as the page it opens takes it: the screen it stands for, or its pattern */
export function ofLine(r: Extract<Reply, { kind: 'stock' }>, f: string): ['scrn.open' | 'pscan.open', object] {
  const [k, j] = f.split(':'), x = (r.about as any)[k][+j]; return k === 'patterns' ? ['pscan.open', { ticker: r.stock, tf: x.tf === 'daily' ? '1D' : x.tf, type: x.k }]
    : ['scrn.open', { name: x.n ?? x.text, conds: [...x.ask.conds, ...(x.ask.rank ? [{ ...x.ask.rank.c, id: 'rank', op: x.ask.rank.dir === 'high' ? 'gt' : 'lt', v: x.v, v2: null }] : [])], uni: x.ask.uni, logic: x.ask.logic, need: x.ask.need }];
}
