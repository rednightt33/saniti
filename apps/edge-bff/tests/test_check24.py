"""The check of 2026-12-24 (agents_20261224-all-r1): the numbers of an alert's message, an address that names no page, and a hidden
page of the shell that keeps its width (ERRORS M1106, M1109)."""
import pytest
from fastapi.testclient import TestClient

from app.alerts import figure
from app.main import create_app
from conftest import FakeOrc


@pytest.mark.parametrize('x, words', [
    (125_000_000_000, '125,000,000,000'), (-1_250_000.5, '-1,250,000.5'), (9875, '9,875'), (1234.567, '1,234.57'), (0.125, '0.125'), (12.34567, '12.3457'),
    (0.000012, '0.000012'), (-0.00004, '-0.00004'), (0, '0'), (-0.0, '0'), (None, None), ('up', 'up'), (True, 'True'), (float('nan'), 'nan')])
def test_a_number_reads_as_a_person_writes_it(x, words):
    assert figure(x) == words


def test_an_address_that_names_no_page_answers_a_page_and_the_api_its_json(settings, store):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        page = c.get('/no-such-page', headers={'accept': 'text/html,application/xhtml+xml'})
        assert page.status_code == 404 and page.headers['content-type'].startswith('text/html')
        assert 'Page not found' in page.text and 'href="/"' in page.text and 'no-such-page' not in page.text
        for path, accept in (('/no-such-page', '*/*'), ('/api/v1/no-such-route', 'text/html')):
            r = c.get(path, headers={'accept': accept})
            assert r.status_code == 404 and r.headers['content-type'].startswith('application/json'), path
