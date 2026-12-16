# VetConnect — Phase C5.6.5 Docker & Deployment Compatibility Report

- **Date:** 2026-12-16
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Scope:** Docker image, Docker Compose (development and production), Nginx reverse proxy, production runtime and frontend production-build compatibility after the Spring Boot 4.2.0 / Spring Framework 7.1.0 / Spring Security 7.2.0 / Java 21 migration. Deployment audit and verification only; no business features added.
- **Verdict:** **COMPLETE WITH LIMITATIONS** (§12)

**Safety:** `.env` was not read, printed or modified. No real credentials were used. Nothing was reset, checked out, stashed, cleaned, staged or committed. Pre-existing and parallel-agent work was preserved. All smoke-test data used an isolated Compose project (`vetconnect-c565-smoke`) with disposable volumes, placeholder environment values and a disposable self-signed certificate in `/tmp`; all of them were removed after the run.

---

## 1. Preflight — repository and tool state

| Check | Result |
|---|---|
| Branch / HEAD | `main` / `38b0c78` ("c5_6_1 complated") |
| `git status --short` at start | 7 modified backend files + 2 untracked backend files (pre-existing parallel work: livestock listing/photo repository, rate limiter, filter-registration config and tests) |
| `git diff --stat` at start | 7 files changed, 157 insertions(+), 18 deletions(-) |
| `git diff --check` at start | PASS (exit 0) |
| Docker | `Docker version 29.1.5, build 0e6fee6` (Ubuntu 24.04.3 LTS) |
| Docker Compose | `Docker Compose version v5.0.1` |
| Dockerfiles found | `backend/Dockerfile`, `frontend/Dockerfile` |
| Compose files found | `docker-compose.yml`, `docker-compose.prod.yml`, `docker-compose.e2e.yml`, `infrastructure/monitoring/docker-compose.monitoring.yml` |
| Nginx configs found | `infrastructure/docker/nginx.conf`, `infrastructure/docker/nginx.prod.conf.template` |
| Reports read | `PHASE_C5_6_1_BOOT4_PLATFORM_MIGRATION_REPORT.md`, `PHASE_C5_6_2_JACKSON3_TEST_CLIENT_REPORT.md`, `PHASE_C5_6_3_SPRING_SECURITY_7_AUDIT_REPORT.md`, `PHASE_A_DEPLOYMENT_HARDENING_REPORT.md` |
| `PHASE_C5_6_4_*` report | Not present at preflight; created by a parallel agent during this phase and read afterward: `PHASE_C5_6_4_HIBERNATE7_LIQUIBASE5_DATABASE_REGRESSION_REPORT.md` — verdict COMPLETE (Hibernate 7.4.15 / Liquibase 5.0.4 audit, fresh PostgreSQL 16 migration, 522 backend tests passing) |
| Other containers running | Only unrelated `savdocrm-postgres`; no dev VetConnect stack was running. Existing old dev containers (`vetconnect-postgres`, `vetconnect-backend`, `vetconnect-frontend`) and volumes (`vetconnect_postgres_data`, `vetconnect_livestock_photos`, `vetconnect-e2e_postgres_data`) were left untouched. |

A parallel agent was active in the same worktree during this phase. The final working tree additionally contains changes to backend tests and `PHASE_C5_6_3_SPRING_SECURITY_7_AUDIT_REPORT.md` made by that agent; none of them were modified, reverted or overwritten by this phase.

---

## 2. Backend Docker image build

Command: `docker build --progress=plain -t vetconnect-backend:c565 ./backend` — **PASS (exit 0)**.

