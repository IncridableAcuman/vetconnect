# VetConnect — Production Deployment Runbook (Private Beta)

> **Status:** Ready for operator execution on a provisioned host. No production server, domain, TLS certificate, or live credentials exist in this repository.

## 1. Architecture Overview

- **Reverse Proxy (`vetconnect-prod-proxy`):** `nginx:alpine` (`nginx/1.31.11`), ports `80`/`443`, TLSv1.2/TLSv1.3 termination, HSTS, CSP, edge rate limiting.
- **Frontend (`vetconnect-prod-frontend`):** `nginx:alpine` serving Vite React SPA, internal port `80` (`expose` only).
- **Backend (`vetconnect-prod-backend`):** Spring Boot 4.2.0 (`eclipse-temurin:21-jre-alpine`, non-root user `vetconnect`), `SPRING_PROFILES_ACTIVE=prod`, internal port `8080` (`expose` only).
- **Database (`vetconnect-prod-postgres`):** `postgres:16-alpine`, persistent volume `postgres_data`, internal port `5432` (`expose` only).
- **Uploads:** Persistent volume `livestock_photos` mounted at `/var/lib/vetconnect/livestock-photos`.

## 2. Server Preparation

Recommended minimum VPS for Private Beta (up to 50 concurrent users):
- **OS:** Ubuntu 24.04 LTS (x86_64)
- **Compute:** 2 vCPU, 4 GB RAM, 40 GB SSD
- **Firewall (UFW):** Allow only `22/tcp` (SSH), `80/tcp` (HTTP redirect), `443/tcp` (HTTPS). Block `5432` and `8080` externally.

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## 3. Docker Installation

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
docker --version
docker compose version
```

## 4. Environment Setup & Secret Provisioning

1. Clone the repository at the release tag/commit into `/opt/vetconnect`.
2. Create protected config directories:

```bash
sudo install -d -m 700 /etc/vetconnect
sudo install -d -m 750 /var/backups/vetconnect
```

3. Create `/etc/vetconnect/.env.production` (mode `600`) using `PRODUCTION_ENVIRONMENT_REFERENCE.md`. Generate strong secrets:

```bash
openssl rand -base64 48   # For JWT_SIGNING_SECRET (>= 32 chars)
openssl rand -base64 24   # For POSTGRES_PASSWORD
```

4. Provision TLS certificates into `${TLS_CERT_DIR}` (default `/etc/vetconnect/tls`, mode `700`):
   - `fullchain.pem` (mode `644`)
   - `privkey.pem` (mode `600`)

## 5. Database Initialization & Application Deployment

1. Validate Compose configuration before starting:

```bash
cd /opt/vetconnect
docker compose --env-file /etc/vetconnect/.env.production -f docker-compose.prod.yml config -q
```

2. Build and start the stack:

```bash
docker compose --env-file /etc/vetconnect/.env.production -f docker-compose.prod.yml up -d --build
```

3. PostgreSQL starts first (`service_healthy`), then `backend` runs Liquibase migrations (`001`–`013`) automatically on startup before becoming healthy, followed by `frontend` and `proxy`.

4. If provisioning the first `ADMIN` user via bootstrap:
   - Set `ADMIN_BOOTSTRAP_ENABLED=true` and `ADMIN_BOOTSTRAP_*` in `/etc/vetconnect/.env.production` for the initial boot.
   - Verify admin login works, then **immediately** set `ADMIN_BOOTSTRAP_ENABLED=false`, clear `ADMIN_BOOTSTRAP_PASSWORD`, and recreate `backend`:
     `docker compose --env-file /etc/vetconnect/.env.production -f docker-compose.prod.yml up -d backend`

## 6. Health Verification

```bash
docker compose -f docker-compose.prod.yml ps
curl -fsS https://<PUBLIC_HOST>/healthz
curl -fsS https://<PUBLIC_HOST>/api/v1/health
docker exec vetconnect-prod-backend wget -qO- http://127.0.0.1:8080/actuator/health
```

Expected: all 4 containers `healthy`, `/healthz` returns `ok`, `/actuator/health` returns `{"status":"UP"}`.

## 7. Backup Scheduling & Monitoring Verification

1. Configure `/etc/vetconnect/backup.env` and `/etc/vetconnect/monitor.env` (mode `600`).
2. Install systemd timers:

```bash
sudo bash scripts/ops/install-schedulers.sh
systemctl list-timers 'vetconnect-*'
```

3. Trigger an initial manual backup and verify:

```bash
sudo bash scripts/ops/backup-job.sh
sudo bash scripts/ops/check-health.sh
```

## 8. Rollback Procedure

If a release causes regressions or failed migrations:

1. Take a pre-rollback snapshot if DB is reachable: `sudo bash scripts/ops/backup-job.sh`.
2. Check out the previous known-good git tag/commit.
3. If a Liquibase migration must be reverted, restore from the pre-upgrade verified backup into a clean DB or run targeted Liquibase rollback on a verified snapshot (never run destructive `down` on unbacked-up data).
4. Rebuild and restart:

```bash
docker compose --env-file /etc/vetconnect/.env.production -f docker-compose.prod.yml up -d --build
```

5. Re-run §6 Health Verification.
