-- The questions asked of the AI Screener, readable without who asked them, for the hourly check of the service (user 2026-12-30:
-- "Siapkan cara membaca yang paling kecil: pertanyaan, cara AI memahaminya, jumlah saham, contoh kodenya, ditanya di atas grafik apa,
-- dan jamnya, TANPA identitas penggunanya"; the go, 2026-12-30: "Pasang jendela baca pertanyaan Screener").
--
--   edge_bff.ai_screener_questions   one row per question of the last 7 days, from the page AI Screener and from the AI beside the
--                                    Terminal's chart. Left out: the owner, the conversation's id, and every conversation its owner removed.
--
-- One new view; no table, row, or existing grant changes. SELECT for pgweb_reader alone. Refuses a second run.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.ai_screener_history') IS NULL OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN
        RAISE EXCEPTION 'edge_bff.ai_screener_history or role pgweb_reader is missing';
    END IF;
    IF to_regclass('edge_bff.ai_screener_questions') IS NOT NULL THEN
        RAISE EXCEPTION 'edge_bff.ai_screener_questions exists: this migration ran already';
    END IF;
END $preflight$;

CREATE VIEW edge_bff.ai_screener_questions WITH (security_barrier = true) AS
SELECT (t.turn->>'at')::timestamptz AS asked_at,
       t.turn->>'q' AS question,
       (SELECT jsonb_agg(b.turn->>'q' ORDER BY b.n) FROM jsonb_array_elements(h.turns) WITH ORDINALITY b(turn, n) WHERE b.n < t.n) AS asked_before,
       t.turn->'on' AS over_chart,
       t.turn - ARRAY['q', 'at', 'on', 'n', 'top'] AS read_as,
       (t.turn->>'n')::integer AS stocks_found,
       t.turn->'top' AS examples
FROM edge_bff.ai_screener_history h
CROSS JOIN LATERAL jsonb_array_elements(h.turns) WITH ORDINALITY t(turn, n)
WHERE h.removed_at IS NULL AND h.asked_at > now() - interval '7 days' AND (t.turn->>'at')::timestamptz > now() - interval '7 days';

COMMENT ON VIEW edge_bff.ai_screener_questions IS 'Questions asked of the AI Screener in the last 7 days and what each was read as, without who asked: no owner, no conversation id, no removed conversation. Read by the hourly service check (pgweb_reader).';
REVOKE ALL ON edge_bff.ai_screener_questions FROM PUBLIC;
GRANT USAGE ON SCHEMA edge_bff TO pgweb_reader;
GRANT SELECT ON edge_bff.ai_screener_questions TO pgweb_reader;
DO $verify$
BEGIN
    IF NOT has_table_privilege('pgweb_reader', 'edge_bff.ai_screener_questions', 'SELECT')
       OR has_table_privilege('pgweb_reader', 'edge_bff.ai_screener_history', 'SELECT') THEN
        RAISE EXCEPTION 'pgweb_reader must read the view and not the table under it';
    END IF;
END $verify$;
COMMIT;

-- Way back:
--   DROP VIEW edge_bff.ai_screener_questions;
