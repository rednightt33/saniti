-- EXEC-AI-TRADER (the user 2026-12-29: "tambah juga fitur atur tema di EDGE, liat historical tema", mockup agreed "Ok tema juga"): what an AI trader begins from is its owner's to change on the page, not a sentence
-- of its scheduled task any more.
--
--   ai_trader.theme        every theme an AI had; the newest is in force. Read by the AI at the top of its journal, so a change holds from its next call on
--   ai_trader.retire_all   puts away the strategies in use and the alarms of an AI, as new versions: what they were stays
--
-- - The engine's role adds a theme (the owner's routes are the engine's); the gateway's reads it: an AI cannot change its own. Neither may write the other's strategies or alarms, so putting them away is a function of its own.
-- - The ten rows are the themes of the scheduled tasks as they stood on this day, from the beginning of each account on.
-- - Operational schema: no catalog row (DATABASE_SCHEMA.md unchanged). Expand only, refuses a second run, forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regclass('ai_trader.trade_moment') IS NULL THEN RAISE EXCEPTION 'the cases are missing: apply 20261229_100 first'; END IF;
    IF to_regclass('ai_trader.theme') IS NOT NULL THEN RAISE EXCEPTION 'the themes exist: this migration ran already'; END IF;
END $preflight$;

CREATE TABLE ai_trader.theme (
    theme_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trader ai_trader.trader_name NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    name text NOT NULL CHECK (length(name) BETWEEN 2 AND 40),
    words text NOT NULL CHECK (length(words) BETWEEN 10 AND 2000),
    -- whether the strategies and alarms of the theme before were put away with it
    retired boolean NOT NULL DEFAULT false
);
CREATE INDEX theme_newest ON ai_trader.theme (trader, theme_id DESC);
COMMENT ON TABLE ai_trader.theme IS 'What an AI trader begins from, in its owner''s words; the newest of each trader is in force. The rules of the desk (risk, positions, stops) are not part of it.';

