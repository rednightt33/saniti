-- EXEC-CRYPTO-PAGES T1 (D2; the user 2026-12-24: "Go langkah 2"): one code rule for every asset, and how an exchange writes
-- its own name. Expand-only: no column or table is removed.

-- 1. asset_id is CLASS:CODE, the class 2 to 12 and the code 1 to 12 capital letters and digits (the rule a page, a URL
--    and a file name share: apps/edge-bff/catalog/instrument_codes.json `asset`). An id outside it (a symbol in another
--    script, or the ".<id>" of a second coin with the same ticker) takes the source's own id: CRYPTO:CMC<id>. The
--    asset's own writing stays in `symbol`.
UPDATE asset_catalog SET asset_id = asset_class || ':CMC' || cmc_id
WHERE asset_id !~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$' AND cmc_id IS NOT NULL;
ALTER TABLE asset_catalog ADD CONSTRAINT asset_catalog_asset_id_code CHECK (asset_id ~ '^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$');

-- 2. The exchange's name as it writes it, for a page (a new exchange is a row with its name).
ALTER TABLE asset_venue_tier ADD COLUMN venue_name text;
UPDATE asset_venue_tier t SET venue_name = n.name
FROM (VALUES ('BINANCE', 'Binance'), ('BYBIT', 'Bybit'), ('KUCOIN', 'KuCoin'), ('OKX', 'OKX'), ('GATE', 'Gate'), ('KRAKEN', 'Kraken'),
             ('BITGET', 'Bitget'), ('MEXC', 'MEXC'), ('HTX', 'HTX'), ('CRYPTOCOM', 'Crypto.com'), ('COINBASE', 'Coinbase')) AS n(venue, name)
WHERE t.venue = n.venue;
ALTER TABLE asset_venue_tier ALTER COLUMN venue_name SET NOT NULL;

INSERT INTO column_catalog VALUES
 ('asset_venue_tier', 'venue_name', NULL, 'The exchange''s name as it writes it itself (Binance, Crypto.com), for a page.'),
 ('asset_catalog', 'asset_id', NULL, 'CLASS:CODE, the class 2 to 12 and the code 1 to 12 capital letters and digits: the symbol when it fits and no higher ranked asset of the class holds it, else the source''s id (CRYPTO:CMC<id>). The asset''s name in files, URLs and pages; symbol keeps its own writing.')
ON CONFLICT (table_name, column_name) DO UPDATE SET description = EXCLUDED.description;
