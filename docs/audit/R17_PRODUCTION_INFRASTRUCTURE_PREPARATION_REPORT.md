# VetConnect — R17 Production VPS & Infrastructure Preparation

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `5fa30cb09178123b953dd9bfb8026db849df3fc9`
- **Yakuniy qaror:** **NOT READY** (live staging/production deployment)
- **Repository-side preparation:** **PASS WITH LIMITATIONS**

> Infratuzilma artefaktlari lokal ravishda to‘liq validatsiya qilindi: 4/4
> container healthy, nginx routing, HTTPS sintaksisi, migration holati va
> backup testlari PASS. Ammo real server, domen, TLS sertifikat, SSH access,
> deployment ruxsati va offsite/alert credential’lari mavjud emas. Shuning
> uchun haqiqiy staging yoki production deploy **NOT READY**; production-ready
> deb e’lon qilinmaydi.

---

## 1. Executive Summary

- R9–R16 hisobotlari va mavjud deployment/monitoring/backup hujjatlari ko‘rib
  chiqildi; mavjud yechimlar qayta yaratilmadi.
- Repozitoriyada production Compose, staging overlay, TLS proxy, monitoring
  stack, backup/restore skriptlari va runbooklar mavjud.
- Lokal integratston smoke (izolyatsiyalangan `vetconnect-r17` project):
  **postgres, backend, frontend, proxy 4/4 healthy**.
- Proxy orqali **HTTP→HTTPS 301**, `/healthz`, frontend HTML,
  `/api/v1/health` va public catalog API routing **PASS**.
- `nginx -t` (rendered template, TLS bilan) **PASS**.
- Liquibase holati: **20 changeset, 0 failed, 0 duplicate, lock released**.
- Backup/ops suite: **161/161 PASS**.
- Compose prod, staging, E2E va monitoring konfiguratsiyalari dummy env bilan
  **PASS**; majburiy variable bo‘lmasa Compose fail-closed.
- Kamchiliklar: VPS/domain/TLS/SSH/secretlar yo‘q; `.env.production` avval
  `.gitignore`’da emas edi (tuzatildi); monitoring Compose’da resource limit va
  log rotation yo‘q; app Compose’da `read_only`, `cap_drop` va
  `no-new-privileges` yo‘q.
- Docker security talablari zaiflashtirilmadi; hech qanday production deploy,
  registry push, commit yoki push bajarilmadi.

---

## 2. Existing Infrastructure Audit

Preflight holati:

- Branch `main`, HEAD `5fa30cb`, upstream `origin/main`.
- Working tree’da R10.1–R17 ishlari uncommitted; boshqa agentlarning ishlari
  saqlab qolindi.
- `git reset --hard`, `git clean`, `git stash` ishlatilmadi.
- `.env` va real secretlar o‘qilmadi.

O‘qilgan hisobot va hujjatlar: R9, R10, R10.1, R11, R12, R13, R14, R15, R16;
`PRODUCTION_DEPLOYMENT_RUNBOOK.md`, `STAGING_DEPLOYMENT_RUNBOOK.md`,
`STAGING_INFRASTRUCTURE_REQUIREMENTS.md`,
`PRIVATE_BETA_DEPLOYMENT_RUNBOOK.md`, `PRODUCTION_ENVIRONMENT_REFERENCE.md`,
`RELEASE_PROCESS.md`, `MONITORING_AND_ALERTING.md`,
`BACKUP_AND_RESTORE.md`, `DISASTER_RECOVERY.md`,
`INCIDENT_RESPONSE_RUNBOOK.md`.

Mavjud artefaktlar:

