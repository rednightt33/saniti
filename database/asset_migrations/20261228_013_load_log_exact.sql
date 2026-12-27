-- UD963 (the user 2026-12-28: "Setuju semua saran, kerjakan"): the load log's word for a stored candle written as the exchange's own (apps/asset-price-loader/exact.py). Text only.
UPDATE column_catalog SET description = 'backfill and daily: read from TradingView; archive: the part older than TradingView gives, read from the exchange''s own public archive; '
  || 'exact: stored candles whose price was not the exchange''s own, written as the exchange gives them today.'
WHERE table_name = 'asset_load_log' AND column_name = 'mode';
