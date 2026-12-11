"""ERRORS M653 item 5 (the user 2026-12-11, UD198 "A dan B bangun"): the Corporate Actions file is published whole and as
two parts (apps/terminal-publisher/corp_actions.py FILE, RECENT, OLDER). Three places name those files: the publisher,
this relay (app/corp_actions.py NAME) and the page (corp_actions/src/api.ts). A name one of them does not know is a file
the page asks for and the relay refuses, or one the publisher writes and nobody reads."""
import re
from pathlib import Path

from app import corp_actions as relay

REPO = Path(__file__).resolve().parents[3]
PUBLISHER = (REPO / 'apps' / 'terminal-publisher' / 'corp_actions.py').read_text()
PAGE = (REPO / 'apps' / 'edge-bff' / 'corp_actions' / 'src' / 'api.ts').read_text()


def constant(text, name):
    found = re.search(rf"^{name} = '([^']+)'", text, re.M)
    assert found, f'apps/terminal-publisher/corp_actions.py has no module-level {name} = \'...\''
    return found.group(1)


def test_the_publisher_the_relay_and_the_page_name_the_same_files():
    written = {constant(PUBLISHER, n) for n in ('FILE', 'RECENT', 'OLDER')}
    assert len(written) == 3
    pattern = re.search(r"^NAME = re\.compile\(r'([^']+)'\)", PUBLISHER, re.M)
    assert pattern, 'the publisher has no module-level NAME = re.compile(r\'...\')'
    publisher = re.compile(pattern.group(1))
    assert relay.NAME.pattern == publisher.pattern
    for name in written:
        assert publisher.fullmatch(name) and relay.NAME.fullmatch(name), name
    for name in ('corp_actions-x', 'corp_actions-events-2026', 'radar-meta', 'corp_actions-'):
        assert not publisher.fullmatch(name) and not relay.NAME.fullmatch(name), name
    # the page asks for exactly the files the publisher writes
    line = re.search(r"^export const FILE = '([^']+)', RECENT = '([^']+)', OLDER = '([^']+)';", PAGE, re.M)
    assert line, 'corp_actions/src/api.ts no longer names FILE, RECENT and OLDER on one line'
    assert set(line.groups()) == written


def test_the_refusal_names_every_file_of_the_family():
    """The INVALID_NAME text lists the names a caller may ask for (app/pages.py messages)."""
    pages = relay.CorpActions(type('S', (), {'terminal_url': ''})())
    for name in {constant(PUBLISHER, n) for n in ('FILE', 'RECENT', 'OLDER')}:
        assert name in pages.text['INVALID_NAME'], name