| Komponent | Fayl | Holat |
|---|---|---|
| Production stack | `docker-compose.prod.yml` | Mavjud |
| Staging overlay | `docker-compose.staging.yml` | Mavjud |
| Dev stack | `docker-compose.yml` | Mavjud (dev portlari ochiq, production uchun emas) |
| E2E overlay | `docker-compose.e2e.yml` | Mavjud |
| Monitoring | `infrastructure/monitoring/docker-compose.monitoring.yml` | Mavjud |
| Reverse proxy | `infrastructure/docker/nginx.prod.conf.template` | Mavjud |
| Backend / frontend / postgres image’lar | Dockerfile’lar | Mavjud, digest-pinned |
| Backup/restore | `scripts/backup/*` | Mavjud |
| Ops/monitoring | `scripts/ops/*` | Mavjud |
| Deployment reja | `scripts/deploy/preflight.sh`, `healthcheck.sh`, `verify-migration.sh` | **R17’da qo‘shildi** |
| Runbooklar | `docs/deployment/*`, `docs/operations/*` | Mavjud |

### 2.1 Topilgan kamchiliklar

| Kamchilik | Dalil | R17 amali |
|---|---|---|
| `.env.production` / `.env.staging` `.gitignore`’da emas edi | `.gitignore` faqat `.env`, `.env.local`, `.env.*.local` ni ushlagan | Patternlar qo‘shildi |
| Deployment preflight/health/migration skriptlari yo‘q edi | `scripts/` ichida faqat backup/ops skriptlari bor edi | 3 ta read-only skript qo‘shildi |
| Monitoring stack’da resource limit / log rotation yo‘q | `docker-compose.monitoring.yml` | Hisobotda qayd etildi, o‘zgartirilmadi |
| App stack’da `read_only`, `cap_drop`, `no-new-privileges` yo‘q | `docker-compose.prod.yml` | Hisobotda qayd etildi, security zaiflashtirilmadi |
| VPS, domen, TLS, SSH, secretlar yo‘q | Bu muhitda tegishli resurslar mavjud emas | Operator talablari hujjatlashtirildi |

---

## 3. VPS Requirements

### 3.1 Minimal staging VPS

| Resurs | Minimal | Izoh |
|---|---|---|
| OS | Ubuntu Server 24.04 LTS (22.04 ham mumkin), x86_64 | Docker va UFW uchun |
| CPU | **2 vCPU** | Runtime uchun yetarli; hostda image build qilinsa 4 vCPU |
| RAM | **4 GB** | Stack limitlari: backend 1 GB, postgres 512 MB, frontend 128 MB, proxy 128 MB |
| Swap | 2 GB | Build/OOM xavfini kamaytiradi |
| Disk | **60 GB SSD** (80 GB tavsiya) | Image’lar ~1.2 GB + DB + uploads + 7 kun backup |
| Trafik | **1 TB/oy** | Kichik beta API trafigi uchun yetarli |
| IPv4 | Statik | DNS A record uchun |
| IPv6 | Ixtiyoriy | AAAA faqat real IPv6 bo‘lsa |
| Docker | Engine 24+ va Compose v2 plugin | Repo talabi |
| SSH | Faqat key authentication, non-root deploy user | Parol login o‘chirilgan |

Minimal staging faqat **oldindan build qilingan image’lar** bilan ishlatilishi
kerak. Hostda Gradle/Vite build qilinsa 8 GB RAM tavsiya etiladi.

### 3.2 Production uchun tavsiya etiladigan VPS

| Resurs | Tavsiya | Izoh |
|---|---|---|
| OS | Ubuntu Server 24.04 LTS | Uzoq muddatli LTS |
| CPU | **4 vCPU** (50 concurrent beta user) | JVM, PostgreSQL, 2 nginx, monitoring |
| RAM | **8 GB** | Runtime ~2 GB + OS/Docker + build/monitoring headroom |
| Swap | 2 GB | Favqulodda zaxira |
| Disk | **100 GB NVMe SSD** + alohida backup joyi | DB o‘sishi, uploads, 7 kun backup |
| Trafik | **2–4 TB/oy** | Statik frontend + API JSON; katta fayl uploadlar hisobga olingan |
| IPv4 | Statik | Majburiy |
| IPv6 | Ixtiyoriy | Konfiguratsiya bo‘lsa |
| Backup | Local + offsite (S3-compatible) | RPO 24h hozirgi siyosat |

