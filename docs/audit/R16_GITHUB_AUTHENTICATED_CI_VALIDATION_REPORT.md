# VetConnect — R16 GitHub Authenticated CI Validation

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `5fa30cb09178123b953dd9bfb8026db849df3fc9`
- **Remote:** `https://github.com/IncridableAcuman/vetconnect.git`
- **Yakuniy qaror:** **NOT VERIFIED**

> Workflow statik auditi, SHA pinning mustaqil tekshiruvi va mavjud run
> tahlili bajarildi. Ammo GitHub authentication mavjud emas, joriy workflow
> versiyalari push qilinmagan va branch protection autentifikatsiyasiz
> o‘qilmaydi. Shuning uchun real GitHub CI va governance **NOT VERIFIED**.

---

## 1. Executive Summary

- `gh` CLI o‘rnatilmagan; git credential helper yo‘q; GitHub token env’da yo‘q.
- Public API ishlaydi: repository, 13 ta workflow run, run joblari o‘qildi.
- Run `50592415611` (Container security) **failure**: `Build production
  images` step exit 1; Trivy step skipped; artifact 0. Log yuklab olish
  **403** (“Must have admin rights to Repository”).
- 6 xil action SHA pinlari `git ls-remote` bilan mustaqil solishtirildi:
  **6/6 mos** (`gradle/actions` uchun peeled `v4^{}` commit).
- `actionlint 1.7.12` → exit 0; 4 workflow + Dependabot YAML parse OK;
  `git diff --check` → exit 0.
- Barcha workflow’larda `contents: read`, timeout, concurrency, artifact
  retention mavjud; `pull_request_target`, `secrets.*`, untrusted run
  interpolation yo‘q.
- Branch protection, Actions permissions, secret scanning va Dependabot
  alerts → **401 Requires authentication**; rulesets `[]`; environments,
  tags va releases 0.
- Joriy R13/R14/R15 workflow’lari uchun real run yo‘q. R15 regression
  natijalari (backend 612, frontend 436, 4/4 container, Trivy 0/0) kod
  o‘zgarilmagani uchun qayta ishlatildi; faqat statik tekshiruvlar qayta
  bajarildi.

Commit, push, PR, merge, release, deploy va repository settings o‘zgarishi
**bajarilmadi**.

---

## 2. Preflight va Git holati

| Tekshiruv | Natija |
|---|---|
| Branch | `main`, upstream `origin/main` |
| HEAD | `5fa30cb09178123b953dd9bfb8026db849df3fc9` — “livestock” |
| Remote | `https://github.com/IncridableAcuman/vetconnect.git` |
| Working tree | R10.1–R16 ishlari uncommitted (modified + untracked) |
| Destructive buyruqlar | `git reset --hard`, `git clean`, `git stash` ishlatilmadi |
| Boshqa agent ishlari | Saqlab qolindi, o‘zgartirilmadi |
| `.env` / secretlar | O‘qilmadi |

O‘qilgan hisobotlar: `R13_CICD_SUPPLY_CHAIN_HARDENING_REPORT.md`,
`R14_GITHUB_RELEASE_GOVERNANCE_REPORT.md`,
`R15_GITHUB_INTEGRATION_AND_CI_ENFORCEMENT_REPORT.md`. R15 natijalari kod
bilan qayta solishtirildi (workflow inventory, SHA pinlar, Dependabot,
Dockerfile digestlari, gate shartlari).

Uncommitted fayllar ro‘yxati R15 hisobotidagi bilan bir xil; R16 faqat ushbu
hisobotni qo‘shadi.

---

## 3. Authentication holati

| Tekshiruv | Natija | Dalil |
|---|---|---|
| `gh` mavjudligi | **YO‘Q** | `command -v gh` bo‘sh |
| `gh auth status` | Bajarilmadi | CLI yo‘q |
| Git credential helper | **YO‘Q** | `git config --get credential.helper` → exit 1 |
| GitHub token env | **YO‘Q** | `GH_*` / `GITHUB_*` token o‘zgaruvchilari topilmadi (qiymatlar ko‘rsatilmadi) |
| Public API | **IShlaydi** | `GET /repos/...` → 200 |
| Authenticated API | **Mavjud emas** | Branch protection, Actions permissions, alerts → 401 |

`gh` o‘rnatish mumkin (`apt` candidate `2.45.0`), lekin bu token bermaydi.
Token yaratilmadi, so‘ralmadi va faylga yozilmadi.

