/* EXEC-CORP-ACTION F5, fixture build only (vite --mode fixture): the page on a small made-up document (make.mjs; no market
   data), for the look check. Never part of the production build (tests/bundle.test.mjs).
   Query hooks of tests/look/check.mjs: ?today=YYYY-MM-DD fixes "today" (default 2026-11-30, noon WIB) and the day the
   made-up dates are placed around, ?clock=YYYY-MM-DD moves only "today" (the same file read another day), ?theme=dark,
   ?filler=<n> adds n made-up past dividends (the first paint on a file the size of the real one, D15), ?fail=1 refuses every read (the error state and Try again), ?replaced=1 answers the first file read 409 (the page reads
   the index again). ERRORS M653 item 5: the publication has its two parts, as the publisher writes them, so the page draws
   from the recent part and reads the older one after; ?whole=1 is a publication without parts (the whole file, as before
   the split), ?older=hold keeps the older part back until window.__older() is called, ?older=fail refuses it until
   window.__heal() (the "earlier events could not be read" state), ?older=other answers the part of another publication
   twice (the page reads both parts again). The logos are asked for at the Terminal's address (the look check's server answers AAAA and refuses
   the others, so the monogram fallback shows). */
import '../../../shared/focus-modality.ts';   // UD75: the focus ring follows the last input (no ring after a mouse or a touch)
import '../../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
import '../../src/styles/corp_actions.css';
import { start } from '../../src/app.ts';
import { CorpError } from '../../src/api.ts';
import { issuerLogoSrc } from '../../../shared/issuer-logos.ts';
import type { CorpApi } from '../../src/types.ts';
// @ts-ignore: a plain module of the tests
import { makeDoc, makeIndex, makeParts } from './make.mjs';

const p = new URLSearchParams(location.search);
const today = p.get('today') || '2026-11-30';
// ?emptyfile=1: a valid file that holds no event yet (ca-check1 I-11)
const doc = p.get('emptyfile') === '1' ? emptyDoc(makeDoc({ today, filler: 0 })) : makeDoc({ today, filler: p.get('filler') ? +(p.get('filler') as string) : undefined });
const parts = p.get('whole') === '1' ? null : makeParts(doc), index = makeIndex(doc, parts);
let olderFail = p.get('older') === 'fail', olderOther = p.get('older') === 'other' ? 2 : 0;
const held = p.get('older') === 'hold' ? new Promise<void>(go => ((window as any).__older = go)) : Promise.resolve();
function emptyDoc(d: any) { for (const c of d.columns) d[c] = []; d.types = []; d.statuses = {}; d.outside = []; return d }
let fail = p.get('fail') === '1', replaced = p.get('replaced') === '1';
const refuse = () => Promise.reject(new CorpError('CORP_ACTIONS_UNAVAILABLE', 'The corporate actions could not be read. Try again in a minute.', 503));
const api: CorpApi = {
  index: async () => (fail ? refuse() : index),
  file: async <T>(name: string) => {
    if (fail) return refuse();
    if (replaced) { replaced = false; throw new CorpError('CORP_ACTIONS_FILE_REPLACED', 'replaced', 409) }
    if (name === 'corp_actions-events') return doc as T;
    if (!parts) throw new CorpError('CORP_ACTIONS_FILE_NOT_PUBLISHED', 'not published', 404);
    if (name === 'corp_actions-recent') return parts.recent as T;
    if (name !== 'corp_actions-older') throw new Error(`no fixture ${name}`);
    await held;
    if (olderFail) return refuse();
    if (olderOther) { olderOther--; return { ...parts.older, part: { ...parts.older.part, set: 'another' } } as T }
    return parts.older as T;
  },
  logos: async () => ({ AAAA: 'aaaa0001', BBBB: 'bbbb0001', ZZZZ: 'zzzz0001' }),
  logoSrc: issuerLogoSrc,
};
// the look check's "Try again": the first boot fails, a click on Try again reads the files
(window as any).__heal = () => { fail = false; olderFail = false };
if (p.get('theme') === 'dark') { document.documentElement.dataset.theme = 'dark'; document.documentElement.classList.add('dark') }
const clock = p.get('clock') || today, now = () => new Date(Date.parse(`${clock}T05:00:00Z`));
void start(api, document.getElementById('view') as HTMLElement, { now }).boot();
