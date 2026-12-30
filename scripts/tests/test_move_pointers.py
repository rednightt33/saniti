"""scripts/move-pointers.ts (ERRORS M467): the line pointers of SCREENER_ONBOARDING.md are moved after the code they cite, and one whose own line changed is left to a person."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
NODE = ['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', './apps/backtest-worker/loader/register.mjs']
CASE = r"""
import { moved, movePointers } from './scripts/move-pointers.ts';
const diff = '@@ -2,0 +3,2 @@\n+a\n+b\n@@ -6,2 +8 @@\n-x\n-y\n+z\n@@ -9 +10,0 @@\n-q\n';
const code = ['', 'const one = 1;', 'new', 'new', 'function two() {', '}'], doc = '## 1\n\n`apps/a/x.ts:2` `one`, `two`, `:3-4`, `apps/a/x.ts:6` `gone`\n';
const r = movePointers(doc, ['apps/a/x.ts'], f => f === 'apps/a/x.ts' ? code : null, () => '@@ -2,0 +3,2 @@\n+new\n+new\n');
console.log(JSON.stringify({ lines: [1, 2, 3, 5, 6, 7, 8, 9, 10].map(n => moved(diff, n)), text: r.text, moved: r.moved, left: r.left }));
"""


@pytest.mark.skipif(not shutil.which('node'), reason='needs Node')
def test_pointers_are_moved_after_their_code():
    out = subprocess.run([*NODE, '--input-type=module-typescript', '-e', CASE], cwd=ROOT, capture_output=True, text=True, timeout=60)
    assert out.returncode == 0, out.stderr[-600:]
    r = json.loads(out.stdout)
    assert r['lines'] == [1, 2, 5, 7, None, None, 9, None, 10], 'before an edit as it was, after it moved, on a changed line none'
    assert '`apps/a/x.ts:2` `one`' in r['text'] and '`:5-6`' in r['text'], 'a right pointer stays, a range moves whole'
    assert r['moved'] == 2 and len(r['left']) == 1 and 'has 6 lines, not 8' in r['left'][0], 'one that still names nothing is told'
