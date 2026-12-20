# VetConnect — Pharmacist Management Proposal (R7 Audit)

- **Sana:** 2026-12-20
- **Holat:** Taklif (kod o‘zgartirilmagan)
- **Bog‘liq hisobot:** `docs/audit/R7_CORE_BUSINESS_WORKFLOWS_IMPLEMENTATION_REPORT.md`

## 1. Audit natijasi

Hozirgi kod bazasida (backend + frontend + Liquibase):

| Savol | Natija |
|---|---|
| `Pharmacist` alohida domain entity bormi? | **Yo‘q** |
| `PHARMACIST` roli bormi? | **Yo‘q** (`roles` jadvalida ham, `SecurityConfig`da ham) |
| Farmatsevt dorixonaga qanday bog‘lanadi? | **Bunday bog‘lanish modeli yo‘q** |
| Farmatsevt profilini kim yaratadi/tasdiqlaydi? | **Workflow mavjud emas** |
| Backend/frontend workflow bormi? | **Yo‘q** |

Mavjud model faqat `PROVIDER` foydalanuvchisi va unga tegishli `PharmacyBranch`
agregatidan iborat. `PharmacyBranch.providerUserId` — filial egasi.

Shu sababli R7 doirasida yangi role, entity yoki migration **yaratilmadi**.

## 2. Nega hozir o‘zboshimchalik bilan qo‘shmaslik kerak

- Farmatsevt va dorixona egasi (provider) bir xil shaxs emas: farmatsevt
  filialda ishlaydi, lekin filialga egalik qilmasligi mumkin.
- Ownership va permission chegaralari aniq bo‘lishi kerak:
  - **Provider (owner):** filialni yaratadi, tahrirlaydi, o‘chiradi,
    faollashtiradi, moderation uchun yuboradi.
  - **Pharmacist (staff):** faqat o‘ziga biriktirilgan filial doirasida
    operatsion ishlarni bajaradi (masalan, dori zaxirasini ko‘rish/yangilash),
    lekin filialni o‘chira olmaydi yoki moderation holatini o‘zgartira olmaydi.
- Mavjud RBAC faqat `USER`, `PROVIDER`, `ADMIN` ustida qurilgan; yangi role
  qo‘shish security matrix, testlar va migration talab qiladi.

## 3. Tavsiya etilgan minimal model (keyingi bosqich)

```text
pharmacy_branch_staff
  id              UUID PK
  branch_id       UUID FK -> pharmacy_branches(id)
  user_id         UUID FK -> users(id)
  staff_role      VARCHAR(32)  -- PHARMACIST | MANAGER
  status          VARCHAR(16)  -- INVITED | ACTIVE | SUSPENDED
  invited_by      UUID FK -> users(id)
  created_at, updated_at
  UNIQUE (branch_id, user_id)
```

Permission chegaralari:

| Amal | Provider (owner) | Pharmacist (staff) | Admin |
|---|---|---|---|
| Filialni tahrirlash | Ha | Yo‘q | Ha |
| Filialni o‘chirish/faollashtirish | Ha | Yo‘q | Ha |
| Moderation holatini o‘zgartirish | Yo‘q | Yo‘q | Ha |
| O‘z filialini ko‘rish | Ha | Ha | Ha |
| Boshqa filialni ko‘rish | Yo‘q | Yo‘q | Ha |
| Staff qo‘shish/olib tashlash | Ha | Yo‘q | Ha |
| Operatsion (zaxira) amallar | Ha | Faqat biriktirilgan filialda | Ha |

## 4. Kerakli ish paketlari (kelgusi bosqich)

1. Liquibase migration: `pharmacy_branch_staff` jadvali + indekslar.
2. Domain: `PharmacyBranchStaff` entity, repository port va adapter.
3. Application: invite, accept, suspend, remove use case’lari; provider only
   ownership tekshiruvi.
4. API: `/api/v1/provider/pharmacies/{branchId}/staff` (CRUD) va
   `/api/v1/pharmacist/...` operatsion endpointlar.
5. Notification eventlari: `PHARMACIST_INVITED`, `PHARMACIST_ACTIVATED`,
   `PHARMACIST_SUSPENDED`, `PHARMACIST_REMOVED`.
6. Frontend: provider dashboardda “Xodimlar” bo‘limi; pharmacist uchun
   cheklangan filial ko‘rinishi.
7. Testlar: ownership, IDOR, role matrix, migration rollback.

Bu taklif tasdiqlanmaguncha mavjud `PROVIDER` + `PharmacyBranch` modeli
o‘zgartirilmaydi.
