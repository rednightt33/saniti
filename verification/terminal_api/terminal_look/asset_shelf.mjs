/* EXEC-CRYPTO-PAGES T2: the asset shelf of the look checks' stand-in (serve.mjs), in terminal-api's own shapes
   (apps/terminal-api/README.md "The asset shelf"; the manifests of apps/asset-publisher): the reference lists `assets` and
   `asset_logos`, and POST /bundle for a code CLASS:CODE (kind `asset`, the manifest's `instrument` with its `market` and
   `benchmark`, a price pack, no broker, events or yield files, the asked timeframe's bars with utc_offset_seconds 0).

   The candles are MADE UP (a seeded walk: the same every run, no market data), so the checks of a coin's page run without an
   exported file and their pictures may be kept. A folder that holds real rows serves them instead, per asset:
   ax_<CLASS>_<CODE>.json (rows [date, o, h, l, c, v]) and aix_<CLASS>_<CODE>_<tf>.json (rows [t UTC seconds, o, h, l, c, v]);
   those stay out of Git as every exported row does. logos/<CODE>.svg in the folder is the asset's logo (the list `asset_logos`
   names it, GET /logo/CLASS:CODE serves it); without one the page shows its monogram.

   Two classes on purpose: nothing a page does for an asset may depend on the word "crypto" (EXEC.md, "Uji keberlakuan
   umum"). METAL has no benchmark, CRYPTO's is CRYPTO:BTC; CRYPTO:LINK shares its symbol with an IDX stock. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DAY = 86400, STEP = 300;
export const ASSET_END = Date.UTC(2026, 11, 25) / 1000;      // the candles end with 24 Dec 2026 (UTC)
const INTRADAY_DAYS = 120, DAILY_DAYS = 1095;
export const ASSET_TIMEFRAMES = { '5m':300, '15m':900, '30m':1800, '1h':3600, '4h':14400 };
const CALENDAR = { name:'24/7 UTC', timezone:'UTC', utc_offset_seconds:0, days_per_year:365, days_per_week:7 };
const CLASSES = { CRYPTO:{ name:'Crypto', benchmark:'CRYPTO:BTC' }, METAL:{ name:'Metals', benchmark:null } };
/* [class, code, the asset's own symbol, name, exchange, quote, last price, a day's move, rank, the decimals its exchange writes a price with] */
const ALL = [
  ['CRYPTO', 'BTC', 'BTC', 'Bitcoin', 'Binance', 'USDT', 88000, .022, 1, 2], ['CRYPTO', 'ETH', 'ETH', 'Ethereum', 'Binance', 'USDT', 3000, .03, 2, 2],
  ['CRYPTO', 'HYPE', 'HYPE', 'Hyperliquid', 'Binance', 'USDT', 26, .05, 13, 3],
  ['CRYPTO', 'XRP', 'XRP', 'XRP', 'Binance', 'USDT', 1.9, .04, 3, 4], ['CRYPTO', 'BNB', 'BNB', 'BNB', 'Binance', 'USDT', 840, .025, 4, 2],
  ['CRYPTO', 'SOL', 'SOL', 'Solana', 'Binance', 'USDT', 125, .04, 5, 2], ['CRYPTO', 'DOGE', 'DOGE', 'Dogecoin', 'Binance', 'USDT', .13, .05, 6, 5],
  ['CRYPTO', 'TRX', 'TRX', 'TRON', 'Binance', 'USDT', .28, .02, 7, 4], ['CRYPTO', 'ADA', 'ADA', 'Cardano', 'Binance', 'USDT', .37, .045, 8, 4],
  ['CRYPTO', 'LINK', 'LINK', 'Chainlink', 'Binance', 'USDT', 12.4, .045, 9, 3], ['CRYPTO', 'AVAX', 'AVAX', 'Avalanche', 'Bybit', 'USDT', 12.1, .05, 10, 3],
  ['CRYPTO', 'PEPE', 'PEPE', 'Pepe', 'Binance', 'USDT', .0000041, .07, 11, 8], ['CRYPTO', 'CMC90001', '币', 'A coin whose symbol is not a code', 'Gate', 'USDT', .0421, .06, 12, 5],
  ['METAL', 'XAU', 'XAU', 'Gold', 'OANDA', 'USD', 4480, .009, 1, 2]
].map(([cls, code, symbol, name, venue, quote, last, move, rank, decimals]) => ({ ticker:`${cls}:${code}`, cls, code, symbol, name, venue, quote, last, move, rank, decimals, pair:`${symbol === '币' ? 'BIANRENSHENG' : symbol}${quote}` }));

/* mulberry32: the same numbers for the same seed, on every machine */
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const seedOf = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
const gauss = r => { let u = 0; for (let k = 0; k < 6; k++) u += r(); return (u - 3) / Math.SQRT1_2 };     // six uniforms: about a standard normal
const sig = (v, n = 6) => Number(v.toPrecision(n));
/* a price on the asset's tick: the decimals its exchange writes it with, as the published ones have */
const onTick = decimals => v => Number(v.toFixed(decimals));