| Item | Result |
|---|---|
| Build context | `./backend`, transfer 611.18 kB; `backend/.dockerignore` excludes `.git`, `.gradle`, `build`, `bin`, `out`, `*.log`, `.env*` |
| Multi-stage build | Stage `build`: `eclipse-temurin:21-jdk-alpine` (Gradle 9.3.0 wrapper, `./gradlew dependencies --no-daemon`, `./gradlew bootJar --no-daemon -x test`). Stage `runtime`: `eclipse-temurin:21-jre-alpine` |
| JAR packaging | Spring Boot executable JAR, 68,921,307 bytes, `Main-Class: org.springframework.boot.loader.launch.JarLauncher`, `Start-Class: com.vetconnect.VetConnectApplication`, `Spring-Boot-Version: 4.2.0`, `Build-Jdk-Spec: 21` |
| Boot build | `BUILD SUCCESSFUL in 51s`; image export OK |
| Image size | 201,006,459 bytes (about 192 MiB) |
| Runtime contents | `/app/app.jar` is the only file in `/app`; no Gradle, JDK, sources or build cache in the runtime image. Runtime adds only `wget` (needed by the container healthcheck). |
| Non-root user | `USER vetconnect`; runtime `id` = `uid=100(vetconnect) gid=101(vetconnect)`; `/var/lib/vetconnect/livestock-photos` owned by `vetconnect` |
| Port / expose | `EXPOSE 8080/tcp`; application `SERVER_PORT=8080` |
| Healthcheck | `wget -qO- http://127.0.0.1:8080/actuator/health \| grep -q '"status":"UP"'`; 15s interval, 5s timeout, 30s start period, 5 retries |
| ENTRYPOINT | `["java","-jar","/app/app.jar"]` (exec form; Java is PID 1) |
| Environment variables | No application env vars or secrets are baked into image config. Image `Config.Env` contains only base-image Java/locale/PATH variables. Application configuration comes from Compose at runtime. |
| Build arguments | No secret build arguments in the backend Dockerfile. Frontend args are non-secret (`VITE_API_BASE_URL`, `VITE_APP_NAME`). |

### 2.1 Java 21 runtime compatibility

- `java -version` in the runtime image: `openjdk version "21.0.13.1" 2026-11-17 LTS`, Temurin 21.0.13.1+2.
- Running the image started Spring Boot 4.2.0 on Apache Tomcat 11.0.27 with Java 21.0.13.1 as PID 1 under user `vetconnect`.
- JVM container awareness and memory: Java 21 enables container awareness (`UseContainerSupport`) and `MaxRAMPercentage=25` by default; the ENTRYPOINT does not pass explicit `-Xmx`/`-XX:MaxRAMPercentage` flags. This works with container memory limits, but explicit heap sizing is not configured (see §11 observations).
- Graceful shutdown and signal handling: `server.shutdown: graceful` in `application.yml`; exec-form ENTRYPOINT makes Java PID 1 and delivers SIGTERM to the JVM. Verified in the smoke test (§6).
- Logging and timezone: `prod` profile uses structured Logstash JSON logs with UTC timestamps (`...Z`); container defaults to UTC (Alpine base). Development/local console pattern includes timezone offset (`X`).

---

## 3. Docker Compose validation

Validation used placeholder environment files in `/tmp` via `--env-file` so the repository `.env` was not read. No secret values were printed.

| Check | Development (`docker-compose.yml`) | Production (`docker-compose.prod.yml`) |
|---|---|---|
| YAML syntax / `docker compose config -q` | **PASS** (exit 0) | **PASS** (exit 0) |
| Services | `postgres`, `backend`, `frontend` | `postgres`, `backend`, `frontend`, `proxy` |
| Published host ports | postgres `5432`, backend `8080`, frontend `5173 -> 80` (expected for development) | Only `proxy`: `80 -> 80`, `443 -> 443`. `postgres` has no ports; `backend` and `frontend` use internal `expose` only (`8080`, `80`). |
| Networks | Default Compose network | Default project network (`vetconnect-prod_default`); only the proxy publishes ports. No service has `network_mode: host`. |
| Persistent volumes | `postgres_data`, `livestock_photos` | `postgres_data`, `livestock_photos` |
| Healthchecks | postgres (`pg_isready`), backend (`wget /actuator/health`), frontend (`wget /`) | postgres, backend, frontend, proxy (`/healthz`) |
| `depends_on` conditions | backend waits for `postgres: service_healthy`; frontend waits for `backend: service_healthy` | backend waits for `postgres: service_healthy`; frontend waits for `backend: service_healthy`; proxy waits for `frontend: service_healthy` and `backend: service_healthy` |
| Restart policy | Not set (development default) | `unless-stopped` on all four services |
| Logging rotation | Not set (development default) | JSON-file driver, `max-size: 10m`, `max-file: 3` on all four services |
| Required env / secrets | Defaults/values from `.env`; `POSTGRES_USER`, `POSTGRES_PASSWORD`, `JWT_SIGNING_SECRET` required at runtime | Fail-fast `${VAR:?}` for `POSTGRES_USER`, `POSTGRES_PASSWORD`, `PUBLIC_ORIGIN`, `PUBLIC_HOST`, `JWT_SIGNING_SECRET`, `TLS_CERT_DIR`; no secrets committed |
| Production settings | N/A | `SPRING_PROFILES_ACTIVE=prod`, `REFRESH_COOKIE_SECURE=true`, `RATE_LIMIT_TRUSTED_PROXY=true`, frontend build arg `VITE_API_BASE_URL=/api/v1` |

