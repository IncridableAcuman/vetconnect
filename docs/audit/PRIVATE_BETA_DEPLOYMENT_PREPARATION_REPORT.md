# VetConnect — Private Beta Deployment Preparation Report

- **Sana:** 2026-12-19
- **Branch / HEAD:** `main` / `04f9952` ("ui/ux refactored")
- **Kirish holati:** RC1 readiness audit → **READY FOR PRIVATE BETA**
  (`docs/audit/RELEASE_CANDIDATE_RC1_READINESS_REPORT.md`)
- **Bu bosqich maqsadi:** private beta deployment uchun arxitektura, konfiguratsiya,
  xavfsizlik, backup va monitoring talablarini aniqlash va hujjatlashtirish.
- **Yakuniy qaror:** **READY FOR STAGING** (pastga qarang).

**Safety:** `.env` va real secret qiymatlar o'qilmadi va hisobotga yozilmadi.
Uncommitted o'zgarishlar saqlandi; `reset/clean/stash/checkout` ishlatilmadi.
Production serverga ulanilmadi, DNS yoki TLS o'zgartirilmadi, real deployment
qilinmadi, commit/push qilinmadi. Ishlab turgan konteynerlar to'xtatilmadi
(bu hostda faqat loyihaga aloqasi yo'q `savdocrm-postgres` ishlab turgan edi).

---

## 1. Executive summary

| Yo'nalish | Holat |
|---|---|
| Private beta arxitekturasi | **READY** — hujjatlashtirilgan (runbook §1) |
| Production Compose konfiguratsiyasi | **READY** — `config -q` exit 0 |
| Docker image build (lokal) | **READY** — backend va frontend qayta build qilindi |
| Backup skriptlari va restore drill | **READY** — drill 35/35 PASS |
| Backup scheduling + real offsite | **BLOCKED** — provider, credential, timer yo'q |
| Monitoring konfiguratsiyasi | **READY WITH LIMITATIONS** — stack ishlamayapti |
| Alert delivery | **BLOCKED** — real webhook receiver yo'q |
| HTTPS/TLS va domain | **BLOCKED** — real server, domain va sertifikat yo'q |
| Beta UAT rejasi | **READY** — hujjatlashtirilgan, bajarilmagan |
| Deployment runbook | **READY** — `docs/deployment/PRIVATE_BETA_DEPLOYMENT_RUNBOOK.md` |

P0/P1 darajadagi yangi muammo topilmadi. Asosiy to'siqlar texnik emas, balki
tashqi resurslar (server, domain, TLS, S3 credential, alert webhook) va operator
harakatlaridir.

---

## 2. Safety preflight

| Tekshiruv | Natija |
|---|---|
| `git branch --show-current` | `main` |
| `git log -1 --oneline` | `04f9952 ui/ux refactored` |
| `git status --short` | 11 modified, 3 untracked (parallel ishlar + RC1 hisoboti, saqlandi) |
| `git diff --stat` | 11 files changed, 283 insertions(+), 106 deletions(-) |
| `git diff --check` | Exit 2 — bitta Markdown trailing whitespace (boshqa agent hujjati) |
| RC1 report | O'qildi: app-level READY FOR PRIVATE BETA, public production NOT READY |
| Docker Compose | `docker-compose.yml`, `docker-compose.prod.yml`, `docker-compose.e2e.yml` o'qildi |
| Production Dockerfile | `backend/Dockerfile`, `frontend/Dockerfile` o'qildi va build qilindi |
| Environment configuration | `.env.example`, `frontend/.env.example`, Compose variable ismlari o'qildi; real `.env` o'qilmadi |
| Security / backup auditlari | RC1 report, `docs/operations/*`, `docs/SECURITY.md`, oldingi audit natijalari |
| Production server / DNS / TLS | **Mavjud emas**; hech narsa o'zgartirilmadi |
| Commit / push | Bajarilmadi |

Uncommitted ishlar saqlab qolindi; hech qanday fayl reset yoki overwrite
qilinmadi. Bu bosqichda faqat ikkita yangi hujjat yaratildi.

---

## 3. Private beta arxitekturasi

Batafsil diagramma va oqim: `docs/deployment/PRIVATE_BETA_DEPLOYMENT_RUNBOOK.md §1`.

```
Internet ──HTTPS 443──▶ proxy (nginx, TLS, CSP, HSTS, edge limits)
                          ├── /api/* ──▶ backend (Spring Boot, non-root, :8080)
                          │               └──▶ postgres (:5432, no host port)
                          │                       └── volume postgres_data
                          │               └── volume livestock_photos
                          └── /* ──────▶ frontend (nginx SPA, :80)

systemd timers: backup-job.sh (Postgres + uploads → optional encrypted offsite)
                check-health.sh (containers, disk, backup age, HTTP errors)
```

| Savol | Javob |
|---|---|
| Frontend qanday serve qilinadi? | Multi-stage build (Node 22) → `nginx:1.27-alpine`, SPA fallback; faqat proxy orqali |
| Backend qanday ishga tushadi? | Multi-stage Gradle build → JRE 21 Alpine, `java -jar`, profil `prod`, non-root uid 100 |
| PostgreSQL qanday saqlanadi? | `postgres:16-alpine`, `postgres_data` named volume, healthcheck, host port yo'q |
| Persistent volumes | `vetconnect-prod_postgres_data`, `vetconnect-prod_livestock_photos` |
| Reverse proxy | nginx template, `envsubst` faqat `SERVER_NAME`; `/api/` → backend, qolgani → frontend |
| HTTPS | Operator bergan `fullchain.pem` + `privkey.pem`, read-only mount; ACME yo'q |
| Internal service'lar himoyasi | 80/443 dan tashqari host port yo'q; DB/backend/frontend tashqi tarmoqqa ochilmagan |

Status: **READY** (arxitektura mavjud stack asosida, yangi texnologiya yo'q).

---

## 4. Production konfiguratsiya auditi

| Band | Holat | Dalil / izoh |
|---|---|---|
| Environment variables | **READY** | `docker-compose.prod.yml` muhim qiymatlarni `:?` bilan fail-closed talab qiladi; runbook §5 ismlar ro'yxatini beradi |
| Secret management | **READY WITH LIMITATIONS** | Secret'lar env fayllar (mode 600) orqali; Docker secrets/Vault ishlatilmaydi. `.env` gitignored va image'ga kirmaydi |
| Database connection | **READY** | `DB_URL` ichki `postgres:5432`; DB porti publish qilinmagan; parol talab qilinadi |
| CORS | **READY** | Prod profilida explicit `CORS_ALLOWED_ORIGINS`, localhost fallback yo'q |
| CSP | **READY** | nginx template'da qat'iy `script-src 'self'`; inline style va Google Fonts uchun cheklangan istisno |
| JWT | **READY** | `JWT_SIGNING_SECRET` talab qilinadi (≥32 belgi tavsiya), issuer/TTL'lar sozlanadi |
| Cookie | **READY** | `HttpOnly` (`RefreshCookieFactory`), prod profilida `Secure=true` majburiy, `SameSite=Lax`, path `/api/v1/auth` |
| Logging | **READY WITH LIMITATIONS** | Structured console + json-file `10m × 3`; markaziy log yig'ish yo'q |
| Health checks | **READY** | postgres/backend/frontend/proxy healthcheck'lari mavjud; actuator `health` |
| Container permissions | **READY WITH LIMITATIONS** | Backend non-root; frontend nginx master root, postgres standart entrypoint |
| Resource limits | **READY WITH LIMITATIONS** | CPU/memory limit yo'q (`deploy.resources` yoki `mem_limit` qo'shilmagan) |
| Restart policies | **READY** | `unless-stopped` |
| Network exposure | **READY** | Faqat proxy 80/443; qolganlari `expose` |

**Missing configuration (aniq ro'yxat):**

1. Real TLS sertifikat va kalit (`TLS_CERT_DIR`).
2. Real domain (`PUBLIC_HOST`, `PUBLIC_ORIGIN`) va DNS.
3. `JWT_SIGNING_SECRET`, database paroli va admin credential'lari operator
   secret store'da.
4. Resource limitlar (`mem_limit`/`cpus` yoki Compose `deploy.resources`).
5. Docker secrets yoki tashqi secret manager (hozircha env fayl).
6. Backup uchun alohida least-privilege DB roli va `PGPASSFILE`.
7. Offsite backup credential'lari va encryption key.
8. Alert webhook URL.
9. TLS avtomatik yangilash (ACME) mexanizmi.

---

## 5. Docker release preparation

Lokal build 2026-12-19 da bajarildi (production stack ishga tushirilmadi).

| Band | Holat | Dalil |
|---|---|---|
| Multi-stage builds | **READY** | Backend: JDK build → JRE runtime; frontend: Node build → nginx |
| Non-root user | **READY WITH LIMITATIONS** | Backend `uid=100(vetconnect)`; frontend nginx master root (worker `nginx`), postgres entrypoint privileges tushiradi |
| Minimal image | **READY WITH LIMITATIONS** | Alpine asosidagi runtime; backend image 559 MB (69 MB jar + JRE) |
| Health checks | **READY** | Dockerfile va Compose'da |
| Persistent volumes | **READY** | `postgres_data`, `livestock_photos` |
| Restart policy | **READY** | `unless-stopped` |
| Internal network | **READY WITH LIMITATIONS** | Portlar publish qilinmagan; tarmoq `internal: true` emas |
| Production profile | **READY** | `SPRING_PROFILES_ACTIVE: prod` hard-coded |
| Image size | **READY WITH LIMITATIONS** | `vetconnect-prod-backend:latest` 559 MB; `vetconnect-prod-frontend:latest` 76.6 MB |
| Build reproducibility | **READY WITH LIMITATIONS** | `package-lock.json` bor, lekin base image'lar digest emas va Gradle dependency lock/verification yo'q |

Lokal build buyruqlari va natijalari:

```
docker compose --env-file <placeholder> -f docker-compose.prod.yml build backend   → Image ... Built
docker compose --env-file <placeholder> -f docker-compose.prod.yml build frontend  → Image ... Built
docker run --rm --entrypoint sh vetconnect-prod-backend:latest -c id
  → uid=100(vetconnect) gid=101(vetconnect)
```

Placeholder env fayl `/tmp/opencode` da yaratildi; unda real qiymat yo'q.
Build qilingan image'lar lokal Docker'da qoldi; hech qanday stack ishga
tushirilmadi.

---

## 6. Backup va disaster recovery

Mavjud skriptlar: `scripts/backup/*`, `scripts/ops/backup-job.sh`,
`scripts/ops/dr-drill.sh`; runbook: `docs/operations/BACKUP_AND_RESTORE.md`,
`docs/operations/DISASTER_RECOVERY.md`.

| Band | Holat | Dalil |
|---|---|---|
| PostgreSQL backup | **READY** | `pg_dump -Fc`, manifest, checksum, lock, disk guard |
| Uploaded images backup | **READY** | `backup-uploads.sh` tar.gz + checksum + verify |
| Backup encryption | **READY** | Offsite oqimida `ENCRYPTION_MODE=none` rad etiladi (gpg/age) |
| Retention policy | **READY** | `RETENTION_DAYS=7`, `MIN_VERIFIED_BACKUPS=7`, `--require-offsite` |
| Offsite storage | **BLOCKED** | Real S3/rclone provider va credential yo'q; faqat lokal mock bilan test qilingan |
| Restore procedure | **READY** | `restore-postgres.sh` / `restore-uploads.sh` himoyalari bilan |
| Restore test (izolyatsiyada) | **READY** | Bu sessiyada `scripts/ops/dr-drill.sh`: **35 checks, 0 failures, PASS** (backup 0.16 s, restore 0.10 s) |
| Backup test suite | **READY** | 161 test: 160 PASS, 1 FAIL — faqat repodagi oldindan mavjud Markdown trailing whitespace |
| Scheduler | **BLOCKED** | systemd timer bu hostda o'rnatilmagan; `install-schedulers.sh --check` `/etc/systemd/system` ga yozishga ruxsat topmadi |
| RPO | **READY (target)** | 24 soat (kunlik verified backup; PITR yo'q) |
| RTO | **READY (target)** | 4 soat (host + restore + verify + switch) |

RPO/RTO — maqsad, kafolat emas. Production-scale restore o'lchanmagan.
Offsite backup real provayderga ulanmagan va buni "mavjud" deb ko'rsatmaymiz.

---

## 7. Monitoring va observability

| Talab | Holat | Dalil |
|---|---|---|
| Application health | **READY** | `check-health.sh` + `/actuator/health` |
| Database health | **READY WITH LIMITATIONS** | `psql SELECT 1` (PG env sozlansa); prod hostda helper kerak |
| HTTP 5xx errors | **READY WITH LIMITATIONS** | nginx access log tail kerak; Docker default log fayl yaratmaydi |
| Authentication failures | **READY WITH LIMITATIONS** | 429/401 access-log orqali; alohida auth metric yo'q |
| Disk usage | **READY** | `DISK_PATHS`, 85%/95% threshold |
| Memory usage | **READY WITH LIMITATIONS** | `stats`/`docker stats` orqali; Prometheus node-exporter ixtiyoriy |
| Container status | **READY** | `MONITOR_CONTAINERS`, health/restart count |
| Backup status | **READY** | `.last-backup.env` yagona kontrakt |
| Log retention | **READY WITH LIMITATIONS** | Docker json-file 10 MB × 3; backup/alerts logrotate 8 hafta; markaziy log yo'q |
| Alert delivery | **BLOCKED** | Real webhook receiver yo'q; `notify.sh` faqat lokal log |
| Live monitoring stack | **NOT VERIFIED** | Prometheus/Alertmanager overlay bu hostda ishga tushirilmagan |

Monitoring **implemented, not operationally verified**. Bu bandlar VERIFIED
deb belgilanmadi.

---

## 8. Private beta xavfsizlik checklist

| Band | Holat | Izoh |
|---|---|---|
| HTTPS/TLS | **BLOCKED** | Template tayyor; real sertifikat/domain yo'q |
| Secure headers | **READY** | HSTS, CSP, nosniff, X-Frame-Options, Referrer-Policy proxy template'da |
| CORS restrictions | **READY** | Explicit origin; prod'da localhost yo'q |
| Authentication | **READY** | RC1: JWT, refresh rotation, logout revocation, BCrypt(12) |
| RBAC | **READY** | URL rule + `@PreAuthorize`; live 401/403 tekshirilgan (RC1) |
| Rate limiting | **READY WITH LIMITATIONS** | App-level + nginx edge; in-memory, single JVM |
| Database exposure | **READY** | Prod Compose'da port yo'q |
| Secrets | **READY WITH LIMITATIONS** | Env fayl (600); secret manager yo'q |
| File uploads | **READY** | MIME + magic bytes + re-encode + o'lcham chegaralari (RC1) |
| Admin access | **READY WITH LIMITATIONS** | RBAC himoyasi bor; IP allowlist/MFA yo'q, bootstrap qo'lda |
| Backup security | **READY WITH LIMITATIONS** | 600/700, ixtiyoriy gpg/age; real offsite key yo'q |

Production xavfsizlik sozlamalari o'zboshimchalik bilan o'zgartirilmadi.

---

## 9. Beta user acceptance test rejasi

To'liq reja (qadamlar, expected result, acceptance criteria): runbook §14.

| # | Ssenariy | Status |
|---|---|---|
| 1 | Ro'yxatdan o'tish va login | **READY** (reja) |
| 2 | Veterinarlarni topish | **READY** (reja) |
| 3 | Dorixonalarni topish | **READY** (reja) |
| 4 | Chorva e'lonlarini ko'rish | **READY** (reja) |
| 5 | Chorva e'loni joylashtirish | **READY** (reja) |
| 6 | Provider arizasi yuborish | **READY** (reja) |
| 7 | Admin arizani ko'rib chiqishi | **READY** (reja) |
| 8 | Moderation | **READY** (reja) |
| 9 | Logout | **READY** (reja) |
| 10 | Mobil qurilmada foydalanish | **READY** (reja) |

Reja bajarilmadi: real foydalanuvchilar ma'lumotlari bilan test o'tkazilmadi va
beta host mavjud emas. Exit criteria runbook §14 da.

---

## 10. Deployment runbook

Yaratildi: `docs/deployment/PRIVATE_BETA_DEPLOYMENT_RUNBOOK.md`.

Qamrov: server prerequisites, DNS, TLS, env o'zgaruvchilari (qiymatlarsiz),
Docker build, deployment sequence, database migration, health verification,
smoke testing, backup verification, rollback, incident response, UAT rejasi va
go-live checklist.

Bajarilmagan qadamlar bajarilgan deb yozilmadi; ular `[OPERATOR]` deb
belgilangan.

---

## 11. Bu sessiyada bajarilgan tekshiruvlar

| Buyruq / tekshiruv | Natija |
|---|---|
| `docker compose --env-file <placeholder> -f docker-compose.prod.yml config -q` | Exit 0 |
| `docker compose --env-file <placeholder> -f docker-compose.yml config -q` | Exit 0 |
| `docker compose ... build backend` | Image built |
| `docker compose ... build frontend` | Image built |
| `docker images` (vetconnect-prod) | backend 559 MB, frontend 76.6 MB |
| `docker run ... id` (backend image) | `uid=100(vetconnect)` |
| `bash scripts/backup/tests/run-tests.sh` | 161 test: 160 PASS, 1 FAIL (repo hygiene: oldindan mavjud Markdown whitespace) |
| `bash scripts/ops/tests/run-tests.sh` | 161 test: 160 PASS, 1 FAIL (same hygiene check) |
| `scripts/ops/dr-drill.sh --report ...` | **35 checks, 0 failures, DRILL_RESULT=PASS** |
| `scripts/ops/install-schedulers.sh --check` | `/etc/systemd/system` ga yozish ruxsati yo'q; timer o'rnatilmagan |
| `docker ps` | Faqat loyihaga aloqasi yo'q `savdocrm-postgres`; hech narsa to'xtatilmadi |
| `docker volume ls` | Faqat dev/e2e volume'lar; `vetconnect-prod_*` volume yo'q (prod stack bu hostda ishlamagan) |

Bajarilmagan va PASS deb belgilanmagan: real server deployment, DNS, TLS,
offsite backup, scheduler, live monitoring, alert delivery, UAT with users,
production-scale restore, load/DAST, image CVE scan.

---

## 12. Qolgan blockerlar

| ID | Blocker | Ta'sir | Yechim |
|---|---|---|---|
| PB-1 | Real server, domain, TLS sertifikat yo'q | HTTPS stack ishga tushmaydi | Operator resursi |
| PB-2 | Offsite backup provider/credential va backup timer yo'q | Host yo'qolsa backup yo'qoladi | S3 bucket + `backup.env`, `install-schedulers.sh --enable` |
| PB-3 | Alert webhook va live monitoring yo'q | Incident qo'lda aniqlanadi | Real receiver + monitor timer |
| PB-4 | Resource limitlar yo'q | Host OOM yoki bitta servis butun hostni band qilishi mumkin | Compose'ga limit qo'shish |
| PB-5 | Secrets env faylda | Hostda fayl o'qilsa sizib chiqadi | Docker secrets yoki tashqi manager |
| PB-6 | Frontend nginx master root | Container ichida cheklangan imkoniyat | nginx-unprivileged yoki `user` sozlama (kelajak) |
| PB-7 | Base image digest pin va Gradle lock yo'q | Build takrorlanmasligi/supply-chain | Digest pin + dependency verification |
| PB-8 | Rate limiter JVM ichida | Ko'p replica'da umumiy emas | Shared store (alohida bosqich) |
| PB-9 | Ochiq working tree | Release commit'i yo'q | Operator commit qiladi |

---

## 13. Keyingi qadamlar

1. Server, domain va TLS tayyorlab, runbook §2–§7 ni bajarish.
2. Backup uchun least-privilege rol, `backup.env`, real offsite bucket va
   encryption key; timerni enable qilib, bitta run + drill bilan isbotlash.
3. Monitor timer va real alert receiver'ni sozlash.
4. Compose'ga resource limitlar qo'shish; secret'larni Docker secrets'ga
   ko'chirish imkoniyatini baholash.
5. Staging'da runbook bo'yicha birinchi deployment va smoke test.
6. UAT rejasini sintetik akkauntlar, keyin rozilik bergan beta foydalanuvchilar
   bilan bajarish.
7. Release commit'i va image tag'larini yozib qo'yish (rollback uchun).

---

## Yakuniy qaror

**READY FOR STAGING**

Asos: deployment arxitekturasi va runbook tayyor; prod va dev Compose
konfiguratsiyalari valid; backend/frontend image'lari lokal muhitda muvaffaqiyatli
build qilindi; backup/restore drill 35/35 PASS; xavfsizlik va konfiguratsiya
cheklovlari aniq hujjatlashtirilgan. **READY FOR PRIVATE BETA DEPLOYMENT** deb
e'lon qilinmadi, chunki real server, domain, TLS, offsite backup va alert
delivery mavjud emas. Bular operator resurslari bilan hal qilinishi kerak.