function madeUp(a) {
  const r = rng(seedOf(a.ticker)), n = INTRADAY_DAYS * DAY / STEP, step = a.move / Math.sqrt(DAY / STEP), px = onTick(a.decimals);
  const busy = Array.from({ length:INTRADAY_DAYS }, () => .4 + r() * 1.6);       // how busy each day is: a day's volume is not every other day's
  /* backwards from the last price, so every asset ends where its row says */
  const closes = new Float64Array(n + 1); closes[n] = a.last;
  for (let k = n; k > 0; k--) closes[k - 1] = px(closes[k] / Math.exp(gauss(r) * step)) || closes[k];
  const start = ASSET_END - n * STEP, five = [];
  for (let k = 0; k < n; k++) { const o = closes[k], c = closes[k + 1], w = Math.abs(gauss(r)) * step * .6;
    five.push([start + k * STEP, o, px(Math.max(o, c) * (1 + w)), px(Math.min(o, c) * (1 - w)) || Math.min(o, c), c, sig((.4 + r() * 1.6) * busy[Math.floor(k * STEP / DAY)] * 2e6 / a.last / 288, 5)]) }
  const fold = seconds => { const out = [];
    for (const b of five) { const t = b[0] - b[0] % seconds, last = out.at(-1);
      if (last && last[0] === t) { last[2] = Math.max(last[2], b[2]); last[3] = Math.min(last[3], b[3]); last[4] = b[4]; last[5] = sig(last[5] + b[5], 6) }
      else out.push([t, b[1], b[2], b[3], b[4], b[5]]) }
    return out };
  const bars = { '5m':five }; for (const [tf, s] of Object.entries(ASSET_TIMEFRAMES)) if (tf !== '5m') bars[tf] = fold(s);
  const day = t => new Date(t * 1000).toISOString().slice(0, 10);
  const recent = fold(DAY).map(b => [day(b[0]), ...b.slice(1)]), older = [];
  let c = recent[0][1];
  for (let k = 1; k <= DAILY_DAYS - INTRADAY_DAYS; k++) { const o = px(c / Math.exp(gauss(r) * a.move)) || c, w = Math.abs(gauss(r)) * a.move * .5;
    older.push([day(start - k * DAY), o, px(Math.max(o, c) * (1 + w)), px(Math.min(o, c) * (1 - w)) || Math.min(o, c), c, sig((.4 + r() * 1.6) * 2e6 / a.last, 5)]); c = o }
  return { daily:[...older.reverse(), ...recent], bars };
}

