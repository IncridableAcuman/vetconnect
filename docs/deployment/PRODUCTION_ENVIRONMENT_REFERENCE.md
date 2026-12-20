# VetConnect — Production Environment Reference

> **Security rule:** Never commit real `.env` files, passwords, JWT signing keys, S3 keys, or TLS private keys to git. Store `/etc/vetconnect/.env.production`, `/etc/vetconnect/backup.env`, and `/etc/vetconnect/monitor.env` with mode `600`.

## 1. Required Production Variables (`docker-compose.prod.yml`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `POSTGRES_DB` | No | `vetconnect` | PostgreSQL database name |
| `POSTGRES_USER` | **Yes** (`:?`) | — | PostgreSQL application username |
| `POSTGRES_PASSWORD` | **Yes** (`:?`) | — | Strong PostgreSQL password |
| `PUBLIC_ORIGIN` | **Yes** (`:?`) | — | Exact HTTPS origin for CORS/CSRF (e.g. `https://beta.vetconnect.uz`) |
| `PUBLIC_HOST` | **Yes** (`:?`) | — | Domain name for Nginx `server_name` |
| `TLS_CERT_DIR` | **Yes** (`:?`) | — | Host directory with `fullchain.pem` and `privkey.pem` |
| `JWT_SIGNING_SECRET` | **Yes** (`:?`) | — | Random secret (>= 32 chars) for HS256 JWT signing |

## 2. Backend Runtime & Tuning Variables (`application-prod.yml`)

| Variable | Default in Prod | Description |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | `prod` | Fail-closed default; must remain `prod` |
| `DB_POOL_MAX_SIZE` | `20` | HikariCP maximum pool size |
| `DB_POOL_MIN_IDLE` | `5` | HikariCP minimum idle connections |
| `DB_CONNECTION_TIMEOUT_MS` | `5000` | HikariCP connection wait timeout (ms) |
| `DB_POOL_IDLE_TIMEOUT_MS` | `600000` | HikariCP idle timeout (ms) |
| `DB_POOL_MAX_LIFETIME_MS` | `1800000` | HikariCP max connection lifetime (ms) |
| `DB_POOL_KEEPALIVE_MS` | `300000` | HikariCP keepalive interval (ms) |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=70.0` | JVM heap limit inside 1024m container |
| `JWT_ISSUER` | `vetconnect` | JWT `iss` claim |
| `JWT_ACCESS_TOKEN_TTL` | `PT15M` | Access token lifetime |
| `JWT_REFRESH_TOKEN_TTL` | `P7D` | Refresh token sliding lifetime |
| `REFRESH_COOKIE_SECURE` | `true` | Hardcoded `true` in `application-prod.yml` |
| `REFRESH_COOKIE_SAME_SITE` | `Lax` | Refresh cookie `SameSite` attribute |
| `RATE_LIMIT_TRUSTED_PROXY` | `true` | Set `true` in `docker-compose.prod.yml` behind Nginx |
| `LIVESTOCK_CLEANUP_ENABLED` | `true` | Enables orphan photo cleanup job |

## 3. Container Resource Limits (`docker-compose.prod.yml`)

| Service | `mem_limit` Env | Default | `cpus` Env | Default |
|---|---|---|---|---|
| `postgres` | `POSTGRES_MEM_LIMIT` | `512m` | `POSTGRES_CPUS` | `1.0` |
| `backend` | `BACKEND_MEM_LIMIT` | `1024m` | `BACKEND_CPUS` | `1.5` |
| `frontend` | `FRONTEND_MEM_LIMIT` | `128m` | `FRONTEND_CPUS` | `0.5` |
| `proxy` | `PROXY_MEM_LIMIT` | `128m` | `PROXY_CPUS` | `0.5` |

## 4. Admin Bootstrap (One-Time Provisioning Only)

| Variable | Default | Notes |
|---|---|---|
| `ADMIN_BOOTSTRAP_ENABLED` | `false` | Enable only for first boot, then set `false` |
| `ADMIN_BOOTSTRAP_PHONE_NUMBER` | `""` | Initial admin phone (`+998...`) |
| `ADMIN_BOOTSTRAP_PASSWORD` | `""` | Initial strong password; clear after first boot |
| `ADMIN_BOOTSTRAP_FIRST_NAME` | `""` | Admin first name |
| `ADMIN_BOOTSTRAP_LAST_NAME` | `""` | Admin last name |
| `ADMIN_BOOTSTRAP_EMAIL` | `""` | Admin email |

## 5. Backup & Monitoring Variables (`/etc/vetconnect/backup.env`, `monitor.env`)

- **Backup:** `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSFILE`, `UPLOADS_DIR`, `BACKUP_ROOT`, `RETENTION_DAYS=7`, `MIN_VERIFIED_BACKUPS=7`, `ENCRYPTION_MODE` (`gpg` or `age`, `none` is rejected for offsite), `OFFSITE_ENABLED`.
- **Monitoring:** `BACKEND_HEALTH_URL`, `ALERT_WEBHOOK_URL`, `DISK_WARN_PERCENT=85`, `DISK_CRIT_PERCENT=95`, `RPO_HOURS=24`.

## 6. Password Reset Delivery

| Variable | Default | Description |
|---|---|---|
| `VETCONNECT_SECURITY_PASSWORD_RESET_DELIVERY` | `none` | `none` discards the link; `file` is a non-production outbox only |
| `VETCONNECT_SECURITY_PASSWORD_RESET_DEV_OUTBOX` | `${java.io.tmpdir}/vetconnect-password-reset-outbox` | `file` delivery directory (non-production) |
| `VETCONNECT_SECURITY_PASSWORD_RESET_FRONTEND_BASE_URL` | `http://localhost:5173` | Reset link frontend base |
| `VETCONNECT_SECURITY_PASSWORD_RESET_TOKEN_TTL` | `PT30M` | Single-use token lifetime |

`delivery=file` is rejected in the `prod` profile (no bean is created, so the
context fails closed). Production email delivery requires a new
`PasswordResetDelivery` bean with a real email provider; no provider
credential is configured in this repository. Never log the raw token or the
account email.
