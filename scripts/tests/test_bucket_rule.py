"""What is asked again of the display bucket (ERRORS M263, M1155, M1160): one rule in the three services that read or write it
with an S3 client (apps/terminal-publisher, apps/asset-publisher, apps/terminal-api). Each is built from its own folder, so
the rule stands in each as the same text; this file holds the texts equal, the rule to what the bucket has answered, and
every request of the three inside `retried`, so a request added later is asked again too."""
import ast
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
FILES = ['apps/asset-publisher/publisher.py', 'apps/terminal-publisher/publisher.py', 'apps/terminal-api/app/bucket.py']
START, END = "# --- the bucket's answers: what is asked again", '# --- end of the rule ---'
# the codes this bucket has answered in passing (ERRORS M263's list, kept here as the record; the rule names none)
SEEN = ['RequestCanceled', 'RequestTimeout', 'RequestTimeoutException', 'InternalError', 'ServiceUnavailable', 'SlowDown', 'Throttling',
        '500', '502', '503', '504']


def block(path):
    text = (ROOT / path).read_text()
    assert text.count(START) == 1 and text.count(END) == 1, f'{path}: the rule is not there once'
    return text[text.index(START):text.index(END)]


def rule():
    space = {}
    exec(compile(block(FILES[0]), 'the rule', 'exec'), space)      # its own text, no service imported
    return space


class Answer(Exception):
    def __init__(self, code, status=None):
        super().__init__(code)
        self.response = {'Error': {'Code': code}, **({} if status is None else {'ResponseMetadata': {'HTTPStatusCode': status}})}


@pytest.mark.parametrize('path', FILES[1:])
def test_the_rule_is_one_text(path):
    assert block(path) == block(FILES[0]), f'{path} and {FILES[0]}: change the rule in all three (the lines between the two marks)'


def test_what_the_bucket_answered_in_passing_is_asked_again_and_a_final_answer_is_not():
    transient = rule()['transient']
    for code in SEEN + ['ACodeNobodyHasSeenYet']:
        assert transient(Answer(code)) and all(transient(Answer(code, s)) for s in (400, 408, 429, 499, 500, 503)), code
    for code, status in (('NoSuchKey', 404), ('AccessDenied', 403), ('PreconditionFailed', 412), ('404', None), ('InvalidRange', 416)):
        assert not transient(Answer(code, status)), (code, status)
    assert transient(ConnectionResetError()) and not transient(ValueError()) and not transient(TimeoutError('our own deadline'))


@pytest.mark.parametrize('path', FILES)
def test_no_request_reaches_the_bucket_outside_retried(path):
    tree = ast.parse((ROOT / path).read_text())
    parents = {child: node for node in ast.walk(tree) for child in ast.iter_child_nodes(node)}

    def request(node):
        f = node.func if isinstance(node, ast.Call) else None
        # a presigned address is made here, without a request
        return isinstance(f, ast.Attribute) and isinstance(f.value, ast.Attribute) and f.value.attr == 's3' and f.attr != 'generate_presigned_url'

    def held(node):
        while node in parents:
            node = parents[node]
            if isinstance(node, ast.Call) and getattr(node.func, 'id', None) == 'retried':
                return True
        return False
    requests = [n for n in ast.walk(tree) if request(n)]
    assert len(requests) >= 2, f'{path}: its requests were not found, the check reads nothing'
    bare = [f'line {n.lineno}: s3.{n.func.attr}' for n in requests if not held(n)]
    assert not bare, f'{path}: asked without retried: {bare}'
