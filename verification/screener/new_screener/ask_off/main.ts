/* The mockup: the AI Screener's own page (a copy with the proposal in it) on the figures of 23 December kept in this file. No model is asked: three prepared moments, and every x, "put back" and
   choice really works out the stocks again. */
import './edge/ai_screener/src/styles/ai_screener.css';
import './mock.css';
import type { Api, Ask, Off, Reply, Row, Screen, Start } from './edge/ai_screener/src/api.ts';
import { start } from './edge/ai_screener/src/page.ts';

const D = JSON.parse(document.getElementById('data')!.textContent!) as { ask: Ask; words: Screen['words']; dates: Screen['dates']; total: number; eligible: number; parts: Off[]; rows: (Row & { f: number })[]; lists: [string, string][] };
const LISTS = D.lists.length, ANY: Off = { k: 'radar', v: 'any', text: 'Radar: in any of the 7 lists, Standard' }, inLists = (r: { f: number }) => r.f & ((1 << LISTS) - 1);
/** the parts a request asks for */
const partsOf = (a: Ask): Off[] => [...(a.uni.radar.any ? [ANY] : D.parts.filter(p => p.k === 'radar' && a.uni.radar[p.v])), ...a.conds.map(c => D.parts.find(p => p.k === 'cond' && p.v === c.id)!)];
const meets = (r: { f: number }, p: Off) => p === ANY ? !!inLists(r) : !!(r.f & (1 << D.parts.indexOf(p))), count = (ps: Off[]) => D.rows.filter(r => ps.every(p => meets(r, p))).length;
function screen(a: Ask): Screen {
  const ps = partsOf(a), rows = D.rows.filter(r => ps.every(p => meets(r, p))).map(r => ({ ...r, in: D.lists.filter((_, k) => r.f & (1 << k)).map(x => x[1]) }));
  const loose = rows.length || ps.length < 2 ? [] : ps.map(p => ({ ...p, n: count(ps.filter(x => x !== p)) })).filter(x => x.n).sort((x, y) => y.n - x.n), alone = ps.map(p => ({ ...p, n: count([p]) })).sort((x, y) => x.n - y.n)[0];
  return { ask: a, words: { conds: D.words.conds.filter(w => a.conds.some(c => c.id === w.id)), rank: null, stocks: ps.filter(p => p.k === 'radar') }, dates: D.dates, answer: { rows, match: rows.length, eligible: D.total, total: D.total, loose, alone } };
}
const by = { model: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', level: 'high', ms: 2100, usd: .0005, tries: 1 }, dates = D.dates;
const uni = (radar: Record<string, unknown>) => ({ ...D.ask.uni, radar }), cond = (...ids: string[]) => D.ask.conds.filter(c => ids.includes(c.id));
const EVERY = { ...D.ask }, FLOW: Ask = { ...D.ask, conds: cond('c1'), uni: uni({}) }, RADAR: Ask = { ...D.ask, conds: cond('c1'), uni: uni({ any: { l: 'Standard', near: false, run: '' } }) };
const reply = (note: string, a: Ask): Reply => ({ language: 'id', by, kind: 'screen', note, ...screen(a) });
const api: Api = {
  start: async () => S0,
  ask: async (q, turns) => {
    await new Promise(ok => setTimeout(ok, 350)); const t = q.toLowerCase(), last = turns[turns.length - 1], n = last?.gone?.length ?? 0;
    if (/coba lagi|sudah saya hapus|ulang/.test(t) && last?.ask) { const m = partsOf(last.ask).length; return reply(n ? `Saya pakai ${m} syarat yang tersisa. ${n} syarat yang Anda hapus tidak ikut dihitung.` : `Saya hitung lagi dengan ${m} syarat yang sama.`, last.ask) }
    if (/radar/.test(t)) return reply('Saya baca: ada di salah satu dari 7 daftar Radar, tingkat Standard.', RADAR);
    if (/3 hari/.test(t)) return reply('', EVERY);
    if (/agresif|aggressive/.test(t)) return reply('', FLOW);
    return { language: 'id', by, kind: 'cannot', missing: [], note: 'Ini mockup: hanya contoh di tiga tombol di atas yang dijawab.' };
  },
  screen: async a => { await new Promise(ok => setTimeout(ok, 120)); return screen(a) },
  logos: async () => ({}), go: r => { const e = document.getElementById('toast')!; e.textContent = `Di halaman asli ini membuka ${r === 'terminal' ? 'Terminal' : 'Screener'}.`; e.hidden = false; setTimeout(() => { e.hidden = true }, 2400) },
};
const S0: Start = { on: true, prices_at: '2026-12-27T08:00:00Z', dates, total: D.total, longest: 600, models: [{ id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', levels: ['low', 'high', 'max'], level: 'high', price: { in: .05, out: .24 } }, { id: 'xiaomi/mimo-v2.6-flash', name: 'MiMo V2.6 Flash', levels: ['off', 'on'], level: 'on', price: { in: .14, out: .28 } }] };

/* ---- the three moments ---- */
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms)), idle = async () => { for (let k = 0; k < 80 && document.querySelector('.wt,.an.dim'); k++) await wait(40); await wait(30) };
const type = async (q: string) => { const ta = document.querySelector<HTMLTextAreaElement>('.cp textarea')!; ta.value = q; ta.dispatchEvent(new Event('input')); document.querySelector('form')!.requestSubmit(); await wait(20); await idle() };
const press = async (sel: string) => { document.querySelector<HTMLElement>(sel)!.click(); await wait(10); await idle() };
const flow = async () => { await type('Yang asing juga beli 3 hari berturut-turut'); for (const id of ['S1', 'S2', 'S3', 'S6', 'S6D', 'S8']) await press(`.an:last-of-type .uc [data-x="radar"][data-v="${id}"], .uc [data-x="radar"][data-v="${id}"]`) };
const MOMENTS: Record<string, () => Promise<void>> = { '1': flow, '2': async () => { await flow(); await type('coba lagi, sudah saya hapus') }, '3': async () => { await type('aggressive buy baru berubah positif'); await type('dari saham tersebut, yang ada di radar saja') } };
let at = '';
async function moment(k: string): Promise<void> { if (at === k) at = ''; at = k; document.querySelectorAll<HTMLElement>('[data-mom]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mom === k))); document.body.dataset.done = ''; await press('[data-a="new"]'); await MOMENTS[k](); (document.activeElement as HTMLElement | null)?.blur(); document.body.dataset.done = k }
start(api, S0);
document.querySelectorAll<HTMLElement>('[data-mom]').forEach(b => { b.onclick = () => void moment(b.dataset.mom!) });
document.getElementById('dark')!.onclick = () => { const d = document.documentElement, on = d.dataset.theme !== 'dark'; d.dataset.theme = on ? 'dark' : 'light'; d.classList.toggle('dark', on) };
if (!document.getElementById('card')!.classList.contains('big') && !/panel/.test(location.hash)) (document.querySelector('[data-a="size"]') as HTMLElement).click();
void moment(/m=(\d)/.exec(location.hash)?.[1] ?? '1');
