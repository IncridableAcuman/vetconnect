# VetConnect — R11 CI/CD Security & Release Automation

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `5fa30cb`
- **Yakuniy qaror:** **PASS WITH LIMITATIONS**

> Workflow’lar talablarga moslashtirildi va lokal muhitda YAML parse, Compose
> konfiguratsiyasi, backend/frontend testlari, Docker build, Trivy gate skripti
> hamda Playwright test ro‘yxati orqali tekshirildi. GitHub Actions’da real
> execution bajarilmagan, shuning uchun CI run natijalarini PASS deb
> belgilamayman.

---

## 1. Initial project state

Sessiya boshidagi holat:

- Git: `main...origin/main`, HEAD `5fa30cb`, working tree toza edi.
- `.github/workflows/` da 4 ta workflow mavjud edi:
  `backend-security.yml`, `frontend-ci.yml`, `e2e.yml`, `container-security.yml`.
- Ular R11 talablarini qisman qoplar edi; quyidagi bo‘shliqlar aniqlandi:
  - Backend CI’da alohida `compileJava compileTestJava` step yo‘q edi.
  - Frontend CI Vitest natijasini artifact sifatida saqlamas edi; production dependency audit yo‘q edi.
  - E2E workflow faqat desktop R8 spec’ini yurgizar, responsive project’larni yurgizmas edi; HTML report yo‘q edi.
  - Container workflow’da Docker layer caching, image metadata, build tag, misconfiguration scan, MEDIUM inventar va build log artifact yo‘q edi.
  - Trivy faqat `CRITICAL,HIGH` skan qilar edi; to‘liq severity inventar yo‘q edi.
  - Release artifactlar bo‘yicha yagona retention siyosati hujjatlashtirilmagan edi.
- Docker 29.1.5 ishlayapti; lokal `postgres:16-alpine`, `nginx:alpine` va
  `aquasec/trivy:0.77.0` image’lari mavjud edi.
- R8, R9, R10 hisobotlari o‘qildi. Oldingi natijalar mustaqil qayta tekshirildi:
  - Backend: **612/612 PASS**.
  - Frontend: **436/436 PASS**.
  - R8: real Chromium’da 3/3 R8 business workflow PASS (oldingi run).
  - R10: 4 ta production image’da 0 CRITICAL/HIGH/MEDIUM.
- `.env`, token va production secret’lar o‘qilmadi.
- `git reset`, `git clean`, `git stash` ishlatilmadi.
- Boshqa agentlarning infrastruktura fayllaridagi o‘zgarishlari (digest pinning)
  saqlandi va tegilmadi; ular quyida alohida ko‘rsatilgan.

---

## 2. Mavjud CI/CD holati (R11 boshida)

| Workflow | Vazifa | R11 gacha holat |
|---|---|---|
| `backend-security.yml` | Backend testlari + OSV SCA | Mavjud; compile step va log artifact yo‘q |
| `frontend-ci.yml` | Node 20 typecheck/test/build | Mavjud; Vitest report va npm audit yo‘q |
| `e2e.yml` | R8 Playwright + isolated backend | Mavjud; faqat desktop, HTML report yo‘q |
| `container-security.yml` | 4 image build + Trivy | Mavjud; cache/metadata/misconfig/MEDIUM yo‘q |
| `docker-compose.e2e.yml` | E2E-only override | Mavjud (commit qilingan) |
| Release/push/deploy workflow | — | Yo‘q (registry credential mavjud emas) |

GitHub Actions repository settings (branch protection, required checks) lokal
muhitda tekshirilmaydi.

---

## 3. O‘zgartirilgan fayllar

### R11 sessiyasida o‘zgartirilgan workflow’lar