**Authentication uchun aniq ko‘rsatma (foydalanuvchi bajaradi):**

```bash
# 1) gh o'rnatish (sudo parol talab qiladi)
sudo apt-get update && sudo apt-get install -y gh

# 2) Brauzer orqali login (token chatda ko'rsatilmaydi)
gh auth login --hostname github.com --git-protocol https --web

# 3) Holatni tekshirish
gh auth status
```

Muqobil: GitHub’da fine-grained token yaratib, uni faqat `gh auth login`
promptiga yoki xavfsiz credential store’ga kiritish. Token chatga, terminal
logiga yoki hisobotga yozilmasligi kerak.

---

## 4. Oldingi Container Security xatosi tahlili

Run `50592415611` (public API, read-only):

| Maydon | Qiymat |
|---|---|
| Workflow | Container security |
| Commit | `5fa30cb09178123b953dd9bfb8026db849df3fc9` |
| Branch / event | `main` / `push` |
| Run attempt | 1 |
| Boshlangan / tugagan | `2026-12-20T06:41:12Z` / `06:42:03Z` |
| Conclusion | **failure** |
| Job | `156109036598` — “Build and scan production images” |

Job step natijalari:

| # | Step | Natija |
|---:|---|---|
| 1 | Set up job | success |
| 2 | Run `actions/checkout@v4` | success |
| 3 | **Build production images** | **failure** |
| 4 | Trivy scan (CRITICAL/HIGH gate, fail-closed) | skipped |
| 5 | Upload Trivy reports | success (bo‘sh path) |
| 10 | Post Run `actions/checkout@v4` | success |
| 11 | Complete job | success |

Artifacts API: **0 artifact**. Loglar API:

```text
GET /actions/runs/50592415611/logs → HTTP 403
{"message": "Must have admin rights to Repository."}
```

**Xulosa:** xato aynan Docker image build step’ida (exit 1). Trivy gate’gacha
yetib bormagan. Artifact yaratilmagan. Loglar yopiq bo‘lgani uchun Docker
build xatosining aniq sababi **aniqlanmagan**; bu taxmin qilinmaydi.
Workflow permission, Trivy yoki artifact upload sabab emas (build birinchi
bo‘lib fail bo‘lgan); ammo build ichidagi aniq xato matni noma’lum.

Joriy workflow Buildx, cache va digest-pinned Trivy bilan qayta tuzilgan,
lokal container regression PASS (R15). Bu eski CI failure tuzatilganini
isbotlamaydi.

---

## 5. Workflow audit natijalari

| Tekshiruv | Backend Security | Frontend CI | E2E | Container Security |
|---|---|---|---|---|
| YAML syntax | PASS | PASS | PASS | PASS |
| `actionlint` 1.7.12 | PASS | PASS | PASS | PASS |
| Actionlar 40-hex SHA | PASS | PASS | PASS | PASS |
| Mutable tag | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| Permissions | `contents: read` | `contents: read` | `contents: read` | `contents: read` |
| Timeout | 60m / 20m | 30m / 10m | 60m | 60m |
| `pipefail` | `shell: bash` (default) | `shell: bash` (default) | `set -euo pipefail` | `set -euo pipefail` |
| Testlar bajariladi | `gradlew test` | `npm test` | Playwright desktop + responsive | 4 image build + Trivy |
| Fail-closed gate | Gradle exit | npm exit | Playwright exit | Trivy exit + report validligi |
| Artifactlar | Test, build, SCA log | JUnit, log, dist | Playwright, E2E log | Trivy JSON/SARIF/config, metadata, log |
| Retention | 14 kun | 14 kun | 14 kun | 30 kun (Trivy), 14 kun (boshqa) |
| `pull_request_target` | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| `secrets.*` ishlatilishi | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| Untrusted `github.event` interpolation | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| Concurrency | Bor, cancel | Bor, cancel | Bor, cancel | Bor, cancel |

SHA pinlarining mustaqil tekshiruvi (`git ls-remote`, 2026-12-20):

