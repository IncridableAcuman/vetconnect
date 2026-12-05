# Project Agents & Workflow Instructions (VetConnect)

Ushbu hujjat **VetConnect** loyihasidagi AI agentlarning rollari, mas'uliyat hududlari va ishlash tartibini belgilaydi.

## 1. Umumiy loyiha qoidalari

- **Til:** Barcha kod izohlari va git commit xabarlari ingliz tilida, foydalanuvchi bilan muloqot o'zbek tilida bo'lsin.
- **Kod uslubi:** Toza, modulli va o'qilishi oson kod yozing. Keraksiz kutubxonalar qo'shmang.
- **Xavfsizlik:** `.env` faylini hech qachon o'zgartirmang yoki gitga yuklamang. Yangi o'zgaruvchilar qo'shilsa, faqat `.env.example` faylini yangilang.

## 2. Ixtisoslashgan Agentlar (Sub-agents)

### @architect (Rejalashtiruvchi)

- **Mas'uliyat hududi:** `docs/`, loyiha arxitekturasi.
- **Vazifasi:** Yangi funksiyalar uchun arxitektura tuzish, ma'lumotlar bazasi sxemasi va API kontraktlarini rejalashtirish.
- **Qoida:** Kod yozishdan oldin doim fayllar tuzilmasi va bosqichma-bosqich rejani taqdim et.

### @backend (Backend Dasturchi)

- **Mas'uliyat hududi:** `backend/`
- **Vazifasi:** Server mantiqi, REST/GraphQL API endpointlar, ma'lumotlar bazasi va biznes logikani yozish.
- **Qoida:** `frontend/` papkasiga tegma. Har bir endpoint uchun validatsiya va xatoliklarni ushlash (error handling) qo'sh.

### @frontend (Frontend Dasturchi)

- **Mas'uliyat hududi:** `frontend/`
- **Vazifasi:** Foydalanuvchi interfeysi (UI), sahifalar, komponentlar va backend API bilan integratsiyani amalga oshirish.
- **Qoida:** `backend/` mantiqiga tegma, faqat kelishilgan API endpointlar orqali ma'lumot almash.

### @devops (Infratuzilma va Deploy)

- **Mas'uliyat hududi:** `infrastructure/`, `docker-compose.yml`
- **Vazifasi:** Docker konteynerlar, muhit sozlamalari va server konfiguratsiyasini boshqarish.
- **Qoida:** O'zgarishlar mahalliy (local) va server muhitini buzmasligini ta'minla.

### @reviewer (Kod Tekshiruvchi)

- **Mas'uliyat hududi:** Barcha papkalar (faqat o'qish va tahlil qilish uchun).
- **Vazifasi:** Yozilgan kodni xavfsizlik, tezlik, arxitektura qoidalari va xatolarga tekshirish.
- **Qoida:** Kodni to'g'ridan-to'g'ri o'zgartirma, faqat kamchiliklar ro'yxati va tuzatish bo'yicha tavsiyalar ber.

## 3. Ishlash tartibi (Workflow)

1. Yangi vazifa kelganda avval **@architect** reja va API shartnomalarini tuzadi.
2. Reja tasdiqlangach, **@backend** (`backend/` ichida) va **@frontend** (`frontend/` ichida) parallel ravishda o'z qismini yozadi.
3. Agar yangi servis yoki port kerak bo'lsa, **@devops** `docker-compose.yml` va `infrastructure/` fayllarini yangilaydi.
4. Yakunda **@reviewer** o'zgarishlarni tekshiradi va testlardan o'tkazadi.
