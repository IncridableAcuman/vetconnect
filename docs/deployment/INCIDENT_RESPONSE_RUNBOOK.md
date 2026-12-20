# VetConnect — Incident Response Runbook

## 1. Severity Levels

| Severity | Definition | Response Target |
|---|---|---|
| **SEV-1 (Critical)** | Complete outage, DB unreachable, data corruption, or active security breach | Immediate (< 15 min) |
| **SEV-2 (High)** | Elevated 5xx rate, backup failure, disk > 95%, or degraded auth/uploads | < 1 hour |
| **SEV-3 (Medium)** | Disk > 85%, container restart, or auth failure spike (brute-force attempt) | < 4 hours |

## 2. Triage & Diagnostics

```bash
# Container status and healthchecks
docker compose -f docker-compose.prod.yml ps

# Recent logs (JSON structured, correlationId enabled)
docker compose -f docker-compose.prod.yml logs --tail=100 backend
docker compose -f docker-compose.prod.yml logs --tail=100 proxy
docker compose -f docker-compose.prod.yml logs --tail=100 postgres

# Host health & backup status
bash scripts/ops/check-health.sh
cat /var/backups/vetconnect/.last-backup.env
```

## 3. Common Incident Playbooks

### A. Backend Unhealthy / 5xx Spike
1. Check `docker compose -f docker-compose.prod.yml logs --tail=200 backend` for DB connection errors or OOM.
2. Verify PostgreSQL is healthy (`docker exec vetconnect-prod-postgres pg_isready`).
3. If OOM or deadlock occurred, restart backend: `docker compose -f docker-compose.prod.yml restart backend`.
4. If caused by a bad deployment, follow **Rollback Procedure** in `PRODUCTION_DEPLOYMENT_RUNBOOK.md`.

### B. Database Down or Disk Full
1. Check disk usage: `df -h`.
2. If disk > 95%, prune old Docker build cache (`docker builder prune -f`) or expired logs — **never** delete `postgres_data` or `livestock_photos`.
3. If PostgreSQL volume is corrupted, declare SEV-1 and restore from the latest verified backup (`BACKUP_AND_RESTORE_RUNBOOK.md`).

### C. Security Incident / Brute-Force / Token Leak
1. **Brute-force / 429 spike:** Inspect `proxy` access logs for source IPs; block offending IPs at UFW/Nginx if needed.
2. **Suspected `JWT_SIGNING_SECRET` compromise:** Rotate `JWT_SIGNING_SECRET` in `/etc/vetconnect/.env.production` and recreate `backend` (immediately invalidates all active access tokens); revoke refresh tokens in DB if required.
3. **Admin account compromise:** Block account via Admin API/DB and audit `moderation_actions` table.

### D. Backup Failure (`BackupFailed` / `BackupOlderThanRPO`)
1. Inspect `/var/log/vetconnect/backup.log` and `.last-backup.env`.
2. Check free disk space (`MIN_FREE_DISK_MB=1024`) and PostgreSQL connectivity.
3. Fix root cause and re-run `sudo bash scripts/ops/backup-job.sh` immediately.

## 4. Post-Incident Actions

- Preserve container logs and correlation IDs for root-cause analysis.
- Record timeline, root cause, and preventive action in an incident postmortem.