| Fayl | O‘zgarish |
|---|---|
| `.github/workflows/backend-security.yml` | Alohida `compileJava compileTestJava`; testlar Testcontainers izolyatsiyasi izohi bilan; build log artifact; SCA log artifact; timeout va concurrency |
| `.github/workflows/frontend-ci.yml` | Node 20; `npm audit --omit=dev --audit-level=high`; Vitest JUnit report (`reports/vitest-junit.xml`); log artifact; `git show --check` qo‘shildi |
| `.github/workflows/e2e.yml` | Isolated stack reset; desktop R8 step; responsive `laptop-1280/tablet-1024/tablet-768/mobile-390` step; alohida HTML report va `--output`; backend log capture; cleanup `if: always()` |
| `.github/workflows/container-security.yml` | Buildx GHA layer cache; build tag `ci-<sha12>`; OCI label’lar; `docker image inspect` metadata; Trivy gate C/H fail-closed; to‘liq C/H/M/L JSON+SARIF; misconfiguration JSON+SARIF; CRITICAL misconfig gate; barcha loglar artifact; Trivy image digest bilan pin qilindi |

### Boshqa agentlar tomonidan kiritilgan va saqlab qolingan o‘zgarishlar

| Fayl | O‘zgarish |
|---|---|
| `backend/Dockerfile` | `eclipse-temurin:21-jdk-alpine` va `21-jre-alpine` digest’ga pin qilindi |
| `frontend/Dockerfile` | `node:22-alpine` va `nginxinc/nginx-unprivileged:alpine` digest’ga pin qilindi |
| `infrastructure/docker/nginx.Dockerfile` | `nginx:alpine` digest’ga pin qilindi |
| `infrastructure/docker/postgres.Dockerfile` | `postgres:16-alpine` digest’ga pin qilindi (PostgreSQL major 16 saqlangan) |
| `docker-compose.yml` | `postgres:16-alpine` digest’ga pin qilindi |
| `infrastructure/monitoring/docker-compose.monitoring.yml` | Monitoring image’lari digest’ga pin qilindi (R11 doirasidan tashqari, saqlab qolindi) |
| `docs/deployment/DOCKER_IMAGE_UPDATE_POLICY.md` | **Yangi** — image digest yangilash siyosati hujjati (boshqa agent ishi, saqlab qolindi) |

Business logic, API contract va database schema o‘zgartirilmadi.

---

## 4. Backend pipeline

`backend-security.yml` → `tests` job:

- Java 21 (`actions/setup-java@v4`, Temurin).
- Gradle dependency caching (`gradle/actions/setup-gradle@v4`).
- `./gradlew --no-daemon compileJava compileTestJava`.
- `./gradlew --no-daemon test --max-workers=1`.
- Integration testlar `AbstractPostgresIntegrationTest` orqali Testcontainers
  yordamida alohida `postgres:16-alpine` konteyner ishga tushiradi. Job’ga
  tashqi yoki production DB credential’lari berilmaydi.
- Test reportlari (`backend/build/reports/tests/test`,
  `backend/build/test-results/test`) `backend-test-reports` artifact sifatida
  saqlanadi (retention 14 kun).
- Build loglar `backend-build-logs` artifact sifatida saqlanadi (14 kun).
- Har qanday compile/test xatosi job’ni fail qiladi.
- Mavjud `sca` job (OSV dependency gate) saqlangan; uning logi
  `backend-sca-log` artifact sifatida saqlanadi.

Lokal tasdiq: compile exit 0; `cleanTest test --max-workers=1` **BUILD SUCCESSFUL
(5m 25s)**; **91 klass / 612 test / 0 failure / 0 error / 0 skipped**.

---

## 5. Frontend pipeline

`frontend-ci.yml` → `frontend` job:

- Node.js 20 (`actions/setup-node@v4`, npm cache).
- `npm ci`.
- `npm audit --omit=dev --audit-level=high` (lokalda 0 vulnerability).
- `npm run typecheck`.
- `npm test -- --reporter=default --reporter=junit --outputFile=reports/vitest-junit.xml`.
- `npm run build`.
- Artifactlar:
  - `frontend-test-report` (Vitest JUnit XML, 14 kun).
  - `frontend-build-logs` (npm ci/audit/typecheck/test/build loglari, 14 kun).
  - `frontend-dist` (production build, 14 kun).
