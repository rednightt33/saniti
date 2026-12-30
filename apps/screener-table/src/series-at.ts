/* The series a condition reads, by the name the screen gives it (series.json): one place, for the builder of the table (build.ts), the charts (panes.ts) and a setting asked for by its number (exact.ts, screen.ts). It reads a file and no more: screen.ts stands
   where the formulas do not (the invented service behind the Screener page's tests, ERRORS M1710), so nothing here may bring them in. */
import fs from 'node:fs';
import path from 'node:path';
import type { SeriesDef } from './calc.ts';
import type { Cond } from './screen.ts';

export const readSeries = (): { day: Record<string, string>; same: Record<string, string>; series: SeriesDef[] } => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'series.json'), 'utf8'));
let defs: Map<string, SeriesDef> | null = null;
export const defOf = (k: string): SeriesDef | undefined => (defs ??= new Map(readSeries().series.map(s => [s.key, s]))).get(k);
export const seriesAt = (c: Pick<Cond, 'i' | 'f' | 'p' | 'two' | 'pick'>, S: { baseKey(c: Cond): string }): SeriesDef | undefined => defOf(S.baseKey({ ...c, x: undefined, as: undefined } as Cond));
