/** The page's own stylesheet for the two windows taken from the page (Add a condition, More filters): every rule is put
    under `.oldwin`, so it styles those windows and nothing else of the mockup. A token the mockup's look defines is left
    to it; a token only the page has is kept. */
const bare = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
/** the top-level pieces of a sheet: [prelude, body] for a block, [statement] otherwise */
function parts(css) {
  const out = []; let i = 0, start = 0, depth = 0, open = 0, q = '';
  for (; i < css.length; i++) {
    const c = css[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue }
    if (c === '"' || c === "'") q = c;
    else if (c === '{') { if (!depth++) open = i }
    else if (c === '}') { if (!--depth) { out.push([css.slice(start, open).trim(), css.slice(open + 1, i)]); start = i + 1 } }
    else if (c === ';' && !depth) { out.push([css.slice(start, i + 1).trim()]); start = i + 1 }
  }
  return out;
}
const commas = s => { const out = []; let d = 0, a = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (c === ',' && !d) { out.push(s.slice(a, i)); a = i + 1 } } out.push(s.slice(a)); return out.map(x => x.trim()) };
/** one selector under the scope; the theme stays in front, a rule of the whole page is dropped (null) */
function under(sel, scope) {
  if (/^(html|body)(?![\w-])/.test(sel)) return null;
  const m = sel.match(/^(:root[^\s>+~]*|\.dark|\[data-(?:theme|modality)[^\]]*\])(.*)$/);
  if (!m) return `${scope} ${sel}`;
  const theme = m[1] === ':root' ? '' : m[1], rest = m[2].trim();   // `:root:not(.dark)` stays on the root: without it any element matches
  return `${theme ? theme + ' ' : ''}${scope}${rest ? ' ' + rest : ''}`;
}
export const tokenNames = sheets => new Set(sheets.flatMap(t => [...bare(t).matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1])));
export function scope(css, sc, theirs) {
  const layered = [], own = [];
  const walk = (text, into) => {
    for (const [pre, body] of parts(text)) {
      if (body === undefined) { into.push(pre); continue }
      if (/^@layer\b/.test(pre)) { walk(body, layered); continue }          // a layer loses to the sheet: its rules go first
      if (/^@(media|supports|container)\b/.test(pre)) { const inner = []; walk(body, inner); into.push(`${pre}{${inner.join('\n')}}`); continue }
      if (pre.startsWith('@')) { into.push(`${pre}{${body}}`); continue }
      const sels = commas(pre);
      const root = sels.every(x => /^(:root[^\s]*|\.dark)$/.test(x));
      const decl = root ? body.split(';').filter(d => { const n = d.split(':')[0].trim(); return n.startsWith('--') && !theirs.has(n) }).join(';') : body;
      const to = sels.map(x => under(x, sc)).filter(Boolean);
      if (to.length && decl.trim()) into.push(`${to.join(',')}{${decl}}`);
    }
  };
  walk(bare(css), own);
  return [...layered, ...own].join('\n');
}
