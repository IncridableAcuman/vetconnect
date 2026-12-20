# VetConnect — Staging Infrastructure Requirements

- **Sana:** 2026-12-19
- **Branch / HEAD:** `main` / `04f9952`
- **Manba:** `docs/deployment/PRIVATE_BETA_DEPLOYMENT_RUNBOOK.md`,
  `docs/audit/PRIVATE_BETA_DEPLOYMENT_PREPARATION_REPORT.md`,
  `docs/audit/RELEASE_CANDIDATE_RC1_READINESS_REPORT.md`
- **Holat:** talablar aniqlangan; staging serveri va domain hali mavjud emas.

Hech qanday server sotib olinmadi, DNS o'zgartirilmadi, TLS o'rnatilmadi va
deployment qilinmadi. Quyidagi jadval faqat bu muhitda dalil bilan
tasdiqlangan narsani "Available" deb belgilaydi.

---

## 1. Talablar jadvali

| # | Resurs | Talab | Available | Missing | Blocked | Izoh |
|---|---|---|---|---|---|---|
| 1 | VPS / server | 4 vCPU, 8 GB RAM, 80 GB SSD (minimal private beta) | Yo'q | Ha | **Ha** | Bu muhitda staging host yo'q; server sotib olish taqiqlangan |
| 2 | CPU | 4 vCPU | Yo'q | Ha | Ha | O'lchov emas, RC1 stack hajmidan kelib chiqqan tavsiya |
| 3 | RAM | 8 GB | Yo'q | Ha | Ha | JVM + Postgres + nginx + build uchun zaxira |
| 4 | Disk | 80 GB SSD + backup uchun qo'shimcha joy | Yo'q | Ha | Ha | Image'lar ~1.2 GB, qolgani data/backup |
| 5 | Linux distribution | Ubuntu 22.04/24.04 LTS yoki ekvivalent | Yo'q | Ha | Ha | Lokal mashina Ubuntu emas (HP laptop) |
| 6 | Public IP | Statik IPv4 (IPv6 ixtiyoriy) | Yo'q | Ha | Ha | Server yo'q |
| 7 | Domain / subdomain | `staging.<domain>` | Yo'q | Ha | Ha | DNS o'zgartirish taqiqlangan |
| 8 | DNS A/AAAA | A record staging host IP'ga | Yo'q | Ha | Ha | Domain yo'q |
| 9 | TLS certificate | `fullchain.pem` + `privkey.pem` | Yo'q | Ha | Ha | Domain va server yo'q; ACME ham yo'q |
| 10 | SSH access | Deploy user + kalit (operator beradi) | Yo'q | Ha | Ha | Repoda SSH host config yo'q; private key o'qilmadi |
| 11 | Firewall | 80/443 ochiq, SSH operator IP'dan, qolgani yopiq | Yo'q | Ha | Ha | Server yo'q |
| 12 | Backup storage | Lokal `/var/backups/vetconnect` + offsite | Qisman (skriptlar) | Ha | Ha | Skriptlar bor; real disk/offsite bucket yo'q |
| 13 | Monitoring / alert destination | Webhook yoki Telegram/Slack relay | Yo'q | Ha | Ha | Faqat lokal log adapteri mavjud |
| 14 | Secrets | JWT secret, DB parol, admin parol | Yo'q | Ha | Ha | Qiymatlar yaratilmadi va hisobotga yozilmadi |
| 15 | Docker + Compose | Docker Engine 24+, Compose v2 | **Ha (lokal)** | Yo'q | Yo'q | Lokal build va `config -q` bajarildi |
| 16 | Release artefaktlari | Compose, Dockerfile'lar, nginx template, backup/monitoring skriptlari | **Ha** | Yo'q | Yo'q | Repoda mavjud va tekshirilgan |
| 17 | Staging Compose overlay | Alohida project/container nomlari | **Ha** | Yo'q | Yo'q | `docker-compose.staging.yml` qo'shildi va validatsiya qilindi |

**Required** = staging uchun zarur. **Available** = bu muhitda dalil bilan
mavjud. **Missing** = hali taqdim etilmagan. **Blocked** = tashqi resurs yoki
ruxsat bo'lmagani uchun bu bosqichda hal qilib bo'lmaydi.

---

## 2. Sizing va platforma tavsiyasi

- **CPU/RAM:** 4 vCPU / 8 GB RAM. Bu benchmark emas: backend JVM, PostgreSQL,
  ikkita nginx va vaqti-vaqti bilan image build bitta hostda ishlaydi.
- **Disk:** 80 GB SSD. Image'lar (backend 559 MB, frontend 77 MB, postgres 435 MB,
  nginx 75 MB) + database + uploads + 7 kunlik backup.
- **OS:** Ubuntu 22.04/24.04 LTS (yoki shu darajadagi distro).
- **Docker:** Engine 24+ va Compose v2 plugin.
- **Timezone:** UTC, NTP sinxronizatsiyasi.

---

## 3. Staging va production ajratish

| Element | Staging | Production |
|---|---|---|
| Compose project | `vetconnect-staging` | `vetconnect-prod` |
| Overlay | `docker-compose.staging.yml` | `docker-compose.prod.yml` |
| Hostname | `staging.<domain>` | `beta.<domain>` / `app.<domain>` |
| Env fayl | `/etc/vetconnect/staging.env` (600) | `/etc/vetconnect/production.env` |
| Volume'lar | `vetconnect-staging_*` | `vetconnect-prod_*` |
| Database | `vetconnect_staging` | `vetconnect` |
| Backup root | `/var/backups/vetconnect-staging` | `/var/backups/vetconnect` |
| Backup offsite prefix | `vetconnect-staging` | `vetconnect` |
| Alert channel | Staging webhook/log | Production webhook |
| Ma'lumotlar | Sintetik test ma'lumotlari | Real beta foydalanuvchilar |

Staging production ma'lumotlarini ishlatmasligi kerak.

---

## 4. Deployment gate holati

`docs/deployment/STAGING_DEPLOYMENT_RUNBOOK.md §2` dagi 7 shart:

| # | Shart | Holat |
|---|---|---|
| 1 | Server mavjud | **BAJARILMAGAN** |
| 2 | Ruxsatli SSH access | **BAJARILMAGAN** |
| 3 | Domain/DNS sozlangan | **BAJARILMAGAN** |
| 4 | TLS tayyor | **BAJARILMAGAN** |
| 5 | Env variables xavfsiz taqdim etilgan | **BAJARILMAGAN** (faqat ismlar inventari bor) |
| 6 | Backup strategiyasi tasdiqlangan | **BAJARILMAGAN** (hujjatlashtirilgan, sozlanmagan) |
| 7 | Foydalanuvchi deployment'ga aniq ruxsat bergan | **BERILMAGAN** |

Deployment boshlanmadi. Yakuniy holat: **WAITING FOR SERVER ACCESS**.
