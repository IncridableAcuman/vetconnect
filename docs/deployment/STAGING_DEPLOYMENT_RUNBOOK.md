# VetConnect — Staging Deployment Runbook

- **Sana:** 2026-12-19
- **Branch / HEAD:** `main` / `04f9952`
- **Holat:** reja tayyor. **Staging serveri, domain va TLS yo'q**; hech qanday
  deployment bajarilmagan.
- **Oldingi hujjat:** `docs/deployment/PRIVATE_BETA_DEPLOYMENT_RUNBOOK.md`
- **Talablar:** `docs/deployment/STAGING_INFRASTRUCTURE_REQUIREMENTS.md`
- **Hisobot:** `docs/audit/STAGING_READINESS_REPORT.md`

> Bu runbook'dagi `[OPERATOR]` qadamlar hali bajarilmagan. Hech bir qadam
> bajarilgan deb belgilanmaydi.

---

## 1. Maqsad va arxitektura

Private beta oldidan real staging muhiti:

```
React SPA (nginx) → TLS reverse proxy (nginx) → Spring Boot → PostgreSQL
```

- Faqat `proxy` hostda 80/443 portlarini ochadi.
- `backend`, `frontend`, `postgres` tashqi portga ega emas.
- Persistent: `vetconnect-staging_postgres_data`,
  `vetconnect-staging_livestock_photos`.
- HTTPS proxy'da; backend va DB ichki Docker tarmog'ida.
- Staging va production alohida Compose project, env, volume, backup va
  alert kanallariga ega.

---

## 2. Deployment execution gate

Quyidagilarsiz deployment **boshlanmaydi**:

| # | Shart | Tekshirish | Hozir |
|---|---|---|---|
| 1 | Server mavjud | Operator tasdiqlaydi | Yo'q |
| 2 | Ruxsatli SSH access | `ssh <deploy-user>@<host> true` | Yo'q |
| 3 | Domain/DNS | `dig +short staging.<domain>` → server IP | Yo'q |
| 4 | TLS | `openssl s_client -connect staging.<domain>:443` | Yo'q |
| 5 | Env variables xavfsiz | `/etc/vetconnect/staging.env` mode 600, to'liq | Yo'q |
| 6 | Backup strategiyasi tasdiqlangan | Retention, offsite, restore drill | Hujjatlashtirilgan, sozlanmagan |
| 7 | Foydalanuvchi aniq ruxsati | Yozma tasdiq | Berilmagan |

Birorta shart bajarilmasa: **to'xtash** va operatorga xabar berish.

---

## 3. Server prerequisites `[OPERATOR]`

1. VPS: 4 vCPU, 8 GB RAM, 80 GB SSD, Ubuntu 22.04/24.04 LTS, statik IPv4.
2. NTP, UTC timezone.
3. `deploy` foydalanuvchisi (Docker guruhida) va SSH kalit orqali kirish.
4. Paketlar: `git`, `curl`, `jq`, `tar`, `gzip`, `sha256sum`, `flock`,
   `postgresql-client-16`, `gpg` yoki `age`, `rclone` (agar ishlatilsa).
5. Firewall: 22 faqat operator IP'dan; 80/443 internetdan; boshqa hammasi yopiq.
6. DNS A record `staging.<domain>` → server IP (TTL 300).
7. TLS sertifikat: `fullchain.pem`, `privkey.pem` → `/etc/vetconnect/tls-staging/`
   (read-only mount). ACME client va renewal hook operator zimmasida.
8. Disk va backup uchun mount (masalan `/var/backups`) yoki offsite bucket.

### Read-only server audit (server berilgach, o'zgartirishdan oldin)

Faqat o'qish uchun:

```bash
cat /etc/os-release
docker version && docker compose version
nproc; free -h; df -h
sudo ufw status verbose        # yoki: sudo iptables -S
sudo sshd -T | grep -Ei 'permitrootlogin|passwordauthentication|pubkeyauthentication|port'
ss -ltnp
docker ps -a
systemctl list-units --type=service --state=running | head -40
```

Bu audit natijasi hisobotga yoziladi. Firewall, SSH yoki system config faqat
foydalanuvchi tasdig'i bilan o'zgartiriladi.

---

## 4. Repository va konfiguratsiya `[OPERATOR]`

```bash
sudo install -d -m 700 /etc/vetconnect /srv/vetconnect
sudo install -d -m 755 /opt/vetconnect
# release checkout (commit yoki tag) /opt/vetconnect ga
```

Env faylni mode 600 bilan yaratish va to'ldirish:
`/etc/vetconnect/staging.env`. Bu repoda **real qiymat yo'q**.

### 4.1 Staging env inventory (ismlar; qiymatlar berilmagan)

Majburiy (Compose `:?` bilan fail-closed):

