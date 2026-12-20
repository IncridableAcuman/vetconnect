# VetConnect — R19 Staging Deployment & Security Testing

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `5fa30cb09178123b953dd9bfb8026db849df3fc9`
- **Yakuniy qaror:** **READY WITH LIMITATIONS** (release candidate)
- **Real staging deploy:** **NOT VERIFIED** (server, DNS, TLS, SSH va credential yo‘q)
- **Production:** **NOT READY**

> R19 lokal izolyatsiyalangan staging stack ustida bajarildi. Haqiqiy staging
> VPS mavjud emasligi sababli real server deployment tekshirilmadi. Lokal
> stack, migration, API security, container security, performance va
> backup/restore natijalari muvaffaqiyatli. GitHub CI ham autentifikatsiya
> yo‘qligi uchun NOT VERIFIED.

---

## 1. Executive Summary

- R9–R18 hisobotlari o‘qildi. Barcha hisobotlar mavjud; R17 va R18 ishlari
  working tree’da saqlab qolindi.
- Real staging VPS, domen, TLS, SSH va credential **mavjud emas** → server
  deployment NOT VERIFIED.
- Lokal production-ga o‘xshash staging stack (`vetconnect-r19`): postgres,
  backend, frontend, proxy **4/4 healthy**; HTTP→HTTPS 301; `/healthz`;
  frontend HTML; `/api/v1/health`; public catalog routing PASS.
- Backend: **612/612**, frontend: **436/436**, typecheck va build PASS.
- Playwright: **61 passed, 3 skipped**; 3 ta failure faqat Google Fonts tashqi
  tarmoq xatosi (`net::ERR_NETWORK_CHANGED`) sababli. Qayta run: **23 passed,
  1 skipped, 0 failed**.
- API security probe: **23/23 PASS**.
- Trivy: 4/4 image **0 CRITICAL/HIGH/MEDIUM/LOW**; config **0 CRITICAL/HIGH**.
- Performance (lokal): health 100 req → p50 30 ms, p95 229 ms, 0 error;
  catalog 20 req → p50 7.8 ms, p95 11.4 ms, 0 error.
- Backup/ops suite: **168/168**; DR drill: **35/35** checks.
- Liquibase: **20 changeset**, 14 region, 175 district, 3 role, 70 index,
  22 FK, 10 unique constraint, 0 orphan, lock released.
- Prometheus va Alertmanager runtime ishga tushdi; 22 alert rule yuklandi.
  Grafana dashboard va real notification delivery NOT VERIFIED.

---

## 2. Preflight

### 2.1 Git holati

- Branch `main`, upstream `origin/main`, HEAD `5fa30cb`.
- Working tree’da R10.1–R18 ishlari uncommitted; R19 davomida ular
  o‘zgartirilmadi.
- R19 davomida parallel ishlayotgan boshqa agentning R18 ishlari saqlab
  qolindi.
- `git reset --hard`, `git clean`, `git stash` ishlatilmadi.
- `.env` o‘qilmadi; secret chiqarilmadi.

### 2.2 O‘qilgan hisobotlar

R9, R10, R10.1, R11, R12, R13, R14, R15, R16, R17, R18. R18 hisoboti
`PASS WITH LIMITATIONS` (backup/restore lokal PASS; monitoring runtime va real
alert delivery NOT VERIFIED).

### 2.3 Konfiguratsiya inventari

| Element | Holat | Dalil |
|---|---|---|
| `docker-compose.prod.yml` | Mavjud | 4 service, faqat proxy 80/443 publish |
| `docker-compose.staging.yml` | Mavjud | Alohida project/container nomlari |
| `docker-compose.e2e.yml` | Mavjud | Isolated E2E backend |
| Monitoring Compose | Mavjud | Prometheus, Alertmanager, exporters, Grafana |
| Backend/frontend Dockerfile | Mavjud | Digest-pinned base image’lar |
| Nginx reverse proxy | Mavjud | TLS, HSTS, CSP, rate limit, routing |
| Liquibase | Mavjud | Master `001`–`013`, 20 changeset |
| Environment reference | Mavjud | `PRODUCTION_ENVIRONMENT_REFERENCE.md` |
| Health endpoints | Mavjud | Proxy `/healthz`, backend `/actuator/health`, `/api/v1/health` |
| Backup/restore | Mavjud | `scripts/backup/*`, `scripts/ops/*` |
| Prometheus/Grafana/Alertmanager | Mavjud | Config + Grafana dashboards |
| GitHub Actions | Mavjud | 4 workflow, SHA-pinned |