---

## 4. Nginx reverse-proxy validation

| Config | Validation | Result |
|---|---|---|
| `infrastructure/docker/nginx.conf` (frontend container) | `nginx -t` on `nginx:1.27-alpine` with an ephemeral `backend` host entry | **PASS** — syntax ok, test successful |
| `infrastructure/docker/nginx.prod.conf.template` (production TLS proxy) | Official image `envsubst` rendering with `SERVER_NAME=example.invalid` and a disposable self-signed certificate in `/tmp/c565-tls`, then `nginx -t` with ephemeral `backend`/`frontend` host entries | **PASS** — syntax ok, test successful |

Configuration review:

- `/api/` routing: proxied to `http://backend:8080/api/`; production adds stricter edge rate limits for `/api/v1/auth/login`, `/api/v1/auth/register`, `/api/v1/auth/refresh`, livestock photo upload and public search endpoints. Exact-location blocks pass the original URI to `http://backend:8080`.
- Forwarded headers: `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` are set; production also sets `X-Forwarded-Host` on the general `/api/` and `/` locations. Exact-location rate-limit blocks set Host/X-Real-IP/X-Forwarded-For/X-Forwarded-Proto but omit `X-Forwarded-Host` (observation, no runtime failure).
- HTTPS termination: production template listens on 443 with TLS 1.2/1.3, `http2 on`, HTTP 80 redirects to HTTPS (except `/healthz`). Verified at runtime: `301` to `https://.../`. TLS is a template only; no real domain/certificate is assumed.
- Request body / upload limit: `client_max_body_size 7m` in both configs, matching backend multipart limits (5 MB file, 7 MB request).
- Timeouts: no explicit `proxy_connect_timeout`, `proxy_send_timeout` or `proxy_read_timeout`; Nginx defaults (60s) apply. No changes made (see §11).
- WebSocket: not configured (application does not use WebSockets).
- Static frontend fallback: frontend `nginx.conf` uses `try_files $uri $uri/ /index.html`; production proxy sends `/` to `frontend:80`. Deep SPA route fallback verified (§6).
- Security headers: production adds `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`; all four were present in the runtime response. Development `nginx.conf` does not add these headers (local development only).
- Error responses: Nginx default error handling for its own 413/429/502 responses; backend JSON error envelopes pass through unmodified. `limit_req_status 429` is configured.

---

## 5. Compose smoke-test setup

- Isolated project: `-p vetconnect-c565-smoke`.
- Compose files: `docker-compose.prod.yml` plus a temporary `/tmp` override that maps only the proxy host ports to `18080:80` and `18443:443`. No repository Compose file was changed.
- Environment: placeholder values only (DB credentials, JWT signing secret, `PUBLIC_ORIGIN=https://example.invalid`, `PUBLIC_HOST=example.invalid`, `TLS_CERT_DIR=/tmp/c565-tls`); no real secrets or production credentials.
- Disposable TLS certificate: self-signed for `example.invalid`, one-day validity, created under `/tmp`.
- Disposable volumes: `vetconnect-c565-smoke_postgres_data` and `vetconnect-c565-smoke_livestock_photos`.

Build/start result: **PASS**. The exact `backend/Dockerfile` and `frontend/Dockerfile` built successfully; all four services reached `healthy` (`up -d --build --wait`).

A transient Docker registry metadata failure occurred once during the first `compose build` attempt (`dial tcp [IPv6]:443: connect: network is unreachable`). IPv4 connectivity to the registry worked (`401`), and the retry succeeded (`node:22-alpine` pulled, build completed). No repository or system configuration change was needed.

---

## 6. Container smoke-test results

