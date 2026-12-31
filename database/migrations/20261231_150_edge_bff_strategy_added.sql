-- EXEC-STRATEGY-ENGINE UD1120 (the user 2026-12-31: "arahnya adalah kita mau tambahkan strategi yg dipakai AI ke menu kita / tapi tidak semua, hanya selektif", then "Ok" to mockup v13: the button that adds one, 15 rows of five
-- strategies, and at most 6 open trades). The strategies of the AI traders on the owner's Setups table: one version of each, kept as it was when it was chosen.
-- What edge-bff may read of the AI traders' journal is this view and no more: the rule of a strategy and what EDGE counted of it.
-- Rollback: DROP TABLE edge_bff.strategy_added; DROP VIEW edge_bff.ai_trader_rules; UPDATE edge_bff.strategy_settings SET settings = jsonb_set(settings, '{max_open}', '3') WHERE id = 1;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.strategy_trades') IS NULL OR to_regclass('ai_trader.replay') IS NULL THEN RAISE EXCEPTION 'apply 20261227_100 and 20261230_110 first'; END IF;
    IF to_regclass('edge_bff.strategy_added') IS NOT NULL THEN RAISE EXCEPTION 'edge_bff.strategy_added exists: this migration ran already'; END IF;
END $preflight$;

CREATE VIEW edge_bff.ai_trader_rules AS
    SELECT s.strategy_id, s.trader::text AS trader, s.name, s.version, s.status, s.entry, s.hold_hours, r.counted_at,
           (SELECT jsonb_object_agg(k, jsonb_build_object('since', v -> 'since', 'all', v -> 'all', 'sums', v -> 'sums')) FROM jsonb_each(r.figures -> 'coins') x(k, v) WHERE v ? 'all') AS coins
      FROM ai_trader.strategy s LEFT JOIN ai_trader.replay r USING (strategy_id) WHERE s.entry IS NOT NULL;
COMMENT ON VIEW edge_bff.ai_trader_rules IS 'What edge-bff reads of the AI traders'' strategies (EXEC-STRATEGY-ENGINE UD1120): each version with an entry rule, and what EDGE counted of it on each coin.';

CREATE TABLE edge_bff.strategy_added (
    setup text PRIMARY KEY CHECK (setup ~ '^ai_[0-9]{1,12}$'),
    trader text NOT NULL,
    name text NOT NULL,
    version integer NOT NULL CHECK (version >= 1),
    title text NOT NULL CHECK (length(title) BETWEEN 1 AND 18),
    side text NOT NULL CHECK (side IN ('long', 'short')),
    timeframe text NOT NULL,
    hold_hours double precision NOT NULL CHECK (hold_hours > 0),
    entry jsonb NOT NULL CHECK (jsonb_typeof(entry) = 'object') CONSTRAINT strategy_added_entry_size CHECK (octet_length(entry::text) <= 12000),
    coins text[] NOT NULL CHECK (cardinality(coins) BETWEEN 1 AND 20),
    figures jsonb NOT NULL CHECK (jsonb_typeof(figures) = 'object') CONSTRAINT strategy_added_figures_size CHECK (octet_length(figures::text) <= 20000),
    added_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    changed_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    removed_at timestamptz
);
CREATE UNIQUE INDEX strategy_added_one ON edge_bff.strategy_added (trader, name) WHERE removed_at IS NULL;
COMMENT ON TABLE edge_bff.strategy_added IS 'Strategies of the AI traders the owner put on the Setups table (EXEC-STRATEGY-ENGINE UD1120). A row is one version as it was when chosen; what its AI writes later does not change it.';
COMMENT ON COLUMN edge_bff.strategy_added.setup IS 'Its id on the page and in strategy_trades: ai_ and the strategy_id of the version.';
COMMENT ON COLUMN edge_bff.strategy_added.title IS 'The name the owner gave it.';
COMMENT ON COLUMN edge_bff.strategy_added.entry IS 'The entry rule of that version, as asset-indicator-worker judges it.';
COMMENT ON COLUMN edge_bff.strategy_added.figures IS 'What EDGE counted of it on past candles, by coin, when it was chosen: since, all [trades, won %, average win %, average loss %, a trade %, its 95% interval from, to, profit factor], tier (95: that interval is above 0, 80: the owner''s figures for a launch are met, 0: neither, -1: too few trades).';
COMMENT ON COLUMN edge_bff.strategy_added.removed_at IS 'When the owner took it off the table; its open trades are followed to their end.';
REVOKE ALL ON edge_bff.strategy_added, edge_bff.ai_trader_rules FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON edge_bff.strategy_added TO edge_bff_runtime;
GRANT SELECT ON edge_bff.ai_trader_rules TO edge_bff_runtime;

