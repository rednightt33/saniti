/* Self-test of the KNOWN SLOP probe: every planted slop of fixture.html (the "wrong" side of each section) is found with
   its class and kind, and its "right" side gives no failing row and no row of its class. Also the focus walk's mark: a
   blue focus outline is caught, the design system's grey one is not. A probe change that stops catching a planted slop,
   or starts flagging the rule's own example, fails here.
   Usage: node docs/known-slop/probe/selftest.mjs [--shots DIR]   (--shots docs/known-slop/screenshots: also writes the
   crop of each section, 1x, under the name KNOWN_SLOP.md links; the pictures change only when the fixture does) */
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { measure } from './measure.mjs';
import { loadPlaywright, focusMarkOf, stickyBands, thickLines } from './slop_probe.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const URL_ = pathToFileURL(join(HERE, 'fixture.html')).href;
// section -> [class, the kinds its wrong side must show, the picture's name in ../screenshots/]
const PLANTED = {
  // (R23: a chip cut at a row's edge is caught; the chips of a row clamped to one line are hidden whole, not cut)
  ks01:['KS-01', ['text-cut', 'label-wraps', 'text-clipped-by-its-box'], 'ks01-text-cut-or-wrapped.png'],
  ks02:['KS-02', ['blank-right-of-controls'], 'ks02-blank-beside-controls.png'],
  ks03:['KS-03', ['last-row-cut'], 'ks03-last-row-cut.png'],
  ks04:['KS-04', ['pop-past-the-screen-y'], 'ks04-pop-past-the-screen.png'],
  ks06:['KS-06', ['blue-state-line', 'native-checkbox-colour', 'native-checkbox-blue'], 'ks06-state-marks.png'],
  ks08:['KS-08', ['text-over-text'], 'ks08-control-over-names.png'],
  // R23: a label over a row the list shows and a clamp that paints its later lines over the next text are caught; rows
  // scrolled out of the list and the lines a clamp with its overflow hidden cuts are not drawn, so they are not text over text
  ks08b:['KS-08', ['text-over-text'], 'ks08-clipped-text.png'],
  // ERRORS M851 (the user 2026-12-17): an icon alone in a badge in its middle on both axes
  ks34:['KS-34', ['icon-off-centre-in-badge'], 'ks34-icon-off-centre-in-badge.png'],
  // ERRORS M850 (the user 2026-12-17): a template's codes where the person reads words
  ks35:['KS-35', ['template-code-shown'], 'ks35-template-code-shown.png'],
  // EXEC-REFINE-17DEC RF22: a control row whose second line starts at the far side, a group of controls split across two
  // lines, and a sticky head whose band (the scroll box's top padding) lets rows through; the rule's side covers the band
  // with a pseudo-element the pointer goes through (pixels, not hit-testing)
  // EXEC-REFINE-23DEC D20 (the user 2026-12-23: "jarak antara kolom harus rapi"): a table's columns with uneven gaps and heads
  // that do not stand over their figures
  ks40:['KS-40', ['column-gaps-uneven', 'head-off-its-figures'], 'ks40-uneven-columns.png'],
  // ERRORS M1550 (the user 2026-12-28: "yang 1 itu bordernya lebih tebal dari yang lain"): two lines side by side read as one thick one
  ks43:['KS-43', ['two-lines-as-one'], 'ks43-two-lines-as-one.png'],
  ks36:['KS-36', ['control-row-lines-apart', 'control-group-split', 'sticky-head-lets-rows-through'], 'ks36-laptop-rows-and-sticky-heads.png'],
  // ERRORS M1511 (the user 2026-12-27): a bar of filters whose last buttons go under the others on a laptop; the rule's side has it on one line, its last words left out
  ks36b:['KS-36', ['filter-bar-on-two-lines'], 'ks36b-filter-bar-on-two-lines.png'],
};
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport:{ width:1440, height:900 }, deviceScaleFactor:1 })).newPage();
await page.goto(URL_, { waitUntil:'load' });
await page.waitForTimeout(200);
const bad = [];
for (const [id, [cls, kinds, picture]] of Object.entries(PLANTED)) {
  const frame = id === 'ks04' ? ' .screen' : '';
  const wrong = await page.evaluate(measure, { root:`#${id} .wrong`, frame:frame ? `#${id} .wrong${frame}` : null });
  const right = await page.evaluate(measure, { root:`#${id} .right`, frame:frame ? `#${id} .right${frame}` : null });
  if (id === 'ks36') { wrong.push(...await stickyBands(page, { root:`#${id} .wrong` })); right.push(...await stickyBands(page, { root:`#${id} .right` })) }
  // read from the pixels, so the section has to stand on the screen; every other section's right side is looked at too
  await page.locator(`#${id}`).scrollIntoViewIfNeeded(); wrong.push(...await thickLines(page, { root:`#${id} .wrong` })); right.push(...await thickLines(page, { root:`#${id} .right` }));
  for (const k of kinds) if (!wrong.some(r => r.cls === cls && r.kind === k)) bad.push(`${id}: the planted ${cls} ${k} was not found (${JSON.stringify(wrong)})`);
  const noisy = right.filter(r => r.level === 'fail' || r.cls === cls);
  if (noisy.length) bad.push(`${id}: the rule's own example flagged: ${JSON.stringify(noisy)}`);
  console.log(`${id} ${cls}: wrong ${wrong.filter(r => r.cls === cls).map(r => r.kind).join(', ') || '-'}; right ${right.length ? right.map(r => r.cls + ' ' + r.kind).join(', ') : 'clean'}`);
  if (shots) await page.locator(`#${id}`).screenshot({ path:join(shots, picture) });
}
// the focus walk's mark (KS-06): blue outline on the wrong side, the grey ring on the right side
await page.focus('#ks06 .wrong .focus-me');
const w = await page.evaluate(focusMarkOf);
await page.focus('#ks06 .right .focus-me');
const r = await page.evaluate(focusMarkOf);
if (!w || !w.blue) bad.push(`ks06: a blue focus outline not caught: ${JSON.stringify(w)}`);
if (!r || r.blue || r.double) bad.push(`ks06: the grey focus ring flagged: ${JSON.stringify(r)}`);
await page.focus('#ks06 .wrong .q2');
const wd = await page.evaluate(focusMarkOf);
await page.focus('#ks06 .right .q2');
const rd = await page.evaluate(focusMarkOf);
if (!wd || !wd.double) bad.push(`ks06: an outline and a focus ring together not caught: ${JSON.stringify(wd)}`);
if (!rd || rd.double || rd.blue) bad.push(`ks06: the field's own focus (the shadow) flagged: ${JSON.stringify(rd)}`);
console.log(`ks06 focus: wrong ${w && w.blue ? 'blue ' + w.blue : '-'}, ${wd && wd.double ? 'double' : '-'}; right ${r && !r.blue && rd && !rd.double ? 'clean' : 'FLAGGED'}`);
await browser.close();
if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
console.log('slop_probe self-test: every planted slop found, every right side clean');
