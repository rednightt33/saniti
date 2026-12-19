-- EDGE Terminal drawings per layout (EXEC-REFINE-17DEC RF36, ERRORS M990; the user 2026-12-19, register UD500: "A Gambar per
-- layout": each layout has its own drawings per ticker, a new layout starts empty, "Save as" copies them, the drawings of
-- today go to every layout that exists, so none is lost).
--
--   edge_bff.terminal_layout_drawings   one row per set of drawings of a layout: (owner_key, layout_id, ticker, set_id), the
--                                       same checks as edge_bff.terminal_drawings (20261107_001); a layout's row goes with
--                                       its layout (ON DELETE CASCADE, also when the live site's older code deletes one)
--   edge_bff.terminal_layouts.drawings_inherit
--                                       true: the layout reads the per-ticker set (edge_bff.terminal_drawings) for a ticker
--                                       and place it holds no row of its own for, until its first save of that set writes
--                                       its own row. Every layout saved before this migration inherits (the default), so
--                                       today's drawings stay in every layout and no copy job is needed; a layout the live
--                                       site's older code makes later inherits too (it names no such column). edge-bff
--                                       writes false for a layout it makes (new, or a copy that copies the drawings it shows)
--   terminal_layouts_layout_owner       UNIQUE (layout_id, owner_key): the key the new table's foreign key names, so a row
--                                       can never point at another owner's layout
--
-- What it changes where: edge_bff.terminal_drawings is not changed (the per-ticker set: the live site's, and the set read
-- when no layout is open). The live site's older edge-bff reads, replaces and deletes terminal_drawings by (owner, ticker,
-- set_id) and inserts layouts without naming the new column, as before: expand-only. No row is rewritten (a NOT NULL column
-- with a constant default is a catalog change in PostgreSQL 11 and later), no other table, role or grant changes, no market
-- data is stored. Refuses a second run. Forward-only; rollback block at the end (comment).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('edge_bff.terminal_layouts') IS NULL OR to_regclass('edge_bff.terminal_drawings') IS NULL THEN
        RAISE EXCEPTION 'edge_bff.terminal_layouts or edge_bff.terminal_drawings is missing: apply 20261106_001 and 20261107_001 first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edge_bff_runtime') THEN
        RAISE EXCEPTION 'role edge_bff_runtime is missing: apply 20261008_002 first';
    END IF;
    IF to_regclass('edge_bff.terminal_layout_drawings') IS NOT NULL
       OR EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'edge_bff.terminal_layouts'::regclass AND attname = 'drawings_inherit' AND NOT attisdropped)
       OR EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'edge_bff.terminal_layouts'::regclass AND conname = 'terminal_layouts_layout_owner') THEN
        RAISE EXCEPTION 'edge_bff.terminal_layout_drawings exists: this migration ran already, reconcile before applying';
    END IF;
END $preflight$;

ALTER TABLE edge_bff.terminal_layouts ADD COLUMN drawings_inherit boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN edge_bff.terminal_layouts.drawings_inherit IS 'RF36 (UD500 A): true = the layout reads the per-ticker set (terminal_drawings) for a ticker and place it holds no row of its own for in terminal_layout_drawings, until its first save of that set; every layout saved before 20261219_020, and any the older code makes, inherits. edge-bff writes false for a layout it makes (a new one starts empty, a copy copies the drawings it shows).';
ALTER TABLE edge_bff.terminal_layouts ADD CONSTRAINT terminal_layouts_layout_owner UNIQUE (layout_id, owner_key);

