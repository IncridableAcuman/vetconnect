# VetConnect — R10.1 Docker Image Digest Pinning & Supply Chain Integrity

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `5fa30cb`
- **Yakuniy qaror:** **PASS**

> Barcha production/staging Dockerfile va Compose tashqi image reference'lari
> registry'dan tasdiqlangan immutable SHA256 digest bilan pin qilindi.
> PostgreSQL major version 16 saqlandi, non-root hardening buzilmadi.

---

## 1. Initial Docker image inventory

Preflight (R10.1 boshida):

- `git status`: R11 workflow o'zgarishlari (boshqa agent ishi) mavjud edi;
  ular o'chirilmadi va ustidan yozilmadi.
- `.env`, token, password va credentiallar o'qilmadi.
- `git reset/clean/stash` ishlatilmadi.
- R10 hisoboti o'qildi: R10 yakunida 4 production image'da
  0 CRITICAL / 0 HIGH / 0 MEDIUM.

Pin qilishdan oldingi tashqi reference'lar:

| Image | Joy | Maqsad |
|---|---|---|
| `eclipse-temurin:21-jdk-alpine` | `backend/Dockerfile` (build) | Backend build |
| `eclipse-temurin:21-jre-alpine` | `backend/Dockerfile` (runtime) | Backend runtime |
| `node:22-alpine` | `frontend/Dockerfile` (build) | Frontend build |
| `nginxinc/nginx-unprivileged:alpine` | `frontend/Dockerfile` (runtime) | Frontend static server |
| `nginx:alpine` | `infrastructure/docker/nginx.Dockerfile` | TLS proxy |
| `postgres:16-alpine` | `infrastructure/docker/postgres.Dockerfile`, `docker-compose.yml` | PostgreSQL 16 |
| `prom/prometheus:v3.1.0` | Monitoring Compose | Metrics |
| `prom/alertmanager:v0.28.0` | Monitoring Compose | Alerting |
| `prom/node-exporter:v1.8.2` | Monitoring Compose | Host metrics |
| `prometheuscommunity/postgres-exporter:v0.16.0` | Monitoring Compose | DB metrics |
| `prom/blackbox-exporter:v0.25.0` | Monitoring Compose | Probe metrics |

`docker-compose.prod.yml` va `docker-compose.staging.yml` tashqi `image:`
ishlatmaydi: backend, frontend, proxy va PostgreSQL mahalliy build qilinadi.
Staging production Compose'ining faqat naming overlay'i.

### To'liq inventory (pinningdan keyin)

| Image repository | Tag | Architecture (supported) | OS | Digest | Registry | Purpose |
|---|---|---|---|---|---|---|
| `library/eclipse-temurin` | `21-jdk-alpine` | amd64, arm64/v8 | Alpine 3.24 | `sha256:c07bb82e...22f13` | docker.io | Build |
| `library/eclipse-temurin` | `21-jre-alpine` | amd64, arm64/v8 | Alpine 3.24 | `sha256:5d7689f4...4ce70` | docker.io | Runtime |
| `library/node` | `22-alpine` | amd64, arm64/v8, arm/v6, arm/v7, s390x | Alpine 3.25 | `sha256:83d923b3...96400` | docker.io | Build |
| `nginxinc/nginx-unprivileged` | `alpine` | 386, amd64, arm64, arm/v6, arm/v7, ppc64le, riscv64, s390x | Alpine | `sha256:b5047b9b...b8f1e` | docker.io | Runtime |
| `library/nginx` | `alpine` | 386, amd64, arm64/v8, arm/v6, arm/v7, ppc64le, riscv64, s390x | Alpine | `sha256:25a0ee12...dc2c8` | docker.io | Proxy |
| `library/postgres` | `16-alpine` | 386, amd64, arm64/v8, arm/v6, arm/v7, ppc64le, riscv64, s390x | Alpine 3.25 | `sha256:e7642ac3...502c93` | docker.io | Database |
| `prom/prometheus` | `v3.1.0` | amd64, arm64, arm, ppc64le, s390x | Multi-platform | `sha256:6559acbd...4e218` | docker.io | Metrics |
| `prom/alertmanager` | `v0.28.0` | amd64, arm64, arm, ppc64le, s390x | Multi-platform | `sha256:d5155cfa...8c7d8` | docker.io | Alerting |
| `prom/node-exporter` | `v1.8.2` | amd64, arm64, arm, ppc64le, s390x | Multi-platform | `sha256:4032c6d5...e7706` | docker.io | Host metrics |
| `prometheuscommunity/postgres-exporter` | `v0.16.0` | amd64, arm64, arm, ppc64le | Multi-platform | `sha256:6999a765...a2bb0` | docker.io | DB metrics |
| `prom/blackbox-exporter` | `v0.25.0` | amd64, arm64, arm, ppc64le | Multi-platform | `sha256:b04a9fef...d63e` | docker.io | Probe metrics |

