-- EXEC-ASSET-DOOR F1 (the user 2026-12-24: "Go F0 sampai F2"). The first schema of Postgres-Assets: the prices of every asset
-- class but IDX stocks, crypto first. A database of its own (UD547); the IDX Postgres is not touched.
-- Size estimate (Part A 25): at most 67 million rows of the backfill x ~130 bytes with the index = 8-10 GB.
-- Prices are double precision, not numeric(24,8): PEPE trades at 0.00000392 and HTX quotes 3.911954e-06.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'asset_loader') THEN CREATE ROLE asset_loader NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'asset_reader') THEN CREATE ROLE asset_reader NOLOGIN; END IF;
END $$;

CREATE TABLE asset_catalog (
  asset_key      integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asset_id       text NOT NULL UNIQUE CHECK (asset_id = upper(asset_id) AND asset_id LIKE asset_class || ':%'),
  asset_class    text NOT NULL CHECK (asset_class ~ '^[A-Z][A-Z0-9_]{1,39}$'),
  symbol         text NOT NULL,
  name           text NOT NULL,
  categories     text[] NOT NULL DEFAULT '{}',
  calendar       text NOT NULL,
  tv_id          text,
  cmc_id         integer,
  history_since  timestamptz,
  status         text NOT NULL CHECK (status = ANY (ARRAY['active', 'skipped'])),
  status_reason  text,
  added_at       timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (asset_class, cmc_id),
  CHECK (status = 'active' OR status_reason IS NOT NULL)
);

CREATE TABLE asset_venue_tier (
  asset_class text NOT NULL,
  venue       text NOT NULL,
  tier_rank   smallint NOT NULL,
  quotes      text[] NOT NULL,
  PRIMARY KEY (asset_class, venue),
  UNIQUE (asset_class, tier_rank)
);

CREATE TABLE asset_venue (
  venue_key          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asset_key          integer NOT NULL REFERENCES asset_catalog,
  venue              text NOT NULL,
  venue_symbol       text NOT NULL,
  quote_currency     text NOT NULL,
  role               text NOT NULL CHECK (role = ANY (ARRAY['primary', 'prefix', 'alternate'])),
  first_daily_bar    timestamptz,
  used_from          timestamptz,
  used_to            timestamptz,
  stitch_gap_pct     double precision,
  stitch_overlap_days smallint,
  stitch_status      text CHECK (stitch_status = ANY (ARRAY['ok', 'flagged', 'held', 'unchecked'])),
  UNIQUE (asset_key, venue_symbol),
  CHECK ((role = 'prefix') = (stitch_status IS NOT NULL))
);
CREATE UNIQUE INDEX asset_venue_one_primary ON asset_venue (asset_key) WHERE role = 'primary';
CREATE UNIQUE INDEX asset_venue_one_prefix ON asset_venue (asset_key) WHERE role = 'prefix';

CREATE TABLE crypto_cmc_snapshot (
  taken_at           timestamptz NOT NULL,
  cmc_id             integer NOT NULL,
  cmc_rank           integer NOT NULL,
  symbol             text NOT NULL,
  name               text NOT NULL,
  slug               text,
  tags               text[] NOT NULL DEFAULT '{}',
  price_usd          double precision,
  market_cap_usd     double precision,
  circulating_supply double precision,
  source             text NOT NULL,
  PRIMARY KEY (taken_at, cmc_id),
  UNIQUE (taken_at, cmc_rank)
);

