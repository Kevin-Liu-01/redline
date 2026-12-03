"""Serve api/analyze.py on http://127.0.0.1:8000/api/analyze for `next dev` (Vercel runs it in production).

Run: python scripts/dev_api.py
"""

import importlib.util
from http.server import ThreadingHTTPServer
from pathlib import Path

spec = importlib.util.spec_from_file_location("analyze", Path(__file__).resolve().parent.parent / "api" / "analyze.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

if __name__ == "__main__":
    print("redline API on http://127.0.0.1:8000/api/analyze")
    ThreadingHTTPServer(("127.0.0.1", 8000), module.handler).serve_forever()
