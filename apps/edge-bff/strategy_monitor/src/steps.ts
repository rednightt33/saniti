/* A setup's conditions on the Setups tab (UD991, the user 2026-12-28: "A ok..", mockups v7 to v9): one bar per row whatever the setup asks for, the words of what it waits for, the card on a step
   under the pointer, and the list under the table. Two kinds of condition: a trigger is met once and stays met, one after another (arrows, a check); an active one must hold on the signal's own
   candle and may stop holding before it (a box of its own, a dot). Of a setup whose conditions hold together all are active. */
import { hhmm, howNear, waits } from './model.ts';
import { esc } from './tables.ts';
import type { CondRow, Row } from './types.ts';

const CHECK = '<svg class="ic ic-sm" aria-hidden="true"><use href="#i-check"/></svg>', DOT = '<i class="adot"></i>';
export const heat = (c: CondRow) => c.met ? 'h5' : 'h' + (c.near < .3 ? 0 : c.near < .55 ? 1 : c.near < .75 ? 2 : c.near < .9 ? 3 : 4);
export const isActive = (r: Row, c: CondRow): boolean => c.active === true || r.order === 'together';
export const triggers = (r: Row): CondRow[] => r.conditions.filter(c => !isActive(r, c)).sort((a, b) => a.n - b.n), actives = (r: Row): CondRow[] => r.conditions.filter(c => isActive(r, c));
const plain = (c: CondRow): string[] => c.ind ? [c.ind, c.ind_s ?? c.ind, c.ind_a ?? c.ind.slice(0, 3).toUpperCase()] : [c.name, c.name.replace(/ \d+[mh]$/, ''), c.name.slice(0, 3).toUpperCase()];
/** a condition's names in a sentence, long to short; two of a row that read the same indicator take their timeframe (a step of the bar has it on its second line) */
const names = (r: Row, c: CondRow): string[] => { const [a, b, z] = plain(c); return c.tf && r.conditions.some(q => q !== c && plain(q)[0] === a && q.tf !== c.tf) ? [`${a} ${c.tf}`, `${b} ${c.tf}`, z] : [a, b, z] };
const ind = (r: Row, c: CondRow) => names(r, c)[0], short = (r: Row, c: CondRow) => names(r, c)[1];

/** the step a trigger is of, where several hold together: by its place in the rule, for two steps may have the same words (ERRORS M2022) */
const stepOf = (c: CondRow): string => c.grp ? `${c.step ?? ''}|${c.grp}` : '';
/** the bar: the triggers as one chain of arrows, the active ones as boxes beside it, in the setup's own order */
export function bar(r: Row): string {
  const chain = triggers(r), at = r.conditions.findIndex(c => !isActive(r, c)), step = (c: CondRow) => { const on = isActive(r, c); return `<span class="stg ${c.met ? 's-ok' : on ? 's-live' : c.turn ? 's-now' : 's-wait'} ${heat(c)}" style="--p:${Math.max(6, Math.round(c.near * 100))}%" data-step="${c.n}" data-tf="${esc(c.tf ?? '')}" data-names="${esc(plain(c).join('|'))}"></span>` };
  const run = () => { let o = ''; for (let k = 0; k < chain.length; k++) { const g = stepOf(chain[k]); if (!g) { o += step(chain[k]); continue } const of: CondRow[] = []; while (k < chain.length && stepOf(chain[k]) === g) of.push(chain[k++]); k--; o += `<span class="grp${of.every(c => c.met) ? ' ok' : ' now'}" style="flex:${of.length} 1 0">${of.map(step).join('')}</span>` } return o };
  const box = (before: boolean) => r.conditions.filter((c, k) => isActive(r, c) && (at < 0 || k < at) === before).map(c => `<span class="one">${step(c)}</span>`).join('');
  const say = r.conditions.map(c => `${plain(c)[0]}${c.tf ? ` ${c.tf}` : ''} ${isActive(r, c) ? c.met ? 'active' : 'not active' : c.met ? 'met' : c.turn ? 'next' : 'later'}`).join(', ');
  return `<span class="steps1" role="img" aria-label="${esc(say)}">${box(true)}${chain.length ? `<span class="chain" style="flex:${chain.length} 1 0">${run()}</span>` : ''}${box(false)}</span>`;
}
/** two lines (UD993, the user 2026-12-28: "Ini kan multi-time frame ya", mockup v10 A): the longest of its names that fits the step, and under it its timeframe with its sign (the check of a met trigger, the dot of an active
    box). The signs of a row come where every met step has room for one, else green alone says it. Where three letters do not fit every step of a group, triggers show their numbers and boxes their dots, as the list under the
    table; where the timeframes do not, one line is left. Read first, written after: one layout for a list of any length */
