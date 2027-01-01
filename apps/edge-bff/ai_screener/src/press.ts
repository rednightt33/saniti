/* What a press opens, a file beside the page's one script (cards-load.ts): the Columns menu, "Save screen", the list of models, and the screen handed to the Screener. */
import type { Reply } from './api.ts';
import { companyName } from '../../shared/company-name.ts';
export { openCols } from './cols.ts';
export { modelList } from './models.ts';
export { askSave } from './save.ts';
export { explained, forScreener } from './view.ts';
/** an answer of the history whose conditions are no longer the Screener's: an indicator or a list that has gone */
export const lapsed = (l: 'id' | 'en'): Reply => ({ kind: 'cannot', language: l, missing: [], note: l === 'id' ? 'Salah satu syaratnya sudah tidak ada. Tulis lagi pertanyaannya.' : 'One of its conditions is no longer there. Ask it again.' });
/** a line of a stock's card, as the page it opens takes it: the screen it stands for, or its pattern */
export function ofLine(r: Extract<Reply, { kind: 'stock' }>, f: string): ['scrn.open' | 'pscan.open', object] {
  const [k, j] = f.split(':'), x = (r.about as any)[k][+j]; return k === 'patterns' ? ['pscan.open', { ticker: r.stock, tf: x.tf === 'daily' ? '1D' : x.tf, type: x.k }]
    : ['scrn.open', { name: x.n ?? x.text, conds: [...x.ask.conds, ...(x.ask.rank ? [{ ...x.ask.rank.c, id: 'rank', op: x.ask.rank.dir === 'high' ? 'gt' : 'lt', v: x.v, v2: null }] : [])], uni: x.ask.uni, logic: x.ask.logic, need: x.ask.need }];
}
/** A row of several stocks opened and closed in its place (EXEC UD1154, the user: "1 sahamnya dibuatkan opsi, jadi bisa langsung kelihatan kalau diklik"): the service works its stocks out once, no model is asked, and they stay with the answer. `draw` writes the table again as it stands */
export async function unfold(r: Extract<Reply, { kind: 'table' }>, at: string, o: { get: (x: any) => Promise<unknown>; draw: () => void; say: (t: string) => void }): Promise<void> {
  const x = r.data as any, row = x.rows[Number(at.slice(1))]; if (!row || row.wait) return; row.on = !row.on; o.draw(); if (!row.on || row.sub) return; row.wait = true;
  try { const y = await o.get({ ask: r.ask, table: r.table, row: [row.name, ...(x.and && row.k?.[0] ? [row.k[0]] : [])] }) as { rows: any[] }; row.sub = y.rows.map(z => ({ ...z, name: companyName(z.name) })) } catch (e) { row.on = false; o.say(e instanceof Error && e.message ? e.message : 'The stocks could not be read. Try again.') } finally { row.wait = false } o.draw();
}