Kattaroq yuklamada (50+ concurrent yoki monitoring bilan) 8 vCPU / 16 GB ga
ko‘tarish mumkin; bu benchmark emas, stack hajmi va limitlar asosidagi tavsiya.

### 3.3 Server baseline

- SSH key authentication, `PermitRootLogin no`, `PasswordAuthentication no`.
- Non-root `deploy` user, Docker group a’zosi; `sudo` faqat systemd/ops uchun.
- UFW: inbound 22 faqat operator IP/VPN, 80/443 internetdan, qolgani deny;
  outbound allow.
- Fail2ban yoki `sshguard` SSH himoyasi uchun.
- `unattended-upgrades` yoqilgan; reboot talabi monitoring qilinadi.
- Timezone UTC, `systemd-timesyncd`/chrony bilan NTP.
- Docker daemon log rotation (`/etc/docker/daemon.json`) va Compose
  `json-file` `max-size: 10m`, `max-file: 3` (app stack’da mavjud).
- Disk/RAM/container monitoring (mavjud Prometheus + node-exporter yoki
  `scripts/ops/check-health.sh`).
- Server resource limits Compose’da mavjud (app stack); monitoring stack’da
  hali yo‘q.

---

## 4. Network & DNS Architecture

```text
Internet
  |
  v
DNS (A/AAAA)  app.example.com, staging.example.com
  |
  v
HTTPS reverse proxy (nginx, host 80/443 -> container 8080/8443)
  |                         |
  v                         v
Frontend (nginx:8080)     Backend API (Spring Boot:8080)
                             |
                             v
                       PostgreSQL:5432 (internal only)
```

Placeholder ishlatilgan: haqiqiy domen mavjud deb hisoblanmaydi.

| Tekshiruv | Natija | Izoh |
|---|---|---|
| Domain strategiyasi | PASS (rejalashtirilgan) | `app.<domain>` production, `staging.<domain>` staging |
| DNS A record | NOT VERIFIED | Haqiqiy domen/IP berilmagan |
| AAAA record | NOT VERIFIED | Faqat real IPv6 bo‘lsa |
| TTL | PASS (tavsiya) | Tayyorlovda 300 s, go-live’dan keyin oshirish |
| HTTP → HTTPS | **PASS (lokal)** | 301 `https://$host$request_uri` |
| TLS olish/yangilash | NOT VERIFIED | ACME client va renewal hook operator zimmasida |
| Backend portini tashqariga ochmaslik | **PASS** | `expose` faqat; host port yo‘q |
| PostgreSQL portini tashqariga ochmaslik | **PASS** | `ports` yo‘q |
| Frontend portini tashqariga ochmaslik | **PASS** | `expose` faqat |
| Reverse proxy API routing | **PASS (lokal)** | `/api/v1/health` va catalog JSON qaytardi |
| CORS | PASS | `CORS_ALLOWED_ORIGINS=${PUBLIC_ORIGIN}` |
| Trusted proxy | PASS | `RATE_LIMIT_TRUSTED_PROXY=true` faqat proxy orqasida |
| CSP/HSTS/security headers | PASS | Nginx template’da mavjud |

Talablar: CAA record (agar sertifikat provideri ishlatilsa), TLS 1.2/1.3,
certificate fullchain + private key, `PUBLIC_HOST` va `PUBLIC_ORIGIN` DNS nomiga
aynan mos bo‘lishi.

---

## 5. Docker Security

