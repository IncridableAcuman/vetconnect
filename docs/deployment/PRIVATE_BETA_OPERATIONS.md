# VetConnect — Private Beta Operations Guide

- **Scope:** cheklangan foydalanuvchilar bilan Private Beta.
- **Status:** tayyorgarlik hujjati; real beta muhiti hali mavjud emas.
- **Bog‘liq:** `PRIVATE_BETA_DEPLOYMENT_RUNBOOK.md`,
  `INCIDENT_RESPONSE_RUNBOOK.md`, `BACKUP_AND_RESTORE_RUNBOOK.md`,
  `MONITORING_AND_ALERTING.md`, `RELEASE_PROCESS.md`.

> Bu hujjat real server, domen, TLS yoki credential mavjudligini
> tasdiqlamaydi. Beta faqat R20 launch gate’dagi P0 shartlar dalil bilan
> bajarilgandan keyin boshlanadi.

## 1. Beta scope va cheklovlar

Beta foydalanuvchilariga quyidagilar aniq aytiladi:

- Bu **beta**: funksiyalar va interfeys o‘zgarishi mumkin.
- Parolni tiklash email orqali **hozircha ishlamaydi** (delivery `none`);
  admin yordamida reset qilinadi.
- To‘lov, yetkazib berish va tibbiy maslahat kabi funksiyalar bo‘lmadi.
- Yuklangan rasm va e’lonlar moderatsiyadan o‘tadi.
- Ma’lumotlar sinov maqsadida qayta ishlanadi; data retention siyosati
  operator tomonidan tasdiqlanadi.
- Xatolik haqida xabar berish uchun rasmiy support kanali ishlatiladi.

## 2. Admin va test accountlar

1. Admin faqat bir marta, `ADMIN_BOOTSTRAP_*` bilan yaratiladi; keyin darhol
   `ADMIN_BOOTSTRAP_ENABLED=false` qilinadi va bootstrap paroli o‘chiriladi.
2. Beta test accountlari production bo‘lmagan ma’lumotlar bilan yaratiladi.
3. Production foydalanuvchi accounti test maqsadida ishlatilmaydi.
4. Test account parollari zaif bo‘lmaydi va report/log’ga yozilmaydi.

## 3. Support process

| Severity | Ta’rif | Javob maqsadi |
|---|---|---|
| S1 | Beta butunlay ishlamaydi, ma’lumot yo‘qotish xavfi | Darhol; incident response |
| S2 | Asosiy workflow (login, e’lon, moderatsiya) buzilgan | 1 ish kuni |
| S3 | Kichik UI yoki funksional xato | 3 ish kuni |
| S4 | Taklif/savol | Navbat bilan |

Support kanali (operator tomonidan beriladi): email yoki Telegram relay.
Foydalanuvchidan phone number, listing ID, vaqt, screenshot va xato matni
so‘raladi. Parol, JWT yoki boshqa secret so‘ralmaydi.

Triage: `INCIDENT_RESPONSE_RUNBOOK.md`; ma’lumot xavfsizligi incidenti bo‘lsa
darhol proxy’ni to‘xtatish va secretlarni almashtirish ko‘rib chiqiladi.

## 4. Feedback collection

- Har bir xabar uchun: app version, user role, page, expected/actual, timestamp,
  correlation ID (agar mavjud bo‘lsa).
- Feedback yozuvlari foydalanuvchi shaxsiy ma’lumotlarini ortiqcha
  saqlamasligi kerak.
- Takrorlanadigan xatolar uchun minimal reproduction qadamlar qayd etiladi.

## 5. Data retention

| Ma’lumot | Retention |
|---|---|
| Lokal backup | 7 kun / kamida 7 verified run (`RETENTION_DAYS`, `MIN_VERIFIED_BACKUPS`) |
| Offsite backup | 30 kun (bucket lifecycle sozlanadi) |
| Application ma’lumotlari | Operator/legal siyosat tomonidan tasdiqlanadi; hozircha default cheksiz |
| Loglar | Host log rotation (`10m × 3`) va Docker sozlamasiga bog‘liq |
| Beta feedback | Beta yakuniga qadar, keyin tozalanadi |

Backup parolini/encryption key’ni backup bilan bir joyda saqlamang.

## 6. Emergency shutdown

Xavfsizlik incidenti yoki jiddiy nosozlikda:

```bash
# 1. Tashqi kirishni darhol to'xtatish (ma'lumot saqlanadi)
docker compose --env-file /etc/vetconnect/.env.production \
  -f docker-compose.prod.yml stop proxy

# 2. Stackni to'liq to'xtatish (volume'lar saqlanadi)
docker compose --env-file /etc/vetconnect/.env.production \
  -f docker-compose.prod.yml stop

# 3. Holatni tekshirish
docker compose --env-file /etc/vetconnect/.env.production \
  -f docker-compose.prod.yml ps
```

Qoidalar:

- `down -v` ishlatilmaydi; u database va upload volume’larini o‘chiradi.
- Incident yozib olinadi: vaqt, alomat, bajarilgan amallar, ta’sir.
- Secret leak bo‘lsa: proxy to‘xtatiladi, JWT/DB/admin secretlari almashtiriladi,
  loglar tekshiriladi.
- Ma’lumot buzilgan bo‘lsa, tasdiqlangan backup’dan restore qilinadi.
- Qayta ishga tushirish faqat sabab tuzatilgandan va tekshirilgandan keyin.

## 7. Beta launch checklist

- [ ] Real staging/beta host, DNS va TLS tayyor.
- [ ] `/etc/vetconnect/*.env` mode 600 va to‘liq.
- [ ] Backup + restore drill tasdiqlangan.
- [ ] Monitoring minimal ishlaydi (health, disk, backup).
- [ ] Alert receiver yoki aniq on-call jarayoni mavjud.
- [ ] GitHub CI real run’lari yashil yoki aniq risk acceptance bor.
- [ ] Branch protection/required checks sozlangan.
- [ ] DAST yoki xavfsizlik assessment natijasi ko‘rib chiqilgan.
- [ ] Beta foydalanuvchilari va support kanali ro‘yxati tayyor.
- [ ] Emergency shutdown va rollback mashq qilingan.
- [ ] Operator yozma launch ruxsati bergan.
