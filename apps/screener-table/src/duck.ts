/* The same figures as a DuckDB file, for the AI to read with SQL (README.md "For the AI"); the Screener never opens it.
   A figure that does not exist is NULL: DuckDB takes NaN as larger than every number. */
import fs from 'node:fs';
import path from 'node:path';
import { DuckDBDataChunk, DuckDBInstance, FLOAT, INTEGER, SMALLINT, type DuckDBConnection, type DuckDBType } from '@duckdb/node-api';
import { readCatalog, readSeries, type RadarDay } from './build.ts';
import { KEEP } from './calc.ts';
import { DAY, NOBODY, atTf, seriesKey, unitOf } from './keys.ts';
import { Table } from './table.ts';

export const duckName = (id: string): string => `screener-${id}.duckdb`;
const GUIDE = [
  ['what', 'Every indicator figure of the Screener for every listed Indonesian stock, one publication. Read-only; made again after each publication.'],
  ['how', 'Find the series in `series` (indicator, filter, settings, broker), then join `numbers`, `lines` or `signals` by series_id and `stocks` by stock_id.'],
  ['numbers', `d0 is the newest day, d1 the day before it, to d${KEEP - 1}. NULL: no figure (too little history or no data). Change over 5 days: d0 - d5.`],
  ['lines', 'gap: how far the first side is above (positive) or below (negative) the second, today; side: 1 above, 2 below, 3 both (a band read on the day before for "above"), 0 neither. last_above and last_below: trading days ago it last stood there, NULL if not within 20 days. crossed_above and crossed_below: trading days ago of the last crossing within 20 days (0 = today), NULL: none.'],
  ['signals', 'on_ago: trading days ago the state was last true (0 = true today); event_ago: trading days ago the event last happened; within 20 days, NULL: not seen.'],
  ['timeframe', "series.timeframe is 'daily' for the day's candles, else 4h, 1h or 15m: then d0 is the newest candle of that length, d1 the one before it, and every 'day' of a setting, a description or an *_ago column is one such candle. A key of one ends in ^4h, ^1h or ^15m."],
  ['one broker', "A series of one broker has a row only for the stocks it traded in the window. For the others take the same series with broker 'nobody': its figure there, often 0."],
  ['radar', 'The Radar\'s lists for its newest result days (up to 20): the stocks a list found (near_miss false, days_in_a_row: how many result days in a row it has been found, 1 the first) and the near misses (one condition short). For what the Radar shows now, take the newest result_day, near_miss = false and liquid_only = false.'],
  ['example', "SELECT s.ticker, n.d0 FROM numbers n JOIN series x USING (series_id) JOIN stocks s USING (stock_id) WHERE x.key = 'I13.n1:2' AND n.d0 < 30 ORDER BY n.d0;"],
] as const;
export async function writeDuck(dir: string, id: string): Promise<Record<string, unknown> | null> {
  const out = path.join(dir, 'ai'), file = path.join(out, duckName(id)), tmp = `${file}.tmp`; if (fs.existsSync(file)) return null; fs.mkdirSync(out, { recursive: true }); for (const f of fs.readdirSync(out)) if (f.includes('.tmp')) fs.rmSync(path.join(out, f), { force: true });
  const t0 = performance.now(), T = new Table(path.join(dir, 'tables', id)), M = T.file.meta, db = await DuckDBInstance.create(tmp, { threads: '2', memory_limit: '512MB' }), c = await db.connect();
  try {
    await c.run(`CREATE TABLE guide(topic TEXT, text TEXT); CREATE TABLE dates(what TEXT, value TEXT);
      CREATE TABLE stocks(stock_id SMALLINT, ticker TEXT, name TEXT, sector TEXT, industry TEXT, last_close DOUBLE, change_1d_pct DOUBLE, avg_value_20d_idr DOUBLE, market_cap_idr DOUBLE, history_days INTEGER, last_bar DATE, stale BOOLEAN, price_break BOOLEAN, indices TEXT[], stock_groups TEXT[]);
      CREATE TABLE brokers(code TEXT, name TEXT, class TEXT); CREATE TABLE radar(result_day DATE, list TEXT, level TEXT, liquid_only BOOLEAN, stock_id SMALLINT, near_miss BOOLEAN, days_in_a_row INTEGER);
      CREATE TABLE series(series_id INTEGER, key TEXT, kind TEXT, indicator_id TEXT, indicator TEXT, "group" TEXT, filter TEXT, first_side TEXT, second_side TEXT, unit TEXT, settings TEXT, timeframe TEXT, broker TEXT, description TEXT);
      CREATE TABLE numbers(series_id INTEGER, stock_id SMALLINT, ${Array.from({ length: KEEP }, (_, d) => `d${d} FLOAT`).join(', ')});
      CREATE TABLE lines(series_id INTEGER, stock_id SMALLINT, gap FLOAT, side FLOAT, crossed_above FLOAT, crossed_below FLOAT, last_above FLOAT, last_below FLOAT); CREATE TABLE signals(series_id INTEGER, stock_id SMALLINT, on_ago FLOAT, event_ago FLOAT)`);
    const json = async (table: string, rows: unknown[], cols: string) => { if (!rows.length) return; const f = `${tmp}.${table}.json`; fs.writeFileSync(f, JSON.stringify(rows)); try { await c.run(`INSERT INTO "${table}" SELECT ${cols} FROM read_json('${f.replace(/'/g, "''")}', maximum_object_size = 100000000, format = 'array', columns = {${Object.entries(typesOf(rows)).map(([k, t]) => `"${k}": '${t}'`).join(', ')}})`) } finally { fs.rmSync(f, { force: true }) } };
    await json('guide', GUIDE.map(([a, b]) => ({ a, b })), 'a, b');
    await json('dates', [['prices', M.price], ['broker_data', M.broker], ['broker_data_from', M.broker_first], ['trade_flow', M.trade], ['radar', M.radar?.date], ...Object.entries(M.frames ?? {}).map(([tf, f]: any) => [`prices_${tf}`, f.through]), ['published_at', M.published_at], ['made_at', T.file.made_at]].map(([a, b]) => ({ a, b: b ?? null })), 'a, b');
    await json('stocks', M.rows.map((r: any, i: number) => ({ i, t: r.ticker, n: r.name, s: r.sector, u: r.industry, l: r.last, g: r.chg_1d_pct, v: r.adv20_idr, c: r.cap ?? null, b: r.bars, e: r.last_bar, x: !!r.stale, k: r.remarks.some((y: any) => y.code === 'PRICE_BREAK'), q: r.indices ?? [], w: r.groups ?? [] })), 'i, t, n, s, u, l, g, v, c, b, e::DATE, x, k, q, w');
    await json('brokers', M.brokers.map((b: any) => ({ a: b.code, b: b.name, c: b.cls })), 'a, b, c');
    if (M.radar) await json('radar', (M.radar.days as RadarDay[]).flatMap(b => Object.entries(b.at).flatMap(([l, x]) => Object.entries(x).flatMap(([v, y]) => Object.entries(y).flatMap(([g, z]) => [...z.hit.map((i, k) => ({ d: b.date, l, v, g: g === 'liquid', i, n: false, r: z.run[k] as number | null })), ...z.near.map(i => ({ d: b.date, l, v, g: g === 'liquid', i, n: true, r: null }))])))), 'd::DATE, l, v, g, i, n, r');
    // a series by its key, for every setting of the catalog; one that names another's figures (`same`) is listed under its own name too
    const { indicators } = readCatalog(), { same } = readSeries(), name = new Map<string, any>(), number = new Map<string, number>(), list: any[] = [];
    for (const i of indicators) for (const f of i.f) for (const p of i.p.reduce((xs: Record<string, number>[], q) => xs.flatMap(x => q.o.map((_, n) => ({ ...x, [q.k]: n }))), [{}])) for (const two of f.two ? i.p[0].o.map((_, n) => n) : [undefined]) for (const pick of f.pick ? f.pick.map(x => x.v) : [undefined]) {
      const u = unitOf(i, f, p) || null; name.set(seriesKey(i, { f: f.k, p, two, pick }), { kind: f.kind, i: i.id, n: i.n, g: i.g, l: f.l, a: f.a ?? null, b: f.two ? `${i.n}, ${i.p[0].l.toLowerCase()} ${i.p[0].o[two!].t}` : f.b ?? null, u: f.kind === 'number' && u ? u.replace(/^Rp [BTM]$/, 'Rp') : null, s: [...i.p.map(q => `${q.l}: ${q.o[p[q.k]].t}`), ...(pick ? [`${f.l}: ${f.pick!.find(x => x.v === pick)!.t}`] : [])].join('; '), d: i.desc }) }
    const alias = new Map<string, string[]>(); for (const [k, v] of Object.entries(same)) alias.set(v, [...(alias.get(v) ?? []), k]); let id0 = 0;
    for (const key of T.keys()) { const [full, code] = key.split('@'), [k, tf = DAY] = full.split('^'), br = code === NOBODY ? 'nobody' : code; number.set(key, ++id0); for (const q of [k, ...(alias.get(k) ?? [])]) { const x = name.get(q); if (x) list.push({ id: id0, key: br ? `${q}@${br}` : atTf(q, tf), ...x, tf, br: br ?? null }) } }
    await json('series', list, "id, key, kind, i, n, g, l, a, b, u, s, tf, br, d");
    let rows = 0; for (const [table, w] of [['numbers', KEEP], ['lines', 6], ['signals', 2]] as const) rows += await fill(c, table, w, T, number);
    await c.run('CHECKPOINT'); const n = Number((await (await c.runAndReadAll('SELECT (SELECT count(*) FROM numbers) + (SELECT count(*) FROM lines) + (SELECT count(*) FROM signals)')).getRowsJson())[0][0]); if (n !== rows) throw new Error(`the DuckDB file holds ${n} rows of ${rows}`);
    c.closeSync(); db.closeSync(); fs.renameSync(tmp, file); for (const f of fs.readdirSync(out)) if (f !== duckName(id)) fs.rmSync(path.join(out, f), { force: true });
    return { file: duckName(id), mb: Math.round(fs.statSync(file).size / 1e6), series: list.length, rows, seconds: Math.round((performance.now() - t0) / 100) / 10 };
  } catch (e) { try { c.closeSync(); db.closeSync() } catch { /* closed */ } fs.rmSync(tmp, { force: true }); fs.rmSync(`${tmp}.wal`, { force: true }); throw e } finally { T.close() }
}
/** the columns of a list of rows, by the first value that is there */
function typesOf(rows: any[]): Record<string, string> { return Object.fromEntries(Object.keys(rows[0]).map(k => { const v = rows.map(r => r[k]).find(x => x !== null && x !== undefined); return [k, Array.isArray(v) ? 'VARCHAR[]' : typeof v === 'number' ? 'DOUBLE' : typeof v === 'boolean' ? 'BOOLEAN' : 'VARCHAR'] })) }
/** the series of `width` days (numbers 21, lines 6, signals 2) and the stock's own figures of one day, a chunk of rows at a time; -1 (not seen) is NULL */
async function fill(c: DuckDBConnection, table: string, width: number, T: Table, number: Map<string, number>): Promise<number> {
  const size = 2048, types: DuckDBType[] = [INTEGER, SMALLINT, ...Array<DuckDBType>(width).fill(FLOAT)], app = await c.createAppender(table), chunk = DuckDBDataChunk.create(types); let cols: (number | null)[][] = types.map(() => []), rows = 0;
  const flush = () => { const n = cols[0].length; if (!n) return; chunk.reset(); chunk.rowCount = n; cols.forEach((x, k) => chunk.setColumnValues(k, x)); app.appendDataChunk(chunk); rows += n; cols = types.map(() => []) };
  for (const [key, id] of number) { const w = T.width(key); if (w !== width && !(width === KEEP && w === 1)) continue; const b = T.read(key, w)!;
    for (let i = 0; i < b.n; i++) { cols[0].push(id); cols[1].push(b.t[i]); for (let d = 0; d < width; d++) { const x = d < b.days ? b.v[d * b.n + i] : NaN; cols[2 + d].push(x !== x || (width < KEEP && x < 0 && (width === 2 || d > 1)) ? null : x) } if (cols[0].length === size) flush() } }
  flush(); app.closeSync(); return rows;
}
