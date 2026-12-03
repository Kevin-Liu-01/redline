"""Vercel Python function: POST /api/analyze runs the redline engine on diffs sent as JSON.

The request and response shapes are documented in src/redline/web.py and at /docs#api.
Nothing is stored: the diff is analyzed in memory and the findings are returned.
"""

import json
import sys
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from redline.web import MAX_DIFF_BYTES, BadRequest, analyze_payload  # noqa: E402

MAX_BODY = MAX_DIFF_BYTES + 1_500_000


class handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: dict) -> None:
        data = json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "content-type")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self) -> None:  # CORS preflight: the API is public and keeps no state
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "content-type")
        self.end_headers()

    def do_GET(self) -> None:
        self._send(200, {"usage": "POST JSON {\"changes\": [{\"diff\": \"...\"}]} to this URL. Docs: /docs#api"})

    def do_POST(self) -> None:
        length = int(self.headers.get("content-length") or 0)
        if length <= 0 or length > MAX_BODY:
            self._send(413 if length else 400, {"error": f"send a JSON body under {MAX_BODY // 1_000_000} MB"})
            return
        try:
            payload = json.loads(self.rfile.read(length))
            self._send(200, analyze_payload(payload))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._send(400, {"error": "the body is not JSON"})
        except BadRequest as e:
            self._send(400, {"error": str(e)})
