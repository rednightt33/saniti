-- EXEC-CRYPTO-PAGES UD714 (the user 2026-12-26: "liat decimal di tradingview... kalau bisa decimal di samakan dengan yang ada
-- di price feed"): the decimals the source writes a pair's price with (UNIUSDT 3, BTCUSDT 2, PEPEUSDT 8), kept with the
-- pair, so a page writes a price as the source does instead of guessing from the prices it holds (ERRORS M1165).
-- Expand-only: a column that may be empty (the source gives none, or it has not been asked yet).

ALTER TABLE asset_venue ADD COLUMN price_decimals smallint CHECK (price_decimals BETWEEN 0 AND 18);

INSERT INTO column_catalog VALUES
 ('asset_venue', 'price_decimals', NULL, 'The decimals the source (TradingView, pricescale) writes a price of this pair with; read again every day for the pair in use. NULL: not asked yet, or a price that is not written in tenths (a future in 1/32).');
