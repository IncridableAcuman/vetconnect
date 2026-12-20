# VetConnect — Private Beta Deployment Runbook

- **Applies to:** Release Candidate RC1 (`main` @ `04f9952` + uncommitted work).
- **Target:** one Ubuntu/Docker host, limited beta users, HTTPS on a real domain.
- **Status of this document:** the plan and configuration audit are complete.
  No real server, domain, certificate or secret exists yet, so **nothing in
  this runbook has been executed against production**. Steps marked
  `[OPERATOR]` require access and decisions that this repository cannot
  provide.
- **Companion audit:** `docs/audit/PRIVATE_BETA_DEPLOYMENT_PREPARATION_REPORT.md`.

> Never put real secret values in this file, tickets or chat. Only variable
> names are listed here.

---

## 1. Private beta architecture

One host, one Docker Compose project (`vetconnect-prod`), five long-running
services. No microservices, no new infrastructure technology.

```mermaid
flowchart TB
    U["Beta user<br/>browser / mobile"] -->|"HTTPS 443"| P

    subgraph HOST["Ubuntu host (single VM)"]
      subgraph NET["Docker network vetconnect-prod_default"]
        P["proxy<br/>nginx:1.27-alpine<br/>TLS termination, CSP, HSTS,<br/>edge rate limits"]
        F["frontend<br/>nginx:1.27-alpine<br/>static SPA + SPA fallback"]
        B["backend<br/>Spring Boot 4 / Java 21<br/>non-root user vetconnect"]
        D[("postgres<br/>postgres:16-alpine")]
        V1[("volume postgres_data")]
        V2[("volume livestock_photos")]
      end
      BK["Backup job (systemd timer)<br/>scripts/ops/backup-job.sh"]
      MON["Health monitor (systemd timer)<br/>scripts/ops/check-health.sh"]
    end

    P -->|"/api/*"| B
    P -->|"everything else"| F
    B --> D
    D --> V1
    B --> V2
    BK --> D
    BK --> V2
    BK -.->|"optional, encrypted"| OFF[("Offsite S3 / rclone / mounted disk")]
    MON --> P
    MON --> B
    MON --> BK

    P -.->|"80 → 301 https"| U
```

Only `proxy` publishes host ports (80 and 443). `postgres`, `backend` and
`frontend` use `expose` only and are reachable only inside the Docker network.
The database has no published port in `docker-compose.prod.yml`.

### Component decisions

| Question | Answer |
|---|---|
| How is the frontend served? | Multi-stage `frontend/Dockerfile`: Node 22 builds the Vite SPA, `nginx:1.27-alpine` serves `/usr/share/nginx/html` with `try_files $uri $uri/ /index.html` SPA fallback. It is not published; the proxy reaches it on port 80. |
| How does the backend start? | Multi-stage `backend/Dockerfile`: Gradle builds the Spring Boot jar, `eclipse-temurin:21-jre-alpine` runs `java -jar /app/app.jar` as non-root `vetconnect` (uid 100), profile `prod`, port 8080 exposed only. |
| How is PostgreSQL stored? | `postgres:16-alpine`, data in the named volume `vetconnect-prod_postgres_data`, healthchecked with `pg_isready`. No host port. |
| Persistent volumes? | `postgres_data` (database) and `livestock_photos` (uploaded images, mounted at `/var/lib/vetconnect/livestock-photos`). Both are Docker named volumes, not host bind mounts. |
| How does the reverse proxy work? | `nginx:1.27-alpine` renders `infrastructure/docker/nginx.prod.conf.template` via the image's `envsubst` entrypoint (only `SERVER_NAME` is substituted). It terminates TLS, redirects 80→443, proxies `/api/` to `backend:8080`, everything else to `frontend:80`, adds security headers/CSP and per-IP edge limits. |
| How is HTTPS provided? | Operator-supplied certificate chain and key mounted read-only at `/etc/nginx/tls/fullchain.pem` and `privkey.pem` (`TLS_CERT_DIR`). No ACME client is included; renewal is an operator cron/systemd task. |
| Are internal services protected from the public network? | Yes for network exposure: no host ports on database/backend/frontend, and the host firewall should allow only 22 (restricted), 80, 443. They are not on a Docker `internal: true` network, so a host-level compromise or a mis-published port would still reach them. |

### Deployment flow

