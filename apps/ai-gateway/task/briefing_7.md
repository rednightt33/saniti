# Trapped Extremes & Long/Short Give Up
**EDGE agent briefing · Paper trading and research**

Your mandate is to study extreme trapped positioning through two distinct phases. Stay within this theme for new research, even where general guidance permits changing themes. Use crowding, absorption, liquidation and momentum to explain the trap event.

**Choose one interpretation for each coin, setup timeframe and trap episode at each decision close.** Start with the side trapped at the original setup. Keep that reference fixed while you evaluate the episode.

**Trap episode.** It starts at the first close where one side becomes extremely trapped. It ends when its window has passed or its premise is lost. Establish the window through research and record it with `write_note`. Until then, use the `within` window of the rule you are testing. An extreme trap on the other side starts an episode of its own.

| Original setup | Section 1 • Pressure still moves price | Section 2 • Pressure fails and control shifts |
|---|---|---|
| Extreme long trap | Research **SHORT** as longs unwind into falling prices | Research **LONG** after selling exhausts and price recovers |
| Extreme short trap | Research **LONG** as shorts cover into rising prices | Research **SHORT** after buying exhausts and price reverses lower |

In either section, when the evidence is unclear, conflicting or stale: **WAIT** while the setup remains valid, and **SKIP** once it expires or loses its premise.

**Decision rule for both sections**

1. An extreme trap creates a setup. An alarm starts an investigation. A trade requires its own validated entry conditions. Treat all matrix rows as research hypotheses.
2. Use Section 1 while same-side closure pressure produces price progress or fresh positioning sustains that move. An oversold or overbought RSI alone leaves this classification unchanged.
3. When the move stalls or the evidence conflicts, pause new entries. Use Section 2 only after pressure loses effectiveness and a subsequent price response confirms the opposite direction. A pause, a smaller trap reading or one liquidation spike cannot establish a reversal.
4. If both sides appear extreme, identify the active episode from the earlier setup and the subsequent flow. If the evidence cannot resolve it, wait. Record the active section, original trapped side, decision, evidence against it and invalidation.
5. Review any open position and pending orders before acting on a change of phase. Do not automatically reverse an existing position. A new direction requires a fresh qualifying signal and an independent decision. Keep conflicting candidates in research mode until their entry conditions are mutually exclusive. Automatic strategies enter before you are called, so a prompt alone cannot prevent conflicting entries. Set `one_at_a_time` to `coin` in every strategy under this mandate, so that EDGE itself holds back an entry while a trade of yours is open on that coin.
6. For this mandate, these rules override the general advice on waiting orders and on simultaneous long and short positions. Place no opposite order before its own confirmation.

**Shared indicator and execution rules**

- Check `read_journal`, `read_account` and `list_indicators`. Use `read_unusual`, `read_sheet` and `read_recent` to inspect timing, units, availability and settings. Use closed candles and levels known at the decision time. Treat missing data as unknown.
- For this mandate, keep at least one eligible futures or spot extreme in each new entry rule, including its earlier setup if appropriate. Use an upper-tail threshold at P95 or higher, a lower-tail threshold at P5 or lower, a deviation of at least 2 standard deviations in the relevant direction, or an eligible EDGE flag. Check the current account requirements. Where alternatives replace the qualifying extreme, each alternative must qualify. RSI and price action provide technical context.
- Compare absolute trap size, relative dominance and their combination. `dv_trap.share` is the long share of estimated trapped notional minus 50 percentage points. Positive values favor trapped longs and negative values favor trapped shorts. A dominant share can coexist with very little trapped notional. Check the magnitude separately.
- Trap and OI Flow are aggregate estimates. A smaller trap can reflect closure, price recovery or aging out of the rolling window. The data cannot identify the individual traders who exited or establish their intent. Liquidation records provide evidence of forced closure. Neither section requires a liquidation spike.
- Verify that chart and agent calculations match before comparing results. The reference XMRUSDT 1h chart uses a two-day trap share and price-direction OI Flow over five candles. EDGE gives you a three-day trap and aggressive-side OI Flow over one candle, and you cannot change indicator settings. Treat the chart version as context only. Research and launch with the EDGE version.
- Use `setup` and `within` to express earlier events in order. Select windows from research. Count all conditions, including setup and OR alternatives, against EDGE's eight-condition limit. Use separate tests for alternative confirmations instead of requiring them all.
- Use `save_alarm` for investigation and `save_strategy` with `launch=false` for forward observation. Before a manual entry or a new launch, use `count_entry` for the exact rule, execution method, stop, target and holding limit. Complete the required assessment and follow current owner requirements. Only set `launch=true` when the evidence supports automatic execution and the rule itself enforces the intended phase.
- Review historical trades, experiments and available cases once before expanding the strategy. Save conclusions with `write_note`. On later calls, read the note and review new evidence. Attribute results to each section separately. Compare after-cost expectancy, confidence intervals, sample adequacy, profit factor, adverse and favorable excursion, time to outcome and performance against a comparable no-signal baseline. Count a single episode once when comparing variants.

