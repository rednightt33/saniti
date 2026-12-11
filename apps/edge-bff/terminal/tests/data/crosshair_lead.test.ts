/* EXEC-CROSSHAIR-FLING (ERRORS M604, the user 2026-12-06): after a throw the price chart glides on, and its crosshair rode
   along with the candles instead of staying under the pointer. lightweight-charts fires a following chart's crosshair
   event again after each of its scrolls, at the screen point the crosshair was put there from code; sent back, it moved
   the leading chart's crosshair. The chart under the pointer leads; a following chart's event with a point is not sent on.
   The browser check that throws the chart is verification/terminal_api/terminal_look/fling_check.mjs. */
import { describe, expect, it } from 'vitest';
import { followerEcho, pointerLead } from '../../src/app/crosshairLead';

const SRC = import.meta.glob('../../src/app/*.ts', { query:'?raw', import:'default', eager:true }) as Record<string, string>;

/** the handler text of every `subscribeCrosshairMove(...)` call in a file (balanced parentheses) */
function handlers(text: string): string[] {
  const out: string[] = [];
  let at = text.indexOf('subscribeCrosshairMove(');
  while (at >= 0) {
    let i = at + 'subscribeCrosshairMove('.length, depth = 1;
    for (; i < text.length && depth; i++) { if (text[i] === '(') depth++; else if (text[i] === ')') depth-- }
    out.push(text.slice(at, i));
    at = text.indexOf('subscribeCrosshairMove(', i);
  }
  return out;
}

describe('the chart under the pointer leads the crosshair', () => {
  it('an event with a point from a chart the pointer is not over is an echo; a clear always passes', () => {
    const over = () => true, away = () => false;
    expect(followerEcho({ point:{ x:120, y:40 } }, away)).toBe(true);
    expect(followerEcho({ point:{ x:120, y:40 } }, over)).toBe(false);
    expect(followerEcho({ point:null }, away)).toBe(false);          // the pointer left a chart: the others clear
    expect(followerEcho({}, away)).toBe(false);
    expect(followerEcho({ point:{ x:-1, y:0 } }, away)).toBe(true);  // off the bars, still not the pointer's chart
    expect(followerEcho({ point:{ x:120, y:40 } }, undefined)).toBe(false);   // no rule known: as before
  });

  it('follows the pointer entering, moving over and leaving the chart', () => {
    const el = new EventTarget(), leads = pointerLead(el);
    expect(leads()).toBe(false);
    el.dispatchEvent(new Event('pointerenter')); expect(leads()).toBe(true);
    el.dispatchEvent(new Event('pointerleave')); expect(leads()).toBe(false);
    el.dispatchEvent(new Event('pointermove')); expect(leads()).toBe(true);   // a pointer already over the chart at load
  });

  it('every crosshair handler that moves another chart skips a following chart\'s echo', () => {
    const moving = /setCrosshairPosition|clearCrosshairPosition|crossAt\(|crosshairAt\(|follow\(/;
    const found: string[] = [];
    for (const [file, text] of Object.entries(SRC)) {
      for (const h of handlers(text)) {
        if (!moving.test(h)) continue;
        found.push(file);
        expect(/followerEcho\(|\.over\b/.test(h), `${file}: ${h.slice(0, 160)}`).toBe(true);
      }
    }
    expect(found.length).toBeGreaterThanOrEqual(4);   // flow.ts (price and Flow chart), assets.ts (the asset panes, follow x2)
  });

  /* the user 2026-12-11 ("hover state ke main chart, tidak ada X dan Y axis ... di inventory vs institutional. Harusnya
     seperti broker inventory"): a crosshair put on a chart from code fires no crosshair event, so a panel that listened to
     the price chart's own event followed only a hover on the price chart. Every panel listens on ctx.onCross, which
     flow.ts announces from both charts' hovers and from ctx.crosshairAt (the panels' and the asset panes' hovers). */
  it('a panel follows the crosshair through ctx.onCross, announced from every source', () => {
    const owners = new Set(['../../src/app/flow.ts', '../../src/app/assets.ts', '../../src/app/axis.ts']);
    for (const [file, text] of Object.entries(SRC)) {
      if (owners.has(file)) continue;
      expect(/(?:ctx\.)?chart\.subscribeCrosshairMove\(/.test(text), `${file} listens to the price chart's crosshair; use ctx.onCross`).toBe(false);
    }
    const flow = SRC['../../src/app/flow.ts'];
    const at = flow.slice(flow.indexOf('ctx.crosshairAt = '), flow.indexOf('flowChart.subscribeCrosshairMove('));
    expect(at, 'ctx.crosshairAt announces the session').toMatch(/announce\(i\)/);
    for (const h of handlers(flow)) expect(h, 'each chart hover announces the session').toMatch(/announce\(null\)[\s\S]*announce\(i\)/);
    const listeners = Object.entries(SRC).filter(([, t]) => /ctx\.onCross\(/.test(t)).map(([f]) => f.split('/').pop());
    expect(listeners).toEqual(expect.arrayContaining(['broker.ts', 'instRetail.ts', 'popout.ts', 'events.ts']));
  });
});
