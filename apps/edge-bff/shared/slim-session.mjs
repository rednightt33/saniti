/* The storage register of shared/edge-session.ts says of every key who writes it and what it holds, for people and for
   tests/test_storage_registry.py; no page reads those two texts. A page's build leaves them out: 13 KB of its script.
   Most entries are the same three things, an exact key of the browser's local store, a person's or the browser's: those are said once, 2.7 KB more. The register a page has is the same, entry by entry. */
const SAYS = /,\s*where:\s*'(?:[^'\\]|\\.)*',\s*what:\s*'(?:[^'\\]|\\.)*'(?=\s*\})/g;
const USUAL = /\{ key:('(?:[^'\\]|\\.)*'), match:'exact', area:'local', kind:'(user|browser)'/g, KINDS = "const __user = { match:'exact', area:'local', kind:'user' }, __browser = { match:'exact', area:'local', kind:'browser' };\n";
/** the module without the two texts; an error where the register is written another way, so a page is never built on a guess */
export function slimmed(code) {
  const out = code.replace(SAYS, ''), entries = (code.match(/^\s*\{ key:/gm) ?? []).length, gone = (code.match(SAYS) ?? []).length;
  if (!entries || gone !== entries) throw new Error(`shared/slim-session.mjs: ${gone} of ${entries} entries of STORAGE (shared/edge-session.ts) have where and what as their last two texts; write each as { key, ..., where:'...', what:'...' }`);
  return KINDS + out.replace(USUAL, (_, key, kind) => `{ ...__${kind}, key:${key}`);
}
export const slimSession = () => ({ name: 'edge-slim-session', enforce: 'pre', transform: (code, id) => !/[?&]raw\b/.test(id) && /[\\/]shared[\\/]edge-session\.ts$/.test(id.split('?')[0]) ? { code: slimmed(code), map: null } : null });
