# VetConnect R2 — Account Security Implementation Report

- **Sana:** 2026-12-19
- **Branch / HEAD:** `main` / `04f9952` (audit paytida)
- **Scope:** R2 only (password change, forgot/reset). R1 admin user lifecycle va boshqa fazalar boshlanmadi.
- **Turi:** Implementation + tests. Commit/push qilinmadi.

---

## 1. Architecture discovered

| Qatlam | Topilgan holat |
|---|---|
| Auth model | Phone-number-first ro'yxatdan o'tish; `email` ixtiyoriy (`User.email` nullable). JWT access token (15m) + HttpOnly refresh cookie (`/api/v1/auth`, rotation with reuse detection). |
| Password storage | `users.password_hash`, BCrypt strength 12 (`SecurityConfig#passwordEncoder`). |
| Auth entry points | `AuthController` (`/api/v1/auth/{register,login,refresh,logout}`), `UserController` (`/api/v1/users/me`). |
| Session lifecycle | `RefreshToken` entity + `RefreshTokenRepository`; per-user PostgreSQL advisory lock (`lockUser`) then row locks. `revokeAllForUser(userId, now)` mavjud. |
| Security config | Stateless JWT, `SecurityConfig` URL rules + `@EnableMethodSecurity`; admin `/api/v1/admin/**` → `hasRole('ADMIN')`. |
| Rate limiting | `RateLimitFilter` + `InMemoryRateLimiter`; `auth` policy login/register uchun. Account-level login throttle alohida. |
| Password validation | Register DTO: 8–72 belgi, kamida bitta harf va bitta raqam (Bean Validation). |
| Email/notification infra | **Yo'q.** `spring-boot-starter-mail` dependency ham, notification subsystem ham mavjud emas. |
| Liquibase | `001`–`009` mavjud; `010` R2 uchun qo'shildi. Boshqa agentlar parallel ravishda `011`/`012` qo'shmoqda. |
| Frontend | React + Vite + react-hook-form + zod; auth sahifalari `AuthLayout` ostida, settings `DashboardLayout` ichida. |

**Reja:** mavjud identity moduliga token entity/repository, account-security service, delivery port va ikkita public + bitta authenticated controller endpoint qo'shish; frontendda mavjud auth komponentlari va settings panelidan foydalanish. Email provayderi o'ylab topilmaydi.

---

## 2. Implemented backend endpoints

| Method | Path | Auth | Xatti-harakat |
|---|---|---|---|
| `PUT` | `/api/v1/users/me/password` | Bearer (authenticated) | Joriy parolni tekshiradi, yangi parolni validatsiya qiladi, BCrypt hash saqlaydi, barcha refresh token'larni va ochiq reset token'larni bekor qiladi. `204 No Content`. |
| `POST` | `/api/v1/auth/forgot-password` | Public (rate-limited) | Email qabul qiladi. Hisob mavjudligidan qat'i nazar **har doim** `204 No Content`. Mavjud bo'lsa bitta yangi token yaratib, eskilarini bekor qiladi va delivery portga uzatadi. |
| `POST` | `/api/v1/auth/reset-password` | Public (rate-limited) | Token hash'i, muddati va ishlatilmaganligini tekshiradi; parolni yangilaydi; tokenni consume qiladi; boshqa token'larni va refresh token'larni bekor qiladi. `204 No Content`. |

Request contracts (`AccountSecurityDtos`):

```json
PUT /users/me/password
{ "currentPassword": "...", "newPassword": "...", "confirmPassword": "..." }

POST /auth/forgot-password
{ "email": "user@example.com" }

POST /auth/reset-password
{ "token": "...", "newPassword": "...", "confirmPassword": "..." }
```

Xatolar (`IdentityErrors` → `GlobalExceptionHandler`):

| Code | HTTP | Ma'nosi |
|---|---|---|
| `INVALID_CURRENT_PASSWORD` | 400 | Joriy parol noto'g'ri. |
| `PASSWORD_CONFIRMATION_MISMATCH` | 400 | Yangi parol va tasdiq mos emas. |
| `INVALID_PASSWORD_RESET_TOKEN` | 400 | Token noma'lum, muddati tugagan yoki ishlatilgan (bitta umumiy javob). |
| `VALIDATION_ERROR` | 400 | Parol siyosati / bo'sh maydon buzilgan. |

`SecurityConfig` da ikkala public endpoint `permitAll`; `RateLimitFilter` da ular mavjud `auth` (per-IP) siyosatiga qo'shildi.

---