| Variable | Staging ma'nosi |
|---|---|
| `POSTGRES_USER` | `vetconnect_staging_app` kabi alohida rol |
| `POSTGRES_PASSWORD` | Uzun random parol (secret store'dan) |
| `PUBLIC_ORIGIN` | `https://staging.<domain>` |
| `PUBLIC_HOST` | `staging.<domain>` |
| `JWT_SIGNING_SECRET` | Kamida 32 random belgi; production'dan boshqa |
| `TLS_CERT_DIR` | `/etc/vetconnect/tls-staging` |

Staging uchun tavsiya (non-secret):

| Variable | Qiymat |
|---|---|
| `POSTGRES_DB` | `vetconnect_staging` |
| `SPRING_PROFILES_ACTIVE` | Compose'da `prod` (fail-closed profil); staging zaiflashtirilmaydi |
| `REFRESH_COOKIE_SECURE` | `true` (prod profilida majburiy) |
| `REFRESH_COOKIE_SAME_SITE` | `Lax` |
| `ADMIN_BOOTSTRAP_ENABLED` | Birinchi admin yaratishda `true`, keyin `false` |
| `ADMIN_BOOTSTRAP_*` | Faqat birinchi ishga tushirishda |
| `VITE_APP_NAME` | `VetConnect Staging` (ixtiyoriy) |
| `REFRESH_CLEANUP_ENABLED` | Ko'rib chiqilgach `true` tavsiya |
| `LIVESTOCK_CLEANUP_ENABLED` | `true` |

Secret qiymatlar chat, hisobot yoki git'ga yozilmaydi.

### 4.2 Compose staging overlay

`docker-compose.staging.yml` mavjud va `docker-compose.prod.yml` ustiga
qo'shiladi. U faqat nomlarni ajratadi:

```bash
docker compose \
  -f docker-compose.prod.yml \
  -f docker-compose.staging.yml \
  --env-file /etc/vetconnect/staging.env \
  config -q
```

Lokal validatsiya (placeholder env bilan): **exit 0**, faqat 80/443 publish
qilinadi, project nomi `vetconnect-staging`, container'lar
`vetconnect-staging-*`.

### 4.3 Proxy, CORS, CSP

- Reverse proxy: mavjud `infrastructure/docker/nginx.prod.conf.template`
  (TLS, HSTS, CSP, edge rate limit). `SERVER_NAME` = `PUBLIC_HOST`.
- CORS: `CORS_ALLOWED_ORIGINS` = `PUBLIC_ORIGIN`; localhost fallback prod profilida yo'q.
- CSP: template'dagi qat'iy siyosat o'zgartirilmaydi; Google Fonts uchun
  ruxsat allaqachon bor.
- Health: `/healthz` (proxy), backend `/actuator/health`, Postgres `pg_isready`.

### 4.4 Database va upload

- DB: `postgres:16-alpine`, ichki `postgres:5432`, host port yo'q.
- Liquibase backend ishga tushganda migratsiya qiladi; `ddl-auto: validate`.
- Upload: `livestock_photos` volume → `/var/lib/vetconnect/livestock-photos`.
- Staging DB production DB'dan mustaqil.

---

## 5. Build va deploy `[OPERATOR]` (faqat gate ochilgach)

```bash
cd /opt/vetconnect

# 1) Config validation (serverda, real env bilan; qiymatlarni chop etmasdan)
docker compose -f docker-compose.prod.yml -f docker-compose.staging.yml \
  --env-file /etc/vetconnect/staging.env config -q

# 2) Backup oldingi holatdan (agar mavjud bo'lsa) - §7

# 3) Build (yoki tayyor image'larni yuklash)
docker compose -f docker-compose.prod.yml -f docker-compose.staging.yml \
  --env-file /etc/vetconnect/staging.env build

# 4) Image ID'larini release notes'ga yozish
docker images | grep vetconnect-prod

# 5) Start
docker compose -f docker-compose.prod.yml -f docker-compose.staging.yml \
  --env-file /etc/vetconnect/staging.env up -d

# 6) Startup / Liquibase
docker compose -f docker-compose.prod.yml -f docker-compose.staging.yml \
  --env-file /etc/vetconnect/staging.env ps
docker logs -f vetconnect-staging-backend
```

Birinchi admin: `ADMIN_BOOTSTRAP_ENABLED=true` bilan bir marta ishga tushirib,
login tekshirilgach `false` qilish va bootstrap parolini env fayldan olib
tashlash, backend'ni recreate qilish.

---

## 6. Health verification

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.staging.yml \
  --env-file /etc/vetconnect/staging.env ps          # hammasi healthy

curl -fsS http://127.0.0.1/healthz                   # ok
curl -sI https://staging.<domain>/ | head            # 200 + HSTS/CSP
docker exec vetconnect-staging-backend wget -qO- http://127.0.0.1:8080/actuator/health
docker exec vetconnect-staging-postgres pg_isready -U "$POSTGRES_USER" -d vetconnect_staging
```

Kutilgan: barcha servislar `healthy`, backend `{"status":"UP"}`, DB ulanish
qabul qiladi, HTTP → HTTPS 301.

---

## 7. Backup va monitoring

### Backup

```bash
sudo -u vetconnect env BACKUP_ENV_FILE=/etc/vetconnect/backup-staging.env \
  /opt/vetconnect/scripts/ops/backup-job.sh
scripts/backup/verify-backup.sh /var/backups/vetconnect-staging/<run>
scripts/ops/dr-drill.sh --report /tmp/staging-drill.env
```

- Retention: 7 kun / kamida 7 verified run.
- Offsite: `OFFSITE_ENABLED=1`, adapter `s3`/`rclone`/`local`, `ENCRYPTION_MODE=gpg|age`.
- Offsite provider va encryption key **mavjud emas** → BLOCKED.
- Restore faqat izolyatsiyalangan DB'da; production/staging live DB'ga restore qilinmaydi.

### Monitoring

```bash
sudo scripts/ops/install-schedulers.sh \
  --backup-schedule "*-*-* 03:15:00" --monitor-schedule "*:0/5" --enable
```

- `check-health.sh`: backend, disk, backup age, containers, nginx, HTTP errors.
- `ALERT_WEBHOOK_URL` real receiver'ga ulanmaguncha alert delivery BLOCKED.
- Prometheus overlay ixtiyoriy; ishga tushirilmagan va tekshirilmagan.

---

## 8. Staging smoke test plan (deployment ruxsat etilgach)

Real backend va real staging URL'da bajariladi. Mock natijalar live deb
hisoblanmaydi.

| # | Test | Qadamlar | Kutilgan | Acceptance |
|---|---|---|---|---|
| 1 | Frontend | `https://staging.<domain>/` | Landing render | 200, bitta visible h1, konsol xatosiz |
| 2 | Backend health | `docker exec ... /actuator/health` | `UP` | JSON status UP |
| 3 | DB connection | `pg_isready` + login | Ulanadi | Xato yo'q |
| 4 | Login/logout | Sintetik admin/user | Session | Dashboard ochiladi; logoutdan keyin protected page login'ga |
| 5 | Veterinarian directory | `/veterinarians` + detail | Ro'yxat va detal | Approved yozuv ko'rinadi; pending yo'q |
| 6 | Pharmacy directory | `/pharmacies` + branch | Ro'yxat va detal | Ma'lumot render |
| 7 | Livestock directory | `/livestock` + detail | E'lonlar | Rasm/price ko'rinadi |
| 8 | Provider dashboard | Provider login | `/provider/*` | Ruxsatli sahifalar ochiladi |
| 9 | Admin dashboard | Admin login | `/admin` | Admin sahifalari ochiladi |
| 10 | RBAC | USER → `/admin`, anonymous → `/profile/me` | 403/redirect | Admin 403; anonymous login'ga |
| 11 | File upload | Chorva e'loni + rasm | Rasm saqlanadi | Moderatsiyadan keyin ko'rinadi |
| 12 | HTTPS redirect | `curl -I http://staging.<domain>/` | 301 | `Location: https://...` |
| 13 | Browser console | Barcha asosiy sahifalar | Xatosiz | Kutilmagan error yo'q (anonim 401 probe bundan mustasno) |
| 14 | Mobile responsive | 390×844 | Utility | Horizontal overflow yo'q; nav toggle ishlaydi |
| 15 | Security headers | `curl -sI https://...` | HSTS, CSP, nosniff, frame | Header'lar mavjud |
| 16 | Rate limit | Ketma-ket login urinishlari | 429 + Retry-After | Cheklov ishlaydi (o'chirilmaydi) |

Qo'shimcha avtomatik tekshiruv: mavjud Playwright smoke suite'ni staging
`E2E_BASE_URL`/`E2E_API_BASE_URL` bilan ishga tushirish (auth 10/min limitini
hisobga olib, ketma-ket).

---

## 9. Rollback

1. Deploymentni to'xtatish, loglarni saqlash.
2. Schema muammosi bo'lsa: proxy/backend/frontend'ni to'xtatib, oldingi verified
   backup'ni **yangi** DB'ga restore qilib tekshirish, keyin app'ni unga
   yo'naltirish.
3. Faqat app muammosi bo'lsa: oldingi image tag'lariga qaytish
   (`docker tag ...` yoki release override), `up -d`.
4. Health + smoke qayta tekshirish.
5. Incident yozuvi: vaqt, sabab, data loss oynasi.

Liquibase rollback avtomatik emas. Live DB ustiga restore qilish taqiqlanadi.

---

## 10. Tozalash (staging kerak bo'lmasa)

Faqat operator tasdig'i bilan va faqat staging project'iga:

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.staging.yml \
  --env-file /etc/vetconnect/staging.env down
# Ma'lumotlarni o'chirish faqat tasdiq bilan:
# ... down -v
```

Production yoki test container'lariga tegilmaydi.
