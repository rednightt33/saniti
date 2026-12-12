/* UD154 (the user 2026-12-07: "'milik jendela sendiri' berlaku juga untuk pilihan tampilan ini"; check C1207-H06): a
   window's view choices (the Depth vs size Top N, the inventory's hidden or selected layers) stay in the window; closing
   it gives the page its own back. The copy covers every key of the page's view state, so a new choice needs no list. */
import { describe, expect, it } from 'vitest';
import { UI, viewCopy, viewRestore } from '../src/state.ts';

describe('UD154: the window works on a copy of the page\'s view choices', () => {
  it('the Top N, the selected layer and the hidden layers come back as the page had them, and the restore says so', () => {
    UI.TOP = '30' as typeof UI.TOP; UI.INVSEL = 'PD-F'; UI.INVHIDE = new Set(['YU-D']);
    const page = viewCopy();
    UI.TOP = '100' as typeof UI.TOP; UI.INVSEL = 'BK-F'; UI.INVHIDE.add('PD-F'); UI.INVHIDE.delete('YU-D');
    expect(viewRestore(page)).toBe(true);
    expect(UI.TOP).toBe('30'); expect(UI.INVSEL).toBe('PD-F'); expect([...UI.INVHIDE]).toEqual(['YU-D']);
  });
  it('a choice the window did not touch, and any key added later, comes back too; nothing changed reports false', () => {
    UI.ISORT = [{ k: 'inv', dir: -1 }]; (UI as any).NEWKEY = { a: 1 };
    const page = viewCopy();
    UI.ISORT[0].dir = 1; (UI as any).NEWKEY.a = 2;
    expect(viewRestore(page)).toBe(true);
    expect(UI.ISORT).toEqual([{ k: 'inv', dir: -1 }]); expect((UI as any).NEWKEY).toEqual({ a: 1 });
    expect(viewRestore(viewCopy())).toBe(false);
    delete (UI as any).NEWKEY;
  });
  it('the copy is the page\'s at the time: later window choices do not reach it', () => {
    const page = viewCopy();
    UI.INVHIDE.add('ZZ-D');
    expect(page.INVHIDE.has('ZZ-D')).toBe(false);
    viewRestore(page);
  });
});
