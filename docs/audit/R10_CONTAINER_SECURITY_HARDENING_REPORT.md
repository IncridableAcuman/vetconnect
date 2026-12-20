# VetConnect — R10 Container Security Hardening & Vulnerability Remediation

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `754f93e`
- **Scanner:** Trivy `aquasec/trivy:latest` (vulnerability + secret scanner)
- **Yakuniy qaror:** **PASS WITH LIMITATIONS**

> R10 yakunida backend, frontend, proxy va PostgreSQL production image’larida
> **0 CRITICAL, 0 HIGH, 0 MEDIUM** qoldi. Qolgan cheklovlar image taglarining
> digest’ga pin qilinmagani va CI’da doimiy CVE gate yo‘qligi bilan bog‘liq.

---

## 1. Preflight

| Tekshiruv | Natija |
|---|---|
| Git holati | `main...origin/main`; R7/R8 dan qolgan modified va untracked fayllar saqlangan |
| R9 hisoboti | `docs/audit/R9_PRODUCTION_READINESS_REPORT.md` o‘qildi |
| Trivy | Binary yo‘q edi; `aquasec/trivy:latest` Docker orqali ishlatildi |
| Mavjud Trivy JSON artifactlar | Repoda topilmadi |
| Docker | Ishlayapti |
| PostgreSQL image | `postgres:16-alpine` |
| `.env` / secretlar | O‘qilmadi, logga chiqarilmadi |
| `git reset/clean/stash` | Ishlatilmadi |

Concurrent agentlarning `application-prod.yml`, `docker-compose.prod.yml`,
`frontend/Dockerfile` va R9/deployment hujjatlaridagi o‘zgarishlari saqlab
qolindi va faqat R10 uchun zarur qatorlar qo‘shildi.

---

## 2. R9 natijalarini mustaqil tekshirish

R9 hisobotidagi raqamlar:

| Image | R9 |
|---|---|
| Backend | 0 CRITICAL / 19 HIGH |
| Frontend | 0 CRITICAL / 9 HIGH |
| PostgreSQL | 0 CRITICAL / 4 HIGH |

R10 mustaqil Trivy skani (2026-12-20, yangilangan vuln DB):

| Image | CRITICAL | HIGH | MEDIUM | LOW | UNKNOWN |
|---|---:|---:|---:|---:|---:|
| Backend (R9 image) | 0 | 19 | 22 | 13 | 0 |
| Frontend (R9 image) | 0 | 9 | 7 | 3 | 0 |
| PostgreSQL (latest official image) | 1 | 33 | 37 | 7 | 1 |

Backend va frontend raqamlari R9 bilan mos. PostgreSQL farqi:
- R9 eski image digest/DB natijasini va asosan **OS paketlarini** hisoblagan.
- Yangi official image’da `gosu` Go binary’si bor; Trivy uning `stdlib` va
  `golang.org/x/sys` zaifliklarini CRITICAL/HIGH sifatida ko‘rsatadi.
- Bu natija yashirilmadi va suppress qilinmadi.

---

## 3. Initial CVE inventory

Quyidagi jadvallar dastlabki skan natijalaridan avtomatik hosil qilindi
(faqat CRITICAL/HIGH/MEDIUM). `Fixed` ustunida upstream tuzatilgan versiya
ko‘rsatilgan; `-` bo‘lsa hozircha rasmiy tuzatish yo‘q.

### 3.1 Backend (`vetconnect-prod-backend:latest`)

41 ta yozuv.

| Severity | CVE | Package | Installed | Fixed | Target |
|---|---|---|---|---|---|
| HIGH | CVE-2026-124747 | busybox | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-140044 | busybox | 1.37.0-r31 | 1.37.0-r32 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-38754 | busybox | 1.37.0-r31 | 1.37.0-r33 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-124747 | busybox-binsh | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-140044 | busybox-binsh | 1.37.0-r31 | 1.37.0-r32 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-38754 | busybox-binsh | 1.37.0-r31 | 1.37.0-r33 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-107494 | libcrypto3 | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-124709 | libcrypto3 | 3.5.9-r1 | 3.5.9-r2 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-107494 | libssl3 | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-124709 | libssl3 | 3.5.9-r1 | 3.5.9-r2 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-107494 | openssl | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-124709 | openssl | 3.5.9-r1 | 3.5.9-r2 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-119373 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-119374 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-119379 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-119586 | sqlite-libs | 3.53.4-r0 | 3.54.1-r1 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-124747 | ssl_client | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-140044 | ssl_client | 1.37.0-r31 | 1.37.0-r32 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-38754 | ssl_client | 1.37.0-r31 | 1.37.0-r33 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38753 | busybox | 1.37.0-r31 | 1.37.0-r34 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38755 | busybox | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38753 | busybox-binsh | 1.37.0-r31 | 1.37.0-r34 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38755 | busybox-binsh | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-121482 | libcrypto3 | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-84786 | libcrypto3 | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-124317 | libexpat | 2.10.0-r0 | 2.11.0-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-128241 | libexpat | 2.10.0-r0 | 2.11.0-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-134703 | libexpat | 2.10.0-r0 | 2.11.0-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-121482 | libssl3 | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-84786 | libssl3 | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-121482 | openssl | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-84786 | openssl | 3.5.9-r1 | 3.5.10-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-119371 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-119372 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-119375 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-119376 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-119378 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-119591 | sqlite-libs | 3.53.4-r0 | 3.54.1-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38753 | ssl_client | 1.37.0-r31 | 1.37.0-r34 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38755 | ssl_client | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-backend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-4738 | zlib | 1.3.2-r1 | 1.4-r0 | vetconnect-prod-backend:latest (alpine 3.24.4) |

