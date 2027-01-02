/** what is asked of one stock's flow (recap.ts): all of it, who is buying, what they paid, whether they still hold. The model names one, as a part of an answer about one stock */
export const LEADS = ['flow', 'buyers', 'paid', 'holding'] as const;
export type Lead = (typeof LEADS)[number];