---

## 3. Staging Infrastructure

Real staging server mavjud emas. Quyidagi ajratish lokal konfiguratsiyada
tekshirildi:

| Talab | Natija | Dalil |
|---|---|---|
| Alohida PostgreSQL database | **PASS (config)** | Staging env’da `vetconnect_r19` / `vetconnect_staging` ishlatildi |
| Alohida Docker volumes | **PASS** | `vetconnect-staging_postgres_data`, `vetconnect-staging_livestock_photos` |
| Alohida Docker network | **PASS** | `vetconnect-staging_default` (prod: `vetconnect-prod_default`) |
| Alohida environment variables | **PASS (policy)** | `/etc/vetconnect/staging.env` runbook’da; qiymatlar berilmagan |
| Alohida JWT secret | **PASS (policy)** | Staging runbook alohida secret talab qiladi |
| Alohida frontend API URL | **PASS** | Same-origin `/api/v1` |
| Alohida CORS origins | **PASS** | `PUBLIC_ORIGIN` staging hostname’iga mos |
| Alohida backup location | **PASS (doc)** / **NOT VERIFIED (real)** | `/var/backups/vetconnect-staging`, prefix hujjatlashtirilgan |
| Alohida test accounts | **NOT VERIFIED** | Real staging’da yaratilmagan |
| Staging production DB’ga ulanmaydi | **PASS (design)** | Alohida DB, network, volume; production credential ishlatilmaydi |

Lokal testda ishlatilgan qiymatlar faqat validation uchun (placeholder);
production secret emas va zaif parol emas.

**Real staging server:** NOT VERIFIED. VPS, SSH, DNS, TLS va deployment
ruxsati yo‘q.

---

## 4. Deployment Results

### 4.1 Real staging VPS

**NOT VERIFIED / NOT DONE.** Server mavjud emas; hech qanday serverga
ulanilmadi va deploy qilinmadi. Production deployment ham bajarilmadi.

Talablar (operator bajaradi): Ubuntu 24.04 LTS, 2–4 vCPU, 4–8 GB RAM,
60–100 GB SSD, non-root deploy user, SSH key, UFW 22 (operator IP) + 80/443,
fail2ban, NTP, DNS A record, TLS cert, `/etc/vetconnect/staging.env` mode 600,
backup joyi, yozma ruxsat.

### 4.2 Lokal staging deployment

Izolyatsiyalangan `vetconnect-r19` Compose project, production Compose +
staging overlay, self-signed test TLS, placeholder env:

| # | Tekshiruv | Natija | Dalil |
|---:|---|---|---|
| 1 | Compose prod config | **PASS** | `config -q` |
| 2 | Compose staging overlay | **PASS** | `config -q` |
| 3 | Majburiy env fail-closed | **PASS** | Bo‘sh env → exit 1, faqat nom ko‘rsatilgan |
| 4 | Docker image build | **PASS 4/4** | backend, frontend, proxy, postgres |
| 5 | Container health | **PASS 4/4** | 4/4 `running/healthy` |
| 6 | HTTPS / routing | **PASS** | `/healthz`, frontend HTML, `/api/v1/health`, catalog JSON |
| 7 | HTTP→HTTPS | **PASS** | 301 |
| 8 | Nginx sintaksisi | **PASS** | `nginx -t` (TLS bilan) |
| 9 | Migration | **PASS** | 20 changeset, lock released |
| 10 | Cleanup | **PASS** | `down -v`; konteyner/volume qoldirilmadi |

Deploydan oldin staging backup olish real serverda bajarilmagan (server yo‘q).

---

## 5. Database Migration

| Tekshiruv | Natija | Dalil |
|---|---|---|
| Fresh database migration | **PASS** | Bo‘sh PostgreSQL 16’da backend startup 20 changesetni qo‘lladi |
| Existing schema upgrade | **PASS (test)** | Migration/rollback integration testlari (7 fayl, 32 test, 0 failure) |
| Liquibase changelog status | **PASS** | `changesets=20`, `locked=false` |
| Migration ordering | **PASS** | Master `001`→`013` ketma-ket include |
| Constraint va indexlar | **PASS** | 70 index, 22 FK, 10 unique constraint |
| Foreign key integrity | **PASS** | `orphan_districts=0` |
| Seed data | **PASS** | 14 region, 175 district, 3 role |
| Rollback imkoniyati | **PASS (test)** | `ModerationMigrationRollbackTest`, `NotificationMigrationTest` update→rollback→update |
| Application startup behavior | **PASS** | Backend healthy bo‘lishdan oldin Liquibase tugadi; `ddl-auto: validate` |
| Soft delete ustunlari | 3 ustun | Sxema bo‘yicha o‘lchandi |