-- One row per set of drawings of a layout: the layout, the ticker (terminal-api's ticker rule) and the place ('chart' the
-- price chart, 'flow' the Flow Timeline, 'pane_' and an indicator pane's 16 hexadecimal digits), as terminal_drawings. An
-- empty list is a set too: an inheriting layout that removed the drawings it read keeps one, so the per-ticker set does
-- not come back. revision is the optimistic-concurrency counter; a layout's first row of an inherited set starts after the
-- inherited set's revision, so a tab that read the inherited set never matches a later revision by chance.
CREATE TABLE edge_bff.terminal_layout_drawings (
    owner_key text NOT NULL,
    layout_id text NOT NULL CHECK (layout_id ~ '^lay_[0-9a-f]{32}$'),
    ticker text NOT NULL CHECK (ticker ~ '^[A-Z0-9]{1,12}$'),
    set_id text NOT NULL CHECK (set_id ~ '^(chart|flow|pane_[0-9a-f]{16})$'),
    drawings jsonb NOT NULL CHECK (jsonb_typeof(drawings) = 'array')
        CONSTRAINT terminal_layout_drawings_size CHECK (octet_length(drawings::text) <= 100000),
    schema_version integer NOT NULL CHECK (schema_version >= 1),
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- the page reads one layout's sets of one ticker at a time, a copy reads one layout's sets, the cascade deletes them:
    -- the key's (owner_key, layout_id[, ticker]) prefix serves each
    PRIMARY KEY (owner_key, layout_id, ticker, set_id),
    CONSTRAINT terminal_layout_drawings_layout FOREIGN KEY (layout_id, owner_key)
        REFERENCES edge_bff.terminal_layouts (layout_id, owner_key) ON DELETE CASCADE
);

COMMENT ON TABLE edge_bff.terminal_layout_drawings IS 'RF36 (UD500 A): EDGE Terminal drawings per owner, layout, ticker and place (price chart, Flow Timeline, indicator pane); deleted with their layout. The per-ticker set (terminal_drawings) stays the set read with no layout open and by an inheriting layout (terminal_layouts.drawings_inherit). The owner''s own markings, never market data.';
COMMENT ON COLUMN edge_bff.terminal_layout_drawings.set_id IS 'Where the set is drawn: chart, flow, or pane_ and the indicator pane''s id (kept with the indicator in the layout''s settings).';
COMMENT ON COLUMN edge_bff.terminal_layout_drawings.drawings IS 'The drawing library''s list as the page sent it (terminal src/app/drawings.ts); shape and size checked only, never adjusted. An empty list in an inheriting layout hides the per-ticker set it would read.';
COMMENT ON COLUMN edge_bff.terminal_layout_drawings.revision IS 'Optimistic concurrency: +1 at every replace; a replace naming another revision is refused (409 REVISION_CONFLICT). A layout''s first row of an inherited set starts at the inherited set''s revision + 1.';

-- What edge-bff (apps/edge-bff/app/drawings.py, drawing_sets.py, layouts.py) does to it and no more: read per layout and
-- ticker, created (a save, a copy), replaced and deleted.
REVOKE ALL ON edge_bff.terminal_layout_drawings FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON edge_bff.terminal_layout_drawings TO edge_bff_runtime;
DO $verify$
BEGIN
    -- one privilege per call: has_table_privilege with a list is true when any one of them is held
    IF EXISTS (SELECT 1 FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS needed(privilege)
               WHERE NOT has_table_privilege('edge_bff_runtime', 'edge_bff.terminal_layout_drawings', privilege)) THEN
        RAISE EXCEPTION 'edge_bff_runtime cannot use edge_bff.terminal_layout_drawings';
    END IF;
    -- and nothing else: TRUNCATE would empty every owner's drawings at once
    IF has_table_privilege('edge_bff_runtime', 'edge_bff.terminal_layout_drawings', 'TRUNCATE, REFERENCES, TRIGGER') THEN
        RAISE EXCEPTION 'edge_bff_runtime has more than edge_bff.terminal_layout_drawings needs';
    END IF;
    IF has_table_privilege('public', 'edge_bff.terminal_layout_drawings', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
        RAISE EXCEPTION 'PUBLIC can use edge_bff.terminal_layout_drawings';
    END IF;
    -- the layouts' column: boolean, not null, default true, and every layout saved before inherits
    IF NOT EXISTS (SELECT 1 FROM pg_attribute a JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
                   WHERE a.attrelid = 'edge_bff.terminal_layouts'::regclass AND a.attname = 'drawings_inherit'
                     AND a.atttypid = 'boolean'::regtype AND a.attnotnull AND NOT a.attisdropped
                     AND pg_get_expr(d.adbin, d.adrelid) = 'true') THEN
        RAISE EXCEPTION 'edge_bff.terminal_layouts.drawings_inherit is not a boolean, not null, default true';
    END IF;
    IF EXISTS (SELECT 1 FROM edge_bff.terminal_layouts WHERE NOT drawings_inherit) THEN
        RAISE EXCEPTION 'a layout saved before this migration does not inherit the per-ticker drawings';
    END IF;
    -- the foreign key: to the layout of the same owner, deleted with it
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'edge_bff.terminal_layout_drawings'::regclass
                   AND conname = 'terminal_layout_drawings_layout' AND contype = 'f' AND confdeltype = 'c' AND convalidated
                   AND confrelid = 'edge_bff.terminal_layouts'::regclass) THEN
        RAISE EXCEPTION 'edge_bff.terminal_layout_drawings lacks its foreign key to the layout (ON DELETE CASCADE)';
    END IF;
    -- the layouts' grants are as 20261106_001 left them: the runtime role's four, nothing more, nothing for PUBLIC
    IF EXISTS (SELECT 1 FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS needed(privilege)
               WHERE NOT has_table_privilege('edge_bff_runtime', 'edge_bff.terminal_layouts', privilege))
       OR has_table_privilege('edge_bff_runtime', 'edge_bff.terminal_layouts', 'TRUNCATE, REFERENCES, TRIGGER')
       OR has_table_privilege('public', 'edge_bff.terminal_layouts', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
        RAISE EXCEPTION 'the grants of edge_bff.terminal_layouts changed';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body, after edge-bff runs code without the per-layout drawings; it deletes
-- every drawing kept in a layout, the per-ticker sets stay):
-- BEGIN;
-- DROP TABLE edge_bff.terminal_layout_drawings;
-- ALTER TABLE edge_bff.terminal_layouts DROP CONSTRAINT terminal_layouts_layout_owner;
-- ALTER TABLE edge_bff.terminal_layouts DROP COLUMN drawings_inherit;
-- COMMIT;
