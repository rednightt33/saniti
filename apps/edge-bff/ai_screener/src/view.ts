/* What an answer looks like, as text: no DOM and no request here (tests/view.test.ts). The words of a condition are the service's; the sentences around it are in the language of the question. */
import { cls, int, num, pct, price, rp } from '../../shared/fmt.ts';
import { PBY, STAGES, glyph } from '../../pattern_scan/src/model.ts';
import type { Ask, Cell, Dates, Model, Off, Part, Pattern, Reply, Row, Screen, Words } from './api.ts';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
export const svg = (d: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const X = svg('M4 4l8 8M12 4l-8 8'), BACK = svg('M6 4L3 7l3 3M3 7h6.5a3 3 0 010 6H7'), /* the Screener's own */ PLAY = '<svg class="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 5v14l11-7Z"/></svg>';
export const day = (d: string | null) => d ? new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '') : '—';
const clock = (iso: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(new Date(iso)), dayOf = (iso: string) => new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 10);

/* ---- a condition's figure in its column ---- */
const signed = new Set(['%', 'pts', 'Rp B', 'Rp M']), SCALE: Record<string, number> = { 'Rp T': 1e12, 'Rp B': 1e9, 'Rp M': 1e6 };
export function figure(w: Words, c: Cell | undefined): string {
  if (!c || c.na) return '—'; const step = w.tf === 'daily' ? 'd' : ' candles'; if (w.kind === 'signal') return c.ago === null ? c.ok ? 'Yes' : '—' : c.ago === 0 ? w.tf === 'daily' ? 'Today' : 'Now' : `${c.ago}${step} ago`; const v = c.v; if (v === null) return '—';
  if (w.kind === 'line') return pct(v, 1); const u = w.unit, a = Math.abs(v), d = a >= 100 ? 0 : a >= 10 ? 1 : 2; if (SCALE[u]) return rp(v * SCALE[u]); if (u === 'Rp') return a >= 100 ? price(v) : num(v, 2); if (/^(days|brokers|lots|shares)$/.test(u)) return int(v);
  return u === '%' ? `${num(v, d)}%` : u === '×' ? `${num(v, 2)}×` : num(v, a < 1 ? 3 : a >= 1000 ? 0 : a >= 10 ? 1 : 2);
}
/** whether a figure takes the colours of up and down: money and percent that can be on either side of nothing */
export const tone = (w: Words, c: Cell | undefined) => w.kind === 'number' && signed.has(w.unit) && /net|change|position|gain/i.test(w.text) ? cls(c?.v) : '';

/* ---- a chart pattern (Pattern Scan's names, stages and glyphs) ---- */
const TIP: Record<string, string> = { forming: 'Still taking shape', awaiting: 'Complete, waiting for a close beyond the breakout price', confirmed: 'Broken out, on its way to the target', reached: 'The target was reached' };
export const nameOf = (p: Pattern) => PBY[p.k]?.n ?? p.k.replace(/_/g, ' ');
export const stage = (p: Pattern) => { const s = STAGES[p.st as keyof typeof STAGES]; return `<span class="qt ${s?.c ?? ''}" title="${TIP[p.st] ?? ''}"><i class="qd"></i>${esc(s?.n ?? p.st)}</span>` };
const patName = (p: Pattern) => `<span class="pnm"><span class="pgw ${p.d === 1 ? 'u' : 'd'}">${glyph(PBY[p.k]?.s ?? '', p.d)}</span>Potential ${esc(nameOf(p))}</span>`;
const RANK = ['awaiting', 'forming', 'confirmed', 'reached'];

