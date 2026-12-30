/* What a press opens, a file beside the page's one script (cards-load.ts): the Columns menu, "Save screen", the list of models, and the screen handed to the Screener. */
import type { Reply } from './api.ts';
export { openCols } from './cols.ts';
export { modelList } from './models.ts';
export { askSave } from './save.ts';
export { forScreener } from './view.ts';
/** an answer of the history whose conditions are no longer the Screener's: an indicator or a list that has gone */
export const lapsed = (l: 'id' | 'en'): Reply => ({ kind: 'cannot', language: l, missing: [], note: l === 'id' ? 'Salah satu syaratnya sudah tidak ada. Tulis lagi pertanyaannya.' : 'One of its conditions is no longer there. Ask it again.' });