### 3.2 Frontend (`vetconnect-prod-frontend:latest`)

16 ta yozuv.

| Severity | CVE | Package | Installed | Fixed | Target |
|---|---|---|---|---|---|
| HIGH | CVE-2026-124747 | busybox | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-140044 | busybox | 1.37.0-r31 | 1.37.0-r32 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-38754 | busybox | 1.37.0-r31 | 1.37.0-r33 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-124747 | busybox-binsh | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-140044 | busybox-binsh | 1.37.0-r31 | 1.37.0-r32 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-38754 | busybox-binsh | 1.37.0-r31 | 1.37.0-r33 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-124747 | ssl_client | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-140044 | ssl_client | 1.37.0-r31 | 1.37.0-r32 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| HIGH | CVE-2026-38754 | ssl_client | 1.37.0-r31 | 1.37.0-r33 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38753 | busybox | 1.37.0-r31 | 1.37.0-r34 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38755 | busybox | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38753 | busybox-binsh | 1.37.0-r31 | 1.37.0-r34 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38755 | busybox-binsh | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38753 | ssl_client | 1.37.0-r31 | 1.37.0-r34 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-38755 | ssl_client | 1.37.0-r31 | 1.37.0-r35 | vetconnect-prod-frontend:latest (alpine 3.24.4) |
| MEDIUM | CVE-2026-4738 | zlib | 1.3.2-r1 | 1.4-r0 | vetconnect-prod-frontend:latest (alpine 3.24.4) |

### 3.3 PostgreSQL (`postgres:16-alpine`, latest official)

71 ta yozuv.

