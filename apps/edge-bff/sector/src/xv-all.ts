/* EXEC-SECTOR-WINDOWS: the cards whose expand window is one of the final mockups' (xv.ts and its tab files) */
import type { XDef } from './xv.ts';
import { hxWin, mkWin, mmWin, rcWin } from './xv-ov.ts';
import { raWin, rbWin, rdWin, rlWin, rwWin } from './xv-rs.ts';
import { dsWin, rmWin, rqWin, rtWin } from './xv-rot.ts';
import { pmWin, prWin, psWin, ptWin } from './xv-pm.ts';
import { baWin, bdWin, bhWin, bnWin, btWin } from './xv-br.ts';

export const XV_WINDOWS: Record<string, XDef> = { rcCard: rcWin, mmCard: mmWin, hxCard: hxWin, mkCard: mkWin,
  rsA: raWin, rsB: rbWin, rsW: rwWin, rsD: rdWin, rsL: rlWin,
  rotA: rmWin, rotD: dsWin, rotB: rtWin, rotC: rqWin,
  pmM: pmWin, pmR: prWin, pmT: ptWin, pmS: psWin,
  brH: bhWin, brT: btWin, brA: baWin, brN: bnWin, brD: bdWin };
