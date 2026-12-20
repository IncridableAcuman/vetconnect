# VetConnect — R4 Notification System Implementation Report

- **Sana:** 2026-12-20
- **Branch / HEAD:** `main` / `04f99526fe044f3a79a4358fcc5ff6b867afa3d0`
- **Status:** **PASS WITH LIMITATIONS**
- **Oldingi hisobotlar:** `docs/audit/PROVIDER_CONTENT_LIFECYCLE_FINAL_VALIDATION_REPORT.md`, `docs/audit/PHASE_R2_FINAL_SECURITY_AND_REGRESSION_AUDIT.md`

> R4 backend va frontend funksiyalari ishlaydi; notification API, ownership, event integratsiyasi va migration real PostgreSQL’da tekshirildi. To‘liq backend suite’da faqat shared PostgreSQL `max_connections` limitidan kelib chiqqan 2 ta infratuzilma failure’i qoldi. Boshqa agentlarning uncommitted ishlari overwrite qilinmadi.

---

## 1. O‘zgartirilgan / qo‘shilgan fayllar

### Backend (R4)
- `backend/src/main/java/com/vetconnect/shared/notification/`
  - `Notification.java`, `NotificationEvent.java`, `NotificationPublisher.java`,
    `SpringNotificationPublisher.java`, `NotificationEventListener.java`,
    `NotificationService.java`, `NotificationRepository.java`,
    `NotificationRepositoryAdapter.java`, `SpringDataNotificationRepository.java`,
    `NotificationPage.java`, `NotificationDtos.java`, `NotificationController.java`
- `backend/src/main/resources/db/changelog/changes/012-create-notifications-table.yaml`
- `backend/src/main/resources/db/changelog/db.changelog-master.yaml` (012 include)

### Event integratsiyasi (mavjud workflowlarga minimal qo‘shimcha)
- `identity/application/AdminUserCommandService.java`
- `identity/application/UserModerationService.java`
- `identity/application/AdminPasswordResetService.java`
- `identity/application/AccountSecurityService.java`
- `pharmacy/application/PharmacyBranchService.java`
- `veterinary/application/VeterinaryProfileService.java`
- `livestock/application/LivestockListingService.java`

### Backend testlar
- `shared/notification/NotificationTest.java`
- `shared/notification/NotificationServiceTest.java`
- `shared/notification/NotificationEventListenerTest.java`
- `integration/NotificationApiIntegrationTest.java`
- `integration/NotificationIntegrationTest.java`
- `integration/NotificationMigrationTest.java`

### Frontend
- `entities/notification/{api.ts,model.ts,index.ts,api.test.ts}`
- `features/notifications/{index.ts, model/useNotifications.ts, model/safeRoute.ts, ui/NotificationBell.tsx, ui/NotificationItemRow.tsx, ui/NotificationBell.test.tsx, ui/NotificationItemRow.test.tsx}`
- `pages/notifications/{NotificationsPage.tsx,index.ts,NotificationsPage.test.tsx}`
- `shared/i18n/notificationsMessages.ts` (+ `messages.ts` import)
- Navbar/topbar integratsiyasi: `widgets/layout/Navbar.tsx`, `widgets/dashboard/ui/DashboardTopbar.tsx`, `widgets/admin-layout/ui/AdminTopbar.tsx`
- Router: `app/router/AppRouter.tsx` (`/profile/notifications`)

---

## 2. Migration holati

`012-create-notifications-table.yaml` (changeSet `create-notifications-table`):

- `notifications` jadvali: `id BIGINT IDENTITY`, `recipient_user_id uuid NOT NULL`, `type`, `category`, `title`, `message`, `related_entity_type`, `related_entity_id`, `action_url`, `dedupe_key`, `is_read`, `read_at`, `created_at`, `updated_at`.
- `recipient_user_id` `users(id)` ga FK; `ON DELETE CASCADE` (user-owned data; entity `updatable = false` va `NOT NULL` bilan mos).
- Alohida `createIndex` lar:
  - `idx_notifications_recipient_created`
  - `idx_notifications_recipient_read_created`
  - `uq_notifications_recipient_dedupe` (unique, idempotent eventlar uchun)
- Aniq `rollback` bloki: FK → indexlar → jadval.

Master tartibi: `... 009 → 010 → 011 → 012 → 013`.

