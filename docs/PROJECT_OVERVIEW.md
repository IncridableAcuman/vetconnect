# VetConnect — Project Overview

## 1. Product Vision

**VetConnect** is a unified web platform connecting livestock owners in **Uzbekistan** with trusted **veterinary professionals**, **veterinary pharmacies**, and **livestock buyers and sellers**.

The primary language of the platform is **Uzbek**, designed around local administrative subdivisions (Regions / *Viloyatlar* and Districts / *Tumanlar*), local phone-based contact workflows, and transparent moderation to build trust in rural and regional livestock markets.

The MVP focuses strictly on solving three high-priority discovery and connection problems without introducing speculative complexity, ensuring fast delivery, operational reliability, and a clean foundation for future evolution.

---

## 2. Target Users & Roles

| Persona | System Role | Description & Goals |
| :--- | :--- | :--- |
| **Public Visitor** | `GUEST` *(unauthenticated, not stored in DB)* | Browses approved veterinarians, veterinary pharmacies, and active livestock listings by region, district, and filters; views public contact details to connect offline. |
| **Livestock Owner / Buyer / Seller** | `USER` | Registers and authenticates; publishes and manages livestock listings (with photos, price, breed, age, gender, location); browses directories and marketplace. |
| **Veterinary Professional / Pharmacy Owner** | `PROVIDER` | Registers or upgrades account; creates and maintains a Veterinarian Profile or Veterinary Pharmacy Profile; submits profile for admin approval; may also publish livestock listings. |
| **Platform Administrator / Moderator** | `ADMIN` | Reviews pending veterinarian profiles, pharmacy profiles, and livestock listings; approves or rejects submissions with reasons; blocks or unblocks abusive accounts; audits moderation history. |

---

## 3. Core Problems & MVP Solutions

### Problem 1: Finding Qualified Veterinary Professionals
- **Market Pain:** Livestock owners often rely on word of mouth to locate veterinarians near their district or with specific animal specialization (e.g., cattle, sheep, poultry, surgery).
- **MVP Solution:** A searchable, moderated **Veterinarian Directory** filterable by specialization, region, district, and experience, displaying verified contact information (`phone`, optional `Telegram`) and service details.

### Problem 2: Locating Veterinary Pharmacies
- **Market Pain:** Farmers struggle to find nearby veterinary pharmacies, verify working hours, and obtain accurate location details and phone numbers before traveling.
- **MVP Solution:** A searchable, moderated **Veterinary Pharmacy Directory** filterable by region, district, and keyword, presenting address, working hours, description, and direct contact phone numbers.

### Problem 3: Buying and Selling Livestock Safely & Efficiently
- **Market Pain:** Livestock trading is fragmented across informal messaging channels without structured search by category, breed, age, gender, price, or district, and is prone to low-quality or spam listings.
- **MVP Solution:** A moderated **Livestock Marketplace** supporting structured listings (`livestockType`, `breed`, `ageInMonths`, `gender`, `price`, `currency` UZS, `quantity`, `description`, `weightKg?`, `photos≤5`, `region/district`, `address`, `contactPhone`), owner lifecycle (`ACTIVE`,`SOLD`,`INACTIVE`, separate from moderation), admin pre-publication moderation (`PENDING`,`APPROVED`,`REJECTED`). 
  - **Status:** **M05.2 IMPLEMENTED** — `com.vetconnect.livestock`, `007`, APIs, `LivestockPhotoStoragePort`, frontend. Foundation `docs/M05_1_LIVESTOCK_FOUNDATION.md`. Cattle/Sheep/Goat/Horse/Other. No payments/delivery/chat/auctions/GPS/health. No M06.

---

## 4. MVP Scope & Explicit Exclusions

### Included in MVP
1. User registration, login, JWT access & refresh token management, profile management, and role-based access (`USER`, `PROVIDER`, `ADMIN`).
2. Public, filterable directories for approved Veterinarians and Veterinary Pharmacies.
3. Public, filterable Livestock Marketplace with multi-image upload and owner listing management.
4. Admin Moderation Queue and Moderation Action audit log inside the unified React web application.
5. Uzbekistan administrative reference data (Regions and Districts) seeded via Liquibase.
6. Uzbek-first UI copy and localized validation/error presentation.

### Explicitly Excluded from MVP
The following capabilities are **out of scope** for M00–M07 and must not be added to the initial codebase or infrastructure:
- AI assistant or AI disease detection.
- Online veterinary consultations or real-time chat/messaging.
- Online payments, escrow, or billing.
- Medication e-commerce marketplace or pharmacy inventory catalogs.
- Animal vaccination history / electronic health records.
- Live GPS tracking or map-based routing.
- Native mobile applications (iOS / Android).
- Microservices architecture.
- Additional infrastructure: Redis, RabbitMQ, Kafka, Elasticsearch, or external object storage clusters.

---

## 5. Business Boundaries

VetConnect operates strictly as a **moderated discovery and classifieds platform** for MVP:
- **No Transaction Execution:** VetConnect facilitates discovery and direct phone/offline contact between parties; it does not process payments, book appointments, or mediate disputes.
- **Pre-Publication Trust Gate:** All provider profiles (`VeterinarianProfile`, `PharmacyProfile`) and `LivestockListing` submissions enter in `PENDING` approval status and become publicly visible only after `ADMIN` approval.
- **Single-Tenant Uzbekistan Focus:** Location modeling is scoped to Uzbekistan's Regions (*Viloyatlar*) and Districts (*Tumanlar*), with `UZS` as the primary marketplace currency.
- **Strict Modular Ownership:** Each of the five backend business modules (`Identity`, `Veterinary`, `Pharmacy`, `Livestock`, `Moderation`) owns its domain logic and database tables, preventing coupling that would hinder future extraction or feature expansion.