| # | Check | Result / evidence |
|---|---|---|
| 1 | PostgreSQL healthy | `vetconnect-prod-postgres` — `Up (healthy)`; postgres:16-alpine |
| 2 | Backend container healthy | `vetconnect-prod-backend` — `Up (healthy)`; port `8080/tcp` internal only |
| 3 | Liquibase migration | Logs show `Creating database changelog table ... public.databasechangelog`, `Successfully acquired change log lock`, `Running Changeset: db/changelog/changes/001-create-geo-tables.yaml::001-create-regions-table::vetconnect`, `Table regions created`, changeset ran successfully, and further changesets executed. No migration errors. |
| 4 | Spring Boot startup | `Tomcat started on port 8080 (http) with context path '/'`; `Started VetConnectApplication in 19.519 seconds (process running for 20.751)`; active profile `"prod"` |
| 5 | Actuator health | Direct in backend container: `{"groups":["liveness","readiness"],"status":"UP"}`. Not exposed through the public Nginx `/api/` route. |
| 6 | Nginx → backend API | `GET https://example.invalid:18443/api/v1/health` through proxy → `{"success":true,"data":{"status":"UP"},...}`; `GET /api/v1/veterinarians` → `200`. HTTP `:18080` → `301` redirect to `https://example.invalid/`. |
| 7 | Frontend static assets | `GET /` → `HTTP/2 200`, `content-type: text/html`, title `VetConnect — O'zbekiston chorvachilik va veterinariya platformasi`. Index asset `/assets/index-CaplFqpk.js` → `200`, `application/javascript`. Security headers present (HSTS, nosniff, X-Frame-Options, Referrer-Policy). |
| 8 | Upload volume mount / permissions | Mount: volume `vetconnect-c565-smoke_livestock_photos` → `/var/lib/vetconnect/livestock-photos` (rw). Owner `vetconnect:vetconnect`, runtime `uid=100(vetconnect)`. Create/remove probe file inside container succeeded as non-root (`VOLUME_WRITE_OK`). |
| 9 | Container restart behavior | `docker restart vetconnect-prod-backend` → returned to `running healthy`; proxied `/api/v1/health` returned `UP`. Restart policy on all production services is `unless-stopped` (verified in Compose config and `docker inspect`). Auto-restart after an external `docker kill` was not observed: this Docker daemon exited the container (`exit 137`) and treated it like a manual stop (`RestartCount=0`); killing PID 1 from inside the container was ignored by the PID namespace. Auto-restart-on-crash is therefore configured but not directly proven (see §11). |
| 10 | Graceful shutdown | `docker stop -t 30 vetconnect-prod-backend` completed in **1 second**, exit code `143` (SIGTERM). Logs: `Commencing graceful shutdown. Waiting for active requests to complete`, `Graceful shutdown complete`, `Closing JPA EntityManagerFactory`, `HikariPool-1 - Shutdown completed.` |

### 6.1 Teardown

`docker compose -p vetconnect-c565-smoke ... down -v` removed all four containers, the project network, and both disposable volumes (`vetconnect-c565-smoke_postgres_data`, `vetconnect-c565-smoke_livestock_photos`). Existing volumes (`vetconnect_postgres_data`, `vetconnect_e2e_postgres_data`, `vetconnect_livestock_photos`) and old stopped development containers were not touched.

---

## 7. PostgreSQL and Liquibase startup

- PostgreSQL 16 Alpine started healthy before backend startup; Compose `depends_on: condition: service_healthy` was respected (backend started only after DB health).
- Liquibase 5 ran the full changelog against a fresh disposable PostgreSQL volume, created `public.databasechangelog`, acquired the change log lock and executed changesets successfully.
- Spring Boot then completed Hibernate schema validation (`ddl-auto: validate`) and started the application in 19.5s. No startup or migration errors appeared in logs.

---

## 8. Frontend production build and routing

| Check | Result |
|---|---|
| `npm run typecheck` | **PASS** (exit 0) |
| `npm run build` | **PASS** (exit 0); existing warning: main chunk > 500 kB (766.59 kB, gzip 209.76 kB) |
| `npm test` | **PASS** — 53 test files, 369 tests passed, 0 failed (40.02s) |
| Localhost URLs in production bundle | None: grep for `localhost:8080` / `127.0.0.1:8080` in `frontend/dist` and in the frontend Docker image served assets found no matches |
| API base URL | Bundled value is `apiBaseUrl:"/api/v1"` (same-origin); Compose builds frontend with `VITE_API_BASE_URL=/api/v1` |
| Static assets | Served through production proxy from the frontend container: index `200`, hashed JS asset `200` with `application/javascript` |
| SPA fallback | `GET /some/deep/spa/route` through proxy → `200`, `text/html`, index HTML with `<div id="root">` present |
| Nginx routing | `/api/` → backend; `/` → frontend container; both verified through the proxy over HTTP/2 TLS |
| Frontend source changes | None. Frontend source code was not modified because no compatibility issue was found. |

---

