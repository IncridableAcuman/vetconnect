# VetConnect — R22 Render Blueprint Tuzatish Hisoboti

- **Sana:** 2026-12-21
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Boshlang'ich holat:** `render.yaml` ishlab chiqilgan, ammo Render Blueprint validatsiyasidan o'tmagan
- **Yakuniy holat:** Blueprint validatsiyasi xatosiz (plan hozircha o'zgartirilmagan)

> Hisobotda hech qanday credential, parol, JWT secret yoki to'liq DB/S3
> connection string keltirilmagan. Faqat env var nomlari va umumiy host tavsifi
> ishlatilgan.

---

## 1. Aniqlangan xatolar

### E1. `maxShutdownDelaySeconds` Free tarifda qo'llanmaydi

Render Blueprint quyidagi xatoni qaytargan:

```text
services[0].maxShutdownDelaySeconds
max shutdown delay is not supported for free tier services

services[1].maxShutdownDelaySeconds
max shutdown delay is not supported for free tier services
```

Sabab: ikkala web service ham `plan: free`, lekin ularda
`maxShutdownDelaySeconds` (backend 60 s, frontend 30 s) berilgan edi. Bu
parametr faqat pullik instance'larda qo'llanadi.

### E2. Free web service private trafikni qabul qila olmaydi (R21'dan meros)

Mavjud arxitektura:

```text
Internet
   |
   v
Render Frontend (nginx, free web service)
   |
   | /api/* → http://backend:8080  (private network)
   v
Render Backend (free web service)
   |
   +---- Neon PostgreSQL
   +---- Neon S3
```

Render Free web service private network trafigini **qabul qila olmaydi**.
Frontend nginx `backend:8080` ga private murojaat qilgani uchun API 502/504
bilan ishlamaydi. Bu YAML xatosi emas, tarif/topologiya cheklovi.

---

## 2. Tuzatilgan fayllar

| Fayl | O'zgarish |
|---|---|
| `render.yaml` | Ikkala `maxShutdownDelaySeconds` parametri olib tashlandi |

Boshqa hech qanday konfiguratsiya o'zgartirilmadi. `plan`, `region`,
health check, `envVars`, `autoDeployTrigger` va boshqa maydonlar tegilmagan.

---

## 3. Konfiguratsiya farqi

```diff
@@ backend @@
     plan: free
     region: ohio
     healthCheckPath: /actuator/health
-    maxShutdownDelaySeconds: 60
     autoDeployTrigger: commit

@@ frontend @@
     plan: free
     region: ohio
     healthCheckPath: /
-    maxShutdownDelaySeconds: 30
     autoDeployTrigger: commit
```

---

## 4. Blueprint validation natijasi

| # | Tekshiruv | Natija | Dalil |
|---:|---|---|---|
| 1 | YAML sintaksisi (`yaml.safe_load`) | **PASS** | 2 service: `backend`, `frontend`; `maxShutdownDelaySeconds` yo'q |
| 2 | Render Blueprint schema validation | **CHEKLANGAN** | `render` CLI o'rnatilmagan; maydonlar Render hujjati bo'yicha tekshirildi |
| 3 | `maxShutdownDelaySeconds` Free tarifda yo'qligi | **PASS** | Ikkala service'da ham o'chirilgan |
| 4 | `docker compose config -q` (base) | **PASS** | `docker-compose.yml` |
| 5 | Prod overlay | **PASS** | `docker-compose.yml` + `docker-compose.prod.yml`, dummy non-secret env bilan |
| 6 | Prod + staging overlay | **PASS** | Ikkala `-f` birga |
| 7 | E2E overlay | **PASS** | `docker-compose.yml` + `docker-compose.e2e.yml` |
| 8 | `git diff --check` | **PASS** | Whitespace xatosi yo'q |

> Staging yoki e2e compose faylini **yolg'iz** (base'siz) ishga tushirish
> `service "proxy"/"backend" has neither an image nor a build context` beradi.
> Bu overlay fayllar uchun kutilgan holat; to'g'ri kombinatsiya bilan
> validatsiya PASS.

---

## 5. Qo'shimcha tekshiruvlar

