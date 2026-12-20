# VetConnect Release Process

- **Scope:** staging va production release jarayoni.
- **Printsip:** release faqat barcha majburiy gate’lar yashil bo‘lganda va inson
  tomonidan tasdiqlanganda amalga oshiriladi. Hech qanday avtomatik release yoki
  deploy yo‘q.
- **Bog‘liq hujjatlar:** `DOCKER_IMAGE_UPDATE_POLICY.md`,
  `PRODUCTION_DEPLOYMENT_RUNBOOK.md`, `BACKUP_AND_RESTORE_RUNBOOK.md`,
  `INCIDENT_RESPONSE_RUNBOOK.md`.

## 1. Versioning siyosati

**Semantic Versioning 2.0.0** (`MAJOR.MINOR.PATCH`):

| Qism | Qachon oshiriladi |
|---|---|
| MAJOR | Mos kelmaydigan API/DB o‘zgarishi yoki breaking change |
| MINOR | Yangi backward-compatible funksiya |
| PATCH | Backward-compatible bug fix, security patch |

Pre-release: `-rc.N` (masalan `v1.2.0-rc.1`). Release candidate production
bilan bir xil kod va konfiguratsiyani ishlatishi kerak.

## 2. Release tag formati

- Annotated tag: `vMAJOR.MINOR.PATCH` (masalan `v1.2.0`).
- Release candidate: `vMAJOR.MINOR.PATCH-rc.N`.
- Tag faqat `main` branch’dagi tasdiqlangan commit’ga qo‘yiladi.
- Tag message’da release summasi va audit hisobot havolasi bo‘ladi.
- Tag himoyalangan bo‘lishi tavsiya etiladi (`v*` ruleset/tag protection).

```bash
git tag -a v1.2.0 -m "VetConnect v1.2.0"
# Push faqat release approver tomonidan, alohida ruxsat bilan
git push origin v1.2.0
```

## 3. Release oldidan majburiy testlar

Ketma-ket bajariladi:

```bash
# Backend
cd backend
./gradlew --no-daemon compileJava compileTestJava
./gradlew --no-daemon cleanTest test --max-workers=1

# Frontend
cd ../frontend
npm ci
npm run typecheck
npm test
npm run build
npm audit --omit=dev

# E2E (izolyatsiyalangan stack)
# R8 desktop + responsive project’lar
```

Minimal natijalar:

| Tekshiruv | Minimal |
|---|---|
| Backend tests | 612/612, 0 failure |
| Frontend tests | 436/436, 65 fayl |
| Frontend build | PASS |
| E2E R8 | 3/3 PASS |
| Responsive | 30 passed, faqat kutilgan skip’lar |

Test soni kamaysa yoki skip ko‘paysa, sabab release notes’da tushuntirilishi
shart.

## 4. Security scan talablari

| Scan | Talab |
|---|---|
| Trivy image (backend/frontend/proxy/postgres) | CRITICAL=0, HIGH=0; MEDIUM baseline’dan yomonlashmasin |
| Trivy config (Dockerfile/Compose) | CRITICAL=0, HIGH=0 |
| OSV / SCA | CRITICAL/HIGH advisory yo‘q |
| `npm audit --omit=dev` | HIGH+ yo‘q |
| Secrets | Repo va artifact’larda secret yo‘q |
| Action pinning | Barcha `uses:` 40-hex SHA |

`--ignore-unfixed`, `.trivyignore` yoki gate’ni o‘chirish bilan release
qilinmaydi. Istisno faqat yozma risk acceptance va audit hisoboti bilan.

## 5. Migration tekshiruvi

1. Liquibase changelog tartibi va checksum’lari tekshiriladi.
2. Fresh database’da to‘liq changelog qo‘llanadi.
3. Staging nusxasida mavjud DB ustidan upgrade sinaladi.
4. Rollback rejasi va oldingi backup tayyor bo‘ladi.
5. Hibernate `ddl-auto: validate` xatosiz o‘tadi.
6. Migration davomiyligi va lock ta’siri baholanadi.

Migration qaytarib bo‘lmaydigan bo‘lsa, release notes va rollback rejasida
alohida ko‘rsatiladi.

## 6. Backup mavjudligi

Release oldidan:

- Production/staging DB backup olinadi va `verify-backup.sh` bilan tekshiriladi.
- Uploads backup’i olinadi.
- Restore drill natijasi (oxirgi DR drill) mavjud bo‘lishi kerak.
- Offsite backup credential’lari mavjud bo‘lsa, offsite nusxa tasdiqlanadi.
- Backup olinmagan yoki verify qilinmagan bo‘lsa, release bloklanadi.

## 7. Rollback rejasi

1. Oldingi release tag va image digest’ini aniqlash.
2. DB backup’ini tekshirish.
3. Application image’ni oldingi digest’ga qaytarish.
4. Zarur bo‘lsa DB restore (faqat tasdiqlangan reja bilan).
5. Compose `up -d` va health check.
6. Smoke testlar.
7. Incident yozuvi va root cause analysis.

Migratsiya orqaga qaytarilmasa, rollback faqat backup restore orqali bo‘ladi;
bu oldindan hujjatlashtirilishi kerak.

## 8. Release notes

Har bir release uchun:

- Versiya va sana.
- Yangi funksiyalar, tuzatishlar, xavfsizlik o‘zgarishlari.
- Breaking change va migration eslatmalari.
- Ma’lum cheklovlar va risklar.
- Audit hisobot havolalari.
- Rollback bo‘yicha qisqa ko‘rsatma.

Release notes foydalanuvchiga ko‘rinadigan o‘zgarishlarni va operator uchun
muhim qadamlarni ajratadi.

## 9. Deployment approval

- GitHub Environment (`staging`, `production`) orqali himoyalangan bo‘lishi.
- Kamida 1 approver; production uchun 2 approver tavsiya etiladi.
- Required checks yashil bo‘lmaguncha merge/release bloklanadi.
- Admin bypass cheklanadi.
- Release va deploy qo‘lda, inson tomonidan tasdiqlanadi.

## 10. Post-release smoke test

Deploymentdan keyin:

1. `GET /actuator/health` → `UP`.
2. Proxy `/healthz` HTTP va HTTPS.
3. Login/logout va refresh cookie.
4. Public katalog (veterinary/pharmacy/livestock).
5. Admin panel va moderation sahifasi.
6. Notification badge va ichki `actionUrl`.
7. File upload (kichik test fayl).
8. DB connection va migration holati.
9. Error loglarda yangi 5xx yo‘qligi.
10. Monitoring alert holati.

Muammo bo‘lsa, darhol rollback rejasi ishga tushadi.

## 11. Release checklist

- [ ] Backend tests PASS
- [ ] Frontend tests PASS
- [ ] Frontend build PASS
- [ ] Liquibase migration validation PASS
- [ ] E2E PASS
- [ ] Trivy vulnerability scan PASS
- [ ] Trivy misconfiguration scan PASS
- [ ] Backup verification PASS
- [ ] Production environment validation PASS
- [ ] Rollback plan available
- [ ] Release notes tayyor
- [ ] Deployment approval olingan
- [ ] Post-release smoke test PASS

Checklist to‘liq bo‘lmasa, release `NOT READY` hisoblanadi.

## 12. Hozirgi holat (2026-12-20)

- Repoda hali release tag yoki GitHub Release yo‘q (`tags=0`, `releases=0`).
- Branch protection/ruleset tasdiqlanmagan.
- Production/staging server, TLS va offsite backup credential’lari mavjud emas.
- Shuning uchun bu hujjat jarayon ta’rifi; real release hali bajarilmagan.