- Har qanday step xatosi job’ni fail qiladi.
- `repository-checks` job: `git diff --check` va `git show --check --format= HEAD`.

Lokal tasdiq (Node v24.13.0 bilan; CI’da Node 20 belgilangan):
typecheck exit 0; **Vitest 436 test / 0 failure / 0 error**; production build
exit 0 (main chunk `448.97 kB`, gzip `130.59 kB`); `npm audit --omit=dev
--audit-level=high` → 0 vulnerabilities.

Cheklov: lokal Node 24 va CI Node 20 farqi; CI’da Node 20 bilan real run
bajarilmagan.

---

## 6. Playwright E2E pipeline

`e2e.yml`:

- Workflow-level test-only env qiymatlari; production secret ishlatilmaydi.
- Isolated Compose project `vetconnect-e2e`, test DB `vetconnect_e2e`
  (port 55432), isolated backend port 58080.
- Stack avval `down -v` bilan tozalanadi, keyin `up -d --build postgres backend`
  va health tekshiruvi (`/actuator/health` = UP).
- Playwright Chromium `--with-deps chromium` o‘rnatiladi.
- Frontend Vite server Playwright `webServer` orqali 5173 portda ko‘tariladi.
- Desktop step:
  `--project=desktop --reporter=list,html --output=e2e/test-results/r8 e2e/r8-business-workflows.spec.ts`
  (`PLAYWRIGHT_HTML_REPORT=playwright-report/r8`).
- Responsive step:
  `--project=laptop-1280 --project=tablet-1024 --project=tablet-768 --project=mobile-390 --reporter=list,html --output=e2e/test-results/responsive e2e/responsive`
  (`PLAYWRIGHT_HTML_REPORT=playwright-report/responsive`).
- Artifactlar: `playwright-r8-results` (test-results, screenshot/trace,
  HTML report) va `e2e-logs` (backend loglari); retention 14 kun.
- Cleanup `if: always()` bilan faqat `vetconnect-e2e` project va uning
  volume’lariga `down -v` qiladi. Developer yoki production ma’lumotlariga
  tegmaydi.

Playwright konfiguratsiya validatsiyasi (`npx playwright test --list`):
**67 test / 9 fayl** — desktop 35, `laptop-1280` 8, `tablet-1024` 8,
`tablet-768` 8, `mobile-390` 8. Workflow shu loyihalardan desktop R8 (3 test) va
responsive (32 test) ni tanlaydi.

Cheklov: E2E’ning R11 workflow orqali haqiqiy Chromium runi bu sessiyada
bajarilmadi (GitHub Actions runner yo‘q; oldingi R8 runi real Chromium’da 3/3
PASS bo‘lgan). Workflow E2E’ni alohida ish oqimi sifatida tashkil qiladi.

---

## 7. Docker build pipeline

`container-security.yml`:

- Buildx (`docker/setup-buildx-action@v3`).
- 4 ta image ketma-ket build qilinadi:
  - `vetconnect-prod-backend`
  - `vetconnect-prod-frontend`
  - `vetconnect-prod-proxy`
  - `vetconnect-prod-postgres`
- Har bir image ikkita tag bilan build qilinadi:
  `vetconnect-prod-<name>:ci-<sha12>` va `:ci`.
- OCI label’lar: source, revision, version, title.
- Layer caching: `--cache-from type=gha,scope=<name>` va
  `--cache-to type=gha,mode=max,scope=<name>`.
- Build loglar `ci-logs/docker-build-<name>.log` ga yoziladi va
  `container-build-logs` artifact sifatida saqlanadi.
