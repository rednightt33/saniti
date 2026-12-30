/* small words the tables share */
export { dayT } from './idle.ts';
export const B = (t: string) => `<b>${t}</b>`, and = (xs: string[], id: boolean) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${id ? 'dan' : 'and'} ${xs.at(-1)}`;