| Tekshiruv | Natija | Dalil / izoh |
|---|---|---|
| Image digest pinning | **PASS** | 4 Dockerfile’da barcha `FROM ...@sha256:`; Trivy scanner digest-pinned; monitoring image’lari digest-pinned |
| Non-root container | **PASS** | backend `vetconnect`, frontend/proxy `nginx`, postgres `postgres` |
| Read-only filesystem | **FAIL** | Compose’da `read_only` yo‘q |
| Linux capabilities | **FAIL** | `cap_drop` yo‘q (default caps qoladi) |
| `no-new-privileges` | **FAIL** | `security_opt` yo‘q |
| CPU / memory limits | **PASS** | postgres 1.0/512m, backend 1.5/1024m, frontend 0.5/128m, proxy 0.5/128m (env bilan boshqariladi) |
| Healthchecks | **PASS** | 4/4 service (lokal smoke’da healthy) |
| Restart policies | **PASS** | `unless-stopped` |
| Log rotation | **PASS (app)** / **FAIL (monitoring)** | App stack `json-file 10m x3`; monitoring stack’da yo‘q |
| Network isolation | **PASS** | Faqat proxy 80/443 publish; DB/backend/frontend internal |
| PostgreSQL persistence | **PASS** | `postgres_data` named volume |
| Uploads persistence | **PASS** | `livestock_photos` named volume |
| Secret handling | **PASS (yaxshilandi)** | Env-file tashqarida; `.env.production`/`.env.staging` endi ignore qilinadi; real secret repoda yo‘q |
| Trivy image gate | **PASS** | CRITICAL/HIGH fail-closed; R15’da 4/4 image 0/0/0/0 |
| Trivy config gate | **PASS** | CRITICAL/HIGH fail-closed; R15’da 0 CRITICAL/HIGH |

Tavsiya: keyingi bosqichda `security_opt: ["no-new-privileges:true"]`,
`cap_drop: [ALL]` (kerak bo‘lsa faqat zarur capability qaytarish),
`read_only: true` + `tmpfs` va `pids_limit` qo‘shib, lokal smoke bilan
tekshirish. R17’da bu o‘zgarishlar xavfsizlikni buzmaslik uchun kiritilmadi.

---

## 6. Secrets Management

Barcha nomlar `PRODUCTION_ENVIRONMENT_REFERENCE.md`,
`PRIVATE_BETA_DEPLOYMENT_RUNBOOK.md`, `MONITORING_AND_ALERTING.md` va
`BACKUP_AND_RESTORE.md` bilan solishtirildi. **Hech qanday qiymat
ko‘rsatilmagan.**

| Kategoriya | Variable nomlari | Joy |
|---|---|---|
| Database | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | `/etc/vetconnect/.env.production` (600) |
| JWT / cookie | `JWT_SIGNING_SECRET`, `JWT_ISSUER`, `JWT_ACCESS_TOKEN_TTL`, `JWT_REFRESH_TOKEN_TTL`, `REFRESH_COOKIE_*` | `.env.production` |
| CORS / origin | `PUBLIC_ORIGIN`, `PUBLIC_HOST`, `CORS_ALLOWED_ORIGINS` | `.env.production` |
| App profile | `SPRING_PROFILES_ACTIVE=prod` (Compose’da hard-coded) | `.env.production` |
| Frontend | `VITE_API_BASE_URL=/api/v1`, `VITE_APP_NAME` | Build arg |
| TLS | `TLS_CERT_DIR`, `fullchain.pem`, `privkey.pem` | `/etc/vetconnect/tls*` |
| Admin bootstrap | `ADMIN_BOOTSTRAP_*` (bir martalik) | `.env.production`, keyin o‘chiriladi |
| Backup | `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSFILE`, `UPLOADS_DIR`, `BACKUP_ROOT`, `RETENTION_DAYS`, `MIN_VERIFIED_BACKUPS`, `OFFSITE_*`, `ENCRYPTION_*`, `ALERT_WEBHOOK_URL` | `/etc/vetconnect/backup.env` (600) |
| Monitoring | `BACKEND_HEALTH_URL`, `NGINX_HEALTH_URL`, `DISK_PATHS`, `MONITOR_CONTAINERS`, `ALERT_WEBHOOK_URL`, `POSTGRES_EXPORTER_DSN`, `ALERT_WEBHOOK_FILE`, `TEXTFILE_DIR` | `/etc/vetconnect/monitor.env`, `monitoring.env` (600) |

Tekshiruvlar:

| Tekshiruv | Natija |
|---|---|
| Real secret repoda yo‘q | **PASS** — `.env.example` va monitoring example faqat placeholder |
| `.env` git’da ignored | **PASS** |
| `.env.production` / `.env.staging` ignored | **PASS (R17’da tuzatildi)** |
| `.env.example` placeholder | **PASS** |
| Secretlar avtomatik generatsiya qilinmadi | **PASS** |
| Mavjud `.env` o‘zgartirilmadi | **PASS** |
| Terminal/hisobotda secret chiqarilmadi | **PASS** |

---

## 7. Deployment Automation

| Element | Holat | Dalil |
|---|---|---|
| Production preflight script | **PASS (yangi)** | `scripts/deploy/preflight.sh` — env-file permission, Compose validity, TLS files, disk, tracked env |
| Deployment validation | **PASS (yangi)** | Compose `config -q` prod/staging; required variable fail-closed |
| Healthcheck script | **PASS (yangi)** | `scripts/deploy/healthcheck.sh` — 4 container health, actuator, PG, proxy, public HTTPS |
| Migration verification | **PASS (yangi)** | `scripts/deploy/verify-migration.sh` — changesets, failed, duplicates, lock |
| Rollback runbook | **PASS (mavjud)** | `PRODUCTION_DEPLOYMENT_RUNBOOK.md §8`, `RELEASE_PROCESS.md §7` |
| Backup-before-deploy | **PASS (mavjud)** | `RELEASE_PROCESS.md §6` — backup verify qilinmasa release bloklanadi |
| Haqiqiy serverda bajarilishi | **NOT VERIFIED** | Server/SSH yo‘q |

Skriptlar read-only: hech qanday deploy, DB yozish, fayl o‘zgartirish yoki
secret chiqarish yo‘q. Lokal tekshiruv:

- `preflight.sh` — dummy env + test TLS bilan PASS; 644 env → FAIL;
  yo‘q TLS dir → FAIL; staging overlay → PASS.
- `healthcheck.sh` — lokal stack’da barcha checklar PASS.
- `verify-migration.sh` — 20 changeset, 0 failed, 0 duplicate, lock released.

---

## 8. Staging Readiness

| Talab | Holat | Dalil |
|---|---|---|
| Alohida database | **PASS (konfiguratsiya)** | `POSTGRES_DB=vetconnect_staging` runbook’da; Compose parametrlaydi |
| Alohida environment variables | **PASS (hujjat)** | `/etc/vetconnect/staging.env`, qiymatlar berilmagan |
| Alohida Docker volumes | **PASS** | Project `vetconnect-staging` → alohida volume’lar |
| Alohida domain/subdomain | **NOT VERIFIED** | `staging.<domain>` rejalashtirilgan, DNS yo‘q |
| Alohida backup | **PASS (hujjat)** / **NOT VERIFIED (amalda)** | `/var/backups/vetconnect-staging`, prefix hujjatlashtirilgan |
| Production ma’lumotlaridan izolyatsiya | **PASS (siyosat)** | Production data staging’ga ko‘chirilmaydi |
| Test ma’lumotlari va accountlar | **NOT VERIFIED** | Yaratilmagan |
| Server va SSH | **NOT VERIFIED** | Mavjud emas |
| TLS | **NOT VERIFIED** | Mavjud emas |
| Deployment ruxsati | **YO‘Q** | Foydalanuvchi aniq ruxsat bermagan |

Staging overlay faqat nomlarni ajratadi; xavfsizlik sozlamalari production
bilan bir xil (`SPRING_PROFILES_ACTIVE=prod`). Staging zaiflashtirilmaydi.

---

## 9. Monitoring & Backup

### 9.1 Monitoring

| Check | Holat | Dalil |
|---|---|---|
| Application health | **PASS (config)** | `check-health.sh`, blackbox exporter, actuator |
| PostgreSQL health | **PASS (config)** | `pg_isready`, postgres-exporter |
| CPU/RAM | **PASS (config)** | node-exporter + `collect-metrics.sh` |
| Disk usage | **PASS (config)** | `check-health.sh` `DISK_PATHS` |
| Container availability | **PASS (config)** | `MONITOR_CONTAINERS` |
| HTTP error rate | **PASS (config)** | nginx access-log sampling (`NGINX_ACCESS_LOG` bersa) |
| Backup job status | **PASS (config)** | textfile metrics + `BackupFailed` / `BackupOlderThanRPO` alerts |
| Prometheus/Alertmanager config | **PASS** | R12’da `promtool` 15 rules, `amtool` valid |
| Live alert receiver | **NOT VERIFIED** | `ALERT_WEBHOOK_URL` real qiymati yo‘q |
| Monitoring resource limits / log rotation | **FAIL** | Compose’da yo‘q |