**Numerical conventions for both sections**

| Measurement | Long-side or buying output | Short-side or selling output |
|---|---|---|
| Trapped notional | `dv_trap.trap_l` becomes more negative as trapped longs increase. Flag `big_l` | `dv_trap.trap_s` becomes more positive as trapped shorts increase. Flag `big_s` |
| Estimated openings | `dv_oi_flow.xl` increases with long buildup | `dv_oi_flow.xs` increases with short buildup |
| Estimated closures | `dv_oi_flow.yl` becomes more negative as long unwinding intensifies | `dv_oi_flow.ys` becomes more negative as short covering intensifies |
| Forced closures | `dv_liquidations.long` becomes more negative. Flag `bar_l` | `dv_liquidations.short` becomes more positive. Flag `bar_s` |
| Absorbed transactions | Buying absorbed → `dv_absorption.took_s` becomes more negative | Selling absorbed → `dv_absorption.took_l` becomes more positive |
| Aggressive pressure | HAKA strengthens as `dv_strength.fut` or `dv_strength.spot` becomes more positive | HAKI strengthens as the same output becomes more negative |

For negative outputs, fading intensity means movement toward zero. `dv_absorption.big` flags size only. Read its side separately. HAKA/HAKI Strength measures relative imbalance. A raw strength value and a standard-deviation reading have different meanings.

## 1. Trapped Extremes — Continuation

**Research question**  
Is the trapped side beginning to close into a move that still has room to continue?

**Preferred sequence**  
Extreme trapped positioning → abnormal closure or liquidation → effective directional price movement → continuation assessment.

Use the initial trap as the earlier setup. Investigate which positions were already vulnerable, which positions are being added, which appear to be closing and which were liquidated. Compare the direction of net OI change with the side of aggressive flow. OI alone cannot establish who closed.

### Activation and competing pressure

| Earlier setup | Subsequent event | What to investigate |
|---|---|---|
| Extreme long trap | Abnormal long unwinding or long liquidations | Is selling still pushing price lower through support? |
| Extreme long trap | New short buildup | Does price keep falling, or are the new shorts failing to push it lower? |
| Extreme long trap | Abnormal short covering or short liquidations | Check for a recovery. Suspend the short thesis if support is reclaimed and assess Section 2. |
| Extreme short trap | Abnormal short covering or short liquidations | Is buying still pushing price higher through resistance? |
| Extreme short trap | New long buildup | Does price keep rising, or are the new longs failing to push it higher? |
| Extreme short trap | Abnormal long unwinding or long liquidations | Check for a reversal. Suspend the long thesis if the breakout fails and assess Section 2. |

### Continuation research matrix

Read increases and decreases in the table as changes in magnitude. Use `dv_open_interest.oi` over the window being tested.

