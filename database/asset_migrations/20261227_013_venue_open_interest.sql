-- EXEC-ASSET-DERIVATIVES (the user 2026-12-27: "data futures hyperliquid bisa juga, ada datanya?", "Ini oke, kita bangun dulu opsi A"): the open interest of a coin's
-- perpetual on another exchange than asset_derivative_contract's, Hyperliquid first. For HYPE it holds four times Binance's, and the two move the same way on 55 % of
-- the 4-hour candles only. Coins alone: what else such an exchange gives (funding, liquidations, trades) has no table yet. Expand-only.
-- Size estimate (Part A 25): 8 coins x (6,000 rows of 5 minutes and 40,000 longer ones) x 80 bytes, about 30 MB; 0.07 GB a year.

CREATE TABLE asset_venue_open_interest (
  bar_time        timestamptz NOT NULL,
  open_interest   double precision NOT NULL CHECK (open_interest > 0),
  ingestion_time  timestamptz NOT NULL DEFAULT statement_timestamp(),
  asset_key       integer NOT NULL REFERENCES asset_catalog ON DELETE CASCADE,
  venue           text NOT NULL CHECK (venue = ANY (ARRAY['HYPERLIQUID'])),
  timeframe       text NOT NULL CHECK (timeframe = ANY (ARRAY['5m', '15m', '30m', '1h', '4h', '1D'])),
  PRIMARY KEY (asset_key, venue, timeframe, bar_time),
  CHECK (extract(epoch FROM bar_time)::bigint % (CASE timeframe WHEN '5m' THEN 300 WHEN '15m' THEN 900 WHEN '30m' THEN 1800 WHEN '1h' THEN 3600 WHEN '4h' THEN 14400 ELSE 86400 END) = 0)
);

ALTER TABLE asset_derivative_log DROP CONSTRAINT asset_derivative_log_dataset_check,
  ADD CONSTRAINT asset_derivative_log_dataset_check CHECK (dataset = ANY (ARRAY['FUTURES_1H', 'FUNDING', 'SPOT_TAKER_1H', 'FUTURES_5M', 'SPOT_TAKER_5M', 'LONG_CANDLES', 'VENUE_OI']));

INSERT INTO table_catalog VALUES
 ('asset_venue_open_interest', 'Open interest OI of a coin''s perpetual on another exchange than Binance (Hyperliquid), in coins. Closed candles only.', 'asset_key, venue, timeframe, bar_time', 'ACTIVITY_ONLY',
  'bar_time: the open of the candle, UTC; the reading is the one at its close. Per 5 minutes since December 2026, live from there on. The longer timeframes hold only what lies before the first 5-minute row; after it take the last 5-minute reading of the candle');
INSERT INTO column_catalog VALUES
 ('asset_venue_open_interest', 'bar_time', 'timestamp UTC', 'The open of the candle.'),
 ('asset_venue_open_interest', 'open_interest', 'coins', 'Contracts open at the close of the candle, long and short being the same number. Not to be added to asset_derivative_5m.open_interest without saying that two exchanges are meant.'),
 ('asset_venue_open_interest', 'venue', NULL, 'HYPERLIQUID.'),
 ('asset_venue_open_interest', 'timeframe', NULL, '5m, 15m, 30m, 1h, 4h or 1D.');

GRANT SELECT ON asset_venue_open_interest TO asset_reader, asset_loader;
GRANT INSERT, UPDATE, DELETE ON asset_venue_open_interest TO asset_loader;