| Action | Pinned SHA | Tag resolve |
|---|---|---|
| `actions/checkout` | `11d5960a...` | `v4` → `11d5960a...` |
| `actions/setup-java` | `cf277c60...` | `v4` → `cf277c60...` |
| `actions/upload-artifact` | `ea165f8d...` | `v4` → `ea165f8d...` |
| `actions/setup-node` | `49933ea5...` | `v4` → `49933ea5...` |
| `docker/setup-buildx-action` | `8d2750c6...` | `v3` → `8d2750c6...` |
| `gradle/actions/setup-gradle` | `ed408507...` | `v4^{}` → `ed408507...` |

E2E test-only env qiymatlari izolyatsiyalangan `vetconnect-e2e` project uchun;
real production secret ishlatilmaydi va loglarga secret chiqishi kutilmaydi.

---

## 6. Real GitHub Actions run natijalari

Repository’da jami **13 run** mavjud. Oxirgi 4 run `5fa30cb` bo‘yicha:

| Workflow | Run ID | Conclusion |
|---|---|---|
| Backend security | `50592415691` | success |
| Frontend CI | `50592415670` | success |
| Container security | `50592415611` | **failure** |
| E2E business workflows | `50592415609` | success |

Bu run’lar committed workflow’larga tegishli. Joriy uncommitted
R13/R14/R15 versiyalari uchun **run yo‘q**. Push/PR ruxsati berilmagani
uchun yangi run ishga tushirilmadi. Real CI tasdiqlanmagani uchun hech bir
workflow PASS deb belgilanmaydi.

---

## 7. Branch protection va governance holati

Public, read-only API natijalari:

| Sozlama | Natija | Holat |
|---|---|---|
| Default branch | `main` | Aniqlandi |
| Branch protection | **401 Requires authentication** | NOT VERIFIED |
| Rulesets | `[]` | Ruleset yo‘q |
| Required status checks | Branch protection orqali | NOT VERIFIED |
| PR review talabi | Branch protection orqali | NOT VERIFIED |
| Force push / deletion cheklovi | Branch protection orqali | NOT VERIFIED |
| Actions permissions | **401 Requires authentication** | NOT VERIFIED |
| Dependabot alerts | **401 Requires authentication** | NOT VERIFIED |
| Secret scanning alerts | **401 Requires authentication** | NOT VERIFIED |
| Push protection | Secret scanning orqali | NOT VERIFIED |
| Environments | `total_count: 0` | Yo‘q |
| Tags | `[]` | Yo‘q |
| Releases | `[]` | Yo‘q |
| `security_and_analysis` | Public API’da `null` | Oshkor qilinmaydi |

Yetishmayotgan permission’lar: repository administration read (branch
protection, Actions permissions), security alert access (secret scanning,
Dependabot). Hech qanday sozlama o‘zgartirilmadi.

Required check sifatida tavsiya etiladigan haqiqiy nomlar:

- `Backend security / Compile and test backend (isolated PostgreSQL via Testcontainers)`
- `Backend security / Backend dependency vulnerability gate (OSV)`
- `Frontend CI / Typecheck, tests and production build`
- `Frontend CI / Repository whitespace check`
- `E2E business workflows / R8 Playwright business workflows (desktop and responsive)`
- `Container security / Build and scan production images`

---

## 8. Security tekshiruvlari

| Tekshiruv | Natija | Dalil |
|---|---|---|
| Mutable action taglari | **0** | 23 chaqiruv, 6 action, 40-hex SHA |
| SHA ↔ tag mosligi | **6/6** | `git ls-remote` |
| Minimal permissions | PASS | 4/4 `contents: read` |
| `pull_request_target` | Yo‘q | grep |
| Workflow’larda `secrets.*` | Yo‘q | grep |
| Untrusted interpolation | Yo‘q | grep |
| `continue-on-error` security gate’da | Yo‘q | grep |
| Docker base image digest | PASS | 4 Dockerfile’da barcha `FROM` `@sha256:` |
| Trivy scanner digest | PASS | `aquasec/trivy:0.77.0@sha256:...` |
| Trivy gate | PASS | CRITICAL/HIGH `--exit-code 1`; ignore-unfixed yo‘q; `.trivyignore` yo‘q |
| Misconfiguration gate | PASS | CRITICAL yoki HIGH → fail |
| Nginx non-root | PASS | `USER nginx`, 8080/8443 |
| `actionlint` | PASS | exit 0 |
| YAML parse | PASS | 5/5 |
| `git diff --check` | PASS | exit 0 |