To'liq digest'lar `docs/deployment/DOCKER_IMAGE_UPDATE_POLICY.md` da.

---

## 2. Registry verification

Har bir image `docker buildx imagetools inspect` orqali Docker Hub registry'dan
tekshirildi. Digest taxmin qilinmadi va qo'lda yaratilmadi.

- Barcha digest'lar mavjud va tanlangan tag bilan mos keldi.
- `node:22-alpine` va `eclipse-temurin:21-jdk-alpine` qayta `docker pull`
  qilindi; registry qaytargan digest index digest'iga aynan mos.
- Lokal mavjud image'larning `RepoDigests` qiymatlari ham index digest'iga mos:
  `eclipse-temurin:21-jre-alpine`, `nginxinc/nginx-unprivileged:alpine`,
  `nginx:alpine`, `postgres:16-alpine`.
- Platforma ro'yxatlari tekshirildi; amd64 va arm64 barcha production
  image'larda mavjud.

### Multi-platform vs platform-specific digest

Dockerfile/Compose'da **multi-platform index digest** ishlatiladi. U bitta
reference ostida barcha platformalarni saqlaydi. Platform-specific manifest
digest'lari faqat audit uchun farq qiladi, masalan:

| Image | Index digest | linux/amd64 manifest digest |
|---|---|---|
| `eclipse-temurin:21-jdk-alpine` | `sha256:c07bb82e...` | `sha256:2537ea1d...` |
| `eclipse-temurin:21-jre-alpine` | `sha256:5d7689f4...` | `sha256:c788d7d9...` |
| `node:22-alpine` | `sha256:83d923b3...` | `sha256:b68355f5...` |
| `nginxinc/nginx-unprivileged:alpine` | `sha256:b5047b9b...` | `sha256:c3bcf3d1...` |
| `nginx:alpine` | `sha256:25a0ee12...` | `sha256:fce2b71d...` |
| `postgres:16-alpine` | `sha256:e7642ac3...` | `sha256:a21b89cb...` |

Platform-specific digest'ni Dockerfile'ga yozish boshqa arxitekturada build'ni
buzadi, shuning uchun index digest tanlandi.

---

## 3. Image digest'lar

Yakuniy pinning jadvali:

| Image | Tag | Verified digest | Pinned | Scan (CRIT/HIGH/MED) |
|---|---|---|---|---|
| Backend build base | `21-jdk-alpine` | `sha256:c07bb82e...22f13` | YES | n/a (build) |
| Backend runtime base | `21-jre-alpine` | `sha256:5d7689f4...4ce70` | YES | 0/0/0 |
| Frontend build base | `22-alpine` | `sha256:83d923b3...96400` | YES | n/a (build) |
| Frontend runtime base | `alpine` | `sha256:b5047b9b...b8f1e` | YES | 0/0/0 |
| Proxy | `alpine` | `sha256:25a0ee12...dc2c8` | YES | 0/0/0 |
| PostgreSQL | `16-alpine` | `sha256:e7642ac3...502c93` | YES | 0/0/0 |
| 5 monitoring images | fixed tags | registry-verified | YES | not scanned in R10.1 |

Scan raqamlari yakuniy `vetconnect-prod-*:r10.1` image'lari bo'yicha.

---

## 4. O'zgartirilgan Dockerfile va Compose fayllari

| Fayl | O'zgarish |
|---|---|
| `backend/Dockerfile` | JDK build va JRE runtime base'lari digest bilan pin qilindi |
| `frontend/Dockerfile` | Node build va nginx-unprivileged runtime digest bilan pin qilindi |
| `infrastructure/docker/nginx.Dockerfile` | `nginx:alpine` digest bilan pin qilindi |
| `infrastructure/docker/postgres.Dockerfile` | `postgres:16-alpine` digest bilan pin qilindi (major 16 saqlandi) |
| `docker-compose.yml` | Dev PostgreSQL image digest bilan pin qilindi |
| `infrastructure/monitoring/docker-compose.monitoring.yml` | 5 monitoring image digest bilan pin qilindi |
| `docs/deployment/DOCKER_IMAGE_UPDATE_POLICY.md` | **Yangi** update policy |

Non-root (`USER vetconnect`, `USER nginx`, `USER postgres`), health check,
volume'lar, internal network va port sozlamalari o'zgartirilmadi.

---

## 5. Image update policy

Yaratildi: `docs/deployment/DOCKER_IMAGE_UPDATE_POLICY.md`.

Qamraydi: update sabablari, security patch tekshiruvi, digest olish tartibi,
Trivy talablari, regression testlar, rollback, provenance va audit trail.
Image yangilanishi avtomatik production'ga qo'llanmaydi.

---

## 6. Build natijalari

Barcha production image'lar yangi digest pinning bilan ketma-ket qayta build qilindi:

