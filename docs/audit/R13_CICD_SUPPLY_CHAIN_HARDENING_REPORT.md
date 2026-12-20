# VetConnect — R13 Production CI/CD Verification & Supply Chain Hardening

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `5fa30cb`
- **Remote:** `https://github.com/IncridableAcuman/vetconnect.git` (public)
- **Yakuniy qaror:** **PASS WITH LIMITATIONS**

> Lokal hardening va regressionlar muvaffaqiyatli. Ammo R13 o‘zgarishlari hali
> GitHub Actions’da real yurgizilmagan, branch protection tekshirilmagan va
> oxirgi real Container security run (eski committed workflow) muvaffaqiyatsiz
> bo‘lgan. Shuning uchun CI holatini PASS deb belgilamayman.

---

## 1. Executive Summary

R13 doirasida CI/CD supply chain quyidagicha mustahkamlandi:

- Barcha GitHub Actions major tag o‘rniga to‘liq 40-belgili commit SHA bilan
  pin qilindi (6 xil action, 23 ta chaqiruv).
- `| tee` ishlatilgan backend/frontend step’larida yashirin exit-code masking
  muammosi topildi va `shell: bash` (pipefail) bilan tuzatildi.
- Nginx TLS proxy root user’dan unprivileged nginx (uid 101) ga o‘tkazildi;
  konteyner ichida 8080/8443, host’da 80/443 saqlandi. `DS-0002` HIGH
  misconfiguration yo‘qoldi.
- Container security workflow endi HIGH misconfiguration’ni ham bloklaydi.
- `repository-checks` job’iga timeout qo‘shildi.
- SHA-pin’larni yangilab turish uchun minimal Dependabot konfiguratsiyasi
  qo‘shildi.

Regressiya: backend **612/612**, frontend **436/436**, 4/4 container build,
Trivy 4/4 image **0 CRITICAL/HIGH/MEDIUM**, non-root proxy smoke PASS.

Cheklov: GitHub Actions’da R13 o‘zgarishlari real ishlamagan; `gh` CLI yo‘q;
branch protection API autentifikatsiya talab qiladi.

---

## 2. R12 bilan bog‘liqlik

`docs/audit/` ichida R12 hisoboti **topilmadi**. Shuning uchun R12 natijalari
takrorlanmadi va hisobga olinmadi. R11 hisoboti to‘liq o‘qildi:

`docs/audit/R11_CICD_SECURITY_RELEASE_AUTOMATION_REPORT.md`

R11 yakuni: **PASS WITH LIMITATIONS**. Ushbu hisobot R11 natijalarini saqlaydi
va R13 doirasida SHA pinning, exit-code propagation, nginx non-root hamda
real GitHub run auditini qo‘shadi.

---

## 3. Initial Git State

Preflight holati:

- Branch: `main`, HEAD: `5fa30cb` (`livestock`).
- Working tree toza emas: R11 workflow o‘zgarishlari, R10.1 digest o‘zgarishlari
  va yangi hujjatlar uncommitted edi.
- `git reset --hard`, `git clean`, `git checkout .`, `git stash` ishlatilmadi.
- `.env`, production secret, token yoki credential o‘qilmadi.
- Boshqa agentlarning uncommitted ishlari saqlab qolindi va ular ustiga faqat
  R13 uchun zarur o‘zgarishlar qo‘shildi.

Dastlabki `git status`:

```text
 M .github/workflows/backend-security.yml
 M .github/workflows/container-security.yml
 M .github/workflows/e2e.yml
 M .github/workflows/frontend-ci.yml
 M backend/Dockerfile
 M docker-compose.yml
 M docs/audit/R11_CICD_SECURITY_RELEASE_AUTOMATION_REPORT.md
 M frontend/Dockerfile
 M infrastructure/docker/nginx.Dockerfile
 M infrastructure/docker/postgres.Dockerfile
 M infrastructure/monitoring/docker-compose.monitoring.yml
?? docs/audit/R10_1_DOCKER_IMAGE_DIGEST_PINNING_REPORT.md
?? docs/deployment/DOCKER_IMAGE_UPDATE_POLICY.md
```