```
operator workstation                 production host
------------------                   ---------------
commit/release tag  ──git fetch──▶    /opt/vetconnect (release checkout)
docker build back/front ──images─▶    docker compose build (on host)
.env.production (secret store) ──▶    /etc/vetconnect/*.env + .env.production
TLS fullchain/privkey ─────────▶      /etc/vetconnect/tls (read-only mount)
                                     docker compose up -d
                                     health + smoke + backup check
```

---

## 2. Server prerequisites `[OPERATOR]`

Minimum for a small private beta (size after measurement, not a benchmark):

- Ubuntu 22.04/24.04 LTS or equivalent, x86_64, Docker Engine 24+ with the
  Compose v2 plugin, 4 vCPU, 8 GB RAM, 80 GB SSD (plus backup space).
  The locally built images are 559 MB (backend) and 77 MB (frontend); the
  Postgres and nginx base images add roughly 435 MB and 75 MB before data.
- Time synchronised (NTP) and correct UTC timezone.
- Firewall: inbound 80/443 from the internet, SSH only from the operator IP
  (or a VPN), everything else closed. The database must never be published.
- A non-root deploy user in the `docker` group, and `sudo` for systemd units.
- Packages used by operations: `curl`, `jq`, `tar`, `gzip`, `sha256sum`,
  PostgreSQL 16 client tools (`pg_dump`, `pg_restore`, `psql`), `gpg` or `age`,
  `flock`, `rsync`/`rclone` if used.
- Outbound HTTPS for image pulls and package installs; DNS resolution.
- Disk headroom for at least 7 daily backups plus the uploads volume.

---

## 3. DNS requirements `[OPERATOR]`

- One A record (and AAAA only if IPv6 is actually configured) for the beta
  hostname, e.g. `beta.<domain>` → the host's public IPv4.
- TTL 300 s while preparing, raised after go-live.
- No wildcard is required.
- `PUBLIC_HOST` and `PUBLIC_ORIGIN` must match the DNS name exactly
  (`PUBLIC_HOST=beta.example.com`, `PUBLIC_ORIGIN=https://beta.example.com`).
  A mismatch breaks CORS/CSRF origin checks and the cookie origin.
- Do not change DNS in this phase.

---

## 4. TLS setup requirements `[OPERATOR]`

- A certificate for the exact hostname, with the full chain
  (`fullchain.pem`) and the unencrypted private key (`privkey.pem`).
- Both files readable by the nginx container, directory mounted read-only:
  `TLS_CERT_DIR=/etc/vetconnect/tls`.
- TLS 1.2/1.3 only (already enforced in the template). HSTS is sent by the
  proxy; do not enable HSTS on a hostname that may go back to HTTP.
- Renewal: an ACME client (certbot or equivalent) with a deploy hook that
  copies the renewed files and runs `docker compose ... exec proxy nginx -s reload`.
  Renewal is **not** implemented in this repository.
- Verify before go-live:

  ```bash
  openssl x509 -in /etc/vetconnect/tls/fullchain.pem -noout -subject -dates
  openssl s_client -connect beta.example.com:443 -servername beta.example.com </dev/null 2>/dev/null | openssl x509 -noout -dates
  curl -sI https://beta.example.com/ | grep -i strict-transport-security
  ```

---

## 5. Environment variables (names only)

Store real values in `/etc/vetconnect/*.env` and `.env.production` with mode
600, owned by the deploy user. Never commit them.

### 5.1 Application stack (`docker-compose.prod.yml`)

Required (Compose fails closed with `:?` when missing):

| Variable | Purpose |
|---|---|
| `POSTGRES_USER` | Database role for the application |
| `POSTGRES_PASSWORD` | Database password (long random) |
| `PUBLIC_ORIGIN` | Public HTTPS origin, used for CORS/CSRF |
| `PUBLIC_HOST` | Public hostname, rendered into nginx `server_name` |
| `JWT_SIGNING_SECRET` | HS256 signing key, ≥32 random characters |
| `TLS_CERT_DIR` | Host directory with `fullchain.pem` and `privkey.pem` |

Important optional/overridable:

| Variable | Default | Beta guidance |
|---|---|---|
| `POSTGRES_DB` | `vetconnect` | Keep |
| `JWT_ISSUER` | `vetconnect` | Keep |
| `JWT_ACCESS_TOKEN_TTL` | `PT15M` | Keep |
| `JWT_REFRESH_TOKEN_TTL` | `P7D` | Keep |
| `JWT_ABSOLUTE_REFRESH_TTL` | `P30D` | Keep |
| `REFRESH_COOKIE_NAME` | `vetconnect_refresh` | Keep |
| `REFRESH_COOKIE_PATH` | `/api/v1/auth` | Keep |
| `REFRESH_COOKIE_SAME_SITE` | `Lax` | Keep (`None` is not needed for same-origin) |
| `REFRESH_COOKIE_SECURE` | forced `true` by prod profile and Compose | Never override to false |
| `REFRESH_CLEANUP_ENABLED` | `false` | Consider `true` after reviewing the documented proof |
| `ADMIN_BOOTSTRAP_ENABLED` | `false` | `true` only for the first admin creation, then back to `false` |
| `ADMIN_BOOTSTRAP_*` | empty | Provide once, then remove from the env file |
| `LIVESTOCK_CLEANUP_ENABLED` | `true` in prod Compose | Keep |
| `VITE_APP_NAME` | `VetConnect` | Keep |
| `RATE_LIMIT_TRUSTED_PROXY` | `true` in prod Compose | Keep only because the backend is proxy-only |

`SPRING_PROFILES_ACTIVE=prod` is hard-coded in `docker-compose.prod.yml`; do not
run the beta stack with the `local` profile.

### 5.2 Backup job (`/etc/vetconnect/backup.env`)

Names: `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSFILE`, `UPLOADS_DIR`,
`BACKUP_ROOT`, `BACKUP_LABEL`, `BACKUP_JOB_LOG`, `RETENTION_DAYS`,
`MIN_VERIFIED_BACKUPS`, `MIN_FREE_DISK_MB`, and optionally `OFFSITE_ENABLED`,
`OFFSITE_ADAPTER`, `OFFSITE_LOCAL_DIR` / `OFFSITE_REMOTE` / `OFFSITE_ENDPOINT`,
`OFFSITE_BUCKET`, `OFFSITE_ACCESS_KEY_ID`, `OFFSITE_SECRET_ACCESS_KEY`,
`OFFSITE_REGION`, `OFFSITE_PREFIX`, `OFFSITE_ALLOW_REMOTE`,
`ENCRYPTION_MODE`, `ENCRYPTION_KEY_FILE`, `ENCRYPTION_RECIPIENT`,
`ENCRYPTION_IDENTITY_FILE`, `ALERT_LOG`, `ALERT_WEBHOOK_URL`.
See `infrastructure/systemd/backup.env.example`.

Create the database backup role with least privilege (read-only on the
application database) rather than reusing the application role.

### 5.3 Monitor (`/etc/vetconnect/monitor.env`)

Names: `BACKEND_HEALTH_URL`, `NGINX_HEALTH_URL`, `BACKUP_ROOT`, `UPLOADS_DIR`,
`MAX_BACKUP_AGE_HOURS`, `DISK_PATHS`, `MONITOR_CONTAINERS`, `ALERT_LOG`,
`ALERT_WEBHOOK_URL`, optional `NGINX_ACCESS_LOG` and PostgreSQL variables.
See `docs/operations/MONITORING_AND_ALERTING.md`.

### 5.4 Optional Prometheus overlay (`/etc/vetconnect/monitoring.env`)

`POSTGRES_EXPORTER_DSN`, `ALERT_WEBHOOK_FILE`, `TEXTFILE_DIR`,
`PRODUCTION_NETWORK`. See `infrastructure/monitoring/monitoring.env.example`.

---

## 6. Docker build

On the host (or build and transfer), from the release checkout:

```bash
cd /opt/vetconnect
docker compose --env-file .env.production -f docker-compose.prod.yml build
docker images | grep vetconnect-prod
```

Locally verified on 2026-12-19: both images build successfully.
`vetconnect-prod-backend:latest` = 559 MB (jar 69 MB, non-root uid 100);
`vetconnect-prod-frontend:latest` = 77 MB (nginx runs its master as root,
workers as the unprivileged nginx user).

Before deploying a release, tag the images so a rollback is possible:

```bash
docker tag vetconnect-prod-backend:latest vetconnect-prod-backend:rc1
docker tag vetconnect-prod-frontend:latest vetconnect-prod-frontend:rc1
```

Note: base images are tag-pinned, not digest-pinned, and Gradle dependencies
are not locked, so two builds at different times can differ. Record image IDs
in the release notes.

