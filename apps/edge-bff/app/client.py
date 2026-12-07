import gzip
import hashlib
import json
import re
import threading
import zlib
from collections import OrderedDict
from urllib.parse import urlsplit
import httpx


class OrcError(Exception):
    def __init__(self, code='ORC_UNAVAILABLE', status=503, ambiguous=False):
        self.code, self.status, self.ambiguous = code, status, ambiguous
        super().__init__(code)


PRIVATE_KEYS = {'reasoning', 'reasoning_content', 'reasoning_details', 'thinking', 'chain_of_thought',
                'encrypted_content', 'tool_trace', 'audit_trace', 'raw_provider_response', 'system_prompt', 'memo_note',
                'api_key', 'authorization', 'password', 'session_secret', 'token', 'reasoning_summary', 'summarized_reasoning'}


def public_data(value):
    if isinstance(value, dict):
        return {k: public_data(v) for k, v in value.items() if k.lower() not in PRIVATE_KEYS}
    if isinstance(value, list):
        return [public_data(v) for v in value]
    if isinstance(value, str):
        # Redact service addresses even when embedded in a provider/error/answer string.
        return re.sub(r'(?:https?://)?[A-Za-z0-9_.-]+\.railway\.internal(?::\d+)?[^\s<>"\[\]()]*', '[internal address]', value)
    return value


# Check C1207-C01: a private worker's JSON answer is megabytes (a Leaderboard group: 1-3 MB). Parsing it, walking it with
# public_data, writing and compressing it again took 0.2-0.35 s of the event loop per answer, so 20 at once waited for
# each other (2-5 s on the beta). public_bytes decides from the bytes alone whether public_data would change anything; an
# answer that passes goes on as its bytes (page_json), in a thread.
PRIVATE_KEY_BYTES = tuple(f'"{k}"'.encode() for k in sorted(PRIVATE_KEYS))
UNICODE_ESCAPE = b'\\u'


def public_bytes(raw):
    """Whether the JSON text `raw` (bytes) is an object holding nothing public_data would change: no private key (a
    quoted private key's name anywhere, any case; as a value too, which only costs the parse), no *.railway.internal
    address and no unicode escape (which could spell either). A byte check, never a parse."""
    if raw.lstrip()[:1] != b'{' or UNICODE_ESCAPE in raw:
        return False
    low = raw.lower()
    return b'railway.internal' not in low and not any(k in low for k in PRIVATE_KEY_BYTES)


def inflate(raw, cap):
    """The gzip bytes `raw` inflated, or None past `cap` bytes or when they are not one whole gzip stream."""
    d = zlib.decompressobj(16 + zlib.MAX_WBITS)
    try:
        out = d.decompress(raw, cap + 1)
    except zlib.error:
        return None
    return out if len(out) <= cap and d.eof else None


PASSED_GZIP = 64                       # the digests of gzip answers public_bytes passed, kept (oldest out)
_passed: 'OrderedDict[bytes, None]' = OrderedDict()
_passed_lock = threading.Lock()


def _seen(digest):
    with _passed_lock:
        if digest in _passed:
            _passed.move_to_end(digest)
            return True
    return False


def _keep(digest):
    with _passed_lock:
        _passed[digest] = None
        while len(_passed) > PASSED_GZIP:
            _passed.popitem(last=False)


