/* What the page shows only when somebody points at or opens something: the menus of the filter row, the sentence of a condition beside its field, the boxes of brokers, of the columns and of a column's settings, and the window to choose brokers. A file of its own beside the page's script (vite.config.ts), asked for once the
   page stands (page.ts). */
export { menuOf } from './menus.ts';
export { sayOf } from './say.ts';
export { hideSay, sayTips } from './say-tip.ts';
export { brokerBox, colsBox, gearBox, pickBrokers } from './boxes.ts';
import { phoneBoxes } from '../../shared/phone-box.ts';
phoneBoxes();   // a box on a phone comes from below (verification/mobile_qa/REPORT.md): from this file's arrival, whoever asked for it
