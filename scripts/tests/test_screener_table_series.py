"""EXEC-SCREENER-SIMPLE stage 1: apps/screener-table/src/series.json, the list of every figure the new Screener's table
holds, is what apps/screener-table/scripts/build-series.mjs writes now from catalog.json and the Screener page's card
builder. A changed indicator, setting or card builder without the rebuilt list fails here."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.generated_file
@pytest.mark.skipif(not shutil.which('node'), reason='node is not installed')
def test_the_series_list_is_what_the_catalog_gives():
    run = subprocess.run(['node', 'apps/screener-table/scripts/build-series.mjs', '--check'], cwd=ROOT, capture_output=True, text=True)
    assert run.returncode == 0, run.stdout + run.stderr