---

## 7. First deployment sequence `[OPERATOR]`

1. Confirm the release commit and record `git rev-parse HEAD`.
2. Create directories and env files with mode 600/700; install TLS files.
3. Validate configuration without starting anything:

   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml config -q
   ```

4. Start the stack:

   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d
   ```

5. Watch startup (Liquibase runs here):

   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml ps
   docker logs -f vetconnect-prod-backend
   ```

6. Follow sections 8–11 before announcing the beta.

For the first admin: set `ADMIN_BOOTSTRAP_ENABLED=true` and the bootstrap
variables for one start, verify login, then set it back to `false`, remove the
bootstrap password, and recreate the backend. A beta admin must have a unique
strong password and should be reachable by the operator.

---

## 8. Database migration

- Schema is managed by Liquibase (`db/changelog/db.changelog-master.yaml`),
  executed automatically when the backend starts. Hibernate runs with
  `ddl-auto: validate`: a mismatch stops startup instead of altering data.
- Before every release: run a verified backup (section 11).
- After startup: `docker logs vetconnect-prod-backend | grep -i liquibase` and
  confirm health `UP`.
- Liquibase rollback is **not** automated. A failed migration is recovered by
  restoring the pre-release database backup and redeploying the previous
  image (section 12).
- Never run a restore against the live database; restore into a disposable
  database first (documented in `docs/operations/BACKUP_AND_RESTORE.md`).

---

## 9. Health verification

```bash
# Container health (all services should be healthy)
docker compose --env-file .env.production -f docker-compose.prod.yml ps

# Proxy liveness
curl -fsS http://127.0.0.1/healthz

# Backend health: the backend has no host port and /actuator is not proxied
docker exec vetconnect-prod-backend wget -qO- http://127.0.0.1:8080/actuator/health

# Database
docker exec vetconnect-prod-postgres pg_isready -U "$POSTGRES_USER" -d vetconnect
```

Expected: every service `healthy`, backend `{"status":"UP"}`, `pg_isready`
accepting connections, `/healthz` returns `ok`.

---

## 10. Smoke testing

Use a synthetic beta account, not real user data.

| # | Check | Expected |
|---|---|---|
| 1 | `https://PUBLIC_HOST` | Landing page over valid TLS, one visible h1 |
| 2 | `http://PUBLIC_HOST` | 301 to HTTPS |
| 3 | Register a synthetic user | Account created, redirected to the dashboard |
| 4 | Logout and login again | Session works; refresh survives a page reload |
| 5 | Anonymous `/profile/me` | Redirect to `/login` |
| 6 | Public veterinarians, pharmacies, livestock catalogs | Lists render; detail page opens |
| 7 | Upload one livestock photo | Upload accepted; image visible after moderation |
| 8 | Provider application + admin approval | Provider pages unlock |
| 9 | Admin dashboard and one moderation action | Allowed for admin, 403 for a normal user |
| 10 | Response headers | HSTS, CSP, nosniff, frame options, no `Server`/stack trace |
| 11 | Mobile viewport | No horizontal overflow on the main pages |
| 12 | Browser console | No unexpected errors |

Rate limits are 10 auth requests/minute/IP at the edge and in the app. Pace
logins; a 429 is expected behaviour, not a defect.

---

## 11. Backup verification

Before go-live, after one manual run:

```bash
sudo -u vetconnect env BACKUP_ENV_FILE=/etc/vetconnect/backup.env \
  /opt/vetconnect/scripts/ops/backup-job.sh
scripts/backup/verify-backup.sh /var/backups/vetconnect/<run>
scripts/backup/status.sh show          # or: cat "$BACKUP_ROOT/.last-backup.env"
```

Required evidence:

- manifest `BACKUP_STATUS=SUCCESS`, checksums verify, `pg_restore --list`
  succeeds, uploads archive lists;
- a restore drill into an isolated database (`scripts/ops/dr-drill.sh`)
  exits 0 with `DRILL_RESULT=PASS` (locally: 35 checks, 0 failures,
  2026-12-19);
- an offsite copy receipt `OFFSITE_STATUS=VERIFIED` if offsite is enabled;
- the timer is enabled (`systemctl list-timers | grep vetconnect`) and one
  scheduled run was observed.

A backup that has never been restored is not a verified backup.

---

## 12. Rollback procedure