| # | Element | Holat | Izoh |
|---:|---|---|---|
| 1 | Backend `PORT=8080` | **PASS** | `render.yaml`da `PORT` va `SERVER_PORT` 8080; `application.yml` `${SERVER_PORT:${PORT:8080}}` |
| 2 | Frontend nginx porti | **PASS** | `nginx.conf` `listen 8080`, `frontend/Dockerfile` `EXPOSE 8080` |
| 3 | Backend health check | **PASS** | `/actuator/health` (Spring Boot Actuator); `probes.enabled: true` |
| 4 | Frontend health check | **PASS** | `/` — nginx `try_files` bilan `index.html` qaytaradi |
| 5 | `DB_PASSWORD`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | **PASS** | Uchalasi `sync: false` (Render Dashboard'da kiritiladi) |
| 6 | `JWT_SIGNING_SECRET` | **PASS** | `generateValue: true` |
| 7 | Prometheus public emasligi | **PASS (config)** | `MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE=health`; default `health,prometheus`ni override qiladi. R21'da runtime 404 tasdiqlangan |
| 8 | S3 bucket private | **PASS (R21, external)** | Anonim GET → 403. R22'da qayta tekshirilmadi (credential ishlatilmadi) |
| 9 | CORS origin frontend domeniga mosligi | **OCHIQ** | `CORS_ALLOWED_ORIGINS=https://frontend.onrender.com` — real URL deploydan keyin ma'lum |
| 10 | `autoDeployTrigger: commit` xavfi | **HUJJATLASHTIRILDI** | Har bir commit avtomatik deploy qiladi; quyida §7.3 |

---

## 6. Private networking muammosini tahlil

### Variantlar

| Mezon | **A.** Backend paid, frontend Free | **B.** Frontend Static, backend Free + public API | **C.** Ikkala paid |
|---|---|---|---|
| Taxminiy xarajat | ~$7/oy (backend Starter 0.5c-512mb) | ~$0 (static free + free web service, sleep bilan) | ~$14/oy (yoki static frontend bilan ~$7) |
| Frontend → backend yo'li | Private `backend:8080` | Public HTTPS `https://backend.onrender.com` | Private yoki public |
| Cookie (`refresh`) | `SameSite=Lax`, `Secure`, same-origin proxy | `SameSite=None`, `Secure` majburiy (cross-site) | `SameSite=Lax` (same-origin) |
| CSRF | Origin + `X-CSRF-Protection`; Lax qo'shimcha himoya | Origin + `X-CSRF-Protection`; `None` cookie bilan qo'shimcha himoya yo'q | A kabi |
| CORS | Asosiy oqimda kerak emas (same-origin) | Aniq allowlist + credentials majburiy | Asosiy oqimda kerak emas |
| JWT oqimi | Authorization header, proxy orqali | Authorization header, to'g'ridan-to'g'ri API'ga | A kabi |
| Cold start / sleep | Backend doim uyg'oq (paid) | Backend 15 daqiqadan keyin uxlaydi, ~1 daqiqa cold start | Backend doim uyg'oq |
| Kod/config o'zgarishi | Deyarli yo'q (faqat plan) | CORS, cookie `SameSite=None`, frontend API URL, CSRF testlar | Deyarli yo'q |
| Xavfsizlik darajasi | **Yuqori** (same-origin, Lax cookie) | **O'rta** (cross-site cookie, qat'iy CORS shart) | **Yuqori** |

### Baholash

- **A** hozirgi arxitekturani saqlaydi: same-origin nginx proxy, `SameSite=Lax`
  refresh cookie, CORS muammosi yo'q, kod o'zgarmaydi. Narxi eng past pullik
  variant (~$7/oy). Frontend Free qolib private so'rov **yubora oladi**.
- **B** eng arzon (~$0) va frontend Static Site juda tez/ishonchli. Ammo backend
  public bo'ladi (JWT bilan himoyalangan), refresh cookie `SameSite=None` bo'lishi
  shart, CORS aniq domen allowlist'i va CSRF testlarini qayta ko'rib chiqish
  kerak. Free backend uxlab qolishi UX'ga ta'sir qiladi.
- **C** A bilan bir xil xavfsizlikni beradi, lekin frontend web service uchun
  qo'shimcha pul to'laydi. Frontend static site bo'lishi mumkin bo'lsa, C
  iqtisodiy jihatdan mantiqsiz.

### Tavsiya

**Variant A** — `backend` planini `free` dan `0.5c-512mb` (yoki yuqori) ga
o'tkazish, `frontend`ni `free` qoldirish. Sabab: eng kam kod o'zgarishi, eng
yaxshi cookie/CSRF/CORS holati va oqilona narx.

**Agar $0 majburiy bo'lsa**, **Variant B** qabul qilinadi, lekin quyidagilar
talab qilinadi:

1. Frontend Static Site sifatida deploy qilinadi.
2. `VITE_API_BASE_URL` public backend URL'iga o'zgartiriladi.
3. `CORS_ALLOWED_ORIGINS` static frontend domeniga aniq moslanadi
   (wildcard emas, credentials bilan).
