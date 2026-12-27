-- EXEC-ASSET-DERIVATIVES (the user 2026-12-27: "Menggunakan data live 5 menit saja", "Mulai data 5 menit"): the derivatives per 5 minutes, the base of
-- the Terminal's indicators. The hours of asset_derivative_1h, asset_taker_1h and asset_liquidation_1h are summed from them where both exist
-- (Binance's 5m files add up to its 1h files to 6e-16, 16 contract and pair months). Expand-only.
-- Size estimate (Part A 25): 10 coins from their first day, 3.6 million futures rows x 245 bytes and 2.6 million spot rows x 135: about 1.2 GB, then
-- 0.35 GB a year. Every further coin adds up to 0.2 GB; all 322 would be about 35 GB and need a decision first (the loader stops above 40 GB).

CREATE TABLE asset_derivative_5m (
  bar_time               timestamptz NOT NULL CHECK (extract(epoch FROM bar_time)::bigint % 300 = 0),
  open                   double precision NOT NULL CHECK (open > 0),
  high                   double precision NOT NULL,
  low                    double precision NOT NULL CHECK (low > 0),
  close                  double precision NOT NULL CHECK (close > 0),
  volume                 double precision NOT NULL CHECK (volume > 0),
  volume_usdt            double precision CHECK (volume_usdt >= 0),
  taker_buy_volume       double precision CHECK (taker_buy_volume >= 0),
  taker_buy_usdt         double precision CHECK (taker_buy_usdt >= 0),
  open_interest          double precision CHECK (open_interest > 0),
  open_interest_usdt     double precision CHECK (open_interest_usdt > 0),
  global_account_ratio   double precision CHECK (global_account_ratio > 0),
  top_account_ratio      double precision CHECK (top_account_ratio > 0),
  top_position_ratio     double precision CHECK (top_position_ratio > 0),
  funding_rate           double precision,
  liquidated_long_volume   double precision CHECK (liquidated_long_volume >= 0),
  liquidated_short_volume  double precision CHECK (liquidated_short_volume >= 0),
  liquidated_long_usdt     double precision CHECK (liquidated_long_usdt >= 0),
  liquidated_short_usdt    double precision CHECK (liquidated_short_usdt >= 0),
  ingestion_time         timestamptz NOT NULL DEFAULT statement_timestamp(),
  contract_key           integer NOT NULL REFERENCES asset_derivative_contract ON DELETE CASCADE,
  trades                 integer CHECK (trades >= 0),
  PRIMARY KEY (contract_key, bar_time),
  CHECK (low <= open AND low <= close AND high >= open AND high >= close),
  CHECK (taker_buy_volume <= volume),
  CHECK ((liquidated_long_volume IS NULL) = (liquidated_short_volume IS NULL))
);

CREATE TABLE asset_taker_5m (
  bar_time          timestamptz NOT NULL CHECK (extract(epoch FROM bar_time)::bigint % 300 = 0),
  volume            double precision NOT NULL CHECK (volume > 0),
  taker_buy_volume  double precision NOT NULL CHECK (taker_buy_volume >= 0),
  volume_usdt       double precision NOT NULL CHECK (volume_usdt >= 0),
  taker_buy_usdt    double precision NOT NULL CHECK (taker_buy_usdt >= 0),
  ingestion_time    timestamptz NOT NULL DEFAULT statement_timestamp(),
  asset_key         integer NOT NULL,
  venue_key         integer NOT NULL,
  trades            integer NOT NULL CHECK (trades >= 0),
  PRIMARY KEY (asset_key, bar_time),
  CHECK (taker_buy_volume <= volume)
);

ALTER TABLE asset_derivative_log DROP CONSTRAINT asset_derivative_log_dataset_check,
  ADD CONSTRAINT asset_derivative_log_dataset_check CHECK (dataset = ANY (ARRAY['FUTURES_1H', 'FUNDING', 'SPOT_TAKER_1H', 'FUTURES_5M', 'SPOT_TAKER_5M']));

INSERT INTO table_catalog VALUES
 ('asset_derivative_5m', 'Perpetual futures per 5 minutes: candle, volume, taker buy (HAKA), open interest OI, long/short ratios, running funding rate and liquidations of a contract. Closed candles only.', 'contract_key, bar_time', 'ACTIVITY_ONLY',
  'bar_time: the open of the candle, UTC. Prices, volumes and liquidations cover [bar_time, +5 min); open interest, ratios and funding rate are readings at its close. Candles after the last SUCCESS cutoff in asset_derivative_log are live; the daily file replaces them the day after and adds the top trader ratios'),
 ('asset_taker_5m', 'Spot taker buy volume (HAKA) per 5 minutes, for the assets whose spot price comes from Binance. The base of the spot CVD.', 'asset_key, bar_time', 'ACTIVITY_ONLY', 'bar_time: the open of the candle, UTC. No row: nothing traded');
INSERT INTO column_catalog
 SELECT 'asset_derivative_5m', column_name, unit, replace(replace(description, 'the hour', 'the candle'), 'A live hour', 'A live candle') FROM column_catalog WHERE table_name = 'asset_derivative_1h'
 UNION ALL SELECT 'asset_taker_5m', column_name, unit, replace(description, 'the hour', 'the candle') FROM column_catalog WHERE table_name = 'asset_taker_1h';
INSERT INTO column_catalog VALUES
 ('asset_derivative_5m', 'funding_rate', 'fraction (0.0001 = 0.01 %)', 'The running funding rate at the close of the candle: what the next settlement would charge now. It moves until the settlement; what was paid is asset_funding_rate. NULL: not recorded (TradingView has it since 2026-11-30, the live service since it runs).'),
 ('asset_derivative_5m', 'liquidated_long_volume', 'coins', 'Long positions liquidated (forced sells). 0: none. NULL: not recorded (TradingView has them since mid November 2026). Binance publishes at most one liquidation per contract and second, so the real figure can be higher.'),
 ('asset_derivative_5m', 'liquidated_short_volume', 'coins', 'Short positions liquidated (forced buys). As liquidated_long_volume.'),
 ('asset_derivative_5m', 'liquidated_long_usdt', 'USDT', 'Value of liquidated_long_volume at the average fill price. NULL also when the figure comes from TradingView, which gives the volume only.'),
 ('asset_derivative_5m', 'liquidated_short_usdt', 'USDT', 'Value of liquidated_short_volume. NULL as liquidated_long_usdt.');

GRANT SELECT ON asset_derivative_5m, asset_taker_5m TO asset_reader, asset_loader;
GRANT INSERT, UPDATE, DELETE ON asset_derivative_5m, asset_taker_5m TO asset_loader;
