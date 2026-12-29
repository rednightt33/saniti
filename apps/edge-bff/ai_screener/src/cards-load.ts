/* The page's files beside its one script, asked for once each: the cards (cards.ts) when the page stands or by the first answer that needs them, the chart of a pattern beside the pointer (pat-tip.ts) when it stands. The name of
   each holds its content (vite.config.ts), so it is kept for good. */
import type * as Cards from './cards.ts';
import type * as Tips from './pat-tip.ts';
import type * as Panes from './panes.ts';
import type * as Press from './press.ts';
declare const __CARDS__: string, __TIPS__: string, __PANES__: string, __PRESS__: string;
let have: typeof Cards | null = null, coming: Promise<typeof Cards> | null = null;
const file = <T,>(name: string, as: string): Promise<T> => new Promise<T>((ok, no) => { const s = document.createElement('script'); s.src = new URL(`assets/${name}`, document.baseURI).href; s.onload = () => { const x = (globalThis as unknown as Record<string, T | undefined>)[as]; x ? ok(x) : no(new Error(as)) }; s.onerror = () => { s.remove(); no(new Error(as)) }; document.head.append(s) });
export const cards = (): typeof Cards | null => have;
export const loadCards = (): Promise<typeof Cards> => coming ??= file<typeof Cards>(__CARDS__, 'aiCards').then(x => have = x).catch(e => { coming = null /* asked for again by the next answer */; throw e });
let drawn: typeof Panes | null = null, drawing: Promise<typeof Panes> | null = null;
/** the chart of one stock with its indicators (panes.ts) */
export const panes = (): typeof Panes | null => drawn;
export const loadPanes = (): Promise<typeof Panes> => drawing ??= file<typeof Panes>(__PANES__, 'aiPanes').then(x => drawn = x).catch(e => { drawing = null; throw e });
let pressed: Promise<typeof Press> | null = null;
/** what a press opens: the Columns menu and the box that saves a screen (press.ts) */
export const loadPress = (): Promise<typeof Press> => pressed ??= file<typeof Press>(__PRESS__, 'aiPress').catch(e => { pressed = null; throw e });
export const loadTips = (): Promise<typeof Tips> => file<typeof Tips>(__TIPS__, 'aiTips');
