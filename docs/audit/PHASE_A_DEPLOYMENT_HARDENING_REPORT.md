# Phase A — Deployment Configuration Hardening Report

**Date:** 2026-12-12
**Scope:** DEP-01, DEP-02, DEP-03, DEP-04, DEP-06
**Status:** COMPLETE
**Commit created:** No

## 1. Initial Git state

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `a5d7e62 m6.5` |
| Tracked modifications at start | 19 |
| Untracked files/directories at start | 12 |

All pre-existing M06.4.1, M06.6A/M06.6B and parallel-agent changes were preserved. No reset, clean, checkout, stash, staging or commit was performed. The development database and `.env` were not touched.

## 2. Files changed in Phase A

### Added
| File | Purpose |
|---|---|
| `.dockerignore` | Excludes `node_modules`, `dist`, build output, `.git`, `.env*`, Playwright artifacts, docs and logs from the frontend build context. |
| `backend/.dockerignore` | Excludes Gradle build output, local state, logs and env files from the backend build context. |
| `docker-compose.prod.yml` | Isolated production stack with internal-only PostgreSQL/backend/frontend and a TLS proxy as the only published service. |
| `infrastructure/docker/nginx.prod.conf.template` | Configurable HTTPS termination template with HTTP→HTTPS redirect and 7 MB upload limit. |
| `frontend/src/shared/lib/env.test.ts` | 5 tests for API URL resolution (dev fallback, explicit dev URL, prod same-origin, prod localhost rejection, real prod origin). |

### Modified
| File | Purpose |
|---|---|
| `frontend/src/shared/lib/env.ts` | Production never resolves to localhost; dev keeps the historic fallback. |
| `frontend/vite.config.ts` | Build-time sanitization of `VITE_API_BASE_URL`; production localhost is replaced with `/api/v1`. |
| `frontend/vitest.config.ts` | Defines the build-time API constant for tests. |
| `infrastructure/docker/nginx.conf` | Adds `client_max_body_size 7m`. |
| `.env.example` | Documents local vs production frontend URL and production placeholders. |
| `frontend/.env.example` | Documents local-only usage and production same-origin behavior. |

No business logic or domain contract was changed.

## 3. DEP resolutions

### DEP-01 — Frontend API URL
- **Resolution:** `env.ts` resolves the API URL through `resolveApiBaseUrl`. In production, unset/localhost values become `/api/v1`; in development the localhost fallback is preserved. `vite.config.ts` sanitizes the value at build time so a developer `.env` containing localhost cannot embed that URL in a production bundle.
- **Evidence:**
  - Production bundle: `apiBaseUrl:Jk("/api/v1")`.
  - Development-mode bundle: `apiBaseUrl:Jk("http://localhost:8080/api/v1")`.
  - Production bundle grep for `localhost:8080` / `127.0.0.1:8080`: **none**.
  - Built Docker image bundle grep: **none**.
- **Local development:** unchanged; the Vite dev server still targets `http://localhost:8080/api/v1` through the local `.env`/fallback.
- **Production reverse proxy:** `docker-compose.prod.yml` builds the frontend with `VITE_API_BASE_URL=/api/v1`; the TLS proxy routes `/api/` to the backend and `/` to the frontend.

### DEP-02 — Nginx upload limit
- **Resolution:** `client_max_body_size 7m;` added to `infrastructure/docker/nginx.conf` and to the production proxy template.
- **Justification:** backend limits are 5 MB per photo and 7 MB per multipart request (`backend/src/main/resources/application.yml:5-8`). No application limit was increased.
- **Validation:** both nginx configurations pass `nginx -t`.

### DEP-03 — TLS and secure cookies
- **Resolution:**
  - `docker-compose.prod.yml` runs the backend with `SPRING_PROFILES_ACTIVE=prod` and explicitly sets `REFRESH_COOKIE_SECURE=true`.
  - `application-prod.yml` already forces `vetconnect.security.refresh-cookie.secure=true`.
  - `RefreshCookieFactory` keeps `HttpOnly(true)` and the configured `SameSite` (default `Lax`).
  - `CookieAuthCsrfFilter` and the custom CSRF header are unchanged; no CSRF protection was disabled.
  - `nginx.prod.conf.template` provides HTTP→HTTPS redirect, TLS 1.2/1.3, and proxies `/api/` and `/` to the backend/frontend.
- **Honest status:** TLS is **configurable but not operational** until the operator supplies a real domain and certificate. No domain or certificate is assumed by the repository.

### DEP-04 — Reproducible frontend Docker build
- **Resolution:** root `.dockerignore` excludes `frontend/node_modules`, `frontend/dist`, build output, `.git`, all `.env*` files, Playwright artifacts, docs and logs. `frontend/Dockerfile` still uses `npm ci` from the lockfile.
- **Verification:** `docker build -f frontend/Dockerfile -t vetconnect-frontend:phase-a .` succeeded. The image `nginx -t` passed (with an ephemeral upstream host entry), and its bundle contains no localhost API URL.

