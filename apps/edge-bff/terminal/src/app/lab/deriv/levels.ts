/* Breakout Quality on the price (calc/breakoutRule.ts counts and finds the lines, this names them): the levels that were broken, how each ended and its retest, and the ones a close would have to be beyond next */
import type { Params } from '../../../calc/indicators';
import { levelsOf, type Level } from '../../../calc/breakoutRule';
import { priceText } from '../../../data/priceText';

export { priceText }; export type { Level };
export const levels = (raw: any, p: Params, daily = false): Level[] => levelsOf(raw, p, daily).map(l => l.next ? { ...l, next:`${l.next} ${priceText(l.price)}` } : l);
/** what of it is drawn on the price: its marks, the broken levels or the next ones */
export const drawsOnPrice = (p: Params): boolean => p.marks !== 'Off' || p.level !== false || p.next !== false;
