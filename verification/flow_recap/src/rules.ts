/* The Terminal's own rules of Trade Flow · Net Ratio, view Imbalance (FL58, EXEC UD1172), taken as they are: build.mjs bundles them for the mockup, so a bar, its strength and its dot are what the indicator would draw. Nothing is worked out a second time here */
import { MONEY, MONEY_INKS, SIZE_WORDS, moneySize, moneyTone, tradeSides } from '../../../apps/edge-bff/terminal/src/data/flowViews.ts';
import { refRead } from '../../../apps/edge-bff/terminal/src/calc/flow.ts';
(globalThis as any).TFR = { MONEY, MONEY_INKS, SIZE_WORDS, moneySize, moneyTone, tradeSides, refRead };
