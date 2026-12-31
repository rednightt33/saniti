/* The day in Jakarta. "Minggu lalu" is the week before the one a person is in, not before that of the newest prices: on a Monday morning, with prices to Friday, it was told a week too early (ERRORS M1636). */
/** moved by the tests alone */
export const clock = { now: (): number => Date.now() };
export const today = (): string => new Date(clock.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** the day a person asks on, never before the newest day of the data */
export const askedOn = (newest: string): string => { const t = today(); return t > newest ? t : newest };
/** the week, or the month, before the one a day is in, and the first day of that one (`next`) */
export const lastOf = (now: string, every: 'week' | 'month'): { from: string; to: string; next: string } => { const t = Date.parse(now), D = 864e5, day = (x: number) => new Date(x).toISOString().slice(0, 10); if (every === 'week') { const mon = t - ((new Date(t).getUTCDay() + 6) % 7) * D; return { from: day(mon - 7 * D), to: day(mon - 3 * D), next: day(mon) } } const first = Date.parse(`${now.slice(0, 7)}-01`); return { from: `${day(first - D).slice(0, 7)}-01`, to: day(first - D), next: day(first) } };
