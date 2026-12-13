#!/usr/bin/env python3
"""Tiny HTTP fixture for the monitoring tests.

Serves a fixed body for GET (to fake /actuator/health and /healthz) and records
POST bodies to a file (to fake a webhook receiver). Test-only helper.

Usage: mock_http.py [--port PORT] [--body TEXT] [--status CODE] [--capture FILE]
Prints "LISTENING=<port>" on stdout when ready.
"""

from __future__ import annotations

import argparse
import http.server
import sys
import threading


def make_handler(body: bytes, status: int, capture: str | None):
    lock = threading.Lock()

    class Handler(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args) -> None:
            pass

        def _reply(self, payload: bytes) -> None:
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self) -> None:  # noqa: N802 - http.server API
            self._reply(body)

        def do_POST(self) -> None:  # noqa: N802 - http.server API
            length = int(self.headers.get("Content-Length", "0"))
            payload = self.rfile.read(length)
            if capture:
                with lock:
                    with open(capture, "ab") as handle:
                        handle.write(payload + b"\n")
            self.send_response(200)
            self.send_header("Content-Length", "2")
            self.end_headers()
            self.wfile.write(b"ok")

    return Handler


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--body", default='{"status":"UP"}')
    parser.add_argument("--status", type=int, default=200)
    parser.add_argument("--capture", default=None)
    args = parser.parse_args()

    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", args.port),
        make_handler(args.body.encode(), args.status, args.capture),
    )
    print(f"LISTENING={server.server_address[1]}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