Production database’ga ulanilmadi va migration/rollback bajarilmadi.

---

## 6. Functional Integration Tests

Backend suite: **612 test / 91 fayl / 0 failure / 0 error / 0 skipped**
(`cleanTest test --max-workers=1`, BUILD SUCCESSFUL 3m 47s).

| Domain | Natija | Dalil |
|---|---|---|
| Authentication (register/login/logout/refresh) | **PASS** | `AuthServiceTest`, `AuthLifecycleE2ETest`, `AuthTokenSecurityE2ETest`, E2E `auth.spec.ts` |
| Forgot/reset/change password | **PASS** | `AccountSecurityIntegrationTest`, `PasswordResetRateLimitIntegrationTest`, `PasswordResetTokenTest` |
| Session invalidation / refresh reuse | **PASS** | `AuthTokenSecurityE2ETest`, E2E logout+revoked refresh |
| User profile / lifecycle / block | **PASS** | `AdminUserLifecycleIntegrationTest`, `AdminUserModerationIntegrationTest` |
| RBAC / role restrictions | **PASS** | `RbacAuthorizationMatrixE2ETest`, E2E non-admin admin shell |
| Veterinarian application/approval/catalog | **PASS** | `VeterinaryApiIntegrationTest`, E2E `veterinary.spec.ts`, `provider-application.spec.ts` |
| Pharmacy creation/moderation/catalog/ownership | **PASS** | `PharmacyApiIntegrationTest`, E2E `pharmacy.spec.ts` |
| Livestock create/update/approve/SOLD/delete | **PASS** | `LivestockApiIntegrationTest`, E2E `livestock.spec.ts`, `r8-business-workflows.spec.ts` |
| Notifications / unread / mark read / action URL | **PASS** | `NotificationApiIntegrationTest`, `NotificationServiceTest`, E2E R8 |
| Admin dashboard / user management / moderation / audit | **PASS** | `AdminDashboardIntegrationTest`, `AdminActivityLogIntegrationTest`, E2E `admin.spec.ts` |
| CORS / CSRF / cookie security | **PASS** | `CorsSecurityE2ETest`, `CookieAuthCsrfFilterTest`, `ProdProfileCookieSecurityE2ETest` |
| Photo upload security | **PASS** | `PhotoStorageSecurityE2ETest` |

Eslatma: bu natijalar avtomatlashtirilgan test dalillari; real staging serverdagi qo‘lda UAT bajarilmagan.

---

## 7. Browser E2E

Playwright Chromium, isolated E2E backend (`vetconnect_e2e`), Vite 5173,
workers=1, retries=0. Viewportlar: **1440, 1280, 1024, 768, 390**.

| Run | Natija |
|---|---|
| To‘liq suite (67 test) | **61 passed, 3 failed, 3 skipped** (5.1m) |
| Failed 3 testni qayta run (3 project) | **23 passed, 1 skipped, 0 failed** (1.2m) |

Birinchi run’dagi 3 failure sababi: tashqi Google Fonts so‘rovlari
`net::ERR_NETWORK_CHANGED` bilan yiqilgan (diagnostics fixture failed network
request deb belgilagan). UI assertion’lari yiqilmagan. Qayta run’da xuddi shu
testlar (tablet-1024, tablet-768, mobile-390) o‘tdi. Bu R11/R13’da qayd etilgan
Google Fonts tashqi flake riski; yashirilmadi.

3 skipped: mobil navigatsiya toggle’i keng viewportlarda dizayn bo‘yicha yo‘q.

Qamrov: auth, dashboard, admin, veterinarian/pharmacy/livestock catalog,
notifications, form validation, navigation, error handling, session expiry,
responsive overflow, loading/empty states. Real staging URL’da emas, lokal
izolyatsiyalangan muhitda bajarildi.

---

## 8. API Security