| Severity | CVE | Package | Installed | Fixed | Target |
|---|---|---|---|---|---|
| CRITICAL | CVE-2025-68121 | stdlib | v1.24.6 | 1.24.13, 1.25.7, 1.26.0-rc.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-124747 | busybox | 1.38.0-r9 | 1.38.0-r12 | postgres:16-alpine (alpine 3.25.1) |
| HIGH | CVE-2026-124747 | busybox-binsh | 1.38.0-r9 | 1.38.0-r12 | postgres:16-alpine (alpine 3.25.1) |
| HIGH | CVE-2026-124747 | ssl_client | 1.38.0-r9 | 1.38.0-r12 | postgres:16-alpine (alpine 3.25.1) |
| HIGH | CVE-2025-61726 | stdlib | v1.24.6 | 1.24.12, 1.25.6 | usr/local/bin/gosu |
| HIGH | CVE-2025-61729 | stdlib | v1.24.6 | 1.24.11, 1.25.5 | usr/local/bin/gosu |
| HIGH | CVE-2026-111943 | stdlib | v1.24.6 | 1.26.10, 1.27.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-25679 | stdlib | v1.24.6 | 1.25.8, 1.26.1 | usr/local/bin/gosu |
| HIGH | CVE-2026-27145 | stdlib | v1.24.6 | 1.25.11, 1.26.4 | usr/local/bin/gosu |
| HIGH | CVE-2026-32280 | stdlib | v1.24.6 | 1.25.9, 1.26.2 | usr/local/bin/gosu |
| HIGH | CVE-2026-32281 | stdlib | v1.24.6 | 1.25.9, 1.26.2 | usr/local/bin/gosu |
| HIGH | CVE-2026-32283 | stdlib | v1.24.6 | 1.25.9, 1.26.2 | usr/local/bin/gosu |
| HIGH | CVE-2026-33811 | stdlib | v1.24.6 | 1.25.10, 1.26.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-33814 | stdlib | v1.24.6 | 1.25.10, 1.26.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-33818 | stdlib | v1.24.6 | 1.25.13, 1.26.6, 1.27.0-rc.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-39820 | stdlib | v1.24.6 | 1.25.10, 1.26.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-39821 | stdlib | v1.24.6 | 1.25.13, 1.26.6, 1.27.0-rc.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-39822 | stdlib | v1.24.6 | 1.25.12, 1.26.5, 1.27.0-rc.2 | usr/local/bin/gosu |
| HIGH | CVE-2026-39836 | stdlib | v1.24.6 | 1.25.10, 1.26.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-42499 | stdlib | v1.24.6 | 1.25.10, 1.26.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-42504 | stdlib | v1.24.6 | 1.25.11, 1.26.4 | usr/local/bin/gosu |
| HIGH | CVE-2026-56853 | stdlib | v1.24.6 | 1.25.13, 1.26.6, 1.27.0-rc.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-56858 | stdlib | v1.24.6 | 1.25.13, 1.26.6, 1.27.0-rc.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-56859 | stdlib | v1.24.6 | 1.25.13, 1.26.6, 1.27.0-rc.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-56860 | stdlib | v1.24.6 | 1.25.13, 1.26.6, 1.27.0-rc.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-56862 | stdlib | v1.24.6 | 1.25.13, 1.26.6, 1.27.0-rc.3 | usr/local/bin/gosu |
| HIGH | CVE-2026-78667 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| HIGH | CVE-2026-78669 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| HIGH | CVE-2026-97031 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| HIGH | CVE-2026-97044 | stdlib | v1.24.6 | 1.26.12, 1.27.5 | usr/local/bin/gosu |
| HIGH | CVE-2026-97047 | stdlib | v1.24.6 | 1.26.12, 1.27.5 | usr/local/bin/gosu |
| HIGH | CVE-2026-97048 | stdlib | v1.24.6 | 1.26.12, 1.27.5 | usr/local/bin/gosu |
| HIGH | CVE-2026-97049 | stdlib | v1.24.6 | 1.26.12, 1.27.5 | usr/local/bin/gosu |
| HIGH | CVE-2026-97053 | stdlib | v1.24.6 | 1.26.12, 1.27.5 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-38753 | busybox | 1.38.0-r9 | 1.38.0-r10 | postgres:16-alpine (alpine 3.25.1) |
| MEDIUM | CVE-2026-38755 | busybox | 1.38.0-r9 | 1.38.0-r13 | postgres:16-alpine (alpine 3.25.1) |
| MEDIUM | CVE-2026-38753 | busybox-binsh | 1.38.0-r9 | 1.38.0-r10 | postgres:16-alpine (alpine 3.25.1) |
| MEDIUM | CVE-2026-38755 | busybox-binsh | 1.38.0-r9 | 1.38.0-r13 | postgres:16-alpine (alpine 3.25.1) |
| MEDIUM | CVE-2026-38753 | ssl_client | 1.38.0-r9 | 1.38.0-r10 | postgres:16-alpine (alpine 3.25.1) |
| MEDIUM | CVE-2026-38755 | ssl_client | 1.38.0-r9 | 1.38.0-r13 | postgres:16-alpine (alpine 3.25.1) |
| MEDIUM | CVE-2025-47912 | stdlib | v1.24.6 | 1.24.8, 1.25.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-58183 | stdlib | v1.24.6 | 1.24.8, 1.25.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-58185 | stdlib | v1.24.6 | 1.24.8, 1.25.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-58187 | stdlib | v1.24.6 | 1.24.9, 1.25.3 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-58188 | stdlib | v1.24.6 | 1.24.8, 1.25.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-58189 | stdlib | v1.24.6 | 1.24.8, 1.25.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-61723 | stdlib | v1.24.6 | 1.24.8, 1.25.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-61724 | stdlib | v1.24.6 | 1.24.8, 1.25.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-61725 | stdlib | v1.24.6 | 1.24.8, 1.25.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-61727 | stdlib | v1.24.6 | 1.24.11, 1.25.5 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-61728 | stdlib | v1.24.6 | 1.24.12, 1.25.6 | usr/local/bin/gosu |
| MEDIUM | CVE-2025-61730 | stdlib | v1.24.6 | 1.24.12, 1.25.6 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-27142 | stdlib | v1.24.6 | 1.25.8, 1.26.1 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-32282 | stdlib | v1.24.6 | 1.25.9, 1.26.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-32288 | stdlib | v1.24.6 | 1.25.9, 1.26.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-32289 | stdlib | v1.24.6 | 1.25.9, 1.26.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-39823 | stdlib | v1.24.6 | 1.25.10, 1.26.3 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-39825 | stdlib | v1.24.6 | 1.25.10, 1.26.3 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-39826 | stdlib | v1.24.6 | 1.25.10, 1.26.3 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-42505 | stdlib | v1.24.6 | 1.25.12, 1.26.5, 1.27.0-rc.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-42507 | stdlib | v1.24.6 | 1.25.11, 1.26.4 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-56866 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-78659 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-78660 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-78663 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-94439 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-94440 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-94448 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-97030 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-97032 | stdlib | v1.24.6 | 1.26.9, 1.27.2 | usr/local/bin/gosu |
| MEDIUM | CVE-2026-97054 | stdlib | v1.24.6 | 1.26.11, 1.27.4 | usr/local/bin/gosu |

