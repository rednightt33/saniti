/* The file of cards.ts, asked for once: when the page stands, or by the first answer that needs it. Its name holds its content (vite.config.ts), so it is kept for good. */
import type * as Cards from './cards.ts';
declare const __CARDS__: string;
let have: typeof Cards | null = null, coming: Promise<typeof Cards> | null = null;
export const cards = (): typeof Cards | null => have;
export function loadCards(): Promise<typeof Cards> {
  return coming ??= new Promise<typeof Cards>((ok, no) => { const s = document.createElement('script'); s.src = new URL(`assets/${__CARDS__}`, document.baseURI).href; s.onload = () => { have = (globalThis as unknown as { aiCards?: typeof Cards }).aiCards ?? null; have ? ok(have) : no(new Error('cards')) }; s.onerror = () => { s.remove(); no(new Error('cards')) }; document.head.append(s) }).catch(e => { coming = null /* asked for again by the next answer */; throw e });
}