R13 tugaganda `frontend/reports/` kabi vaqtinchalik test chiqimlari tozalandi.

---

## 4. Workflow Inventory

| Workflow | Trigger | Permissions | Concurrency | Timeout | Artifactlar |
|---|---|---|---|---|---|
| `backend-security.yml` | push/PR: `backend/**`, `scripts/security/**`; dispatch | `contents: read` | `backend-security-${{ github.ref }}`, cancel | tests 60m, sca 20m | test reports, build logs, SCA log |
| `frontend-ci.yml` | push/PR: `frontend/**`; dispatch | `contents: read` | `frontend-ci-${{ github.ref }}`, cancel | frontend 30m, repository-checks 10m | Vitest JUnit, build logs, dist |
| `e2e.yml` | push/PR: backend/frontend/compose; dispatch | `contents: read` | `e2e-${{ github.ref }}`, cancel | 60m | Playwright results/HTML, E2E logs |
| `container-security.yml` | push/PR: backend/frontend/infra docker/compose; dispatch | `contents: read` | `container-security-${{ github.ref }}`, cancel | 60m | Trivy JSON/SARIF/config, image metadata, build logs |

Umumiy tekshiruv:

- `pull_request_target` ishlatilmaydi.
- `write` permission yo‘q; barcha workflow’lar faqat `contents: read`.
- Workflow injection: `run:` ichida `${{ github.event... }}` kabi untrusted
  input to‘g‘ridan-to‘g‘ri interpolatsiya qilinmaydi.
- Fork PR’lar uchun secret ishlatilmaydi.
- E2E’dagi parol/JWT qiymatlari faqat test-only va izolyatsiyalangan
  `vetconnect-e2e` project uchun; izoh bilan ajratilgan.

---

## 5. Security Findings

| # | Severity | Finding | Evidence | Root cause | Fix | Validation | Remaining risk |
|---|---|---|---|---|---|---|---|
| S1 | HIGH | Actions mutable major tag bilan ishlagan | `actions/checkout@v4` va boshqalar | Tag keyin boshqa commit’ga ko‘chishi mumkin | 6 action 40-hex SHA’ga pin qilindi | `git ls-remote` + `actionlint` 0 | Dependabot yangilamaguncha eski SHA |
| S2 | HIGH | `| tee` Gradle/npm xatosini yashirishi mumkin | backend compile/test, frontend step’lari | Default `bash -e` pipeline exit code’i oxirgi command (`tee`)ники | Defaults’ga `shell: bash` (pipefail) qo‘shildi | actionlint + lokal buyruqlar | Boshqa kelajakdagi pipeline’lar diqqat talab qiladi |
| S3 | HIGH | Nginx proxy root user | Trivy `DS-0002` | 80/443 privileged portlar | Unprivileged nginx + 8080/8443 + host 80/443 | uid=101, HTTP/HTTPS smoke PASS | TLS fayllari uid 101 uchun o‘qiladigan bo‘lishi kerak |
| S4 | MEDIUM | Misconfiguration gate faqat CRITICAL’ni bloklagan | `container-security.yml` HIGH hisobotda qolgan | Gate sharti faqat `critical` tekshirgan | CRITICAL yoki HIGH bo‘lsa fail | Trivy config: proxy 0 HIGH | Yangi Trivy check’lari noisy bo‘lishi mumkin |
| S5 | MEDIUM | Oxirgi real Container security run failure | GitHub run `50592415611` | Aniq sabab loglar yopiq (HTTP 403) | Joriy workflow qayta tuzilgan, lokal validatsiya qilingan | Lokal 4/4 build+scan PASS | CI’da qayta run qilinmagan |
| S6 | MEDIUM | Branch protection/ruleset tasdiqlanmagan | Rulesets API `[]`; protection API `401` | Repository sozlamalari autentifikatsiya talab qiladi | Tavsiyalar tayyorlandi | Public API orqali qisman | Required checks majburiy emas |
| S7 | LOW | `repository-checks` job’ida timeout yo‘q edi | `frontend-ci.yml` | E’tiborsizlik | `timeout-minutes: 10` | actionlint | — |
| S8 | LOW | Action SHA’larini yangilash mexanizmi yo‘q | `.github/dependabot.yml` mavjud emas edi | Avtomatik update sozlanmagan | Minimal Dependabot (github-actions) qo‘shildi | YAML parse OK | Docker digest yangilanishi qo‘lda |

