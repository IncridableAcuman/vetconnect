# VetConnect — R8 End-to-End Business Workflow Validation Report

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `754f93e`
- **Yakuniy natija:** **PASS** (real Chromium execution; final desktop va responsive runlari toza)

---

## 1. Preflight

| Tekshiruv | Natija |
|---|---|
| Git holati | `main...origin/main`; R7 dan 16 modified + 2 untracked R7 hujjati saqlangan |
| R7 hisoboti | `docs/audit/R7_CORE_BUSINESS_WORKFLOWS_IMPLEMENTATION_REPORT.md` o‘qildi |
| R7 kodi | Overwrite qilinmadi |
| Port `58080` | Bo‘sh edi |
| Port `5173` | Boshqa jarayon (`node .../vite`, PID 127738) band edi → **to‘xtatilmadi**, o‘rniga R8 uchun 55173 ishlatildi |
| Docker | Mavjud; `savdocrm-postgres` va lokal PostgreSQL ishlab turgan edi, ularga tegilmadi |
| E2E portlar | `55432`, `58080`, `55173` bo‘sh |

R8 davomida concurrent agentlarning boshqa o‘zgarishlari (`application-prod.yml`,
`docker-compose.prod.yml`, `frontend/Dockerfile`, R9 va deployment hujjatlari)
paydo bo‘ldi. Ular **o‘qilmadi va o‘zgartirilmadi**.

---

## 2. Isolated E2E environment

Mavjud konfiguratsiya ishlatildi:

```bash
docker compose --env-file /tmp/r8-e2e.env \
  -p vetconnect-e2e \
  -f docker-compose.yml -f docker-compose.e2e.yml -f /tmp/r8-override.yml \
  up -d postgres backend
```

| Element | Qiymat |
|---|---|
| Compose project | `vetconnect-e2e` |
| Test database | `vetconnect_e2e` (PostgreSQL 16, port 55432) |
| Backend | `http://127.0.0.1:58080` |
| Frontend (Vite, Playwright boshqaradi) | `http://127.0.0.1:55173` |
| Admin (bootstrap) | `+998900000001` / test-only parol |
| Repo `.env` | **O‘qilmadi**; `/tmp/r8-e2e.env` ishlatildi |
| Production/real user data | **Tegilmadi** |

E2E-only sozlamalar (production kodiga tegilmagan):
- `JWT_ACCESS_TOKEN_TTL=PT10M` — README’dagi `PT30S` oldingi bosqichlarda flake bergani uchun.
- `RATE_LIMIT_*_REQUESTS=1000` — test davomida 429 ni oldini olish uchun. Backend rate-limit testlari alohida suite’da qoplangan.

Backend health: `GET /actuator/health` → `{"groups":["liveness","readiness"],"status":"UP"}`.

Test ma’lumotlari izolyatsiyalangan E2E volume’da; final run oldidan volume tozalandi (faqat E2E data).

---

## 3. R8 E2E spec

Yangi fayl: `frontend/e2e/r8-business-workflows.spec.ts` (3 test).

### 3.1 Livestock workflow

`livestock owner create/edit/sold and admin deactivate/delete/restore notify the owner` — **PASS**

1. User API orqali yaratildi va UI orqali login qildi.
2. Yangi chorva e’loni real form orqali yaratildi (rasm upload bilan).
3. E’lon `/profile/listings` da ko‘rindi.
4. E’lon UI orqali tahrirlandi.
5. E’lon API orqali `SOLD` qilindi; owner kartasida `Sotildi` badge tekshirildi.
   - **Cheklov:** owner SOLD amali uchun hozircha UI tugmasi yo‘q; faqat API mavjud.
6. Admin UI orqali login qildi (`/admin/livestock`).
7. Admin e’lonni **nofaol qildi**.
8. Admin e’lonni **soft delete** qildi.
9. `O‘chirilganlar` filtri orqali topildi.
10. Admin **restore** qildi; API orqali `deletedAt = null` tasdiqlandi.
11. Owner bell’ida `LIVESTOCK_CREATED`, `LIVESTOCK_SOLD`, `LIVESTOCK_DEACTIVATED`,
    `LIVESTOCK_DELETED`, `LIVESTOCK_RESTORED` notificationlari ko‘rindi.
    Notification ochilganda `/profile/listings/{id}` ichki route’ga o‘tdi.
    “Barchasini o‘qilgan deb belgilash” unread badge’ni tozalandi.

### 3.2 Pharmacy workflow

`pharmacy provider create/update, admin approval, public catalog and notifications` — **PASS**

1. Provider real onboarding API orqali yaratildi va UI orqali login qildi.
2. Yangi dorixona filiali UI formasi orqali yaratildi.
3. Filial provider dashboardda ko‘rindi.
4. Filial nomi UI orqali yangilandi.
5. Admin UI orqali `/admin/pharmacies` ga kirdi.
6. Filial `Batafsil` → `Tasdiqlash` orqali tasdiqlandi; API’da `APPROVED` tasdiqlandi.
7. Guest browser context’da public `/pharmacies` katalogida ko‘rindi.
8. Provider bell’ida `PHARMACY_CREATED` va `PHARMACY_APPROVED` notificationlari ko‘rindi.

