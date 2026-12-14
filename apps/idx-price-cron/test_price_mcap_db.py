"""EXEC-MCAP M1/M2 (the user 2026-12-14: "1A 2A 3A 4A Jalankan.") against PostgreSQL: migrations 20261214_001/_002 on
the live shape of the price table (M0 job 81a26fe2), then the daily write of price_update.py: market values kept by a
recovery, dropped with a changed close, share history versions, the monitoring counts, the Feature 01 trigger, and a
failing market step that leaves the prices standing. Runs in a scratch database on PRICE_TEST_POSTGRES_URL's server."""
from __future__ import annotations

import os
import unittest
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path

import psycopg

import price_update as p

URL = os.environ.get('PRICE_TEST_POSTGRES_URL') or os.environ.get('UPDATER_TEST_POSTGRES_URL')
MIGRATIONS = [Path(__file__).resolve().parents[2] / f'database/migrations/{name}'
              for name in ('20261214_001_mcap_columns.sql', '20261214_002_mcap_validate_checks.sql')]
SCRATCH = 'mcap_price_test'
BASE = '''
DO $r$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN CREATE ROLE pgweb_reader; END IF;
END $r$;
CREATE TABLE public."Price_Stock_Indonesia_IDX"(company_name text NOT NULL, ticker varchar(12) NOT NULL,
 tradingview_symbol varchar NOT NULL, date date NOT NULL, open numeric NOT NULL, high numeric NOT NULL,
 low numeric NOT NULL, close numeric NOT NULL, volume numeric, source varchar NOT NULL, query_date date NOT NULL,
 timeframe varchar NOT NULL, ingestion_time timestamptz DEFAULT statement_timestamp(), market_code text NOT NULL,
 source_bar_time timestamptz, market_close_at timestamptz NOT NULL, is_final boolean NOT NULL DEFAULT false,
 finalized_at timestamptz NOT NULL, PRIMARY KEY (ticker, date));
GRANT SELECT ON public."Price_Stock_Indonesia_IDX" TO pgweb_reader;
CREATE TABLE f01_queue(ticker text, d date);
CREATE FUNCTION public.enqueue_feature_01_price_row() RETURNS trigger LANGUAGE plpgsql AS
 $$BEGIN INSERT INTO f01_queue VALUES (NEW.ticker, NEW.date); RETURN NULL; END$$;
CREATE TRIGGER "Price_Stock_Indonesia_IDX_enqueue_feature_01" AFTER INSERT OR UPDATE ON public."Price_Stock_Indonesia_IDX"
 FOR EACH ROW WHEN (NEW.ingestion_time IS NOT NULL) EXECUTE FUNCTION public.enqueue_feature_01_price_row();
CREATE TABLE public."Monitoring_Price_ALL" (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, exchange text NOT NULL,
 asset_type text NOT NULL, timeframe text NOT NULL, run_type text NOT NULL, expected_symbols integer NOT NULL,
 queried_symbols integer NOT NULL, updated_symbols integer NOT NULL, missing_symbols integer NOT NULL,
 missing_symbol_list jsonb NOT NULL DEFAULT '[]', update_for_date date NOT NULL, run_time timestamptz NOT NULL,
 finished_at timestamptz NOT NULL, attempt_count smallint NOT NULL, status text NOT NULL, last_error text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 execution_id text NOT NULL, trigger_source text NOT NULL, query_time timestamptz NOT NULL,
 no_trade_symbols integer NOT NULL DEFAULT 0, no_trade_symbol_list jsonb NOT NULL DEFAULT '[]',
 no_trade_contradicted jsonb NOT NULL DEFAULT '[]', UNIQUE (execution_id, exchange, asset_type, timeframe));
CREATE TABLE public."Table_Catalog"(table_schema text NOT NULL DEFAULT 'public', table_name text NOT NULL,
 category text NOT NULL, definition text, grain text, primary_key_columns text[] NOT NULL DEFAULT '{}',
 source_system text, source_tables text[] NOT NULL DEFAULT '{}', source_code_paths text[] NOT NULL DEFAULT '{}',
 update_rule text, related_functions text[] NOT NULL DEFAULT '{}', documentation_status text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 readiness_mode text NOT NULL DEFAULT 'NOT_APPLICABLE', readiness_date_column text, observation_date_column text,
 data_available_at_column text, availability_rule text NOT NULL DEFAULT 'Not applicable.',
 point_in_time_status text NOT NULL DEFAULT 'NOT_APPLICABLE', historical_metadata_method text,
 PRIMARY KEY (table_schema, table_name));
CREATE TABLE public."Column_Catalog"(table_schema text NOT NULL, table_name text NOT NULL, column_name text NOT NULL,
 ordinal_position int NOT NULL, data_type text NOT NULL, is_nullable boolean NOT NULL, default_expression text,
 is_primary_key boolean NOT NULL, definition text, source_column_or_expression text, unit text, null_rule text,
 source_code_paths text[] NOT NULL DEFAULT '{}', documentation_status text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (table_schema, table_name, column_name),
 FOREIGN KEY (table_schema, table_name) REFERENCES "Table_Catalog"(table_schema, table_name));
INSERT INTO "Table_Catalog"(table_name, category, source_tables, documentation_status)
 VALUES ('Price_Stock_Indonesia_IDX', 'Transactional', '{IDX_Stock_Universe}', 'PARTIAL'),
        ('Monitoring_Price_ALL', 'System', '{}', 'PARTIAL');
'''
D1, D2 = date(2026, 12, 10), date(2026, 12, 11)