Joylashtirilmagan topilmalar: `pull_request_target` yo‘q, ortiqcha write
permission yo‘q, real secret workflow’larda yo‘q, `continue-on-error` xavfsizlik
gate’larida ishlatilmaydi.

---

## 6. GitHub Actions SHA Pinning

Har bir tag rasmiy repository’dan `git ls-remote` bilan resolve qilindi va
40-belgili commit SHA sifatida yozildi:

| Action | Pin (SHA) | Version comment | Chaqiruvlar |
|---|---|---|---:|
| `actions/checkout` | `11d5960a326750d5838078e36cf38b85af677262` | `# v4` | 6 |
| `actions/setup-java` | `cf277c60eb25467037889841efdb72551f06f6c3` | `# v4` | 2 |
| `actions/upload-artifact` | `ea165f8d65b6e75b540449e92b4886f43607fa02` | `# v4` | 11 |
| `actions/setup-node` | `49933ea5288caeca8642d1e84afbd3f7d6820020` | `# v4` | 2 |
| `gradle/actions/setup-gradle` | `ed408507eac070d1f99cc633dbcf757c94c7933a` | `# v4` | 2 |
| `docker/setup-buildx-action` | `8d2750c68a42422c14e847fe6c8ac0403b4cbd6f` | `# v3` | 1 |

Tekshiruv:

- `grep -E 'uses:.*@v[0-9]+'` → hech biri qolmagan.
- Har bir reference 40-hex formatda (`OK`).
- `actionlint v1.7.12` → exit 0.
- `gradle/actions` annotated tag bo‘lgani uchun peeled commit (`v4^{}`)
  ishlatildi.

Dependabot: `.github/dependabot.yml` faqat `github-actions` ekosistemasi uchun
haftalik yangilanish qo‘shildi. Docker digest yangilanishi
`docs/deployment/DOCKER_IMAGE_UPDATE_POLICY.md` bo‘yicha qo‘lda boshqariladi.

---

## 7. Container Security

R10, R10.1 va R11 natijalari asosida:

| Tekshiruv | Natija |
|---|---|
| Production image’lar digest bilan pin qilingan | YES (R10.1; backend/frontend/proxy/postgres base’lari) |
| Trivy scanner digest bilan pin qilingan | YES — `aquasec/trivy:0.77.0@sha256:6c905f47...f54a36` |
| Barcha 4 production image skan qilinadi | YES |
| CRITICAL/HIGH vulnerability gate | YES (`--exit-code 1`) |
| Misconfiguration scan | YES (4 Dockerfile + prod Compose) |
| SARIF va JSON artifact | YES |
| Scan error fail-closed | YES — non-zero exit yoki yo‘q/valid emas report fail |
| `continue-on-error` gate’da | YO‘Q |
| `--ignore-unfixed` / `.trivyignore` | Ishlatilmaydi / mavjud emas |

R13 lokal container regression (`:r13` image’lari):

| Image | CRITICAL | HIGH | MEDIUM |
|---|---:|---:|---:|
| Backend | 0 | 0 | 0 |
| Frontend | 0 | 0 | 0 |
| Proxy | 0 | 0 | 0 |
| PostgreSQL | 0 | 0 | 0 |

