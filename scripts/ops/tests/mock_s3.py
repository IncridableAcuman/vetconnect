#!/usr/bin/env python3
"""Local S3-compatible stand-in for the offsite adapter tests.

Stores objects on the local filesystem and checks that each request carries an
AWS SigV4 Authorization header. It exists only so the adapter can be exercised
without cloud credentials; it is not a backup target and must not run in
production.

Usage: mock_s3.py --root DIR [--port PORT] [--fail-first N]
Prints "LISTENING=<port>" on stdout when ready.
"""

from __future__ import annotations

import argparse
import http.server
import os
import sys
import threading
from urllib.parse import unquote, urlsplit


class Store:
    def __init__(self, root: str) -> None:
        self.root = root

    def path_for(self, raw_path: str) -> str:
        path = unquote(urlsplit(raw_path).path).lstrip("/")
        parts = [part for part in path.split("/") if part not in ("", ".", "..")]
        return os.path.join(self.root, *parts)


def make_handler(store: Store, fail_first: int):
    failures = {"count": 0}
    lock = threading.Lock()

    class Handler(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args) -> None:  # keep test output quiet
            pass

        def _authorized(self) -> bool:
            header = self.headers.get("Authorization", "")
            return header.startswith("AWS4-HMAC-SHA256 ") and bool(
                self.headers.get("x-amz-content-sha256")
            )

        def _reply(self, status: int, body: bytes = b"", content_type: str = "application/octet-stream") -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if body:
                self.wfile.write(body)

        def do_PUT(self) -> None:  # noqa: N802 - http.server API
            if not self._authorized():
                self._reply(403, b"missing signature")
                return
            with lock:
                failures["count"] += 1
                number = failures["count"]
            if number <= fail_first:
                self._reply(500, b"injected failure")
                return
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length)
            target = store.path_for(self.path)
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with open(target, "wb") as handle:
                handle.write(body)
            self._reply(200, b"")

        def do_GET(self) -> None:  # noqa: N802 - http.server API
            if not self._authorized():
                self._reply(403, b"missing signature")
                return
            target = store.path_for(self.path)
            if not os.path.isfile(target):
                self._reply(404, b"not found")
                return
            with open(target, "rb") as handle:
                self._reply(200, handle.read())

        def do_HEAD(self) -> None:  # noqa: N802 - http.server API
            target = store.path_for(self.path)
            if not os.path.isfile(target):
                self._reply(404)
                return
            self.send_response(200)
            self.send_header("Content-Length", str(os.path.getsize(target)))
            self.end_headers()

        def do_DELETE(self) -> None:  # noqa: N802 - http.server API
            target = store.path_for(self.path)
            if os.path.isfile(target):
                os.remove(target)
                self._reply(204)
            else:
                self._reply(404)

    return Handler


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--fail-first", type=int, default=0)
    args = parser.parse_args()

    os.makedirs(args.root, exist_ok=True)
    store = Store(args.root)
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", args.port), make_handler(store, args.fail_first)
    )
    print(f"LISTENING={server.server_address[1]}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
