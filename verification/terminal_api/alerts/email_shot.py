"""KS-38 (ERRORS M911): the alert email drawn as a mail reader shows it, for mockup_pairs.mjs (ALERTS_MOCKUP box 10), from
app/alerts.py alert_email with a made-up firing (no market data). Run from apps/edge-bff with its venv:
    .venv/bin/python ../../verification/terminal_api/alerts/email_shot.py OUT     -> OUT/email.html, OUT/email.png"""
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.getcwd())
from app import alerts as A  # noqa: E402

out = sys.argv[1] if len(sys.argv) > 1 else '.'
mail = A.alert_email({'name': 'BBCA trend line break', 'ticker': 'BBCA', 'timeframe': '15m', 'trigger': 'bar'}, 'BBCA, 15m crossed the trend line at 9,875',
                     datetime(2026, 12, 17, 3, 30, tzinfo=timezone.utc), '2026-12-17 10:30', None, False, {'close': 9875, 'target': 9860}, 'https://edge.example')
# the mail's own document, its subject as a mail reader shows it above the body
html = mail['html']
at = html.index('>', html.index('<body')) + 1
subject = (f'<div style="margin:-24px -24px 16px;padding:10px 16px;background:#f5f5f5;border-bottom:1px solid #e5e5e5;font:600 13px Arial,sans-serif">'
           f'{A.email_texts.escape(mail["subject"])}</div>')
page = html[:at] + subject + html[at:]
with open(os.path.join(out, 'email.html'), 'w') as f:
    f.write(page)
from playwright.sync_api import sync_playwright  # noqa: E402
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('EDGE_TEST_CHROMIUM') or None, args=['--no-sandbox'])
    p = b.new_page(viewport={'width': 568, 'height': 800}, device_scale_factor=2)
    p.goto('file://' + os.path.abspath(os.path.join(out, 'email.html')))
    p.locator('body').screenshot(path=os.path.join(out, 'email.png'))
    b.close()
print(os.path.join(out, 'email.png'))
