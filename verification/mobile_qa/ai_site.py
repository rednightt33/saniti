"""The AI Screener on the invented answers of tests/test_ai_screener_browser.py, as a small server for crawl.mjs."""
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

sys.path[:0] = ['.', '..']
import test_ai_screener_browser as answers  # noqa: E402


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        n = int(self.headers.get('content-length') or 0)
        body = self.rfile.read(n).decode() if n else None

        def fulfill(status=200, headers=None, body=b'', content_type=None, **kw):
            if 'json' in kw:
                body, content_type = json.dumps(kw['json']), 'application/json'
            data = body.encode() if isinstance(body, str) else body
            self.send_response(status)
            for k, v in {**(headers or {}), **({'content-type': content_type} if content_type else {})}.items():
                if k.lower() not in ('content-security-policy', 'x-frame-options'):
                    self.send_header(k, v)
            self.send_header('content-length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        answers.serve(SimpleNamespace(request=SimpleNamespace(url='http://x' + self.path, post_data=body, method=self.command), fulfill=fulfill))

    do_POST = do_PUT = do_DELETE = do_PATCH = do_GET


s = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
print(f'http://127.0.0.1:{s.server_port}/ai_screener-app/', flush=True)
s.serve_forever()