### DATABASECHANGELOG bilan moslik
- Local dev DB va E2E DB avval faqat `001–009` da edi.
- E2E Docker backend mavjud `vetconnect_e2e` bazasi ustiga ko‘tarildi va Liquibase quyidagilarni muvaffaqiyatli qo‘lladi:
  - `010-create-password-reset-tokens`
  - `011-admin-user-lifecycle-audit-actions`
  - `create-notifications-table`
  - `013-provider-content-lifecycle`
- Bu haqiqiy upgrade yo‘lini (`009 → 013`) tasdiqladi; hech qanday changeSet qayta bajarilmadi va rename sabab duplicate schema xatosi chiqmadi.

`NotificationMigrationTest` alohida PostgreSQL 16 Testcontainer’ida jadval/ustun/index/FK delete policy’ni tekshiradi, oxirgi 2 changeset’ni rollback qiladi va qayta qo‘llaydi.

---

## 3. Notification eventlari

Faqat mavjud business operatsiyalaridan chiqariladi (sun’iy event yo‘q):

| Modul | Event turlari |
|---|---|
| Identity / R1–R2 | `ACCOUNT_CREATED`, `ROLES_UPDATED`, `ACCOUNT_BLOCKED`, `ACCOUNT_UNBLOCKED`, `ADMIN_PASSWORD_RESET`, `PASSWORD_CHANGED`, `PASSWORD_RESET` |
| Pharmacy / R3 | `PHARMACY_APPROVED`, `PHARMACY_REJECTED`, `PHARMACY_ACTIVATED`, `PHARMACY_DEACTIVATED`, `PHARMACY_DELETED`, `PHARMACY_RESTORED` |
| Veterinary / R3 | `VETERINARY_APPROVED`, `VETERINARY_REJECTED`, `VETERINARY_ACTIVATED`, `VETERINARY_DEACTIVATED`, `VETERINARY_DELETED`, `VETERINARY_RESTORED` |
| Livestock | `LIVESTOCK_APPROVED`, `LIVESTOCK_REJECTED` |

### Transaction va failure isolation
- `SpringNotificationPublisher` → Spring event bus.
- `NotificationEventListener` `@TransactionalEventListener(phase = AFTER_COMMIT, fallbackExecution = true)`.
- `NotificationService.createNotification` `REQUIRES_NEW`.
- Business transaction rollback bo‘lsa notification yaratilmaydi.
- Notification xatosi listener ichida ushlanadi va loglanadi (faqat exception class nomi), business operatsiyaga propagatsiya qilmaydi.
- Dedupe key concurrent duplicate insert’da `DataIntegrityViolationException` idempotent tarzda yutiladi.

---

## 4. API endpointlar

Barchasi authenticated (`/api/v1/notifications/**`); recipient har doim `CurrentUserProvider` dan olinadi.

| Method | Path | Vazifa |
|---|---|---|
| `GET` | `/api/v1/notifications?page=&size=` | O‘z notificationlari, newest-first pagination (default 20, max 50) |
| `GET` | `/api/v1/notifications/unread-count` | O‘qilmaganlar soni |
| `POST` | `/api/v1/notifications/{id}/read` | Bittasini o‘qilgan qilish (204) |
| `POST` | `/api/v1/notifications/read-all` | Barchasini o‘qilgan qilish, `updated` soni |

---

## 5. Frontend komponentlar

