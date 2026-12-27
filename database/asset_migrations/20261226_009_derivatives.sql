-- EXEC-ASSET-DERIVATIVES (the user 2026-12-26: "Go dengan CVD spot", "Daftar OK, lanjut kode"): the hourly history of the coins' perpetual
-- contracts on Binance (candles, taker buy, open interest, long/short ratios, funding) and the taker buy of their spot pairs.
-- Tables of their own, not columns of asset_price: another contract, another rhythm. Expand-only.
-- Size estimate (Part A 25), bytes per row measured with 10 coins: 8.7 million contract hours x 188 bytes, 8.8 million spot hours x 126 and
-- 1.4 million settlements x 92: about 2.9 GB on a 50 GB disk; the loader stops above 40 GB. What can be computed (taker sell, delta, CVD) is a view.

CREATE TABLE asset_derivative_contract (
  contract_key    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asset_key       integer NOT NULL REFERENCES asset_catalog,
  venue           text NOT NULL,
  contract        text NOT NULL,
  quote_currency  text NOT NULL,
  multiplier      integer NOT NULL CHECK (multiplier > 0),
  history_since   timestamptz,
  status          text NOT NULL DEFAULT 'new' CHECK (status = ANY (ARRAY['new', 'active', 'held'])),
  status_reason   text,
  UNIQUE (venue, contract),
  UNIQUE (asset_key, venue),
  CHECK (status <> 'held' OR status_reason IS NOT NULL),
  CHECK (status <> 'active' OR history_since IS NOT NULL)
);

CREATE TABLE asset_derivative_1h (
  bar_time               timestamptz NOT NULL,
  open                   double precision NOT NULL CHECK (open > 0),
  high                   double precision NOT NULL,
  low                    double precision NOT NULL CHECK (low > 0),
  close                  double precision NOT NULL CHECK (close > 0),
  volume                 double precision NOT NULL CHECK (volume > 0),
  volume_usdt            double precision NOT NULL CHECK (volume_usdt >= 0),
  taker_buy_volume       double precision NOT NULL CHECK (taker_buy_volume >= 0),
  taker_buy_usdt         double precision NOT NULL CHECK (taker_buy_usdt >= 0),
  open_interest          double precision CHECK (open_interest > 0),
  open_interest_usdt     double precision CHECK (open_interest_usdt > 0),
  global_account_ratio   double precision CHECK (global_account_ratio > 0),
  top_account_ratio      double precision CHECK (top_account_ratio > 0),
  top_position_ratio     double precision CHECK (top_position_ratio > 0),
  ingestion_time         timestamptz NOT NULL DEFAULT statement_timestamp(),
  contract_key           integer NOT NULL REFERENCES asset_derivative_contract ON DELETE CASCADE,
  trades                 integer NOT NULL CHECK (trades >= 0),
  PRIMARY KEY (contract_key, bar_time),
  CHECK (low <= open AND low <= close AND high >= open AND high >= close),
  CHECK (taker_buy_volume <= volume)
);

CREATE TABLE asset_funding_rate (
  funding_time    timestamptz NOT NULL,
  rate            double precision NOT NULL,
  ingestion_time  timestamptz NOT NULL DEFAULT statement_timestamp(),
  contract_key    integer NOT NULL REFERENCES asset_derivative_contract ON DELETE CASCADE,
  interval_hours  smallint NOT NULL CHECK (interval_hours > 0),
  PRIMARY KEY (contract_key, funding_time)
);

