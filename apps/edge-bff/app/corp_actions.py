"""EXEC-CORP-ACTION F4 (the user's go 2026-11-30, UD94; UD97 "B": the admin only until the page looks right): the
Corporate Actions page's data, relayed by the page-files mechanism (app/pages.py) as /api/v1/corp_actions/index and
/api/v1/corp_actions/file/<name>, behind the capability corp_actions.view (migration 20261130_050: no plan holds it, the
admin through '*').

The file is the publisher's family corp_actions/ (apps/terminal-publisher/corp_actions.py): corp_actions-events, every
corporate action with its terms and payout figures (CORP_ACTION_FORMULAS.md)."""
from __future__ import annotations

import re

from .pages import PageFiles

NAME = re.compile(r'corp_actions-events')          # publisher corp_actions.NAME


def CorpActions(settings, clock=None):
    kw = {'clock': clock} if clock else {}
    return PageFiles(settings, 'corp_actions', NAME, 'Corporate Actions', 'corp_actions-events', **kw)