## 9. Security and production-readiness configuration

| Check | Result |
|---|---|
| Production profile fail-closed | `application.yml` defaults `spring.profiles.active` to `prod`; `application-prod.yml` requires `CORS_ALLOWED_ORIGINS` with no fallback. `ProductionConfigurationGuard` rejects empty/wildcard/localhost CORS origins and non-Secure or unsafe-SameSite refresh cookies. Verified at runtime: running the image with `CORS_ALLOWED_ORIGINS=http://localhost:5173` failed with `Production CORS origin must not be localhost: http://localhost:5173`. Running the image without `JWT_SIGNING_SECRET` failed with `JWT signing secret is not configured. Set JWT_SIGNING_SECRET.` (fail-closed). |
| `REFRESH_COOKIE_SECURE=true` | Set explicitly in `docker-compose.prod.yml` and hard-coded `secure: true` in `application-prod.yml`; the production guard enforces it. |
| HttpOnly / SameSite | Refresh cookie factory and security configuration reviewed in C5.6.3: `HttpOnly=true`, `SameSite=Lax` (configurable, prod guard allows only Lax/Strict), path `/api/v1/auth`. Existing `ProdProfileCookieSecurityE2ETest` covers prod cookie attributes; backend tests were not rerun in this phase (§11). |
| CSRF | Spring CSRF remains disabled for stateless JWT API; custom `CookieAuthCsrfFilter` plus `X-CSRF-Protection` header and Origin checks remain enabled (audited in C5.6.3). No change in this phase. |
| Database credentials | Passed only through environment variables at runtime (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`); production Compose uses `${VAR:?}` fail-fast. Not present in image layers or build args. |
| Secrets in image layers / build args | Backend image config env contains only base Java/locale/PATH variables; no app secrets. `.dockerignore` excludes `.env*`. Frontend build args are non-secret. Image history contains no secret values. |
| Non-root container | Backend runtime runs as `vetconnect` (uid 100); write probe to upload volume succeeded as this user. Official `postgres` and `nginx` images start their entrypoint/master as root and drop worker/server processes to non-root users (`postgres`, `nginx`), which is standard upstream behavior; production Compose does not override `user`. |
| Published ports | Production publishes only proxy `80`/`443`; PostgreSQL, backend and frontend have no host ports. |
| Healthcheck secret exposure | All healthcheck commands use only `wget`/`pg_isready` on localhost or `/healthz`; no credentials or tokens appear. |
| Unnecessary files in image | Runtime `/app` contains only `app.jar`; no source, Gradle cache or `.env`. |
| Log output | Production uses structured JSON logs (`logstash` format) with UTC timestamps; secrets were not written to logs during startup (config errors reference variable names only). |

---

## 10. Changed files

This phase added only:

- `docs/audit/PHASE_C5_6_5_DOCKER_DEPLOYMENT_COMPATIBILITY_REPORT.md`

No Dockerfile, Compose, Nginx, backend or frontend source file was changed, because the real Docker build, Compose validation, Nginx validation, frontend build and smoke tests passed with the existing configuration. Pre-existing and parallel-agent modifications in the working tree were preserved untouched.

---

## 11. Findings, solutions and observations

### Resolved during this phase

1. **Transient Docker Hub IPv6 metadata failure** — first `compose up --build` failed resolving base-image metadata via IPv6 (`network is unreachable`). Host IPv4 connectivity to the registry worked; a retry pulled `node:22-alpine` and completed the build. No repository or daemon change was made. If this recurs on the host, retry the build or configure Docker/OS to prefer IPv4 for the registry.
2. **`docker run image java -version` started the application** — because the ENTRYPOINT is `java -jar /app/app.jar`, `java -version` was appended as an application argument. Re-run with `--entrypoint java`. The accidental start also confirmed fail-closed startup without `JWT_SIGNING_SECRET`.

### Observations / recommendations (no code change made)

1. **Crash auto-restart not directly observed:** the `unless-stopped` restart policy is configured on every production service and `docker restart` returns the backend to healthy, but external `docker kill` was treated by this Docker daemon as a manual stop and namespace-local `kill -9 1` is ignored for PID 1. Proving crash auto-restart requires a host-level crash simulation during a controlled window.
2. **JVM memory tuning:** Java 21 is container-aware and defaults to `MaxRAMPercentage=25`. No explicit `-Xmx`/`-XX:MaxRAMPercentage` is set in the Dockerfile ENTRYPOINT. Add explicit values after measuring the production host memory limit if needed.
3. **Nginx proxy timeouts:** connect/send/read timeouts use Nginx defaults (60s). Consider explicit `proxy_connect_timeout`, `proxy_send_timeout`, `proxy_read_timeout` values for the target workload; no compatibility failure observed.
4. **Development Compose:** no restart policy or logging rotation is defined in `docker-compose.yml`. This is acceptable for local development; production is fully configured.
5. **Nginx header consistency:** production exact-location rate-limit blocks omit `X-Forwarded-Host`; backend routing and rate limiting worked without it. Add it if the application later relies on that header for those endpoints.
6. **No explicit `internal: true` network flag:** production isolates services by publishing only proxy ports, but the default Compose bridge still allows outbound connections from containers. Marking networks internal requires additional proxy/egress design and was not changed.
7. **Image tags not digest-pinned:** `postgres:16-alpine`, `nginx:1.27-alpine`, `eclipse-temurin:21-*-alpine`, `node:22-alpine` are tag-pinned, not SHA-pinned.
8. **Nginx master process:** official nginx images start as root to bind ports 80/443 and drop workers to `nginx`; this is standard behavior, not a deployment defect.
9. **Backend regression tests not rerun by this phase:** no backend source was changed by this phase and the task allows backend regression only when necessary. The image was built from the current working tree (including parallel-agent edits); the parallel C5.6.4 report records 522 passing tests on the same tree, but a single-owner full backend test run is still required after parallel work stops (also noted by C5.6.1–C5.6.3 reports).
10. **`PHASE_C5_6_4_*` report:** it did not exist at preflight, appeared during this phase from a parallel agent, and was read afterward (verdict COMPLETE: Hibernate 7.4.15 / Liquibase 5.0.4 audit, fresh PostgreSQL 16 migration, 522 backend tests passing). Liquibase 5 startup was also exercised independently end-to-end in this phase's smoke stack (§6–§7).

---

## 12. Verification summary and verdict

| Step | Result |
|---|---|
| 1. Backend Dockerfile build | **PASS** (`vetconnect-backend:c565`, exit 0) |
| 2. `docker compose config` — development | **PASS** (exit 0) |
| 3. `docker compose config` — production | **PASS** (exit 0, placeholder env) |
| 4. Nginx config validation (dev + prod template) | **PASS** (`nginx -t` successful for both) |
| 5. Backend container smoke test | **PASS** (stack healthy, Liquibase, actuator, proxy API, frontend, SPA, volume, graceful shutdown; crash auto-restart observation limited — §6/§11) |
| 6. Frontend production build | **PASS** (exit 0; no localhost in bundle) |
| 7. Frontend typecheck and tests | **PASS** (typecheck exit 0; 53 files / 369 tests passed) |
| 8. Backend regression test | Not run by this phase (no backend change; see §11). The parallel C5.6.4 report records 522 passing backend tests on this tree. |
| 9. `git diff --check` | **PASS** (exit 0) |

### Not yet done — real deployment work

- Real domain/DNS and valid TLS certificate issuance; TLS is validated as a template only (disposable self-signed certificate used for syntax/smoke only).
- Real production env/secret files (`.env.production`) and operator secret management; no production secrets were created or used here.
- Firewall configuration (only 80/443 public) on an actual server.
- Actual deployment to a production server; no production server, database or volume was touched.
- Server-side backup/restore and disaster-recovery drills against the production stack (covered separately in prior backup/DR phases; not re-executed here).
- Monitoring/alerting integration and resource/memory tuning on the target host.
- Crash auto-restart proof at host level (§11.1) and a single-owner backend regression run after parallel work stops.

### Final verdict

**COMPLETE WITH LIMITATIONS**

The Spring Boot 4.2.0 application builds as a Java 21 Docker image, starts with PostgreSQL and Liquibase 5 on a clean volume, reports healthy, serves `/api/v1` through the production Nginx TLS template with correct forwarding and security headers, serves the production frontend with same-origin `/api/v1` and SPA fallback, runs as a non-root user with a writable upload volume, and shuts down gracefully on SIGTERM. Both Compose files, both Nginx configs, the frontend production build/typecheck/tests and the isolated smoke stack passed. Limitations are the unproven crash auto-restart on this Docker host, no real domain/TLS/production deployment, default (un-tuned) Nginx timeouts and JVM heap flags, development Compose lacking restart/log rotation, and the backend suite not being rerun in this phase.