CREATE TABLE asset_price (
  bar_time       timestamptz NOT NULL,
  open           double precision NOT NULL CHECK (open > 0),
  high           double precision NOT NULL,
  low            double precision NOT NULL CHECK (low > 0),
  close          double precision NOT NULL CHECK (close > 0),
  volume         double precision CHECK (volume >= 0),
  ingestion_time timestamptz NOT NULL DEFAULT statement_timestamp(),
  asset_key      integer NOT NULL,
  venue_key      integer NOT NULL,
  timeframe      text NOT NULL CHECK (timeframe = ANY (ARRAY['5m', '15m', '30m', '1h', '4h', '1D', '1W', '1M'])),
  PRIMARY KEY (asset_key, timeframe, bar_time),
  CHECK (low <= open AND low <= close AND high >= open AND high >= close)
) PARTITION BY LIST (timeframe);
CREATE TABLE asset_price_5m PARTITION OF asset_price FOR VALUES IN ('5m') PARTITION BY RANGE (bar_time);
CREATE TABLE asset_price_5m_2026 PARTITION OF asset_price_5m FOR VALUES FROM ('2026-01-01 00:00+00') TO ('2027-01-01 00:00+00');
CREATE TABLE asset_price_5m_2027 PARTITION OF asset_price_5m FOR VALUES FROM ('2027-01-01 00:00+00') TO ('2028-01-01 00:00+00');
CREATE TABLE asset_price_5m_other PARTITION OF asset_price_5m DEFAULT;
CREATE TABLE asset_price_15m PARTITION OF asset_price FOR VALUES IN ('15m');
CREATE TABLE asset_price_30m PARTITION OF asset_price FOR VALUES IN ('30m');
CREATE TABLE asset_price_1h PARTITION OF asset_price FOR VALUES IN ('1h');
CREATE TABLE asset_price_4h PARTITION OF asset_price FOR VALUES IN ('4h');
CREATE TABLE asset_price_1d PARTITION OF asset_price FOR VALUES IN ('1D');
CREATE TABLE asset_price_1w PARTITION OF asset_price FOR VALUES IN ('1W');
CREATE TABLE asset_price_1mo PARTITION OF asset_price FOR VALUES IN ('1M');

CREATE VIEW asset_price_view AS
SELECT c.asset_id, c.asset_class, c.symbol, p.timeframe, p.bar_time, p.open, p.high, p.low, p.close, p.volume,
       v.venue, v.venue_symbol, v.quote_currency, p.ingestion_time
FROM asset_price p JOIN asset_catalog c USING (asset_key) JOIN asset_venue v ON v.venue_key = p.venue_key;

CREATE TABLE asset_price_quality (
  asset_class     text NOT NULL,
  timeframe       text NOT NULL,
  day             date NOT NULL,
  assets_expected integer NOT NULL,
  assets_with_bars integer NOT NULL,
  bars            bigint NOT NULL,
  bars_expected   bigint NOT NULL,
  status          text NOT NULL CHECK (status = ANY (ARRAY['COMPLETE', 'INCOMPLETE', 'UNCHECKED'])),
  remark          text,
  checked_at      timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (asset_class, timeframe, day)
);

