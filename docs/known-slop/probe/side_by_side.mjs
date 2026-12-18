/* KS-38 (ERRORS M911, the user 2026-12-18: "saya minta screenshot hasil pengecekan disandingkan dengan mockup yang tadi sudah
   kita agree"): one picture per box of an agreed mockup, the mockup's figure at the left and the build in the same state at
   the right, at the same scale, with the box's name and what still differs written under them. The pictures go to the user
   before a deploy that the mockup covers; this file only lays them out (a page's own script takes the shots).

   import { compose } from '…/docs/known-slop/probe/side_by_side.mjs';
   await compose([{ title, mock: 'a.png', build: ['b.png', …], notes: ['…'] }, …], OUT, { mockLabel, buildLabel, dsf: 2 })
   → OUT/sbs_01.png, sbs_02.png, … (one per pair) and their list.
   `dsf` is the device scale the shots were taken at: they are shown at their CSS size, so a mockup and a build shot at the
   same width read at the same scale. A pair without a build picture says so in red (a box not built is a difference). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('side_by_side: playwright not found');
})();

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const png = f => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
/** a PNG's size in pixels, from its header */
const size = f => { const b = readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } };

export async function compose(pairs, out, { mockLabel = 'Mockup (agreed)', buildLabel = 'Build', dsf = 2 } = {}) {
  const browser = await playwright.chromium.launch(), files = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: dsf });
    for (const [i, p] of pairs.entries()) {
      const img = (f, scale) => { if (!f || !existsSync(f)) return `<div class="none">No picture: ${esc(f ? 'the state was not reached' : 'not built')}</div>`;
        const s = size(f), d = p.dsf?.[scale] ?? dsf; return `<img src="${png(f)}" width="${Math.round(s.w / d)}" height="${Math.round(s.h / d)}" alt="">` };
      const builds = [].concat(p.build ?? []);
      const html = `<!doctype html><meta charset="utf-8"><style>
        body{margin:0;padding:20px 24px;font:13px/1.5 Inter,system-ui,sans-serif;color:#171717;background:#fff}
        h1{margin:0 0 12px;font-size:16px;font-weight:600}
        .row{display:flex;gap:24px;align-items:flex-start}
        .col{display:flex;flex-direction:column;gap:10px;align-items:flex-start}
        .lab{font-size:11.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#8f8f8f}
        .pic{padding:12px;border:1px dashed #d9d9d9;border-radius:10px;background:#fafafa;display:flex;flex-direction:column;gap:12px}
        img{display:block}
        .none{padding:24px;color:#e5484d;font-weight:600}
        ul{margin:14px 0 0;padding-left:18px;max-width:1300px} li{margin:2px 0}
        .ok{color:#0a7d4f}</style>
        <h1>${esc(p.title)}</h1>
        <div class="row"><div class="col"><span class="lab">${esc(mockLabel)}</span><div class="pic">${img(p.mock, 'mock')}</div></div>
          <div class="col"><span class="lab">${esc(buildLabel)}</span><div class="pic">${builds.length ? builds.map(b => img(b, 'build')).join('') : img(null)}</div></div></div>
        ${p.notes?.length ? `<ul>${p.notes.map(n => `<li${/^Same/.test(n) ? ' class="ok"' : ''}>${esc(n)}</li>`).join('')}</ul>` : ''}`;
      await page.setContent(html); await page.waitForTimeout(100);
      const f = join(out, `sbs_${String(i + 1).padStart(2, '0')}.png`);
      const box = await page.evaluate(() => ({ w: Math.ceil(document.body.scrollWidth), h: Math.ceil(document.body.scrollHeight) }));
      await page.setViewportSize({ width: Math.max(box.w, 600), height: 900 });
      await page.screenshot({ path: f, fullPage: true }); files.push(resolve(f));
    }
  } finally { await browser.close() }
  writeFileSync(join(out, 'sbs_list.json'), JSON.stringify(pairs.map((p, i) => ({ file: files[i], title: p.title, notes: p.notes ?? [] })), null, 1));
  return files;
}