- Har bir image uchun `docker image inspect` JSON va matn metadata
  `image-metadata/` ga yoziladi (`docker-image-metadata` artifact, 14 kun).
- Build xatosi job’ni darhol to‘xtatadi; keyingi scan/release bosqichi
  bajarilmaydi.
- Reproducible build baholash: Dockerfile’lar digest-pinned base image’lardan
  foydalanadi va `apk upgrade --no-cache` ishlatadi; biroq Alpine repository
  paket versiyalari vaqt bilan o‘zgarishi, build timestamp’lari hamda npm/Gradle
  dependency resolution tufayli bit-identical reproducibility kafolatlanmaydi.
  To‘liq reproducibility uchun barcha paketlarni pin qilish va
  `SOURCE_DATE_EPOCH`/deterministic build qo‘shimcha loyiha talab qiladi.
- Registry credential mavjud deb hisoblanmadi. Image push, signing, SBOM yoki
  provenance yaratilmadi.

Lokal tasdiq: 4/4 image `:r11` tag bilan muvaffaqiyatli build qilindi (backend
576 MB, frontend 116 MB, proxy 105 MB, postgres 439 MB) va keyin `:ci` ga
retag qilindi. GHA cache backend’i (`type=gha`) lokal muhitda tekshirilmaydi.

---

## 8. Trivy security gate

- Scanner: `aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36`
  (digest tekshirilgan).
- Image gate:
  - `--severity CRITICAL,HIGH --exit-code 1 --format json` — fail-closed.
  - Report mavjudligi va JSON validligi tekshiriladi; Trivy DB yuklanishi yoki
    scan xatosi non-zero exit yoki yo‘q report orqali job’ni fail qiladi.
  - `--ignore-unfixed` ishlatilmaydi.
  - `.trivyignore` yaratilmadi.
- To‘liq inventar:
  - `--severity CRITICAL,HIGH,MEDIUM,LOW` JSON va SARIF.
  - OS paketlari va application dependency’lar image scan tarkibida
    tekshiriladi (backend image ichidagi fat JAR `Java/jar` target sifatida
    skan qilinadi; frontend runtime image’da npm dependency yo‘q, dependency
    gate `npm audit` orqali frontend CI’da bajariladi).
  - Severity summary logda chiqariladi.
- Misconfiguration scan:
  - `trivy config` 5 ta target ustida: 4 Dockerfile va
    `docker-compose.prod.yml`; har biri uchun JSON va SARIF.
  - CRITICAL misconfiguration topilsa job fail bo‘ladi.
- Timeout yoki DB xatolari yashirilmaydi (`set -euo pipefail`, exit code va
  report validligi tekshiruvi, `tee` orqali log).
- Artifactlar: `trivy-reports` (JSON + SARIF + config), retention **30 kun**.

### Lokal validatsiya (workflow skripti aynan ajratib olinib bajarildi)

- Yaratilgan 4 image (`:ci`, `:r11`) ustida skript **exit 0**.
- Image inventar natijasi:

| Image | CRITICAL | HIGH | MEDIUM | LOW |
|---|---:|---:|---:|---:|
| backend | 0 | 0 | 0 | 0 |
| frontend | 0 | 0 | 0 | 0 |
| proxy | 0 | 0 | 0 | 0 |
| postgres | 0 | 0 | 0 | 0 |

- R10 natijalari bilan taqqoslash: R10 yakunida 4 image’da 0/0/0; R11 qayta
  skani ham 0/0/0/0 ni tasdiqladi.
- Misconfiguration natijalari:

| Target | CRITICAL | HIGH | MEDIUM | LOW |
|---|---:|---:|---:|---:|
| `backend/Dockerfile` | 0 | 0 | 0 | 0 |
| `frontend/Dockerfile` | 0 | 0 | 0 | 0 |
| `infrastructure/docker/nginx.Dockerfile` | 0 | **1** | 0 | 1 |
| `infrastructure/docker/postgres.Dockerfile` | 0 | 0 | 0 | 1 |
| `docker-compose.prod.yml` | 0 | 0 | 0 | 0 |

