/* The page takes four older style sheets whole and uses a part of them: the rules whose classes stand nowhere in the page's
   script or its HTML are left out. A name made in the script ("m-${k}") keeps every class that starts with it; what stands
   inside :not() never leaves a rule out. `node build.mjs --full-css` builds without this, and look.cjs compares the two. */
export function purge(css, text) {
  const words = new Set(text.match(/[A-Za-z_][\w-]*/g)), heads = [...new Set([...text.matchAll(/([A-Za-z][\w-]*-)(?:\$\{|["'`]\s*\+)/g)].map(m => m[1]))], used = c => words.has(c) || heads.some(h => c.startsWith(h));
  const names = s => [...s.matchAll(/[.#]((?:[A-Za-z_]|-[A-Za-z_-])[\w-]*)/g)].map(m => m[1]);
  /** the text of a bracket that opens at i, and where it ends */
  const close = (s, i) => { let n = 0; for (let k = i; k < s.length; k++) { if (s[k] === '(') n++; else if (s[k] === ')' && !--n) return k } return s.length };
  const split = s => { const out = []; let n = 0, a = 0; for (let k = 0; k < s.length; k++) { const c = s[k]; if (c === '(' || c === '[') n++; else if (c === ')' || c === ']') n--; else if (c === ',' && !n) { out.push(s.slice(a, k)); a = k + 1 } } return [...out, s.slice(a)] };
  const live = sel => { let s = sel; for (let m; (m = /:(not|is|where|has)\(/.exec(s));) { const e = close(s, m.index + m[0].length - 1), inner = s.slice(m.index + m[0].length, e); if (m[1] !== 'not' && !split(inner).some(live)) return false; s = s.slice(0, m.index) + s.slice(e + 1) } return names(s.replace(/\[[^\]]*\]/g, '')).every(used) };
  const block = s => { let out = '', i = 0; while (i < s.length) {
    const o = s.indexOf('{', i), semi = s.indexOf(';', i); if (o < 0) { out += s.slice(i); break } if (semi >= 0 && semi < o) { out += s.slice(i, semi + 1); i = semi + 1; continue }
    let n = 1, k = o + 1, q = ''; for (; n; k++) { const c = s[k]; if (q) { if (c === '\\') k++; else if (c === q) q = '' } else if (c === '"' || c === "'") q = c; else if (c === '{') n++; else if (c === '}') n-- }
    const head = s.slice(i, o), body = s.slice(o + 1, k - 1); i = k;
    if (/^\s*@(media|supports|container|layer)/.test(head)) { const b = block(body); if (b.trim()) out += `${head}{${b}}` } else if (head.trim()[0] === '@') out += `${head}{${body}}`; else { const keep = split(head).filter(live); if (keep.length) out += `${keep.join(',')}{${body}}` }
  } return out };
  return block(css);
}
