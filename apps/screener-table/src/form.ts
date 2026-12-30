/* What is written in a form is of the kind its field takes, or it is refused in the caller's own words: a setting written as text, a broker written as a list, "only" written as an object were read as nothing said, and another question was
   answered (ERRORS M1612; found by a checker on 29 December 2026, who sent 1,501 forms written wrongly). The kinds are read from the form's own JSON schema, so a field added there is checked with no line here. What can only mean one thing is
   taken as it is meant: one word where a list goes, "10" where a number goes, LOWEST for lowest. */
import { Refused } from './screen.ts';

const said = (x: unknown): string => JSON.stringify(x)?.slice(0, 60) ?? 'nothing', isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const numeric = (x: unknown): number | null => typeof x === 'string' && /^\s*[-+]?\d+(\.\d+)?\s*$/.test(x) ? Number(x) : null;
/** a field that says itself what it takes instead: its own refusal is the better one */
const OWN = new Set(['op', 'by']);
const A: Record<string, string> = { string: 'text', integer: 'a whole number', number: 'a number', boolean: 'true or false', array: 'a list', object: 'an object' };
/** `strict`: a caller that fills the form by hand; else a model's reply, whose fields that are not in the form are left alone */
export function inForm(x: any, schema: any, at = '', strict = true): any {
  if (x === null || x === undefined) return x; const s = schema.anyOf ? { ...schema.anyOf.find((y: any) => y.type !== 'null'), description: schema.description } : schema, types: string[] = [s.type].flat().filter((t: string) => t && t !== 'null'), key = at.split(/[.[\]]+/).filter(Boolean).filter(k => !/^\d+$/.test(k)).at(-1) ?? 'the form';
  const no = (how: string): never => { throw new Refused(at || 'body', `${key} is ${said(x)}. ${how}`) }; if (!types.length) return x;
  if (types.includes('array')) {
    if (Array.isArray(x)) return x.map((y, k) => s.items?.properties && !isObject(y) ? y /* what reads it says best how one is written */ : inForm(y, s.items ?? {}, `${at}[${k}]`, strict)); const item = [s.items?.type].flat().filter((t: any) => t !== 'null');
    // one word, or one object, where a list of them goes
    if (item.includes('object') ? isObject(x) : item.length && !isObject(x)) return [inForm(x, s.items, `${at}[0]`, strict)];
    return no(key === 'set' ? `It must be a list of texts: ["window=20 days"].` : `It must be a list${item.includes('string') ? `, for example ["${s.items?.enum?.[0] ?? (key === 'only' ? 'BBCA' : '...')}"]` : ''}.`);
  }
  if (types.includes('object')) { if (!isObject(x)) return no(`Write an object${s.properties ? ` with some of ${Object.keys(s.properties).join(', ')}` : ''}.`); if (!s.properties) return x;
    return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => { const p = s.properties[k], to = at ? `${at}.${k}` : k; if (!p) { if (strict) throw new Refused(to, `There is no ${JSON.stringify(k.slice(0, 40))} here. It takes ${Object.keys(s.properties).join(', ')}.`); return [k, v] } return [k, inForm(v, p, to, strict)] })) }
  let y: any = x; const num = types.some(t => t === 'number' || t === 'integer'), text = types.includes('string');
  if (Array.isArray(x)) { if (key === 'broker' && x.every(z => typeof z === 'string')) y = x.join('+') /* several as one */; else return no(`Write ${types.map(t => A[t] ?? t).join(' or ')}, not a list${key === 'broker' ? ': one code, or several as one, "AK+BK"' : ''}.`) }
  if (isObject(x)) return no(`Write ${types.map(t => A[t] ?? t).join(' or ')}.`);
  if (num && !text) { if (typeof y !== 'number') { const n = numeric(y); if (n === null) return no(`Write ${types.includes('integer') && !types.includes('number') ? A.integer : A.number}${s.minimum !== undefined && s.maximum !== undefined ? `, ${s.minimum} to ${s.maximum}` : ''}.`); y = n } if (!Number.isFinite(y) || !types.includes('number') && !Number.isInteger(y)) return no(`Write ${types.includes('integer') ? A.integer : A.number}${s.minimum !== undefined && s.maximum !== undefined ? `, ${s.minimum} to ${s.maximum}` : ''}.`) }
  else if (text && typeof y !== 'string') { if (typeof y === 'number' && !num) y = String(y); else if (typeof y === 'boolean') return no('Write text.') }
  if (types.length === 1 && types[0] === 'boolean' && typeof y !== 'boolean') { if (y === 'true' || y === 'false') y = y === 'true'; else return no('Write true or false.') }
  if (s.enum && !OWN.has(key) && !s.enum.includes(y)) { const same = s.enum.find((z: unknown) => String(z).toLowerCase() === String(y).trim().toLowerCase()); if (same !== undefined) return same; if (strict && y !== '') return no(`It is one of ${s.enum.filter((z: unknown) => z !== null).map((z: unknown) => JSON.stringify(z)).join(', ')}.`) }
  return y;
}
