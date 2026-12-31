/* The series a condition reads, by the name the screen gives it (series.json): one place, for the builder of the table (build.ts), the charts (panes.ts) and a setting asked for by its number (exact.ts, screen.ts). It reads a file and no more: screen.ts stands
   where the formulas do not (the invented service behind the Screener page's tests, ERRORS M1710), so nothing here may bring them in. */
import fs from 'node:fs';
import path from 'node:path';
import type { SeriesDef } from './calc.ts';
import { ownDefs } from './own.ts';
import type { Cond } from './screen.ts';

export const readSeries = (): { day: Record<string, string>; same: Record<string, string>; series: SeriesDef[] } => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'series.json'), 'utf8'));
let every: ReturnType<typeof readSeries> | null = null;
/** those and the Terminal's own indicators of a share (own.ts), which are written in the catalog alone */
export const allSeries = (): ReturnType<typeof readSeries> => { if (!every) { const a = readSeries(), b = ownDefs(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../catalog.json'), 'utf8'))); every = { day: { ...a.day, ...b.day }, same: { ...a.same, ...b.same }, series: [...a.series, ...b.series] } } return every };
let defs: Map<string, SeriesDef> | null = null;
export const defOf = (k: string): SeriesDef | undefined => (defs ??= new Map(allSeries().series.map(s => [s.key, s]))).get(k);
export const seriesAt = (c: Pick<Cond, 'i' | 'f' | 'p' | 'two' | 'pick'>, S: { baseKey(c: Cond): string }): SeriesDef | undefined => defOf(S.baseKey({ ...c, x: undefined, as: undefined } as Cond));
