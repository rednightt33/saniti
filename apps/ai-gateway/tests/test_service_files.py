"""What puts the two services up: the login script on the real migrations, and the two images."""
import os
import re
import secrets
import subprocess
import sys
from pathlib import Path

import psycopg
import pytest

HERE = Path(__file__).resolve().parents[1]
SCRIPT = HERE.parents[1] / 'scripts/provision_ai_gateway_login.py'
WHO = {'AI_GATEWAY_DB_PASSWORD': ('ai_gateway_login', 'INSERT INTO ai_trader.note'), 'AI_ENGINE_DB_PASSWORD': ('ai_trader_engine_login', 'UPDATE ai_trader.trade')}


def provision(database, **env):
    r = subprocess.run([sys.executable, str(SCRIPT)], env={'PATH': os.environ['PATH'], 'DATABASE_URL': database['owner'], **env}, capture_output=True, text=True, timeout=60)
    return r.returncode, r.stdout + r.stderr


@pytest.fixture
def none_left(database):
    yield
    with psycopg.connect(database['owner'], autocommit=True) as c:
        for login, _ in WHO.values():
            c.execute(f'DROP ROLE IF EXISTS {login}')


def test_each_login_reaches_what_the_migrations_gave_it(database, none_left):
    said = {}                                              # the gateway does not read ai_trader.equity nor ai_trader.owner_call
    for name in WHO:
        password = secrets.token_urlsafe(40)
        for _ in range(2):                                 # made, then rotated
            code, said[name] = provision(database, **{name: password})
            assert code == 0 and password not in said[name], said[name]
    assert re.search(r'ai_gateway_login provisioned; on the 26 tables .* INSERT on 12, UPDATE on 0', said['AI_GATEWAY_DB_PASSWORD']), said
    assert re.search(r'ai_trader_engine_login provisioned; on the 28 tables .* INSERT on 18, UPDATE on 9', said['AI_ENGINE_DB_PASSWORD']), said


def test_a_right_nobody_gave_in_a_migration_stops_it(database, none_left):
    password = secrets.token_urlsafe(40)
    for wrong, back in (('GRANT UPDATE ON ai_trader.decision TO PUBLIC', 'REVOKE UPDATE ON ai_trader.decision FROM PUBLIC'),
                        ('CREATE TABLE public.elsewhere (a int); GRANT SELECT ON public.elsewhere TO ai_trader_engine', 'DROP TABLE public.elsewhere'),
                        ('GRANT DELETE ON ai_trader.trade TO ai_trader_engine', 'REVOKE DELETE ON ai_trader.trade FROM ai_trader_engine')):
        with psycopg.connect(database['owner'], autocommit=True) as c:
            c.execute(wrong)
            try:
                code, said = provision(database, AI_ENGINE_DB_PASSWORD=password)
                assert code != 0 and 'rolled back' in said and password not in said, (wrong, said)
                assert not c.execute("SELECT 1 FROM pg_roles WHERE rolname = 'ai_trader_engine_login'").fetchone(), 'nothing is left of a refusal'
            finally:
                c.execute(back)


def test_whose_login_must_be_plain(database):
    for env in ({}, {n: 'x' * 40 for n in WHO}, {'AI_ENGINE_DB_PASSWORD': 'short'}):
        code, said = provision(database, **env)
        assert code != 0 and 'required' in said, env


def test_the_two_images_differ_by_their_door_alone():
    a, b = ([l for l in (HERE / f).read_text().splitlines() if not l.startswith('#')] for f in ('Dockerfile', 'engine.Dockerfile'))
    assert a[:-1] == b[:-1] and a[-1].replace('app.main', 'app.engine.main') == b[-1] and a != b


