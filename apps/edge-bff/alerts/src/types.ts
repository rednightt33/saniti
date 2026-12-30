/* EXEC-TERMINAL-ALERTS A8: the shapes of /api/v1/alerts (apps/edge-bff/alerts/CONTRACT.md section 5; the Terminal's
   data/alertsApi.ts holds the same). */
export type Trigger = 'once' | 'bar' | 'bar_close' | 'minute';
export type Status = 'active' | 'paused' | 'triggered' | 'expired';
export interface Notify { toast: boolean; browser: boolean; email: boolean; telegram?: boolean; sound: null | 'chime' | 'bell' | 'pop'; schedule?: Schedule }
export interface Alert {
  alert_id: string; name: string; message: string; ticker: string; timeframe: string; conditions: Record<string, any>[];
  trigger: Trigger; expires_at: string | null; notify: Notify; status: Status; revision: number;
  created_at: string; updated_at: string; last_fired_at: string | null;
  not_checked?: { why: string; since: string; message?: string };      // an active alert that is not being checked now (ERRORS M1767)
  drawing_kinds?: Record<string, string>;   // the kind of each drawing it reads, by "<set_id>/<drawing_id>" (UD343)
}
export interface AlertEvent {
  event_id: number; alert_id: string; alert_name: string; ticker: string; timeframe: string; fired_at: string;
  bar_time: string | null; data_date: string | null; late: boolean; message: string; sent: Record<string, string>; read_at: string | null; deliver_at?: string | null;
  data_words: string;                    // the data the firing read, worded by edge-bff (ERRORS M847)
  values?: { pair?: string } | null;     // what it read; a coin's pair, the name its chart has
}
export interface Limits { alerts: number; line_alerts?: number; emails_day: number | null; conditions: number; plan_limited?: boolean }
export interface Schedule { mode: '24/7' | 'market_hours' | 'custom'; days?: number[]; from?: string; to?: string }
export interface Settings { notify?: Notify; schedule?: Schedule; panel?: string | null }