### DEP-06 — Production Compose isolation
- **Resolution:** `docker-compose.prod.yml` adds:
  - no published ports for PostgreSQL, backend or frontend;
  - only the TLS proxy publishes `80` and `443`;
  - `restart: unless-stopped` on every service;
  - health checks for PostgreSQL, backend, frontend and proxy;
  - JSON log rotation (`10m`, 3 files) on every service;
  - persistent `postgres_data` and `livestock_photos` named volumes;
  - internal `expose` entries instead of host ports.
- **Resource limits:** intentionally omitted because no server capacity was provided. Adding arbitrary limits could cause production instability; operators should add them after measuring the target host.
- **Development Compose:** `docker-compose.yml` was not changed.

## 4. Validation results

| Check | Command / method | Result |
|---|---|---|
| Development Compose | `docker compose -f docker-compose.yml config` | **PASS** (exit 0) |
| Production Compose | `docker compose -f docker-compose.prod.yml config` with validation-only env values | **PASS** (exit 0) |
| Production port isolation | Compose config filtered for `ports:` | Only the proxy publishes `80`/`443`; no PostgreSQL/backend/frontend host ports |
| Persistent volumes | Compose config | `postgres_data` and `livestock_photos` present |
| Frontend nginx config | `docker run … nginx:alpine nginx -t` | **PASS** |
| Production TLS template | Rendered with `SERVER_NAME`, ephemeral self-signed cert, `nginx -t` | **PASS** (syntax only; not proof of TLS operation) |
| Frontend tests | `npm test` | **52 files, 348/348 passed** (343 baseline + 5 new env tests) |
| TypeScript | `npm run typecheck` | **PASS** |
| Production build | `npm run build` | **PASS** (existing >500 kB chunk warning only) |
| Bundle localhost check | grep `dist` for `localhost:8080` / `127.0.0.1:8080` | **none** |
| Docker image build | `docker build -f frontend/Dockerfile -t vetconnect-frontend:phase-a .` | **PASS** |
| Image bundle check | grep `/usr/share/nginx/html` | **none** |
| Whitespace | `git diff --check` | **PASS** (exit 0) |

No production services were started. No database was connected to or modified.

## 5. Remaining operator configuration

1. Create a production env file (for example `.env.production`) with:
   - `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`
   - `JWT_SIGNING_SECRET` (at least 32 random bytes)
   - `PUBLIC_ORIGIN=https://<real-domain>` and `PUBLIC_HOST=<real-domain>`
   - `TLS_CERT_DIR` pointing to a directory containing `fullchain.pem` and `privkey.pem`
   - optional token TTLs and admin bootstrap values (disable bootstrap after first use)
2. Point DNS at the server and obtain a real certificate (for example via certbot or the DNS provider).
3. Place `fullchain.pem` and `privkey.pem` in `TLS_CERT_DIR`.
4. Open only ports 80/443 in the firewall.
5. Start with `docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build`.
6. Verify HTTPS, cookie `Secure`/`HttpOnly` attributes, login, photo upload and admin bootstrap before declaring the deployment ready.
7. Establish database and upload-volume backups (DEP-05 remains outside this phase).

## 6. Known limitations

- TLS is a template, not an operational deployment: no real certificate or domain was available or verified.
- No resource limits were added because server capacity is unknown.
- No backup/restore automation was added (DEP-05 remains open).
- Image tags (`postgres:16-alpine`, `nginx:1.27-alpine`) are not digest-pinned; supply-chain reproducibility is improved but not absolute.
- The production compose file uses project-scoped named volumes (`vetconnect-prod_*`); migrating an existing development database requires an explicit dump/restore.
- Auth rate limiting (SEC-01), the fabricated support phone (SEC-04), N+1 queries (BE-01) and moderation locking (BE-02) remain open from the release audit; they are outside Phase A.
- The frontend main chunk still exceeds 500 kB.

## 7. Final Git status

Phase A added:
- `.dockerignore`
- `backend/.dockerignore`
- `docker-compose.prod.yml`
- `infrastructure/docker/nginx.prod.conf.template`
- `frontend/src/shared/lib/env.test.ts`
- `docs/audit/PHASE_A_DEPLOYMENT_HARDENING_REPORT.md`

Phase A modified:
- `.env.example`
- `frontend/.env.example`
- `frontend/src/shared/lib/env.ts`
- `frontend/vite.config.ts`
- `frontend/vitest.config.ts`
- `infrastructure/docker/nginx.conf`

All M06.4.1, M06.6A/M06.6B and parallel-agent modifications/untracked files remain present. The generated `frontend/tsconfig.app.tsbuildinfo` was restored to its HEAD content after validation.

## 8. Commit confirmation

**No commit was created. Nothing was staged.**

---

## 9. Addendum 2026-12-12 — current repository state

This report remains as originally written; no further changes were made by this phase. The working tree since then contains uncommitted changes from later phases (M06.4.1, M06.6A/M06.6B, Phase C1, and the M06.6B frontend E2E files). No commit was created by this phase; nothing is staged.
