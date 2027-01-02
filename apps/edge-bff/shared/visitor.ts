/* EXEC-VISITOR-LIVE (the user 2027-01-02): what a page asks when a visitor or the Free plan has it (static/edge-visitor.js stands before the page's script then; an account of the paid plan never has it, and every use of this is undefined there).
   `hooks`: what the page's own addition (static/edge-visitor-<tab>.js) and the page tell each other. */
export interface VisitorHooks {
  /** the Watchlist: its lists read again and drawn; what its window Add stocks suggests */ relist?: () => Promise<void>; suggest?: string[];
  /** the Leaderboard: the range a window's chart shows now, and the one it opened on (its red one) */ range?: () => string | null; red?: string | null;
  /** the Terminal: the exchange's brokers [code, name] for its lists to choose from; the rows of its data bear other codes (apps/terminal-api/app/closed.py) */ brokers?: [string, string][];
  /** the Leaderboard: the stock a scatter marks; absent, the page's own */ mark?: (id: string, sid: string, sel: string | null) => string | null;
}
export interface Visitor { who: 'guest' | 'free'; logo(ticker: string): string; logos: Record<string, string>; hooks: VisitorHooks }
export const visitor = (): Visitor | undefined => (globalThis as { EdgeVisitor?: Visitor }).EdgeVisitor;
