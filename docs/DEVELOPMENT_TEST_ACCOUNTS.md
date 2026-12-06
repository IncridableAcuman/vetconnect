# VetConnect — Development Test Accounts

> **LOCAL DEVELOPMENT ONLY.**
> These accounts exist only in the local development database seeded with the
> `dev-seed` Spring profile. They use a deliberately weak, shared password.
> Never create, reuse or copy these credentials in staging, production or any
> publicly reachable environment.

All seeded accounts use the same development password:

```
VetDev2026!
```

Login uses the phone number and this password at `POST /api/v1/auth/login`
(or the `/login` page).

---

## 1. Administrator

| Phone | Password | Name | Roles | Notes |
|---|---|---|---|---|
| `+998901200999` | `VetDev2026!` | Dilnoza Karimova | ADMIN | Provisioned with the supported `ADMIN_BOOTSTRAP_*` runner, not by the seeder |

The database also contains the project owner's pre-existing admin account
(`+998507022171`); its password is not documented here and was not changed.

---

## 2. Providers (PROVIDER)

All ten were created as USER accounts, submitted a provider application, and were
approved through the real application flow (which grants PROVIDER and writes an audit
row).

| Phone | Name | Location | Owns | Vet status | Pharmacy branches |
|---|---|---|---|---|---|
| `+998901200101` | Dilshod Rahimov | Xorazm / Urganch | Vet profile + 1 pharmacy | APPROVED | Xorazm Vet Servis (APPROVED) |
| `+998901200102` | Nodira Yusupova | Toshkent sh. / Yunusobod | Vet profile | APPROVED | — |
| `+998901200103` | Sanjar Qodirov | Samarqand / Samarqand t. | Vet profile + 1 pharmacy | APPROVED | Samarqand Nasl Vet (APPROVED) |
| `+998901200104` | Zulfiya Ismoilova | Buxoro / Buxoro t. | Vet profile | PENDING | — |
| `+998901200105` | Bekzod Tursunov | Farg'ona / Farg'ona t. | Vet profile | REJECTED | — |
| `+998901200106` | Gulnora Xolmatova | Andijon / Andijon t. | Vet profile | APPROVED | — |
| `+998901200107` | Rustam Yo'ldoshev | Qashqadaryo / Qarshi | Vet profile + 2 pharmacies | APPROVED | Baraka Vet Farm (APPROVED), Baraka Vet Farm 2-filial (PENDING) |
| `+998901200108` | Madina Sattorova | Toshkent sh. / Chilonzor | Vet profile + 3 pharmacies | PENDING | Hayvonlar Salomatligi ×2 APPROVED, ×1 PENDING |
| `+998901200109` | Anvar Sobirov | Samarqand / Urgut | Vet profile + 2 pharmacies | APPROVED | Samarqand Vet Center, Agro Vet Market (both APPROVED) |
| `+998901200110` | Kamola Ergasheva | Xorazm / Xiva | Vet profile + 2 pharmacies | PENDING | Xorazm Agro Vet (APPROVED), ombor (REJECTED) |

Use these to test:
- approved provider dashboard and public visibility (e.g. `+998901200101`);
- pending provider state (`+998901200104`, `+998901200108`, `+998901200110`);
- rejected provider state and resubmit flow (`+998901200105`);
- multi-branch pharmacy management (`+998901200108`, `+998901200109`).

---

## 3. Marketplace users (USER)

| Phone | Name | Location | Listings | Notes |
|---|---|---|---:|---|
| `+998901200201` | Jasur Norboyev | Xorazm / Urganch | 5 | Cattle, sheep, goats, poultry |
| `+998901200202` | Feruza Abdullayeva | Xorazm / Yangiariq | 4 | Sheep, goat, poultry |
| `+998901200203` | Otabek Mirzayev | Toshkent sh. / Olmazor | 5 | Cattle, goats, horse, poultry |
| `+998901200204` | Shahnoza Karimova | Samarqand / Jomboy | 5 | One REJECTED listing, one SOLD |
| `+998901200205` | Timur Aliyev | Buxoro / G'ijduvon | 5 | Includes PENDING and REJECTED |
| `+998901200206` | Nigora Yusupova | Farg'ona / Quva | 4 | One SOLD listing |
| `+998901200207` | Sardor Jo'rayev | Andijon / Asaka | 4 | One SOLD listing |
| `+998901200208` | Malika Toshpo'latova | Qashqadaryo / Kitob | 3 | One PENDING |
| `+998901200209` | Aziz Bekmurodov | Toshkent vil. / Zangiota | 4 | Includes SOLD and 2-photo cattle |

Use `+998901200201` to test the owner dashboard with approved listings, and
`+998901200205` to test pending/rejected listing states and the resubmit flow.

---

## 4. Provider-application states

| Phone | Name | Application status | Purpose |
|---|---|---|---|
| `+998901200210` | Javohir Sultonov | PENDING | Test admin provider-application review queue |
| `+998901200211` | Shohruh Nazarov | REJECTED | Test rejected application display and re-submission |

---

## 5. Safety notes for future sessions

- Do not grant ADMIN to a seeded account by editing `user_roles`; use
  `ADMIN_BOOTSTRAP_*` instead.
- Do not reuse `VetDev2026!` anywhere outside this local database.
- Re-running the seeder is safe: it detects existing accounts by phone number and never
  overwrites passwords, roles or profile data.
