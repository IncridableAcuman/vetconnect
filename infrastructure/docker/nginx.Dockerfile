FROM nginxinc/nginx-unprivileged:alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e

# Apply the Alpine security updates available for the pinned nginx base.
# The unprivileged image runs as the nginx user (uid 101); apk needs root.
USER root
RUN apk upgrade --no-cache
USER nginx