### 9.2 Backup

| Check | Holat | Dalil |
|---|---|---|
| PostgreSQL backup | **PASS** | `backup-postgres.sh` |
| Uploads backup | **PASS** | `backup-uploads.sh` |
| Offsite storage | **NOT VERIFIED** | S3/rclone credential yo‘q |
| Encryption | **PASS (config)** | `gpg`/`age`; offsite uchun `none` rad etiladi |
| Retention | **PASS (config)** | `RETENTION_DAYS`, `MIN_VERIFIED_BACKUPS` |
| Restore verification | **PASS** | `verify-backup.sh`, `restore-drill.sh`; R12’da 35/35 DR checks |
| Backup failure alert | **PASS (config)** / **NOT VERIFIED (live)** | Alert rules bor, receiver yo‘q |
| Backup/ops test suite | **PASS** | R17’da **161/161** (0 failed) |

---

## 10. Validation Results

| # | Tekshiruv | Natija | Dalil |
|---:|---|---|---|
| 1 | Compose production | **PASS** | Dummy env bilan `config -q` |
| 2 | Compose staging overlay | **PASS** | Dummy env bilan `config -q` |
| 3 | Compose E2E overlay | **PASS** | R15’da `config -q` |
| 4 | Compose monitoring | **PASS** | Dummy `ALERT_WEBHOOK_FILE`, `TEXTFILE_DIR`, `POSTGRES_EXPORTER_DSN` |
| 5 | Majburiy variable fail-closed | **PASS** | Bo‘sh env → exit 1, `POSTGRES_USER is required` (qiymat ko‘rsatilmagan) |
| 6 | Docker image build | **PASS 4/4** | Integratsion stack build: backend, frontend, proxy, postgres |
| 7 | Container healthchecks | **PASS 4/4** | postgres/backend/frontend/proxy `running/healthy` |
| 8 | Nginx routing | **PASS** | `/` → frontend HTML; `/api/v1/health` → `{"status":"UP"}`; catalog → JSON |
| 9 | HTTPS konfiguratsiya sintaksisi | **PASS** | `nginx -t` rendered template + TLS |
| 10 | HTTP → HTTPS redirect | **PASS** | `301 https://127.0.0.1/` |
| 11 | Environment validation | **PASS** | `preflight.sh` ijobiy va negativ testlari |
| 12 | Backup/restore regression | **PASS** | `scripts/ops/tests/run-tests.sh` → 161/161 |
| 13 | Migration verification | **PASS** | 20 changeset, 0 failed, 0 duplicate, lock released |
| 14 | `git diff --check` | **PASS** | exit 0 |
| 15 | Real DNS / TLS | **NOT VERIFIED** | Domen va sertifikat yo‘q |
| 16 | Real server deployment | **NOT VERIFIED** | Server, SSH, ruxsat yo‘q |

Lokal stack izolyatsiyalangan project’da ishlatildi va `down -v` bilan
tozalandi; production yoki developer ma’lumotlariga tegilmadi.

---

## 11. Remaining Blockers

1. **VPS yo‘q** — server sotib olinmagan va ulanmagan.
2. **SSH access yo‘q** — deploy user va key operator tomonidan beriladi.
3. **Domain/DNS yo‘q** — `app.<domain>` / `staging.<domain>` sozlanmagan.
4. **TLS sertifikat yo‘q** — real `fullchain.pem`/`privkey.pem` mavjud emas.
5. **Production/staging secretlar yo‘q** — env fayllar yaratilmagan.
6. **Deployment ruxsati yo‘q** — foydalanuvchi aniq ruxsat bermagan.
7. **Offsite backup credential yo‘q**.
8. **Live alert receiver yo‘q**.
9. **Real GitHub CI run tasdiqlanmagan** (R16: NOT VERIFIED).
10. **Branch protection va release governance tasdiqlanmagan**.
11. **DAST / penetration test o‘tkazilmagan**.
12. **Container registry/signing/SBOM yo‘q**.

