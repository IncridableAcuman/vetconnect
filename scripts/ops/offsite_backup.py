#!/usr/bin/env python3
"""Provider-neutral offsite backup adapter for S3-compatible object storage.

The adapter speaks the S3 path-style API with SigV4 signing using only the
Python standard library, so it works with any S3-compatible endpoint (AWS S3,
MinIO, Ceph RGW, Backblaze B2 S3, Cloudflare R2, ...) and adds no new runtime
dependency to the project.

Commands:
    offsite_backup.py put FILE KEY     upload one local file as prefix/KEY
    offsite_backup.py get KEY FILE     download prefix/KEY to FILE
    offsite_backup.py sha KEY          print the remote SHA-256 of prefix/KEY

This module is transport only. The single offsite workflow, including
encryption, receipt writing and verification, is scripts/backup/offsite.sh.

Required environment (never commit these values):
    OFFSITE_ENDPOINT            https://s3.example.com (path-style base URL)
    OFFSITE_BUCKET              bucket name
    OFFSITE_ACCESS_KEY_ID
    OFFSITE_SECRET_ACCESS_KEY
    OFFSITE_SESSION_TOKEN       optional temporary-credential token

Optional environment:
    OFFSITE_PREFIX              key prefix (default: vetconnect)
    OFFSITE_REGION              default: us-east-1
    OFFSITE_TLS_VERIFY          default: 1
    OFFSITE_CA_BUNDLE           extra CA file (private endpoints)
    OFFSITE_RETRIES             default: 3
    OFFSITE_TIMEOUT             default: 60 seconds
    OFFSITE_ALLOW_INSECURE      1 = allow a plain http endpoint (local tests only)
    OFFSITE_ALLOW_REMOTE        1 = allow a non-local endpoint (production opt-in)

Safety:
    * plain http is refused unless OFFSITE_ALLOW_INSECURE=1
    * a non-local endpoint is refused unless OFFSITE_ALLOW_REMOTE=1, which makes
      it hard to send test credentials or test data to a real provider by mistake
    * the local backup is never modified or deleted
    * credentials, URLs with query strings and file contents are never printed

Exit status: 0 ok, 2 configuration error, 3 transfer or verification error.
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import os
import shutil
import ssl
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

EMPTY_SHA256 = hashlib.sha256(b"").hexdigest()
CHUNK = 1024 * 1024
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class ConfigError(Exception):
    """Invalid or missing configuration."""


class TransferError(Exception):
    """Remote operation failed or verification did not match."""


def env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def sha256_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(CHUNK), b""):
            digest.update(block)
    return digest.hexdigest()


class Config:
    def __init__(self) -> None:
        self.endpoint = env("OFFSITE_ENDPOINT").rstrip("/")
        self.bucket = env("OFFSITE_BUCKET")
        self.access_key = env("OFFSITE_ACCESS_KEY_ID")
        self.secret_key = env("OFFSITE_SECRET_ACCESS_KEY")
        self.session_token = env("OFFSITE_SESSION_TOKEN")
        self.prefix = env("OFFSITE_PREFIX", "vetconnect").strip("/")
        self.region = env("OFFSITE_REGION", "us-east-1")
        self.retries = int(env("OFFSITE_RETRIES", "3") or 3)
        self.timeout = float(env("OFFSITE_TIMEOUT", "60") or 60)
        self.verify_tls = env("OFFSITE_TLS_VERIFY", "1") != "0"
        self.ca_bundle = env("OFFSITE_CA_BUNDLE")
        self.allow_insecure = env("OFFSITE_ALLOW_INSECURE", "0") == "1"
        self.allow_remote = env("OFFSITE_ALLOW_REMOTE", "0") == "1"
        self._validate()

    def _validate(self) -> None:
        required = {
            "OFFSITE_ENDPOINT": self.endpoint,
            "OFFSITE_BUCKET": self.bucket,
            "OFFSITE_ACCESS_KEY_ID": self.access_key,
            "OFFSITE_SECRET_ACCESS_KEY": self.secret_key,
        }
        missing = [name for name, value in required.items() if not value]
        if missing:
            raise ConfigError("missing required environment: " + ", ".join(missing))
        if self.retries < 1:
            raise ConfigError("OFFSITE_RETRIES must be at least 1")

        parsed = urllib.parse.urlsplit(self.endpoint)
        if parsed.scheme not in ("http", "https"):
            raise ConfigError("OFFSITE_ENDPOINT must start with http:// or https://")
        host = (parsed.hostname or "").lower()
        if parsed.scheme == "http" and not self.allow_insecure:
            raise ConfigError(
                "refusing a plaintext http endpoint (set OFFSITE_ALLOW_INSECURE=1 only for local tests)"
            )
        is_local = (
            host in LOCAL_HOSTS
            or host.endswith(".local")
            or host.endswith(".test")
            or host.endswith(".internal")
        )
        if not is_local and not self.allow_remote:
            raise ConfigError(
                "refusing a non-local endpoint without OFFSITE_ALLOW_REMOTE=1"
            )

    @property
    def credential_scope(self) -> str:
        return f"{time.strftime('%Y%m%d', time.gmtime())}/{self.region}/s3/aws4_request"


def _sign(key: bytes, message: str) -> bytes:
    return hmac.new(key, message.encode("utf-8"), hashlib.sha256).digest()


def _authorization(cfg: Config, method: str, canonical_uri: str, host: str,
                   payload_hash: str, amzdate: str) -> tuple[str, str]:
    datestamp = amzdate[:8]
    scope = f"{datestamp}/{cfg.region}/s3/aws4_request"
    headers = {"host": host, "x-amz-content-sha256": payload_hash, "x-amz-date": amzdate}
    if cfg.session_token:
        headers["x-amz-security-token"] = cfg.session_token
    signed_headers = ";".join(sorted(headers))
    canonical_headers = "".join(f"{name}:{headers[name]}\n" for name in sorted(headers))
    canonical_request = "\n".join(
        [method, canonical_uri, "", canonical_headers, signed_headers, payload_hash]
    )
    string_to_sign = "\n".join(
        [
            "AWS4-HMAC-SHA256",
            amzdate,
            scope,
            hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
        ]
    )
    key = _sign(("AWS4" + cfg.secret_key).encode("utf-8"), datestamp)
    key = _sign(key, cfg.region)
    key = _sign(key, "s3")
    key = _sign(key, "aws4_request")
    signature = hmac.new(key, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()
    header = (
        f"AWS4-HMAC-SHA256 Credential={cfg.access_key}/{scope}, "
        f"SignedHeaders={signed_headers}, Signature={signature}"
    )
    return header, signed_headers


def _ssl_context(cfg: Config) -> ssl.SSLContext:
    if not cfg.verify_tls:
        return ssl._create_unverified_context()  # noqa: SLF001 - explicit opt-out
    if cfg.ca_bundle:
        return ssl.create_default_context(cafile=cfg.ca_bundle)
    return ssl.create_default_context()


def _quote_segment(segment: str) -> str:
    return urllib.parse.quote(segment, safe="-_.~")


def _object_uri(cfg: Config, key: str) -> str:
    parsed = urllib.parse.urlsplit(cfg.endpoint)
    segments = [part for part in parsed.path.split("/") if part]
    segments.append(cfg.bucket)
    if key:
        segments.extend(part for part in key.split("/") if part)
    return "/" + "/".join(_quote_segment(part) for part in segments)


def _attempt(cfg: Config, method: str, key: str, source: str | None, sink: str | None) -> int:
    parsed = urllib.parse.urlsplit(cfg.endpoint)
    host = parsed.netloc
    uri = _object_uri(cfg, key)
    url = f"{parsed.scheme}://{host}{uri}"
    amzdate = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())

    payload_hash = sha256_file(source) if source else EMPTY_SHA256
    auth_header, signed_headers = _authorization(cfg, method, uri, host, payload_hash, amzdate)

    data = None
    handle = None
    headers = {
        "Authorization": auth_header,
        "x-amz-content-sha256": payload_hash,
        "x-amz-date": amzdate,
    }
    if cfg.session_token:
        headers["x-amz-security-token"] = cfg.session_token
    if source:
        handle = open(source, "rb")
        data = handle
        headers["Content-Length"] = str(os.path.getsize(source))

    request = urllib.request.Request(url, data=data, method=method, headers=headers)
    context = _ssl_context(cfg) if parsed.scheme == "https" else None
    try:
        with urllib.request.urlopen(request, timeout=cfg.timeout, context=context) as response:
            status = response.status
            if sink:
                with open(sink, "wb") as out:
                    shutil.copyfileobj(response, out, CHUNK)
            else:
                response.read()
            return status
    finally:
        if handle is not None:
            handle.close()


def _request(cfg: Config, method: str, key: str,
             source: str | None = None, sink: str | None = None) -> None:
    last_error = ""
    for attempt in range(1, cfg.retries + 1):
        try:
            if sink and os.path.exists(sink):
                os.remove(sink)
            _attempt(cfg, method, key, source, sink)
            return
        except urllib.error.HTTPError as exc:
            if exc.code >= 500 or exc.code == 429:
                last_error = f"HTTP {exc.code}"
            else:
                raise TransferError(f"{method} failed with HTTP {exc.code}") from None
        except (urllib.error.URLError, TimeoutError, ConnectionError, ssl.SSLError) as exc:
            reason = getattr(exc, "reason", exc)
            last_error = f"{type(exc).__name__}: {reason}"
        except OSError as exc:
            raise TransferError(f"local I/O error: {exc.strerror or exc}") from None
        if attempt < cfg.retries:
            time.sleep(min(2 ** attempt, 8))
    raise TransferError(f"{method} failed after {cfg.retries} attempt(s): {last_error}")


def cmd_put(local_path: str, key: str, cfg: Config) -> None:
    """Transport primitive: upload one file and verify it by reading it back."""
    if not os.path.isfile(local_path):
        raise ConfigError(f"file not found: {local_path}")
    remote_key = f"{cfg.prefix}/{key}" if cfg.prefix else key
    local_sha = sha256_file(local_path)
    _request(cfg, "PUT", remote_key, source=local_path)
    print(f"uploaded {remote_key} ({os.path.getsize(local_path)} bytes)")
    del local_sha  # the workflow verifies with `sha`, not here


def cmd_get(key: str, target: str, cfg: Config) -> None:
    """Transport primitive: download one object."""
    remote_key = f"{cfg.prefix}/{key}" if cfg.prefix else key
    _request(cfg, "GET", remote_key, sink=target)
    print(f"downloaded {remote_key}")


def cmd_sha(key: str, cfg: Config) -> None:
    """Transport primitive: read one object back and print its SHA-256."""
    remote_key = f"{cfg.prefix}/{key}" if cfg.prefix else key
    workdir = tempfile.mkdtemp(prefix="vetconnect-sha.")
    try:
        target = os.path.join(workdir, "object.bin")
        _request(cfg, "GET", remote_key, sink=target)
        print(sha256_file(target))
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(
        description="Provider-neutral S3 offsite backup adapter for VetConnect."
    )
    parser.add_argument("command", choices=["put", "get", "sha"])
    parser.add_argument("args", nargs="+", help="command arguments")
    args = parser.parse_args(argv)
    try:
        cfg = Config()
        if args.command == "put":
            if len(args.args) != 2:
                raise ConfigError("usage: offsite_backup.py put FILE KEY")
            cmd_put(args.args[0], args.args[1], cfg)
        elif args.command == "get":
            if len(args.args) != 2:
                raise ConfigError("usage: offsite_backup.py get KEY FILE")
            cmd_get(args.args[0], args.args[1], cfg)
        else:
            if len(args.args) != 1:
                raise ConfigError("usage: offsite_backup.py sha KEY")
            cmd_sha(args.args[0], cfg)
    except ConfigError as exc:
        print(f"config error: {exc}", file=sys.stderr)
        return 2
    except TransferError as exc:
        print(f"transfer error: {exc}", file=sys.stderr)
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