/* ---- the table of an answer ---- */
/** the condition whose patterns the table shows: the first of that kind */
const patOf = (s: Screen) => s.words.conds.find(w => w.kind === 'pattern');
/** the pattern a stock is shown with; with "any" of several patterns it may have none */
export const shown = (s: Screen, r: Row): Pattern | undefined => { for (const w of s.words.conds) if (w.kind === 'pattern' && r.cells[w.id]?.pat?.length) return r.cells[w.id].pat![0] };
/** a ranking keeps its order; a pattern's stocks come by how near their breakout is; else by the first figure */
export function ordered(s: Screen): Row[] {
  const rows = [...s.answer.rows]; if (s.words.rank) return rows; const p = patOf(s), first = s.words.conds.find(w => w.kind === 'number'), op = first && s.ask.conds.find(c => c.id === first.id)?.op;
  if (p) { const near = (r: Row) => { const x = shown(s, r); return x ? RANK.indexOf(x.st) * 1000 + Math.min(900, Math.abs(x.to ?? 0)) : 9e6 }; return rows.sort((a, b) => near(a) - near(b)) } if (!first) return rows.sort((a, b) => (b.adv ?? 0) - (a.adv ?? 0));
  const v = (r: Row) => r.cells[first.id]?.v ?? NaN, up = op === 'lt' || op === 'be' ? 1 : -1; return rows.sort((a, b) => (Number.isNaN(v(a)) ? 1 : 0) - (Number.isNaN(v(b)) ? 1 : 0) || (v(a) - v(b)) * up);
}
type Col = [head: string, attrs: string, cell: (r: Row) => string];
const hue = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7), change = (v: number | null) => `<span class="${cls(v)}">${pct(v)}</span>`, L = 'class="l"';
export const face = (t: string, logo: string | null) => `<i class="fc" style="background:hsl(${hue(t)} 45% 38%)">${esc(t.slice(0, 2))}${logo ? `<img src="${esc(logo)}" alt="" loading="lazy" data-logo="${esc(t)}">` : ''}</i>`;
export function columns(s: Screen, wide: boolean, logo: (t: string) => string | null): Col[] {
  const pats = s.words.conds.filter(w => w.kind === 'pattern'), rest = [...(s.words.rank ? [s.words.rank] : []), ...s.words.conds.filter(w => w.kind !== 'pattern')], several = pats.length > 1 || pats.some(w => /^cp_any_/.test(s.ask.conds.find(c => c.id === w.id)!.i));
  const any = s.words.stocks.find(p => p.lists), dash = '<span class="mut0">—</span>', of = (r: Row, f: (p: Pattern) => string) => { const p = shown(s, r); return p ? f(p) : dash };
  const stock: Col = ['Stock', L, r => { const p = several && !wide ? shown(s, r) : undefined; return `<span class="rs1">${face(r.t, logo(r.t))}<span><b>${esc(r.t)}</b>${wide ? `<small>${esc(r.name)}</small>` : p ? `<small>${esc(nameOf(p))}</small>` : ''}</span></span>` }];
  const mid: Col[] = pats.length ? [...(wide ? [['Pattern', L, r => of(r, p => { const all = pats.flatMap(w => r.cells[w.id]?.pat ?? []); return patName(p) + (all.length > 1 ? `<span class="mre" title="${esc(all.slice(1).map(nameOf).join(', '))}">+${all.length - 1}</span>` : '') })] as Col] : []), ['Stage', L, r => of(r, stage)], ['Last', 'data-o="1"', r => price(r.last)], ...(wide ? [['1 day', '', r => change(r.chg)], ['Breakout', '', r => of(r, p => price(p.b))]] as Col[] : []),
      ['To breakout', 'data-o="2"', r => of(r, p => p.to === null ? '<span class="mut0">passed</span>' : pct(p.to, 1))], ...(wide ? [['Target', '', r => of(r, p => price(p.g))]] as Col[] : [])]
    : [...(wide && !any ? [['Sector', L, r => esc(r.sector ?? '—')]] as Col[] : []), ['Last', 'data-o="1"', r => price(r.last)], ['1 day', 'data-o="2"', r => change(r.chg)], ...(wide ? [['5 days', '', r => change(r.d5)]] as Col[] : []), ...(any ? [['Radar lists', L, r => { const xs = any.lists!.filter(l => r.radar?.[l.id]).map(l => l.n); return xs.length ? wide ? `${esc(xs[0])}${xs.length > 1 ? `<span class="mre" title="${esc(xs.slice(1).join(', '))}">+${xs.length - 1}</span>` : ''}` : `${xs.length}` : dash }]] as Col[] : [])];
  // a figure already in the table under its own head is not shown twice
  const seen = new Set(mid.map(c => c[0])), own = rest.filter(w => !seen.has(w.head) || !['1 day', 'Last'].includes(w.head));
  return [stock, ...mid, ...own.map((w): Col => [esc(w.head), '', r => { const c = r.cells[w.id]; return `<span class="${tone(w, c)}">${esc(figure(w, c))}</span>` }]), ...(wide && !pats.length && own.length < 4 && !own.some(w => w.head === 'Value a day') ? [['Value a day', '', r => rp(r.adv)] as Col] : [])];
}
/** what a screen asks for, part by part, in the order of its chips */
export const partsOf = (w: Screen['words']): Off[] => [...w.stocks.map(({ k, v, text }) => ({ k, v, text })), ...w.conds.map(c => ({ k: 'cond', v: c.id, text: c.text })), ...(w.rank ? [{ k: 'rank', v: '', text: w.rank.text }] : [])];
const ORD = ['', '', 'kedua', 'ketiga', 'keempat', 'kelima'];
/** nothing matches: what each part costs, so the next step is one press and no guess. The press takes the part off; it screens nothing */
function none(s: Screen, id: boolean, last: boolean): string {
  const n = s.words.stocks.length + s.words.conds.length, xs = s.answer.loose ?? [], a = s.answer.alone, { logic, need } = s.ask, some = logic !== 'all' && s.ask.conds.length > 1;
  if (n < 2) return `<div class="no0">${id ? 'Tidak ada saham yang memenuhi syarat ini sekarang.' : 'No stock meets this condition now.'}</div>`;
  const say = some ? id ? `Tidak ada saham yang memenuhi ${logic === 'any' ? 'satu pun' : need} dari ${s.ask.conds.length} syarat ini.` : `No stock meets ${logic === 'any' ? 'any' : need} of these ${s.ask.conds.length} conditions.` : id ? `Tidak ada saham yang memenuhi ${ORD[n] ? `${ORD[n]} syarat` : `${n} syarat`} ini sekaligus.` : `No stock meets these ${n} conditions at once.`;
  if (!xs.length) return `<div class="no0"><p>${say} ${id ? 'Menghapus satu syarat saja belum cukup.' : 'Taking one off is not enough.'}</p>${a ? `<p>${id ? `Yang paling ketat: <b>${esc(a.text)}</b>, ${a.n ? `hanya ${int(a.n)} saham yang memenuhinya` : 'tidak ada saham yang memenuhinya'}.` : `The strictest is <b>${esc(a.text)}</b>: ${a.n ? `only ${int(a.n)} ${a.n === 1 ? 'stock meets' : 'stocks meet'} it` : 'no stock meets it'}.`}</p>` : ''}</div>`;
  return `<div class="ls"><p>${say} ${id ? 'Kalau satu dihapus:' : 'With one taken off:'}</p>${xs.map(x => `<button type="button" data-x="${esc(x.k)}" data-v="${esc(x.v)}"${last ? '' : ' disabled'}><span>${id ? 'Tanpa' : 'Without'} <b>${esc(x.text)}</b></span><em>${int(x.n)} ${id ? 'saham' : x.n === 1 ? 'stock' : 'stocks'}</em></button>`).join('')}</div>`;
}
/** what was taken off stays in sight, and one press puts it back */
export function gone(xs: Off[], all: boolean, last: boolean, wide: boolean): string {
  if (!xs.length) return ''; const see = all ? xs : xs.slice(wide ? -2 : -1).reverse(), more = xs.length - see.length;
  return `<div class="un gn"><span>Taken off</span>${see.map(x => `<span class="uc"><span>${esc(x.text)}</span>${last ? `<button type="button" class="bk" data-back="${esc(x.k)}|${esc(x.v)}" title="Put back" aria-label="Put back ${esc(x.text)}">${BACK}</button>` : ''}</span>`).join('')}${more ? `<button type="button" class="mo1" data-a="gone">${more} more</button>` : ''}</div>`;
}
/** the conditions changed and nothing was screened yet: only the button does (the user 2026-12-27: "Ada opsi lagi aja untuk klik screen now [...] hitungannya juga jadi lebih jelas") */
export function waiting(left: number, id: boolean): string {
  return `<div class="nw"><button type="button" class="btn primary ready" data-a="now" aria-keyshortcuts="Alt+S"${left ? '' : ' disabled'}>${PLAY}<span>Screen now</span><kbd>Alt+S</kbd></button><span>${left ? id ? `Syarat berubah, belum dihitung ulang. ${left} syarat tersisa.` : `The conditions changed and are not screened yet: ${left} left.` : id ? 'Semua syarat dihapus. Kembalikan salah satu, atau tulis pertanyaan baru.' : 'Every condition is off. Put one back, or ask a new question.'}</span></div>`;
}
export function table(s: Screen, o: { last: boolean; wide: boolean; all: boolean; logo: (t: string) => string | null; id: boolean }): string {
  const rows = ordered(s), most = o.all ? rows.length : o.wide ? 8 : 6, xs = rows.slice(0, most), cols = columns(s, o.wide, o.logo), pat = !!patOf(s);
  if (!rows.length) return none(s, o.id, o.last);
  return `<div class="rt"><div class="rt-h"><b>${int(rows.length)} ${rows.length === 1 ? 'stock' : 'stocks'}</b><span>of ${int(s.answer.rank ? s.answer.rank.of : s.answer.eligible)}</span></div><div class="rt-w"><table><thead><tr>${cols.map(([h, a]) => `<th scope="col" ${a}>${h}</th>`).join('')}</tr></thead><tbody>${xs.map(r => `<tr data-t="${esc(r.t)}" tabindex="0" title="${pat && shown(s, r) ? `Open the pattern of ${esc(r.t)} in Pattern Scan` : `Open ${esc(r.t)} in the Terminal`}${r.note ? `. ${esc(r.note)}` : ''}">${cols.map(([, a, f]) => `<td ${a}>${f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="rt-f">${rows.length > most ? `<button type="button" class="btn sm" data-a="all">Show all ${int(rows.length)}</button>` : ''}<span class="grow"></span><button type="button" class="btn sm" data-a="open">Open in Screener</button></div></div>`;
}

/* ---- the words around it ---- */
export function chips(s: Pick<Screen, 'words' | 'ask'>, off: boolean, hue: (id: string) => number = id => s.words.conds.findIndex(w => w.id === id)): string {
  const x = (t: string, k: string, v: string) => off ? '' : `<button type="button" data-x="${esc(k)}" data-v="${esc(v)}" aria-label="Remove ${esc(t)}">${X}</button>`, any = s.ask.conds.length > 1 && s.ask.logic !== 'all' ? `<span class="uc lg">${s.ask.logic === 'any' ? 'Any of' : `At least ${s.ask.need} of`}</span>` : '';
  return `<div class="un"><span>Understood as</span>${s.words.stocks.map((p: Part) => `<span class="uc"${p.lists ? ` title="${esc(p.lists.map(l => `${l.n}: ${l.text}`).join('\n'))}"` : ''}>${esc(p.text)}${x(p.text, p.k, p.v)}</span>`).join('')}${any}${s.words.conds.map(w => `<span class="uc"><i class="sq" style="background:var(--c${hue(w.id) % 6 + 1})"></i>${esc(w.text)}${x(w.text, 'cond', w.id)}</span>`).join('')}${s.words.rank ? `<span class="uc"><i class="sq" style="background:var(--text-3)"></i>${esc(s.words.rank.text)}${x(s.words.rank.text, 'rank', '')}</span>` : ''}</div>`;
}
/** how many, in the language of the question; an average it was compared with is told with its number of stocks */
export function sentence(s: Screen, id: boolean, more: boolean, changed: boolean): string {
  const n = s.answer.match, avg = s.words.conds.filter(w => w.avg && w.avg.v !== null).map(w => id ? `Rata-rata ${esc(w.head)} dari ${int(w.avg!.n)} saham (${esc(w.avg!.of)}) sekarang ${num(w.avg!.v, 1).replace('.', ',')}. ` : `The average ${esc(w.head)} of ${int(w.avg!.n)} stocks (${esc(w.avg!.of)}) is ${num(w.avg!.v, 1)} now. `).join('');
  const left = s.words.stocks.length + s.words.conds.length + (s.words.rank ? 1 : 0); if (changed) return avg + (id ? `Sudah dihitung ulang dengan ${left} syarat yang tersisa: ${n ? `<b>${int(n)} saham</b> cocok` : 'belum ada yang cocok'}.` : `Screened again with the ${left} ${left === 1 ? 'condition' : 'conditions'} left: ${n ? `<b>${int(n)} ${n === 1 ? 'stock matches' : 'stocks match'}</b>` : 'no stock matches'}.`);
  if (!n) return avg + (id ? 'Belum ada yang cocok.' : 'No stock matches.'); if (s.answer.rank) return avg + (id ? `Ini <b>${int(n)} saham</b> teratas${s.ask.conds.length ? ` dari ${int(s.answer.rank.of)} yang cocok` : ''}.` : `These are the first <b>${int(n)} stocks</b>${s.ask.conds.length ? ` of the ${int(s.answer.rank.of)} that match` : ''}.`);
  return avg + (id ? `Ada <b>${int(n)} saham</b> yang cocok${more ? ' dari hasil sebelumnya' : ''}.` : `<b>${int(n)} ${n === 1 ? 'stock matches' : 'stocks match'}</b>${more ? ', following the last answer' : ''}.`);
}
/** the same screen asked again ("coba lagi, sudah saya hapus"): said in words of its own, so it is plain what was counted; null for another screen */
export function same(was: Ask, now: Ask, gone: number, left: number, id: boolean): string | null {
  const bare = (a: Ask) => JSON.stringify([a.conds.length > 1 ? a.logic : 'all', a.need, a.conds.map(c => ({ ...c, id: '' })), a.uni, a.rank ? { ...a.rank, c: { ...a.rank.c, id: '' } } : null]); if (bare(was) !== bare(now)) return null;
  return gone ? id ? `Saya pakai ${left} syarat yang tersisa. ${gone} syarat yang Anda hapus tidak ikut dihitung.` : `Screened with the ${left} ${left === 1 ? 'condition' : 'conditions'} left; the ${gone} you took off ${gone === 1 ? 'is' : 'are'} not counted.` : id ? `Saya hitung lagi dengan ${left} syarat yang sama.` : `Screened again with the same ${left} ${left === 1 ? 'condition' : 'conditions'}.`;
}
/** the days of the data a screen reads, and the hour of the scans its patterns are of; a scan older than the prices is said so */
export function dates(s: Screen, flow: (i: string) => boolean): string {
  const d = s.dates, tfs = [...new Set(s.words.conds.filter(w => w.kind === 'pattern').map(w => w.tf))], cs = [...s.ask.conds, ...(s.ask.rank ? [s.ask.rank.c] : [])], scans = tfs.map(tf => d.patterns[tf]).filter(Boolean), oldest = scans.map(x => x.finished_at).sort()[0], late = oldest && dayOf(oldest) < d.price;
  return `<div class="dt0">Prices to ${day(d.price)}${cs.some(c => flow(c.i)) ? ` · broker data to ${day(d.broker)}` : ''}${tfs.length ? scans.length < tfs.length ? ' · <span class="wn">not scanned yet by Pattern Scan</span>' : ` · <span${late ? ' class="wn" title="Pattern Scan has not read the newest prices yet"' : ''}>patterns scanned ${day(dayOf(oldest))}, ${clock(oldest)}</span>` : ''}</div>`;
}
/** an indicator read from broker data; its id says so (the catalog's Flow group: FL.., fnet) */
export const isFlow = (i: string) => /^FL(?!(58|59|60|61|62)$)\d+$/.test(i) || i === 'fnet';
export const usd = (x: number) => x < .0001 ? 'under $0.0001' : `$${x.toFixed(4)}`;

/* ---- the way to the Screener ---- */
/** the screen as the Screener's page opens it: a ranking becomes the condition that finds the same stocks today */
export function forScreener(s: Screen): { name: string; conds: Ask['conds']; uni: Ask['uni']; logic: Ask['logic']; need: number } {
  const r = s.ask.rank, b = s.answer.rank?.bound, conds = s.ask.conds.map(c => ({ ...c })), fits = s.ask.logic === 'all' || conds.length < 2; if (r && b != null && fits) conds.push({ ...r.c, id: 'rank', op: r.dir === 'high' ? 'gt' : 'lt', v: b, v2: null });
  return { name: 'From a question', conds, uni: s.ask.uni, logic: fits ? 'all' : s.ask.logic, need: s.ask.need };
}

/* ---- questions to go on with ---- */
export const FIRST = ['Bullish flag di 4 jam dan RSI harian di bawah 60', 'RSI di bawah 55 dan asing beli minimal 3 hari berturut-turut', 'Saham bank yang RSI-nya di bawah rata-rata saham bank', '10 saham dengan net buy asing terbesar minggu ini', 'Saham yang polanya bagus'];
/** what a person is likely to ask next of this answer */
export function next(r: Reply): string[] {
  if (r.kind === 'ask') return []; if (r.kind !== 'screen') return FIRST.slice(0, 3); if (!r.answer.match) return []; /* nothing to narrow */ const cs = r.ask.conds, pat = cs.find(c => c.i.startsWith('cp_')), out: string[] = [];
  if (pat) { if (pat.pick !== 'confirmed') out.push('Yang sudah breakout saja'); if (pat.pick !== 'awaiting') out.push('Yang hampir breakout saja'); out.push(pat.tf === 'daily' ? 'Kalau di 4 jam?' : 'Kalau di harian?') } if (!cs.some(c => ['FL26', 'fnet', 'FL11'].includes(c.i))) out.push('Yang asing juga beli 3 hari berturut-turut'); if (!r.ask.uni.ind.length && !r.ask.uni.sec.length) out.push('Yang bank saja'); if (r.ask.uni.adv === null) out.push('Yang likuid saja'); return out.slice(0, 4);
}
export const levelName = (l: string) => l[0].toUpperCase() + l.slice(1), usdPrice = (m: Model, k: 'in' | 'out') => m.price ? `$${m.price[k].toFixed(3)}` : '—', clockOf = (iso: string | null) => iso ? `Prices updated ${clock(iso)} WIB` : 'Prices not read';
export type { Dates };
