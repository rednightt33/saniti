"""The module specifiers a TypeScript file imports, for the tests that walk a page's sources the way its image build
copies them (test_backtest.py and test_screener.py, ERRORS M461). Comments are left out first: a comment's prose such as
`after "% distance from", before "Close"` is not an import (CI on 0ca09496, 2026-12-18: the Backtest page's walk read
it in screener/src/entries.ts as an import of the package ', before ')."""
import re

SPEC = re.compile(r"""(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]""")
BLOCK = re.compile(r'/\*.*?\*/', re.S)
LINE = re.compile(r'(^|[\s;{}(),])//[^\n]*')       # a // after a space or a separator: not the // of a URL in a string


def specs_of(text):
    return SPEC.findall(LINE.sub(r'\1', BLOCK.sub('', text)))
