"""The re-check agents_20261215-mcap-r1 (the user 2026-12-15: 5 agents Sonnet 5.5 medium) into the recheck ledger: each
row's round (verdict as its agent wrote it), the rows found partly fixed back to waiting with the fix of their rest, the
re-check's own findings as rows of their own, and the open rows the user answered (MC19, MC22).
Run from the repository root: python3 verification/mcap/recheck_20261215/main/ledger_recheck.py <screener fix commit>"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
LEDGER = ROOT / 'verification/records/recheck_ledger.json'
RUN = 'agents_20261215-mcap-r1'
SCR = sys.argv[1]
J = {a: json.loads((ROOT / f'verification/mcap/recheck_20261215/{a}.json').read_text()) for a in ('R1', 'R2', 'R3', 'R4', 'R5')}
# the agent each row went to (items_R*.json)
AGENT = {'D-01': 'R1', 'D-02': 'R1', 'D-03': 'R2', 'E-01': 'R2', 'D-06': 'R2', 'E-04': 'R2', 'C-01': 'R3',
         'C-02': 'R4', 'C-03': 'R4', 'B-01': 'R4', 'B-03': 'R4', 'A-03': 'R4', 'A-01': 'R5', 'A-02': 'R5', 'A-04': 'R5', 'M716': 'R5'}
# the rest of a partly fixed row: its fix commits
REST = {'D-02': ['2edc3278'], 'A-01': ['1681dc33', 'e0ef1023'], 'A-04': ['1681dc33']}
NEW = [  # the re-check's own findings: (agent, id, area, errors, fix commits, fix note, author test)
    ('R1', 'R1-N1', 'Screener worker: file opsional yang gagal dibaca menahan refresh (ERRORS M719 bagian 2)', ['M719'], ['2edc3278'],
     'apps/screener-worker/src/refresh.ts (an optional file over the cap left out), thread.ts (one it cannot read left out), snapshot.ts (unreadable); tests/availability.test.ts',
     'screener-worker availability, snapshot and refresh tests: 34 pass (the four file-level cases and a required file over the cap)'),
    ('R2', 'R2-N1', 'Screener: field yang ditolak merebut fokus dari field berikutnya (ERRORS M720)', ['M720'], [SCR],
     'apps/edge-bff/screener/src/refuse.ts, universe-ui.ts, builder.ts; the m54 smoke types Min, Tab, Max',
     'tsc; npx vitest run tests/page; node tests/smoke/m54_market_cap.mjs'),
    ('R2', 'R2-N2', 'Screener: pembulatan compact() pada nilai seri dan unit xfmt() (ERRORS M721)', ['M721'], [SCR],
     'apps/edge-bff/screener/src/format.ts compact (the value rounded once), xfmt (the unit after rounding); tests/page/market-cap.test.ts',
     'npx vitest run tests/page'),
    ('R3', 'R3-N1', 'Publisher: stempel bergantung pada search_path sesi (ERRORS M717)', ['M717'], ['7949ba2b'],
     'apps/terminal-publisher/fnstamp.py (public.name(identity arguments)); tests/test_fnstamp.py', 'publisher tests with a throwaway Postgres; dev probes fnstamp3.log'),
    ('R3', 'R3-N2', 'Publisher: panggilan bertanda kutip dan BEGIN ATOMIC tidak terlihat (ERRORS M717)', ['M717'], ['7949ba2b', '2edc3278'],
     'apps/terminal-publisher/fnstamp.py (quoted names, pg_depend, prosqlbody); tests/test_fnstamp.py', 'publisher tests with a throwaway Postgres; dev probes fnstamp3.log (9-63 ms)'),
    ('R5', 'R5-N1', 'CI: job market-python-sandbox merah di runner non-root (ERRORS M726)', ['M726'], ['1681dc33'],
     'apps/market-python-sandbox/tests/conftest.py (a test folder under the temp directory unless root)',
     'the sandbox suite as a non-root user: 665 passed, 264 skipped (sandbox_suite_nonroot_after_fix.log)'),
    ('R5', 'R5-N2', 'Market cap: sisa SGER dan kuartal benar yang ikut ditandai (ERRORS M724)', ['M724'], ['1681dc33', 'e0ef1023'],
     'verification/mcap/m3_history_job.py share_spikes (walked back from today\'s basis, a run that comes back); tests; MC18 written with it',
     'verification/mcap/test_m3_history_job.py 9 pass; the rule on the stored series of 17 stocks (series.log); dry run a01_fulldry3.log'),
    ('R5', 'R5-N3', 'CI: penjaga menerima bentuk -mfoo, --collect-only, || true, echo (ERRORS M726)', ['M726'], ['1681dc33'],
     'apps/edge-bff/tests/test_cdb_ci_coverage.py picks_a_part, runs_for_real', 'test_cdb_ci_coverage.py 7 pass'),
    ('R5', 'R5-N4', 'Harga harian: satu nilai kutipan bukan mapping menggagalkan semua market cap hari itu (ERRORS M725)', ['M725'], ['1681dc33'],
     'apps/idx-price-cron/price_update.py fetch_quotes; test_price_mcap.py', 'idx-price-cron tests 60 pass; the new test fails on the old code'),
    ('R5', 'R5-N5', 'Harga harian: alasan dihitung dua kali untuk riwayat rusak (ERRORS M725)', ['M725'], ['1681dc33'],
     'apps/idx-price-cron/price_update.py attach_market_values count', 'test_price_mcap.py'),
]
MC22 = {'E-03': ([SCR, 'cafb42f7'], 'apps/edge-bff/sector/src/xv.ts seg (a disabled choice\'s reason as visible text), sector.css; apps/edge-bff/screener/src/dialogs.ts (menu), results.ts (bulk bar), screener.css',
                 'sector vitest 164 pass (tests/xv.test.ts), tests/look/windows.mjs; screener tests/page, smoke'),
        'E-05': ([SCR], 'apps/edge-bff/screener/src/format.ts capText (shared rp), results.ts, preview.ts; the m54 smoke reads "Rp 317.00T"',
                 'npx vitest run tests/page; node tests/smoke/m54_market_cap.mjs')}

d = json.loads(LEDGER.read_text())
rows = {r['key']: r for r in d['rows']}


def verdict_of(fid):
    a = AGENT[fid]
    key = 'errors/M716' if fid == 'M716' else f'agents_20261215-mcap/{fid}'
    item = next(i for i in J[a]['items'] if i['key'] == key)
    return key, item['verdict'], a


for fid in AGENT:
    key, verdict, a = verdict_of(fid)
    r = rows[key]
    r['recheck'].append({'run': RUN, 'round': 1, 'verdict': verdict, 'date': '2026-12-15',
                         'evidence': f'verification/mcap/recheck_20261215/{a}.json ({a}), the item {key}'})
    if verdict == 'fixed':
        r['status'] = 'fixed'
        r['tested_out_by'] = f'{RUN} ({a}, Sonnet 5.5 medium)'
    else:                                   # partly: its rest fixed, waiting for a re-check the user approves
        r['fix_commits'] = r['fix_commits'] + [c for c in REST[fid] if c not in r['fix_commits']]
        r['status'] = 'waiting'
for a, fid, area, errors, commits, note, test in NEW:
    f = next(x for x in J[a]['new_findings'] if x['id'] == fid)
    key = f'{RUN}/{fid}'
    assert key not in rows, key
    d['rows'].append({'key': key, 'execution': 'EXEC-MCAP', 'area': area, 'run': RUN, 'finding_id': fid, 'title': f['title'],
                      'finding': f"{RUN}, agent {a}, {fid}, {f['severity']}, {f['status']}: {f['title']}. {f['what_is_wrong']}",
                      'errors': errors, 'fix_commits': commits, 'fix_note': note, 'runs_on': 'branch', 'author_test': test,
                      'status': 'waiting', 'open_row': '', 'recheck': [], 'recheck_action': 'Reproduce the finding as its agent wrote it; look for the same mechanism elsewhere.',
                      'tested_out_by': 'none', 'evidence': f'verification/mcap/recheck_20261215/{a}.json', 'from': 'fix'})
for fid, (commits, note, test) in MC22.items():
    r = rows[f'agents_20261215-mcap/{fid}']
    r.update({'fix_commits': commits, 'fix_note': note + ' (MC22, the user 2026-12-15)', 'runs_on': 'branch', 'author_test': test,
              'status': 'waiting', 'open_row': '', 'recheck_action': 'Read every disabled choice and every market-cap figure of the Screener, Sector and Overview at 1440 and 390 px: a reason readable without a hover; one rupiah shape.'})
r = rows['agents_20261215-mcap/B-02']
r.update({'status': 'accepted', 'open_row': 'EXEC.md EXEC-MCAP register MC19 (answered 2026-12-15: keep)'})
LEDGER.write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
print('done')