R15 regression natijalari (kod o‘zgarmagan): backend **612/612**, frontend
**436/436**, typecheck/build PASS, 4/4 container build, Trivy image
**0/0/0/0**, Trivy config 0 CRITICAL/HIGH, 4 Compose config PASS. R16’da
takroriy Gradle testlari ishlatilmadi.

---

## 9. Aniqlangan muammolar

| # | Muammo | Severity | Holat |
|---|---|---|---|
| 1 | GitHub authentication (`gh`, credential) yo‘q | O‘rta | Ochiq |
| 2 | Joriy workflow’lar uchun real GitHub run yo‘q | O‘rta | NOT VERIFIED |
| 3 | Container Security run `50592415611` failure; loglar 403 | O‘rta | Root cause aniqlanmagan |
| 4 | Branch protection va required checks tasdiqlanmagan | O‘rta | NOT VERIFIED |
| 5 | Secret scanning / push protection / Dependabot alerts tasdiqlanmagan | O‘rta | NOT VERIFIED |
| 6 | Release tag/environment protection yo‘q | O‘rta | Environments/tags/releases 0 |
| 7 | Registry push/signing/SBOM yo‘q | O‘rta | Registry credential yo‘q |
| 8 | CI Node 20, lokal Node 24 | Past | Real CI’da tasdiqlanishi kerak |
| 9 | Trivy DB drift | Past–o‘rta | Muntazam scan kerak |
| 10 | TLS privkey uid 101 uchun readable bo‘lishi kerak | Past–o‘rta | Operator mas’uliyati |

---

## 10. Tuzatilgan muammolar

R16 doirasida kod yoki workflow o‘zgartirilmadi; yangi tuzatish yo‘q.
Oldingi bosqichlarda tuzatilgan va qayta tasdiqlangan:

- Mutable action taglari → 40-hex SHA pinning (6/6 mustaqil tasdiqlandi).
- `| tee` exit-code masking → `shell: bash` / `set -euo pipefail`.
- Nginx root user (`DS-0002`) → unprivileged nginx (uid 101).
- HIGH misconfiguration gate → CRITICAL/HIGH fail-closed.
- `repository-checks` timeout → 10 daqiqa.
- Action yangilash mexanizmi → Dependabot konfiguratsiyasi.

---

## 11. Hali bajarilmagan ishlar

1. GitHub CLI o‘rnatish va autentifikatsiya qilish.
2. R13/R14/R15 fayllarini feature branch’da commit qilib PR ochish (ruxsat bilan).
3. 4 workflow’ni real GitHub Actions’da yurgizish.
4. Container Security failure loglarini ochib root cause’ni aniqlash va tuzatish.
5. `main` branch protection, required checks, force-push/deletion blok.
6. Secret scanning, push protection, Dependabot alerts’ni yoqish.
7. `staging`/`production` environment’lari va approvers.
8. `v*` tag protection va signed release tag siyosati.
9. Staging/production host, DNS, TLS, secretlar.
10. Registry credential, offsite backup, monitoring webhook.
11. Staging’da DAST/pen test.

---

## 12. Keyingi bosqich tavsiyasi (R17)

R17 uchun taklif: **authenticated GitHub CI execution**.

1. `gh` o‘rnatilib, foydalanuvchi tomonidan `gh auth login` bajariladi.
2. Authentication `gh auth status` bilan tasdiqlanadi (token ko‘rsatilmasdan).
3. Ruxsat bilan feature branch + PR ochiladi.
4. PR’da 4 workflow real run qilinadi; run ID, SHA, job natijalari,
   artifactlar qayd etiladi.
5. Container Security loglari o‘rganilib, root cause tuzatiladi.
6. Barcha check’lar yashil bo‘lgach branch protection va required checks
   foydalanuvchi ruxsati bilan sozlanadi.
7. Governance sozlamalari read-only audit bilan qayta tasdiqlanadi.

---

## Yakuniy qaror

### **NOT VERIFIED**

Asos:

- Authentication yo‘q; authenticated API 401 qaytaradi.
- Joriy workflow’lar GitHub’ga yuborilmagan va real run qilinmagan.
- Container Security’ning oldingi run’i failure, loglari 403.
- Branch protection va security sozlamalari tasdiqlanmagan.
- Lokal statik audit va R15 regression natijalari PASS, ammo bu GitHub CI
  muvaffaqiyatini isbotlamaydi.

Commit, push, PR, merge, release va deploy bajarilmadi.
