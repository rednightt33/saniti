-- EXEC-STRATEGY-ENGINE UD1120, the check of 2026-12-31 (A3-3, ERRORS M1906): what EDGE counted of "Pantulan funding" (claude-9 pantulan4h_funding_negatif, version 4) held trades that overlap, for its rule does not say one trade at a time,
-- while the Setups table opens one trade a coin. Counted again as paper trades it (one_at_a_time 'coin', POST /v1/replay on the published files, 2026-12-31 12:50 UTC). The other four strategies say it in their rule and give the same figures both ways.
-- The figures of the coins it does not stand on are taken out: a coin that is chosen later is counted anew (app/strategy_added.py).
-- Rollback: the figures of 20261231_150 for setup ai_163.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.strategy_added') IS NULL THEN RAISE EXCEPTION 'apply 20261231_150 first'; END IF;
END $preflight$;
UPDATE edge_bff.strategy_added SET figures = '{"CRYPTO:BTC":{"since":1584144000,"all":[25,64.0,3.49,-3.2,1.08,-0.53,2.69,1.94],"tier":80,"sums":[25,6.321,18.9943,55.8512,28.8204]},"CRYPTO:ETH":{"since":1624752000,"all":[45,60.0,5.18,-3.71,1.62,0.0,3.24,2.09],"tier":80,"sums":[45,9.851,37.3607,139.8467,66.8021]},"CRYPTO:RAY":{"since":1750665600,"all":[12,66.67,5.7,-2.94,2.82,-0.43,6.07,3.88],"tier":80,"sums":[12,5.451,10.9203,45.5815,11.7465]}}'::jsonb, changed_at = now()
 WHERE setup = 'ai_163' AND trader = 'claude-9' AND name = 'pantulan4h_funding_negatif' AND version = 4;
DO $verify$
BEGIN
    IF EXISTS (SELECT 1 FROM edge_bff.strategy_added s, unnest(s.coins) c WHERE s.setup = 'ai_163' AND (s.figures #>> ARRAY[c, 'all', '0'] IS NULL OR (s.figures #>> ARRAY[c, 'tier'])::int < 80)) THEN
        RAISE EXCEPTION 'verify: a coin of ai_163 has no figures, or none that meet the owner''s';
    END IF;
END $verify$;
COMMIT;
