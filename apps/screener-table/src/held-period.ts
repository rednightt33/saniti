/** the period of the Broker P&L page nearest to a stretch as it is written: "3 months", "20 days", "This year". Nothing that can be read is the page's own three months */
export function heldPeriod(word: string): string {
  if (/year|tahun|ytd/i.test(word)) return 'ytd'; const n = /^\s*(\d+)\s*(\w*)/.exec(word), days = n ? Number(n[1]) * (/^(?:month|bulan|m$)/i.test(n[2]) ? 21 : /^(?:week|minggu)/i.test(n[2]) ? 5 : 1) : 0; return !days ? '3m' : days <= 30 ? '1m' : days <= 80 ? '3m' : days <= 150 ? '6m' : 'ytd';
}
