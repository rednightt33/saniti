/* a price as short as it can be told on the chart: 3,370; 94,761; 0.000012345 */
import { numberFormat } from './intlCache';

const TENTH = numberFormat('en-US', { maximumFractionDigits:1 }), WHOLE = numberFormat('en-US', { maximumFractionDigits:0 });
export const priceText = (v: number): string => v >= 20000 ? WHOLE.format(v) : v >= 1000 ? TENTH.format(v) : String(+v.toPrecision(5));
