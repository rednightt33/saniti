/* The published rows of a perpetual contract, kept small while nobody reads them (room.ts, apps/alert-worker/src/coins.ts). */
/** the contract's rows are kept as columns of numbers (NaN: none) and laid out as rows only while they are read: as rows they took two thirds of all that is kept */
export interface Packed { doc: any; cols: [string, Float64Array][] }
export const pack = (d: any): Packed => { const names = (d.columns as string[]).filter(k => k === 't' || d[k].some((v: unknown) => typeof v === 'number')); return { doc: { ...Object.fromEntries(Object.entries(d).filter(([k]) => !d.columns.includes(k))) }, cols: names.map(k => [k, Float64Array.from(d[k], (v: any) => typeof v === 'number' ? v : NaN)]) } };
export const unpack = (p: Packed): any => ({ ...p.doc, ...Object.fromEntries(p.cols.map(([k, v]) => [k, Array.from(v, x => Number.isNaN(x) ? null : x)])) });