CREATE TABLE asset_taker_1h (
  bar_time          timestamptz NOT NULL,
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

CREATE TABLE asset_derivative_log (
  load_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id        text NOT NULL,
  asset_key     integer NOT NULL REFERENCES asset_catalog,
  dataset       text NOT NULL CHECK (dataset = ANY (ARRAY['FUTURES_1H', 'FUNDING', 'SPOT_TAKER_1H'])),
  source        text NOT NULL,
  cutoff        timestamptz NOT NULL,
  status        text NOT NULL CHECK (status = ANY (ARRAY['SUCCESS', 'EMPTY', 'HELD', 'FAILED'])),
  rows_written  integer NOT NULL DEFAULT 0,
  first_time    timestamptz,
  last_time     timestamptz,
  facts         jsonb NOT NULL DEFAULT '{}',
  error         text,
  seconds       real,
  finished_at   timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX asset_derivative_log_series ON asset_derivative_log (asset_key, dataset, finished_at DESC);

CREATE TABLE asset_derivative_quality (
  asset_key            integer NOT NULL REFERENCES asset_catalog,
  dataset              text NOT NULL CHECK (dataset = ANY (ARRAY['FUTURES_1H', 'SPOT_TAKER_1H'])),
  month                date NOT NULL,
  hours_expected       integer NOT NULL,
  hours                integer NOT NULL,
  open_interest_hours  integer,
  global_hours         integer,
  top_trader_hours     integer,
  status               text NOT NULL CHECK (status = ANY (ARRAY['COMPLETE', 'INCOMPLETE'])),
  remark               text,
  checked_at           timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (asset_key, dataset, month),
  CHECK (status = 'COMPLETE' OR remark IS NOT NULL)
);

-- a row as a person reads it; no running total here, so a filter on time reads only the rows it names
CREATE VIEW asset_derivative_view AS
SELECT c.asset_id, c.symbol, k.venue, k.contract, d.bar_time, d.open, d.high, d.low, d.close, d.volume, d.volume_usdt, d.trades,
       d.taker_buy_volume, d.volume - d.taker_buy_volume AS taker_sell_volume, d.taker_buy_usdt, d.volume_usdt - d.taker_buy_usdt AS taker_sell_usdt,
       d.open_interest, d.open_interest_usdt, d.global_account_ratio, d.top_account_ratio, d.top_position_ratio,
       -- the short side of each ratio in percent (the user 2026-12-26, asked for "short interest"): long / short = r, so short = 1 / (1 + r)
       100 / (1 + d.global_account_ratio) AS global_short_pct, 100 / (1 + d.top_account_ratio) AS top_account_short_pct,
       100 / (1 + d.top_position_ratio) AS top_position_short_pct, d.contract_key
FROM asset_derivative_1h d JOIN asset_derivative_contract k USING (contract_key) JOIN asset_catalog c USING (asset_key);

-- CVD: the running sum of taker buy minus taker sell from the series' first hour. The futures and the spot figure are two different ones: a
-- reader names `market`. A filter on asset_id reaches the tables; one on bar_time does not, since the sum needs the hours before it.
CREATE VIEW asset_cvd_view AS
SELECT c.asset_id, 'FUTURES'::text AS market, d.bar_time, 2 * d.taker_buy_volume - d.volume AS delta, 2 * d.taker_buy_usdt - d.volume_usdt AS delta_usdt,
       sum(2 * d.taker_buy_volume - d.volume) OVER w AS cvd, sum(2 * d.taker_buy_usdt - d.volume_usdt) OVER w AS cvd_usdt
FROM asset_derivative_1h d JOIN asset_derivative_contract k USING (contract_key) JOIN asset_catalog c USING (asset_key)
WINDOW w AS (PARTITION BY c.asset_id ORDER BY d.bar_time)
UNION ALL
SELECT c.asset_id, 'SPOT', t.bar_time, 2 * t.taker_buy_volume - t.volume, 2 * t.taker_buy_usdt - t.volume_usdt,
       sum(2 * t.taker_buy_volume - t.volume) OVER w, sum(2 * t.taker_buy_usdt - t.volume_usdt) OVER w
FROM asset_taker_1h t JOIN asset_catalog c USING (asset_key)
WINDOW w AS (PARTITION BY c.asset_id ORDER BY t.bar_time);

INSERT INTO table_catalog VALUES
 ('asset_derivative_contract', 'The perpetual futures contract of an asset on an exchange (Binance USD-M first).', 'contract_key', 'NOT_APPLICABLE', 'history_since: the first hour that belongs to this asset, UTC'),
 ('asset_derivative_1h', 'Perpetual futures per hour: candle, volume, taker buy (HAKA), open interest OI and long/short ratios of a contract. Closed hours only.', 'contract_key, bar_time', 'ACTIVITY_ONLY', 'bar_time: the open of the hour, UTC. Prices, volumes and trades cover the hour; open interest and the ratios are the reading at its close (bar_time + 1 hour). No row: no trade in that hour'),
 ('asset_funding_rate', 'Funding rate of a perpetual contract, one row per settlement.', 'contract_key, funding_time', 'DENSE', 'funding_time: the settlement, UTC, to the minute. Binance publishes a month after it ends'),
 ('asset_taker_1h', 'Spot taker buy volume (HAKA) per hour, for the assets whose spot price comes from Binance. The base of the spot CVD.', 'asset_key, bar_time', 'ACTIVITY_ONLY', 'bar_time: the open of the hour, UTC; the same hours as asset_price 1h of the same pair'),
 ('asset_derivative_log', 'One row per series loaded (asset, data set). A stopped job continues from it.', 'load_id', 'NOT_APPLICABLE', NULL),
 ('asset_derivative_quality', 'Completeness of the hourly derivatives and spot taker data per asset and month.', 'asset_key, dataset, month', 'DENSE', 'month: its first day, UTC');
INSERT INTO column_catalog VALUES
 ('asset_derivative_contract', 'contract', NULL, 'The contract as the exchange names it (1000PEPEUSDT).'),
 ('asset_derivative_contract', 'multiplier', 'coins per contract unit', 'Coins in one unit of the contract: 1000 for 1000PEPEUSDT. The stored prices and amounts are already per one coin.'),
 ('asset_derivative_contract', 'history_since', NULL, 'The first hour kept. Later than the contract''s first file when its code was used by another coin before (LITUSDT, PUMPUSDT).'),
 ('asset_derivative_contract', 'status', NULL, 'new: not loaded yet; active: loaded; held: its price does not follow the asset''s own, nothing is stored (status_reason says why).'),
 ('asset_derivative_1h', 'open', 'USDT per coin', 'First traded price of the contract in the hour.'),
 ('asset_derivative_1h', 'high', 'USDT per coin', 'Highest traded price.'),
 ('asset_derivative_1h', 'low', 'USDT per coin', 'Lowest traded price.'),
 ('asset_derivative_1h', 'close', 'USDT per coin', 'Last traded price.'),
 ('asset_derivative_1h', 'volume', 'coins', 'Traded volume of the contract, buys and sells once.'),
 ('asset_derivative_1h', 'volume_usdt', 'USDT', 'Traded value.'),
 ('asset_derivative_1h', 'trades', 'trades', 'Number of trades. Not split into buys and sells.'),
 ('asset_derivative_1h', 'taker_buy_volume', 'coins', 'Volume bought at the ask (taker buy, HAKA). Taker sell (HAKI) = volume - taker_buy_volume; the two always add up to volume.'),
 ('asset_derivative_1h', 'taker_buy_usdt', 'USDT', 'Value bought at the ask.'),
 ('asset_derivative_1h', 'open_interest', 'coins', 'Open positions (one side) at the close of the hour. NULL: the source has no reading at that moment.'),
 ('asset_derivative_1h', 'open_interest_usdt', 'USDT', 'Value of the open positions at the close of the hour. NULL as open_interest.'),
 ('asset_derivative_1h', 'global_account_ratio', 'ratio', 'Global long/short ratio: accounts net long / accounts net short, all traders, at the close of the hour. 1 = equal. NULL: no reading. asset_derivative_view gives the short share in percent (short interest): global_short_pct = 100 / (1 + ratio).'),
 ('asset_derivative_1h', 'top_account_ratio', 'ratio', 'Top trader long/short ratio by accounts (the 20 % largest by margin), at the close of the hour. NULL: no reading; Binance''s files are empty for most of 2022-01-22 to mid December 2022.'),
 ('asset_derivative_1h', 'top_position_ratio', 'ratio', 'Top trader long/short ratio by position size, at the close of the hour. NULL as top_account_ratio.'),
 ('asset_funding_rate', 'rate', 'fraction (0.0001 = 0.01 %)', 'Paid by longs to shorts when positive, by shorts to longs when negative, once per settlement. Not annualised.'),
 ('asset_funding_rate', 'interval_hours', 'hours', 'Hours the rate covers (8, 4, 1 and others); it changes over time for a contract, so compare rates per hour.'),
 ('asset_taker_1h', 'volume', 'coins', 'Traded volume of the spot pair in the hour, in today''s unit of the coin as asset_price.'),
 ('asset_taker_1h', 'taker_buy_volume', 'coins', 'Spot volume bought at the ask (taker buy, HAKA). Taker sell (HAKI) = volume - taker_buy_volume.'),
 ('asset_taker_1h', 'volume_usdt', 'quote currency (asset_venue.quote_currency)', 'Traded value.'),
 ('asset_taker_1h', 'taker_buy_usdt', 'quote currency (asset_venue.quote_currency)', 'Value bought at the ask.'),
 ('asset_taker_1h', 'trades', 'trades', 'Number of trades.'),
 ('asset_derivative_log', 'facts', NULL, 'What the check counted: days compared, days off, readings missing.'),
 ('asset_derivative_quality', 'hours_expected', 'hours', 'Hours of the month between the series'' first and last hour.'),
 ('asset_derivative_quality', 'top_trader_hours', 'hours', 'Hours with both top trader ratios.');

GRANT SELECT ON asset_derivative_contract, asset_derivative_1h, asset_funding_rate, asset_taker_1h, asset_derivative_log, asset_derivative_quality,
  asset_derivative_view, asset_cvd_view TO asset_reader, asset_loader;
GRANT INSERT, UPDATE, DELETE ON asset_derivative_contract, asset_derivative_1h, asset_funding_rate, asset_taker_1h, asset_derivative_log,
  asset_derivative_quality TO asset_loader;