def page_json(raw, gzipped, cap, gzip_above, level=1):
    """(body, gzip or not) for the page from a worker's 2xx JSON answer `raw` (gzip bytes when `gzipped`), or None when
    it is not a JSON object or holds more than `cap` bytes. Its bytes go on as they came when public_bytes passes
    (inflated to be checked, never parsed; plain bytes larger than gzip_above are gzipped at `level`); otherwise the JSON
    is parsed, filtered by public_data and written again. A gzip answer that passed is remembered by its digest, so the
    same bytes again (an answer the worker's cache keeps, sent again: a Broker P&L Custom answer is 25-30 MB of JSON) are
    not inflated and checked again. CPU only (a digest, inflate, the check, a parse, gzip): run it in a thread."""
    digest = hashlib.blake2b(raw, digest_size=20).digest() if gzipped else None
    if digest is not None and _seen(digest):
        return raw, True
    plain = inflate(raw, cap) if gzipped else raw
    if plain is None or len(plain) > cap:
        return None
    if public_bytes(plain):
        if gzipped:
            _keep(digest)
            return raw, True
        return (gzip.compress(plain, level, mtime=0), True) if len(plain) > gzip_above else (plain, False)
    try:
        data = json.loads(plain)
    except (ValueError, UnicodeDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    text = json.dumps(public_data(data), separators=(',', ':'), allow_nan=False).encode()
    return (gzip.compress(text, level, mtime=0), True) if len(text) > gzip_above else (text, False)


async def post_raw(client, url, content, headers, cap):
    """POST asking for gzip and read the answer's bytes as they were sent, never decoded (check C1207-C01: a worker
    answer compressed once goes to the page as it is, page_json): (status, headers, bytes, gzip or not), or None when
    the answer passes `cap` bytes or comes in an encoding other than gzip. httpx.HTTPError propagates."""
    async with client.stream('POST', url, content=content, headers={**headers, 'accept-encoding': 'gzip'}) as answer:
        raw, size = bytearray(), 0
        async for chunk in answer.aiter_raw():
            size += len(chunk)
            if size > cap:
                return None
            raw += chunk
    encoding = answer.headers.get('content-encoding', '').strip().lower()
    if encoding not in ('', 'identity', 'gzip'):
        return None
    return answer.status_code, answer.headers, bytes(raw), encoding == 'gzip'


REFUSAL_BYTES = 64 * 1024


def refusal_json(raw, gzipped):
    """The JSON of a refusal read by post_raw (small: at most REFUSAL_BYTES read), or None."""
    plain = inflate(raw, REFUSAL_BYTES) if gzipped else raw[:REFUSAL_BYTES]
    try:
        return json.loads(plain or b'')
    except (ValueError, UnicodeDecodeError):
        return None


class OrcClient:
    def __init__(self, settings, client=None):
        self.settings = settings
        self.client = client or httpx.Client(base_url=settings.orc_url, timeout=settings.orc_timeout_seconds,
                                             follow_redirects=False, trust_env=False)

    def _call(self, method, path, owner, body=None):
        try:
            response = self.client.request(method, path,
                headers={'Authorization': f'Bearer {self.settings.orc_key}', 'X-Saniti-Owner': owner}, json=body)
        except httpx.HTTPError as e:
            raise OrcError(ambiguous=method == 'POST') from e
        if response.status_code == 404:
            if path.startswith('/v1/agent/requests/'):
                try:
                    code = response.json().get('detail', {}).get('code')
                except (ValueError, AttributeError):
                    code = None
                # A missing route or disabled store is not evidence that a request never ran.
                if code != 'REQUEST_NOT_FOUND':
                    raise OrcError('ORC_REQUEST_READ_UNAVAILABLE')
            return None
        if response.status_code != 200:
            # Never forward upstream error text, addresses or credentials.
            code = 'ORC_REQUEST_REJECTED' if response.status_code in (400, 409, 422) else 'ORC_UNAVAILABLE'
            raise OrcError(code, response.status_code if response.status_code in (400, 409, 422) else 503,
                           ambiguous=method == 'POST' and response.status_code >= 500)
        try:
            return public_data(response.json())
        except ValueError as e:
            raise OrcError('ORC_INVALID_RESPONSE', ambiguous=method == 'POST') from e

    def run(self, owner, request_id, payload):
        # Strict whitelist; no browser provider/path/history overrides. EXEC-MODELS: the model and reasoning level
        # are forwarded and checked by Orc against its offered models (an unknown one is refused there).
        body = {k: payload[k] for k in ('message', 'conversation_id', 'chosen_option', 'plan_reply', 'model',
                                        'reasoning_level', 'lane', 'attached_selection', 'attachments')
                if k in payload and payload[k] not in (None, [])}
        body.update(request_id=request_id, history_mode='SERVER')
        return self._call('POST', '/v1/agent/run', owner, body)

    def request(self, owner, request_id):
        return self._call('GET', f'/v1/agent/requests/{request_id}', owner)

    def execution_ready(self, owner):
        state = self._call('GET', '/v1/agent/readiness', owner)
        # Rolling deploy compatibility with the older Orc, which has no route.
        return state is None or state.get('status') == 'ready'

    def stop(self, owner, request_id):
        """The stop button: STOPPING when Orc flagged the running request, NOT_RUNNING when it is not running there
        (not dispatched yet, finished, or another owner's). Orc answers 202 or 404; never a POST replay."""
        try:
            response = self.client.post(f'/v1/agent/run/{request_id}/stop',
                headers={'Authorization': f'Bearer {self.settings.orc_key}', 'X-Saniti-Owner': owner})
        except httpx.HTTPError as e:
            raise OrcError() from e
        if response.status_code == 202:
            return 'STOPPING'
        if response.status_code == 404:
            return 'NOT_RUNNING'
        raise OrcError()

    def progress(self, owner, request_id):
        """EXEC-IMPL-1016 Fase 4.3 (UI-1015B): the steps of a running request in plain words; None when Orc does not
        run it (not dispatched yet, finished long ago, or another owner's). Labels and times only."""
        try:
            response = self.client.get(f'/v1/agent/requests/{request_id}/progress',
                headers={'Authorization': f'Bearer {self.settings.orc_key}', 'X-Saniti-Owner': owner})
        except httpx.HTTPError as e:
            raise OrcError() from e
        if response.status_code == 404:
            return None
        if response.status_code != 200:
            raise OrcError()
        try:
            data = response.json()
        except ValueError as e:
            raise OrcError() from e
        steps = [{'label': str(s.get('label') or '')[:80], 'state': str(s.get('state') or '')[:12],
                  'started_ms': int(s.get('started_ms') or 0), 'duration_ms': int(s.get('duration_ms') or 0)}
                 for s in (data.get('steps') or [])[:60] if isinstance(s, dict)]
        return {'status': 'FINISHED' if data.get('status') == 'FINISHED' else 'RUNNING',
                'elapsed_ms': int(data.get('elapsed_ms') or 0), 'steps': steps,
                'earlier_steps': int(data.get('earlier_steps') or 0)}

    def export_table(self, owner, conversation_id, output_id, columns, titles):
        """The table download of an answer (user 2026-10-20): Orc writes every row of a kept table as XLSX with the
        columns and titles the answer shows and keeps it for the export download route. Returns the export's id, file
        name and size; Orc's own refusal code is kept (EXPORT_IN_PROGRESS, OUTPUT_NOT_FOUND, ...), never its text."""
        try:
            response = self.client.post(f'/v1/conversations/{conversation_id}/outputs/{output_id}/export',
                json={'columns': columns, 'titles': titles},
                headers={'Authorization': f'Bearer {self.settings.orc_key}', 'X-Saniti-Owner': owner})
        except httpx.HTTPError as e:
            raise OrcError('EXPORT_FAILED') from e
        try:
            data = response.json()
        except ValueError:
            data = {}
        if response.status_code != 200:
            detail = data.get('detail') if isinstance(data, dict) else None
            code = detail.get('code') if isinstance(detail, dict) else None
            code = code if isinstance(code, str) and re.fullmatch(r'[A-Z_]{3,60}', code) else 'EXPORT_FAILED'
            raise OrcError(code, response.status_code if response.status_code in (404, 409, 410, 422) else 503)
        return {k: public_data(data.get(k)) for k in ('export_id', 'file_name', 'size_bytes', 'format')
                if isinstance(data, dict) and data.get(k) is not None}

    def models(self, owner):
        """EXEC-MODELS: Orc's offered models, their reasoning levels and their prices per one million tokens."""
        return self._call('GET', '/v1/models', owner)

    def manual(self, owner, method, path, body=None):
        """EXEC-MANUAL (troubleshooting): the model calls waiting for Claude, and Claude's reply to one; Orc answers
        404 while its switch is off. Returns (status code, body)."""
        try:
            response = self.client.request(method, '/v1/dev/manual/steps' + path, json=body,
                headers={'Authorization': f'Bearer {self.settings.orc_key}', 'X-Saniti-Owner': owner})
            data = response.json()
        except (httpx.HTTPError, ValueError) as e:
            raise OrcError() from e
        return response.status_code, public_data(data)

    def messages(self, owner, conversation_id, after=-1, limit=20, through=None):
        # EXEC-ASK-BRANCH: through stops at a turn (the turns a branch continues)
        stop = '' if through is None else f'&through={int(through)}'
        return self._call('GET', f'/v1/conversations/{conversation_id}/messages?after={after}&limit={limit}{stop}',
                          owner)

    def branch(self, owner, conversation_id, through_turn):
        """EXEC-ASK-BRANCH (user 2026-10-24): Orc makes a new conversation that continues this one from its turn
        through_turn; returns its id and lineage. Orc's refusal code is kept (TURN_NOT_BRANCHABLE, ...), never its
        text."""
        try:
            response = self.client.post(f'/v1/conversations/{conversation_id}/branch', json={'through_turn': through_turn},
                headers={'Authorization': f'Bearer {self.settings.orc_key}', 'X-Saniti-Owner': owner})
            data = response.json()
        except (httpx.HTTPError, ValueError) as e:
            raise OrcError('BRANCH_FAILED') from e
        if response.status_code != 200:
            detail = data.get('detail') if isinstance(data, dict) else None
            code = detail.get('code') if isinstance(detail, dict) else None
            code = code if isinstance(code, str) and re.fullmatch(r'[A-Z_]{3,60}', code) else 'BRANCH_FAILED'
            raise OrcError(code, response.status_code if response.status_code in (404, 409, 410, 422) else 503)
        return public_data(data)

    def close(self):
        self.client.close()
