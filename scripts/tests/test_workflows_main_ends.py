"""UD661 (the user 2026-12-26: "Kirim dan atur CI"; ERRORS M701, M1197): a check that runs on every push lets a run of `main`
end. With several sessions pushing `main` within the 20 to 40 minutes a suite takes, each push cancelled the run before it and
no red was ever seen. On a branch a newer push still cancels the older run. GitHub keeps one run going and one waiting per
group, so on `main` the newest commit waits behind the one that runs and those between are left out."""
import re
from pathlib import Path

WORKFLOWS = Path(__file__).resolve().parents[2] / '.github/workflows'
KEEPS = "${{ github.ref != 'refs/heads/main' }}"


def cancels_main(text):
    """whether a push of main would cancel the run of main before it"""
    on = re.search(r'(?ms)^on:\n(.*?)^\S', text)
    rule = re.search(r'(?m)^ *cancel-in-progress: *(.+?)(?: +#.*)?$', text)
    return bool(on and re.search(r'(?m)^  push:', on.group(1)) and rule and rule.group(1) not in ('false', KEEPS))


def test_a_run_of_main_is_never_cancelled_by_the_next_push():
    files = {p.name: p.read_text(encoding='utf-8') for p in sorted(WORKFLOWS.glob('*.yml'))}
    assert sum(KEEPS in t for t in files.values()) >= 5, 'the rule was not found where it stood (UD661)'
    assert [n for n, t in files.items() if cancels_main(t)] == [], f'write `cancel-in-progress: {KEEPS}`'


def test_the_check_catches_a_workflow_that_cancels_main():
    text = 'on:\n  push:\n\nconcurrency:\n  group: x\n  cancel-in-progress: %s\n\njobs:\n'
    assert cancels_main(text % 'true') and not cancels_main(text % 'false') and not cancels_main(text % (KEEPS + '   # why'))
    assert not cancels_main((text % 'true').replace('  push:', '  schedule:'))
