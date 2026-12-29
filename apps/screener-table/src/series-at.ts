/* The series a condition reads, by the name the screen gives it (series.json): one place, for the charts (panes.ts) and for a setting asked for by its number (exact.ts, screen.ts). */
import { readSeries } from './build.ts';
import type { SeriesDef } from './calc.ts';
import type { Cond } from './screen.ts';

let defs: Map<string, SeriesDef> | null = null;
export const defOf = (k: string): SeriesDef | undefined => (defs ??= new Map(readSeries().series.map(s => [s.key, s]))).get(k);
export const seriesAt = (c: Pick<Cond, 'i' | 'f' | 'p' | 'two' | 'pick'>, S: { baseKey(c: Cond): string }): SeriesDef | undefined => defOf(S.baseKey({ ...c, x: undefined } as Cond));