---

## 12. User Actions Required

1. VPS tanlab, Ubuntu 24.04 LTS bilan taqdim eting (minimal staging:
   2 vCPU/4 GB/60 GB; production tavsiya: 4 vCPU/8 GB/100 GB).
2. Non-root deploy user, SSH public key va faqat kerakli IP’dan SSH access
   bering. Private key’ni chatga yubormang.
3. Domen/subdomain va DNS A record’ni server IP’ga yo‘naltiring.
4. TLS sertifikatni (`fullchain.pem`, `privkey.pem`) xavfsiz joyga qo‘ying.
5. `/etc/vetconnect/*.env` fayllarni mode 600 bilan, secret manager yoki
   xavfsiz kanal orqali to‘ldiring. Qiymatlarni chatga yozmang.
6. UFW, fail2ban, unattended-upgrades va NTP’ni sozlashga ruxsat bering.
7. Offsite backup uchun S3-compatible bucket/credential va alert webhook
   bering (yoki limitation sifatida qabul qiling).
8. Staging deploy uchun yozma ruxsat bering.
9. GitHub authentication va branch protection uchun R16 talablarini bajaring.

---

## 13. R18 Recommendations

R18 faqat ruxsat berilganda:

1. Real VPS read-only audit: OS, Docker, UFW, SSH, disk, NTP.
2. UFW/fail2ban/unattended-upgrades/NTP/log rotation’ni tasdiqlangan
   konfiguratsiya bilan sozlash.
3. DNS/TLS’ni sozlash va ACME renewal hook’ni tekshirish.
4. `/etc/vetconnect/staging.env` va TLS bilan staging deploy qilish.
5. `preflight.sh` → backup → deploy → `verify-migration.sh` →
   `healthcheck.sh` ketma-ketligini real serverda bajarish.
6. Staging smoke test (login, catalog, upload, moderation) va rollback drill.
7. Monitoring alert webhook’ini real qabul qiluvchiga ulash.
8. Offsite backup’ni sozlash va restore drill’ni takrorlash.
9. Docker hardening (`no-new-privileges`, `cap_drop`, `read_only`,
   `pids_limit`)ni lokal smoke bilan qo‘shish.
10. Production deploy faqat staging tasdiqlangandan keyin alohida ruxsat
    bilan.

---

## Changed Files (R17)

| Fayl | O‘zgarish |
|---|---|
| `.gitignore` | `.env.production`, `.env.staging`, `.env.*` ignore; `.env.example` istisno |
| `scripts/deploy/preflight.sh` | **Yangi** read-only preflight |
| `scripts/deploy/healthcheck.sh` | **Yangi** read-only healthcheck |
| `scripts/deploy/verify-migration.sh` | **Yangi** read-only Liquibase verification |
| `docs/audit/R17_PRODUCTION_INFRASTRUCTURE_PREPARATION_REPORT.md` | **Yangi** hisobot |

Business logic, API, database schema va Docker security sozlamalari
o‘zgartirilmadi. Boshqa agentlarning parallel ishlari (masalan, R18 hujjatlari
va `scripts/ops/restore-verify.sh`) tegilmadi.

---

## Yakuniy baholash

| Yo‘nalish | Status |
|---|---|
| Repository-side infrastructure preparation | **PASS WITH LIMITATIONS** |
| Staging deployment (live) | **NOT READY** — server/DNS/TLS/SSH/secrets/permission yo‘q |
| Production deployment (live) | **NOT READY** — staging blockerlari + offsite/monitoring/registry/DAST/branch protection |

Umumiy yakuniy qaror: **NOT READY**.

Commit, push, PR, merge, release, registry push va deploy bajarilmadi.