Lokal staging API’ga (HTTPS, test TLS) 23 ta nazoratli probe:

| # | Tekshiruv | Natija |
|---:|---|---|
| 1 | Unauthenticated `/users/me` | **PASS** — 401 |
| 2 | 401 body’da stack trace/SQL state yo‘q | **PASS** |
| 3 | Invalid JWT | **PASS** — 401 |
| 4 | Unauthenticated admin endpoint | **PASS** — 401 |
| 5 | Public catalog | **PASS** — 200 |
| 6 | CORS allowed origin preflight | **PASS** — 200 |
| 7 | CORS disallowed origin | **PASS** — echo qilinmadi |
| 8 | SQLi payload public search’da | **PASS** — 200, 500 emas |
| 9 | Malformed JSON | **PASS** — 400 |
| 10 | 400 body’da stack trace yo‘q | **PASS** |
| 11 | Mass assignment (`role`/`roles` qo‘shish) | **PASS** — roles `["USER"]` |
| 12 | Non-admin token admin endpoint’da | **PASS** — 403 |
| 13 | Tampered JWT | **PASS** — 401 |
| 14 | Refresh cookie’siz | **PASS** — 403 (deny) |
| 15 | Unknown path unauthenticated | **PASS** — 401 (deny-by-default) |
| 16 | 404/denied body’da stack trace yo‘q | **PASS** |
| 17–21 | HSTS, CSP, nosniff, X-Frame-Options, Referrer-Policy | **PASS** |
| 22 | HTTP→HTTPS | **PASS** — 301 |
| 23 | Login rate limiting | **PASS** — 12 urinishdan 10 tasi 429 |

IDOR/cross-user va refresh replay E2E’da alohida tekshirilgan
(`r8-business-workflows.spec.ts` ownership/role/notification IDOR, `auth.spec.ts`
revoked refresh). Password reset token reuse backend testlarida qoplangan.

DAST va professional penetration test **bajarilmagan**; bu probe’lar uning o‘rnini bosmaydi.

---

## 9. Container Security

| Tekshiruv | Natija | Dalil |
|---|---|---|
| Non-root execution | **PASS 4/4** | backend uid 101 `vetconnect`; frontend/proxy uid 101 `nginx`; postgres uid 70 |
| Image digest pinning | **PASS** | Dockerfile base image’lar `@sha256:` |
| Trivy image gate (C/H) | **PASS 4/4** | exit 0 |
| Trivy image inventory | **PASS** | 4/4 image 0/0/0/0 |
| Trivy misconfiguration | **PASS** | 5 target 0 CRITICAL/HIGH; proxy/postgres 1 LOW |
| Docker socket exposure | **PASS** | Runtime Compose’da socket mount yo‘q |
| Network isolation | **PASS** | Faqat proxy 80/443 publish |
| PostgreSQL external exposure | **PASS** | `ports` yo‘q |
| Nginx security headers | **PASS** | HSTS, CSP, nosniff, frame, referrer |
| TLS configuration | **PASS (sintaksis)** | TLS 1.2/1.3, self-signed test cert bilan `nginx -t` |
| HTTP→HTTPS | **PASS** | 301 |
| Secret exposure | **PASS** | Repoda real secret yo‘q; env file tashqarida |
| File permissions | **PASS (test)** | Env 600; backup testlari 700/600 |
| Resource limits | **PASS (app)** | 4 service’da mem/cpu limit |
| Restart behavior | **PASS** | 4/4 restart count 0, running |
| Privileged/host namespace | **PASS** | Topilmadi |

CRITICAL/HIGH topilma yo‘q. Scanner gate zaiflashtirilmagan.

---

## 10. Performance

Lokal staging stack, HTTPS proxy orqali, cheklangan hajm:

| Scenario | Requests | Concurrency | Throughput | p50 | p95 | Max | Errors |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/api/v1/health` | 100 | 10 | 151.98 rps | 30.0 ms | 229.5 ms | 245.9 ms | 0 |
| `/api/v1/veterinarians?page=0&size=5` | 20 | 2 | 157.48 rps | 7.8 ms | 11.4 ms | 11.4 ms | 0 |

Resurslar (loaddan keyin): backend 352.8 MiB / 1 GiB, postgres 42.1 MiB /
512 MiB, proxy 12.4 MiB / 128 MiB, frontend 13.5 MiB / 128 MiB; restart 0.
JVM heap, DB connection pool va HTTP error rate metrikalari ochiq emas
(actuator faqat health) — **NOT VERIFIED**. Bu lokal laptop natijasi; real
staging/production benchmark emas.

---

## 11. Backup / Restore

| Tekshiruv | Natija | Dalil |
|---|---|---|
| Backup/ops suite | **PASS** | **168/168**, 0 failed |
| Encryption / wrong key | **PASS** | Suite |
| Checksum / corruption | **PASS** | Suite |
| Retention / offsite receipt | **PASS** | Suite (local adapter/mock) |
| Restore | **PASS** | Suite + DR drill |
| Schema validation | **PASS** | DR drill |
| Data integrity | **PASS** | Content hash, FK orphan tekshiruvi |
| Recovery time | **PASS (synthetic)** | DR drill backup 0.14s, restore 0.10s |
| Real offsite upload | **NOT VERIFIED** | S3/rclone credential yo‘q |
| Production DB | Tegilmadi | Disposable PostgreSQL 16 ishlatildi |

DR drill: **35 checks, 0 failures**. Real staging volume’dagi backup/restore
bajarilmagan; mechanism disposable PostgreSQL’da tekshirildi.

---

## 12. Monitoring / Alerting

| Tekshiruv | Natija | Dalil |
|---|---|---|
| Prometheus config | **PASS** | `promtool check config` |
| Alert rules | **PASS** | 22 rules, 4 groups |
| Alertmanager config | **PASS** | `amtool check-config` |
| Prometheus runtime | **PASS** | Container up, “Server is ready”, 22 rules loaded |
| Alertmanager runtime | **PASS** | Up, config loaded, cluster ready, 0 active alerts |
| Backend metrics | **FAIL / gap** | Faqat `/actuator/health`; JVM/HTTP metrikalar yo‘q |
| PostgreSQL metrics | NOT VERIFIED | postgres-exporter ishga tushirilmadi |
| Container/CPU/RAM metrics | NOT VERIFIED | node-exporter ishga tushirilmadi |
| Grafana dashboards | NOT VERIFIED | Grafana image mavjud emas, stack ishga tushirilmadi |
| Real alert delivery | NOT VERIFIED | Faqat placeholder receiver; real webhook yo‘q |
| Backup failure alert | Config PASS | Rule mavjud; real delivery sinalmagan |

Prometheus target’lari: `prometheus` up; exporter targetlari ishga
tushirilmagani uchun down. Bu application muammosi emas, to‘liq monitoring
stack ishga tushirilmaganining natijasi.

---

## 13. GitHub CI

`gh` CLI va credential yo‘q (R16/R17 natijasi o‘zgargan emas). Lokal tekshiruv:

| Tekshiruv | Natija |
|---|---|
| `actionlint 1.7.12` | **PASS** — exit 0 |
| Workflow YAML parse | **PASS** 4/4 |
| Mutable action tag | 0 |
| Permissions | 4/4 `contents: read` |
| Real GitHub Actions run | **NOT VERIFIED** |

Mavjud oxirgi GitHub run’lari `5fa30cb` committed workflow’lariga tegishli:
Backend/Frontend/E2E success, Container Security failure (`50592415611`).
Joriy uncommitted workflow’lar uchun real run yo‘q. Push/PR qilinmadi.

---

## 14. Regression

| # | Tekshiruv | Natija | Dalil |
|---:|---|---|---|
| 1 | Backend test suite | **PASS** | 612/612 |
| 2 | Frontend typecheck | **PASS** | exit 0 |
| 3 | Frontend tests | **PASS** | 436/436, 65 fayl |
| 4 | Frontend production build | **PASS** | `index-...js 448.97 kB`, gzip 130.59 kB |
| 5 | Docker image build | **PASS 4/4** | Staging stack |
| 6 | Trivy image scan | **PASS** | 0/0/0/0 ×4 |
| 7 | Trivy config scan | **PASS** | 0 C/H |
| 8 | Compose validation | **PASS** | Prod, staging, E2E, monitoring |
| 9 | Liquibase validation | **PASS** | 20 changeset, lock released |
| 10 | Playwright E2E | **PASS (rerun)** | 61 passed + 23 passed rerun; 3 font-network flakes |
| 11 | Backup/ops + DR | **PASS** | 168/168 + 35/35 |
| 12 | `git diff --check` | **PASS** | exit 0 |

Oldingi natijalar bilan farq: backend 612, frontend 436, Trivy 0/0 o‘zgarmagan.
E2E’da 3 ta tashqi font-network flake kuzatildi va qayta run’da o‘tdi.

---

## 15. Known Issues

| # | Muammo | Severity | Holat |
|---|---|---|---|
| 1 | Real staging VPS/DNS/TLS/SSH/credential yo‘q | **Blocker** | NOT VERIFIED |
| 2 | Real GitHub Actions run tasdiqlanmagan | **Blocker** | NOT VERIFIED |
| 3 | Container Security eski run failure sababi noma’lum | O‘rta | Loglar 403 |
| 4 | Branch protection/required checks tasdiqlanmagan | O‘rta | NOT VERIFIED |
| 5 | Offsite backup credential yo‘q | O‘rta | NOT VERIFIED |
| 6 | Real alert receiver yo‘q | O‘rta | NOT VERIFIED |
| 7 | Grafana dashboards live render qilinmagan | O‘rta | NOT VERIFIED |
| 8 | Backend Prometheus metrics yo‘q | O‘rta | Known gap |
| 9 | DAST/pen test yo‘q | O‘rta | Not done |
| 10 | Password reset email delivery `none` | O‘rta | Known |
| 11 | E2E Google Fonts tashqi flake | Past | 3 failures, rerun PASS |
| 12 | CI Node 20 vs lokal Node 24 | Past | Farq |
| 13 | `read_only`, `cap_drop`, `no-new-privileges` yo‘q | Past–o‘rta | Hardening gap |
| 14 | Registry/signing/SBOM yo‘q | O‘rta | Not done |
| 15 | PITR yo‘q, RPO 24h | O‘rta | Backup policy |

---

## 16. User Actions Required

1. Staging VPS, non-root SSH user va yozma deployment ruxsati bering.
2. Domen/subdomain va DNS A record’ni sozlang.
3. TLS sertifikat (`fullchain.pem`, `privkey.pem`) joylashtiring.
4. `/etc/vetconnect/staging.env` faylini mode 600 bilan to‘ldiring
   (qiymatlarni chatga yozmang).
5. GitHub authentication va branch protection uchun ruxsat bering.
6. Offsite backup bucket/credential va alert webhook bering.
7. Staging test accountlarini yaratishga ruxsat bering.
8. DAST/pen test o‘tkazish uchun alohida bosqich tasdiqlang.
9. Password reset uchun email delivery adapter kerakligini hal qiling.

---

## 17. R20 Private Beta Readiness

| Yo‘nalish | Status | Izoh |
|---|---|---|
| Functional readiness | **PASS** | 612 backend + 436 frontend + E2E workflows |
| Security readiness | **PASS WITH LIMITATIONS** | 23/23 API probe, Trivy 0, non-root; DAST yo‘q |
| Infrastructure readiness | **NOT VERIFIED** | Real staging server yo‘q |
| Backup readiness | **PASS WITH LIMITATIONS** | 168/168, DR 35/35; offsite yo‘q |
| Monitoring readiness | **PASS WITH LIMITATIONS** | Prometheus/Alertmanager runtime; Grafana/delivery yo‘q |
| Performance readiness | **PASS WITH LIMITATIONS** | Lokal smoke; real benchmark yo‘q |
| CI/CD readiness | **NOT VERIFIED** | GitHub auth/real runs yo‘q |
| Operational readiness | **NOT VERIFIED** | Real server, secrets, UAT yo‘q |

**R19 yakuniy qarori: READY WITH LIMITATIONS.**
Ilova va konfiguratsiya release candidate sifatida kuchli; ammo real staging deploy,
GitHub CI, offsite backup, alert delivery va governance tasdiqlanmaguncha
production yoki ommaviy launch uchun ruxsat yo‘q.

---

## Changed Files (R19)

R19 doirasida repository fayllari o‘zgartirilmadi; faqat hisobot yaratildi:

| Fayl | O‘zgarish |
|---|---|
| `docs/audit/R19_STAGING_DEPLOYMENT_AND_SECURITY_TESTING_REPORT.md` | **Yangi** |

Test artifactlari (`backend/build`, `frontend/dist`, Playwright `test-results`)
git’da ignored. Lokal Docker konteyner/volume’lar `down -v` bilan tozalandi.

Commit, push, PR, merge, release, registry push va deploy bajarilmadi.