- Yagona HIGH: `DS-0002 Image user should not be 'root'` —
  `nginx.Dockerfile` (proxy 80/443 portlarini bog‘lash uchun master root
  sifatida ishlaydi; R10 RR3 risk acceptance). Bu topilma yashirilmadi va
  ignore qilinmadi; CRITICAL gate o‘tadi, HIGH report’da qoladi.
- Skriptning fail-closed xatti-harakati ham kuzatildi: report papkasi
  mavjud bo‘lmaganda Trivy non-zero exit bilan to‘xtadi.

Cheklov: real Trivy DB yangilanishi/failure simulyatsiyasi alohida
bajarilmadi; gate logikasi exit code va report tekshiruvi orqali fail-closed.

---

## 9. Image digest pinning

Tekshirilgan va konfiguratsiyaga kiritilgan digest’lar (2026-12-20):

| Image | Tag | Digest |
|---|---|---|
| Backend build | `eclipse-temurin:21-jdk-alpine` | `sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13` |
| Backend runtime | `eclipse-temurin:21-jre-alpine` | `sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70` |
| Frontend build | `node:22-alpine` | `sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400` |
| Frontend runtime | `nginxinc/nginx-unprivileged:alpine` | `sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e` |
| Proxy base | `nginx:alpine` | `sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8` |
| PostgreSQL | `postgres:16-alpine` | `sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93` |
| Scanner | `aquasec/trivy:0.77.0` | `sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36` |

- `postgres:16-alpine`, `nginx:alpine` va Trivy digest’lari lokal image
  `RepoDigests` orqali tekshirildi. Temurin/node/nginx-unprivileged digest’lari
  boshqa agent tomonidan tekshirilgan va saqlab qolindi; build ular bilan
  muvaffaqiyatli o‘tdi.
- PostgreSQL major version **16** saqlangan.
- Digest pinning qilingan Dockerfile’lar bilan 4/4 image qayta build qilindi;
  `docker compose -f docker-compose.prod.yml config -q` exit 0.
- Yakuniy `vetconnect-prod-*` image’lari registry’ga push qilinmagan; ularning
  registry digest’i hali mavjud emas.
- **Image update jarayoni:** yangi digest’ni `docker buildx imagetools inspect`
  yoki `docker pull` + `docker image inspect` bilan aniqlash → alohida branch’da
  `FROM image@sha256:...` yangilash → backend test, frontend test/build, 4 image
  build, Trivy gate, Compose smoke → toza bo‘lsa PR.
- Boshqa agent tomonidan `docs/deployment/DOCKER_IMAGE_UPDATE_POLICY.md` hujjati qo‘shilgan; u saqlab qolindi va ushbu jarayon uchun qo‘llanma sifatida ishlatiladi.
- **Security patch jarayoni:** Trivy gate CI’da har push/PR’da C/H ni bloklaydi;
  `apk upgrade --no-cache` Alpine tuzatishlarini oladi; yangi CVE chiqsa base
  image digest’i yangilanadi yoki paket-lock pinning qo‘shiladi; PostgreSQL
  major upgrade alohida loyiha sifatida rejalashtiriladi.

---

## 10. Release artifacts va retention siyosati

