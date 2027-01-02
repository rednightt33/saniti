/* The page's files beside its one script, asked for once each: the cards (cards.ts) when the page stands or by the first answer that needs them, the chart of a pattern beside the pointer (pat-tip.ts) when it stands. The name of
   each holds its content (vite.config.ts), so it is kept for good. */
import { apart } from '../../shared/load-apart.ts';
import type * as Cards from './cards.ts';
import type * as Tips from './pat-tip.ts';
import type * as Panes from './panes.ts';
import type * as Add from './add.ts';
import type * as Parts from './parts.ts';
import type * as Press from './press.ts';
import type * as Beside from './beside-chart.ts';
import type * as Days from './over-days.ts';
import type * as Measure from './measure-card.ts';
import type * as Phone from './phone.ts';
import type * as Talk from './talk.ts';
import type * as WholeList from './whole.ts';
declare const __ADD__: string, __PARTS__: string, __MEASURE__: string, __BESIDE__: string, __DAYS__: string, __CARDS__: string, __TIPS__: string, __PANES__: string, __PRESS__: string, __PHONE__: string, __TALK__: string, __WHOLE__: string;
export const { now: cards, load: loadCards } = apart<typeof Cards>(() => __CARDS__, 'aiCards');
/** the chart of one stock with its indicators (panes.ts) */
export const { now: panes, load: loadPanes } = apart<typeof Panes>(() => __PANES__, 'aiPanes');
/** what a press opens (press.ts): asked for once the page stands, and by the first press that needs it */
export const { now: press, load: loadPress } = apart<typeof Press>(() => __PRESS__, 'aiPress');
/** the menu of a chip (parts.ts) */
export const { load: loadParts } = apart<typeof Parts>(() => __PARTS__, 'aiParts');
/** the window of the "+" beside the chips, and of brokers by their codes (add.ts) */
export const { load: loadAdd } = apart<typeof Add>(() => __ADD__, 'aiAdd');
/** the calculator's answers (measure-card.ts) */
export const { now: measures, load: loadMeasure } = apart<typeof Measure>(() => __MEASURE__, 'aiMeasure');
/** the page beside a chart of the Terminal, and the days of that chart read by the service's formulas (UD1034) */
export const { load: loadBeside } = apart<typeof Beside>(() => __BESIDE__, 'aiBeside');
export const { load: loadDays } = apart<typeof Days>(() => __DAYS__, 'aiDays');
/** the page on a phone, while EDGE's bar draws its head (EXEC-MOBILE-LOOK stage 4) */
export const { load: loadPhone } = apart<typeof Phone>(() => __PHONE__, 'aiPhone');
export const { load: loadTips } = apart<typeof Tips>(() => __TIPS__, 'aiTips');
/** what a word means, Rewind and Branch (talk.ts) */
export const { load: loadTalk } = apart<typeof Talk>(() => __TALK__, 'aiTalk');
/** the window with every row of an answer (whole.ts) */
export const { now: lists, load: loadLists } = apart<typeof WholeList>(() => __WHOLE__, 'aiWhole');
