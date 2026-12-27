-- EXEC-REFINE-23DEC UD617 B, ERRORS M1113 (the user 2026-12-25, to the question that proposed it): what four index lists are. They were described on
-- 2026-11-09 as every listed stock, every sharia stock, every stock of a board; since 2 November 2026 the IDX leaves the stocks of high shareholding
-- concentration (HSC) out of its indices, and the lists followed on 2026-12-13 (Stock_List_Load_Log run 3: INDEX:467 962 -> 558, INDEX:558 -266,
-- INDEX:552 -129, INDEX:553 -271; all 386 published HSC codes are among those that left INDEX:467, and 252, 102 and 257 of the others').
-- Only the two description columns of these four rows change; the members stay as the source gives them.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
BEGIN
    IF (SELECT count(*) FROM public."Stock_List" WHERE (list_key, definition_en) IN (
        ('INDEX:467', 'Jakarta Composite Index: every stock listed on the IDX.'),
        ('INDEX:558', 'Indonesia Sharia Stock Index: every sharia stock listed on the IDX.'),
        ('INDEX:552', 'Main Board Index: stocks listed on the IDX Main Board.'),
        ('INDEX:553', 'Development Board Index: stocks on the IDX Development Board.'))) <> 4 THEN
        RAISE EXCEPTION 'the four descriptions are not the ones of 20261109_002: read them before writing over them';
    END IF;
END $preflight$;

WITH t(list_key, definition, definition_en) AS (VALUES
 ('INDEX:467', 'Indeks Harga Saham Gabungan: saham yang dihitung BEI dalam IHSG, menurut daftar Stockbit. Sejak 2 November 2026 tanpa saham berkepemilikan terkonsentrasi tinggi (HSC), misalnya BREN, DSSA dan BYAN.',
  'Jakarta Composite Index: the stocks the IDX counts in it, as Stockbit lists them. Since 2 November 2026 without stocks of high shareholding concentration (HSC), such as BREN, DSSA and BYAN.'),
 ('INDEX:558', 'Indeks Saham Syariah Indonesia: saham syariah yang dihitung BEI dalam ISSI, menurut daftar Stockbit. Sejak 1 Desember 2026 tanpa saham berkepemilikan terkonsentrasi tinggi (HSC).',
  'Indonesia Sharia Stock Index: the sharia stocks the IDX counts in it, as Stockbit lists them. Since 1 December 2026 without stocks of high shareholding concentration (HSC).'),
 ('INDEX:552', 'Indeks Papan Utama (Main Board Index): saham Papan Utama yang dihitung BEI dalam indeks ini, menurut daftar Stockbit; sejak akhir 2026 tanpa saham berkepemilikan terkonsentrasi tinggi (HSC).',
  'Main Board Index: the Main Board stocks the IDX counts in it, as Stockbit lists them; since late 2026 without stocks of high shareholding concentration (HSC).'),
 ('INDEX:553', 'Indeks Papan Pengembangan (Development Board Index): saham Papan Pengembangan yang dihitung BEI dalam indeks ini, menurut daftar Stockbit; sejak akhir 2026 tanpa saham berkepemilikan terkonsentrasi tinggi (HSC).',
  'Development Board Index: the Development Board stocks the IDX counts in it, as Stockbit lists them; since late 2026 without stocks of high shareholding concentration (HSC).'))
UPDATE public."Stock_List" AS l SET definition = t.definition, definition_en = t.definition_en, updated_at = now()
FROM t WHERE l.list_key = t.list_key;

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public."Stock_List" WHERE definition LIKE '%(HSC)%' AND definition_en LIKE '%(HSC)%') <> 4
       OR (SELECT count(*) FROM public."Stock_List") <> 66 THEN
        RAISE EXCEPTION 'the four descriptions were not written, or another row changed';
    END IF;
END $verify$;

COMMIT;