| Artifact | Manba workflow | Mazmun | Retention |
|---|---|---|---:|
| `backend-test-reports` | `backend-security.yml` | JUnit XML + HTML test report | 14 kun |
| `backend-build-logs` | `backend-security.yml` | compile/test loglari | 14 kun |
| `backend-sca-log` | `backend-security.yml` | OSV SCA logi | 14 kun |
| `frontend-test-report` | `frontend-ci.yml` | Vitest JUnit XML | 14 kun |
| `frontend-build-logs` | `frontend-ci.yml` | npm ci/audit/typecheck/test/build loglari | 14 kun |
| `frontend-dist` | `frontend-ci.yml` | Production build | 14 kun |
| `playwright-r8-results` | `e2e.yml` | Playwright test-results, screenshot/trace, HTML report | 14 kun |
| `e2e-logs` | `e2e.yml` | Isolated E2E backend loglari | 14 kun |
| `docker-image-metadata` | `container-security.yml` | Image inspect JSON va metadata | 14 kun |
| `container-build-logs` | `container-security.yml` | Docker build va Trivy loglari | 14 kun |
| `trivy-reports` | `container-security.yml` | Image JSON/SARIF, config JSON/SARIF | **30 kun** |

Retention siyosati: oddiy test/build/log metadata artifactlari 14 kun;
xavfsizlik hisobotlari (Trivy JSON/SARIF) audit va taqqoslash uchun 30 kun.
Barcha upload step’lar `if: always()` bilan xatolik holatida ham report va
loglarni saqlaydi.

Registry credential mavjud bo‘lmagani uchun image push, signing, SBOM yoki
provenance artifactlari qo‘shilmadi.

---

## 11. Test natijalari (ketma-ket, 2026-12-20)

| # | Tekshiruv | Natija | Dalil |
|---|---|---|---|
| 1 | Workflow YAML parse (PyYAML) | **PASS** | 4/4 OK |
| 2 | `docker compose -f docker-compose.prod.yml config -q` | **PASS** | Dummy env bilan exit 0; real secret o‘qilmadi |
| 3 | `docker compose -f docker-compose.yml -f docker-compose.e2e.yml config -q` | **PASS** | Exit 0 |
| 4 | Backend compile (`compileJava compileTestJava`) | **PASS** | BUILD SUCCESSFUL |
| 5 | Backend full test (`cleanTest test --max-workers=1`) | **PASS** | **91 klass / 612 test / 0 failure / 0 error / 0 skipped**, 5m 25s |
| 6 | Frontend `npm run typecheck` | **PASS** | exit 0 |
| 7 | Frontend `npm test` (Vitest) | **PASS** | **436 test / 0 failure / 0 error** (JUnit report yaratildi) |
| 8 | Frontend `npm run build` | **PASS** | exit 0, main chunk 448.97 kB |
| 9 | Frontend `npm audit --omit=dev --audit-level=high` | **PASS** | 0 vulnerabilities |
| 10 | Docker build (4 ta image) | **PASS** | backend/frontend/proxy/postgres 4/4 build OK |
| 11 | Trivy image gate + inventar + config skripti | **PASS (with known HIGH misconfig)** | exit 0; 4 image 0/0/0/0; config 0 CRITICAL, 1 HIGH `DS-0002` |
| 12 | Playwright config `--list` | **PASS** | 67 test / 9 fayl; desktop 35, responsive 4×8 |
| 13 | `git diff --check` | **PASS** | exit 0 |

Lokal muhitda mavjud bo‘lmagan skillar: `act`, `actionlint`, `shellcheck`
o‘rnatilmagan; ular ishlatilmadi.

**CI’da hali bajarilmagan tekshiruvlar (PASS emas):**

| Tekshiruv | Holat | Sabab |
|---|---|---|
| `backend-security.yml` GitHub Actions run | **NOT VERIFIED** | CI runner yo‘q |
| `frontend-ci.yml` GitHub Actions run (Node 20) | **NOT VERIFIED** | CI runner yo‘q |
| `container-security.yml` GitHub Actions run (GHA cache backend) | **NOT VERIFIED** | CI runner yo‘q; skript va build lokal tekshirildi |
| `e2e.yml` real Chromium CI run | **NOT VERIFIED** | CI runner yo‘q; config/list tekshirildi |
| Branch protection / required checks | **NOT VERIFIED** | Repository settings lokal tekshirilmaydi |

---

## 12. Qolgan muammolar va cheklovlar

