-- EXEC-NEW-LISTINGS N1 (UD667, user go 2026-12-27: "Tambahkan ketiganya"): three stocks that trade on IDX and were not in
-- IDX_Stock_Universe (ERRORS M1465): BUAT (listed 2026-12-09), ANDA (listed 2026-12-15) and WSKT (trading again since
-- 2026-12-23, after its suspension of 2023-05-08).
-- Name, ISIN, type, TV_Sector and TV_Industry come from the TradingView scanner (read 2026-12-27). Sector and Industry are the
-- IDX classification in the words the list already uses:
-- * ANDA Energy / Oil, Gas & Coal Support (Bisnis, Kabarbursa: energy, oil, gas & coal equipment & services; as PTRO, DOID);
-- * BUAT Consumer Non-Cyclicals / Personal Care Products (Kabarbursa: consumer primary, body care products; KSEI "cosmetics
--   and household"; Kontan differs: basic and chemical industry), told to the user;
-- * WSKT Infrastructures / Building Construction (as ADHI, PTPP, WEGE).
-- Universe_Equity_Description keeps its own order of the two columns: Sector holds the industry, Industry the sector.
-- IDX_Stock_Universe_History rows are written by the capture trigger.
-- Rollback: DELETE the three tickers from Universe_Equity_Description and IDX_Stock_Universe (the trigger records it).
BEGIN;
SET LOCAL lock_timeout = '10s';

DO $pre$
DECLARE n int;
BEGIN
    SELECT count(*) INTO n FROM public."IDX_Stock_Universe" WHERE "Ticker" IN ('BUAT', 'ANDA', 'WSKT');
    IF n <> 0 THEN RAISE EXCEPTION '% of the 3 tickers already in IDX_Stock_Universe', n; END IF;
    SELECT count(*) INTO n FROM public."Universe_Equity_Description" WHERE "Ticker" IN ('BUAT', 'ANDA', 'WSKT');
    IF n <> 0 THEN RAISE EXCEPTION '% of the 3 tickers already in Universe_Equity_Description', n; END IF;
    SELECT count(DISTINCT ("Sector", "Industry")) INTO n FROM public."IDX_Stock_Universe"
    WHERE ("Sector", "Industry") IN (('Consumer Non-Cyclicals', 'Personal Care Products'),
        ('Energy', 'Oil, Gas & Coal Support'), ('Infrastructures', 'Building Construction'));
    IF n <> 3 THEN RAISE EXCEPTION 'only % of the 3 sector and industry pairs exist in the list', n; END IF;
END
$pre$;

INSERT INTO public."IDX_Stock_Universe" ("Region", "Country", "Company Name", "Ticker", "Exchange", "TradingView Symbol",
    "TradingView URL", "Security Type", "Type Specs", "Is Common Stock", "TradingView Country", "Currency",
    "Fundamental Currency", "ISIN", "Sector", "Industry") VALUES
('Asia', 'Indonesia', 'PT Bumi Atsiri Prima Tbk', 'BUAT', 'IDX', 'IDX:BUAT', 'https://www.tradingview.com/symbols/IDX-BUAT/', 'stock', 'common', 'Yes', 'Indonesia', 'IDR', 'IDR', 'ID1000215809', 'Consumer Non-Cyclicals', 'Personal Care Products'),
('Asia', 'Indonesia', 'PT Andalan Artha Primanusa Tbk', 'ANDA', 'IDX', 'IDX:ANDA', 'https://www.tradingview.com/symbols/IDX-ANDA/', 'stock', 'common', 'Yes', 'Indonesia', 'IDR', 'IDR', 'ID1000215908', 'Energy', 'Oil, Gas & Coal Support'),
('Asia', 'Indonesia', 'PT Waskita Karya (Persero) Tbk Class B', 'WSKT', 'IDX', 'IDX:WSKT', 'https://www.tradingview.com/symbols/IDX-WSKT/', 'stock', 'common', 'Yes', 'Indonesia', 'IDR', 'IDR', 'ID1000126105', 'Infrastructures', 'Building Construction');

INSERT INTO public."Universe_Equity_Description" ("Region", "Market", "Country", "Exchange", "Ticker", "Company_Name",
    "TV_Sector", "TV_Industry", "ISIN", "Sector", "Industry") VALUES
('Asia', 'Emerging', 'Indonesia', 'IDX', 'BUAT', 'PT Bumi Atsiri Prima Tbk', 'Distribution Services', 'Wholesale Distributors', 'ID1000215809', 'Personal Care Products', 'Consumer Non-Cyclicals'),
('Asia', 'Emerging', 'Indonesia', 'IDX', 'ANDA', 'PT Andalan Artha Primanusa Tbk', 'Energy Minerals', 'Coal', 'ID1000215908', 'Oil, Gas & Coal Support', 'Energy'),
('Asia', 'Emerging', 'Indonesia', 'IDX', 'WSKT', 'PT Waskita Karya (Persero) Tbk Class B', 'Industrial Services', 'Engineering & Construction', 'ID1000126105', 'Building Construction', 'Infrastructures');

DO $post$
DECLARE n int; h int; e int;
BEGIN
    SELECT count(*) INTO n FROM public."IDX_Stock_Universe" WHERE "Ticker" IN ('BUAT', 'ANDA', 'WSKT') AND "Security Type" = 'stock';
    SELECT count(*) INTO h FROM public."IDX_Stock_Universe_History" WHERE "Ticker" IN ('BUAT', 'ANDA', 'WSKT') AND valid_to IS NULL;
    SELECT count(*) INTO e FROM public."Universe_Equity_Description" WHERE "Ticker" IN ('BUAT', 'ANDA', 'WSKT');
    IF n <> 3 OR h <> 3 OR e <> 3 THEN
        RAISE EXCEPTION 'postcheck: universe %, open history %, descriptions %', n, h, e;
    END IF;
END
$post$;

COMMIT;
