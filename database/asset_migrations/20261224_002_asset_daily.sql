-- EXEC-ASSET-DOOR F3, the daily cron (the user 2026-12-24: "Go, cek manual"). A silent coin is moved to another exchange only
-- when the user says so (UD556 C); one Telegram message a day (UD557 A). Expand-only.
-- Size (Part A 25): asset_silence a few rows a month, asset_run at most two rows a day.

ALTER TABLE asset_venue DROP CONSTRAINT asset_venue_role_check;
ALTER TABLE asset_venue ADD CONSTRAINT asset_venue_role_check CHECK (role = ANY (ARRAY['primary', 'prefix', 'former', 'alternate']));
ALTER TABLE asset_venue DROP CONSTRAINT asset_venue_check;
ALTER TABLE asset_venue ADD CONSTRAINT asset_venue_check CHECK ((role = ANY (ARRAY['prefix', 'former'])) = (stitch_status IS NOT NULL));
ALTER TABLE asset_load_log DROP CONSTRAINT asset_load_log_status_check;
ALTER TABLE asset_load_log ADD CONSTRAINT asset_load_log_status_check CHECK (status = ANY (ARRAY['SUCCESS', 'EMPTY', 'FAILED', 'HELD']));

CREATE TABLE asset_silence (
  silence_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asset_key     integer NOT NULL REFERENCES asset_catalog,
  venue_key     integer NOT NULL REFERENCES asset_venue,
  last_bar      timestamptz NOT NULL,
  silent_days   integer NOT NULL CHECK (silent_days > 0),
  candidate_key integer REFERENCES asset_venue,
  evidence      jsonb NOT NULL,
  found_at      timestamptz NOT NULL DEFAULT statement_timestamp(),
  notified_at   timestamptz,
  decision      text CHECK (decision = ANY (ARRAY['move', 'keep'])),
  decided_at    timestamptz,
  applied_at    timestamptz,
  result        text CHECK (result = ANY (ARRAY['moved', 'came_back', 'gap_too_large', 'no_common_day'])),
  CHECK ((decision IS NULL) = (decided_at IS NULL)),
  CHECK (decision IS DISTINCT FROM 'move' OR candidate_key IS NOT NULL),
  CHECK ((applied_at IS NULL) = (result IS NULL))
);
CREATE INDEX asset_silence_pair ON asset_silence (asset_key, venue_key, silence_id DESC);

CREATE TABLE asset_run (
  run_id      text PRIMARY KEY,
  cutoff      timestamptz NOT NULL,
  started_at  timestamptz NOT NULL DEFAULT statement_timestamp(),
  finished_at timestamptz,
  summary     jsonb,
  notified_at timestamptz
);

INSERT INTO table_catalog VALUES
 ('asset_silence', 'A coin with no candle for 3 full UTC days or more on its exchange, the evidence, and what the user decided: move to the candidate exchange or keep.', 'silence_id', 'NOT_APPLICABLE', NULL),
 ('asset_run', 'One row per run of the daily cron, with its summary and when it was reported.', 'run_id', 'NOT_APPLICABLE', 'cutoff: 00:00 UTC, the end of the day the run stored');
INSERT INTO column_catalog VALUES
 ('asset_silence', 'silent_days', 'full UTC days', 'Full days without a candle when it was found.'),
 ('asset_silence', 'decision', NULL, 'move: the next run takes the candidate pair from the day after last_bar; keep: not asked again until the silence is twice as long.'),
 ('asset_silence', 'result', NULL, 'What the run did with a move: moved, came_back (the exchange traded again), gap_too_large (above 50 %), no_common_day.'),
 ('asset_load_log', 'status', NULL, 'SUCCESS, EMPTY (no candle), FAILED (taken again), HELD (the price scale changed by more than 3x: nothing was written).');

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'asset_decider') THEN CREATE ROLE asset_decider NOLOGIN; END IF;
END $$;
GRANT SELECT ON asset_silence, asset_run TO asset_reader, asset_loader;
GRANT INSERT, UPDATE ON asset_silence, asset_run TO asset_loader;
-- the Telegram buttons: read what is asked, answer it, nothing else
GRANT USAGE ON SCHEMA public TO asset_decider;
GRANT SELECT ON asset_silence, asset_catalog, asset_venue TO asset_decider;
GRANT UPDATE (decision, decided_at) ON asset_silence TO asset_decider;