- `NotificationBell` — navbar/topbar’da bell, unread badge (`99+` gacha), dropdown faqat ochilganda yuklanadi.
- `NotificationItemRow` — read/unread holati matn + dot bilan, sana lokalizatsiya, `Ochish` va `O‘qilgan deb belgilash`.
- `NotificationsPage` — to‘liq tarix, pagination, mark-all.
- Loading, empty va error + retry holatlari.
- UZ/RU/EN tarjimalari (`notificationsMessages.ts`).
- Action URL xavfsizligi:
  - Backend (`Notification.safeActionUrl`): faqat `/` bilan boshlanadigan, `//`, `\` va control character’larsiz yo‘l.
  - Frontend (`isSafeInternalRoute`): scheme, protocol-relative va backslash yo‘llar rad etiladi; unsafe URL uchun `Ochish` tugmasi umuman ko‘rsatilmaydi.

---

## 6. Security va authorization tekshiruvlari

- Har bir repository query `recipientUserId` bilan scope qilingan; boshqa foydalanuvchi notification id’si `404` (existence disclosure yo‘q).
- `markAllAsRead` faqat joriy recipientga ta’sir qiladi.
- Admin va provider ham faqat o‘z notificationlarini ko‘radi; rol endpointni kengaytirmaydi.
- Notification matnida parol, JWT, reset token yoki hash yo‘q; `toString()` message/actionUrl’ni chiqarmaydi.
- Action URL’lar internal route sifatida validatsiya qilinadi (backend + frontend).
- Dedupe key `(recipient_user_id, dedupe_key)` unique index bilan himoyalangan.

---

## 7. Test natijalari

### Targeted (workspace)
| Tekshiruv | Natija |
|---|---|
| `NotificationTest`, `NotificationServiceTest`, `NotificationEventListenerTest` | **PASS** |
| `NotificationApiIntegrationTest`, `NotificationMigrationTest` | **PASS** |
| `ModerationMigrationRollbackTest` (012/013 apply → rollback → reapply) | **PASS** |
| `RateLimitRegistrationRefreshIntegrationTest` (alohida) | **PASS** |

### Full backend (`./gradlew test --no-daemon --max-workers=1`)
- **606 test**, 84+ class.
- **604 PASS**, **2 FAIL**:
  - `RateLimitRegistrationRefreshIntegrationTest > registrationSharesAuthBucketWithLoginAndIsThrottled()`
  - `RateLimitRegistrationRefreshIntegrationTest > refreshIsThrottledAfterLegitimateRefreshesWithoutConsumingToken()`
- Sabab: `org.postgresql.util.PSQLException: FATAL: sorry, too many clients already` — shared Testcontainers PostgreSQL `max_connections=100`, har bir cached Spring context o‘z Hikari pool’ini ochadi.
- Bu R4 kod xatosi emas: klass alohida yurgizilganda ikkalasi ham PASS. Kod o‘zgartirilmadi; PostgreSQL connection limiti alohida infratuzilma cheklovi sifatida hujjatlashtirildi.

### Frontend (workspace)
| Qadam | Natija |
|---|---|
| `npm run typecheck` | **PASS** |
| R4 targeted vitest | **PASS** (13/13) |
| `npm test` | **PASS** (65 fayl / 436 test) |
| `npm run build` | **PASS** |

### E2E (Playwright, real isolated backend)
- E2E backend mavjud PostgreSQL bazasi ustida ko‘tarildi; rate limit E2E-only override bilan oshirildi (repo fayli o‘zgartirilmagan).
- Natija: **60 passed, 1 failed, 3 skipped**.
- Failed: `[desktop] provider-application.spec.ts:34 › user submits, admin approves, provider UI unlocks`.
  - Sabab: `POST /api/v1/auth/refresh → 401` va `Tasdiqlangan` badge topilmadi; E2E access-token TTL `PT30S`, to‘liq suite davomida token muddati tugagan (flaky timing).
  - Spec alohida qayta yurgizilganda **2/2 PASS**.
- Rate-limit override qo‘llanmagan birinchi urinishda 20 test `429 RATE_LIMIT_EXCEEDED` bilan yiqilgan edi; bu ham test muhiti limiti, kod regressiyasi emas.

---

## 8. R1/R2/R3 regression holati

To‘liq backend suite R1, R2 va R3 testlarini ham o‘z ichiga oladi. Yuqoridagi 2 ta connection-limit failure’idan tashqari barcha R1/R2/R3 testlari o‘tdi. R3 lifecycle integration testi va migration rollback testi ham PASS. Frontend to‘liq suite (R3 moderation sahifalari bilan birga) PASS.

---

## 9. Qolgan cheklovlar

1. **Backend full suite connection limiti:** shared `AbstractPostgresIntegrationTest` konteynerida `max_connections` oshirilmagan. Doimiy yechim sifatida test-konteynerga `-c max_connections=500` berish yoki Hikari `minimum-idle=0` ni sozlash mumkin, lekin bu R1/R2/R3 shared test-infra faylini o‘zgartirishni talab qiladi va bu bosqichda ruxsatsiz o‘zgartirilmadi.
2. **E2E flaky auth refresh:** qisqa `JWT_ACCESS_TOKEN_TTL=PT30S` to‘liq suite’da bitta provider-application testini beqaror qiladi; spec alohida o‘tadi. E2E uchun uzoqroq TTL tavsiya etiladi.
3. E2E’da 3 test viewport shartiga ko‘ra skipped.
4. Barcha o‘zgarishlar uncommitted; commit/push qilinmagan.
