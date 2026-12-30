-- A version of a strategy that was saved without naming its tests lost them, though its rule was the one of the version before (audit 2026-12-30: ten in use, seven of them launched, stood in the journal of their AI as
-- "never tested coin by coin" and as rules that were not launched). save_strategy keeps them from now on (apps/ai-gateway app/tools.py); here they are given back to those that lost them. Only where the entry rule is the same but
-- for how much is risked, when its AI is called and whether a second position goes in beside one (app/alarms.py BESIDE_THE_TEST).
BEGIN;
UPDATE ai_trader.strategy s SET experiments = p.experiments, experiment_rules = p.experiment_rules
FROM (SELECT DISTINCT ON (n.strategy_id) n.strategy_id, v.experiments, v.experiment_rules, v.entry FROM ai_trader.strategy n
        JOIN ai_trader.strategy v ON v.trader = n.trader AND v.name = n.name AND v.version < n.version AND v.experiments <> '{}'
        WHERE n.experiments = '{}' AND n.entry IS NOT NULL ORDER BY n.strategy_id, v.version DESC) p
WHERE s.strategy_id = p.strategy_id
  AND p.entry - '{risk_pct,risks,near_stop_pct,near_target_pct,one_at_a_time}'::text[] = s.entry - '{risk_pct,risks,near_stop_pct,near_target_pct,one_at_a_time}'::text[];
-- What EDGE counted of every strategy was counted while a missing figure stood as the last one known (apps/asset-indicator-worker src/relative.ts ownPointAt): all of them are due again. What was counted stays until the new count is there.
UPDATE ai_trader.replay SET tried_at = tried_at - interval '2 days';
COMMIT;
