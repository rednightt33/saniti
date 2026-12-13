/* EXEC-SECTOR-WINDOWS: the cards whose expand window is one of the final mockups' (xv.ts and its tab files) */
import type { XDef } from './xv.ts';
import { hxWin, mkWin, mmWin, rcWin } from './xv-ov.ts';

export const XV_WINDOWS: Record<string, XDef> = { rcCard: rcWin, mmCard: mmWin, hxCard: hxWin, mkCard: mkWin };