Misconfiguration (Trivy config, CRITICAL/HIGH): backend 0, frontend 0,
postgres 0, prod Compose 0, proxy **0** (R13 oldin 1 HIGH edi).

---

## 8. Nginx Root User Finding

**Oldingi holat:** `infrastructure/docker/nginx.Dockerfile` `nginx:alpine`
asosida root master sifatida 80/443 portlarda ishlardi. Trivy:
`HIGH DS-0002 Image user should not be 'root'`.

**R13 yechimi:**

- Base: `nginxinc/nginx-unprivileged:alpine@sha256:b5047b9b...b8f1e`.
- `USER root` faqat `apk upgrade` uchun, keyin `USER nginx`.
- `nginx.prod.conf.template`: `listen 8080;` va `listen 8443 ssl;`.
- `docker-compose.prod.yml`: host `80:8080`, `443:8443`; healthcheck
  `http://127.0.0.1:8080/healthz`.
- Tashqi routing, TLS terminatsiyasi, redirect va upstream’lar saqlandi.

**Validatsiya (izolyatsiyalangan smoke):**

| Tekshiruv | Natija |
|---|---|
| Proxy user | `uid=101(nginx)` |
| HTTP `/healthz` | `ok` |
| HTTPS `/healthz` | `ok` |
| HTTP → HTTPS redirect | `301 https://127.0.0.1/` |
| HTTPS orqali frontend HTML | PASS |
| Trivy config HIGH | 0 |

**Qolgan risk:** TLS `fullchain.pem` va `privkey.pem` uid 101 uchun o‘qiladigan
bo‘lishi kerak (masalan, `fullchain 0644`, `privkey 0640` group gid 101, papka
0755). Bu operator tomonidan ta’minlanishi shablon izohida hujjatlashtirilgan.
Aks holda proxy TLS bilan ishga tushmaydi; root’ga qaytish fallback yo‘q.

---

## 9. CI Reliability

### `backend-security.yml`

- Triggerlar: push/PR paths, dispatch.
- Java 21, Gradle wrapper, Gradle caching.
- `compileJava`, `compileTestJava`, to‘liq `test --max-workers=1`.
- Testcontainers izolyatsiyalangan PostgreSQL.
- OSV SCA gate.
- Test report va log artifactlar.
- Timeout 60m/20m, concurrency, minimal permission.
- R13 fix: `shell: bash` → pipeline exit code propagation.

### `frontend-ci.yml`

- Node 20, `npm ci`, `npm audit --omit=dev --audit-level=high`.
- Typecheck, Vitest (JUnit report), production build.
- Test report, build logs, dist artifactlari.
- `repository-checks`: `git diff --check` va `git show --check`.
- R13 fix: `shell: bash`, `timeout-minutes: 10`.

Lokal tekshiruv: `npm audit` → 0 vulnerabilities; Vitest JUnit buyrug‘i →
exit 0 va 436 test reporti yaratildi.

### `e2e.yml`

- Izolyatsiyalangan PostgreSQL (`vetconnect_e2e`), backend (58080).
- Playwright Chromium; Vite server 5173.
- Desktop R8 + 4 responsive project.
- Screenshot/trace/HTML report va backend loglari artifact.
- Stack har qanday holatda `if: always()` cleanup bilan `down -v`.
- Playwright konfiguratsiyasi: **67 test / 9 fayl**.

Lokal R8 desktop regression R10.1 bosqichida **3/3 PASS** bo‘lgan. R13’da
responsive suite real yurgizilmagan.

### `container-security.yml`

- Buildx, GHA layer cache, OCI label’lar.
- 4 image build, image metadata, JSON/SARIF/config reportlari.
- Fail-closed gate va exit code tekshiruvi.
- R13 fix: HIGH misconfiguration ham bloklanadi.

---

## 10. GitHub Actions Real Execution

`gh` CLI bu muhitda o‘rnatilmagan. Public repository API orqali read-only
ma’lumot olindi:

- Repository public, default branch `main`.
- Jami 13 ta workflow run mavjud.
- Oxirgi run’lar (2026-12-20 06:41 UTC, `main`):

| Workflow | Natija |
|---|---|
| Backend security | success |
| Frontend CI | success |
| E2E business workflows | success |
| Container security | **failure** |

Container run `50592415611` fail bo‘lgan job: `Build and scan production
images`; `Build production images` step’ida to‘xtagan. Run loglarini yuklab
olish **HTTP 403** (“Must have admin rights”) qaytardi, shuning uchun aniq xato
matni aniqlanmadi. Bu run **eski committed workflow** bilan bajarilgan; joriy
uncommitted R13 workflow’ini aks ettirmaydi.

R13 o‘zgarishlarini push qilmasdan real run qilish imkonsiz (workflow dispatch
default branch’dagi workflow’ni talab qiladi). Push qilinmadi.

Keyingi real tekshiruv uchun (ruxsat berilganda):

```bash
gh auth login
# R13 o'zgarishlarini PR sifatida yuborish (alohida ruxsat bilan)
gh pr checks <pr-number> --watch
gh run list --limit 10
gh run view <run-id> --log-failed
```

Holat: **NOT VERIFIED** (joriy R13 workflow’lari uchun).

---

## 11. Branch Protection Audit

Public API natijalari:

- `GET /repos/.../rulesets` → `[]` (repository ruleset yo‘q).
- `GET /repos/.../branches/main/protection` → **401 Requires authentication**
  (klassik branch protection holati tekshirilmadi).

Hech qanday repository sozlamasi o‘zgartirilmadi.

**Tavsiya:**

1. `main` uchun PR talabi va kamida 1 approval.
2. Required status checks:
   - `Backend security / tests`
   - `Backend security / sca`
   - `Frontend CI / frontend`
   - `Frontend CI / repository-checks`
   - `E2E business workflows / r8-workflows`
   - `Container security / scan`
3. Force push va branch deletion’ni bloklash.
4. Require branches to be up to date / linear history.
5. `v*` release tag’lari uchun tag protection.
6. Production environment uchun environment protection va alohida secret’lar.

Holat: **NOT VERIFIED** (sozlamalar mavjudligi tasdiqlanmagan).

---

## 12. Backend Regression

```text
./gradlew --no-daemon cleanTest test --max-workers=1
BUILD SUCCESSFUL in 5m 18s
```

JUnit XML: **91 fayl / 612 test / 0 failure / 0 error / 0 skipped**.

Kutilgan 612 test bilan mos. Testlar o‘zgartirilmagan va o‘chirilmagan.

---

## 13. Frontend Regression

| Tekshiruv | Natija |
|---|---|
| `npm run typecheck` | PASS |
| `npm test` | **436 test / 65 fayl / 0 failure** |
| `npm run build` | PASS (`448.97 kB`, gzip `130.59 kB`) |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |

Kutilgan 436 test bilan mos.

---

## 14. Container Regression

| Tekshiruv | Natija |
|---|---|
| Backend image build | PASS |
| Frontend image build | PASS |
| Proxy image build (non-root) | PASS |
| PostgreSQL image build | PASS |
| Trivy image scan (4/4) | 0 CRITICAL / 0 HIGH / 0 MEDIUM |
| Trivy config scan | 0 CRITICAL / 0 HIGH |
| Prod Compose config | PASS |
| Staging Compose overlay | PASS |
| E2E Compose overlay | PASS |
| Proxy non-root smoke | PASS (uid 101, HTTP/HTTPS) |
| PostgreSQL 16 | Saqlangan |

---

## 15. O‘zgartirilgan Fayllar

R13 doirasida o‘zgartirilgan/yangi fayllar:

