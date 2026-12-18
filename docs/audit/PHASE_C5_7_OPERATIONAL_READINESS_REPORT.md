# VetConnect — Phase C5.7 Operational Readiness & Security Gap Closure

- **Sana:** 2026-12-18
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`
- **Boshlang'ich HEAD:** `f9f4a1d` ("navbar refactored")
- **Scope:** C5.6.6 inventarizatsiyasida ochiq qolgan operatsion va xavfsizlik bo'shliqlarini yopish. Yangi biznes funksiya qo'shilmadi; microservice, Redis/RabbitMQ/Kubernetes kiritilmadi.
- **Yakuniy verdict:** **PRIVATE BETA READY WITH LIMITATIONS** (batafsil §12)

**Xavfsizlik/cheklovlar:** `.env` o'qilmadi va o'zgartirilmadi. Production credential ishlatilmadi. Hech qanday `reset`, `clean`, `stash`, majburiy checkout yoki boshqa agent ishini bekor qilish bajarilmadi. Barcha Docker/DB sinovlari disposable resurslarda o'tkazildi va mavjud volume'lar (`vetconnect_postgres_data`, `vetconnect_livestock_photos`, `vetconnect-e2e_postgres_data`) saqlandi.

---

## 1. Preflight holati

| Tekshiruv | Natija |
|---|---|
| `git status --short` | Boshlandi toza (0 o'zgarish) |
| `git log -5 --oneline` | `f9f4a1d` navbar refactored; `dc2da5c`; `07c52d7`; `38b0c78`; `b90bb2b` |
| `git diff --stat` | Bo'sh |
| Full inventory | `docs/audit/VETCONNECT_FULL_PROJECT_INVENTORY_AND_STATUS.md` to'liq o'qildi |
| C5.6.6 yakuniy audit | `PHASE_C5_6_6_BOOT4_MIGRATION_FINAL_AUDIT.md` o'qildi |
| C5.6.2–C5.6.5 ochiq cheklovlar | Har bir hisobotdagi "limitations / remaining risks" bo'limlari tekshirildi |
| Parallel agentlar (boshda) | Gradle/Playwright/Vite/Java jarayonlari yo'q edi |
| Parallel agentlar (davomida) | Frontend homepage/karta ishi bo'yicha alohida ish oqimi paydo bo'ldi (13:32–13:57). Uning o'zgarishlari **saqlandi**, hech biri bekor qilinmadi. |

**Eslatma:** C5.6.6 hisobotidagi 522 backend test baseline `07c52d7` ga tegishli. Keyingi parallel commit `f9f4a1d` validator testlarini kengaytirgan, shuning uchun C5.7 boshlanishida baza allaqachon 525 test edi (529 − 4 yangi C5.7 testi).

---

## 2. Finding register

| ID | Finding | Severity | Dalil (file:line) | Turi | Holat |
|---|---|---|---|---|---|
| C57-01 | Real domain/TLS deployment yo'q | High (Limited Prod) | `infrastructure/docker/nginx.prod.conf.template:7-12,44-45`; `docker-compose.prod.yml:128` | Deployment/operator | **BLOCKED BY EXTERNAL REQUIREMENT** |
| C57-02 | Offsite backup provider real emas | High | `scripts/backup/offsite.sh:36-37,107-125`; `scripts/ops/offsite_backup.py:17-32` | Credentials/operator | **BLOCKED BY EXTERNAL REQUIREMENT** (workflow mock S3 bilan tekshirildi) |
| C57-03 | Backup scheduler yoqilmagan | Medium | `scripts/ops/install-schedulers.sh:118-122`; `systemctl list-timers 'vetconnect-*'` → 0 | Deployment/operator | **IMPLEMENTED, NOT OPERATIONALLY VERIFIED** |
| C57-04 | Monitoring/alerting real muhitda ishlamaydi | Medium | `infrastructure/monitoring/prometheus.yml:13-42`; `alertmanager.yml:1-15`; `docker ps` da monitoring yo'q | Deployment/operator | **IMPLEMENTED, NOT OPERATIONALLY VERIFIED** |
| C57-05 | CSP header yo'q | Medium | Avval `nginx.prod.conf.template:54-57` da yo'q edi; `frontend/index.html:11-16` Google Fonts ishlatadi | Code/config | **FIXED AND VERIFIED** (nginx + brauzer, §4) |
| C57-06 | Upload rasmlarida EXIF/GPS saqlanishi | Medium | `LivestockPhotoContentValidator.java` (JPEG/PNG re-encode bor edi; WebP passthrough; dimension limit yo'q) | Code | **FIXED AND VERIFIED** (§3) |
| C57-07 | Liquibase 4→5 production checksum compatibility tekshirilmagan | Medium | `PHASE_C5_6_4...REPORT.md:154,346` | Production DB nusxasi | **BLOCKED BY EXTERNAL REQUIREMENT** |
| C57-08 | Container image vulnerability scan yo'q | Low–Medium | `backend/Dockerfile:11,14`; `frontend/Dockerfile:15`; hostda Trivy/Grype yo'q, `docker scout` login talab qiladi | Tooling/network | **BLOCKED BY EXTERNAL REQUIREMENT** |
| C57-09 | Load/soak test bajarilmagan | Medium | Inventory §11.2 (595-597) | Staging/host | **DOCUMENTED / DEFERRED** |
| C57-10 | DAST/pentest bajarilmagan | Medium | Inventory §13 R-09 (632) | Staging/tooling | **BLOCKED BY EXTERNAL REQUIREMENT** |
| C57-11 | Rate limiter replica'lar o'rtasida umumiy emas | Medium | `shared/ratelimit/InMemoryRateLimiter.java:17-21` | Architecture | **DOCUMENTED / DEFERRED** (Redis qo'shish taqiqlangan) |
| C57-12 | Image digest pinning va to'liq container hardening yo'q | Low | `docker-compose.prod.yml:20,113` (tag, digest emas) | Deployment | **DOCUMENTED / DEFERRED** |
| C57-13 | Zod JIT strict CSP ostida `eval` probe qiladi | Medium | `frontend/src/main.tsx` (fix); `zod/v4/core/util.js:219` | Code | **FIXED AND VERIFIED** isolated brauzer testida; to'liq app testi §4 |
| C57-14 | Frontend main chunk >500 kB | Low | `npm run build` warning (766 kB / ~210 kB gzip) | Performance | **DOCUMENTED / DEFERRED** |
| C57-15 | Upload integration testlari soxta rasm baytlaridan foydalangan | Low | `LivestockApiIntegrationTest.java:30`; `PhotoStorageSecurityE2ETest.java:54`; `CrossModuleBlockingE2ETest.java:235` | Test code | **FIXED** (§3.3) |

---

## 3. C5.7.1 — Upload image privacy

### 3.1 Oldingi holat

- `LivestockPhotoContentValidator` magic bytes va declared MIME ni tekshirardi, JPEG/PNG ni Thumbnailator orqali qayta kodlab metadata'ni olib tashlardi.
- **Gap 1:** WebP hech qanday qayta ishlanmasdan, o'zgarishsiz saqlanardi (`stripMetadata` WebP branch). WebP RIFF konteynerida `EXIF` va `XMP ` chunk'lari GPS bilan saqlanishi mumkin.
- **Gap 2:** o'lcham (dimension) chegarasi yo'q edi: 5 MB ichida juda katta piksel sonli rasm dekodlashda xotirani tugatishi mumkin edi (decompression bomb).
- Original fayl public storage'ga tushmaydi: `LocalLivestockPhotoStorageAdapter` server-generatsiya UUID key ishlatadi, `resolveInsideRoot` path traversal'ni to'sadi (`LocalLivestockPhotoStorageAdapter.java:51-74,113-120`). Rasm faqat avtorizatsiyalangan endpoint orqali beriladi (`PublicLivestockController.java:70-87`, `LivestockListingService.java:284-301`).

### 3.2 Kiritilgan o'zgarish

`backend/src/main/java/com/vetconnect/livestock/application/LivestockPhotoContentValidator.java`:

- `MAX_DIMENSION = 8192`, `MAX_PIXELS = 25_000_000` (25 MP) qo'shildi.
- `assertDimensionsWithinLimits(...)` har qanday to'liq dekoddan **oldin** ishlaydi:
  - JPEG: SOF markerlaridan width/height;
  - PNG: IHDR;
  - WebP: VP8X / VP8 / VP8L headerlaridan.
- WebP uchun `stripWebpMetadata(...)`: RIFF chunk'lar bo'ylab yurib `EXIF` va `XMP ` chunk'larini olib tashlaydi, `VP8X` feature flag'larini (0x08 EXIF, 0x04 XMP) tozalaydi va RIFF size'ni qayta yozadi. Metadata bo'lmasa fayl o'zgarishsiz qaytadi.
- JPEG/PNG re-encode, MIME/magic-byte tekshiruvi va 5 MB limit avvalgidek saqlandi.

### 3.3 Test o'zgarishlari

- `LivestockPhotoContentValidatorTest`: +4 test (WebP EXIF/XMP stripping, PNG pixel-limit, PNG side-limit, JPEG side-limit). WebP 1x4 fixture haqiqiy RIFF o'lchamlariga moslandi.
- Upload integration testlari endi haqiqiy dekodlanadigan 4x4 PNG ishlatadi (`TestImageFixtures.png`). Sabab: re-encode bosqichi 14 baytli soxta "PNG signature" ni to'g'ri rad etadi; eski fixture haqiqiy rasm emas edi.

### 3.4 Qabul mezonlari

| Mezon | Natija |
|---|---|
| EXIF/GPS JPEG/PNG dan olib tashlanadi | PASS (mavjud re-encode + unit testlar) |
| WebP EXIF/XMP olib tashlanadi | PASS (yangi implementatsiya + unit test) |
| Dimension/decompression bomb chegarasi | PASS (8192 px / 25 MP, unit testlar) |
| MIME va haqiqiy format mosligi | PASS (mavjud tekshiruv) |
| 5 MB limit saqlanadi | PASS |
| Original public storage'ga chiqmaydi | PASS (private volume + avtorizatsiyalangan serving) |
| Photo oqimi va authorization buzilmaydi | PASS (backend full suite + Playwright) |

**Holat: FIXED AND VERIFIED.**

---

## 4. C5.7.2 — Content Security Policy

### 4.1 Oldingi holat

`nginx.prod.conf.template` da HSTS, nosniff, X-Frame-Options va Referrer-Policy bor edi, ammo `Content-Security-Policy` yo'q edi. `frontend/index.html` Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) yuklaydi.

### 4.2 Qo'llangan siyosat

`nginx.prod.conf.template:71` ga qo'shildi:

```
default-src 'self'; base-uri 'self'; object-src 'none';
frame-ancestors 'none'; form-action 'self';
script-src 'self';
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com data:;
img-src 'self' data: blob:; connect-src 'self';
manifest-src 'self'; worker-src 'self' blob:;
upgrade-insecure-requests
```

- `unsafe-eval` **qo'shilmadi**.
- `style-src 'unsafe-inline'` zarurati: `frontend/src` da 10 ta `style={{...}}` inline style (animatsiya delay, chart ranglari, loading) va Radix komponentlarining inline style'lari mavjud. Xavf hujjatlashtirildi: faqat CSS injection, `script-src` qat'iy qoladi.
- Google Fonts ikkala origin bilan ruxsat etildi.
- Report-Only rejimiga o'tish yo'li nginx izohida ko'rsatilgan (`report-uri` collector qo'shish bilan).

### 4.3 Ziddiyat va tuzatish (Zod)

Brauzerda CSP ostida tekshirilganda `script-src` bo'yicha `eval` bloklanishi aniqlandi. Sabab: Zod 4 JIT kompilyatori `new Function` probe qiladi (xato ushlanadi, lekin brauzer baribir `securitypolicyviolation` hodisasini yuboradi). `unsafe-eval` qo'shish o'rniga `frontend/src/main.tsx` da:

```ts
import { z } from 'zod';
z.config({ jitless: true });
```

Isolated brauzer testi (nginx + real CSP + Zod schema parse): `{"output":"{\"name\":\"ok\"}","violations":[]}`.

### 4.4 Verifikatsiya

| Tekshiruv | Natija |
|---|---|
| `nginx -t` (nginx:1.27-alpine, envsubst + disposable self-signed cert) | PASS |
| Build `dist/index.html` inline script yo'q | PASS — faqat `<script type="module" src="/assets/index-*.js">` |
| Tashqi resurslar | Faqat Google Fonts originlari |
| Brauzer CSP violations (production dist, real CSP header) | PASS — `/login` UI render bo'ldi, **0 violation**. Zod `jitless` konfiguratsiyasi `main.tsx` dan oldingi modulda (`app/zod-config.ts`) qo'llanadi, chunki ES import'lar app grafigidan oldin bajariladi. |

**Holat: FIXED AND VERIFIED.**

---

## 5. C5.7.3 — Container image security

| Tekshiruv | Natija |
|---|---|
| Backend runtime | `eclipse-temurin:21-jre-alpine`, non-root `vetconnect` (`backend/Dockerfile:11-22`) |
| Frontend runtime | `nginx:1.27-alpine` (`frontend/Dockerfile:15-19`) |
| Build artifact'lar image'da | `.dockerignore` `backend/build`, `.gradle`, `frontend/node_modules`, `dist`, `.env*` ni chiqaradi |
| Trivy | Hostda yo'q; `aquasec/trivy` image pull tarmoq sabab 10 daqiqada tugamadi |
| Grype | Hostda yo'q |
| Docker Scout | Mavjud, ammo `Log in with your Docker ID` talab qiladi |

**Xulosa:** CVE scan **bajarilmadi**; natijani "clean" deb belgilash uchun dalil yo'q. Bu tashqi tooling/network/registry auth talab qiladi. `OSV` dependency scan (Java/npm) clean — bu image OS package'larini qoplamaydi.

**Holat: BLOCKED BY EXTERNAL REQUIREMENT.**

---

## 6. C5.7.4 — Backup operational readiness

### 6.1 Audit

- Kanonik yo'l: `scripts/ops/backup-job.sh` (backup → verify → retention → optional offsite → alert).
- Offsite `scripts/backup/offsite.sh` orqali: `local`, `rclone`, `s3` adapterlari; S3 transport `scripts/ops/offsite_backup.py` (stdlib SigV4, TLS, retry).
- `ENCRYPTION_MODE=none` **rad etiladi** (`offsite.sh:58-60`).
- Upload faqat `BACKUP_STATUS=SUCCESS` bo'lganda (`offsite.sh:171-174`).
- Receipt faqat remote SHA-256 qayta o'qib tasdiqlangach yoziladi (`offsite.sh:188-212`).
- Retention `--require-offsite` bilan faqat verified offsite nusxani o'chiradi.
- Scheduler: systemd unit/timer template'lari `install-schedulers.sh` orqali render qilinadi; `--enable` root talab qiladi.

### 6.2 Disposable verification

`bash scripts/ops/tests/run-tests.sh` (disposable PostgreSQL 16, mock HTTP/S3, yangi volume'lar):

```
RESULT: tests=161 passed=161 failed=0
```

Qamrov: backup manifest/checksum, lock, disk guard, failure path, restore, corruption/tamper rejection, uploads restore va traversal rejection, retention, **offsite local + S3 mock upload/verify/fetch**, encryption majburiyligi, plaintext rad etilishi, non-SUCCESS upload rad etilishi, scheduler unit rendering, monitoring status contract.

### 6.3 Qolgan gap

Real S3 provider, bucket, credential va production-scale restore drill **yo'q**; timer hostda o'rnatilmagan (`systemctl list-timers 'vetconnect-*'` → 0). Bular operator resurslarini talab qiladi.

**Holat:** workflow **VERIFIED (mock/disposable)**, real provider va enabled scheduler uchun **BLOCKED BY EXTERNAL REQUIREMENT / NOT OPERATIONALLY VERIFIED**.

---

## 7. C5.7.5 — Monitoring readiness

### 7.1 Audit

- `prometheus.yml`: Prometheus o'zi, node-exporter, postgres-exporter va blackbox (backend actuator, frontend, proxy health).
- `alerts.yml`: BackendDown, DatabaseDown, ContainerRestarted, High5xx, High429, AuthFailureSpike, BackupFailed, BackupOlderThanRPO, BackupMetricsMissing, DiskWarning/Critical, UploadsUnavailable.
- `alertmanager.yml`: webhook URL fayl orqali (`url_file`), repo'da secret yo'q.
- Monitoring Compose faqat `expose` ishlatadi, public port yo'q; production network'ga external sifatida ulanadi.
- `collect-metrics.sh` backup status, RPO, disk, uploads, DB, backend health, nginx 5xx/429/auth counters va container health/restart metrikalarini beradi.

### 7.2 Kiritilgan yaxshilanish

`alerts.yml` ga qo'shildi: **FrontendDown**, **ProxyDown**, **ContainerUnhealthy**.

### 7.3 Verifikatsiya

| Tekshiruv | Natija |
|---|---|
| Barcha monitoring YAML fayllari `yaml.safe_load` | PASS |
| `docker compose ... config -q` (monitoring) | PASS |
| Backup/monitoring status contract (collect-metrics) | PASS (ops suite) |
| Prometheus/Alertmanager real ishga tushirish va alert delivery | **Bajarilmadi** — stack hostda ishlamayapti, real webhook yo'q |

**Holat: IMPLEMENTED, NOT OPERATIONALLY VERIFIED.**

---

## 8. C5.7.6 va qo'shimcha regressiya natijalari

### 8.1 Backend (bitta Gradle jarayoni, `--no-daemon --max-workers=1`)

| Metrika | Natija |
|---|---|
| Test classlari | **77** |
| Testlar | **529** |
| Passed | **529** |
| Failed / Errors / Skipped | **0 / 0 / 0** |
| Buyruq | `./gradlew cleanTest test --no-daemon --max-workers=1` |
| Natija | **BUILD SUCCESSFUL** (4m 13s) |

Baseline bilan taqqoslash (C5.6.6 = 522):

- `f9f4a1d` parallel commit validator testlarini kengaytirgan: **+3** (522 → 525).
- C5.7 WebP va dimension testlari: **+4** (525 → 529).
- Hech qanday test o'chirilmadi, skip qilinmadi yoki zaiflashtirilmadi.

### 8.2 Frontend

| Tekshiruv | Natija |
|---|---|
| Vitest (parallel frontend ishi bilan birlashgan daraxt) | **56 files / 376 tests passed** (dastlabki, parallel ishgacha: 53/369) |
| `tsc -b --noEmit` | **PASS** |
| `vite build` | **PASS** (chunk >500 kB warning saqlanadi) |

### 8.3 Playwright E2E

- Disposable stack: `vetconnect-e2e-c57` (yangi volume'lar, keyin `down -v` bilan faqat shu loyiha o'chirildi).
- Yakuniy toza full run: **61 passed, 3 skipped, 0 failed** (`PLAYWRIGHT_EXIT=0`).
- 3 skip dizayn bo'yicha: mobile nav testi faqat ≤768 px viewport'larda ishlaydi.
- Birinchi runlarda 3 ta flake (login cold-start timeout) kuzatildi; `--last-failed` da 3/3 pass bo'ldi, keyin full run toza o'tdi.

### 8.4 OSV dependency scan

| Scan | Koordinatalar | Natija |
|---|---|---|
| Production | 109 | No known advisories |
| Development/test | 158 | No known advisories |

`SCA GATE PASSED` (exit 0). Suppression fayli bo'sh.

### 8.5 Ops/backup test suite

`scripts/ops/tests/run-tests.sh`: **161/161 passed**.

### 8.6 Compose va Nginx

| Tekshiruv | Natija |
|---|---|
| `docker compose -f docker-compose.prod.yml config -q` (placeholder env) | PASS |
| `docker compose -f docker-compose.yml config -q` | PASS |
| `docker compose -f infrastructure/monitoring/docker-compose.monitoring.yml config -q` | PASS |
| `nginx -t` production template (CSP bilan) | PASS |
| `git diff --check` | PASS |

### 8.7 Container scan

**BLOCKED** (§5) — Trivy/Grype yo'q, Docker Scout login talab qiladi, tarmoq pull'i tugamadi.

---

## 9. O'zgartirilgan fayllar (C5.7 ish oqimi)

Backend:
- `backend/src/main/java/com/vetconnect/livestock/application/LivestockPhotoContentValidator.java`
- `backend/src/test/java/com/vetconnect/livestock/application/LivestockPhotoContentValidatorTest.java`
- `backend/src/test/java/com/vetconnect/integration/TestImageFixtures.java` (yangi)
- `backend/src/test/java/com/vetconnect/integration/LivestockApiIntegrationTest.java`
- `backend/src/test/java/com/vetconnect/integration/PhotoStorageSecurityE2ETest.java`
- `backend/src/test/java/com/vetconnect/integration/CrossModuleBlockingE2ETest.java`

Frontend:
- `frontend/src/main.tsx` (Zod `jitless`)

Infratuzilma:
- `infrastructure/docker/nginx.prod.conf.template` (CSP)
- `infrastructure/monitoring/alerts.yml` (FrontendDown, ProxyDown, ContainerUnhealthy)

Hujjat:
- `docs/audit/PHASE_C5_7_OPERATIONAL_READINESS_REPORT.md` (shu hisobot)

**Eslatma:** `frontend/tsconfig.app.tsbuildinfo` — tracked, generatsiya qilinadigan TypeScript build artefakti; frontend build/typecheck uni yangilaydi, mazmuni manba o'zgarishi emas.

**Boshqa agent ishi (tegilmadi):** `frontend/src/pages/home/*`, `frontend/src/widgets/*-card/*`, `frontend/src/shared/i18n/messages.ts`, `frontend/src/app/*.test.tsx`, `docs/audit/HOMEPAGE_VETERINARIAN_PHARMACY_PREVIEW_REPORT.md` va h.k.

---

## 10. Yakuniy frontend qayta tekshiruvi

Parallel homepage/karta ish oqimi tugagandan keyingi birlashgan daraxtda:

| Tekshiruv | Natija |
|---|---|
| Vitest | **56 files / 376 tests passed** |
| TypeScript typecheck | **PASS** |
| Production build | **PASS** (main chunk >500 kB warning) |
| CSP brauzer testi (real CSP, production dist) | **PASS** — 0 violation, login UI render |
| Playwright E2E (izolyatsiyalangan backend, port 5199) | **50 passed, 11 failed, 3 skipped** |

Playwright izohi:

- Parallel ishdan **oldingi** daraxtda toza full run **61 passed / 3 skipped / 0 failed** bo'lgan (C5.6.6 bilan bir xil).
- Birlashgan daraxtdagi 11 failure parallel homepage/karta ishiga tegishli:
  - homepage `img` elementlarida React `fetchPriority` prop warning'i;
  - tablet/mobile viewport'larda gorizontal overflow (`div#root`, header/container);
  - ikkita admin testi ham shu console-error diagnostikasi sabab yiqilgan.
- C5.7 backend, CSP yoki upload o'zgarishlariga aloqador birorta failure yo'q. Bu frontend ish oqimi hali to'liq yashil emas; uning tuzatishi o'z egasiga tegishli va biz uning fayllarini o'zgartirmadik.

---

## 11. Qolgan operational blockerlar

1. **Real TLS/domain** — sertifikat, DNS va production host kerak (C57-01).
2. **Real offsite S3 provider** — bucket, least-privilege credential, production-scale restore drill (C57-02).
3. **Backup timer'larini o'rnatish/yoqish** va birinchi real runni kuzatish (C57-03).
4. **Monitoring stack'ni ishga tushirish** va real alert delivery'ni isbotlash (C57-04).
5. **Liquibase 5 checksum compatibility** — sanitized production DB nusxasida sinash (C57-07).
6. **Container image scan** va digest pinning/hardening (C57-08, C57-12).
7. **Load/soak test** va **DAST/pentest** (C57-09, C57-10).
8. **Ko'p replica uchun shared rate limiter** — hozirgi cheklovda Redis qo'shilmadi (C57-11).
9. Frontend main chunk >500 kB (C57-14).

---

## 12. Readiness qarori

| Target | Qaror | Asos |
|---|---|---|
| **Development** | **READY (C5.7 scope)** | Backend 529/529, frontend 376/376, typecheck, build, CSP browser check, OSV clean, ops suite 161/161. E2E: parallel ishgacha 61/3 toza; birlashgan daraxtda 50/11/3 — 11 failure parallel homepage ishida (C5.7 ga aloqasiz). |
| **Private Beta** | **READY WITH LIMITATIONS** | Auth/RBAC/CSRF/rate limit/moderation/backup workflow tekshirilgan. CSP va upload metadata gap'lari yopildi. Cheklovlar: TLS operator proxy'siga bog'liq, scheduler/offsite/alerting hali operatsion emas, in-memory rate limit, load/DAST yo'q. Invite-only kichik ekspozitsiya uchun maqbul, agar yuqoridagi risklar qabul qilinsa. |
| **Limited Production** | **NOT READY** | TLS, real offsite backup, enabled scheduler, live monitoring/alert delivery, production-scale restore drill, load test, Liquibase checksum verification va shared rate limiter hal qilinmagan. |
| **Public Production** | **NOT READY** | Limited Production blockerlari + DAST/pentest, image scan/digest pinning/hardening, CSP runtime kuzatuvi va boshqa hardening talablari. |

**Yakuniy xulosa:** C5.7 doirasida kodda tuzatilishi mumkin bo'lgan ikkita asosiy xavfsizlik gap'i (CSP va upload metadata/dimension) yopildi va dalillar bilan tekshirildi. Operatsion tayyorlikning qolgan qismi tashqi resurslar (domain/TLS, S3, production host, staging, scanner) va operator harakatlarini talab qiladi; ular bajarilmagan holda "fixed" deb belgilanmadi.
