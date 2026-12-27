/* The example a visitor and an account without the tab see (EXEC-LIVE-PARITY stage 2, the user 2026-12-27): one ready-made screen on the newest data,
   as edge-bff keeps it (/api/v1/examples/screener2, app/examples.py Screener2Latest). Nothing is asked of the Screener's service and nothing is kept;
   the page is a view (shared/example-view.ts): every press asks for the shell's box. */
import { pageRead } from '../../shared/opening-ask.ts';
import { companyName } from '../../shared/company-name.ts';
import { wib } from './live.ts';
import { Said, type Answer, type Api, type Catalog, type Meta } from './api.ts';

const BASE = '/api/v1/examples/screener2';
async function read<T>(url: string): Promise<T> {
  let r: Response; try { r = await pageRead(url, { credentials: 'same-origin', headers: { accept: 'application/json' } }) } catch { throw new Said('The Screener could not reach EDGE. Check your connection, then try again.') }
  const b: any = await r.json().catch(() => null); if (r.ok && b) return b as T;
  throw new Said(typeof b?.error?.message === 'string' ? b.error.message : 'The example could not be read. Try again in a minute.', b?.error?.code);
}
type Index = { files: Record<string, { sha256: string }> };
const file = <T>(i: Index, name: string) => read<T>(`${BASE}/file/${name}?sha=${encodeURIComponent(i.files[name]?.sha256 ?? '')}`);
const three = async () => { const i = await read<Index>(`${BASE}/index`); return Promise.all([file<Catalog>(i, 'screener2-catalog'), file<Meta>(i, 'screener2-meta'), file<Answer>(i, 'screener2-answer')]) };
/** the example as the page asks its server; a new publication between the list of files and a file is read once more */
export async function example(): Promise<{ cat: Catalog; api: Api }> {
  const [cat, m, a] = await three().catch(e => { if (e instanceof Said && e.code === 'EXAMPLE_FILE_REPLACED') return three(); throw e });
  const meta: Meta = { ...m, published: wib(m.published) }, answer: Answer = { ...a, rows: a.rows.map(r => ({ ...r, name: companyName(r.name ?? null) })) };
  const no = () => Promise.reject(new Said('This is an example: sign in or upgrade to change it.'));
  return { cat, api: { meta: async () => meta, screen: async () => answer, why: async t => answer.rows.find(r => r.t === t) ?? null, counts: no, find: no } };
}