CREATE TABLE asset_load_log (
  load_id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id       text NOT NULL,
  mode         text NOT NULL,
  asset_key    integer NOT NULL REFERENCES asset_catalog,
  venue_key    integer NOT NULL REFERENCES asset_venue,
  timeframe    text NOT NULL,
  cutoff       timestamptz NOT NULL,
  status       text NOT NULL CHECK (status = ANY (ARRAY['SUCCESS', 'EMPTY', 'FAILED'])),
  authenticated boolean NOT NULL,
  bars_fetched integer NOT NULL DEFAULT 0,
  bars_written integer NOT NULL DEFAULT 0,
  bars_invalid integer NOT NULL DEFAULT 0,
  first_bar    timestamptz,
  last_bar     timestamptz,
  stop_reason  text,
  error        text,
  seconds      real,
  finished_at  timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX asset_load_log_series ON asset_load_log (asset_key, timeframe, venue_key, finished_at DESC);

CREATE TABLE table_catalog (
  table_name  text PRIMARY KEY,
  description text NOT NULL,
  grain       text NOT NULL,
  row_presence text NOT NULL CHECK (row_presence = ANY (ARRAY['DENSE', 'ACTIVITY_ONLY', 'NOT_APPLICABLE'])),
  time_semantics text
);
CREATE TABLE column_catalog (
  table_name  text NOT NULL REFERENCES table_catalog,
  column_name text NOT NULL,
  unit        text,
  description text NOT NULL,
  PRIMARY KEY (table_name, column_name)
);

INSERT INTO table_catalog VALUES
 ('asset_catalog', 'One row per asset of any class (crypto first). Skipped assets stay listed with the reason.', 'asset_key', 'NOT_APPLICABLE', NULL),
 ('asset_venue_tier', 'The order of the exchanges per asset class and the accepted quote currencies, in order. Changing the order is a data change.', 'asset_class, venue', 'NOT_APPLICABLE', NULL),
 ('asset_venue', 'The exchange pairs of an asset. primary: the source now; prefix: the older exchange used before used_to; alternate: known, not used.', 'venue_key', 'NOT_APPLICABLE', NULL),
 ('crypto_cmc_snapshot', 'The CoinMarketCap top 600 by market cap as delivered at taken_at. Frozen; a new one only on the user''s order.', 'taken_at, cmc_id', 'NOT_APPLICABLE', 'taken_at: when the list was read, UTC'),
 ('asset_price', 'OHLCV candles of every asset and timeframe, closed candles only. Crypto: spot price on one exchange, in its quote currency.', 'asset_key, timeframe, bar_time', 'ACTIVITY_ONLY', 'bar_time: the open of the candle, UTC. Crypto trades 24/7; a day starts 00:00 UTC, a week on Monday. No row: no trade in that candle on that exchange, or before the source''s history'),
 ('asset_price_quality', 'Completeness per asset class, timeframe and UTC day.', 'asset_class, timeframe, day', 'DENSE', 'day: UTC'),
 ('asset_load_log', 'One row per series fetched (asset, exchange, timeframe). A stopped job continues from it.', 'load_id', 'NOT_APPLICABLE', NULL);
INSERT INTO column_catalog VALUES
 ('asset_price', 'asset_key', NULL, 'The asset (asset_catalog.asset_key); asset_price_view shows it as asset_id.'),
 ('asset_price', 'timeframe', NULL, '5m, 15m, 30m, 1h, 4h and 1D are read from the source; 1W and 1M are built from 1D.'),
 ('asset_price', 'bar_time', NULL, 'Open time of the candle, UTC.'),
 ('asset_price', 'open', 'quote currency (asset_venue.quote_currency)', 'First traded price. USDT and USDC prices are not converted to USD.'),
 ('asset_price', 'high', 'quote currency (asset_venue.quote_currency)', 'Highest traded price.'),
 ('asset_price', 'low', 'quote currency (asset_venue.quote_currency)', 'Lowest traded price.'),
 ('asset_price', 'close', 'quote currency (asset_venue.quote_currency)', 'Last traded price.'),
 ('asset_price', 'volume', 'units of the base asset (coins)', 'Volume on the row''s own exchange only, not all exchanges. It jumps where the exchange changes. NULL: the source gave none.'),
 ('asset_price', 'venue_key', NULL, 'The exchange pair the candle came from (asset_venue).'),
 ('asset_price', 'ingestion_time', NULL, 'When the row was written, set by the database.'),
 ('asset_venue', 'used_from', NULL, 'First candle time taken from this pair; NULL: from its first bar.'),
 ('asset_venue', 'used_to', NULL, 'Candles before this time come from this pair; NULL: still in use.'),
 ('asset_venue', 'stitch_gap_pct', '%', 'Median absolute difference of the daily close, prefix against primary, over up to 7 days from the switch.'),
 ('asset_venue', 'stitch_status', NULL, 'ok: gap at most 2 %; flagged: above 2 %, used and reported; held: above 50 %, the prefix is not loaded; unchecked: no common day, used and reported.'),
 ('asset_catalog', 'categories', NULL, 'CoinMarketCap tags of the snapshot (stablecoin, tokenized-stock, memes, ...).'),
 ('asset_catalog', 'status_reason', NULL, 'Why a skipped asset has no price.'),
 ('asset_catalog', 'history_since', NULL, 'The oldest daily bar asked for (10 years before the build).'),
 ('crypto_cmc_snapshot', 'market_cap_usd', 'USD', 'Market cap by CoinMarketCap at taken_at.'),
 ('crypto_cmc_snapshot', 'price_usd', 'USD', 'Price by CoinMarketCap at taken_at, over all exchanges.'),
 ('crypto_cmc_snapshot', 'circulating_supply', 'units of the base asset (coins)', 'Circulating supply at taken_at.');

GRANT USAGE ON SCHEMA public TO asset_loader, asset_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO asset_reader, asset_loader;
GRANT INSERT, UPDATE, DELETE ON asset_catalog, asset_venue_tier, asset_venue, crypto_cmc_snapshot, asset_price,
  asset_price_quality, asset_load_log TO asset_loader;