Trigger: failed health, 5xx spike, broken auth, a bad migration, or a data
integrity alarm.

1. Declare the incident and stop further deployments.
2. Keep logs and the current database (do not run restore yet):

   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail 500 > /tmp/rollback.log
   ```

3. Database/schema problem:
   - stop the application traffic (`docker compose ... stop proxy backend frontend`);
   - restore the pre-release verified backup into a **new** database/instance
     and verify it (`docs/operations/DISASTER_RECOVERY.md`);
   - only then point the app at it.
4. Application-only problem (schema compatible): redeploy the previous image
   tags by pinning them in a temporary override or retagging, then
   `docker compose up -d`.
5. Verify health and run the section 10 smoke checks.
6. Record the timeline, cause, data loss window and follow-up.

Do not "fix" a checksum, force-push, or restore over the live database.

---

## 13. Incident response

- **Severity:** S1 = site down / data loss / security breach; S2 = major
  feature broken or degraded performance; S3 = minor.
- **On-call:** the beta operator (currently the project owner). Use the same
  channel as monitoring (`ALERT_WEBHOOK_URL`).
- **First 15 minutes:** confirm, declare severity, capture evidence (logs,
  `docker ps`, `df -h`, health output), do not destroy state.
- **Security incident:** rotate `JWT_SIGNING_SECRET`, database and admin
  passwords, revoke sessions (restart with a new signing secret invalidates all
  access tokens; refresh tokens rotate), preserve logs, notify affected users
  as required by law.
- **Data incident:** stop writes, take a fresh backup if the data is still
  readable, restore from the last verified run, verify, then reopen.
- **Communication:** status note to beta users with impact and ETA; no secret
  or personal data in messages.
- **After:** document root cause and preventive actions in `docs/audit/`.

---

## 14. Beta user acceptance test (UAT) plan

Run with synthetic accounts first, then with consenting beta users on the beta
host. Never use real customer data.

Acceptance rule per scenario: **PASS** only if the expected result is
observed, no unexpected console/network error occurs, and no 5xx appears.
A 429 caused by pacing is a retry, not a failure.

| # | Scenario | Steps (short) | Expected result | Acceptance criteria |
|---|---|---|---|---|
| 1 | Register and login | Open `/register`, create an account, logout, login | Account created; dashboard opens; reload keeps the session | Redirect to dashboard; logout returns to login; refresh works |
| 2 | Find a veterinarian | `/veterinarians`, search by name, open detail | Approved veterinarian visible with contact details | List and detail render; pending/rejected profiles are absent |
| 3 | Find a pharmacy | `/pharmacies`, open a branch | Approved branch visible | List and detail render; no overflow |
| 4 | View livestock listings | `/livestock`, open a listing | Approved listing visible with photos | Detail shows photos and price; non-approved hidden |
| 5 | Create a livestock listing | Dashboard → my livestock → create with one photo | Listing saved as pending | Appears in the owner list; not public before approval |
| 6 | Submit provider application | `/profile/provider-application` | Application saved with pending status | Status visible after reload |
| 7 | Admin reviews application | Admin → provider applications → approve/reject with reason | Decision recorded | Applicant sees the new status and reason |
| 8 | Moderation | Admin approves the listing from #5 | Listing becomes public | Public detail opens; audit log records the action |
| 9 | Logout | Account menu → logout | Session ended | Protected page redirects to login; refresh token rejected |
| 10 | Mobile use | 390×844 device, repeat #1, #2, #4 | Usable layout | No horizontal overflow; navigation menu works; inputs labelled |

Exit criteria for the beta: scenarios 1–10 pass for at least two people (one
admin, one normal user), no S1/S2 incident in a 48-hour soak, one verified
backup + restore drill, and one alert delivered to the real alert channel.

---

## 15. Go-live checklist

- [ ] Server, DNS, TLS and secrets exist and are verified
- [ ] `.env.production` validated with `docker compose config -q`
- [ ] Release commit and image IDs recorded and tagged
- [ ] Verified backup taken immediately before deployment
- [ ] Stack healthy, smoke tests passed
- [ ] Backup timer enabled and a scheduled run observed
- [ ] Monitor timer enabled and a test alert delivered
- [ ] Admin account created, bootstrap disabled again
- [ ] Beta user list and UAT consent prepared
- [ ] Rollback image tags and pre-release backup identified