### 3.4 Paket turi va exploitability xulosasi

| Image | Zaiflik manbasi | Turi | Real attack surface |
|---|---|---|---|
| Backend | `busybox`, `openssl`, `sqlite-libs`, `libexpat`, `zlib` | Runtime OS (base) | Ilova SQLite/FTP ishlatmaydi; TLS proxy’da tugaydi. `wget` faqat healthcheck uchun |
| Frontend | `busybox`, `ssl_client`, `zlib` | Runtime OS (base) | Nginx static file server; busybox applet’lari ishlatilmaydi |
| PostgreSQL | `gosu` (`stdlib`, `x/sys`), `busybox`, `krb5-libs` | Runtime helper + OS | `gosu` faqat container startida root’dan postgres’ga o‘tish uchun; tashqi tarmoqdan boshqarilmaydi |

---

## 4. Remediation

| Image | Qo‘llangan chora | Natija |
|---|---|---|
| Backend | `eclipse-temurin:21-jre-alpine` yangi digest’i + `apk upgrade --no-cache` | 19 HIGH → **0** |
| Frontend | `nginxinc/nginx-unprivileged:alpine` + `apk upgrade --no-cache` + non-root | 9 HIGH → **0** |
| Proxy | `nginx:alpine` asosida `apk upgrade --no-cache` (`nginx.Dockerfile`) | 9 HIGH → **0** |
| PostgreSQL | `postgres:16-alpine` latest + `apk upgrade --no-cache` + `USER postgres` + `gosu` olib tashlandi | 1 CRITICAL / 33 HIGH → **0** |

Batafsil:
- Alpine paketlari (`busybox`, `openssl`, `sqlite-libs`, `krb5-libs`, `zlib`,
  `apk-tools`) uchun `apk upgrade` tuzatilgan versiyalarni o‘rnatdi.
- Frontend `nginxinc/nginx-unprivileged:alpine` ga o‘tkazildi va `8080` portida
  `nginx` UID 101 sifatida ishlaydi.
- PostgreSQL’da `gosu` faqat root bo‘lganda ishlatiladi. Image endi
  `USER postgres` (UID 70) bilan ishga tushadi, shuning uchun `gosu` olib
  tashlandi. Yangi volume bilan initdb va backend ulanishi smoke testda
  tasdiqlandi.
- PostgreSQL major version **o‘zgartirilmadi** (16).

---

## 5. O‘zgartirilgan fayllar

| Fayl | O‘zgarish |
|---|---|
| `backend/Dockerfile` | Runtime stage’da `apk upgrade` |
| `frontend/Dockerfile` | Unprivileged nginx, `apk upgrade`, port 8080, non-root |
| `infrastructure/docker/nginx.Dockerfile` | **Yangi** — nginx proxy uchun `apk upgrade` |
| `infrastructure/docker/postgres.Dockerfile` | **Yangi** — PostgreSQL 16 + `apk upgrade`, `gosu` olib tashlash, `USER postgres` |
| `infrastructure/docker/nginx.conf` | `listen 80` → `listen 8080` |
| `infrastructure/docker/nginx.prod.conf.template` | Frontend upstream `:80` → `:8080` |
| `docker-compose.yml` | Frontend port/healthcheck `8080` |
| `docker-compose.prod.yml` | Postgres/proxy `build`; frontend expose/healthcheck `8080` |

Business logic, API contract va database schema o‘zgartirilmadi.

---

## 6. Oldingi va yangi scan taqqoslash

Final Trivy skan (barcha production image’lar):

