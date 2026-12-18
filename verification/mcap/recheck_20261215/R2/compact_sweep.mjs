const { compact } = await import(process.argv[2] + '/src/format.ts');
const bad = [];
for (const [div, suf] of [[1e6,'M'],[1e9,'B'],[1e12,'T']]) {
  for (const [lo, hi] of [[9.98, 10.02], [99.9, 100.1], [999.4, 1000.1]]) {
    for (let x = lo; x <= hi; x += 0.00005) {
      const v = Math.round(x * div); const t = compact(v), m = /^([0-9,.]+)([KMBT]?)$/.exec(t); if (!m) { bad.push([v, t, 'unparsed']); continue }
      const num = Number(m[1].replace(/,/g, '')), dp = (m[1].split('.')[1] || '').length;
      const want = num >= 100 ? 0 : num >= 10 ? 1 : 2;
      if (dp !== want && !(m[2] === 'T' && num >= 1000)) bad.push([v, t, `decimals ${dp} want ${want}`]);
      if (m[2] !== 'T' && num >= 1000) bad.push([v, t, 'unit not rolled']);
      // value drift: displayed vs actual within half unit of last decimal
      const shown = num * ({K:1e3,M:1e6,B:1e9,T:1e12}[m[2]] || 1); const step = Math.pow(10, -dp) * ({K:1e3,M:1e6,B:1e9,T:1e12}[m[2]] || 1);
      if (Math.abs(shown - v) > step * 0.5000001) bad.push([v, t, 'drift']);
    }
  }
}
console.log('bad', bad.length); console.log(bad.slice(0, 12).map(b => b.join('  ')).join('\n'));
const kinds = {}; for (const b of bad) kinds[b[2]] = (kinds[b[2]] || 0) + 1; console.log(kinds);
