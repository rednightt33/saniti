-- UD975 (the user 2026-12-28: "sekalian yang ini disiapkan, dikerjakan setelah go dari saya"): asset-publisher, which reads as the role asset_reader, may drop the page cache its run
-- filled. The loader's own drop is refused while the publisher holds its lock, so after the night's publication 1.8 GB stayed billed for an hour and more. The function takes nothing
-- in, runs one fixed command and changes no data (migration 004); it refuses while other work runs, whoever calls it.
GRANT EXECUTE ON FUNCTION public.evict_file_cache() TO asset_reader;
COMMENT ON FUNCTION public.evict_file_cache() IS
    'Drops the page cache of the data directory (no restart, data untouched); refuses while other work runs. Called by the asset loader after its steps and by asset-publisher after a publication.';
