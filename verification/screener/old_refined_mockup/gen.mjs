// writes screener_old_refined.html: static, no script; the figures are the real answers of the current Screener (got.json, over.json)
import fs from 'node:fs';
// run in a folder that holds got.json, over.json and rows.json (README.md says what they are)
const R = new URL('../../../', import.meta.url).pathname, HERE = new URL('.', import.meta.url).pathname, A = R + '.claude/skills/edge-design-system/assets/', J = f => JSON.parse(fs.readFileSync(f, 'utf8')), rd = f => fs.readFileSync(f, 'utf8');
const G = J('got.json'), O = J('over.json'), W = J('rows.json').all, cat = G.catalog[0].j, uni = G.universe[0].j.rows;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ic = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const num = n => Math.abs(n).toLocaleString('en-US'), sg = (n, d) => (n < 0 ? '−' : n > 0 ? '+' : '') + Math.abs(n).toFixed(d);
const pct = n => { const v = +n.toFixed(2); return `<span class="${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${sg(v, 2)}%</span>` };
const rp = n => { const [d, u] = n >= 1e12 ? [1e12, 'T'] : n >= 1e9 ? [1e9, 'B'] : [1e6, 'M'], v = n / d; return `Rp ${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)}${u}` };
const nm = s => s.replace(/^P[Tt] /, '').replace(/ \(Persero\)/, '').replace(/ Tbk.*$/, '');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-'), COL = ['var(--c1)', 'var(--c2)', 'var(--c3)'];
const srch = (ph, kbd = '') => `<label class="srch">${ic('search')}<input class="inp" type="text" placeholder="${ph}" aria-label="${ph}">${kbd ? `<kbd>${kbd}</kbd>` : ''}</label>`;
const sel = (v, more = [], c = 'sm', l = v) => `<select class="sel ${c}" aria-label="${esc(l)}"><option>${esc(v)}</option>${more.map(x => `<option>${esc(x)}</option>`).join('')}</select>`;
const seg = (xs, on, l, c = 'sm') => `<div class="seg ${c}" role="group" aria-label="${l}">${xs.map(x => `<button type="button"${x === on ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${x}</button>`).join('')}</div>`;
const sw = (on, l) => `<button type="button" class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(l)}"></button>`;
const xb = l => `<button type="button" class="iconbtn" aria-label="${esc(l)}" title="${esc(l)}">${ic('x')}</button>`;
const usable = cat.presets.filter(p => p.match_count != null), byId = Object.fromEntries(cat.presets.map(p => [p.id, p]));

for (const r of O.run.rows) for (const c of r.cells) if (c.lhs != null && c.rhs) c.value = (c.lhs / c.rhs - 1) * 100;   // close against its average
O.run.rows.sort((a, b) => (a.status === 'match' ? 0 : 1) - (b.status === 'match' ? 0 : 1) || a.cells[1].value - b.cells[1].value);
// ---- the two screens shown
const S = {
  bavg: { run: G.run[0].j, pv: G.preview[1].j, heads: ['VWAP distance', 'Top brokers %'], fmt: [v => sg(v, 2) + '%', v => sg(v, 2) + '%'], sort: 'Met', near: G.run[0].j.near_count, legend: '',
    why: ['Buy VWAP · Rolling · Distance %', 'Top Brokers · %'],
    conds: [{ n: 'Buy VWAP · Rolling · Distance %', s: 'Top 3 brokers, 10 days, between −3% and 3%', p: G.run[0].j.conditions[0].passed }, { n: 'Top Brokers · %', s: 'Top 3 brokers, 10 days, between 6% and 100%', p: G.run[0].j.conditions[1].passed,
      ed: `<div class="l"><span>Settings</span>${seg(['Default', 'Custom'], 'Default', 'Settings')}</div><div class="l"><span>Condition</span>${sel('Between', ['Greater than', 'Less than'])}</div><div class="l"><span>Range</span><span class="rg"><input class="inp sm" value="6" aria-label="From"><span>to</span><input class="inp sm" value="100" aria-label="To"><span>%</span></span></div>` }] },
  oversold: { run: O.run, pv: O.preview, heads: ['vs SMA 200', 'RSI 14'], fmt: [v => sg(v, 2) + '%', v => v.toFixed(1)], sort: 'RSI 14', near: O.run.near_count, legend: 'SMA 200',
    why: ['Close above SMA 200', 'RSI 14 below 40'],
    conds: [{ n: 'Simple Moving Average', s: 'Daily, 200 days, close above the average', p: O.run.conditions[0].passed,
      ed: `<div class="l"><span>Settings</span>${seg(['Default', 'Custom'], 'Custom', 'Settings')}</div><div class="l"><span>Length</span><span class="rg"><input class="inp sm" value="200" aria-label="Length"></span></div><div class="l"><span>Source</span>${sel('close', ['open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'])}</div><div class="l"><span>Condition</span>${sel('Close above SMA', ['Close below SMA', 'Golden cross', 'Death cross'])}</div><button type="button" class="btn sm">Save as My metric</button>` },
      { n: 'Relative Strength Index', s: 'Daily, 14 days, less than 40', p: O.run.conditions[1].passed }] },
};

const head = ready => `<header class="head"><div><h1>Screener</h1><p>Combine indicators into a screen and run it on every IDX stock.</p></div><div class="actions">
<div class="pills"><span class="pill pos"><span class="dot"></span>Prices to Wed 23 Dec</span><span class="pill warn"><span class="dot"></span>Broker data to Tue 15 Dec</span></div>
<button type="button" class="btn">Reset</button><button type="button" class="btn">Save screen</button><button type="button" class="btn">Export</button>
${ready ? '<button type="button" class="btn primary ready sn">Screen now<kbd>Alt+S</kbd></button>' : '<button type="button" class="btn sn" disabled>' + ic('check') + 'Up to date</button>'}</div></header>`;

const dd = (t, set) => `<button type="button" class="btn${set ? ' set' : ''}" aria-haspopup="menu" aria-expanded="false">${t}${ic('chev')}</button>`;
const bar = id => { const p = byId[id], rest = usable.filter(x => x.id !== id).sort((a, b) => (b.category === 'Bandarmology') - (a.category === 'Bandarmology'));
  return `<section class="card tb" aria-label="Filters and presets"><div class="r"><span class="lb">Filters</span><div class="fl">${dd('All indices')}${dd('All sectors')}${dd('All sizes')}${dd('Value ≥ Rp 1B a day', 1)}${dd('Daily bars')}<button type="button" class="btn">${ic('filter')}More filters <span class="cnt">1</span></button></div><span class="n"><b>271</b> of 862 stocks</span></div>
<div class="r r2 clip"><span class="lb">Presets</span><div class="fl"><button type="button" class="btn pc on" aria-pressed="true">${esc(p.name)} <i>${p.match_count}</i></button>${rest.map(x => `<button type="button" class="btn pc" aria-pressed="false">${esc(x.name)} <i>${x.match_count}</i></button>`).join('')}</div>${dd('All presets')}</div>
<div class="why">${esc(p.why)}</div></section>` };

const builder = (id, open) => { const s = S[id];
  return `<section class="card bl" aria-label="Screen builder"><div class="bl-h"><b title="Rename">${esc(byId[id].name)}</b>${id === 'oversold' && open != null ? '<span class="pill">Edited</span>' : ''}<button type="button" class="iconbtn" aria-label="Hide the builder" title="Hide the builder"><svg class="ic" style="transform:rotate(180deg)" aria-hidden="true"><use href="#i-chevr"/></svg></button></div>
<div class="tabs" role="tablist"><button type="button" class="on" role="tab" aria-selected="true">Conditions<span class="cnt">2</span></button><button type="button" role="tab" aria-selected="false">My metrics</button><button type="button" role="tab" aria-selected="false">Saved</button></div>
<div class="mt"><span>Match</span>${seg(['All', 'Any', 'At least'], 'All', 'How conditions combine')}<button type="button" class="btn ghost sm">Clear</button></div>
${srch('Add an indicator', '/')}
${s.conds.map((c, i) => `<div class="cd${i === open ? ' op' : ''}"><i class="sq" style="background:${COL[i]}"></i><span class="nm">${esc(c.n)}</span>${sw(true, 'Use ' + c.n)}${xb('Remove ' + c.n)}<span class="sm">${esc(c.s)}</span>${i === open ? `<div class="ed">${c.ed}</div>` : ''}<span class="ps"><b>${c.p}</b> of 271 stocks pass</span></div>`).join('')}</section>` };

const results = (id, { stale, rows = 13, per = 25 } = {}) => { const s = S[id], m = s.run.rows.filter(r => r.status === 'match'), n = m.length, sh = m.slice(0, per);
  const th = (t, c = '') => `<th class="${c}${t === s.sort ? ' so' : ''}">${t}${t === s.sort ? `<span class="ar">${id === 'bavg' ? '▼' : '▲'}</span>` : ''}</th>`;
  return `<section class="card rs" aria-label="Results"><div class="rs-h"><span class="big">${n} matches</span><span class="sw">${sw(false, 'Near misses')}Near misses ${s.near}</span>${srch('Find a stock')}<button type="button" class="btn co">${ic('cols')}Columns</button></div>
${stale ? '<div class="stale" role="status">' + ic('info') + 'You changed the screen. Press Screen now to update these results.</div>' : ''}
<div class="tw" style="--rows:${rows}"><table class="tbl"><thead><tr><th><input type="checkbox" aria-label="Select all"></th><th class="wa"></th>${th('Stock', 'l')}${th('Last')}${th('1D')}${th('Met')}${s.heads.map(h => th(h)).join('')}${th('Value, 20D')}</tr></thead><tbody>
${sh.map((r, i) => `<tr${i ? '' : ' class="on"'}><td><input type="checkbox" aria-label="Select ${r.ticker}"></td><td class="wa"><button type="button" class="iconbtn" aria-label="Add ${r.ticker} to the watchlist" title="Add to the watchlist">${ic('watch')}</button></td><td class="l"><span class="stk"><span class="logo" aria-hidden="true">${r.ticker.slice(0, 2)}</span><span><span class="sym">${r.ticker}</span><span class="sub" title="${esc(r.name)}">${esc(nm(r.name))}</span></span></span></td><td>${num(r.last)}</td><td>${pct(r.chg_1d_pct)}</td><td><span class="met">${r.cells.map((c, k) => `<i class="sq" style="background:${c.status === 'pass' ? COL[k] : 'var(--border-2)'}"></i>`).join('')}<b>${r.met}/${r.need}</b></span></td>${r.cells.map((c, k) => `<td>${s.fmt[k](c.value)}</td>`).join('')}<td>${rp(r.adv20_idr)}</td></tr>`).join('\n')}</tbody></table></div>
<div class="ft"><span>1–${sh.length} of ${n}</span>${s.sort === 'Met' ? '' : '<button type="button" class="btn ghost sm">Clear sort</button>'}<span class="pb">Published 24 Dec, 07:42 WIB</span><div class="pgn"><span>Rows</span>${sel('25', ['50', '100'], 'sm', 'Rows per page')}<button type="button" class="iconbtn" aria-label="Previous page" disabled><svg class="ic" style="transform:rotate(180deg)" aria-hidden="true"><use href="#i-chevr"/></svg></button><span>1 of ${Math.ceil(n / 25)}</span><button type="button" class="iconbtn" aria-label="Next page"${n > 25 ? '' : ' disabled'}>${ic('chevr')}</button></div></div></section>` };

const chart = (pv, legend) => { const b = pv.bars, N = b.d.length, k = 126, o = N - k, H = 176, Wd = 308, aw = 42, w = Wd - aw, x = i => (i + .5) * w / k;
  const arr = n => (b[n] || b[n[0]]).slice(o), hi = arr('high'), lo = arr('low'), op = arr('open'), cl = arr('close'), d = b.d.slice(o);
  const ov = legend ? pv.overlays.find(q => q.values.some(v => v != null) && q.unit !== '%')?.values.slice(o) : null;
  const all = [...hi, ...lo, ...(ov || [])].filter(v => v != null), mx = Math.max(...all), mn = Math.min(...all), pad = (mx - mn) * .05, y = v => 6 + (mx + pad - v) / (mx - mn + 2 * pad) * (H - 12);
  const raw = (mx - mn) / 4, p10 = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map(q => q * p10).find(q => q >= raw), tk = []; for (let v = Math.ceil(mn / st) * st; v <= mx; v += st) tk.push(v);
  const last = cl.at(-1), cw = Math.max(1, w / k * .7), f = v => +v.toFixed(2);
  const c = d.map((_, i) => { if (cl[i] == null) return ''; const u = cl[i] >= op[i], q = `var(--${u ? 'up' : 'down'})`, t = y(Math.max(op[i], cl[i])), h = Math.max(1, Math.abs(y(op[i]) - y(cl[i]))); return `<path d="M${f(x(i))} ${f(y(hi[i]))}V${f(y(lo[i]))}" stroke="${q}" stroke-width=".8"/><rect x="${f(x(i) - cw / 2)}" y="${f(t)}" width="${f(cw)}" height="${f(h)}" fill="${q}"/>` }).join('');
  const mo = d.map((q, i) => [q, i]).filter(([q, i]) => i > 4 && i < k - 6 && q.slice(0, 7) !== d[i - 1].slice(0, 7)).filter((_, i) => i % 2 === 0);
  const line = ov ? `<path d="${ov.map((v, i) => v == null ? '' : `${i && ov[i - 1] != null ? 'L' : 'M'}${f(x(i))} ${f(y(v))}`).join('')}" fill="none" stroke="${COL[0]}" stroke-width="1.5"/>` : '';
  const ly = y(last), chg = b.c.at(-1) >= b.c.at(-2);
  return `<svg class="ch" viewBox="0 0 ${Wd} ${H + 18}" role="img" aria-label="Daily candles of ${pv.ticker}, 6 months">${tk.map(v => `<path class="gr" d="M0 ${f(y(v))}H${w}"/>${Math.abs(y(v) - ly) > 13 ? `<text x="${Wd}" y="${f(y(v) + 3.5)}" text-anchor="end">${num(v)}</text>` : ''}`).join('')}${c}${line}
<rect x="${w + 2}" y="${f(ly - 8)}" width="${aw - 2}" height="16" rx="3" fill="var(--${chg ? 'up' : 'down'})"/><text x="${Wd - 4}" y="${f(ly + 3.5)}" text-anchor="end" style="fill:#fff;font-weight:600">${num(last)}</text>${mo.map(([q, i]) => `<text x="${f(x(i))}" y="${H + 13}" text-anchor="middle">${new Date(q).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`).join('')}</svg>` };

const detail = id => { const s = S[id], pv = s.pv, r = s.run.rows.find(q => q.ticker === pv.ticker), u = uni.find(q => q.ticker === pv.ticker), grp = (u.groups || []).map(g => g.toLowerCase().replace(/-/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()));
  return `<aside class="card dt" aria-label="Stock detail"><div class="dt-b"><div class="lk">${srch('Look up a stock')}${xb('Close the detail')}</div>
<div class="who"><span class="logo" aria-hidden="true">${r.ticker.slice(0, 2)}</span><div><b>${r.ticker}</b><small title="${esc(r.name)}">${esc(nm(r.name))}</small></div><span class="pill pos">Match ${r.met} of ${r.need}</span></div>
<div class="px"><b>${num(r.last)}</b><span>${pct(r.chg_1d_pct)}</span><em><span class="sec"><i style="background:var(--sec-${slug(r.sector)},var(--text-3))"></i>${esc(r.sector)}</span></em></div>
<div class="leg">${seg(['Chart', 'Stock vs IHSG'], 'Chart', 'View')}${s.legend ? `<i class="sq" style="background:${COL[0]}"></i>${s.legend}` : ''}</div>
${chart(pv, s.legend)}
<div class="kvs"><h4>Why it passed</h4>${r.cells.map((c, k) => `<div><i class="sq" style="background:${COL[k]}"></i><span>${esc(s.why[k])}</span><b>${s.fmt[k](c.value)}</b></div>`).join('')}</div>
<div class="kvs"><h4>Company</h4><div class="w"><span>Market cap</span><b>${rp(u.cap)}</b></div><div class="w"><span>Group</span><span>${esc(grp.join(', ') || 'None')}</span></div><div class="w"><span>Indices</span><span>${esc(u.indices.slice(0, 3).join(', ') || 'None')}${u.indices.length > 3 ? `, +${u.indices.length - 3}` : ''}</span></div></div></div>
<div class="dt-f"><button type="button" class="btn">Copy</button><button type="button" class="btn">Open in Terminal</button><button type="button" class="btn" disabled title="Not available yet">Backtest</button></div></aside>` };

const page = (id, o = {}) => `<main class="pg">${head(o.stale)}<div class="g3">${builder(id, o.open)}${bar(id)}${results(id, o)}${detail(id)}</div></main>`;

// ---- windows
const tr = W.slice(15).filter(r => r[1] === 'qrow'), trend = tr.slice(0, 14).filter(r => !/^EDGE/.test(r[2]));
const row = (r, on) => { const [n, , d] = r[2].split(' ## '), [tf, c] = r[3].split(' / '), k = +(r[4].match(/Customize (\d+)/) || [, 2])[1];
  return `<div class="ir${on ? ' on' : ''}"><div><b>${esc(n)}</b><small title="${esc(d)}">${esc(d)}</small></div>${sel(tf, ['1h', '4h'], 'sm', 'Timeframe of ' + n)}${sel(c, [], 'sm', 'Condition of ' + n)}<button type="button" class="btn ghost sm cz">Settings <i>${k}</i></button>${on ? `<button type="button" class="btn sm" aria-pressed="true">${ic('check')}Added</button>` : '<button type="button" class="btn sm">Add</button>'}</div>` };
const nb = (t, n, on, s = '') => `<button type="button"${on ? ' class="on" aria-current="true"' : ''}><span>${t}</span><i>${n}</i>${s ? `<small>${s}</small>` : ''}</button>`;
const addWin = `<div class="ov"><div class="dialog" style="--w:1200px" role="dialog" aria-label="Add an indicator"><div class="dialog-head"><strong>Add an indicator</strong>${xb('Close')}<p>Pick a condition, then press Add. The window stays open until you close it.</p></div><div class="win2"><nav class="nav" aria-label="Groups">${nb('On this screen', 2)}${nb('My metrics', 0)}<hr>${nb('All indicators', 197)}${nb('EDGE', 15)}<div class="t">Technical</div>${nb('Trend', 19, 1)}${nb('Momentum', 18)}${nb('Volatility', 10)}${nb('Volume', 6)}${nb('Price and volume', 14)}${nb('Price signals', 21)}${nb('Candlestick patterns', 20)}<div class="t">Flow</div>${nb('Broker and foreign flow', 57)}<div class="t">Fundamental</div>${nb('Fundamentals', 'No data')}</nav>
<div class="lst"><div class="top">${srch('Find an indicator')}${sel('Sort by group', ['Name A–Z', 'Name Z–A'], '')}</div><div class="ir h"><span>Indicator</span><span>Timeframe</span><span>Condition</span><span style="padding-left:8px">Settings</span><span></span></div>${trend.slice(0, 10).map((r, i) => row(r, i === 0)).join('')}</div></div>
<div class="dialog-foot"><span>2 conditions on this screen</span><span class="gr"></span><button type="button" class="btn primary">Done</button></div></div></div>`;
const g = k => cat.groupings.find(x => x.key === k).values;
const fltWin = `<div class="ov"><div class="dialog" style="--w:980px" role="dialog" aria-label="More filters"><div class="dialog-head"><strong>More filters</strong>${xb('Close')}<p>Which stocks take part, before any indicator is checked.</p></div><div class="win2" style="grid-template-columns:236px minmax(0,1fr)"><nav class="nav" aria-label="Filter groups">${nb('Sectors', '', 1, 'All sectors')}${nb('Industries', '', 0, 'All industries')}${nb('Indices', '', 0, 'All indices')}${nb('Groups (konglomerasi)', '', 0, 'All groups')}${nb('Liquidity and price', '2 set', 0, 'Value ≥ Rp 1B a day, price ≥ Rp 50')}${nb('Market cap', '', 0, 'All sizes')}${nb('Metric filters', '', 0, 'None')}${nb('Stale stocks and price breaks', '', 0, 'Shown, with a remark')}<hr>${nb('Not available yet', 12)}</nav>
<div class="lst"><div class="sect"><h3>Sectors <span>Click to include, again to exclude, again to clear</span></h3><div class="wrp">${g('sector').map(v => `<button type="button" class="btn pc" aria-pressed="false">${esc(v.value)} <i>${v.tickers}</i></button>`).join('')}</div><label class="one"><input type="checkbox">Keep the 21 stocks without a sector</label></div>
<div class="sect"><h3>Industries <span class="sw">Only in the chosen sectors${sw(true, 'Only in the chosen sectors')}</span></h3><div class="ck">${g('industry').slice(0, 33).map(v => `<label><input type="checkbox"><span title="${esc(v.value)}">${esc(v.value)}</span><i>${v.tickers}</i></label>`).join('')}</div></div></div></div>
<div class="dialog-foot"><button type="button" class="btn">Reset filters</button><label class="one" style="margin:0"><input type="checkbox">Show only filters that are set</label><span class="gr"></span><span>271 of 862 stocks</span><button type="button" class="btn primary">Done</button></div></div></div>`;
const mi = (p, on) => `<button type="button" class="menu-item${on ? ' on' : ''}"><span>${esc(p.name)}</span><i>${p.match_count}</i></button>`, mc = (t, i = '', on) => `<label class="menu-item"><input type="checkbox"${on ? ' checked' : ''}><span>${esc(t)}</span><i>${i}</i></label>`;
const none = cat.presets.filter(p => p.match_count == null);
const menus = `<div class="mns"><div class="pop"><div class="menu-title">Bandar</div>${usable.filter(p => p.category === 'Bandarmology').map(p => mi(p, p.id === 'bavg')).join('')}<div class="menu-title">Technical</div>${usable.filter(p => p.category === 'Technical').map(p => mi(p)).join('')}<div class="menu-title">My screens</div><div class="none">Nothing saved yet. Build a screen, then press Save screen.</div><div class="menu-title">No data yet</div><div class="none">${none.map(p => esc(p.name)).join(', ')}</div></div>
<div class="pop">${srch('Find a column')}<div class="menu-title">Company</div>${mc('Sector')}${mc('Market cap')}<div class="menu-title">Returns</div>${mc('1 week')}${mc('1 month')}${mc('3 months')}${mc('6 months')}${mc('1 year')}<div class="menu-title">Range</div>${mc('Distance from the 52-week high')}${mc('Distance from the 52-week low')}<div class="menu-title">Liquidity</div>${mc('Volume on the last day')}</div>
<div class="pop">${srch('Find an index')}<div class="menu-title">Indices</div>${cat.stock_lists ? idx().map(([a, n]) => mc(a, n)).join('') : ''}</div></div>`;
function idx() { const c = {}; for (const r of uni) for (const i of r.indices || []) c[i] = (c[i] || 0) + 1; return ['IHSG', 'LQ45', 'JII', 'MBX', 'DBX', 'BISNIS-27', 'KOMPAS100', 'SRI-KEHATI', 'ISSI', 'IDX30', 'INFOBANK15', 'Investor33'].map(k => [k, c[k] || 0]) }

// ---- tokens usable on one board: the dark theme's blocks take the class .dk as well
const scope = c => c.replace(/:root:is\(\.dark,\[data-theme="dark"\]\)/g, ':is(:root.dark,.dk)').replace(/:root\.dark,:root\[data-theme="dark"\]/g, ':root.dark,.dk.dk').replace(/:root\{/g, ':root,.dk{');
const font = fs.readFileSync(R + 'apps/edge-bff/static/fonts/inter-latin-wght-normal.woff2').toString('base64');
const cap = (t, d) => `<div class="cap"><b>${t}</b>${d}</div>`;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Screener · tampilan EDGE</title>
<style>@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${font}) format('woff2')}</style><style>${scope(rd(A + 'spec-v1.2.css'))}</style><style>${scope(rd(A + 'edge-canonical.css'))}</style><style>${rd(HERE + 'refined.css')}</style></head><body>
${rd(A + 'icons.svg')}
${cap('1. Layar utama', 'Preset “Near Bandar Average Price”, 34 saham cocok. Kondisi kedua sedang dibuka untuk diubah.')}<div class="board" id="b1">${page('bavg', { open: 1, rows: 15 })}</div>
${cap('2. Tema gelap', 'Preset “Oversold in Uptrend”. Layar baru diubah, jadi tombol Screen now menyala hijau.')}<div class="board dk" id="b2" style="color-scheme:dark">${page('oversold', { open: 0, stale: 1, rows: 12 })}</div>
${cap('3. Jendela Add an indicator', 'Dibuka dari kotak “Add an indicator”.')}<div class="board" id="b3" >${page('oversold', { rows: 12 })}${addWin}</div>
${cap('4. Jendela More filters', 'Dibuka dari tombol “More filters”.')}<div class="board" id="b4">${page('bavg', { open: 1, rows: 15 })}${fltWin}</div>
${cap('5. Menu yang terbuka', 'Dari kiri: All presets, Columns, dan All indices.')}<div class="board" id="b5">${menus}</div>
${cap('6. HP', 'Kiri: bagian atas halaman. Kanan: setelah digulir ke bawah.')}<div class="phones"><div class="board p1" id="b6">${page('bavg', { open: 1, rows: 15 })}</div><div class="board p2" id="b7">${page('bavg', { rows: 10 })}</div></div>
</body></html>`;
fs.writeFileSync('screener_old_refined.html', html); console.log((html.length / 1024 | 0) + ' KB', trend.length, 'rows');