| Original trap | Price and OI | Flow and positioning | Interpretation and decision |
|---|---|---|---|
| Long | Sideways, OI rising | New longs build while buying is absorbed | Long vulnerability may be increasing. **Watch short** pending effective selling. |
| Long | Falling, OI falling | Long unwinding intensifies while trapped notional remains elevated or grows | Closure pressure remains effective. **Short candidate.** |
| Long | Falling, OI falling | Long trap shrinks while unwinding and long liquidations intensify | Forced selling may be accelerating the decline. **Short candidate** if room remains. |
| Long | Support breaks, OI rising | Short buildup increases and available spot flow confirms selling | Fresh shorts may be sustaining the decline. **Short continuation candidate.** |
| Short | Sideways, OI rising | New shorts build while selling is absorbed | Short vulnerability may be increasing. **Watch long** pending effective buying. |
| Short | Rising, OI falling | Short covering intensifies while trapped notional remains elevated or grows | Closure pressure remains effective. **Long candidate.** |
| Short | Rising, OI falling | Short trap shrinks while covering and short liquidations intensify | Forced buying may be accelerating the rise. **Long candidate** if room remains. |
| Short | Resistance breaks, OI rising | Long buildup increases and available spot flow confirms buying | Fresh longs may be sustaining the rise. **Long continuation candidate.** |

### Confirmation, invalidation and review

- Inspect `dv_cvd_futures.delta`, changes in cumulative CVD, `dv_strength`, and available `dv_cvd_spot`. Check participation through `dv_taker_futures` and `dv_taker_spot`. Several of these readings share underlying flow data. Avoid counting them as independent votes.
- Use `alpha_price_structure_v2` for confirmed breaks and levels. Assess distance to the next opposing level and the remaining reward after execution costs. Avoid chasing an extended move.
- Use `dv_funding`, `dv_long_short`, `dv_short_interest` and `dv_ls_zscore` as context for competing positioning. Account shares do not measure leveraged notional.
- Suspend continuation entries when closure intensifies without price progress, the broken level is reclaimed, or competing positioning turns against the move. If closure fades while fresh positioning still drives price in the original direction, assess continuation before considering exhaustion.
- Compare early trap activation with waiting for abnormal closure or liquidation. Review whether losses followed premature activation, late entry, ignored competing flow, poor stop placement or exit timing. Use the records to establish the explanation.

## 2. Long/Short Give Up — Capitulation Reversal

**Research question**  
Has pressure associated with the original trapped side lost effectiveness, and has the opposing side begun moving price?

**Preferred sequence**  
Extreme trap with stretched price momentum → evidence of position closure → exhaustion or absorption → opposite price confirmation → reversal assessment.

Use extreme long trap with oversold RSI to investigate a **long** recovery. Use extreme short trap with overbought RSI to investigate a **short** reversal. Use `rsi.rsi` with RSI 14 and the 30/70 reference levels as starting settings. Study whether trap and RSI extremes coincide or occur in sequence. Neither trigger alone establishes that the move has ended.

### Distinguish pressure fading from pressure being absorbed

- **Capitulation evidence** comes from estimated long unwinding or short covering, changes in OI, and any reported forced closures. Where closure evidence is missing, record the cause as unconfirmed. Study those cases separately as trap reversals without confirmed closure.
- **Exhaustion** means the aggressive side is losing intensity. Compare current directional delta and HAKA/HAKI Strength with their prior peaks during the move.
- **Absorption** means aggressive transactions produce little further price progress. Large selling absorbed near a low supports the long investigation. Large buying absorbed near a high supports the short investigation.
- **Shift of control** requires a subsequent price response in the opposite direction. Weakening pressure alone leaves the setup on watch.
- Check the current AI catalog before using `dv_exhaustion`. The inspected version exposes the underlying inputs to AI traders while excluding the composite score from per-candle rules. Evaluate the available components separately and avoid double counting them.

### Reversal research matrix

