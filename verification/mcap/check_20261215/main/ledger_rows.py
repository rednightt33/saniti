"""EXEC-MCAP check round 2026-12-15: the recheck ledger rows of its findings (AGENTS.md Findings and fixes, rule 8).
Run from the repository root: python3 verification/mcap/check_20261215/main/ledger_rows.py <fix commit>
Each row's `finding` is the checker's own text from its journal (run, agent, id, severity, verdict: title and what is
wrong), never the fix summary."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
RUN = 'agents_20261215-mcap'     # the run id: agents_YYYYMMDD-<area> (scripts/recheck_doc.py)
LEDGER = ROOT / 'verification/records/recheck_ledger.json'
fix = sys.argv[1]
fix2 = sys.argv[2]          # the sandbox suite's own fix (A-04)
journals = {a: {f['id']: f for f in json.loads((ROOT / f'verification/mcap/check_20261215/{a}.json').read_text())['findings']}
            for a in 'ABCDE'}


def original(fid):
    f = journals[fid[0]][fid]
    return (f"{RUN}, agent {fid[0]}, {fid}, {f['severity']}, {f['status']}: {f['title']}. {f['what_is_wrong']}")


# (id, area, errors, fix_note, runs_on, author_test, recheck_action, status, open_row)
FIXED = [
    ('A-01', 'Market cap: riwayat jumlah saham yang salah sesudah split/bonus (ERRORS M724)', ['M724'],
     'verification/mcap/m3_history_job.py share_spikes (runs of up to 4 ends, SPIKE_RULES, today\'s count) and the dry run\'s changed/emptied counts; test_m3_history_job.py; the stored history unchanged (MC18)',
     'python3 -m pytest verification/mcap/test_m3_history_job.py: 9 pass; dry runs a01_dryrun.log (29 stocks) and a01_fulldry.log (862 stocks, 5,574 values would empty)',
     'Rerun the agent\'s p12/p13 probes on the dry-run plan (not the stored data until MC18 is applied): ALDO 2024-09-30, ASDM, SONA, SGER 2022-06-30 empty, not halved; look for the same mechanism in FY rows and the newest period; a rights issue (a step) keeps its values.'),
    ('A-02', 'Harga harian: satu nilai TradingView rusak menghentikan seluruh run harga (ERRORS M725)', ['M725'],
     'apps/idx-price-cron/price_update.py attach_market_values (each stock\'s parsing guarded: bad_value, bad_history); test_price_mcap.py',
     'python3 -m pytest apps/idx-price-cron: 59 pass, 11 skipped; the new test fails 8 checks on the old code',
     'Rerun the agent\'s malformed quotes (1e30 shares, 1e300 float, 1e20 close time and period end, a scalar history, a non-mapping answer) through attach_market_values and the daily run path: no exception, the prices written, the other stocks keep their values; look for other parsing outside the guard in the run.'),
    ('A-03', 'Market cap: pernyataan "DOSS tanpa jumlah saham TradingView" (ERRORS M722)', ['M722'],
     'SECTOR_FORMULAS.md section 3 and 6, EXEC.md EXEC-MCAP note, DATABASE_CHANGELOG correction, Feature_Catalog texts (migration 20261215_002)',
     'migration 20261215_002 DRYRUN and APPLY read back (cat_apply.log); doc tests pass',
     'Grep the documents, EXEC.md and the catalog for statements that a stock has no TradingView share count; compare with Price_Stock_Indonesia_IDX market_cap_source TV_DAILY rows.'),
    ('A-04', 'CI: suite market-python-sandbox tidak dijalankan (ERRORS M726)', ['M726'],
     'apps/edge-bff/tests/test_cdb_ci_coverage.py (pytest_selections, python_test_files, a new test); .github/workflows/backend-tests.yml job market-python-sandbox; apps/market-python-sandbox/tests/conftest.py (the service log reaches caplog); open part MC23 (root-only tests in CI)',
     'test_cdb_ci_coverage.py: 7 pass (the old guard passed with the gap; the new one named the 60 files before the job was added); the sandbox suite locally (sandbox_suite.log)',
     'Run the guard on a copy where a folder is run only with -m or with a file list that leaves one out: it fails; read the first CI run of backend-tests.yml market-python-sandbox.'),
    ('B-01', 'Dokumen Sector: sumber bobot masih "nilai transaksi" (ERRORS M722)', ['M722'],
     'SECTOR_FORMULAS.md sections 1, 3, 6, 7, 8.8, 9; verification/sector_analysis/CONTRACT.md',
     'scripts/tests/test_sector_formulas_doc.py pass; the figures from docs_probe.log',
     'Read SECTOR_FORMULAS.md and the contract for any statement of the weight basis or of a figure computed on traded value presented as current; recompute two examples.'),
    ('B-03', 'Katalog Feature 08: teks weight_basis menyebut adv20_value (ERRORS M722)', ['M722'],
     'database/migrations/20261215_002_feature_08_catalog_text.sql (applied on dev)',
     'DRYRUN and APPLY with readback (cat_dryrun.log, cat_apply.log); audit_feature_catalog_semantics.py',
     'Read the active Feature_Catalog and Column_Catalog rows of Feature_08_Group_Daily for traded-value wording or premises the data no longer holds.'),
    ('C-01', 'Publisher: stempel tidak mencakup fungsi yang dipanggil (stock_market_cap) (ERRORS M717)', ['M717'],
     'apps/terminal-publisher/fnstamp.py; overview.py, sector.py, leaderboard.py, broker_pnl.py stamps; FP_PRICE_SQL market_cap; Dockerfile; tests test_fnstamp.py, the Dockerfile and schema tests; four formula documents',
     'publisher tests 142 pass with a throwaway Postgres (test_fnstamp.py: a change two calls down changes the stamp); the stamps run on dev (c01_sql.log)',
     'On a throwaway database change a function a stamp only calls (stock_market_cap\'s window): every stamp that depends on it changes; look for any other key in the publisher that names its inputs by hand (fingerprints, carry checks).'),
    ('C-02', 'Dokumen Sector dan kontrak: teks basis lama, kolom value_20d hilang (ERRORS M722)', ['M722'],
     'SECTOR_FORMULAS.md section 7 table (weight, value_20d rows), 8.8, 6; CONTRACT.md',
     'scripts/tests/test_sector_formulas_doc.py pass; BBCA 25 Nov from docs_probe.log',
     'Compare SECTOR_FORMULAS.md section 7 with a sector-day file and the contract with sector-meta and sector-stocks as published.'),
    ('C-03', 'Dokumen Overview: saham tanpa transaksi tidak punya kotak (ERRORS M723)', ['M723'],
     'OVERVIEW_FORMULAS.md section 7', 'scripts/tests/test_overview_formulas_doc.py pass',
     'Count the stocks of an overview-day file against overview_stock_size of that date and read OVERVIEW_FORMULAS.md section 7.'),
    ('D-01', 'Screener worker: rebuild dengan sid sama membuat semua run 500 (ERRORS M718)', ['M718'],
     'apps/screener-worker/src/snapshot.ts (sid with the files\' sha256), thread.ts (fileShas), server.ts (swap, retire guard); tests availability.test.ts, snapshot.test.ts',
     'screener-worker npm test: 181 of 183 pass (the 2 heap tests fail here at HEAD and at 37ef9a05 alike); D\'s repro scripts: a new sid, 200 after the retire',
     'Rerun D\'s repro (a publication that changes only the free float, then only the actions file): the worker keeps answering 200; look for any other cache keyed by the sid that a retire drops.'),
    ('D-02', 'Screener worker: file opsional rusak menahan refresh (ERRORS M719)', ['M719'],
     'apps/screener-worker/src/snapshot.ts (unusable), server.ts (usableFiles); tests', 'availability.test.ts D-02 test pass',
     'Publish an invalid mcap beside newer prices: the newer prices serve, cap REQUIRES_DATA; do the same for the other optional files.'),
    ('D-03', 'Screener: kolom Min/Max berbeda dengan filter yang berlaku (ERRORS M720)', ['M720'],
     'apps/edge-bff/screener/src/universe-ui.ts (the pair as typed, the fields follow the range applied); tests/smoke/m54_market_cap.mjs',
     'npx vitest run tests/page: 1131 pass; tsc; the smoke passes and fails on the old code',
     'Type every order of Min and Max around a refused bound (D\'s and E\'s sequences and others) at 1440, 900 and 390: the fields, heading, chip, count and run agree.'),
    ('D-06', 'Screener: pembulatan angka market cap (ERRORS M721)', ['M721'],
     'apps/edge-bff/screener/src/format.ts compact(); src/cap-filter.ts (toT, toB, tn); tests/page/market-cap.test.ts',
     'npx vitest run tests/page: 1131 pass (values.test.ts expectations kept)',
     'Write values at every unit boundary (999.5e6, 999.6e9, 9.995e12, 99.996e9) and bounds under 0.01T through the filter, column, preview and CSV.'),
    ('E-01', 'Screener: urutan ketik Min/Max mengubah rentang (ERRORS M720)', ['M720'],
     'as D-03', 'as D-03', 'as D-03'),
    ('E-04', 'Screener: pencarian kolom "mkt" tidak menemukan Market cap (ERRORS M720, bagian pencarian)', ['M720'],
     'apps/edge-bff/screener/src/extra-columns.ts LOCAL_COLUMNS short, localHeader; results.ts; layout/columns.ts; the smoke searches "mkt"',
     'the smoke passes; tsc',
     'Search the column picker by every header the table shows; the wording across pages is MC22 (b), not part of this row.'),
]
OPEN = [
    ('B-02', 'Sector: garis Consumer Electronics muncul lagi sejak 15 Des (MC19)', ['M722'], 'EXEC.md EXEC-MCAP register MC19'),
    ('D-04', 'Live: halaman Screener live masih bilang market cap belum disetujui (MC21)', [], 'EXEC.md EXEC-MCAP register MC21'),
    ('E-02', 'Sector: baris terakhir daftar Pair matrix terpotong 4 px di 390 px (ERRORS M727)', ['M727'], 'PLAN.md SECTOR-WINDOWS-390'),
    ('E-03', 'Sector/Screener: alasan pilihan nonaktif hanya di tooltip (MC22 a)', [], 'EXEC.md EXEC-MCAP register MC22'),
    ('E-05', 'Screener: format angka market cap beda dengan halaman lain (MC22 c)', [], 'EXEC.md EXEC-MCAP register MC22'),
]
FEATURES = ['feature/mcap-daily-and-history', 'feature/mcap-m5-1-leaderboard-traded-value',
            'feature/mcap-m5-2-m5-3-overview-sector-market-cap', 'feature/mcap-m5-4-screener-market-cap']

d = json.loads(LEDGER.read_text())
rows = d['rows']
have = {r['key'] for r in rows}
for fid, area, errors, note, test, action in FIXED:
    key = f'{RUN}/{fid}'
    assert key not in have, key
    rows.append({'key': key, 'execution': 'EXEC-MCAP', 'area': area, 'run': RUN, 'finding_id': fid,
                 'title': journals[fid[0]][fid]['title'], 'finding': original(fid), 'errors': errors,
                 'fix_commits': [fix, fix2] if fid == 'A-04' else [fix], 'fix_note': note, 'runs_on': 'branch', 'author_test': test, 'status': 'waiting',
                 'open_row': '', 'recheck': [], 'recheck_action': action, 'tested_out_by': 'none',
                 'evidence': f'verification/mcap/check_20261215/{fid[0]}.json; main/VERDICTS.md; ERRORS_AND_SOLUTIONS.md {", ".join(errors)}',
                 'from': 'fix'})
for fid, area, errors, owner in OPEN:
    key = f'{RUN}/{fid}'
    assert key not in have, key
    rows.append({'key': key, 'execution': 'EXEC-MCAP', 'area': area, 'run': RUN, 'finding_id': fid,
                 'title': journals[fid[0]][fid]['title'], 'finding': original(fid), 'errors': errors,
                 'fix_commits': [], 'fix_note': '', 'runs_on': 'none', 'author_test': '', 'status': 'open',
                 'open_row': owner, 'recheck': [], 'recheck_action': '', 'tested_out_by': 'none',
                 'evidence': f'verification/mcap/check_20261215/{fid[0]}.json; main/VERDICTS.md', 'from': 'fix'})
for r in rows:
    if r['key'] in FEATURES:
        r['status'] = 'checked'
        r['evidence'] = (r['evidence'] + '; checked in check_20261215 (5 checkers Sonnet 5.5 high, 2026-12-15; journals '
                         'verification/mcap/check_20261215/A-E.json, verdicts main/VERDICTS.md): findings rows check_20261215/*')
    if r['key'] == 'errors/M678':
        r['recheck'].append({'run': RUN, 'round': 1, 'verdict': 'partly', 'date': '2026-12-15',
                             'evidence': 'verification/mcap/check_20261215/A.json A-04: market-python-sandbox ran 2 of 60 test files; its remainder fixed as M726 (row agents_20261215-mcap/A-04)'})
        r['status'] = 'partly'
LEDGER.write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
print(len(FIXED), 'fixed rows,', len(OPEN), 'open rows')