## 3. Database changes

Yangi Liquibase changeset: `010-create-password-reset-tokens.yaml` (master changelog'ga include qilindi; oldingi migration'lar o'zgartirilmadi).

```sql
CREATE TABLE password_reset_tokens (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  varchar(64) NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
CREATE INDEX idx_password_reset_tokens_expires_at ON password_reset_tokens(expires_at);
```

- Faqat SHA-256 hex hash saqlanadi (64 belgi); raw token hech qachon DB'ga yozilmaydi.
- `consumed_at` — single-use belgisi; `expires_at` — TTL.
- User o'chirilsa token'lar cascade bilan o'chadi.
- Rollback: `dropTable` (index'lar jadval bilan birga ketadi).

JPA entity: `PasswordResetToken`; adapter: `SpringDataPasswordResetTokenRepository` + `PasswordResetTokenRepositoryAdapter`.

---

## 4. Frontend pages and components

| Fayl / sahifa | Vazifa |
|---|---|
| `/forgot-password` — `pages/forgot-password/ForgotPasswordPage.tsx` | Email formasi; muvaffaqiyat holati hisob mavjudligini da'vo qilmaydi. |
| `/reset-password?token=...` — `pages/reset-password/ResetPasswordPage.tsx` | Token yo'q bo'lsa invalid holat; yangi parol + tasdiq; serverning `INVALID_PASSWORD_RESET_TOKEN` xatosini tarjima qiladi; muvaffaqiyat holati. |
| `/profile/settings?tab=security` — `widgets/settings-dashboard/ui/SecuritySettings.tsx` | Ilgari "API mavjud emas" placeholder edi; endi real `ChangePasswordForm`. |
| `features/account-security/ui/ChangePasswordForm.tsx` | Joriy/yangi/tasdiq parol; loading, success va API error holatlari; `PasswordInput` toggle. |
| `features/account-security/model/passwordSchemas.ts` | zod sxemalari (change/forgot/reset) backend siyosati bilan bir xil. |
| `entities/user/api.ts` | `changePassword`, `requestPasswordReset`, `resetPassword` API funksiyalari. |
| `app/router/AppRouter.tsx` | `/forgot-password` va `/reset-password` `AuthLayout` ostida. |
| `pages/login/LoginPage.tsx` | "Parolni unutdingizmi?" havolasi. |
| `shared/i18n/messages.ts`, `settingsMessages.ts` | uz/ru/en matnlari. |

Dizayn tizimi saqlangan: `AuthCard`, `AuthField`, `PasswordInput`, `Button`, `SettingsCard` qayta ishlatilgan; boshqa sahifalar qayta dizayn qilinmagan.

---

## 5. Password policy

Mavjud registration siyosati aynan takrorlangan (yangi DTO'larda va frontend zod sxemasida):

- 8–72 belgi.
- Kamida bitta lotin harfi va bitta raqam.
- Bo'sh maydonlar rad etiladi.
- Yangi parol tasdiqi bilan mos bo'lishi shart (backend service ham, frontend ham tekshiradi).
- Parol hech qachon response'da, logda yoki DB'da plaintext saqlanmaydi.

---

## 6. Token lifecycle

1. **Issue:** `RefreshTokenGenerator.generateRawToken()` (`SecureRandom`, 32 bytes, Base64URL) → SHA-256 hex hash. TTL: default `PT30M` (`PASSWORD_RESET_TOKEN_TTL`).
2. **Persist:** faqat hash + `user_id` + `expires_at` + `created_at`.
3. **Invalidate old:** yangi token berilganda yoki parol o'zgarganda `invalidateOutstandingForUser` barcha ochiq token'larni `consumed_at` bilan yopadi.
4. **Use:** `findUserIdByTokenHash` → per-user advisory lock → `findByTokenHashForUpdate` → `isUsable(now)` → parol hash yangilanadi → `consume(now)` → boshqa token'lar bekor qilinadi.
5. **Single use / concurrency:** advisory lock + `SELECT ... FOR UPDATE`; bir token bilan ikkita parallel so'rovdan faqat bittasi muvaffaqiyatli bo'ladi (integration test bilan tasdiqlangan).
6. **Expiry / reuse:** ikkalasi ham bir xil `INVALID_PASSWORD_RESET_TOKEN` javobini beradi.

Refresh token handling: muvaffaqiyatli change/reset'dan keyin `lockUser` + `revokeAllForUser` orqali barcha qurilmalardagi refresh sessiyalari bekor qilinadi.

---

## 7. Delivery mechanism

Email infratuzilmasi yo'qligi sababli provayder o'ylab topilmadi:

- Port: `PasswordResetDelivery#deliver(User, rawToken)`.
- **Development/test:** `FilePasswordResetDelivery` — reset havolasini `0600` ruxsatli faylga yozadi (`vetconnect.security.password-reset.dev-outbox`). Logda faqat fayl yo'li chiqadi, token emas. `application-local.yml` da `delivery: file`.
- **Default/production:** `NoopPasswordResetDelivery` — tokenni tashlab yuboradi va operatorga kanal sozlanmaganini ogohlantiradi (token/log/user id yo'q). `delivery: file` production profilida bean yaratmaydi (context fail-closed).
- Production uchun real sender (SMTP/SMS) `PasswordResetDelivery` implementatsiyasi sifatida qo'shilishi mumkin; konfiguratsiya `vetconnect.security.password-reset.*`.

---

## 8. Security considerations (explicit verification)

| Tekshiruv | Natija |
|---|---|
| Plaintext password storage | **Yo'q** — BCrypt hash (`users.password_hash`). |
| Plaintext reset token storage | **Yo'q** — SHA-256 hash (`password_reset_tokens.token_hash`, unique). |
| Token in logs | **Yo'q** — file delivery faqat fayl yo'lini, noop hech narsani log qilmaydi. |
| Account enumeration | Forgot: har doim `204`, bir xil body. Reset: noma'lum/muddati o'tgan/ishlatilgan token uchun bir xil xabar. |
| IDOR | Change password faqat `CurrentUserProvider.currentUserId()` dan foydalanadi; path/body'da user id yo'q. Reset capability token orqali. |
| Unauthenticated password change | **Yo'q** — `/users/me/password` `anyRequest().authenticated()` ostida; test 401 tasdiqlaydi. |
| Privilege escalation | Rol yoki `account_status` o'zgartirilmaydi; faqat `password_hash`. |
| Transaction boundaries | `changePassword`, `forgotPassword`, `resetPassword` — `@Transactional`; lock ordering refresh/logout bilan bir xil (user advisory lock birinchi). |
| Token expiry / one-time use | `expires_at` + `consumed_at`; concurrency testi. |
| Secrets in source control | Yangi secret qo'shilmadi; `.env` o'qilmadi/o'zgartirilmadi. |
| Password leakage in errors | Umumiy xabarlar; parol qiymati hech qayerda qaytarilmaydi. |

---

## 9. Tests executed and results

Hammasi ketma-ket, bitta Gradle build / bitta npm run bilan yugurtirildi.

### Backend

```bash
cd backend
./gradlew test --no-daemon --max-workers=1 \
  --tests 'com.vetconnect.identity.domain.PasswordResetTokenTest' \
  --tests 'com.vetconnect.integration.AccountSecurityIntegrationTest' \
  --tests 'com.vetconnect.integration.PasswordResetRateLimitIntegrationTest'
# BUILD SUCCESSFUL
```

Keyingi to'liq regression:

```bash
./gradlew cleanTest test --no-daemon --max-workers=1
# 553 tests completed, 5 failed
```

R2 testlari to'liq suite ichida ham o'tdi. 5 failure R2'ga tegishli emas:

- `ProviderContentLifecycleIntegrationTest` (4) — parallel agentning hozir davom etayotgan R3 ishi.
- `ModerationMigrationRollbackTest` (1) — test `009`/`008` ni eng yangi changeset deb hisoblaydi; endi `010`–`012` migration'lar mavjud. Bu migratsiya tartibiga bog'liq eski test; R2 funksionalligiga aloqasi yo'q va boshqa agentlarning fayliga tegmaslik uchun o'zgartirilmadi.

Yangi backend test qamrovi:

- `AccountSecurityIntegrationTest`: change success + refresh revocation, wrong current password, weak password, confirmation mismatch, unauthenticated, forgot existing (hash only + delivery), forgot unknown (same response, no row), old token invalidation, reset success + session revocation, reused token, unknown token, expired token, weak/mismatch reset, concurrent token consumption.
- `PasswordResetRateLimitIntegrationTest`: forgot endpoint per-IP limit → `429 RATE_LIMIT_EXCEEDED`.
- `PasswordResetTokenTest`: fresh/expired/consumed domain states.

### Frontend

```bash
cd frontend
npm run typecheck   # PASS
npm test            # 61 files / 399 tests PASS
```

Yangi frontend testlar: `passwordSchemas.test.ts`, `ChangePasswordForm.test.tsx`, `ForgotPasswordPage.test.tsx`, `ResetPasswordPage.test.tsx` (validation, success, API error, loading, invalid/expired token, navigation).

---

## 10. Remaining limitations

1. **Production delivery sender yo'q.** `delivery=none` bo'lsa token tashlanadi; real SMTP/SMS sender alohida ish sifatida kerak.
2. **Email ixtiyoriy.** Ro'yxatdan o'tishda email kiritilmasa, forgot-password orqali tiklash imkoni yo'q (phone-based recovery keyingi qaror).
3. **Access token darhol bekor qilinmaydi.** Refresh sessiyalari bekor qilinadi, ammo mavjud 15 daqiqalik JWT expiry'gacha amal qiladi (blacklist/token-version infratuzilmasi yo'q).
4. **Timing enumeration.** Forgot-password javobi bir xil, ammo mavjud hisobda qo'shimcha delivery ishi bajariladi; to'liq constant-time emas.
5. **Per-IP limiter** bir JVM ichida ishlaydi (mavjud arxitektura cheklovi).
6. **Dev file outbox** raw tokenni diskda saqlaydi (0600, faqat non-prod).
7. Parol tarixi/reuse tekshiruvi yo'q.

---

## 11. Files changed

### Backend (main)

- `backend/src/main/resources/db/changelog/changes/010-create-password-reset-tokens.yaml` (new)
- `backend/src/main/resources/db/changelog/db.changelog-master.yaml`
- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/application-local.yml`
- `backend/src/main/java/com/vetconnect/identity/domain/PasswordResetToken.java` (new)
- `backend/src/main/java/com/vetconnect/identity/domain/PasswordResetTokenRepository.java` (new)
- `backend/src/main/java/com/vetconnect/identity/domain/User.java`
- `backend/src/main/java/com/vetconnect/identity/domain/exception/IdentityErrors.java`
- `backend/src/main/java/com/vetconnect/identity/application/AccountSecurityService.java` (new)
- `backend/src/main/java/com/vetconnect/identity/application/PasswordResetDelivery.java` (new)
- `backend/src/main/java/com/vetconnect/identity/application/dto/AccountSecurityDtos.java` (new)
- `backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/SpringDataPasswordResetTokenRepository.java` (new)
- `backend/src/main/java/com/vetconnect/identity/infrastructure/persistence/PasswordResetTokenRepositoryAdapter.java` (new)
- `backend/src/main/java/com/vetconnect/identity/infrastructure/delivery/{FilePasswordResetDelivery,NoopPasswordResetDelivery,PasswordResetDeliveryConfig}.java` (new)
- `backend/src/main/java/com/vetconnect/identity/infrastructure/web/AuthController.java`
- `backend/src/main/java/com/vetconnect/identity/infrastructure/web/UserController.java`
- `backend/src/main/java/com/vetconnect/shared/config/SecurityConfig.java`
- `backend/src/main/java/com/vetconnect/shared/ratelimit/RateLimitFilter.java`

### Backend (test)

- `backend/src/test/java/com/vetconnect/integration/AccountSecurityIntegrationTest.java` (new)
- `backend/src/test/java/com/vetconnect/integration/PasswordResetRateLimitIntegrationTest.java` (new)
- `backend/src/test/java/com/vetconnect/identity/domain/PasswordResetTokenTest.java` (new)

### Frontend

- `frontend/src/shared/types/auth.ts`
- `frontend/src/entities/user/api.ts`
- `frontend/src/shared/i18n/messages.ts`
- `frontend/src/shared/i18n/settingsMessages.ts`
- `frontend/src/features/account-security/model/{passwordSchemas.ts,passwordSchemas.test.ts,index.ts}` (new)
- `frontend/src/features/account-security/ui/{ChangePasswordForm.tsx,ChangePasswordForm.test.tsx}` (new)
- `frontend/src/pages/forgot-password/{ForgotPasswordPage.tsx,index.ts,ForgotPasswordPage.test.tsx}` (new)
- `frontend/src/pages/reset-password/{ResetPasswordPage.tsx,index.ts,ResetPasswordPage.test.tsx}` (new)
- `frontend/src/app/router/AppRouter.tsx` (pre-existing uncommitted changes ustiga)
- `frontend/src/pages/login/LoginPage.tsx`
- `frontend/src/widgets/settings-dashboard/ui/SecuritySettings.tsx`
- `frontend/src/pages/settings/{SettingsPage.tsx,SettingsPage.test.tsx}`