export function fitNames(el: HTMLElement) {
  const cx = document.createElement('canvas').getContext('2d')!, SIGN = 11, face = getComputedStyle(el).fontFamily, known = new Map<string, number>(), out: [HTMLElement, string][] = [];
  const wide = (t: string, font = '600 11px') => { const k = `${font} ${t}`; let w = known.get(k); if (w === undefined) { cx.font = `${font} ${face}`; known.set(k, w = cx.measureText(t).width) } return w }, low = (t: string) => wide(t, '500 10px');
  const read = (list: HTMLElement[], sign: string, side: (k: number) => number) => list.map((e, k) => ({ e, sign, names: e.dataset.names!.split('|'), tf: e.dataset.tf!, room: e.clientWidth - side(k), met: e.classList.contains('s-ok') }));
  for (const s of el.querySelectorAll<HTMLElement>('.steps1')) {
    const c = [...s.querySelectorAll<HTMLElement>('.chain .stg')], groups = [read([...s.querySelectorAll<HTMLElement>('.one>.stg')], DOT, () => 6), read(c, CHECK, k => c.length < 2 ? 12 : k ? 14 : 10)], signs = groups.flat().every(x => !x.met || low(x.tf) + SIGN <= x.room);
    for (const q of groups) { const named = q.every(x => wide(x.names[2]) <= x.room), under = q.every(x => x.tf && low(x.tf) <= x.room); for (const x of q) { const n = named ? x.names.find(v => wide(v) <= x.room) : undefined, one = n !== undefined ? `<span>${esc(n)}</span>` : x.sign === CHECK ? x.e.dataset.step! : x.met && !(under && signs) ? DOT : under ? '&nbsp;' : ''; out.push([x.e, `<span class="sl">${one}${under ? `<small>${signs && x.met ? x.sign : ''}${x.tf}</small>` : ''}</span>`]) } }
  }
  for (const [e, h] of out) e.innerHTML = h;
}
const how = (c: CondRow) => !c.ind ? c.val : !c.part && c.val.includes('→') ? `${c.ev}, now ${c.now}` : `${c.ev}, ${c.val}`;
/** what the row waits for: the trigger in turn, else the active condition that does not hold; what else is missing under it */
export function waiting(r: Row): string {
  if (r.signal) return '<b>All met</b>'; if (r.conditions.some(c => c.passed)) return r.given ? '<b>Signal already given</b><small>waits for a new trigger</small>' : '<b>Trigger passed</b><small>waits for a new one</small>'; const turn = triggers(r).find(c => c.turn && !c.met), off = actives(r).filter(c => !c.met).sort((a, b) => b.near - a.near), two = (a: string, b: string) => `<b>${esc(a)}</b><small>${esc(b)}</small>`;
  const group = triggers(r).filter(c => c.grp && c.turn && !c.met), first = group.filter(c => !c.holds); if (group.length && !first.length) return two('All on this candle', `if it closes so, ${group[0].tf ?? ''}`); const span = Math.max(0, ...first.map(c => c.span ?? 0)), which = [...new Set(first.map(c => short(r, c)))]; if (first.length > 1 && !span) return two(`${first.length} on one candle`, first.map(c => short(r, c)).join(', ')); if (which.length > 1) return two(`${which.length} within ${span} candles`, which.join(', ')); if (turn && first.length) return two(ind(r, first[0]), how(first[0]));
  if (turn) return two(ind(r, turn), !off.length ? how(turn) : off.length === 1 ? `${short(r, off[0])} not active` : `${off.length} not active`);
  if (off.length > 1) { const all = [...new Set(off.map(c => short(r, c)))].join(', '); return two(`${off.length} not active`, all.length > 20 ? `${short(r, off[0])} and ${off.length - 1} more` : all) }
  // conditions that hold together signalled on the first candle they did, and where that is the one that runs it has not closed yet
  return off.length ? two(ind(r, off[0]), how(off[0])) : r.given === false ? two('All on this candle', `if it closes so, ${r.tf ?? ''}`) : two('All active', 'Signal already given');
}
/** stored step names ("Stochastic 5m") without their timeframe, but where two would read the same */
export const bare = (names: readonly string[]): string[] => { const cut = names.map(q => q.replace(/ \d+[mh]$/, '')); return names.map((q, i) => cut.some((v, k) => k !== i && v === cut[i]) ? q : cut[i]) };
/** the line beside the setup's name over its list; `until`: when the wait for the active conditions ends */
export function summary(r: Row, until: number | null): string {
  const T = triggers(r), A = actives(r), n = (q: CondRow[]) => q.filter(c => c.met).length; if (r.signal) return 'all conditions met';
  if (!A.length) return r.stage ? `${r.stage} of ${T.length} met, waiting for ${T[r.stage] ? ind(r, T[r.stage]) : ''}` : 'not on standby yet'; if (!T.length) return `${n(A)} of ${A.length} active`;
  return `${n(T)} of ${T.length} ${T.length === 1 ? 'trigger' : 'triggers'} met, ${n(A)} of ${A.length} active${n(T) === T.length && until !== null ? `, waits until ${hhmm(until)}` : ''}`;
}
/** a rule without its timeframe, which stands beside it */
const rule = (c: CondRow) => { const s = c.rule.replace(/, \d+[mh]$/, '').replace(/^\d+[mh] (?=\w)/, ''); return s[0].toUpperCase() + s.slice(1) };
/** the list: the triggers in their order, then what must be active */
export function list(r: Row): string {
  const T = triggers(r), A = actives(r), head = (t: string) => `<li class="hd"><span></span><span>${t}</span><span class="tfc" aria-hidden="true">Timeframe</span><span class="r" aria-hidden="true">Now</span><span class="r" aria-hidden="true">Needs</span><span aria-hidden="true">How near</span></li>`;
  const line = (c: CondRow, k: number, on: boolean) => { const w = c.passed ? 'Passed' : waits(r, c); return `<li data-c="${c.n}" class="${c.met ? 'done' : c.turn ? 'now' : 'todo'} ${on ? 'ac' : 'sq'}${k ? '' : ' f1'}"><span class="b" aria-hidden="true">${on ? '<i></i>' : c.met ? CHECK : c.n}</span><span class="nm"><span class="vh">${on ? c.met ? 'Active' : 'Not active' : `Trigger ${c.n}, ${c.met ? 'met' : c.turn ? 'next' : 'later'}`}: </span>${esc(rule(c))}${c.tf ? `<span class="tfp">, ${c.tf}</span>` : ''}</span><span class="tfc" aria-hidden="true">${c.tf ?? ''}</span><span class="nv r"${c.met && c.at ? ` title="Met with ${esc(c.val)}"` : ''}>${c.met ? on ? 'Active' : c.at ? `Met ${hhmm(c.at)}` : 'Met' : esc(c.now)}</span><span class="nd r">${esc(c.needs)}</span>${w ? `<span class="wfr">${w}</span>` : `<span class="ds ${heat(c)}" title="${c.met ? on ? 'Active' : 'Met' : howNear(c)}"><i style="width:${Math.max(4, c.near * 100)}%"></i></span>`}</li>` };
  // the triggers in their order; those that must hold together on one earlier candle stand under words of their own (UD1120)
  const parts: [string, CondRow[]][] = []; for (const c of T) { const e = parts[parts.length - 1]; if (e && stepOf(e[1][0]) === stepOf(c)) e[1].push(c); else parts.push([c.grp ?? '', [c]]) } const sub = (t: string) => `<li class="hd gh"><span></span><span>${t}</span></li>`, L = (q: CondRow[], on: boolean) => q.map((c, k) => line(c, k, on)).join('');
  // where triggers are marked and nothing comes before them, the signal is the candle they begin on, and the rest only has to hold there (ERRORS M2055)
  const kinds: [string, CondRow[]][] = ([[A.filter(c => c.begins).length > 1 ? 'Begin together on the candle of the signal' : 'Begins on the candle of the signal', A.filter(c => c.begins)], ['Active at the signal', A.filter(c => !c.begins)]] as [string, CondRow[]][]).filter(([, q]) => q.length);
  return parts.map(([g, q], k) => (k ? sub(g ? `Then ${g[0].toLowerCase() + g.slice(1)}` : 'Then') : head(g || (A.length ? 'Triggers, in this order' : 'Condition'))) + L(q, false)).join('') + kinds.map(([t, q], k) => (T.length || k ? sub(t) : head(t)) + L(q, true)).join('');
}
/** the card's words for a step */
export function card(r: Row, c: CondRow): string {
  const T = triggers(r), on = isActive(r, c), k = T.indexOf(c), turn = T.findIndex(q => !q.met), early = waits(r, c), row = (a: string, b: string, cls = '') => `<dt>${a}</dt><dd${cls}>${b}</dd>`;
  const [tone, said] = c.passed ? ['wt', r.given ? 'It gave the signal. The next one comes when it comes anew' : 'It came at an earlier candle. The setup signals when it comes anew'] : on ? c.begins ? [c.met ? 'ok' : 'now', `${c.met ? 'Holds now' : 'Does not hold yet'}. The signal is the candle on which these begin to hold together`] : c.met ? ['ok', 'Active now. It must still be active at the signal'] : ['now', turn < 0 && T.length ? 'Not active. The signal waits for it' : 'Not active yet. Needed at the signal'] : c.met ? ['ok', c.at ? `Met ${hhmm(c.at)}, and kept` : 'Met, and kept'] : c.turn ? ['now', 'Waiting for it now'] : ['wt', early ? `Holds now, counts after trigger ${T[turn].n}` : `Its turn comes after trigger ${T[k - 1]?.n ?? 1}`];
  return `<div class="t1"><b>${esc(c.ind_f ?? plain(c)[0])}</b>${c.tf ? `<span>${c.tf} candles</span>` : ''}<span class="tn">${on ? 'Active' : `Trigger ${c.n} of ${T.length}`}</span></div><p>${esc(rule(c))}</p><dl>${c.met && on ? row('Now', esc(c.now)) + row('Needs', esc(c.needs)) : c.met ? row(c.at ? 'Met with' : 'Now', esc(c.val)) : row('Now', esc(c.now)) + row('Needs', esc(c.needs)) + (early ? '' : row('How near', `<i class="${heat(c)}"><i style="width:${Math.max(5, c.near * 100)}%"></i></i>${Math.round(c.near * 100)}%`, ' class="nr1"'))}</dl><div class="t2 ${tone}">${said}</div>`;
}
/** the card under the pointer, for a mouse or a pen (a finger chooses the row: its list says the same); the step's line in the list is marked with it when the row is the chosen one */
export function stepCard(host: HTMLElement, rowOf: (id: string) => Row | undefined, chosen: () => string) {
  const tip = Object.assign(document.createElement('div'), { id: 'stip', hidden: true }); tip.setAttribute('role', 'tooltip'); document.body.append(tip); let on: HTMLElement | null = null;
  let at = 0; const hide = () => { if (!on) return; on = null; tip.hidden = true; document.querySelectorAll('.stg.hov,.cdl li.hov').forEach(e => e.classList.remove('hov')) }, mark = () => { if (on!.closest('tr')?.dataset.id === chosen()) document.querySelector(`.cdl li[data-c="${on!.dataset.step}"]`)?.classList.add('hov') };
  host.addEventListener('pointerover', e => {
    const g = e.pointerType === 'touch' ? null : (e.target as HTMLElement).closest<HTMLElement>('.stg'); if (g === on) return; hide(); const id = g?.closest('tr')?.dataset.id, r = id ? rowOf(id) : undefined, c = r?.conditions.find(q => String(q.n) === g!.dataset.step); if (!g || !r || !c) return;
    on = g; at = host.scrollTop; g.classList.add('hov'); mark(); tip.innerHTML = card(r, c); tip.hidden = false;
    const a = g.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, a.left + a.width / 2 - w / 2))) + 'px'; tip.style.top = Math.round(a.bottom + 8 + h > innerHeight - 8 ? a.top - h - 8 : a.bottom + 8) + 'px';
  });
  host.addEventListener('pointerleave', hide); host.addEventListener('scroll', () => { if (Math.abs(host.scrollTop - at) > 1) hide() });       // the list laid out again and put back where it was is no scroll
  addEventListener('keydown', e => { if (e.key === 'Escape') hide() }); addEventListener('blur', hide); addEventListener('resize', hide);
  /** the table or the list was drawn again: the step under the pointer is another element now, or its line is */
  return { drawn() { if (on) { if (on.isConnected) mark(); else hide() } } };
}
