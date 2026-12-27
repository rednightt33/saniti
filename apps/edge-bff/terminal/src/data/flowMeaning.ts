/* EXEC-TERMINAL-REFINE R7 (UD279 A, the user 2026-12-15: "kalau bisa di akhirnya dikasih contoh. Misalkan \"Angka 3% top N
   broker artinya...\" ... menjelaskan secara brief arti dari value setiap indikator berdasarkan yang dipilih ... Maksimal 2
   kalimat"; "Sudah OK pakai A"): "Arti angka ini", the sentences under a Flow indicator's definition in its settings
   dialog, built from the dialog's current choices and the indicator's latest value.

   The templates are the registry's texts (src/data/flowTexts.json, written by scripts/build_flow_registry.py TEXTS): one per
   broker scope (topn, selected, all) or per line or choice (change, nopos, line, ...). This module picks the template of
   each line the indicator draws and fills its slots; app/flowIndicators.ts gathers what it reads (the values at the
   reading candle, the brokers of calc/flow.ts flowFacts, the period). Pure: no DOM, so tests/data/flow_meaning.test.ts
   fills every template of every indicator. A slot this module does not know fails that test (SLOTS); a slot with no
   value leaves its sentence out rather than print a brace. */
import TEXTS from './flowTexts.json';
import { numberFormat } from './intlCache';
import type { FlowFacts } from '../calc/flow';
import { GROUPS, isTyped, listOfParams, parseEntry, parseList, typedInvestors } from '../../../shared/broker-entries';

/** an indicator's texts: its list line, its templates, how the dialog reads it (`how`, default 'cohort'), the output it
    reads (`main`, default 'value') and how its brokers are named (`facts`, calc/flow.ts FactsRule; scripts/build_flow_registry.py READING) */
export interface FlowTexts { list: string; meaning: Record<string, string>; how?: string; main?: string; facts?: string }
export const FLOW_TEXTS = (TEXTS as unknown as { indicators: Record<string, FlowTexts> }).indicators;

/** What the dialog reads for the sentences: the choices with the registry's defaults, the reading candle and what was
    computed there. Dates are ISO (YYYY-MM-DD); `day` writes one as the page does ("11 Dec 2026"). */
export interface MeaningInput {
  id: string;
  /** the registry's unit (a figure in lots per trade reads "52.3 lot") */
  unit?: string;
  /** the dialog's choices, every parameter present (the registry default where none was chosen) */
  p: Record<string, any>;
  /** the chart's candle: a day, a week or a month (the words "hari", "minggu", "bulan") */
  tf: 'D' | 'W' | 'M';
  /** the reading candle's session date */
  date: string;
  day: (iso: string) => string;
  /** the first candle of the window, where the window spans far more of the calendar than its candles (thinly traded) */
  from?: string | null;
  /** an output's value at the reading candle (null: none) */
  value: (k: string) => number | null;
  /** an output's value as the legend writes it */
  fmt: (k: string, v: number) => string;
  /** the brokers the value reads (calc/flow.ts flowFacts), for a line's side */
  facts: (side?: 'buy' | 'sell') => FlowFacts;
  /** the anchor or start date the value counts from, the last candle with broker data, a period's end (FL51) */
  anchor?: string | null; lastDate?: string | null; start?: string | null; end?: string | null;
  /** an output drawn now (the Style tab's switch): a second line's sentences only while it is drawn */
  drawn?: (k: string) => boolean;
  /** FL23, FL52: the broker lines the chart draws, each with its entry ("AK", "AK:F") and value */
  lines?: { entry: string; v: number | null }[];
  /** FL51: the box's rows and share, the price text of a cost */
  box?: { rows: { b: string; lots: number; cost: number | null; dist: number | null; buyDays: number; days: number }[]; share: number | null; nl: number } | null;
  price?: (v: number) => string;
  /** FL49: the foreign and domestic parts of the reading candle (% of the buy value) */
  fd?: { x: number; y: number } | null;
  /** FL19: the cohort holds no net position at the reading candle (no cost) */
  noPos?: boolean;
  /** the templates used, in order ("key", or "key:missing" when a slot had no value): read by the tests */
  used?: string[];
}