### 3.3 Security va ownership

`ownership, role and notification IDOR boundaries are enforced` — **PASS**

| Tekshiruv | Natija |
|---|---|
| User boshqa user e’lonini `PATCH` qilishi | **404** |
| User boshqa user e’lonini `DELETE` qilishi | **404** |
| User admin approve endpointini ishlatishi | **403** |
| Notification boshqa user ro‘yxatida ko‘rinishi | Yo‘q |
| Boshqa user notificationini read qilishi | **404** |
| Provider boshqa provider filialini `PUT` qilishi | **404** |
| Notification `actionUrl` | Faqat `/` bilan boshlanadi; `javascript:` yo‘q |

Tashqi URL orqali navigation bo‘lmasligi backend `safeActionUrl` va frontend
`isSafeInternalRoute` bilan ta’minlanadi; E2E’da barcha action URL’lar ichki
route ekani tekshirildi.

---

## 4. Responsive natijalar

`responsive/smoke.spec.ts` — viewportlar: 1280, 1024, 768, 390.

**Final run: 30 passed, 2 skipped, 0 failed.**

- `mobile navigation toggle works on narrow viewports` 1280 va 1024 da **skipped**:
  mobil menyu toggle dizayn bo‘yicha faqat tor ekranlarda mavjud.
- 768 va 390 da o‘tdi.
- Birinchi run’da `mobile-390 public catalogs load without overflow` Google Fonts tarmoq
  xatosi (`ERR_NETWORK_CHANGED`) sababli yiqilgan edi; yakka qayta yurgizilganda va final
  run’da **PASS**. Bu mahalliy tarmoq flake’i, UI regressiyasi emas.

---

## 5. To‘liq desktop suite

Toza E2E bazada yakuniy run:

| Ko‘rsatkich | Natija |
|---|---|
| Passed | **34** |
| Failed | **0** |
| Skipped | **1** (desktop’da mobile nav toggle) |

R8 spec’i ham shu run tarkibida o‘tdi.

---

## 6. Topilgan muammolar va tuzatishlar

| # | Muammo | Sabab | Yechim |
|---|---|---|---|
| 1 | Deleted livestock kartasi `Tiklash` o‘rniga oddiy amallarni ko‘rsatdi | React Query’da oldingi detail ma’lumoti cache’da qolgan; deleted e’lon uchun detail 404 bo‘lgan | `AdminLivestockPage`: `listing.deletedAt ? listing : (detailQuery.data ?? listing)` |
| 2 | E2E 429 bilan yiqildi | Auth rate-limit juda ko‘p test user ro‘yxatdan o‘tkazishdan oshib ketdi | E2E-only limit override (`/tmp/r8-override.yml`) |
| 3 | E2E ba’zi testlarda sahifa bo‘sh/token muammosi | `PT30S` access-token TTL juda qisqa | E2E-only `PT10M` |
| 4 | SOLD badge assertion xato matnda | UI’da label `Sotildi`, testda `Sotilgan` yozilgan | Test expectation tuzatildi |
| 5 | Restore success notice topilmadi | Restore’dan keyin e’lon deleted filtridan chiqib, notice bilan birga unmount bo‘ldi | API poll (`deletedAt = null`) bilan tekshirildi |
| 6 | 5173 band edi | Boshqa jarayon ishlab turgan | Tegilmadi; vaqtinchalik Playwright config 55173 uchun ishlatildi va runlardan keyin o‘chirildi |
| 7 | Google Fonts `ERR_NETWORK_CHANGED` | Tashqi tarmoq flake’i | Qayta runlarda o‘tdi; kod o‘zgartirilmadi |

---

## 7. Yakuniy hisob

| Run | Passed | Failed | Skipped |
|---|---|---|---|
| R8 business workflows (desktop, targeted) | **3** | 0 | 0 |
| Full desktop suite (final, clean DB) | **34** | 0 | 1 |
| Responsive smoke 1280/1024/768/390 (final) | **30** | 0 | 2 |

- Haqiqiy browser: Chromium (Playwright).
- Test DB: `vetconnect_e2e`, port 55432.
- Production yoki real foydalanuvchi ma’lumoti ishlatilmagan.
- R8 oxirida faqat o‘zim ishga tushirgan `vetconnect-e2e` stack to‘xtatildi;
  avvaldan ishlab turgan Vite (5173), `savdocrm-postgres` va lokal PostgreSQL’ga tegilmadi.
- Commit/push qilinmadi. `git reset`, `git clean`, `git stash` ishlatilmadi.

## 8. Qolgan cheklovlar

1. Owner uchun `SOLD` holatini UI’dan belgilash tugmasi yo‘q (API mavjud).
2. Notification sarlavhalari UZ/RU/EN tarjima qilinadi, ammo server `message` matni inglizchada.
3. E2E suite tashqi Google Fonts resursiga bog‘liq; tarmoq uzilishida vaqti-vaqti bilan flake bo‘lishi mumkin.
