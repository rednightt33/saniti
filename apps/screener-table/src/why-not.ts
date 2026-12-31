/* Why a question could not be read, in a line for the person, and how it can be asked (EXEC UD1141 4): of the part that was refused last, not of the form. What the check itself says is for the model ("table.figures[2].set[1]: ..."), and never shown. */
import type { Cat, Said } from './chat.ts';
import { CANDLES } from './facts.ts';
import { DAY } from './keys.ts';
import { isPattern } from './patterns.ts';
import { Refused, type Screener } from './screen.ts';

type L = 'id' | 'en';
/** the figure or the condition that a refusal names: "conditions[1].tf", "table.figures[0]", "rank.set" */
function partOf(said: Partial<Said>, field: string): { i?: unknown; f?: unknown; tf?: unknown } | null {
  const at = /^(conditions|table\.figures|columns|like\.figures)\[(\d+)\]/.exec(field), k = Number(at?.[2] ?? 0); if (at) return (({ conditions: said.conditions, 'table.figures': said.table?.figures, columns: said.columns, 'like.figures': said.like?.figures } as Record<string, any[] | undefined>)[at[1]] ?? [])[k] ?? null; return /^rank/.test(field) ? said.rank ?? null : /^measure\.figure/.test(field) ? said.measure?.figure as any ?? null : null;
}
/** Null: nothing of it can be said in plain words, and the page's own line stands */
export function whyNot(e: Refused | null, said: Partial<Said> | null, cat: Cat, S: Screener, l: L): string | null {
  if (!e || !said) return null; const id = l === 'id', only = (said.stocks?.only ?? []).map(x => String(x).replace('@', '').toUpperCase()).filter(t => S.at(t) >= 0), t = (S.at(String(said.stock ?? '').toUpperCase()) >= 0 ? String(said.stock).toUpperCase() : only[0]) ?? 'BBCA';
  if (/^stocks?\b/.test(e.field)) return id ? `Saham mana yang dimaksud belum jelas. Sebut kodenya atau sektornya, misalnya “di ${t}” atau “di saham bank”.` : `Which stocks are meant is not clear. Name one by its code, or a sector, for example “of ${t}” or “of the banks”.`;
  const x = partOf(said, e.field), i = x && cat.indicators.find(y => y.id === String(x.i ?? '').trim()) as { n: string; h?: string; f: { k: string; kind: string }[] } | undefined; if (!x || !i) return null; const name = i.h ?? i.n, tf = typeof x.tf === 'string' && x.tf !== DAY && x.tf in CANDLES ? x.tf : null, on = tf ? id ? ` di candle ${CANDLES[tf].id}` : ` on ${CANDLES[tf].en} candles` : '';
  if (/not in the data now/.test(e.message)) return id ? `Data ${name} sedang tidak tersedia. Coba lagi nanti, atau tanyakan tanpa itu.` : `The data of ${name} is not there at the moment. Try again later, or ask without it.`;
  // Pattern Scan's newest scan alone is here: "when was it last there?" cannot be asked in another way either, and was held out as the way (ERRORS M1944)
  if (isPattern(String(x.i).trim())) return id ? `Pola chart di sini hanya dari pemindaian terbaru Pattern Scan: yang sedang ada sekarang. Kapan ${name} muncul sebelumnya tidak ada di data ini. Yang bisa ditanya: “pola apa saja yang ada di ${t}?” atau “saham dengan ${name}${tf ? ` di ${CANDLES[tf].id}` : ''}”.` : `Chart patterns are here from Pattern Scan’s newest scan alone: those that are there now. When a ${name} was there before is not in this data. What can be asked: “which patterns does ${t} have?” or “stocks with a ${name}${tf ? ` on ${CANDLES[tf].en} candles` : ''}”.`;
  const signal = i.f.find(y => y.k === x.f)?.kind === 'signal', ask = signal ? id ? `kapan terakhir ${name} di ${t}?` : `when did ${name} last come in ${t}?` : id ? `berapa ${name} ${t}?` : `what is the ${name} of ${t}?`;
  return id ? `Yang belum bisa dibaca seperti itu: ${name}${on}. Coba tanyakan sendiri dulu, misalnya “${ask}”.` : `What cannot be read that way: ${name}${on}. Ask for it by itself first, for example “${ask}”.`;
}