/** Every slot a template may hold. tests/data/flow_meaning.test.ts fails on a template slot missing here. */
export const SLOTS = ['v', 'v_abs', 'v_num', 'date', 'W', 'period', 'rank_when', 'N', 'rank', 'codes', 'codes_buy', 'codes_sell',
  'brokers', 'board', 'investor', 'side_pass', 'side_act', 'noun', 'net_act', 'above_below', 'up_down', 'more_less',
  'baseline', 'recent', 'anchor', 'last_date', 'start', 'end', 'k', 'unit_word', 'denom', 'pct_min', 'ratio_min', 'part_min',
  'flow_min', 'imb_clause', 'buy_share', 'sell_share', 'c', 'c_abs', 'lag', 'eq_n', 'dir', 'rank_buy', 'rank_sell',
  'measure', 'measure_side', 'measure_word', 'b', 'threshold', 'top_broker', 'sd_len', 'num_desc', 'den_desc', 'x', 'y',
  'x_abs', 'y_abs', 'r', 'r_abs', 'color', 'quadrant_text', 'broker', 'lots', 'lots_abs', 'cost', 'dist_abs', 'buy_days',
  'days', 'share', 'nl', 'cmp_avg', 'cmp_pct', 'avg', 'avg_v', 'pctl_v', 'fa_ratio', 'average_length', 'spike_reason',
  'spike_method', 'volx', 'move', 'n_net', 'x_net', 'n_gross', 'x_gross', 'group', 'top_pct', 'lookback', 'min_lots'] as const;

type Slots = Record<string, string | number | null | undefined>;
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
/** the slots a template names */
export const slotsOf = (template: string) => [...template.matchAll(/\{(\w+)\}/g)].map(m => m[1]);
/** A template with its slots filled (HTML: each value escaped; a value that opens the sentence in bold, as the reading
    it explains), or null when a slot has no value (undefined or null; an empty text is a value: FL09's {imb_clause}). */
export function fill(template: string, slots: Slots): string | null {
  let missing = false;
  const out = template.replace(/\{(\w+)\}/g, (m, k: string, at: number) => {
    const v = slots[k];
    if (v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))) { missing = true; return m }
    const t = esc(String(v));
    return at === 0 && t ? `<b>${t}</b>` : t;
  });
  return missing ? null : out;
}
/** "AK", "AK dan BK", "AK, BK dan CC" */
export const andList = (xs: readonly string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} dan ${xs[xs.length - 1]}`;
const TYPE_TEXT: Record<string, string> = { F:'Foreign', D:'Domestic', FD:'Foreign dan Domestic' };
/** a chosen list in words: "AK dan BK"; a typed one with each type, "AK (Foreign) dan BK (Domestic)"; a group, "broker
    group Institutional-heavy (Foreign)" */
export function brokerWords(list: unknown): string | null {
  const es = parseList(list);
  if (!es.length) return null;
  return andList(es.map(e => e.group ? `broker group ${GROUPS[e.group].label}${e.type ? ` (${TYPE_TEXT[e.type]})` : ''}`
    : e.type ? `${e.code} (${TYPE_TEXT[e.type]})` : String(e.code)));
}
/** the investor types the value counts: a typed list's own types (UD268 B), else the Investor type row */
export function investorWords(p: Record<string, any>): string {
  const list = listOfParams(p), typed = isTyped(list) ? typedInvestors(list) : null;
  const inv: string[] = typed ?? (Array.isArray(p.investors) && p.investors.length ? p.investors : ['Foreign', 'Domestic']);
  return inv.length >= 2 ? 'investor type Foreign dan Domestic' : `investor type ${inv[0]} saja`;
}
export const boardWords = (boards: unknown) => andList(Array.isArray(boards) && boards.length ? boards.map(String) : ['Regular', 'Nego', 'Cash']);
const RANK_WORD: Record<string, string> = { net_buy:'net buy', gross_buy:'gross buy', net_sell:'net sell', gross_sell:'gross sell' };
const MEASURE_WORD: Record<string, string> = { net:'net buy', net_buy:'net buy', net_sell:'net sell', gross_buy:'gross buy', gross_sell:'gross sell' };
const SPIKE_WORD: Record<string, [string, string]> = { tx:['jumlah transaksi beli', 'jumlah transaksi jual'], value:['nilai pembelian', 'nilai penjualan'], lot:['lot yang dibeli', 'lot yang dijual'] };
const QUAD_COLOR = ['hijau', 'oranye', 'biru', 'merah', 'abu-abu', 'abu-abu', 'abu-abu', 'abu-abu', 'abu-abu'];
const QUAD_TEXT = ['investor asing dan domestik sama-sama membeli bersih', 'investor domestik membeli bersih saat investor asing menjual bersih',
  'investor asing membeli bersih saat investor domestik menjual bersih', 'investor asing dan domestik sama-sama menjual bersih', 'tidak ada arus bersih',
  'investor domestik membeli bersih, investor asing datar', 'investor domestik menjual bersih, investor asing datar',
  'investor asing membeli bersih, investor domestik datar', 'investor asing menjual bersih, investor domestik datar'];
/** a figure without its sign ("+7.9%" → "7.9%", "−Rp 1.2B" → "Rp 1.2B") */
const unsigned = (t: string) => t.replace(/^[+−-]/, '').replace(/^Rp\s*[+−-]/, 'Rp ');
/** a figure without its unit or sign, for "1.8 kali" and "Rp38" */
const bare = (t: string) => unsigned(t).replace(/^Rp\s*/, '').replace(/\s*(×|x|%|pt)$/, '');
const fixed = (v: number, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace(/\.?0+$/, '') || '0';
const pct0 = (v: number) => `${Math.round(v)}%`;
/** a part of the Foreign × Domestic map as it shows it: "+1.20%", "−0.35%" */
const signedPct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%`;

