/* UD442 B (the user 2026-12-18, "B"; EXEC-FEATURE-ADD-17DEC FA6, the 1:1 check with the final mockup, ERRORS M899): the
   Broker inventory window's head shows the mockup's two buttons, "Pop in" (the dock: back into the right panel, the
   mockup's ⤢ drawn as the design system's expand icon) and "Close", 16 px with a 1.6 stroke, and no pin; every other
   Terminal window keeps the shared head (pin, "Back to panel", close). src/ui/floatwin.ts headButtons; the look and the
   buttons' places are measured in the browser by look_check11 ("UD442 B"). */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { headButtons } from '../../src/ui/floatwin';

const ROOT = new URL('../../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), 'utf8');
/* the buttons of a head: [data-act or data-tool, title, the svg's width, height, stroke width, its path] */
const buttons = (html: string) => [...html.matchAll(/<button [^>]*data-(act|tool)="([^"]+)"([^>]*)>(.*?)<\/button>/gs)].map(m => {
  const svg = m[4];
  return { act:m[2], title:/title="([^"]*)"/.exec(m[3])?.[1] ?? null, label:/aria-label="([^"]*)"/.exec(m[3])?.[1] ?? null,
    w:/width="(\d+)"/.exec(svg)?.[1], h:/height="(\d+)"/.exec(svg)?.[1], stroke:/stroke-width="([\d.]+)"/.exec(svg)?.[1], d:/ d="([^"]+)"/.exec(svg)?.[1] };
});
/* the design system's sprite (rule 9: 16 px, stroke 1.6): the symbols the 'popin' head draws */
const SPRITE = readFileSync(new URL('../../../.claude/skills/edge-design-system/assets/icons.svg', ROOT), 'utf8');
const symbol = (id: string) => new RegExp(`<symbol id="${id}"[^>]*><path d="([^"]+)"`).exec(SPRITE)?.[1];

describe('UD442 B: the window heads', () => {
  it('the Broker inventory window ("popin"): Pop in and Close only, the mockup\'s titles, the design system\'s icons at 16 px, stroke 1.6', () => {
    const b = buttons(headButtons({ title:'Broker inventory', onDock:() => {}, head:'popin' }));
    expect(b.map(x => x.act)).toEqual(['dock', 'close']);
    expect(b.map(x => x.title)).toEqual(['Pop in', 'Close']);
    expect(b.map(x => x.label)).toEqual(['Pop in Broker inventory to the right panel', 'Close Broker inventory window']);
    for (const x of b) { expect([x.w, x.h, x.stroke]).toEqual(['16', '16', '1.6']) }
    expect(b[0].d).toBe(symbol('i-expand')); expect(b[1].d).toBe(symbol('i-x'));
    expect(symbol('i-expand')).toBeTruthy();
  });
  it('every other window keeps the shared head: its tools, pin, "Back to panel" when it docks, and close, at 14 px', () => {
    const tool = { act:'csv', label:'Copy the table as CSV', icon:'<svg width="14" height="14" stroke-width="1.4"><path d="M0 0"/></svg>' };
    const bs = buttons(headButtons({ title:'Broker summary', tools:[tool], onDock:() => {} }));
    expect(bs.map(x => x.act)).toEqual(['csv', 'pin', 'dock', 'close']);
    expect(bs.find(x => x.act === 'dock')!.title).toBe('Back to panel');
    expect(bs.filter(x => x.act !== 'csv').map(x => x.w)).toEqual(['14', '14', '14']);
    expect(buttons(headButtons({ title:'Institutional vs Retail', head:'terminal' })).map(x => x.act)).toEqual(['pin', 'close']);
    /* a 'popin' head without a dock has only its close (no pin either) */
    expect(buttons(headButtons({ title:'X', head:'popin' })).map(x => x.act)).toEqual(['close']);
  });
  it('only the Broker inventory window asks for the "popin" head, and it never stores a pin', () => {
    const pop = read('src/app/popout.ts');
    const calls = [...pop.matchAll(/openWin\(\{[^\n]*/g)].map(m => m[0]);
    expect(calls).toHaveLength(1);                                    // EXEC-REFINE-23DEC D4/D22: a pick on the chart no longer opens the window a second way
    expect(calls[0]).toContain("head:k === 'inv' ? 'popin' : 'terminal'");
    expect(pop).not.toContain('ml.win.inv');                          // its place is the window's own to keep (ui/floatwin.ts) ...
    expect(read('src/ui/floatwin.ts')).toContain('p = p && !!pinBtn;');   // ... which never pins a window without the pin button
    for (const f of ['src/app/instRetail.ts', 'src/app/algo/edgeAlgo.ts']) expect(read(f)).not.toContain("'popin'");
  });
});