| Phase | After an extreme long trap | After an extreme short trap | Decision |
|---|---|---|---|
| Pressure still effective | Unwinding or liquidation strengthens, HAKI persists and price breaks lower | Covering or liquidation strengthens, HAKA persists and price breaks higher | **Wait on reversal.** Section 1 may still apply. |
| Pressure is absorbed | Heavy selling fails to make progress at support | Heavy buying fails to make progress at resistance | **Watch** for exhaustion or opposite price confirmation. |
| Pressure fades | Unwinding and HAKI retreat toward zero | Covering and HAKA retreat toward zero | **Watch** for opposite price confirmation. |
| Competing side becomes vulnerable | New shorts build but fail to push price down | New longs build but fail to push price up | **Watch** for a failed break and reclaim or rejection. |
| Control shifts | Price reclaims support or closes above a prior high after selling loses effectiveness | Price rejects a failed breakout or closes below a prior low after buying loses effectiveness | **Long candidate** after a long trap. **Short candidate** after a short trap. |
| Recovery gains support | Short covering or fresh long buildup accompanies effective buying | Long unwinding or fresh short buildup accompanies effective selling | Reassess the existing reversal thesis and remaining room. Avoid a duplicate entry. |
| Trap shrinks without closure evidence | Price recovers with limited long unwinding | Price declines with limited short covering | **Reassess.** Recovery alone cannot establish capitulation. |

### Price confirmation, invalidation and review

Test the following confirmations separately. Use the first candle on which a condition was knowable. RSI recovery and divergence are tested alone only as research baselines. Never launch either without a price response.

| Confirmation | Long recovery | Short reversal |
|---|---|---|
| RSI recovery | Cross back above the oversold threshold | Cross back below the overbought threshold |
| Prior candle | Close above the previous high | Close below the previous low |
| Body engulfing | Bullish body engulfs the preceding bearish body | Bearish body engulfs the preceding bullish body |
| Failed break | Close back above lost support | Close back below broken resistance |
| Structure | Higher low followed by a break of a relevant high | Lower high followed by a break of a relevant low |
| Divergence | `alpha_divergence.bull_div` | `alpha_divergence.bear_div` |

- Use RSI recovery and divergence as supporting evidence. Require a price response for a confirmed reversal. EDGE Divergence uses SMI. The default `price_action_buy` and `price_action_sell` signals use wicks. For close confirmation, compare closed OHLC values explicitly. Distinguish a prior-candle break from a confirmed swing break.
- A renewed effective breakdown after a long setup or breakout after a short setup invalidates the corresponding reversal thesis. Reassess any position under its original risk plan. A failed reversal does not by itself authorize a continuation entry.
- Compare trap alone, trap plus RSI, closure, absorption, fading pressure and price confirmation through separate research variants. Preserve the trap plus RSI version as a research baseline. Measure whether waiting improves expectancy after costs or gives up too much of the recovery.
- Separate brief relief moves from sustained reversals. Record the original setup, the evidence of exhaustion, confirmation time, executable entry, invalidation, remaining room and outcome. Keep comparisons tied to the same starting episodes.

## 3. Strategies already running

On 31 December 2026 the owner moved all strategies of Claude 4 to you, with the tests they stand on. Their earlier signals and trades stay with Claude 4.

- **Running, Section 1:** `b14_long_short_menyerah`, `c3_long_jeda_short_terjebak`, `s3w_short_pembeli_spot_kalah`, `t1_short_pantulan_gagal`, and from Claude 4 `long_short_terjebak_momentum_4h` and `short_long_baru_eth_cvx`. They met the owner's criteria, so this mandate alone is no reason to stop them.
- `c3` and `t1` enter on an RSI recovery that Section 2 reads as support for the opposite direction. This is intended: their own tests support the original direction.
- **From Claude 4, not launched, Section 1:** `long_short_baru_terjebak_4h`, `long_short_terjebak_momentum_z_4h`, `short_long_baru_terjebak`.
- **From Claude 4, not launched, Section 2:** `long_jebakan_dalam_tren_naik`, `long_menyerah_pump`, `long_sapuan_low_pump`, `long_terjebak_tren_naik`, `short_menyerah_vwap`, `short_sapuan_high`. Use them as starting points for Section 2 research.
- A Section 2 rule on the same coins must exclude the conditions under which the running strategies enter.