1. **CI real execution yo‘q** — workflow’lar birinchi push/PR’da to‘liq
   tekshirilishi kerak.
2. **Registry yo‘q** — image push, final registry digest’lari, signing va SBOM
   mavjud emas.
3. **Misconfiguration HIGH `DS-0002`** — proxy image master root (80/443
   portlari uchun); R10 RR3 bo‘yicha qabul qilingan risk. Kelajakda
   unprivileged nginx + 8080/8443 port o‘tishi bilan hal qilinadi.
4. **Action versiyalari major tag bilan** (`actions/checkout@v4`,
   `setup-java@v4`, `upload-artifact@v4`, `setup-buildx-action@v3`) — to‘liq
   supply-chain hardening uchun commit SHA’ga pin qilish tavsiya etiladi.
5. **Trivy DB vaqti bilan o‘zgaradi** — natijalar point-in-time; scheduled scan
   va muntazam digest/patch yangilash kerak.
6. **Node versiyasi farqi** — lokal test Node 24 bilan, CI esa Node 20 bilan;
   CI’da Node 20 bilan tasdiqlash kerak.
7. **Reproducible build to‘liq emas** — Alpine/npm/Gradle resolution va
   timestamp’lar; digest pinning qisman yordam beradi.
8. **E2E tashqi resursga bog‘liq** — Google Fonts tarmoq flake’i oldingi
   runlarda kuzatilgan; CI’da barqarorlik kuzatilishi kerak.
9. **Tom monitoring image pinning** — boshqa agent o‘zgarishi saqlab qolindi,
   lekin u R11 scope’idan tashqari; alohida tekshiruv talab qiladi.
10. Real production deployment R11 doirasida bajarilmadi.

---

## 13. Staging deployment uchun tayyorgarlik

Tayyor:

- Backend/frontend test va build gate’lari CI’ga ulangan.
- Isolated E2E workflow (desktop + responsive) tayyor.
- 4 production image build, metadata va Trivy fail-closed gate tayyor.
- Base image’lar digest’ga pin qilingan; PostgreSQL 16 saqlangan.
- Release artifactlar va retention siyosati belgilangan.

Staging’dan oldin zarur:

1. Workflow’larni haqiqiy GitHub Actions’da birinchi marta yurgizib, 4
   workflow yashil bo‘lishini tasdiqlash.
2. Staging registry credential’larini alohida secret sifatida sozlash (agar
   image push talab qilinsa).
3. Branch protection’da `Backend security`, `Frontend CI`, `Container
   security` va `E2E business workflows` job’larini required check qilish.
4. `nginx.Dockerfile` HIGH misconfig uchun qaror qabul qilish yoki
   unprivileged proxy’ga o‘tish.
5. Staging muhit env’lari (`PUBLIC_ORIGIN`, `PUBLIC_HOST`, TLS sertifikatlar,
   `JWT_SIGNING_SECRET` va boshqa majburiy o‘zgaruvchilar) runbook bo‘yicha
   tayyorlanishi.
6. E2E workflow’ni birinchi CI run’da kuzatib, timeout/resurs sozlamalarini
   yakuniy tasdiqlash.

---

## Yakuniy qaror

### **PASS WITH LIMITATIONS**

Asos:

- Mavjud CI kengaytirildi; backend compile+test, frontend typecheck/test/build+
  audit, isolated desktop+responsive E2E, Docker build cache/metadata va Trivy
  to‘liq gate qo‘shildi.
- Backend 612/612, frontend 436/436, 4/4 Docker build, Trivy 4 image 0/0/0/0 va
  Playwright 67 test konfiguratsiyasi lokalda tasdiqlandi.
- Base image digest pinning qo‘llanildi va build bilan tekshirildi.
- Cheklov: GitHub Actions’da real execution, registry push, branch protection
  va proxy HIGH misconfig qarori hali yakunlanmagan.

Git commit/push qilinmadi; production deployment bajarilmadi.