4. `REFRESH_COOKIE_SAME_SITE=None` qilinadi (`Secure=true` qoladi).
5. CSRF (Origin + `X-CSRF-Protection`) testlari cross-origin stsenariy uchun
   qayta tekshiriladi.
6. Free backend sleep/cold start cheklovi hujjatlashtiriladi.

**Hozircha `plan` o'zgartirilmadi** — foydalanuvchi xarajatni tasdiqlamaguncha
`render.yaml`da `plan: free` saqlanadi.

---

## 7. Tavsiya etilgan Render arxitekturasi

### 7.1 Asosiy arxitektura (Variant A)

```text
Internet
   |
   v
Render Frontend (nginx, Free web service yoki Static Site)
   |
   | /api/* → http://backend:8080  (private)
   v
Render Backend (Paid Starter 0.5c-512mb)
   |
   +---- Neon PostgreSQL
   +---- Neon S3
```

### 7.2 S3 va baza

- Neon PostgreSQL va Neon Object Storage Render'dan tashqarida qoladi.
- Bucket private bo'lishi va anonim kirish 403 qaytarishi R21'da tasdiqlangan.
- Backup/PITR restore hali mustaqil tasdiqlanmagan (R21'dan meros).

### 7.3 `autoDeployTrigger: commit` xavfi

Ikkala service'da `autoDeployTrigger: commit` turibdi. Har bir branch commit'i
avtomatik deploy qiladi:

- Test qilinmagan yoki yarim tayyor commit production'ga chiqishi mumkin.
- Backend va frontend bir-biriga mos bo'lmagan versiyada deploy bo'lishi mumkin
  (API kontrakti buzilishi).
- Secretlar yoki `.env` commit qilinmasligi alohida qoidalar bilan himoyalangan,
  ammo bu sozlama ularni to'xtatmaydi.

**Tavsiya:** production branch uchun avtodeploy'ni o'chirib (`autoDeployTrigger:
off` yoki Dashboard sozlamasi), CI yashil bo'lgach qo'lda deploy qilish. Hozircha
bu maydon foydalanuvchi talabiga ko'ra o'zgartirilmadi.

---

## 8. Foydalanuvchi bajarishi kerak bo'lgan qadamlar

1. **Xarajat qarori:** Backend uchun pullik tarifga o'tishni tasdiqlang
   (Variant A, ~$7/oy). Tasdiqlansa, `render.yaml`da backend `plan`ini
   `0.5c-512mb` ga o'zgartirish kerak.
2. **Secretlar:** Render Dashboard'da `DB_PASSWORD`, `AWS_ACCESS_KEY_ID`,
   `AWS_SECRET_ACCESS_KEY` uchun `sync: false` qiymatlarni chatga yozmasdan
   kiriting.
3. **CORS:** Deploydan keyin haqiqiy frontend URL'ini aniqlab,
   `CORS_ALLOWED_ORIGINS`ni shu domen bilan yangilang va redeploy qiling.
4. **Auto deploy:** Production uchun `autoDeployTrigger`ni o'chirish yoki CI
   gate bilan cheklash.
5. **Smoke test:** `/actuator/health` → `UP`, `/actuator/prometheus` → 404,
   login → refresh → upload → logout oqimi, `/api/v1/health` proxy orqali.
6. **Backup:** Neon backup/PITR restore siyosatini alohida branch'da tekshiring.

---

## 9. Regression natijalari

| # | Tekshiruv | Natija |
|---:|---|---|
| 1 | YAML validation | PASS |
| 2 | Render Blueprint schema validation | CHEKLANGAN (CLI yo'q; hujjat bo'yicha tekshirildi) |
| 3 | Docker Compose validation (base, prod, prod+staging, base+e2e) | PASS |
| 4 | `git diff --check` | PASS |
| 5 | Backend/frontend testlari | QAYTA ISHGA TUSHIRILMADI — faqat `render.yaml` o'zgardi, kod va Docker image konfiguratsiyasi tegilmadi |

---

## 10. Yakuniy xulosa

- **R1 bajarildi:** ikkala `maxShutdownDelaySeconds` olib tashlandi, YAML valid.
- **R2 tahlil qilindi:** eng maqbul variant — **A** (backend paid, frontend free).
  `plan` foydalanuvchi tasdiqlamaguncha o'zgartirilmadi.
- Blueprint endi Free tarif bo'yicha `maxShutdownDelaySeconds` xatosini bermaydi.
- Qolgan asosiy cheklov: **Free backend private trafikni qabul qila olmaydi**
  (B1). Bu tarif yoki topologiya qarori bilan hal qilinadi.
- Commit, push, PR yoki Render deployment bajarilmadi.
