/* EXEC-CHART-PATTERNS PS-R2 (CP62 2B, the user 2026-12-18: "disimpan per akun dan muncul lagi di kunjungan berikutnya ...
   dengan rese to EDGE target"): the pole's starts the person set, kept for the account. The page keeps them in one
   localStorage key of the storage registry (shared/edge-session.ts STORAGE: `user`, `sync`, cap pattern_scan.view); the
   shell copies it to the account (GET/PUT /api/v1/preferences/{key}, app/preferences.py) and back on every device, and on a
   409 PREFERENCE_CONFLICT (another device wrote first) writes the account's value here, which reaches this page as a
   `storage` event: the page reads it again and redraws (onChange). A sign-out clears it with the account's other keys. The
   value: the map of src/model.ts Poles, at most POLE_CAP starts within POLE_BYTES (the preferences take 64 KB a key). */
import { putPole, readPoles, type OwnPole, type Poles } from './model.ts';

/* ERRORS M926 (CI red on main 828a40f7): the storage registry this key stands in (shared/edge-session.ts) is in every page's
   bundle, so a key that named the lab indicator I68's formula key put it before every principal
   (tests/test_3f_public_bundles.py, test_releases.py); the key names no lab item. Starts set under the earlier key (the
   admin's, on the beta, the day it was built) are not carried over: a key the registry does not list is never read. */
export const POLE_KEY = 'edge.pattern_poles';

export interface PoleStore { get(key: string): OwnPole | null; set(key: string, v: OwnPole | null): void; onChange(fn: () => void): void }

export function poleStore(): PoleStore {
  let held: Poles | null = null;
  const subs: (() => void)[] = [];
  const all = () => {
    if (!held) { let text: string | null = null; try { text = localStorage.getItem(POLE_KEY) } catch { /* storage off: none kept */ } held = readPoles(text) }
    return held;
  };
  // the account's copy written here by the shell (another device, a version conflict) or another tab
  if (typeof addEventListener === 'function') addEventListener('storage', e => { if (e.key === POLE_KEY || e.key === null) { held = null; subs.forEach(f => f()) } });
  return {
    get: key => all()[key] ?? null,
    set(key, v) {
      held = putPole(all(), key, v);
      // written even when empty ("{}"): the shell sends a change, never a removal (a removal is a sign-out's clean-up)
      try { localStorage.setItem(POLE_KEY, JSON.stringify(held)) } catch { /* storage off: kept for this page only */ }
    },
    onChange: fn => { subs.push(fn) },
  };
}
