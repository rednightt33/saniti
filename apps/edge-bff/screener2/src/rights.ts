/* What an account may do on this page (the user 2026-12-27, EXEC-LIVE-PARITY stage 2). The server holds every one of these (app/screener2_rights.py):
   the page only says so before it asks, and opens the shell's box (sign in, or upgrade). */
export interface May { /** any ready-made screen, not only the one the page opens on */ presets: boolean; /** own conditions and filters, and saved screens */ filters: boolean; /** whether only the first stocks of an answer are shown */ rows: boolean; conditions: number; saved: number; /** whether there is a Backtest to send a stock to */ backtest: boolean }
/** no plan above it: the mockup, and the admin */
export const FULL: May = { presets: true, filters: true, rows: false, conditions: 20, saved: Infinity, backtest: true };
/** the page's controls (data-a) that change what a screen asks, or open what does */
const CHANGES = new Set(['add', 'quick', 'rename', 'clear', 'logic', 'loosen', 'card', 'on', 'dup', 'del', 'reset', 'save', 'mine', 'lclear', 'cap', 'adv', 'price', 'tog', 'hid', 'radar', 'rnear', 'radclr', 'rmin', 'onlyclr', 'liquid', 'ureset', 'setbr', 'noavg', 'ain', 'aout', 'or', 'delg', 'outg', 'lmode', 'notclr']);
/** the menus that only show or choose what is on the page */
const PLAIN = new Set(['presets', 'cols', 'na']);
/** the right a press needs and the account does not hold, or '' */
export function lockOf(may: May, name: string, arg: string, opening: string): string {
  if (!may.filters && (CHANGES.has(name) || name === 'menu' && !PLAIN.has(arg))) return 'screener2.change_filters';
  if (!may.presets && name === 'preset' && arg !== opening) return 'screener2.run_presets';
  return may.rows && ['near', 'look', 'whole'].includes(name) ? 'screener2.rows' : '';
}