def price_row(ticker, day, close, **market):
    when = datetime(day.year, day.month, day.day, 9, tzinfo=timezone.utc)
    return {"company_name": ticker, "ticker": ticker, "tradingview_symbol": f"IDX:{ticker}", "date": day,
            "open": close, "high": close, "low": close, "close": close, "volume": 100, "source": "TradingView",
            "query_date": day, "timeframe": "Daily", "market_code": "IDX", "source_bar_time": when,
            "market_close_at": when, "is_final": True, "finalized_at": when, **market}


@unittest.skipUnless(URL, 'PRICE_TEST_POSTGRES_URL is not set')
class MarketCapDatabaseTests(unittest.TestCase):
    def setUp(self):
        with psycopg.connect(URL, autocommit=True) as admin:
            admin.execute(f'DROP DATABASE IF EXISTS {SCRATCH}')
            admin.execute(f'CREATE DATABASE {SCRATCH}')
        self.c = psycopg.connect(psycopg.conninfo.make_conninfo(URL, dbname=SCRATCH))
        with self.c.transaction():
            self.c.execute(BASE)
        self.c.autocommit = True
        for migration in MIGRATIONS:
            self.c.execute(migration.read_text())
        self.c.autocommit = False
        self.universe = [p.Symbol(1, 'A', 'AAAA', 'IDX:AAAA', 'IDX', 'stock'),
                         p.Symbol(2, 'B', 'BBBB', 'IDX:BBBB', 'IDX', 'stock'),
                         p.Symbol(3, 'C', 'COMPOSITE', 'IDX:COMPOSITE', 'IDX', 'index')]

    def tearDown(self):
        self.c.close()
        with psycopg.connect(URL, autocommit=True) as admin:
            admin.execute(f'DROP DATABASE IF EXISTS {SCRATCH}')

    def market(self, ticker, day):
        return self.c.execute('SELECT market_cap, market_cap_source, free_float_pct, free_float_source FROM '
                              f'{p.PRICE_TABLE} WHERE ticker=%s AND date=%s', (ticker, day)).fetchone()

    def test_a_recovery_without_values_keeps_them_and_a_changed_close_drops_the_market_cap(self):
        values = {"market_cap": Decimal(5000), "market_cap_source": "TV_DAILY", "free_float_pct": Decimal("40.5"),
                  "free_float_source": "TV_DAILY"}
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D2, 100, **values)], D2)
        self.c.commit()
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D2, 100)], D2)          # recovery, no quote: kept
        self.c.commit()
        self.assertEqual(self.market("AAAA", D2), (Decimal(5000), "TV_DAILY", Decimal("40.5"), "TV_DAILY"))
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D2, 105)], D2)          # corrected close, no quote
        self.c.commit()
        self.assertEqual(self.market("AAAA", D2), (None, None, Decimal("40.5"), "TV_DAILY"))
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D2, 105, **dict(values, market_cap=Decimal(5250)))], D2)
        self.c.commit()
        self.assertEqual(self.market("AAAA", D2)[:2], (Decimal(5250), "TV_DAILY"))

    def test_the_feature_01_queue_follows_the_columns_it_reads_only(self):
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D2, 100)], D2)
        self.c.commit()
        queued = self.c.execute('SELECT count(*) FROM f01_queue').fetchone()[0]
        self.assertEqual(queued, 1)                                              # the insert
        self.c.execute(f"UPDATE {p.PRICE_TABLE} SET market_cap=1, market_cap_source='TV_FQ_HISTORY', "
                       "free_float_pct=10, free_float_source='TV_FY_HISTORY'")
        self.assertEqual(self.c.execute('SELECT count(*) FROM f01_queue').fetchone()[0], queued)
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D2, 100)], D2)          # the daily upsert still queues
        self.assertEqual(self.c.execute('SELECT count(*) FROM f01_queue').fetchone()[0], queued + 1)

    def test_share_history_keeps_one_version_per_change(self):
        fq = {"ticker": "AAAA", "period_type": "FQ", "period_end": date(2026, 9, 30), "shares_outstanding": Decimal(10),
              "float_shares": None, "shares_field": "total_shares_outstanding_fq_h", "close_price": None,
              "market_cap": None}
        self.assertEqual(p.write_shares_history(self.c, [fq], D1, "e1"), 1)
        self.c.commit()
        self.assertEqual(p.write_shares_history(self.c, [fq], D2, "e2"), 0)      # same values a day later: no version
        self.c.commit()
        self.assertEqual(p.write_shares_history(self.c, [dict(fq, shares_outstanding=Decimal(50))], D2, "e3"), 1)
        self.c.commit()                                                          # a split re-based it: new version
        self.assertEqual(p.write_shares_history(self.c, [dict(fq, shares_outstanding=Decimal(51))], D2, "e4"), 1)
        self.c.commit()                                                          # a rerun the same day: updated
        rows = self.c.execute('SELECT fetched_on, shares_outstanding, execution_id FROM public."IDX_Shares_History" '
                              'ORDER BY fetched_on').fetchall()
        self.assertEqual(rows, [(D1, Decimal(10), "e1"), (D2, Decimal(51), "e4")])

    def test_monitoring_counts_and_lost_tickers(self):
        cap = {"market_cap": Decimal(9), "market_cap_source": "TV_DAILY"}
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D1, 10, **cap), price_row("BBBB", D1, 10, **cap)], D1)
        self.c.commit()                                    # one upsert per transaction, as in a run (its stage table)
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D2, 10, **cap, free_float_pct=Decimal(30),
                                                free_float_source="TV_DAILY"),
                                      price_row("BBBB", D2, 10), price_row("COMPOSITE", D2, 7000)], D2)
        stats = p.market_monitoring(self.c, self.universe, D2)
        self.assertEqual(stats[("IDX", "stock")], {"market_cap_symbols": 1, "free_float_symbols": 1,
                                                   "market_cap_lost_list": ["BBBB"]})
        self.assertEqual(stats[("IDX", "index")]["market_cap_symbols"], 0)

    def test_a_failing_market_step_leaves_the_prices_and_null_counts(self):
        p.bulk_upsert_prices(self.c, [price_row("AAAA", D2, 10)], D2)
        bad = [{"ticker": "AAAA", "period_type": "FQ", "period_end": D1, "shares_outstanding": Decimal(-1),
                "float_shares": None, "shares_field": None, "close_price": None, "market_cap": None}]
        records = [{"exchange": "IDX", "asset_type": "stock"}]
        p.store_market_step(self.c, p.MarketStep(bad, {}), self.universe, records, D2, D2, "e1")
        self.c.commit()
        self.assertEqual(self.c.execute(f'SELECT count(*) FROM {p.PRICE_TABLE}').fetchone()[0], 1)
        self.assertNotIn("market_cap_symbols", records[0])
        good = [dict(bad[0], shares_outstanding=Decimal(5))]
        p.store_market_step(self.c, p.MarketStep(good, {}), self.universe, records, D2, D2, "e2")
        self.c.commit()
        self.assertEqual(records[0]["market_cap_symbols"], 0)
        self.assertEqual(self.c.execute('SELECT count(*) FROM public."IDX_Shares_History"').fetchone()[0], 1)

    def test_monitoring_rows_carry_the_market_counts(self):
        record = {"execution_id": "e1", "trigger_source": "SCHEDULED", "query_time": datetime.now(timezone.utc),
                  "exchange": "IDX", "asset_type": "stock", "timeframe": "1d", "run_type": "DAILY",
                  "expected_symbols": 2, "queried_symbols": 2, "updated_symbols": 2, "missing_symbols": 0,
                  "missing_symbol_list": [], "update_for_date": D2, "run_time": datetime.now(timezone.utc),
                  "finished_at": datetime.now(timezone.utc), "attempt_count": 1, "status": "SUCCESS",
                  "last_error": None}
        p.write_monitoring_rows(self.c, [record, dict(record, asset_type="index", market_cap_symbols=0,
                                                       free_float_symbols=0, market_cap_lost_list=["X"])])
        rows = self.c.execute('SELECT asset_type, market_cap_symbols, market_cap_lost_list FROM '
                              'public."Monitoring_Price_ALL" ORDER BY asset_type').fetchall()
        self.assertEqual(rows, [("index", 0, ["X"]), ("stock", None, None)])


if __name__ == "__main__":
    unittest.main()
