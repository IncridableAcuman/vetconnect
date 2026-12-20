FROM postgres:16-alpine@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93

# Keep the official PostgreSQL 16 image and only apply available Alpine
# security updates. The database major version is deliberately unchanged.
RUN apk upgrade --no-cache \
    # gosu is only used by the entrypoint when it starts as root to drop to
    # the postgres user. This image always runs as postgres (USER below), so
    # the bundled Go binary is unnecessary attack surface.
    && rm -f /usr/local/bin/gosu

USER postgres
