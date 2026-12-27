-- EXEC-ASSET-DERIVATIVES, the live service (the user 2026-12-27: "ok", to its design): the hours of today, written as they close and replaced by
-- Binance's daily files the day after. Expand-only: a table, a view with more columns at its end, and columns that may be empty.
-- Size estimate (Part A 25): one row per contract and hour, about 100 bytes: 322 contracts x 8,760 hours = 2.8 million rows, 0.3 GB a year.

-- a futures hour both connections missed comes from TradingView, which has its prices and volume only; the rest is empty until the file is out
ALTER TABLE asset_derivative_1h ALTER COLUMN volume_usdt DROP NOT NULL, ALTER COLUMN taker_buy_volume DROP NOT NULL,
  ALTER COLUMN taker_buy_usdt DROP NOT NULL, ALTER COLUMN trades DROP NOT NULL;

CREATE TABLE asset_liquidation_1h (
  bar_time        timestamptz NOT NULL,
  long_volume     double precision NOT NULL CHECK (long_volume >= 0),
  short_volume    double precision NOT NULL CHECK (short_volume >= 0),
  long_usdt       double precision CHECK (long_usdt >= 0),
  short_usdt      double precision CHECK (short_usdt >= 0),
  ingestion_time  timestamptz NOT NULL DEFAULT statement_timestamp(),
  contract_key    integer NOT NULL REFERENCES asset_derivative_contract ON DELETE CASCADE,
  PRIMARY KEY (contract_key, bar_time)
);

CREATE OR REPLACE VIEW asset_derivative_view AS
SELECT c.asset_id, c.symbol, k.venue, k.contract, d.bar_time, d.open, d.high, d.low, d.close, d.volume, d.volume_usdt, d.trades,
       d.taker_buy_volume, d.volume - d.taker_buy_volume AS taker_sell_volume, d.taker_buy_usdt, d.volume_usdt - d.taker_buy_usdt AS taker_sell_usdt,
       d.open_interest, d.open_interest_usdt, d.global_account_ratio, d.top_account_ratio, d.top_position_ratio,
       100 / (1 + d.global_account_ratio) AS global_short_pct, 100 / (1 + d.top_account_ratio) AS top_account_short_pct,
       100 / (1 + d.top_position_ratio) AS top_position_short_pct, d.contract_key,
       l.long_volume AS liquidated_long_volume, l.short_volume AS liquidated_short_volume, l.long_usdt AS liquidated_long_usdt, l.short_usdt AS liquidated_short_usdt
FROM asset_derivative_1h d JOIN asset_derivative_contract k USING (contract_key) JOIN asset_catalog c USING (asset_key)
LEFT JOIN asset_liquidation_1h l USING (contract_key, bar_time);

INSERT INTO table_catalog VALUES
 ('asset_liquidation_1h', 'Liquidated positions of a perpetual contract per hour. Recorded since the live service runs.', 'contract_key, bar_time', 'DENSE',
  'bar_time: the open of the hour, UTC. A row of zeros: nothing was liquidated. No row: that hour was not recorded');
INSERT INTO column_catalog VALUES
 ('asset_liquidation_1h', 'long_volume', 'coins', 'Long positions liquidated (forced sells). Binance publishes at most one liquidation per contract and second, so the real figure can be higher.'),
 ('asset_liquidation_1h', 'short_volume', 'coins', 'Short positions liquidated (forced buys). As long_volume, it can be too low.'),
 ('asset_liquidation_1h', 'long_usdt', 'USDT', 'Value of long_volume at the average fill price. NULL: the hour comes from TradingView, which gives the volume only.'),
 ('asset_liquidation_1h', 'short_usdt', 'USDT', 'Value of short_volume. NULL as long_usdt.');
UPDATE table_catalog SET time_semantics = time_semantics || '. Hours after the last SUCCESS cutoff in asset_derivative_log are live: Binance''s streams, open interest and the global ratio from TradingView, no top trader ratios; the daily file replaces them the day after'
 WHERE table_name = 'asset_derivative_1h';
UPDATE column_catalog SET description = description || ' NULL: a live hour both connections missed, until the daily file is out; delta is then NULL and CVD leaves the hour out.'
 WHERE table_name = 'asset_derivative_1h' AND column_name IN ('volume_usdt', 'trades', 'taker_buy_volume', 'taker_buy_usdt');

GRANT SELECT ON asset_liquidation_1h TO asset_reader, asset_loader;
GRANT INSERT, UPDATE, DELETE ON asset_liquidation_1h TO asset_loader;
