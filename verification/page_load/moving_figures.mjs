/* Does the pointer stand still while figures arrive? (PAGE_PERFORMANCE.md rule 13, KNOWN SLOP KS-13, ERRORS M1703.) For any page whose figures move while it is open: its look check opens the page with real-sized
   data and what people have on it, and calls this with the box the pointer goes to and fro in and with what sends one live update.

     import { heldUp, pointerWhileFiguresMove } from '<up to the repository root>/verification/page_load/moving_figures.mjs';
     const f = await pointerWhileFiguresMove(page, await page.locator('#chart').boundingBox(), n => feed.push(bar(n)));
     check('the pointer is not held up', !heldUp(f), f);

   A still pointer or a still price shows nothing: both have to move at once. */

/** `box`: { x, y, width, height } on the screen; `push(n)`: sends the n-th update, one a second. The frames of the page, in ms */
export async function pointerWhileFiguresMove(page, box, push, seconds = 12) {
  await page.evaluate(() => { window.__frames = []; let p = performance.now(); const f = t => { __frames.push(t - p); p = t; requestAnimationFrame(f) }; requestAnimationFrame(f) });
  for (let m = 0, n = 0, next = Date.now(), end = next + seconds * 1000; Date.now() < end; m++) {
    if (Date.now() >= next) { await push(n++); next += 1000 }
    const x = m % 400; await page.mouse.move(box.x + (x < 200 ? x : 400 - x) * box.width / 200, box.y + box.height / 2 + 40 * Math.sin(m / 30)); await page.waitForTimeout(6);
  }
  const f = (await page.evaluate(() => __frames.slice(5))).sort((a, b) => a - b);
  return { frames:f.length, nineInTen:Math.round(f[Math.floor(.9 * f.length)]), longest:Math.round(f.at(-1)), over100:f.filter(x => x > 100).length };
}
/** the budget is no frame over 100 ms; a machine that others use as well may be late twice, and never by 200 */
export const heldUp = f => f.longest >= 200 || f.over100 > 2;
