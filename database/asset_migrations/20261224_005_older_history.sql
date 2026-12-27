-- EXEC-ASSET-DOOR UD567 (the user 2026-12-24: "Boleh, isi riwayat lama dari arsip Binance"): the 5m partitions of the years before 2026, so the
-- older history does not pile up in the default partition. The few rows already there move into them.
-- Size estimate (Part A 25): at most 160 million rows of the Binance archive x ~151 bytes = 24 GB of the 50 GB disk; stops above 40 GB.
CREATE TEMP TABLE moving ON COMMIT DROP AS SELECT * FROM asset_price_5m_other WHERE bar_time >= '2016-01-01 00:00+00' AND bar_time < '2026-01-01 00:00+00';
DELETE FROM asset_price_5m_other WHERE bar_time >= '2016-01-01 00:00+00' AND bar_time < '2026-01-01 00:00+00';
DO $$ BEGIN
  FOR y IN 2016..2025 LOOP
    EXECUTE format('CREATE TABLE asset_price_5m_%s PARTITION OF asset_price_5m FOR VALUES FROM (%L) TO (%L)', y, y || '-01-01 00:00+00', (y + 1) || '-01-01 00:00+00');
  END LOOP;
END $$;
INSERT INTO asset_price (bar_time, open, high, low, close, volume, ingestion_time, asset_key, venue_key, timeframe)
SELECT bar_time, open, high, low, close, volume, ingestion_time, asset_key, venue_key, timeframe FROM moving;
UPDATE column_catalog SET description = 'SUCCESS, EMPTY (no candle), FAILED (taken again), HELD (a check refused the series and nothing was written; error says which).'
WHERE table_name = 'asset_load_log' AND column_name = 'status';
INSERT INTO column_catalog VALUES
 ('asset_load_log', 'mode', NULL, 'backfill and daily: read from TradingView; archive: the part older than TradingView gives, read from the exchange''s own public archive.');
