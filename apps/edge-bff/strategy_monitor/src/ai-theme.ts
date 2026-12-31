/* The Theme tab of an AI's window (the user 2026-12-29: "fitur atur tema di EDGE, liat historical tema"; the agreed mockup verification/ai_trader/cases/theme_1.png to theme_4.png): what the AI begins from, what its trades
   made under it, the themes before, and a new one. The AI reads its theme at the top of its journal, so a change holds from its next call on; the rules of the desk are no part of it. */
import type { AiApi, AiOne } from './ai-types.ts';
import { day, hhmm, sg, ud } from './model.ts';
import { esc } from './tables.ts';
import { waits } from './ai-view.ts';

const MOST = 2000, n_ = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`, count = (n: number) => n.toLocaleString('en');
export const FREE = { name: 'None set', words: 'It chooses what to look for.' };
export const winRate = (r: { trades: number; won: number }) => r.trades ? Math.round(100 * r.won / r.trades) + '%' : '—';
export const rOf = (v: number | null) => v === null ? '—' : `<span class="${ud(Number(v.toFixed(2)))}">${sg(v, 2)} R</span>`;
/** what trades made, in % of the balance their AI began with */
export const made = (trades: number, pct: number) => trades ? `<span class="${ud(Number(pct.toFixed(1)))}">${sg(pct, 1)}%</span>` : '—';
/** what no theme changes, from the account's own limits */
export const rules = (l: AiOne['limits']): string[] => [`At most ${l.risk_pct}% at risk in a trade`, 'A stop on every trade', `Each position at least ${l.least_leverage}x the balance, where that risk allows it`, `All positions at most ${l.max_leverage}x the balance`, `Closed after ${l.hold_hours} hours at the latest`, 'A reason and a handover for every call'];
/** the themes a new one is chosen from: every one any AI had, and who has it now */
export function choices(known: readonly { name: string; words: string }[], all: readonly AiOne[], mine: AiOne, nice: (s: string) => string): { name: string; words: string; who: string }[] {
  return known.map(k => { const by = all.filter(t => t.themes[0]?.name === k.name); return { ...k, who: mine.themes[0]?.name === k.name ? 'Its theme now' : by.length ? by.map(t => nice(t.trader)).join(', ') : 'Nobody has it now' } });
}

export interface ThemeTab { /** the engine has said something new: a form that is being filled in stays */ refresh(): void; /** a button of this tab; false: not one of its own */ press(b: HTMLElement): boolean; typed(e: Event): void }
type Act = (what: () => Promise<unknown>, done?: () => void) => Promise<void>;
export function themeTab(host: HTMLElement, api: AiApi, one: () => AiOne | null, all: () => readonly AiOne[], known: () => readonly { name: string; words: string }[], nice: (s: string) => string, act: Act, err: (t: string) => void): ThemeTab {
  let form: { name: string; words: string; picked: string; retire: boolean; call: boolean } | null = null, read = -1, drawn = ''; const $ = <T extends HTMLElement>(q: string) => host.querySelector(q) as T;
  const seg = (k: string, on: boolean, off: [string, string], yes = false) => `<span class="seg sm" role="group">${[false, true].map(v => `<button type="button" data-a="${k}" data-v="${v ? 1 : ''}" class="${on === v ? 'on' : ''}" aria-pressed="${on === v}"${v && yes ? ' disabled' : ''}>${off[v ? 1 : 0]}</button>`).join('')}</span>`;
  function view(t: AiOne): string {
    const [now, ...before] = t.themes, r = now?.record;
    return `<section><div class="tnow"><div><h3>${esc(now?.name ?? FREE.name)}</h3>${now ? `<span class="h0">Since ${day(now.at)}, ${hhmm(now.at)}</span>` : ''}</div><button class="btn sm primary" type="button" data-a="th-edit">Change theme</button></div><p class="twords">${esc(now?.words ?? FREE.words)}</p>
      ${r ? `<div class="tfig"><div><span>Closed trades</span><b>${r.trades}</b></div><div><span>Win rate</span><b>${winRate(r)}</b></div><div><span>R a trade</span><b>${rOf(r.average_r)}</b></div><div><span>Result</span><b>${made(r.trades, r.usd / t.limits.start_balance * 100)}</b></div></div>` : ''}</section>
      <section><h4>The same under every theme</h4><ul class="trules">${rules(t.limits).map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>
      ${before.length ? `<section><h4>Earlier themes</h4><table class="tpast"><thead><tr><th class="l">Theme</th><th>Closed</th><th class="hm">Win rate</th><th class="hm">R a trade</th><th>Result</th><th><span class="vh">Actions</span></th></tr></thead><tbody>${before.map((x, i) => `<tr><td class="l"><b>${esc(x.name)}</b><small>${day(x.at)} to ${day(x.end!)}</small></td><td>${x.record.trades}</td><td class="hm">${winRate(x.record)}</td><td class="hm">${rOf(x.record.average_r)}</td><td>${made(x.record.trades, x.record.usd / t.limits.start_balance * 100)}</td><td class="ta"><button class="lk" type="button" data-a="th-read" data-i="${i}" aria-expanded="${read === i}">${read === i ? 'Close' : 'Read'}</button><button class="lk" type="button" data-a="th-again" data-i="${i}">Use again</button></td></tr>${read === i ? `<tr class="twd"><td class="l" colspan="6">${esc(x.words)}</td></tr>` : ''}`).join('')}</tbody></table></section>` : ''}`;
  }
  function edit(t: AiOne): string {
    const f = form!, act_ = t.strategies.filter(s => s.status === 'active').length, al = t.alarms.length, work = [act_ && n_(act_, 'strategy', 'strategies'), al && n_(al, 'alarm')].filter(Boolean).join(' and '), open = t.open.filter(x => !waits(x)).length;
    return `<section><h4>Pick a theme</h4><div class="tpick">${[...choices(known(), all(), t, nice), { name: '', words: '', who: 'Write a new theme' }].map(c => `<button type="button" data-a="th-pick" data-n="${esc(c.name)}" class="${f.picked === c.name ? 'on' : ''}" aria-pressed="${f.picked === c.name}"><b>${esc(c.name || 'Your own words')}</b><span>${esc(c.who)}</span></button>`).join('')}</div>
      <label class="f" for="thN">Name</label><input class="inp sm" id="thN" maxlength="40" autocomplete="off" value="${esc(f.name)}"><div class="tlab"><label class="f" for="thW">What it looks for</label><small id="thC">${count(f.words.length)} of ${count(MOST)}</small></div><textarea id="thW" maxlength="${MOST}">${esc(f.words)}</textarea></section>
      <section class="tq">${work ? `<div><b>Its ${work}</b><p>${f.retire ? 'They are put away. What they were stays written down.' : 'They stay. It decides itself what still fits.'}</p>${seg('th-retire', f.retire, ['Keep', 'Retire'])}</div>` : ''}<div><b>When it starts</b><p>${t.paused || !t.connected ? 'It is not called now: at its next call.' : f.call ? 'It is called as soon as the theme is changed.' : t.next_check ? `Its next call is ${t.next_check > Date.now() / 1000 ? `at ${hhmm(t.next_check)} at the latest` : 'due'}.` : 'At its next call.'}</p>${seg('th-call', f.call, ['At its next call', 'Call it now'], t.paused || !t.connected)}</div>${open ? `<div class="one"><b>Its ${n_(open, 'open position')} ${open === 1 ? 'stays' : 'stay'}</b><p>${open === 1 ? 'Its stop and target keep' : 'Their stop and target keep'} working, and it still decides when to close ${open === 1 ? 'it' : 'them'}.</p></div>` : ''}</section>
      <div class="tend"><button class="btn sm" type="button" data-a="th-back">Cancel</button><button class="btn sm primary" type="button" data-a="th-save">Change theme</button></div>`;
  }
  const keep = () => { if (form && $('#thN')) { form.name = $<HTMLInputElement>('#thN').value; form.words = $<HTMLTextAreaElement>('#thW').value } };
  function draw(focus = '') { const t = one(); if (!t) return; const html = form ? edit(t) : view(t); if (html === drawn) return; drawn = html; host.innerHTML = html; if (focus) $(focus)?.focus({ preventScroll: true }) }
  const start = (name = '', words = '') => { form = { name, words, picked: name, retire: true, call: false } };
  return {
    refresh() { if (!form) draw() },
    typed(e) { const el = e.target as HTMLElement; if (el.id === 'thW') { $('#thC').textContent = `${count((el as HTMLTextAreaElement).value.length)} of ${count(MOST)}`; err('') } else if (el.id === 'thN') err('') },
    press(b) {
      const a = b.dataset.a ?? '', t = one(); if (!a.startsWith('th-') || !t) return false; const i = Number(b.dataset.i);
      switch (a) {
        case 'th-edit': { const first = known().find(k => k.name !== t.themes[0]?.name); start(first?.name, first?.words); draw('.tpick .on'); break }
        case 'th-again': { const x = t.themes[i + 1]; if (!x) break; start(x.name, x.words); draw('#thW'); break }
        case 'th-read': read = read === i ? -1 : i; draw(`[data-a=th-read][data-i="${i}"]`); break;
        case 'th-pick': { const n = b.dataset.n ?? '', k = known().find(q => q.name === n); Object.assign(form!, { picked: n, name: k?.name ?? '', words: k?.words ?? '' }); err(''); draw(n ? '.tpick .on' : '#thN'); break }
        case 'th-retire': keep(); form!.retire = !!b.dataset.v; draw('[data-a=th-retire].on'); break;
        case 'th-call': keep(); form!.call = !!b.dataset.v; draw('[data-a=th-call].on'); break;
        case 'th-back': form = null; err(''); draw('[data-a=th-edit]'); break;
        case 'th-save': { keep(); const f = form!, name = f.name.trim(), words = f.words.trim(); drawn = '';
          if (name.length < 2) { err('Give the theme a name of at least 2 characters.'); $('#thN').focus(); break } if (words.length < 10) { err('Say in at least 10 characters what it looks for.'); $('#thW').focus(); break }
          let late = ''; void act(async () => { await api.aiTheme(t.trader, { name, words, retire: f.retire }); if (f.call) try { await api.aiCall(t.trader, {}) } catch (e) { late = (e as Error).message } }, () => { form = null; if (late) err(`The theme is changed. It was not called: ${late}`) }).then(() => draw()) }
      }
      return true;
    },
  };
}

/** the Leaderboard by theme: every theme an AI has or had, what all trades made under it, and who has it now, alone or with sub-agents */
export interface ThemeRow { name: string; alone: AiOne[]; helped: AiOne[]; trades: number; won: number; average_r: number | null; /** in % of the balance an AI begins with */ pct: number }
export function byTheme(all: readonly AiOne[]): ThemeRow[] {
  const out = new Map<string, ThemeRow & { r: number }>();
  for (const t of all) t.themes.forEach((x, i) => { const o = out.get(x.name) ?? { name: x.name, alone: [], helped: [], trades: 0, won: 0, average_r: null, pct: 0, r: 0 }; if (!i) (t.sub_agents ? o.helped : o.alone).push(t); o.trades += x.record.trades; o.won += x.record.won; o.r += (x.record.average_r ?? 0) * x.record.trades; o.pct += x.record.usd / t.limits.start_balance * 100; o.average_r = o.trades ? o.r / o.trades : null; out.set(x.name, o) });
  return [...out.values()].sort((a, b) => Number(b.trades > 0) - Number(a.trades > 0) || b.pct - a.pct || a.name.localeCompare(b.name));
}
