/* What the ai-trader-engine says through edge-bff (apps/ai-gateway/app/engine/state.py; app/ai_trader.py). Times are UTC seconds; every figure is the engine's, every reason the AI's own words. */
import type { Nn, Side } from './types.ts';
export interface AiTrade { trade_id: number; decision_id: number; ticker: string; side: Side; status: 'entering' | 'open' | 'closed'; tested: boolean; risk_pct: number; entry: Nn; quantity: Nn; risk_usd: Nn; leverage: Nn; stop: number; first_stop: number; target: Nn; price: Nn; exit: Nn;
  ended_by: 'stop' | 'target' | 'ai' | 'gap' | null; result_usd: Nn; result_r: Nn; strategy: string | null; created_at: number; entry_at: Nn; ended_at: Nn; closing: boolean }
export interface AiDecision { decision_id: number; action: 'open' | 'close' | 'adjust' | 'wait'; ticker: string | null; side: Side | null; price: Nn; stop: Nn; target: Nn; risk_pct: Nn; reasons: string; next_check_minutes: Nn; done: boolean | null; words: string | null; woke: string[] | null; session_url: string | null; at: number; strategy: string | null; wake: string[] }
export interface AiWait { words: string; ticker: string; timeframe: string; op: string; level: number; value: Nn; met: boolean }
export interface AiRecord { trades: number; won: number; average_r: Nn; profit_factor: Nn }
export interface AiStrategy { name: string; version: number; status: 'active' | 'retired'; rules: string; reason: string; experiments: number[]; at: number }
export interface AiTest { experiment_id: number; hypothesis: string; tickers: string[]; timeframe: string; verdict: 'supported' | 'rejected' | 'unclear' | null; trades: Nn; win_rate_pct: Nn; average_net_pct: Nn; note: string | null; at: number }
export interface AiOne { trader: string; paused: boolean; connected: boolean; read_at: Nn; trouble: string | null; hold_until: Nn; limits: { start_balance: number; risk_pct: number; max_open: number; day_loss_pct: number; max_leverage: number; calls_per_hour: number; rest_minutes: number; must_be_tested: boolean };
  calls: { hour: number; day: number; last: Nn; thinking: boolean }; next_check: Nn; balance: number; value: number; today_usd: number; record: AiRecord; record_tested: AiRecord; record_untested: AiRecord; points: [number, number, Nn][];
  open: AiTrade[]; closed: AiTrade[]; waiting: AiWait[]; decisions: AiDecision[]; strategies: AiStrategy[]; experiments: AiTest[] }
export interface AiState { now: number; coins: { ticker: string; price: number; change: Nn }[]; coins_at: number; traders: AiOne[] }
export interface AiApi { ai(): Promise<AiState>; aiPause(trader: string, paused: boolean): Promise<{ trader: string; paused: boolean }> }
