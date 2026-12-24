"""EXEC-CRYPTO-PAGES D2 (the user 2026-12-24): the code of an instrument has one rule, apps/edge-bff/catalog/instrument_codes.json.
A service cannot read that file from its own image, so each keeps a copy in its code; this compares every copy with it.
Step T2 adds the readers of an IDX code (terminal-api, the pages, the workers) as they learn the asset code."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RULE = json.loads((ROOT / 'apps/edge-bff/catalog/instrument_codes.json').read_text())


def test_the_rules_are_what_the_pages_and_the_database_use():
    assert RULE['idx'] == '^[A-Z0-9]{1,12}$'                    # terminal-api's TICKER
    assert re.fullmatch(RULE['asset'][1:-1], 'CRYPTO:BTC') and not re.fullmatch(RULE['asset'][1:-1], 'BTC')
    # no code is both: an asset code holds a colon, an IDX code cannot
    assert ':' in RULE['asset'] and ':' not in RULE['idx']


def test_every_copy_of_the_asset_rule_is_the_rule():
    asset = RULE['asset']
    publisher = (ROOT / 'apps/asset-publisher/publisher.py').read_text()
    assert f"CODE = re.compile(r'{asset}')" in publisher
    loader = (ROOT / 'apps/asset-price-loader/loader.py').read_text()
    code = re.search(r'^CODE = re\.compile\(r"([^"]+)"\)', loader, re.M).group(1)
    assert asset.endswith(f':{code}$')                         # the loader makes the code after the class
    migration = (ROOT / 'database/asset_migrations/20261224_006_asset_code_and_venue_name.sql').read_text()
    assert migration.count(f"'{asset}'") == 2                   # the rows it renames and the CHECK it adds