| Image | Oldin (C/H/M) | Keyin (C/H/M) | Holat |
|---|---|---|---|
| `vetconnect-prod-backend:r10` | 0 / 19 / 22 | **0 / 0 / 0** | PASS |
| `vetconnect-prod-frontend:r10` | 0 / 9 / 7 | **0 / 0 / 0** | PASS |
| `vetconnect-prod-proxy:r10` | 0 / 9 / 7 | **0 / 0 / 0** | PASS |
| `vetconnect-prod-postgres:r10` | 1 / 33 / 37 | **0 / 0 / 0** | PASS |

Final image’lar:
- backend `sha256:bd772571...` (576 MB)
- frontend `sha256:73058970...` (116 MB)
- postgres `sha256:788f4d99...` (439 MB)
- proxy `sha256:f559c4fd...` (105 MB)

---

## 7. Regression natijalari

Ketma-ket bajarildi; parallel Gradle build ishlatilmadi.

| # | Tekshiruv | Natija |
|---|---|---|
| 1 | Backend compile | **PASS** |
| 2 | Backend full test (`cleanTest test`, `--max-workers=1`) | **PASS — 612 test / 91 class / 0 failure / 0 error / 0 skipped** |
| 3 | Frontend typecheck | **PASS** |
| 4 | Frontend full test | **PASS — 65 fayl / 436 test** |
| 5 | Frontend production build | **PASS** |
| 6 | `docker compose -f docker-compose.prod.yml config -q` | **PASS** (exit 0) |
| 7 | Container startup smoke | **PASS** — postgres, backend, frontend |
| 8 | Health check | **PASS** — uchala konteyner `healthy`; frontend HTTP `200` |
| 9 | Non-root verification | **PASS** — backend `uid=101(vetconnect)`, frontend `uid=101(nginx)`, postgres `uid=70(postgres)` |
| 10 | Backup/restore va ops regressiyasi | **PASS — 161/161** |
| 11 | `git diff --check` | **PASS** |

Container smoke izolyatsiyalangan `r10-smoke` Compose project va yangi volume’da bajarildi; real production yoki mavjud dev ma’lumotlariga tegilmadi.

---

## 8. Qolgan vulnerability’lar va risk acceptance

Final skanda qolgan CRITICAL/HIGH/MEDIUM zaiflik **yo‘q**. Shunga qaramay quyidagi
residual risklar qabul qilinadi:

| ID | Risk | Severity | Sabab | Chora |
|---|---|---|---|---|
| RR1 | Base image taglari digest’ga pin qilinmagan | MEDIUM | `postgres:16-alpine`, `nginx:alpine`, `node:22-alpine` mutable | CI/deploy’da digest pin qilish |
| RR2 | Trivy natijasi vaqtinchalik (point-in-time) | MEDIUM | Yangi CVE’lar keyin chiqishi mumkin | CI’da scheduled scan va severity gate |
| RR3 | Proxy konteyner master process root | LOW | 80/443 portlarini bog‘lash talabi | `cap_drop`, `no-new-privileges` yoki 8080/8443’ga o‘tish |
| RR4 | Runtime image’larda ortiqcha applet’lar (`busybox`) | LOW | Base image tarkibi | Minimal base image’ga o‘tishni keyingi bosqichda ko‘rib chiqish |
| RR5 | SCA faqat image darajasida | LOW | Java/npm dependency scan alohida gate | Mavjud `osv_scan.py` va `npm audit` gate’larini CI’da saqlash |

Risk acceptance asoslangan: hozirgi final image’larda ma’lum CRITICAL/HIGH yo‘q;
qolgan risklar bir martalik scan chegarasi va mutable taglar bilan bog‘liq.

---

## 9. Production deployment uchun bloklovchi masalalar

1. **Image digest pinning va CI CVE gate yo‘q** (MEDIUM) — tavsiya: har bir image’ni digest bilan pin qilish va Trivy gate qo‘shish.
2. **Real production muhiti hali provision qilinmagan** (R9 L1) — VPS, domain, TLS sertifikat.
3. **Offsite backup credential va scheduler yo‘q** (R9 L2).
4. **Monitoring/alert webhook yo‘q** (R9 L4).

R10 doirasida container security bo‘yicha bloklovchi CRITICAL/HIGH topilmadi.

---

## 10. Yakuniy qaror

### **PASS WITH LIMITATIONS**

Asos:
- Barcha production image’larda CRITICAL/HIGH/MEDIUM **0**.
- Backend 612/612, frontend 436/436, backup/ops 161/161 testlar o‘tdi.
- Container startup, health va non-root holati tasdiqlandi.
- Cheklovlar: mutable image taglar, CI’da doimiy CVE gate yo‘qligi va real production muhitining yo‘qligi.

Real production deployment bajarilmadi. Commit/push qilinmadi.