| Image | Natija |
|---|---|
| `vetconnect-prod-backend:r10.1` | PASS |
| `vetconnect-prod-frontend:r10.1` | PASS |
| `vetconnect-prod-proxy:r10.1` | PASS |
| `vetconnect-prod-postgres:r10.1` | PASS |

Compose validatsiyasi:

- `docker-compose.prod.yml`: PASS (majburiy env'lar dummy qiymatlar bilan).
- `docker-compose.prod.yml` + `docker-compose.staging.yml`: PASS.
- `docker-compose.yml`: PASS.
- `docker-compose.e2e.yml` overlay: PASS.
- Monitoring Compose: PASS (dummy interpolation qiymatlari bilan).

---

## 7. Trivy natijalari

Trivy `0.77.0`, `--severity CRITICAL,HIGH,MEDIUM`, `--ignore-unfixed` ishlatilmadi.

| Image | CRITICAL | HIGH | MEDIUM | R10 bilan solishtirish |
|---|---:|---:|---:|---|
| Backend | 0 | 0 | 0 | Yomonlashmagan |
| Frontend | 0 | 0 | 0 | Yomonlashmagan |
| Proxy | 0 | 0 | 0 | Yomonlashmagan |
| PostgreSQL | 0 | 0 | 0 | Yomonlashmagan |

R10 dagi 0 CRITICAL/HIGH natijasi qayta tasdiqlandi; MEDIUM ham 0.

---

## 8. Smoke test

Izolyatsiyalangan `r101-smoke3` Docker network va yangi `r101-pgdata`
volume'ida bajarildi; real production/developer ma'lumotlariga tegilmadi.

| Tekshiruv | Natija |
|---|---|
| PostgreSQL init va `pg_isready` | PASS |
| Backend startup va health | PASS (`healthy`) |
| Frontend startup va health | PASS (`healthy`) |
| Proxy startup va `/healthz` | PASS (`ok`) |
| Proxy orqali frontend HTTP | PASS (HTML javob) |

Dastlabki urinishlarda backend CORS `localhost` qiymati sabab prod profil
tomonidan rad etildi va frontend backend upstream'i yo'qligi sabab to'xtadi.
Bu image nuqsoni emas, test harness env/tartib xatosi edi; to'g'ri env bilan
barcha tekshiruvlar o'tdi.

### Backup/restore regression

Izolyatsiyalangan PostgreSQL'da `pg_dump -Fc` → yangi DB'ga `pg_restore`:
source 2 qator, restored 2 qator. PASS.

### R8 E2E regression

`frontend/e2e/r8-business-workflows.spec.ts` izolyatsiyalangan E2E stack'da
(PostgreSQL `vetconnect_e2e`, backend `58080`, Playwright Chromium):
**3/3 PASS**. Stack `down -v` bilan faqat `vetconnect-e2e` project doirasida
tozalandi.

---

## 9. Non-root verification

| Container | UID/GID | User | Natija |
|---|---|---|---|
| Backend | 101 | `vetconnect` | PASS |
| Frontend | 101 | `nginx` | PASS |
| PostgreSQL | 70 | `postgres` | PASS |

R10 hardening saqlandi.

---

## 10. Qolgan pin qilinmagan image'lar

Production/staging runtime va build reference'lari: **barchasi pin qilingan**.

Doiraga kirmaydigan, pin qilinmagan reference'lar:

| Reference | Joy | Sabab |
|---|---|---|
| `eclipse-temurin:21-jdk-alpine`, `21-jre-alpine` | `.freebuff/backend-verify/Dockerfile` | Agent scratch workspace; production/staging emas |
| `aquasec/trivy:0.77.0` | R11 CI workflow | CI scanner tooling; production image emas va R11 boshqa agentining uncommitted ishi o'zgartirilmadi |
| Testcontainers dinamik image'lari | Backend testlari | Test-time only; production runtime emas |

## 11. Rollback imkoniyati

- Digest o'zgarishlari oddiy matn qatorlari; `git revert` yoki qo'lda oldingi
  digestga qaytarish mumkin.
- Oldingi image'lar lokal cache'da mavjud bo'lsa, `docker compose up -d` bilan
  qayta ishlatiladi.
- PostgreSQL digestini rollback qilishdan oldin backup majburiy; data volume
  saqlanadi va production'da `down -v` ishlatilmaydi.
- Tag mutable bo'lsa ham digest immutable bo'lgani uchun rollback aniq image'ni
  ko'rsatadi.

## 12. Yakuniy qaror

### **PASS**

Asos:

- 6 production/build base image va 5 monitoring image registry'dan tasdiqlangan
  digest bilan pin qilindi.
- PostgreSQL 16 major version saqlandi.
- 4 production image qayta build qilindi; Trivy 0 CRITICAL/HIGH/MEDIUM.
- Startup, health, non-root, PostgreSQL init, backup/restore va R8 E2E
  regressionlari PASS.
- Qolgan pin qilinmagan reference'lar production doirasiga kirmaydi.

Commit/push qilinmadi; production deployment bajarilmadi.
