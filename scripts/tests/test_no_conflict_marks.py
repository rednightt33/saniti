"""No tracked file holds the marks of a merge that was not finished (ERRORS M1251: three times in a week they were committed with the record files, and no test saw them)."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def marked(root):
    # -I: no binary file; a mark stands at the start of its line, with the name of a side after it
    r = subprocess.run(['git', 'grep', '-nIE', r'^(<{7}|>{7}) [^ ]'], cwd=root, capture_output=True, text=True)
    assert r.returncode in (0, 1), r.stderr
    return r.stdout.splitlines()


def test_no_file_holds_the_marks_of_a_conflict():
    found = marked(ROOT)
    assert not found, 'a merge was committed unfinished, join both sides by hand:\n' + '\n'.join(x[:160] for x in found[:20])


def test_the_check_sees_one(tmp_path):
    subprocess.run(['git', 'init', '-q', str(tmp_path)], check=True)
    (tmp_path / 'a.md').write_text('one\n' + '<' * 7 + ' HEAD\ntwo\n' + '=' * 7 + '\nthree\n' + '>' * 7 + ' origin/main\n')
    subprocess.run(['git', 'add', 'a.md'], cwd=tmp_path, check=True)
    assert len(marked(tmp_path)) == 2