def test_the_five_texts_speak_of_tools_that_exist():
    """the text of a scheduled task is no code: a tool renamed here would be asked for in vain at every call"""
    import re
    import sys
    from pathlib import Path
    here = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(here / 'task'))
    from text import FREE, MOST_BYTES, text
    from app.tools import build
    tools = set(build(None, None, 1, lambda: '', None)._tool_manager._tools)
    given = {p for t in build(None, None, 1, lambda: '', None)._tool_manager._tools.values() for p in (*t.parameters['properties'], *(q for d in t.parameters.get('$defs', {}).values() for q in d.get('properties', {})))}
    texts = [text(n) for n in range(1, 11)]
    assert ['BRIEFING PEMILIK' in t for t in texts] == [n in (2, 7, 10) for n in range(1, 11)] and '# Strategy Mandate — Absorption & Its Aftermath' in texts[9] and texts[6].index('CARA BERPIKIR') < texts[6].index('# Trapped Extremes') < texts[6].index('KENAPA ANDA DIPANGGIL')
    # the indicators and outputs the texts name, as EDGE's own lists of indicators have them
    src = here.parent / 'edge-bff' / 'terminal' / 'src'
    # the strategies of Claude 2, 7 and 10 that their owner's briefings name
    its_own = {'squeeze_gagal_short', 'short_crush_oi_naik_lit', 'short_crush_habis', 'long_habis_dorongan_kedua_pump', 'beli_diserap_bawah', 'beli_diserap_tembus', 'dasar_baru_lesu', 'puncak_lesu_spot', 'short_bayar_tembus', 'funding_dibayar_balik_atas',
               'long_jebakan_dalam_tren_naik', 'long_menyerah_pump', 'long_sapuan_low_pump', 'long_terjebak_tren_naik', 'short_long_baru_eth_cvx', 'short_long_baru_terjebak', 'short_menyerah_vwap', 'short_sapuan_high'}
    listed = {x for f in ('data/indRegistry.json', 'app/lab/deriv/registry.json') for x in re.findall(r'"([a-z0-9_]+)"', (src / f).read_text())}
    assert {'swing_high', 'swing_low', 'alpha_price_structure_v2', 'dv_trap', 'in_l'} <= listed and all('alpha_price_structure_v2' in t for t in texts)
    for n, t in enumerate(texts, 1):
        assert not re.search(r'\{\w*\}', t) and f'(claude-{n})' in t and f'"EDGE AI Trader{"" if n == 1 else f" {n}"}"' in t and 'kuota' not in t
        assert set(re.findall(r'\b[a-z]+(?:_[a-z]+)+\b', t)) <= tools | given | listed | {'edge_stat'} | (its_own if n in (2, 7, 10) else set()), set(re.findall(r'\b[a-z]+(?:_[a-z]+)+\b', t)) - tools - given - listed
        assert ('Understanding Market Dynamics' in t) == ('confirmed_by' in t) == (n not in FREE) and ('siapa yang terpaksa bergerak' in t) == (n in FREE)
        # the user 2026-12-31: the least figures hold for 1 and 5 too ("A saja, tanpa B dan tanpa C"), and nothing anyone reads says that no figure is asked for
        assert 'SYARAT WAJIB STRATEGI BARU DAN TRADE YANG ANDA BUKA SENDIRI' in t and not any(w in t for w in ('Tidak ada angka minimum dari EDGE', 'yang angkanya belum meyakinkan pun boleh diluncurkan', 'HANYA INI')) and 'trade-nya tetap Anda tinjau' in t and len(t.encode()) <= 65536
        # sub-agents as before the midday of 2026-12-31 (the user: "kita kembalikan ke sebelumnya ... dari sisi how to assign sub agents"): research of 6 to 10 is divided among them, 2 to 4 are held to a Statistician alone, and nobody to a number of Seekers or of rounds
        assert not any(w in t for w in ('TIGA SEEKER', 'tiga Seeker', 'tiga putaran', 'research_skipped')) and ('RISET DENGAN SUB-AGENT' in t) == ('Sub-agent wajib dipakai untuk riset' in t) == (n > 5) and ('Sub-agent lain boleh dipakai bila memang perlu.' in t) == (n in (2, 3, 4))
        # the user 2026-12-31: "di-enforce saja di prompt biar main AI agent yang melakukan ibaratnya refleksi", of all of them
        assert 'REFLEKSI TRADE (WAJIB, ANDA SENDIRI)' in t and 'refleksikan dulu setiap trade yang baru selesai (REFLEKSI TRADE, wajib)' in t and t.index('REFLEKSI TRADE (WAJIB') < t.index('TINJAUAN (REVIEWER)')
        assert (n in (1, 5)) == ('STATISTICIAN (BOLEH DIPAKAI, BOLEH TIDAK)' in t) == ('wajib diluncurkan: Anda tetap menilai.' in t) == ('9. Setiap masuk punya sekurangnya satu kondisi ekstrem' not in t)
        assert (f'paling lambat {48 if n == 2 else 168} jam sesudah masuk ({2 if n == 2 else 7} hari)' in t) and ('168' in t) == (n != 2)
        assert ('9. Setiap masuk punya sekurangnya satu kondisi ekstrem' in t) == ('STATISTICIAN (WAJIB' in t) == (n not in FREE) and '8. Setiap masuk berdiri di atas statistik titik masuknya' in t and ('Tulis di weighed, by: statistician.' in t) == (n not in FREE) and ('Tulis di weighed, by: myself, atau' in t) == (n in FREE), 'the owner asks it of all but 1 and 5'
        # the user 2027-01-01 ("ok A"): what an AI adds of its own holds no launch back; its right to hold one it doubts is the user's too (2026-12-29: "Kalau kondisinya masih ragu ya jangan dijalankan")
        assert all(w in t for w in ('Jangan menambah syarat sendiri di atas syarat pemilik', 'menunggu sejumlah sinyal baru', 'membelah hasil menurut waktu', 'profit factor 1,3, kekuatan bukti 3', 'Bila masih ragu boleh ditahan, dengan alasan dan angkanya')) and 'masih ragu, jangan' not in t
        assert 'TINJAUAN SEKALI' not in t and len(t.encode()) <= MOST_BYTES, (n, len(t.encode()))
        # the user 2027-01-02: "AI harus tahu kriteria edge agar ketika dia craft strategy take into account bagaimana edge menilai"
        assert all(w in t for w in ('dalam R dan bukan persen', 'kalkulator EDGE, edge_stat.py', 'Pastikan kandidat terbaik dengan count_entry')) and ('Tester menguji tiap kombinasi di tiap koin dengan edge_stat.py' in t) == (n > 5)
    # the user 2027-01-01 ("Ok"): momentum is what Claude 2 begins from and no fence, for a good strategy against the push met the owner's figures and was held back by these words alone
    assert 'Momentum adalah fokus utama riset Anda, bukan pagar.' in texts[1] and 'replaces the general instruction' not in texts[1] and 'This applies to new research' not in texts[1]
    assert len(set(texts)) == 10
