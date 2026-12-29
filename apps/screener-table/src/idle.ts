/* A stock that has stopped trading says so before its figures: levels, readings and topics of a stock last traded in June 2023 were told as today's (ERRORS M1623; found on 29 December 2026, 29 stocks). One sentence for every answer
   about one stock, and the days it names carry their year where that is not the year of the data. */
const MON = [['Jan', 'Jan'], ['Feb', 'Feb'], ['Mar', 'Mar'], ['Apr', 'Apr'], ['May', 'Mei'], ['Jun', 'Jun'], ['Jul', 'Jul'], ['Aug', 'Agu'], ['Sep', 'Sep'], ['Oct', 'Okt'], ['Nov', 'Nov'], ['Dec', 'Des']];
/** "23 Dec", with its year where `now` is of another */
export const dayT = (d: string, id = false, now = ''): string => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1][+id]}${now && d.slice(0, 4) !== now.slice(0, 4) ? ` ${d.slice(0, 4)}` : ''}`;
/** `day`: when it last traded; `now`: the day of the data */
export const stopped = (t: string, day: string | null | undefined, now: string | null | undefined, id: boolean): string => !day || !now || day.slice(0, 10) >= now ? '' : id ? `<b>${t} terakhir diperdagangkan ${dayT(day, true, now)}</b>, jadi angkanya dari hari itu, bukan sekarang. ` : `<b>${t} last traded on ${dayT(day, false, now)}</b>, so its figures are of that day, not of now. `;
