"""EXEC-CORP-ACTION F4 (the user's go 2026-11-30, UD94; UD97 "B": the admin only until the page looks right): the
Corporate Actions page's data, relayed by the page-files mechanism (app/pages.py) as /api/v1/corp_actions/index and
/api/v1/corp_actions/file/<name>, behind the capability corp_actions.view (migration 20261130_050: no plan holds it, the
admin through '*').

The files are the publisher's family corp_actions/ (apps/terminal-publisher/corp_actions.py): corp_actions-events, every
corporate action with its terms and payout figures (CORP_ACTION_FORMULAS.md), and its two parts corp_actions-recent (what
the page's first view needs) and corp_actions-older (the rows before it), ERRORS M653 item 5."""
from __future__ import annotations

import re

from .pages import PageFiles

NAME = re.compile(r'corp_actions-(events|recent|older)')          # publisher corp_actions.NAME


def CorpActions(settings, clock=None):
    kw = {'clock': clock} if clock else {}
    return PageFiles(settings, 'corp_actions', NAME, 'Corporate Actions',
                     'corp_actions-events, corp_actions-recent, corp_actions-older', **kw)