export function assetShelf(DATA, { sha, gz, columnar }) {
  /* LOOK_ASSET_CLASS=CRYPTO: the assets of that class alone (a picture beside a mock-up that showed one class) */
  const LIST = process.env.LOOK_ASSET_CLASS ? ALL.filter(a => a.cls === process.env.LOOK_ASSET_CLASS) : ALL;
  const made = new Map();
  const real = n => DATA && existsSync(join(DATA, n)) ? JSON.parse(readFileSync(join(DATA, n), 'utf8')).rows : null;
  const candles = a => { if (!made.has(a.ticker)) made.set(a.ticker, madeUp(a)); return made.get(a.ticker) };
  const daily = a => real(`ax_${a.cls}_${a.code}.json`) || candles(a).daily;
  const PUBLISHED = 10_000;                                  // the newest bars of a timeframe a chart opens with (apps/asset-publisher PART_BARS)
  const bars = (a, tf) => real(`aix_${a.cls}_${a.code}_${tf}.json`) || (candles(a).bars[tf] = candles(a).bars[tf].slice(-PUBLISHED));
  const of = ticker => LIST.find(a => a.ticker === ticker);
  const instrument = a => { const b = of(CLASSES[a.cls].benchmark);
    return { asset_class:a.cls, symbol:a.symbol, name:a.name, categories:[], calendar:CALENDAR.name, venue:a.venue, venue_code:a.venue.toUpperCase(), pair:a.pair, quote:a.quote, price_decimals:a.decimals, rank:a.rank,
      pairs:[{ venue:a.venue.toUpperCase(), name:a.venue, symbol:a.pair, quote:a.quote, role:'primary', from:null, to:null }],
      units:{ price:`${a.quote} per ${a.symbol}`, volume:a.symbol },
      market:{ name:CLASSES[a.cls].name, timezone:CALENDAR.timezone, utc_offset_seconds:CALENDAR.utc_offset_seconds, days_per_year:CALENDAR.days_per_year, days_per_week:CALENDAR.days_per_week },
      benchmark:b && b !== a ? { ticker:b.ticker, symbol:b.symbol, name:b.name, pair:b.pair } : null } };
  /* LOOK_ASSETS = n: n made-up rows more in the asset list (rows only: their /bundle answers 404), for a search of the real size */
  const MORE = Array.from({ length:+process.env.LOOK_ASSETS || 0 }, (_, k) => ({ ticker:`CRYPTO:Q${String(k).padStart(4, '0')}`, cls:'CRYPTO', symbol:`Q${String(k).padStart(4, '0')}`,
    name:`Made Up Coin ${k + 1}`, venue:k % 3 ? 'Binance' : 'Bybit', pair:`Q${String(k).padStart(4, '0')}USDT`, quote:'USDT', rank:100 + k, decimals:4 }));
  const rows = [...LIST, ...MORE].sort((x, y) => x.rank - y.rank || (x.ticker < y.ticker ? -1 : 1)).map(a => [a.ticker, a.name, a.cls.toLowerCase(), CLASSES[a.cls].name, a.symbol, a.venue, a.pair, a.quote,
    CALENDAR.name, [], a.rank, '2024-01-01', '2026-12-24', Object.keys(ASSET_TIMEFRAMES), a.decimals]);
  const COLUMNS = ['ticker', 'name', 'type', 'market', 'symbol', 'venue', 'pair', 'quote', 'calendar', 'categories', 'rank', 'first', 'last', 'timeframes', 'price_decimals'];
  const logoFile = a => DATA && existsSync(join(DATA, 'logos', `${a.code}.svg`)) ? readFileSync(join(DATA, 'logos', `${a.code}.svg`)) : null;
  const logos = LIST.map(a => [a.ticker, logoFile(a)]).filter(([, b]) => b);
  const refs = { assets:gz({ schema_version:1, dataset:'reference', name:'assets', columns:COLUMNS, ...columnar(rows, COLUMNS) }),
    asset_logos:gz({ schema_version:1, dataset:'reference', name:'logos', columns:['ticker', 'sha256'], ticker:logos.map(l => l[0]), sha256:logos.map(l => sha(l[1])) }) };
  /** POST /bundle for an asset, or null for a code the shelf does not hold */
  function bundle(ticker, datasets, timeframe, files, origin) {
    const a = of(ticker); if (!a) return null;
    const out = {}, put = (key, body) => { files.set(key, body); return { url:origin + key, sha256:sha(body), bytes:body.length } };
    const iso = t => new Date(t * 1000).toISOString().slice(0, 19) + 'Z';
    for (const d of datasets) {
      if (d !== 'price') { out[d] = { data_through:null, first_year:null, files:[] }; continue }
      const r = daily(a), body = gz({ schema_version:1, dataset:'price-pack', ticker, columns:['d', 'o', 'h', 'l', 'c', 'v'], ...columnar(r, ['d', 'o', 'h', 'l', 'c', 'v']) });
      out[d] = { data_through:r.at(-1)[0], first_year:+r[0][0].slice(0, 4), files:[{ year:null, pack:'price', ...put(`/bucket/assets/price/${a.cls}/${a.code}`, body), rows:r.length }] };
    }
    const timeframes = Object.fromEntries(Object.entries(ASSET_TIMEFRAMES).map(([tf, s]) => { const r = bars(a, tf);
      return [tf, { first:iso(r[0][0]), last:iso(r.at(-1)[0]), rows:r.length, bars_per_year:CALENDAR.days_per_year * DAY / s }] }));
    if (timeframe) {
      const r = timeframes[timeframe] ? bars(a, timeframe) : null;
      out.intraday = { timeframe, files:!r ? [] : [{ year:null, part:'current', rows:r.length,
        ...put(`/bucket/assets/intraday/${a.cls}/${a.code}/${timeframe}`, gz({ schema_version:1, dataset:'intraday', ticker, timeframe, columns:['t', 'o', 'h', 'l', 'c', 'v'], ...columnar(r, ['t', 'o', 'h', 'l', 'c', 'v']) })) }],
        ...(r ? timeframes[timeframe] : { first:null, last:null, rows:null, bars_per_year:null }), timezone:CALENDAR.timezone, utc_offset_seconds:CALENDAR.utc_offset_seconds, period:null, current:null };
    }
    return { ticker, window:null, generated_at:null, expires_in_seconds:120, encoding:'gzip json', datasets:out, timeframes, kind:'asset', instrument:instrument(a) };
  }
  /** an asset's stored rows as a chart reads them: the days ('D': [date, o, h, l, c, v]) or a timeframe's bars ([t, o, h, l, c, v]) */
  const rowsOf = (t, tf) => tf === 'D' ? daily(of(t)) : bars(of(t), tf);
  return { refs, bundle, rows:rowsOf, has:t => !!of(t), list:LIST, logo:t => { const a = of(t); return a ? logoFile(a) : null } };
}
