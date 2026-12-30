/* EXEC-INDICATOR-BOARD stage 3: the Indicators tab's worker: it keeps the coins filled (feed.ts), computes every cell and tells the page what to draw, so the page stays quick while prices
   move. What needs the session is asked through the page (door.ts `send`), and it rests while the tab is not seen. Nothing here is computed on a server. */
import { codeText } from '../../../shared/instrument-code.ts';
import { makeDoor, type Said } from '../../../terminal/src/app/lab/board/door.ts';
import { type Clock, Feed } from '../../../terminal/src/app/lab/board/feed.ts';
import { frameOf, needsOf } from './frame.ts';
import type { FromWorker, ToWorker, Want } from './protocol.ts';
import { Sheet } from './sheet.ts';

const page = self as unknown as { postMessage(m: FromWorker): void; onmessage: ((e: MessageEvent<ToWorker>) => void) | null }, SOON_MS = 250;
let asked = 0; const waiting = new Map<number, (a: Said) => void>();
const door = makeDoor((path, body) => new Promise(done => { waiting.set(++asked, done); page.postMessage({ ask: asked, path, body }) }));

/* shared/seen.ts for a worker: the page says when the tab is seen */
let seen = true; const watch = new Set<(on: boolean) => void>();
const clock: Clock = { seen: () => seen, now: () => Date.now(), after: (ms, fn) => { setTimeout(fn, ms) }, onSeen: fn => { watch.add(fn); return () => { watch.delete(fn) } },
  every(ms, fn) { let due = false; const turn = setInterval(() => { if (seen) fn(); else due = true }, ms), off = clock.onSeen(on => { if (on && due) { due = false; fn() } }); return () => { clearInterval(turn); off() } } };

let want: Want | null = null, timer = 0, fresh = false;
const draw = () => { clearTimeout(timer); timer = 0; if (!want || !seen) return; feed.show(needsOf(want, sheet)); page.postMessage({ frame: frameOf(want, sheet, feed, Date.now() / 1000, fresh) }); fresh = false };
const feed = new Feed(door, clock, () => { timer ||= setTimeout(draw, SOON_MS) as unknown as number }, new AbortController().signal), sheet = new Sheet(feed.coins, codeText);
clock.every(30_000, draw);        // "24 hours ago" and what is late move on without a new price

page.onmessage = ({ data: m }) => {
  if ('want' in m) { want = m.want; clearTimeout(timer); timer = setTimeout(draw, 0) as unknown as number }
  else if ('seen' in m) { if (m.seen === seen) return; seen = m.seen; for (const fn of [...watch]) fn(seen); if (seen) { fresh = true; draw() } }
  else if ('said' in m) { waiting.get(m.said)?.(m.answer); waiting.delete(m.said) }
  else door.assets().then(assets => page.postMessage({ assets }), () => page.postMessage({ assets: null }));
};
