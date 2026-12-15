-- EDGE Terminal multi-chart layouts (EXEC-TERMINAL-MULTICHART step 1.5; the user 2026-12-14: "go fase 0 dan 1 ... goal for
-- now adalah BETA dulu", then "lanjut simpan susunan multi-chart ke layout server"; UD235-3: a multi-chart layout
-- remembers each chart's ticker). One new nullable column on edge_bff.terminal_layouts (migration 20261106_001): grid, the
-- arrangement of a multi-chart Terminal with the settings of charts 2-4. state stays chart 1's settings, so code that
-- does not know the column (the live site's older edge-bff on this shared database) reads, replaces and lists a layout
-- as before and leaves grid as it is: expand-only. No row is rewritten (a nullable column without a default), no grant,
-- role or other table changes, no market data is stored. Forward-only; rollback block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'edge_bff' AND table_name = 'terminal_layouts') THEN
        RAISE EXCEPTION 'edge_bff.terminal_layouts is missing: apply 20261106_001 first';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'edge_bff.terminal_layouts'::regclass AND attname = 'grid' AND NOT attisdropped) THEN
        RAISE EXCEPTION 'edge_bff.terminal_layouts.grid exists: reconcile before applying';
    END IF;
END $preflight$;

-- NULL: a layout of one chart (every layout saved before this migration). Otherwise the page's grid as it sent it
-- (apps/edge-bff/terminal src/app/grid/layoutGrid.ts): the arrangement, Maximise, Sync across charts and, per chart, its
-- ticker and (charts 2-4) its settings in the shape of state. edge-bff (app/layouts.py checked_grid) checks the shape, the
-- number of charts and the size; the size rule here is the storage's own ceiling: three charts of the size of state
-- (65,536 bytes each, terminal_layouts_state_size) and 4,096 bytes for the rest.
ALTER TABLE edge_bff.terminal_layouts
    ADD COLUMN grid jsonb NULL
        CONSTRAINT terminal_layouts_grid_object CHECK (grid IS NULL OR jsonb_typeof(grid) = 'object')
        CONSTRAINT terminal_layouts_grid_size CHECK (grid IS NULL OR octet_length(grid::text) <= 200704);

COMMENT ON COLUMN edge_bff.terminal_layouts.grid IS 'Multi-chart Terminal (EXEC-TERMINAL-MULTICHART): the arrangement, Maximise, Sync across charts and per chart its ticker and (charts 2-4) its settings, as the page sent it; NULL = one chart. state stays chart 1''s settings. Shape, number of charts and size checked by edge-bff (app/layouts.py), never adjusted.';
COMMENT ON COLUMN edge_bff.terminal_layouts.state IS 'Chart 1''s stored setting name -> value as the page sent it (terminal src/app/layouts.ts LAYOUT_KEYS); shape and size checked only, never adjusted. Charts 2-4 of a multi-chart layout: grid.';

DO $verify$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'edge_bff.terminal_layouts'::regclass AND attname = 'grid'
                   AND atttypid = 'jsonb'::regtype AND NOT attnotnull AND NOT attisdropped) THEN
        RAISE EXCEPTION 'edge_bff.terminal_layouts.grid is not a nullable jsonb column';
    END IF;
    IF (SELECT count(*) FROM pg_constraint WHERE conrelid = 'edge_bff.terminal_layouts'::regclass
        AND conname IN ('terminal_layouts_grid_object', 'terminal_layouts_grid_size') AND convalidated) <> 2 THEN
        RAISE EXCEPTION 'edge_bff.terminal_layouts.grid lacks its two validated checks';
    END IF;
    -- every layout saved before this migration is a layout of one chart
    IF EXISTS (SELECT 1 FROM edge_bff.terminal_layouts WHERE grid IS NOT NULL) THEN
        RAISE EXCEPTION 'a layout holds a grid before any page could save one';
    END IF;
    -- the table's grants are as 20261106_001 left them: the runtime role's four, nothing more, nothing for PUBLIC
    IF EXISTS (SELECT 1 FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS needed(privilege)
               WHERE NOT has_table_privilege('edge_bff_runtime', 'edge_bff.terminal_layouts', privilege))
       OR has_table_privilege('edge_bff_runtime', 'edge_bff.terminal_layouts', 'TRUNCATE, REFERENCES, TRIGGER')
       OR has_table_privilege('public', 'edge_bff.terminal_layouts', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
        RAISE EXCEPTION 'the grants of edge_bff.terminal_layouts changed';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body; it deletes the grid of every saved layout, chart 1 stays):
-- BEGIN;
-- ALTER TABLE edge_bff.terminal_layouts DROP COLUMN grid;
-- COMMENT ON COLUMN edge_bff.terminal_layouts.state IS 'Stored setting name -> value as the page sent it (terminal src/app/layouts.ts LAYOUT_KEYS); shape and size checked only, never adjusted.';
-- COMMIT;
