# VetConnect — R7 Core Business Workflows Implementation Report

- **Sana:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `754f93e` (`notification system added`)
- **Preflight holati:** clean working tree, uncommitted changes yo‘q
- **Yakuniy holat:** **PASS** (E2E bundan mustasno — quyida sabab)

---

## 1. Preflight va audit

| Tekshiruv | Natija |
|---|---|
| Git status | `main...origin/main`, clean |
| R1–R6 hisobotlari | `docs/audit/` dan o‘qildi (`RELEASE_CANDIDATE_R6_FINAL_AUDIT_REPORT.md`, `NOTIFICATION_SYSTEM_IMPLEMENTATION_REPORT.md`) |
| Backend modullari | `identity`, `livestock`, `pharmacy`, `veterinary`, `moderation`, `shared/notification` |
| Frontend modullari | `entities/{livestock,pharmacy,notification}`, `features/{manage-livestock,manage-pharmacy,livestock-moderation,pharmacy-moderation,notifications}`, `pages/{my-livestock,provider-pharmacies,admin-livestock,notifications}` |
| Notification moduli | API, bell, dropdown, history, read/unread, mark-all mavjud (R4); event yaratish qisman edi |
| Yangi migratsiya | **Kerak emas** — sxema o‘zgarmadi |

### Mavjud vs yetishmagan (audit)

| Yo‘nalish | Mavjud | Yetishmagan (R7 da qo‘shildi) |
|---|---|---|
| Livestock owner CRUD | create, list, detail, update, status, resubmit, delete, photos | Business-event notificationlar |
| Livestock admin | list, detail, approve, reject | activate, deactivate, soft delete, restore, deleted filter, audit + notification |
| Pharmacy provider CRUD | create, list, detail, update, resubmit, activate, deactivate, delete | Business-event notificationlar |
| Pharmacy admin | list, detail, approve, reject, activate, deactivate, soft delete, restore | Notificationlar allaqachon mavjud edi |
| Veterinary provider | create, update, resubmit, activate, deactivate | Business-event notificationlar |
| Pharmacist | **Domain model yo‘q** | Taklif hujjati yaratildi, kod qo‘shilmadi |

---

## 2. Notification eventlari

Mavjud infratuzilma saqlangan: `NotificationPublisher` → Spring event bus →
`NotificationEventListener` (`AFTER_COMMIT`) → `NotificationService`
(`REQUIRES_NEW`). Notification xatosi business transactionni rollback qilmaydi.

### Oldin mavjud bo‘lgan eventlar
`ACCOUNT_CREATED`, `ROLES_UPDATED`, `ACCOUNT_BLOCKED`, `ACCOUNT_UNBLOCKED`,
`ADMIN_PASSWORD_RESET`, `PASSWORD_CHANGED`, `PASSWORD_RESET`,
`PHARMACY_APPROVED/REJECTED/ACTIVATED/DEACTIVATED/DELETED/RESTORED`,
`VETERINARY_APPROVED/REJECTED/ACTIVATED/DEACTIVATED/DELETED/RESTORED`,
`LIVESTOCK_APPROVED/REJECTED`.

### R7 da qo‘shilgan eventlar

| Modul | Event | Trigger |
|---|---|---|
| Livestock | `LIVESTOCK_CREATED` | Owner e’lon yaratdi (moderatsiyaga yuborildi) |
| Livestock | `LIVESTOCK_UPDATED` | Owner e’lonni tahrirladi |
| Livestock | `LIVESTOCK_SUBMITTED` | Sensitive tahrirdan keyin qayta ko‘rikka tushdi / resubmit |
| Livestock | `LIVESTOCK_SOLD` | Owner `SOLD` holatiga o‘tkazdi |
| Livestock | `LIVESTOCK_ACTIVATED` | Owner yoki admin faollashtirdi |
| Livestock | `LIVESTOCK_DEACTIVATED` | Owner yoki admin nofaol qildi |
| Livestock | `LIVESTOCK_DELETED` | Owner yoki admin soft delete qildi |
| Livestock | `LIVESTOCK_RESTORED` | Admin tiklandi |
| Pharmacy | `PHARMACY_CREATED` | Provider filial yaratdi |
| Pharmacy | `PHARMACY_UPDATED` | Provider filialni tahrirladi |
| Pharmacy | `PHARMACY_SUBMITTED` | Qayta ko‘rikka yuborildi / resubmit |
| Veterinary | `VETERINARY_SUBMITTED` | Provider profil yaratdi / resubmit |
| Veterinary | `VETERINARY_UPDATED` | Provider profilni tahrirladi |

Qoidalar:
- Recipient har doim backend tomonidan aniqlanadi (owner/provider user ID).
- Client boshqa foydalanuvchi recipientini bera olmaydi.
- Dedupe: `(recipient_user_id, dedupe_key)` unique index; create/delete kabi
  idempotent eventlar kalit bilan.
- Action URL faqat ichki yo‘l (`/profile/listings/...`, `/provider/pharmacies`,
  `/provider/veterinary-profile/status`); o‘chirilgan e’lon uchun ro‘yxat sahifasi.
