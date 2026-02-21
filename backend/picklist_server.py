"""
Persistent Picklist Extraction Server
======================================
Loads pdfplumber ONCE at startup, then handles PDF extraction requests via HTTP.
This eliminates the 2-4s cold-start overhead that happens when Node.js spawns a
fresh Python process per upload.

Usage (auto-started by backend/src/index.js):
  python picklist_server.py [port]
  Default port: 7001, host: 127.0.0.1 (loopback only — not exposed externally)

API:
  GET  /health           → {"status": "ok"}
  POST /extract          → body: {"path": "/abs/path/to/file.pdf"}
                        ← JSON extraction result (same as extract_picklist_advanced.py output)

IMPORTANT: extract_picklist_advanced.py is NOT modified — it is imported and used as-is.
"""

import sys
import os
import json
import traceback
from http.server import HTTPServer, BaseHTTPRequestHandler

# ── Change working directory to this script's folder so that the import below
#    finds extract_picklist_advanced.py regardless of where Python was launched from.
_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
os.chdir(_SCRIPT_DIR)
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

# ── Pre-load pdfplumber ONCE at startup (this is the expensive step normally) ──
print("[picklist_server] Pre-loading pdfplumber...", file=sys.stderr, flush=True)
import pdfplumber  # noqa: E402  (must come after chdir / sys.path fix)

# ── Import extraction class unchanged from extract_picklist_advanced.py ─────────
from extract_picklist_advanced import PickListExtractor

print("[picklist_server] Ready — pdfplumber loaded, awaiting requests.", file=sys.stderr, flush=True)

HOST = '127.0.0.1'
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 7001


class PicklistHandler(BaseHTTPRequestHandler):
    """HTTP request handler for picklist extraction requests."""

    # Suppress the noisy default per-request log lines
    def log_message(self, format, *args):
        pass

    def _send_json(self, status_code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status_code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ── GET /health ────────────────────────────────────────────────────────────
    def do_GET(self):
        if self.path == '/health':
            self._send_json(200, {'status': 'ok'})
        else:
            self._send_json(404, {'error': 'Not found'})

    # ── POST /extract ──────────────────────────────────────────────────────────
    def do_POST(self):
        if self.path != '/extract':
            self._send_json(404, {'error': 'Not found'})
            return

        try:
            length = int(self.headers.get('Content-Length', 0))
            raw = self.rfile.read(length)
            payload = json.loads(raw)

            pdf_path = payload.get('path', '').strip()

            if not pdf_path:
                self._send_json(400, {'error': 'Missing "path" in request body'})
                return

            if not os.path.exists(pdf_path):
                self._send_json(400, {'error': f'PDF file not found: {pdf_path}'})
                return

            print(f"[picklist_server] Extracting: {pdf_path}", file=sys.stderr, flush=True)

            # Use PickListExtractor exactly as the original script does — no changes
            extractor = PickListExtractor(pdf_path)
            data = extractor.extract()

            print(f"[picklist_server] Done: {data.get('pickListNumber', 'N/A')}", file=sys.stderr, flush=True)
            self._send_json(200, data)

        except json.JSONDecodeError as e:
            self._send_json(400, {'error': f'Invalid JSON: {e}'})
        except Exception as e:
            print(f"[picklist_server] ERROR during extraction:", file=sys.stderr, flush=True)
            traceback.print_exc(file=sys.stderr)
            sys.stderr.flush()
            self._send_json(500, {'error': str(e)})


if __name__ == '__main__':
    server = HTTPServer((HOST, PORT), PicklistHandler)
    print(f"[picklist_server] Listening on {HOST}:{PORT}", file=sys.stderr, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("[picklist_server] Shutting down.", file=sys.stderr, flush=True)
        server.server_close()
