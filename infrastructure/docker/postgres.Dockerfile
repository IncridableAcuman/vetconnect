FROM postgres:16-alpine

# Keep the official PostgreSQL 16 image and only apply available Alpine
# security updates. The database major version is deliberately unchanged.
RUN apk upgrade --no-cache \
    # gosu is only used by the entrypoint when it starts as root to drop to
    # the postgres user. This image always runs as postgres (USER below), so
    # the bundled Go binary is unnecessary attack surface.
    && rm -f /usr/local/bin/gosu

USER postgres