- Notificationda parol, JWT, reset token yoki hash yo‘q.

### Frontend
`notificationsMessages.ts` da UZ/RU/EN type-title tarjimalari yangi eventlar
uchun qo‘shildi. Bell, unread counter, dropdown, history, mark-all, read/unread,
loading/empty/error holatlari avvaldan mavjud va o‘zgartirilmadi.

---

## 3. Livestock CRUD endpointlari

### Owner (`/api/v1/my/livestock`, `USER`/`PROVIDER`)
| Method | Path | Amal |
|---|---|---|
| POST | `/` | Create |
| GET | `/` | Own listings |
| GET | `/stats` | Owner statistics |
| GET | `/{id}` | Detail |
| PUT | `/{id}` | Update |
| PATCH | `/{id}/status` | Status change (ACTIVE/SOLD/INACTIVE) |
| POST | `/{id}/resubmit` | Rejected → PENDING |
| DELETE | `/{id}` | Soft delete |
| POST | `/{id}/photos` | Photo upload |
| DELETE | `/{id}/photos/{photoId}` | Photo delete |
| PUT | `/{id}/photos/reorder` | Reorder |
| POST | `/{id}/photos/{photoId}/primary` | Set primary |

### Admin (`/api/v1/admin/livestock`, `ADMIN`)
| Method | Path | Amal |
|---|---|---|
| GET | `?status=&deleted=&page=&size=` | Moderation queue (deleted filter yangi) |
| GET | `/{id}` | Detail |
| POST | `/{id}/approve` | Approve |
| POST | `/{id}/reject` | Reject with reason |
| POST | `/{id}/activate` | **Yangi** — listing status ACTIVE |
| POST | `/{id}/deactivate` | **Yangi** — listing status INACTIVE |
| DELETE | `/{id}` | **Yangi** — soft delete |
| POST | `/{id}/restore` | **Yangi** — restore soft-deleted |

Barcha admin lifecycle amallari `AdminAuditPort` orqali audit logga yoziladi
(`ACTIVATE`, `DEACTIVATE`, `SOFT_DELETE`, `RESTORE`) va egasiga notification
yuboradi.

### Business rules saqlangan
- Ownership faqat authenticated principal’dan; payload’dagi user ID ishlatilmaydi.
- Boshqa foydalanuvchi e’loni `404` (existence disclosure yo‘q).
- Moderation statusini owner o‘zgartira olmaydi.
- `SOLD`/`INACTIVE` e’lon public katalogdan yashiriladi; qayta `ACTIVE` qilish mumkin.
- Invalid transitionlar `422 INVALID_STATE_TRANSITION`.
- UZS valyutasi va mavjud enumlar o‘zgartirilmagan.
- Soft delete siyosati saqlangan.

### Frontend
- `MyLivestockPage`, `LivestockCreatePage`, `LivestockEditPage`,
  `LivestockOwnerViewPage` mavjud.
- `AdminLivestockPage` ga **o‘chirilganlar filtri** va lifecycle tugmalari
  (faollashtirish/nofaol qilish, o‘chirish, tiklash, tasdiqlash dialogi) qo‘shildi.
- Status badge, rasm preview/upload, form validation, loading/empty/error holatlari
  mavjud.

---

## 4. Pharmacy CRUD endpointlari

### Provider (`/api/v1/provider/pharmacies`, `PROVIDER`)
`POST /`, `GET /`, `GET /{id}`, `PUT /{id}`, `POST /{id}/resubmit`,
`POST /{id}/activate`, `POST /{id}/deactivate`, `DELETE /{id}`.

### Admin (`/api/v1/admin/pharmacies`, `ADMIN`)
`GET ?status=&active=&deleted=&page=&size=`, `GET /{id}`,
`POST /{id}/approve`, `POST /{id}/reject`, `POST /{id}/activate`,
`POST /{id}/deactivate`, `DELETE /{id}`, `POST /{id}/restore`.

### Public
`GET /api/v1/pharmacies`, `GET /api/v1/pharmacies/{id}` — faqat tasdiqlangan,
faol, bloklanmagan va o‘chirilmagan filiallar.

Frontend `ProviderPharmaciesPage` va `admin-pharmacies` sahifalari to‘liq CRUD,
status badge, confirmation dialog va empty/loading/error holatlarini qamrab oladi.

---

## 5. Pharmacist audit natijasi

- `Pharmacist` entity: **yo‘q**
- `PHARMACIST` role: **yo‘q**
- Pharmacy ↔ pharmacist bog‘lanish modeli: **yo‘q**
- Mavjud workflow: **yo‘q**

Yangi role/entity/migration **yaratilmadi**. Provider va Pharmacy arxitekturasiga
asoslangan taklif alohida hujjatda:
`docs/audit/R7_PHARMACIST_MANAGEMENT_PROPOSAL.md`.