-- the 15 rows the user agreed on, with the figures of verification/strategy_monitor/ai_setups/more_coins_2026-12-31.txt
INSERT INTO edge_bff.strategy_added(setup, trader, name, version, title, side, timeframe, hold_hours, entry, coins, figures)
SELECT 'ai_' || s.strategy_id, s.trader::text, s.name, s.version, w.title, s.entry ->> 'side', s.entry ->> 'timeframe', s.hold_hours, s.entry, w.coins, w.figures
  FROM (VALUES
    (366, 'claude-7', 'b14_long_short_menyerah', 2, 'Short menyerah', '{CRYPTO:ETH,CRYPTO:BTC}'::text[], '{"CRYPTO:BTC":{"since":1603987200,"all":[41,56.1,7.0,-2.79,2.71,0.78,4.63,3.21],"tier":95,"sums":[41,47.625,259.6068,161.0451,50.1306]},"CRYPTO:ETH":{"since":1647374400,"all":[29,51.72,10.23,-3.07,3.81,0.77,6.86,3.58],"tier":95,"sums":[29,31.365,184.6545,153.5095,42.9131]},"CRYPTO:HYPE":{"since":1769558400,"all":[3,66.67,19.8,-5.32,11.43,null,null,7.44],"tier":-1,"sums":[3,8.415,45.3113,39.6044,5.3214]},"CRYPTO:XMR":{"since":1647360000,"all":[18,38.89,10.09,-3.08,2.04,-2.11,6.19,2.08],"tier":0,"sums":[18,7.268,81.559,70.6295,33.8913]},"CRYPTO:GRAM":{"since":null,"all":[0,null,null,null,null,null,null,null],"tier":-1,"sums":[0,0,0,0,0]},"CRYPTO:PEPE":{"since":1709006400,"all":[8,37.5,29.68,-7.41,6.49,-11.22,24.21,2.4],"tier":0,"sums":[8,9.313,73.2462,89.0276,37.0689]},"CRYPTO:PUMP":{"since":1757808000,"all":[3,33.33,26.98,-8.8,3.13,null,null,1.53],"tier":-1,"sums":[3,2.784,24.8635,26.9769,17.5915]},"CRYPTO:LIT":{"since":1779336000,"all":[2,50.0,17.53,-6.94,5.29,null,null,2.52],"tier":-1,"sums":[2,1.372,6.6196,17.5305,6.944]},"CRYPTO:RAY":{"since":1762545600,"all":[2,0.0,null,-5.89,-5.89,null,null,0.0],"tier":-1,"sums":[2,-1.998,1.996,0,11.7785]},"CRYPTO:CVX":{"since":1673654400,"all":[8,37.5,16.73,-4.87,3.23,-7.01,13.47,2.06],"tier":0,"sums":[8,5.542,50.7062,50.1972,24.3664]},"CRYPTO:DATA":{"since":null,"all":[0,null,null,null,null,null,null,null],"tier":-1,"sums":[0,0,0,0,0]}}'::jsonb),
    (163, 'claude-9', 'pantulan4h_funding_negatif', 4, 'Pantulan funding', '{CRYPTO:ETH,CRYPTO:BTC,CRYPTO:RAY}'::text[], '{"CRYPTO:BTC":{"since":1584144000,"all":[29,68.97,3.47,-3.2,1.4,-0.03,2.84,2.41],"tier":80,"sums":[29,9.499,22.8139,69.4909,28.8204]},"CRYPTO:ETH":{"since":1624752000,"all":[55,61.82,5.36,-3.51,1.98,0.51,3.45,2.48],"tier":95,"sums":[55,14.971,46.0869,182.4008,73.6707]},"CRYPTO:HYPE":{"since":1751976000,"all":[10,60.0,7.59,-3.66,3.09,-1.28,7.46,3.11],"tier":80,"sums":[10,4.318,11.6923,45.5525,14.6474]},"CRYPTO:XMR":{"since":1600790400,"all":[46,47.83,5.5,-3.71,0.69,-0.96,2.35,1.36],"tier":0},"CRYPTO:GRAM":{"since":1783598400,"all":[12,50.0,5.27,-4.27,0.5,-2.84,3.84,1.23],"tier":0},"CRYPTO:PEPE":{"since":1713456000,"all":[36,47.22,7.27,-4.17,1.23,-1.27,3.73,1.56],"tier":0},"CRYPTO:PUMP":{"since":1766592000,"all":[12,58.33,3.47,-5.97,-0.47,-4.13,3.2,0.81],"tier":0},"CRYPTO:LIT":{"since":1768564800,"all":[6,83.33,7.66,-1.01,6.21,-0.16,12.58,37.86],"tier":80,"sums":[6,4.107,4.9056,38.2812,1.0106]},"CRYPTO:RAY":{"since":1750665600,"all":[15,60.0,5.93,-3.1,2.32,-0.59,5.24,2.88],"tier":80,"sums":[15,5.331,14.1845,53.4034,18.5704]},"CRYPTO:CVX":{"since":1665417600,"all":[29,65.52,8.36,-4.9,3.78,-1.04,8.6,3.24],"tier":80,"sums":[29,9.801,29.6187,158.7499,48.9911]},"CRYPTO:DATA":{"since":1784851200,"all":[7,28.57,5.01,-2.46,-0.32,-3.87,3.22,0.82],"tier":0}}'::jsonb),
    (354, 'claude-1', 'tembus_20hari_ramai', 2, 'Tembus 20 hari', '{CRYPTO:ETH,CRYPTO:PEPE,CRYPTO:GRAM}'::text[], '{"CRYPTO:BTC":{"since":1580414400,"all":[74,44.59,4.22,-2.58,0.45,-0.58,1.49,1.32],"tier":80,"sums":[74,19.024,181.1562,139.3674,105.8087]},"CRYPTO:ETH":{"since":1580414400,"all":[79,54.43,6.09,-3.34,1.8,0.4,3.19,2.18],"tier":95,"sums":[79,38.313,193.4955,261.9549,120.0976]},"CRYPTO:HYPE":{"since":1746748800,"all":[14,50.0,7.39,-5.21,1.09,-3.26,5.44,1.42],"tier":0,"sums":[14,5.078,36.0617,51.7576,36.4991]},"CRYPTO:XMR":{"since":1590854400,"all":[54,29.63,6.74,-4.61,-1.25,-3.21,0.72,0.62],"tier":0},"CRYPTO:GRAM":{"since":1656432000,"all":[26,53.85,11.17,-5.27,3.58,-1.17,8.33,2.47],"tier":80,"sums":[26,17.407,120.2997,156.3926,63.2782]},"CRYPTO:PEPE":{"since":1687377600,"all":[37,48.65,18.17,-6.59,5.46,-0.07,10.98,2.61],"tier":80,"sums":[37,25.062,168.1,327.09,125.2304]},"CRYPTO:PUMP":{"since":1757491200,"all":[13,46.15,9.38,-7.33,0.38,-6.18,6.95,1.1],"tier":0,"sums":[13,0.739,23.2209,56.2765,51.2876]},"CRYPTO:LIT":{"since":1779235200,"all":[9,44.44,13.74,-8.05,1.64,-8.37,11.65,1.37],"tier":0,"sums":[9,2.96,23.7512,54.9702,40.2507]},"CRYPTO:RAY":{"since":1617998400,"all":[47,42.55,20.96,-7.96,4.35,-1.67,10.36,1.95],"tier":80,"sums":[47,22.724,196.5276,419.1603,214.8151]},"CRYPTO:CVX":{"since":1629432000,"all":[39,43.59,12.93,-6.2,2.14,-1.92,6.19,1.61],"tier":80,"sums":[39,10.448,81.6954,219.7578,136.4139]},"CRYPTO:DATA":{"since":1752220800,"all":[4,75.0,23.04,-8.42,15.18,null,null,8.21],"tier":-1,"sums":[4,8.69,47.5803,69.1223,8.4196]}}'::jsonb),
    (288, 'claude-8', 'long_short_bayar_di_dasar', 3, 'Short bayar', '{CRYPTO:RAY,CRYPTO:ETH,CRYPTO:PEPE,CRYPTO:HYPE}'::text[], '{"CRYPTO:BTC":{"since":1600934400,"all":[23,52.17,3.83,-2.49,0.8,-0.93,2.54,1.68],"tier":80,"sums":[23,12.225,65.9865,45.9185,27.4066]},"CRYPTO:ETH":{"since":1639494000,"all":[45,57.78,5.04,-2.85,1.71,0.19,3.23,2.42],"tier":95,"sums":[45,27.465,146.9867,131.1123,54.1897]},"CRYPTO:HYPE":{"since":1751997600,"all":[17,52.94,8.8,-2.68,3.4,-0.16,6.95,3.7],"tier":80,"sums":[17,17.332,95.5685,79.2099,21.4231]},"CRYPTO:XMR":{"since":1722772800,"all":[8,25.0,2.57,-3.05,-1.64,-3.88,0.59,0.28],"tier":0},"CRYPTO:GRAM":{"since":1784286000,"all":[17,41.18,5.43,-2.28,0.9,-1.55,3.34,1.67],"tier":0,"sums":[17,5.324,55.489,37.9879,22.7672]},"CRYPTO:PEPE":{"since":1693018800,"all":[82,46.34,7.66,-3.56,1.64,-0.06,3.34,1.86],"tier":80,"sums":[82,27.619,278.8794,291.1051,156.5925]},"CRYPTO:PUMP":{"since":1754874000,"all":[22,40.91,10.26,-4.09,1.78,-1.84,5.41,1.74],"tier":80,"sums":[22,13.552,115.6897,92.3692,53.1976]},"CRYPTO:LIT":{"since":1768554000,"all":[9,55.56,8.43,-2.69,3.49,-2.64,9.62,3.92],"tier":0,"sums":[9,4.619,25.6192,42.1653,10.7552]},"CRYPTO:RAY":{"since":1743303600,"all":[26,61.54,5.89,-2.68,2.6,0.28,4.91,3.52],"tier":95,"sums":[26,19.57,99.8754,94.3067,26.7703]},"CRYPTO:CVX":{"since":1665712800,"all":[61,31.15,6.12,-2.74,0.02,-1.23,1.28,1.01],"tier":0},"CRYPTO:DATA":{"since":1783998000,"all":[12,16.67,3.56,-1.89,-0.98,-2.39,0.44,0.38],"tier":0}}'::jsonb),
    (336, 'claude-4', 'short_long_baru_eth_cvx', 2, 'Long terjebak', '{CRYPTO:CVX,CRYPTO:ETH,CRYPTO:RAY}'::text[], '{"CRYPTO:BTC":{"since":1600754400,"all":[197,22.84,6.92,-1.72,0.26,-0.32,0.84,1.19],"tier":0},"CRYPTO:ETH":{"since":1639987200,"all":[137,30.66,7.44,-2.1,0.82,0.0,1.64,1.56],"tier":80,"sums":[137,67.949,776.1522,312.3812,199.8877]},"CRYPTO:HYPE":{"since":1750244400,"all":[19,26.32,15.79,-3.07,1.9,-2.52,6.31,1.84],"tier":0},"CRYPTO:XMR":{"since":1710892800,"all":[46,10.87,10.17,-2.6,-1.21,-2.52,0.09,0.48],"tier":0},"CRYPTO:GRAM":{"since":1786680000,"all":[6,16.67,15.54,-2.71,0.33,-7.74,8.4,1.15],"tier":0},"CRYPTO:PEPE":{"since":1691046000,"all":[60,18.33,13.85,-3.5,-0.32,-2.19,1.55,0.89],"tier":0},"CRYPTO:PUMP":{"since":1761890400,"all":[20,30.0,15.22,-3.66,2.0,-2.39,6.4,1.78],"tier":0},"CRYPTO:LIT":{"since":1772827200,"all":[9,11.11,11.76,-3.14,-1.48,-5.32,2.35,0.47],"tier":0},"CRYPTO:RAY":{"since":1740380400,"all":[20,35.0,17.2,-4.17,3.31,-2.51,9.13,2.22],"tier":80},"CRYPTO:CVX":{"since":1665705600,"all":[43,39.53,9.42,-2.52,2.2,0.14,4.26,2.45],"tier":95,"sums":[43,35.114,281.5778,160.132,65.4827]},"CRYPTO:DATA":{"since":1786636800,"all":[12,33.33,12.3,-1.96,2.8,-2.08,7.67,3.15],"tier":80}}'::jsonb)
  ) w(strategy_id, trader, name, version, title, coins, figures) JOIN ai_trader.strategy p ON p.strategy_id = w.strategy_id AND p.trader::text = w.trader AND p.name = w.name AND p.version = w.version
  -- one that went to another AI since stands on the table as that one's, with the same rule (20261231_140_ai_trader_claude_4_to_7: those of claude-4 are claude-7's); one_at_a_time is no part of the rule here, a setup holds one trade a coin
  JOIN LATERAL (SELECT q.* FROM ai_trader.strategy q WHERE q.strategy_id = p.strategy_id OR (q.trader <> p.trader AND q.name = p.name AND q.status = 'active' AND q.entry - 'one_at_a_time' = p.entry - 'one_at_a_time' AND q.hold_hours IS NOT DISTINCT FROM p.hold_hours
                  AND NOT EXISTS (SELECT 1 FROM ai_trader.strategy n WHERE n.trader = q.trader AND n.name = q.name AND n.version > q.version)
                  AND 'retired' = (SELECT n.status::text FROM ai_trader.strategy n WHERE n.trader = p.trader AND n.name = p.name ORDER BY n.version DESC LIMIT 1))
                ORDER BY q.strategy_id = p.strategy_id, q.strategy_id DESC LIMIT 1) s ON true;

-- at most 6 open trades (it was 3)
UPDATE edge_bff.strategy_settings SET settings = jsonb_set(settings, '{max_open}', '6'), revision = revision + 1, updated_at = now() WHERE id = 1 AND (settings ->> 'max_open')::int < 6;

DO $verify$
DECLARE n integer;
BEGIN
    SELECT count(*) INTO n FROM edge_bff.strategy_added;
    -- a database of tests holds none of these strategies
    IF n NOT IN (0, 5) THEN RAISE EXCEPTION 'verify: % of the five strategies were found', n; END IF;
    IF has_table_privilege('edge_bff_runtime', 'edge_bff.strategy_added', 'DELETE, TRUNCATE') OR has_schema_privilege('edge_bff_runtime', 'ai_trader', 'USAGE') THEN RAISE EXCEPTION 'verify: edge_bff_runtime has more than it needs'; END IF;
    IF NOT (has_table_privilege('edge_bff_runtime', 'edge_bff.strategy_added', 'INSERT') AND has_table_privilege('edge_bff_runtime', 'edge_bff.ai_trader_rules', 'SELECT')) THEN RAISE EXCEPTION 'verify: edge_bff_runtime cannot use what this made'; END IF;
END $verify$;
COMMIT;
