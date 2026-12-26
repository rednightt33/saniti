"""The check round of 2026-12-26 (agents_20261226-all-r1), the shell's finding B10-F1 (ERRORS M1199)."""
import re
from pathlib import Path

STATIC = Path(__file__).resolve().parents[1] / 'static'


def test_the_shell_reads_an_address_ticker_as_the_terminal_does():
    # /terminal?s=tlkm is TLKM: the Terminal reads it so (terminal/src/app/tab.ts tabSymbol, M1106), the shell read capitals alone
    # and kept the tab's former ticker. One reader, addressTicker; the only other look at `s` compares the address with the one to write
    js = (STATIC / 'edge-app.js').read_text()
    reads = [l.strip() for l in js.splitlines() if '.get("s")' in l]
    assert len(reads) == 2, reads
    assert reads[0].startswith('const addressTicker =') and '.trim().toUpperCase()' in reads[0]
    assert 'hereTick' in reads[1]
    assert len(re.findall(r'addressTicker\(', js)) == 2