Asosiy farq: **provider — filial egasi**, **pharmacist — filialda ishlaydigan
staff**; staff filialni o‘chira olmaydi va moderation holatini o‘zgartira olmaydi.

---

## 6. Security va authorization natijalari

| Tekshiruv | Natija |
|---|---|
| Owner ID faqat principal’dan | PASS |
| Foreign listing/branch IDOR | PASS (404, mavjudligi oshkor qilinmaydi) |
| Admin-only lifecycle | PASS (`@PreAuthorize("hasRole('ADMIN')")`) |
| Provider-only pharmacy CRUD | PASS (`hasRole('PROVIDER')`) |
| Notification recipient server-side | PASS |
| Safe action URL (backend + frontend) | PASS |
| Secretlar notificationda yo‘q | PASS |
| Dedupe / duplicate insert | PASS |
| Notification failure isolation | PASS (`AFTER_COMMIT` + `REQUIRES_NEW`) |
| Audit log admin lifecycle | PASS |

---

## 7. O‘zgartirilgan fayllar

### Backend (main)
- `livestock/application/LivestockListingService.java`
- `livestock/application/dto/LivestockDtos.java` (`deletedAt` moderation DTO’da)
- `livestock/domain/LivestockListing.java` (`restore()`)
- `livestock/domain/LivestockListingRepository.java` (deleted filter)
- `livestock/infrastructure/persistence/LivestockListingRepositoryAdapter.java`
- `livestock/infrastructure/web/AdminLivestockController.java`
- `pharmacy/application/PharmacyBranchService.java`
- `veterinary/application/VeterinaryProfileService.java`

### Backend (test)
- `integration/NotificationIntegrationTest.java` (2 yangi integration test)
- `livestock/application/LivestockListingServiceTest.java` (in-memory repo moslashtirildi)

### Frontend
- `entities/livestock/api.ts`
- `entities/livestock/model.ts`
- `features/livestock-moderation/ui/LivestockModerationActions.tsx`
- `pages/admin-livestock/AdminLivestockPage.tsx`
- `pages/admin-livestock/AdminLivestockPage.test.tsx`
- `shared/i18n/notificationsMessages.ts`

### Hujjatlar
- `docs/audit/R7_CORE_BUSINESS_WORKFLOWS_IMPLEMENTATION_REPORT.md`
- `docs/audit/R7_PHARMACIST_MANAGEMENT_PROPOSAL.md`

---

## 8. Test natijalari

> Barcha natijalar **shared workspace** nusxasida olingan. Alohida izolyatsiyadagi
> nusxa ishlatilmadi.

### Backend
| Tekshiruv | Natija |
|---|---|
| `compileJava` / `compileTestJava` | **PASS** |
| Targeted livestock/pharmacy/veterinary/notification unit tests | **PASS** |
| Targeted integration: Livestock API, Notification, Notification API, Pharmacy API, Pharmacy-Livestock audit rollback | **PASS** |
| `./gradlew test --no-daemon --max-workers=1` (full) | **PASS — 612 test, 91 class, 0 failure, 0 error, 0 skipped** |

Oldingi R6 bazasi 610 test edi; R7 2 yangi integration test qo‘shdi.

### Frontend
| Tekshiruv | Natija |
|---|---|
| `npm run typecheck` | **PASS** |
| `npm test` | **PASS — 65 fayl / 436 test** |
| `npm run build` | **PASS** |

### Liquibase
- Sxema o‘zgarmadi → yangi migration yaratilmadi.
- Mavjud migration/rollback testlari full backend suite tarkibida **PASS**.

### E2E (Playwright)
- **Bajarilmadi.** `frontend/playwright.config.ts` talab qiladi: isolated backend
  `http://127.0.0.1:58080` da oldindan ishlab turishi shart; bu muhitda backend
  ishlamayapti (`/actuator/health` → 000) va Docker E2E stack ko‘tarilmagan.
  Kod regressiyasi emas, muhit cheklovi.
- `git diff --check`: **PASS** (exit 0).

---

## 9. Qolgan cheklovlar

1. **E2E ishga tushirilmadi** — isolated backend muhiti yo‘q (yuqorida).
2. **Pharmacist workflow implement qilinmagan** — domain model yo‘qligi sababli
   faqat taklif hujjati yozildi.
3. Notification `message` matni backenddan ingliz tilida keladi; UZ/RU/EN
   tarjima hozircha type-title darajasida (mavjud arxitektura cheklovi).
4. R6 dan meros: production email delivery, monitoring va real muhit
   provision qilinmagan (bu R7 kod doirasidan tashqarida).

---

## 10. Keyingi bosqich tavsiyasi

1. `R7_PHARMACIST_MANAGEMENT_PROPOSAL.md` ni tasdiqlash yoki rad etish.
2. Tasdiqlansa: migration → domain → application → API → notification →
   frontend → role matrix testlari tartibida implement qilish.
3. E2E ni ishlaydigan isolated backend bilan qayta yurgizish.
4. Notification matnlarini to‘liq UZ/RU/EN lokalizatsiya qilish (type-based
   message templates).
