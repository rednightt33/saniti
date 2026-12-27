-- EXEC-ASSET-DERIVATIVES (the user 2026-12-27: "funding rate-nya untuk Bitcoin hanya ready dari 1 Desember 2026 ... Begitu juga untuk liquidations", "ok"
-- to loading the longer history; ERRORS M1497): the running funding rate and the liquidations before their 5 minutes begin. TradingView, their only
-- source, gives a bounded number of candles per timeframe, so the longer candles reach years further back than the 5-minute ones. Each timeframe's own
-- candles, as asset_price keeps its timeframes; a figure that asset_derivative_5m has is not repeated here. Expand-only.
-- Size estimate (Part A 25): at most 45,000 rows a coin x 90 bytes: 11 coins about 45 MB, no growth (the 5 minutes carry on).

CREATE TABLE asset_derivative_long (
  bar_time                 timestamptz NOT NULL,
  funding_rate             double precision,
  liquidated_long_volume   double precision CHECK (liquidated_long_volume >= 0),
  liquidated_short_volume  double precision CHECK (liquidated_short_volume >= 0),
  ingestion_time           timestamptz NOT NULL DEFAULT statement_timestamp(),
  contract_key             integer NOT NULL REFERENCES asset_derivative_contract ON DELETE CASCADE,
  timeframe                text NOT NULL CHECK (timeframe = ANY (ARRAY['15m', '30m', '1h', '4h', '1D'])),
  PRIMARY KEY (contract_key, timeframe, bar_time),
  CHECK (extract(epoch FROM bar_time)::bigint % (CASE timeframe WHEN '15m' THEN 900 WHEN '30m' THEN 1800 WHEN '1h' THEN 3600 WHEN '4h' THEN 14400 ELSE 86400 END) = 0),
  CHECK ((liquidated_long_volume IS NULL) = (liquidated_short_volume IS NULL)),
  CHECK (funding_rate IS NOT NULL OR liquidated_long_volume IS NOT NULL)
);

ALTER TABLE asset_derivative_log DROP CONSTRAINT asset_derivative_log_dataset_check,
  ADD CONSTRAINT asset_derivative_log_dataset_check CHECK (dataset = ANY (ARRAY['FUTURES_1H', 'FUNDING', 'SPOT_TAKER_1H', 'FUTURES_5M', 'SPOT_TAKER_5M', 'LONG_CANDLES']));

INSERT INTO table_catalog VALUES
 ('asset_derivative_long', 'Running funding rate and liquidations of a contract per 15 minutes to a day, for the time before asset_derivative_5m has them. Closed candles only.', 'contract_key, timeframe, bar_time', 'ACTIVITY_ONLY',
  'bar_time: the open of the candle, UTC. A candle that opened before the first 5-minute figure and closed after it is here too, whole: where a figure stands here it is the one to use, elsewhere the sum (liquidations) or the last value (funding rate) of the 5 minutes');
INSERT INTO column_catalog VALUES
 ('asset_derivative_long', 'bar_time', 'timestamp UTC', 'The open of the candle.'),
 ('asset_derivative_long', 'funding_rate', 'fraction (0.0001 = 0.01 %)', 'The running funding rate at the close of the candle: what the next settlement would have charged then. What was paid is asset_funding_rate. NULL: not given by TradingView, or in asset_derivative_5m.'),
 ('asset_derivative_long', 'liquidated_long_volume', 'coins', 'Long positions liquidated in the candle (forced sells). 0: none. NULL: not given, or in asset_derivative_5m. Binance publishes at most one liquidation per contract and second, so the real figure can be larger.'),
 ('asset_derivative_long', 'liquidated_short_volume', 'coins', 'Short positions liquidated in the candle (forced buys). As liquidated_long_volume.'),
 ('asset_derivative_long', 'ingestion_time', 'timestamp UTC', 'When the row was written.'),
 ('asset_derivative_long', 'contract_key', NULL, 'asset_derivative_contract.'),
 ('asset_derivative_long', 'timeframe', NULL, '15m, 30m, 1h, 4h or 1D: the candle''s length. Never sum one timeframe into another: a longer one reaches further back.');

GRANT SELECT ON asset_derivative_long TO asset_reader, asset_loader;
GRANT INSERT, UPDATE, DELETE ON asset_derivative_long TO asset_loader;