| Fayl | O‘zgarish |
|---|---|
| `.github/workflows/backend-security.yml` | Action SHA pinning; `shell: bash` (pipefail) |
| `.github/workflows/frontend-ci.yml` | Action SHA pinning; `shell: bash`; repository-checks timeout |
| `.github/workflows/e2e.yml` | Action SHA pinning |
| `.github/workflows/container-security.yml` | Action SHA pinning; HIGH misconfiguration gate |
| `.github/dependabot.yml` | **Yangi** — github-actions haftalik yangilanish |
| `infrastructure/docker/nginx.Dockerfile` | Unprivileged nginx; digest saqlangan |
| `infrastructure/docker/nginx.prod.conf.template` | 8080/8443 listen; cert permission izohi |
| `docker-compose.prod.yml` | `80:8080`, `443:8443`; healthcheck 8080 |
| `docs/audit/R13_CICD_SUPPLY_CHAIN_HARDENING_REPORT.md` | **Yangi** hisobot |

Oldingi bosqichlardan uncommitted qolgan fayllar (backend/frontend/postgres
Dockerfile’lar, `docker-compose.yml`, monitoring Compose, R10.1 hujjatlari,
R11 hisoboti) saqlab qolindi.

---

## 16. Qolgan Muammolar

1. **GitHub Actions real run** — R13 workflow’lari uchun NOT VERIFIED.
2. **Container security** oxirgi real run (eski workflow) failure; loglar
   autentifikatsiyasiz olinmadi.
3. **Branch protection** — rulesets yo‘q; klassik protection tekshirilmagan.
4. **Registry yo‘q** — image push, signing, SBOM va provenance hali mavjud emas.
5. **Trivy DB mutable** — natijalar point-in-time; muntazam scan kerak.
6. **TLS cert permission** — non-root proxy uchun operator mas’uliyati.
7. **Node versiyasi** — CI Node 20, lokal test Node 24; real CI’da Node 20
   tasdiqlanishi kerak.
8. **E2E responsive suite** real yurgizilmagan; Google Fonts tashqi flake riski.
9. **Reproducible build** to‘liq emas (Alpine/npm/Gradle resolution).
10. **Dependabot** faqat GHA uchun; Docker digest yangilanishi qo‘lda.

---

## 17. Production Risk Assessment

| Risk | Daraja | Izoh |
|---|---|---|
| Supply chain (action tag hijack) | **Past** | SHA pinning qo‘llandi |
| Hidden CI failure | **Past** | pipefail tuzatildi |
| Proxy root compromise | **Past** | uid 101, non-root |
| Unverified CI execution | **O‘rta** | Joriy workflow’lar GitHub’da ishlamagan |
| Branch protection yo‘qligi | **O‘rta** | Rulesets bo‘sh; required checks majbur bo‘lmasligi mumkin |
| TLS cert permission | **O‘rta** | Noto‘g‘ri permission proxy’ni ishga tushirmaydi |
| Registry/signing yo‘qligi | **O‘rta** | Image provenance hali to‘liq emas |
| Trivy DB drift | **Past–o‘rta** | Muntazam scan va digest update kerak |

Umumiy xulosa: supply-chain va container xavfsizligi yaxshilandi, biroq
CI’ning haqiqiy GitHub execution’i va branch protection tasdiqlanmaguncha
production-ready deb e’lon qilinmaydi.

---

## 18. Final Decision

### **PASS WITH LIMITATIONS**

Asos:

- 6 xil GitHub Action 40-hex SHA’ga pin qilindi va `actionlint` 0 xato berdi.
- Exit-code masking, nginx root user, HIGH misconfig gate va timeout tuzatildi.
- Backend 612/612, frontend 436/436, 4/4 container build, Trivy 0/0/0,
  non-root proxy smoke PASS.
- Cheklov: R13 workflow’lari GitHub Actions’da real yurgizilmagan;
  `gh` yo‘q; branch protection tasdiqlanmagan; oxirgi real container run
  (eski workflow) failure bo‘lib, loglar yopiq.

Commit, push, deploy va release bajarilmadi.