INSERT INTO ai_trader.theme (trader, name, words) VALUES
    ('claude-1', 'Free', 'Bebas: Anda memilih sendiri apa yang dicari.'),
    ('claude-2', 'Momentum', 'Cari harga yang sedang memaksa lawannya keluar: short terjebak dan harga terus naik sehingga mereka harus membeli, atau long terjebak dan harga terus turun sehingga mereka harus menjual. Ikuti dorongannya selama masih ada yang terpaksa keluar, dan keluar saat dorongan itu habis.'),
    ('claude-3', 'Crowded side', 'Cari kerumunan yang sudah terlalu ramai di satu sisi: Long/Short Z-Score, Accounts Short, dan funding. Long terlalu ramai: cari short. Short terlalu ramai: cari long. Harga sering masih berjalan searah dulu sesudah kerumunan menjadi ekstrem, jadi yang dicari adalah saat dorongannya habis.'),
    ('claude-4', 'The trapped give up', 'Long terjebak ekstrem: cari long, karena yang terpaksa menjual hampir habis. Short terjebak ekstrem: cari short. Ukur ekstremnya dari dua hal: tanda "unusually many at a loss" (bar pekat di chart: 5% terbesar dari 300 candle terakhir) dan seberapa dalam nilainya dibanding sebelumnya. Nilai long ditulis di bawah nol, jadi percentile mendekati 0 berarti jebakan long yang paling dalam. Likuidasi yang tidak biasa adalah penguat, bukan syarat.
Tugas riset pertama: uji di data lama apa yang terjadi 1 sampai 3 hari sesudah long atau short terjebak ekstrem. Bandingkan beberapa tingkat kedalaman, berapa lama kondisi ekstrem bertahan sebelum harga berbalik, dan indikator teknikal mana yang paling baik menandai saat masuk. Catat juga yang gagal.'),
    ('claude-5', 'Absorption', 'Cari aliran besar yang tidak diikuti harga: seseorang menampungnya. Jualan besar yang diserap di bawah: cari long. Belian besar yang diserap di atas: cari short. Letaknya penting: absorption di tengah rentang berarti sedikit. Masuk sesudah price action atau divergence menunjukkan harga mulai berbalik.'),
    ('claude-6', 'Short covering', 'Titik awal: short yang menutup posisinya saat harga naik (Shorts closed di Open Interest Flow). Di 11 koin, candle 1 jam, data sampai 22 bulan, harga sesudahnya naik 0,29% lebih banyak dari biasanya dalam 24 jam dan 0,54% dalam 72 jam, sebelum biaya; dalam 24 jam di 9 dari 11 koin. Mulai dari long, lalu cari kelanjutannya: kapan dorongan itu habis, dan apakah sesudahnya layak dibalik menjadi short. Rata-ratanya masih naik sampai 72 jam, jadi titik baliknya harus Anda cari di tiap koin.'),
    ('claude-7', 'Trapped extremes', 'Titik awal: long atau short yang terjebak ekstrem (tanda "unusually many at a loss" di Long/Short Trap). Di 11 koin, candle 1 jam, data sampai 22 bulan, sesudah long terjebak ekstrem harga justru turun lagi 0,36% lebih banyak dari biasanya dalam 24 jam, sebelum biaya, di hampir semua koin. Sesudah short terjebak ekstrem belum terlihat arah yang jelas. Mulai dari mengikuti arah harganya, lalu cari kapan tekanannya habis dan arahnya berbalik, dan apa yang menandainya.'),
    ('claude-8', 'Shorts crowded, then liquidated', 'Titik awal: akun short yang ramai (Long/Short Z-Score di bawah -2) lalu short yang dilikuidasi tidak biasa. Di 11 koin, candle 1 jam, harga sesudahnya turun 0,83% lebih banyak dari biasanya dalam 24 jam, sebelum biaya, tetapi baru 129 kejadian dan tidak di semua koin. Mulai dari short sesudah dorongan naiknya habis, lalu cari apa yang membedakan yang berbalik turun dari yang terus naik, dan apakah kenaikan sebelum itu layak diikuti dengan long.'),
    ('claude-9', 'Longs crowded, liquidation spikes', 'Titik awal: akun long yang ramai (Long/Short Z-Score di atas 2) lalu long yang dilikuidasi tidak biasa, dan lonjakan likuidasi pada umumnya. Di 11 koin, candle 1 jam, belum terlihat arah yang jelas: sesudahnya rata-rata turun 0,24% lebih banyak dari biasanya dalam 24 jam (296 kejadian), dan lonjakan likuidasi saja hampir tidak berarti. Riset dulu: kapan ia berlanjut turun, kapan memantul, dan apa yang membedakannya. Tanpa jawaban itu, jangan terburu-buru membuka posisi.'),
    ('claude-10', 'Absorption and what follows', 'Titik awal: aliran besar yang tidak diikuti harga, karena seseorang menampungnya. Di 11 koin, candle 1 jam, sesudah jualan besar diserap harga naik 0,44% lebih banyak dari biasanya dalam 72 jam, sebelum biaya: lemah, dan berbeda-beda di tiap koin. Sesudah belian besar diserap belum terlihat apa-apa. Letaknya mungkin yang menentukan: di bawah atau di atas rentang, bukan di tengah. Mulai dari long sesudah jualan diserap di bawah, lalu cari letak, konfirmasi, dan kelanjutannya.');
UPDATE ai_trader.theme t SET created_at = a.created_at FROM ai_trader.account a WHERE a.trader = t.trader;

CREATE FUNCTION ai_trader.retire_all(who text, why text) RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    WITH s AS (INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, experiments)
                 SELECT trader, name, version + 1, 'retired', rules, why, experiments FROM (SELECT DISTINCT ON (name) * FROM ai_trader.strategy WHERE trader = who ORDER BY name, version DESC) x WHERE status = 'active' RETURNING 1),
         a AS (INSERT INTO ai_trader.alarm (trader, name, version, status, tickers, timeframe, match, conditions, quiet_minutes, once, reason, past)
                 SELECT trader, name, version + 1, 'removed', tickers, timeframe, match, conditions, quiet_minutes, once, why, past FROM (SELECT DISTINCT ON (name) * FROM ai_trader.alarm WHERE trader = who ORDER BY name, version DESC) x WHERE status = 'active' RETURNING 1)
    SELECT (SELECT count(*) FROM s)::integer + (SELECT count(*) FROM a)::integer
$$;
COMMENT ON FUNCTION ai_trader.retire_all IS 'Retires the strategies in use and removes the alarms of an AI trader, each as a new version with the reason; how many.';

GRANT SELECT ON ai_trader.theme TO ai_trader_runtime;
GRANT SELECT, INSERT ON ai_trader.theme TO ai_trader_engine;
REVOKE ALL ON FUNCTION ai_trader.retire_all(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ai_trader.retire_all(text, text) TO ai_trader_engine;

DO $verify$
DECLARE wrong text;
BEGIN
    SELECT string_agg(r || ' ' || p, ', ') INTO wrong FROM unnest(ARRAY['ai_trader_engine', 'ai_trader_runtime']) r, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     WHERE has_table_privilege(r, 'ai_trader.theme', p) <> (p = 'SELECT' OR p = 'INSERT' AND r = 'ai_trader_engine');
    IF wrong IS NOT NULL THEN RAISE EXCEPTION 'wrong rights: %', wrong; END IF;
    IF NOT has_function_privilege('ai_trader_engine', 'ai_trader.retire_all(text, text)', 'EXECUTE') OR has_function_privilege('ai_trader_runtime', 'ai_trader.retire_all(text, text)', 'EXECUTE') THEN
        RAISE EXCEPTION 'retire_all is the engine''s alone';
    END IF;
END $verify$;
COMMIT;

-- Rollback (a new forward migration with this body), only after the ai-gateway and the ai-trader-engine of before are back and the scheduled tasks name their themes again:
-- BEGIN;
-- DROP FUNCTION ai_trader.retire_all(text, text); DROP TABLE ai_trader.theme;
-- COMMIT;
