-- EXEC-CRYPTO-PAGES T2 (D7; the user 2026-12-25: "untuk kripto saja, kita cukup punya statistik. Yang mana relative
-- performance-nya itu dibandingkan dengan BTC USDT"): what a page needs to know about a class of assets, as data, so no
-- page writes "when the class is crypto": the name the class is shown by, and the asset its members are compared with
-- (a stock is compared with IHSG). A new class is a row here; asset_catalog.asset_class must name one.
-- Expand-only: no column or table is removed.

CREATE TABLE asset_class (
  asset_class         text PRIMARY KEY CHECK (asset_class ~ '^[A-Z][A-Z0-9]{1,11}$'),
  class_name          text NOT NULL CHECK (btrim(class_name) <> ''),
  -- an asset_catalog.asset_id of the class, or NULL for none. Not a foreign key: the class is named before its assets are
  -- listed (an empty database), and the publisher writes a benchmark only for an asset it publishes
  benchmark_asset_id  text,
  CHECK (benchmark_asset_id IS NULL OR benchmark_asset_id LIKE asset_class || ':%')
);
INSERT INTO asset_class VALUES ('CRYPTO', 'Crypto', 'CRYPTO:BTC');
ALTER TABLE asset_catalog ADD CONSTRAINT asset_catalog_class FOREIGN KEY (asset_class) REFERENCES asset_class;

INSERT INTO table_catalog VALUES
 ('asset_class', 'How a class of assets is named on a page and the asset its members are compared with. Read by apps/asset-publisher into every manifest (instrument.market, instrument.benchmark).', 'asset_class', 'NOT_APPLICABLE', NULL);
INSERT INTO column_catalog VALUES
 ('asset_class', 'asset_class', NULL, 'The class, the part of asset_id before the colon (CRYPTO).'),
 ('asset_class', 'class_name', NULL, 'The class as a page names it (Crypto): the market in the search and its group.'),
 ('asset_class', 'benchmark_asset_id', NULL, 'The asset a member of the class is compared with (Relative performance; CRYPTO:BTC), or NULL for none. The benchmark itself is compared with nothing.');

GRANT SELECT ON asset_class TO asset_reader, asset_loader;
