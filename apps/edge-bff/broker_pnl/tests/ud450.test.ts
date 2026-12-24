/* UD450 B (the user 2026-12-18: "B: perbaiki di ronde refine sekarang"), the parts of the Broker P&L layout fixes that hold
   without a browser: a segmented control's short words (c), the order in which the two cards' list columns give way (d), and
   the inventory chart's column as wide as its chart (e). The layout itself is measured in the browser: tests/look/check.mjs
   "UD450". */
import { describe, expect, it } from 'vitest';
import { segHtml } from '../src/controls.ts';
import { filterHtml } from '../src/filters.ts';
import { INV_GIVE, TRAP_GIVE } from '../src/cards.ts';
import { BEH, BSH } from '../src/words.ts';
import * as M from '../src/model.ts';
import cardsSrc from '../src/cards.ts?raw';
import segfitSrc from '../src/segfit.ts?raw';

describe('UD450 B c: a strip\'s segmented control keeps its words and offers the page\'s short ones', () => {
  it('a choice carries its short words only where they differ from its label', () => {
    const h = segHtml('beh', [['all', 'All'], ['dipadd', 'Add on dip', undefined, undefined, 'Dip buy'], ['x', 'Same', undefined, undefined, 'Same']], 'all', 'Behaviour', 'all');
    expect(h).toMatch(/data-v="dipadd"[^>]*data-sw="Dip buy">Add on dip</);
    expect(h).not.toMatch(/data-v="all"[^>]*data-sw=/);
    expect(h).not.toMatch(/data-v="x"[^>]*data-sw=/);
  });
  it('the filter bar\'s Behaviour offers the short words the cost card\'s list writes (BSH), its full words shown', () => {
    const h = filterHtml(['beh'], M.fresh());
    for (const k of M.BKEYS) expect(h).toContain(`data-v="${k}" data-sw="${BSH[k]}">${BEH[k]}</button>`);
  });
  it('the fit narrows the padding to 4 px and the gaps to 1 px at least, tries the short words, then scrolls with its cue', () => {
    expect(segfitSrc).toMatch(/const P0 = 9, PMIN = 4, G0 = 2, GMIN = 1;/);
    const order = ['padFor(s, room, false)', 'padFor(s, room, true)', "s.classList.add('scr')"].map(x => segfitSrc.indexOf(x));
    expect(order.every(i => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('UD450 B d: the columns that give way where a list does not fit its card', () => {
  it('the inventory\'s Share first, then Corr.; the cost card\'s Behaviour first, then Lots; the key figures never', () => {
    expect([...INV_GIVE]).toEqual(['share', 'corr']);
    expect([...TRAP_GIVE]).toEqual(['beh', 'inv']);
    for (const k of ['key', 'inv', 'avg', 'dist']) expect(INV_GIVE as readonly string[]).not.toContain(k);
    for (const k of ['key', 'pct', 'avg']) expect(TRAP_GIVE as readonly string[]).not.toContain(k);
  });
});

describe('UD450 B e: the inventory chart\'s column is as wide as its chart', () => {
  it('the column carries the chart\'s width, so its legend wraps inside it', () => {
    expect(cardsSrc).toMatch(/<div class="icol" style="width:\$\{cw\}px">/);
  });
  it('the list goes beside the chart only where its columns fit beside a chart of at least half the card', () => {
    expect(cardsSrc).toMatch(/side = Wd >= 700 && room - 24 - full\.nat >= Math\.round\(room \* 0\.5\)/);
  });
});