/** The sentences of the dialog's "Arti angka ini" for the indicator's choices and its reading: one paragraph (HTML) per
    line the indicator draws, each from its template; empty when the indicator has no texts or no value to explain. */
export function meaningParas(x: MeaningInput): string[] {
  const T = FLOW_TEXTS[x.id]; if (!T) return [];
  const { p } = x, M = T.meaning, word = x.tf === 'W' ? 'minggu' : x.tf === 'M' ? 'bulan' : 'hari';
  const W = Number(p.window) || 1, date = x.day(x.date), N = Number(p.top) || 3;
  const listP = listOfParams(p);
  /* the words every template may use */
  const base: Slots = {
    date, W, N, baseline:p.baseline, recent:p.recent, threshold:p.threshold, sd_len:p.sd_len,
    period:W === 1 ? `pada ${date}` : `selama ${W} ${word} terakhir (sampai ${date})`, rank_when:W === 1 ? `${word} itu` : 'selama periode itu',
    board:boardWords(p.boards), investor:investorWords(p), brokers:brokerWords(listP),
    anchor:x.anchor ? x.day(x.anchor) : undefined, last_date:x.lastDate ? x.day(x.lastDate) : undefined,
    start:x.start ? x.day(x.start) : undefined, end:x.end ? x.day(x.end) : undefined,
    unit_word:p.unit === 'value' ? 'Rupiah' : p.unit === 'tx' ? 'jumlah transaksi' : 'lot',
    denom:p.denom === 'filter' ? investorWords(p) : 'semua investor type',
    pct_min:p.pct_min, ratio_min:p.ratio_min, part_min:p.part_min, flow_min:p.flow_min,
    imb_clause:p.use_imb ? `, dan imbalance transaksi beli/jual minimal ${p.imb_min}` : '',
    lag:p.lag === 'window' ? W : p.lag, measure:MEASURE_WORD[p.measure], measure_word:({ tx:'jumlah transaksi', value:'nilai', lot:'lot' } as Record<string, string>)[p.measure],
    volx:p.volx, move:p.move, n_net:p.n_net, x_net:p.x_net, n_gross:p.n_gross, x_gross:p.x_gross,
    avg:p.avg, average_length:p.average_length, spike_method:p.spike_method, top_pct:p.top_pct, lookback:p.lookback,
    min_lots:typeof p.min_lots === 'number' ? numberFormat('en-US').format(p.min_lots) : p.min_lots,
  };
  /* the words of one value: v (as the legend writes it), its sign words */
  const valueSlots = (k: string, val: number, suffix = ''): Slots => {
    const v = x.fmt(k, val) + suffix, pos = val >= 0;
    return { v, v_abs:unsigned(v), v_num:bare(v), net_act:pos ? 'membeli bersih' : 'menjual bersih', above_below:pos ? 'di atas' : 'di bawah',
      up_down:pos ? 'naik' : 'turun', more_less:pos ? 'melebihi' : 'lebih kecil dari' };
  };
  /* a line's side (sided indicators: the Buy and the Sell line rank their own side, calc/flow.ts sideParams) */
  const gross = p.rank === 'gross_buy' || p.rank === 'gross_sell';
  const sideSlots = (s: 'buy' | 'sell', sided: boolean): Slots => ({
    side_pass:s === 'buy' ? 'dibeli' : 'dijual', side_act:s === 'buy' ? 'membeli' : 'menjual', noun:s === 'buy' ? 'pembelian' : 'penjualan',
    rank:sided ? `${gross ? 'gross' : 'net'} ${s}` : RANK_WORD[p.rank] ?? 'net buy',
    rank_buy:`${gross ? 'gross' : 'net'} buy`, rank_sell:`${gross ? 'gross' : 'net'} sell` });
  const codeSlots = (f: FlowFacts): Slots => ({ codes:f.codes?.length ? andList(f.codes) : undefined,
    codes_buy:f.buy?.length ? andList(f.buy) : undefined, codes_sell:f.sell?.length ? andList(f.sell) : undefined, top_broker:f.top });
  const scope = String(p.scope ?? 'all');
  const out: string[] = [];
  const say = (key: string, ...parts: Slots[]) => { const t = M[key]; if (!t) { x.used?.push(`${key}:none`); return }
    const h = fill(t, Object.assign({}, base, ...parts)); x.used?.push(h ? key : `${key}:missing`); if (h) out.push(h) };
  const v = (k: string) => x.value(k);
  const drawn = (k: string) => !x.drawn || x.drawn(k);
  const sideOf = (): 'buy' | 'sell' => p.side === 'sell' ? 'sell' : 'buy';
  /* a figure in lots per trade reads "52.3 lot" (its legend's title says "lot per trade") */
  const suffix = x.unit === 'lot/tx' ? ' lot' : '';
  /* the words some templates use beside the value: the days counted (k: of a window, or the brokers flowFacts counted), the
     equal-broker count of a concentration, the buy and sell shares of an imbalance, the direction of FL14's difference */
  const common = (val: number, f: FlowFacts): Slots => ({ k:f.k ?? Math.round(val * W / 100), eq_n:val > 0 ? Math.round(1 / val) : undefined,
    buy_share:pct0(100 * (1 + val) / 2), sell_share:pct0(100 * (1 - val) / 2),
    dir:scope === 'all' ? (val >= 0 ? 'lebih terpusat di sedikit broker' : 'lebih tersebar ke banyak broker') : (val >= 0 ? 'lebih terpusat' : 'kurang terpusat') });

  /* a reading without a position (FL19): no cost to explain, the sentence says why */
  if (x.noPos && M.nopos) { say('nopos'); return finish(out, word, x.from ? { from:x.day(x.from), to:date } : null) }
  const how = T.how ?? 'cohort', main = T.main ?? 'value';
  switch (how) {
    /* a Buy and a Sell line: one paragraph per line drawn (Side Both: Buy, then Sell), each with its own side's brokers */
    case 'sided': case 'spike': {
      const sides: ('buy' | 'sell')[] = p.side === 'both' ? ['buy', 'sell'] : [sideOf()];
      for (const s of sides) {
        const val = v(s); if (val === null) continue;
        if (how === 'spike') say('all', valueSlots(s, val), { measure_side:(SPIKE_WORD[p.measure] ?? SPIKE_WORD.tx)[s === 'buy' ? 0 : 1] });
        else say(key(scope, M), valueSlots(s, val, suffix), sideSlots(s, true), codeSlots(x.facts(s)), common(val, x.facts(s)));
      }
      break;
    }
    case 'side_one': { const val = v(main); if (val === null) break; const s = sideOf();
      say(key(scope, M), valueSlots(main, val, suffix), sideSlots(s, true), codeSlots(x.facts(s)), common(val, x.facts(s))); break }
    case 'flag': { const val = v(main); if (val === null) break;
      say(val ? key(scope, M) : 'off', sideSlots('buy', false), codeSlots(x.facts())); break }
    case 'streak': { const val = v(main); if (val === null) break;
      /* a streak of 0: only the template's own sentence about 0 ("Angka 0 berarti ...") */
      const t = M[key(scope, M)] ?? '', zero = t.indexOf('Angka 0');
      if (!val && zero >= 0) { const h = fill(t.slice(zero), Object.assign({}, base, sideSlots('buy', false))); x.used?.push(h ? 'zero' : 'zero:missing'); if (h) out.push(`<b>0</b>: ${h}`); break }
      say(key(scope, M), valueSlots(main, val), { v_abs:`${Math.abs(Math.round(val))} ${word}` }, sideSlots('buy', false), codeSlots(x.facts())); break }
    case 'signal': { const val = v(main); if (val === null) break; say(val ? 'on' : 'off');
      for (const k of ['net', 'gross'] as const) if (v(k) === 1 && drawn(k)) say(k);
      break }
    case 'ratio_sides': { const val = v(main); if (val === null) break; const f = x.facts();
      const side_ = (pre: string, codes?: string[]) => {
        const sc = p[pre + 'scope'] ?? 'all', who = sc === 'topn' ? (codes?.length ? `${p[pre + 'top']} broker dengan ${RANK_WORD[p[pre + 'rank']] ?? 'net buy'} terbesar (${andList(codes)})` : undefined)
          : sc === 'selected' ? brokerWords(p[pre + 'brokers']) : 'semua broker';
        const q = { scope:sc, brokers:p[pre + 'brokers'], investors:p[pre + 'investors'] };
        return who ? `${MEASURE_WORD[p[pre + 'measure']] ?? 'gross buy'} ${who} (market board ${boardWords(p[pre + 'boards'])}, ${investorWords(q)})` : undefined;
      };
      say('all', valueSlots(main, val), { num_desc:side_('num_', f.num), den_desc:side_('den_', f.den) }); break }
    case 'quadrant': { const val = v(main); if (val === null || !x.fd) break;
      say('all', { v:`${(Math.abs(x.fd.x) + Math.abs(x.fd.y)).toFixed(2)}%`, x:signedPct(x.fd.x), y:signedPct(x.fd.y), color:QUAD_COLOR[val], quadrant_text:QUAD_TEXT[val] }); break }
    case 'fd_parts': {
      for (const [k, sl] of [['foreign', 'x'], ['domestic', 'y'], ['verdict', 'r']] as const) {
        const val = v(k); if (val === null || (k === 'verdict' && !p.verdict)) continue;
        const t = x.fmt(k, val); say(k, { [sl]:t, [sl + '_abs']:unsigned(t), net_act:val >= 0 ? 'membeli bersih' : 'menjual bersih' });
      }
      break;
    }
    case 'loaders': { const T5 = x.box; if (!T5 || !T5.rows.length) break; const r = T5.rows[0], price = x.price ?? String;
      const lots = (r.lots >= 0 ? '+' : '−') + x.fmt('lots', Math.abs(r.lots)) + ' lot';   // as the box writes it ("+6.3M")
      say('row', { lots, lots_abs:lots.slice(1), broker:r.b, net_act:r.lots >= 0 ? 'membeli bersih' : 'menjual bersih', cost:r.cost === null ? undefined : price(r.cost),
        dist_abs:r.dist === null ? undefined : `${fixed(Math.abs(r.dist), 1)}%`, above_below:(r.dist ?? 0) >= 0 ? 'di atas' : 'di bawah', buy_days:r.buyDays, days:r.days });
      if (T5.share !== null && T5.nl) say('share', { share:`${fixed(T5.share, 2)}%`, nl:T5.nl });
      break;
    }
    case 'broker_lines': {
      const first = (x.lines || []).find(l => l.v !== null); if (!first) break;
      const e = parseEntry(first.entry), broker = e?.group ? `broker group ${GROUPS[e.group].label}${e.type ? ` (${TYPE_TEXT[e.type]})` : ''}`
        : e?.type ? `${e.code} (${TYPE_TEXT[e.type]})` : first.entry, lot = p.unit === 'value' ? '' : ' lot';
      say(M.daily && p.view === 'daily' ? 'daily' : 'line', valueSlots('line', first.v!, lot), { broker });
      if (M.total && p.total) { const t = v('total'); if (t !== null) say('total', valueSlots('total', t, lot)) }
      break;
    }
    case 'fa_lines': { const val = v(main); if (val === null) break; const a = v('average'), q = v('pctl');
      say('all', valueSlots(main, val), { avg_v:a === null ? undefined : x.fmt('average', a), pctl_v:q === null ? undefined : x.fmt('pctl', q),
        cmp_avg:a === null ? undefined : val > a ? 'di atas' : 'di bawah', cmp_pct:q === null ? undefined : val > q ? 'di atas' : 'di bawah' }); break }
    case 'fa_spike': { const val = v(main); if (val === null) break; const ratio = v('fa_ratio'), z = v('vol_z'), method = String(p.spike_method);
      const reasons = [method !== 'Volume Z-Score' ? `FA melebihi ${p.accumulation_multiplier} kali rata-ratanya` : '',
        method !== 'FA Multiplier' && z !== null ? `volume hari itu ${fixed(z, 2)} simpangan baku di atas rata-rata ${p.z_length} sesi (ambang ${p.z_threshold})` : ''].filter(Boolean);
      say(v('spike') === 1 ? 'spike' : 'normal', valueSlots(main, val), { fa_ratio:ratio === null ? undefined : fixed(ratio, 2), spike_reason:reasons.length ? reasons.join(' dan ') : undefined });
      break;
    }
    case 'strength_group': { const val = v(main); if (val === null) break;
      say('all', valueSlots(main, val), { group:p.group === 'retail' ? 'ritel' : 'institusi' }); break }
    case 'bubbles': { const val = v(main); if (val === null) break;
      const inv = Array.isArray(p.investors) && p.investors.length ? p.investors : ['Foreign', 'Domestic'];
      const group = p.group === 'inst' ? 'broker institusi' : p.group === 'retail' ? 'broker ritel' : p.group === 'list' ? brokerWords(p.list) : `investor ${andList(inv)}`;
      say(v('shown') === 1 ? String(p.rule ?? 'relative') : 'hidden', valueSlots(main, val, ' lot'), { group }); break }
    /* 'cohort': one value of a broker scope (Top N, Selected, All), its variants named by its choices (a z-score, a
       percentile, a ratio, minus the even share, a count), then the other lines it draws (a change line, Balance %, the
       STD band) */
    default: {
      const val = v(main);
      if (val !== null) {
        const k0 = key(scope, M), f = x.facts();
        const k1 = p.stat === 'z' && M[k0 + '_z'] ? k0 + '_z' : p.stat === 'pct' && M[k0 + '_pct'] ? k0 + '_pct' : p.form === 'ratio' && M[k0 + '_ratio'] ? k0 + '_ratio'
          : p.even && M[k0 + '_even'] ? k0 + '_even' : p.measure === 'count' && M[k0 + '_count'] ? k0 + '_count' : k0;
        say(k1, valueSlots(main, val, suffix), sideSlots('buy', false), codeSlots(f), common(val, f), k1.endsWith('_count') ? { v:`${Math.round(val)} broker` } : {});
      }
      const c = v('change');
      if (M.change && c !== null && drawn('change')) { const t = x.fmt('change', c); say('change', { c:t, c_abs:bare(t), up_down:c >= 0 ? 'naik' : 'turun' }) }
      const b = v('balance'); if (M.balance && b !== null && drawn('balance')) say('balance', { b:x.fmt('balance', b) });
      if (M.band && p.display === 'std') say('band');
    }
  }
  return finish(out, word, x.from ? { from:x.day(x.from), to:date } : null);
}
/* on a weekly or monthly chart a candle is a week or a month: the words follow it (the dialog's labels do the same) */
/* ERRORS M1413 (C2-F5): a stock with days without a trade has no candle on them, so its last W candles may span months. Every
   sentence that counts "the last W days to <date>", whatever its template, then says so with the first of them (`thin`: only
   where they span much more than W sessions do) */
const finish = (out: string[], word: string, thin: { from: string; to: string } | null = null) => {
  const w = word === 'hari' ? out : out.map(h => h.replace(/\b(hari|sesi)\b/g, word));
  return !thin ? w : w.map(h => h.replace(/(\d+ (?:hari|sesi) terakhir) (?:\(sampai ([^)]*)\)|sampai (\d{1,2} \w{3} \d{4}))/g, (all, n, a, b) => (a ?? b) === thin.to ? `${n} yang ada transaksinya (${thin.from} sampai ${thin.to})` : all));
};
/** the template of the broker scope chosen, or the first one the indicator has */
function key(scope: string, M: Record<string, string>): string {
  return M[scope] ? scope : M.all ? 'all' : M.topn ? 'topn' : Object.keys(M)[0];
}
