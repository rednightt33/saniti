/* The day in Jakarta. "Minggu lalu" is the week before the one a person is in, not before that of the newest prices: on a Monday morning, with prices to Friday, it was told a week too early (ERRORS M1636). */
/** moved by the tests alone */
export const clock = { now: (): number => Date.now() };
export const today = (): string => new Date(clock.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** the day a person asks on, never before the newest day of the data */
export const askedOn = (newest: string): string => { const t = today(); return t > newest ? t : newest };
