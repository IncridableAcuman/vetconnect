# VetConnect — VPS Hosting Selection & Infrastructure Cost Plan

- **Sana:** 2026-12-19
- **Branch / HEAD:** `main` / `04f9952`
- **Oldingi holat:** WAITING FOR SERVER ACCESS
- **Maqsad:** staging uchun texnik-iqtisodiy tahlil. Hech qanday server sotib olinmadi,
  account ochilmadi, DNS o'zgartirilmadi, deployment qilinmadi va secret yaratilmadi.
- **Narx manbalari:** rasmiy saytlar va 2026-12-18/19 dagi katalog ma'lumotlari.
  Narxlar o'zgarishi mumkin; buyurtmadan oldin checkout'da qayta tekshiriladi.

> Barcha konfiguratsiya tavsiyalari **load testing natijasi emas**. Ular lokal
> o'lchovlar (image, jarayon xotirasi), mavjud stack hajmi va kichik beta uchun
> ehtiyotkor zaxira asosida hisoblangan.

---

## 1. Resource analysis

### 1.1 O'lchangan qiymatlar (2026-12-19)

| Resurs | Qiymat | Manba |
|---|---:|---|
| Backend Docker image | **559 MB** | `docker images` (`vetconnect-prod-backend:latest`) |
| Frontend Docker image | **76.6 MB** | `docker images` (`vetconnect-prod-frontend:latest`) |
| Backend jar | 69 MB | `backend/build/libs/*.jar` |
| Frontend build (dist) | 1.9 MB | `du -sh frontend/dist` |
| PostgreSQL image | 435 MB | `postgres:16-alpine` |
| nginx image | 74.5 MB | `nginx:1.27-alpine` |
| Backend idle RAM | **442.7 MiB** | `docker stats` E2E backend, startupdan keyin, yuksiz |
| PostgreSQL idle RAM | **61.06 MiB** | `docker stats` E2E postgres, yuksiz |
| Backend idle CPU | 0.28% | `docker stats` |
| PostgreSQL idle CPU | 0.04% | `docker stats` |
| Dev PostgreSQL volume | 66.66 MB | `docker system df -v` |
| E2E PostgreSQL volume | 67.76 MB | `docker system df -v` |
| Dev uploads volume | 345 B | `docker system df -v` (real foydalanuvchi fayllari yo'q) |

Initial frontend JS: 544.97 kB raw / 162.34 kB gzip (index + zod); qolgan route
chunk'lari lazy. Backend startupda Liquibase migratsiyalari bajariladi, shuning
uchun startup paytida CPU/RAM vaqtincha yuqori bo'ladi.

### 1.2 Taxminlar (o'lchanmagan!)

| Resurs | Taxmin | Asos |
|---|---|---|
| Idle stack RAM (backend + DB + 2 nginx + OS) | **1.3–1.8 GB** | O'lchangan backend/DB + nginx/OS uchun zaxira |
| Build paytida RAM cho'qqisi | **+1.5–3 GB** | Gradle/Vite build konteynerda |
| 100–500 beta foydalanuvchi uchun DB | **< 1 GB** | Hozirgi schema ~68 MB; yozuvlar sekin o'sadi |
| Uploads | 5 MB/rasm gacha | `application.yml` multipart limiti |
| 100 e'lon × 3 rasm | **~1.5 GB** | 5 MB × 300 (eng yomon holat) |
| 5–20 foydalanuvchi trafigi | **< 50 GB/oy** | Static SPA + kichik JSON API; o'lchanmagan |
| 100–500 foydalanuvchi trafigi | **100–500 GB/oy** | Taxmin; load test kerak |

Uploads va trafik hajmi real foydalanuvchi ma'lumotlari paydo bo'lgach qayta
o'lchanishi kerak.

---

## 2. VPS konfiguratsiyalari

### 2.1 Minimum — faqat staging va dastlabki sinov

| Parametr | Qiymat |
|---|---|
| vCPU | 2 |
| RAM | **4 GB** (2 GB texnik jihatdan idle uchun yetadi, build uchun xavfli) |
| SSD | 60 GB NVMe/SSD |
| Bandwidth | 100 Mbps, 2 TB+ traffic |
| OS | Ubuntu 22.04/24.04 LTS |
| Docker | Engine 24+ + Compose v2 |
| Backup storage | Kamida 60 GB (lokal) + ixtiyoriy offsite |
| Cheklovlar | Build hostda bajarilsa OOM xavfi; monitoring stack uchun joy yo'q; 5+ foydalanuvchida zaxira kam; single host SPOF |

### 2.2 Recommended — 5–20 beta foydalanuvchi

| Parametr | Qiymat |
|---|---|
| vCPU | **4** |
| RAM | **8 GB** |
| SSD | **160 GB NVMe** |
| Bandwidth | 100 Mbps–1 Gbps, 4 TB+ traffic |
| OS | Ubuntu 24.04 LTS |
| Docker | Engine 24+ + Compose v2 |
| Backup storage | 100–160 GB lokal + offsite object storage |
| Cheklovlar | Single host; RPO 24h (PITR yo'q); in-memory rate limiter bir JVM uchun; monitoring ixtiyoriy |

8 GB tanlanishining sababi: o'lchangan idle iste'mol (~0.5 GB backend+DB) kichik,
lekin OS, Docker, ikkita nginx, build (2–3 GB) va monitoring uchun zaxira kerak.
4 GB bilan build paytida OOM ehtimoli bor.

### 2.3 Growth — 100–500 foydalanuvchi

| Parametr | Qiymat |
|---|---|
| vCPU | **8** |
| RAM | **16 GB** |
| SSD | **320 GB NVMe** (yoki alohida DB diski) |
| Bandwidth | 1 Gbps, 5 TB+ traffic |
| OS | Ubuntu 24.04 LTS |
| Docker | Engine 24+ + Compose v2 |
| Backup storage | 500 GB+ offsite, alohida host tavsiya |
| Cheklovlar | Ko'p replica kerak bo'lsa shared rate limiter yo'q; managed DB/PITR tavsiya; load/DAST hali qilinmagan |

Bu o'lchamlar ham load test emas; 100–500 foydalanuvchida real o'lchov
o'tkazilishi shart.

---

## 3. Hosting provider comparison

Narxlar 2026-12-18/19 da olingan. "4/8/160" = vCPU / RAM / SSD. USD'ga aylantirish
taxminiy (UZS/USD kursi manbadan o'zgaradi); native valyuta asosiy.

### 3.1 O'zbekiston (Tashkent)

| Provider | Plan | Resurs | Narx/oy | Manba turi |
|---|---|---|---:|---|
| **ACDN** (Tashkent) | Start | 2/2/40 | $11 | Rasmiy sayt |
| ACDN | Standard | 2/4/80 | $16 | Rasmiy sayt |
| ACDN | **Pro** | **4/8/160** | **$31** | Rasmiy sayt |
| ACDN | Business | 8/16/320 | $61 | Rasmiy sayt |
| **UNICON.UZ** | VPS-2 | 2/4/80 | 285 000 UZS | Rasmiy sayt (11.12.2026) |
| UNICON.UZ | **VPS-4** | **4/8/160** | **549 000 UZS** | Rasmiy sayt |
| UNICON.UZ | VPS-8 | 8/16/320 | 1 077 000 UZS | Rasmiy sayt |
| **ServerPlus** (Tashkent) | Universal Start | 2/4/80 | 295 000 UZS | Rasmiy sayt |
| ServerPlus | **Universal Standard** | **4/8/150** | **550 000 UZS** | Rasmiy sayt |
| **uzcloud** | Standard | 4/8/40 | 516 000 UZS (QQS bilan) | Rasmiy sayt |
| uzcloud | Business | 8/16/80 | 1 136 000 UZS | Rasmiy sayt |
| **MyCloud** (Tashkent) | Website | 2/2/40 | 7 000 UZS/kun ≈ 210 000/oy | Rasmiy sayt |
| MyCloud | **Business** | **4/8/100** | **18 000 UZS/kun ≈ 540 000/oy** | Rasmiy sayt |
| Hostmaster (Tashkent) | SSD Universal | 2/2/30 NVMe | 119 900 UZS | Katalog (rasmiy saytdan tekshirilgan) |
| aHOST.uz | VDS Cloud 10 | 1/1/10 | 162 500 UZS | Katalog |

O'zbekiston provayderlarining afzalligi: TAS-IX/UZ-IX orqali mahalliy foydalanuvchilarga past kechikish, UZS bilan to'lov (Payme/Atmos/Uzcard/Humo/bank), ma'lumotlarning mamlakatda saqlanishi. Kamchiligi: xalqaro kanal odatda 100 Mbps, backup/snapshot va xalqaro karta ko'pincha "so'rov bo'yicha", support sifati tekshirilmagan.

### 3.2 Yaqin geografik hudud (Qozog'iston)

| Provider | Plan | Resurs | Narx/oy | Manba turi |
|---|---|---|---:|---|
| likevps.net (Almaty) | Lite+ | 2/2/40 | $11.40 | Rasmiy sayt |
| likevps.net | **Pro** | **4/4/50** | **$16.15** | Rasmiy sayt |
| 24SaaS (Almaty) | VMM-4 | 4/8/160 | 19 200 KZT | Katalog |
| AdminVPS (Almaty) | Start | 4/8/80 | 11 787 KZT | Katalog |
| PartVPS (Almaty) | KZ4-8 | 4/8/10 (+disk) | $70.90 | Rasmiy sayt |
| Hoster.kz | Cloud 1-1-25 | 1/1/25 | $6.69 dan | Katalog |

Qozog'iston O'zbekistan foydalanuvchilari uchun O'zbekistondan keyingi eng yaqin hudud; real ping o'lchanmagan. Katalog narxlari provayder saytida qayta tekshirilishi kerak.

### 3.3 Xalqaro

| Provider | Plan | Resurs | Narx/oy | Traffic | Manba turi |
|---|---|---|---:|---|---|
| **Hetzner** (Helsinki) | CPX22 | 2/4/80 | **€16.99** (excl. VAT) | 20 TB | Rasmiy sayt |
| Hetzner (Helsinki) | **CPX32** | **4/8/160** | **€30.49** (excl. VAT) | 20 TB | Rasmiy sayt |
| Hetzner (Nuremberg) | CPX32 | 4/8/160 | €35.99 (excl. VAT) | 20 TB | Rasmiy sayt |
| Hetzner (Helsinki) | CPX42 | 8/16/320 | €59.49 (excl. VAT) | 20 TB | Rasmiy sayt |
| **DigitalOcean** | Basic | 2/4/80 | **$24** | 4 TB | Rasmiy sayt |
| DigitalOcean | Basic | **4/8/160** | **$48** | 5 TB | Rasmiy sayt |
| DigitalOcean | Basic | 8/16/320 | $96 | 6 TB | Rasmiy sayt |

Hetzner backup'i instance narxining ~€1.10 dan boshlanadi (20% atrofida), snapshot €0.0143/GB/oy. DigitalOcean backup'i haftalik 20% yoki kunlik 30%, snapshot $0.06/GB/oy. Hetzner 99.9% uptime SLA e'lon qiladi. Geografiya: Germaniya/Finlandiya yoki AQSh; Markaziy Osiyoga eng yaqin rasmiy lokatsiya yo'q.

### 3.4 Taqqoslash xulosasi

| Mezon | O'zbekiston | Qozog'iston | Xalqaro |
|---|---|---|---|
| UZ foydalanuvchiga kechikish | Eng yaxshi (taxmin) | Yaxshi (taxmin) | Yuqoriroq (taxmin) |
| Narx (4/8) | $31–$60 atrofida | $16–$70 | $30–$48 |
| UZS bilan to'lov | Ha | Odatda KZT | Odatda karta/USD |
| Ma'lumot lokalizatsiyasi | Ha | Mintaqaviy | Mintaqadan tashqarida |
| Backup/snapshot | Ko'pincha so'rov bilan | O'zgaradi | Standart, narxi aniq |
| SLA/ishonchlilik | E'lon qilingan 99.95% (uzcloud) | Tekshirilmagan | 99.9% Hetzner |
| Support | Tekshirilmagan | Tekshirilmagan | Tekshirilmagan |

Ishonchlilik reytingi faqat rasmiy SLA e'lon qilgan joyda keltirildi; boshqalari "tekshirilmagan".

---

## 4. Domain and network plan

```mermaid
flowchart LR
    UZ["UZ / Central Asia users"] --> DNS["DNS: staging.example.com<br/>A record → VPS public IPv4"]
    DNS --> FW["VPS firewall<br/>22 (operator IP) / 80 / 443"]
    FW --> PX["nginx TLS proxy<br/>Let's Encrypt cert, HSTS, CSP"]
    subgraph DN["Docker network vetconnect-staging_default"]
      PX -->|"/api/*"| BE["Spring Boot :8080"]
      PX -->|"/*"| FE["nginx SPA :80"]
      BE --> DB[("PostgreSQL :5432<br/>no host port")]
      DB --> V1[("postgres_data")]
      BE --> V2[("livestock_photos")]
    end
    BK["Backup timer"] --> DB
    BK --> V2
    BK -->|"encrypted HTTPS"| S3[("Offsite S3 / rclone")]
    MON["Monitor timer"] --> PX
    MON --> BE
    MON -->|"webhook"| ALERT["Telegram / Slack relay"]
```

- **Subdomain:** `staging.<domain>` (production uchun alohida `beta.<domain>`).
- **DNS:** A record → VPS public IPv4; AAAA faqat IPv6 haqiqatan sozlangan bo'lsa. TTL 300.
- **TLS:** Let's Encrypt (bepul) yoki operator sertifikati; `fullchain.pem`/`privkey.pem` read-only mount; renewal hook `nginx -s reload`.
- **Firewall:** 22 faqat operator IP/VPN'dan, 80/443 hammaga, qolgan hammasi yopiq. PostgreSQL/backend/frontend portlari ochilmaydi.
- **SSH:** faqat public key, root login va parol orqali kirish o'chirilgan (operator tasdig'i bilan).
- **Reverse proxy:** mavjud `nginx.prod.conf.template`.
- **Internal network:** Compose default tarmog'i; hamma servislar ichida, faqat proxy tashqarida.

---

## 5. Cost estimation

Kurslar taxminiy: 1 USD ≈ 12 000 UZS (katalog konversiyalaridan), EUR/USD esa o'zgaruvchan; shuning uchun native narx asosiy. Bular quote emas.

### 5.1 Minimum (staging)

| Xarajat | Variant | Oylik |
|---|---|---:|
| VPS | ACDN Start $11 / Hetzner CPX22 €16.99 / UNICON VPS-2 285k UZS | ~$12–24 |
| Domain | .com, Cloudflare at-cost $11.17/yil | ~$0.93 |
| Backup storage | Oddiy diskda 0; offsite kichik bucket | $0–5 (taxmin) |
| Monitoring | Self-hosted scripts + Telegram bot | $0 |
| TLS | Let's Encrypt | $0 |
| Notification | Telegram bot | $0 |
| **Jami** | | **~$13–30/oy** |

### 5.2 Recommended (5–20 beta)

| Xarajat | Variant | Oylik |
|---|---|---:|
| VPS 4/8/160 | ACDN Pro $31 / Hetzner CPX32 €30.49 / DO $48 / UNICON 549k UZS / ServerPlus 550k UZS | ~$31–48 |
| Domain | .com at cost | ~$0.93 |
| Backup storage | Offsite object storage (kichik hajm) | $1–5 (taxmin) |
| Monitoring | Self-hosted Prometheus ixtiyoriy yoki shell monitor | $0 |
| TLS | Let's Encrypt | $0 |
| Notification | Telegram/Slack webhook | $0 |
| **Jami** | | **~$33–54/oy** |

### 5.3 Growth (100–500)

| Xarajat | Variant | Oylik |
|---|---|---:|
| VPS 8/16/320 | ACDN Business $61 / Hetzner CPX42 €59.49 / DO $96 / UNICON 1.08 mln UZS | ~$60–96 |
| Domain | | ~$1 |
| Offsite backup | 500 GB+ | $5–15 (taxmin) |
| Monitoring | Managed yoki self-hosted | $0–20 |
| TLS | Let's Encrypt | $0 |
| **Jami** | | **~$66–132/oy** |

**Bepul:** Let's Encrypt TLS, Telegram bot, Docker, mavjud backup/monitoring skriptlari, TAS-IX ichki trafik (UZ provayderlarida).
**Pullik:** VPS, domain, offsite object storage, ixtiyoriy managed monitoring, ixtiyoriy snapshot/backup xizmati.

---

## 6. Security requirements

1. SSH key-only, root login yo'q, 22 port operator IP/VPN bilan cheklangan.
2. Firewall default-deny; faqat 80/443 public, 22 cheklangan.
3. PostgreSQL, backend va frontend host portlarisiz (Compose'da allaqachon shunday).
4. TLS 1.2/1.3, HSTS, CSP, nosniff, frame-options (mavjud nginx template).
5. Secret env fayllar mode 600, image ichida yo'q; production va staging secretlari alohida.
6. JWT signing secret kamida 32 random belgi; stagingda production'dan boshqa.
7. Admin bootstrap faqat bir marta, keyin o'chiriladi; kuchli parol.
8. Docker guruhiga kirish = root ekvivalenti; deploy user'ni cheklash.
9. OS va image yangilanishlari; base image digest pin (kelajakda).
10. Backup'lar shifrlangan va offsite; restore faqat izolyatsiyalangan DB'da.
11. Rate limiting o'chirilmaydi; nginx + app limiter saqlanadi.
12. Admin panelga IP allowlist/MFA hozircha yo'q (cheklov).

---

## 7. Backup strategy

| Band | Private beta qarori |
|---|---|
| PostgreSQL | Kunlik `pg_dump -Fc`, manifest + SHA-256, `verify-backup.sh` |
| Uploaded files | Kunlik `tar.gz` + checksum |
| Retention | 7 kun, kamida 7 verified run |
| Offsite | S3-compatible yoki rclone; **majburiy encryption** (gpg/age) |
| RPO | **24 soat** (PITR yo'q) |
| RTO | **4 soat** (maqsad; production-scale o'lchanmagan) |
| Restore test | `dr-drill.sh` izolyatsiyada: 35 checks / 0 failures (2026-12-19) |
| Schedule | systemd timer, `backup-job.sh` |
| Backup joyi | Staging uchun alohida `/var/backups/vetconnect-staging` va alohida offsite prefix |

Real offsite provider va `ALERT_WEBHOOK_URL` hozir **mavjud emas → BLOCKED**.

---

## 8. Final recommendation

1. **Primary tavsiya (UZ beta foydalanuvchilar uchun):** O'zbekistondagi provider, 4 vCPU / 8 GB / 160 GB NVMe:
   - **ACDN Pro $31/oy** (karta/USD) yoki **UNICON VPS-4 549 000 UZS/oy** (UZS to'lov, mahalliy ma'lumot).
   - Latency eng past bo'lishi kutiladi (TAS-IX), lekin o'lchanmagan.
2. **Cost-optimized alternativa:** **Hetzner CPX32 €30.49/oy** (Helsinki, 20 TB traffic) yoki CPX42 €59.49 growth uchun. Narx eng yaxshi, lekin UZ foydalanuvchilariga kechikish yuqoriroq va ma'lumot YIda emas.
3. **Qozog'iston varianti:** likevps.net yoki 24SaaS/AdminVPS Almaty; narx va hudud muvozanati, lekin backup/SLA shartlari oldindan tekshirilishi kerak.
4. **Minimum:** ACDN Start $11 yoki Hetzner CPX22 €16.99 — faqat staging/sinov uchun; build paytida 4 GB dan kam RAM xavfli.
5. **Growth:** 8 vCPU / 16 GB / 320 GB; kerak bo'lsa managed DB yoki alohida backup host.

Qaror mezonlari: foydalanuvchilar qayerda, to'lov imkoniyati, data-localization talabi, backup/SLA sifati va latency o'lchovi. Har qanday tanlovdan oldin `ping`/`mtr` va bir oylik staging sinovi tavsiya etiladi.

---

## 9. Manbalar

| Manba | URL | Sana |
|---|---|---|
| ACDN VPS | https://acdn.uz/vps?lang=en | 2026-12-19 |
| UNICON.UZ pricing | https://cloud.unicon.uz/en/pricing | 2026-12-19 (narx 11.12.2026) |
| ServerPlus VPS | https://serverplus.uz/en/products/cloud-vds-vps-servers | 2026-12-19 |
| uzcloud VPS | https://uzcloud.uz/en/solutions/vps-vds | 2026-12-19 |
| MyCloud VPS | https://mycloud.uz/en/vps-servers | 2026-12-19 |
| Hetzner Cloud | https://www.hetzner.com/cloud/regular-performance/ | 2026-12-19 |
| DigitalOcean Droplets | https://www.digitalocean.com/pricing/droplets | 2026-12-19 |
| likevps.net Kazakhstan | https://likevps.net/en/vps-vds-server-kz | 2026-12-19 |
| PartVPS Almaty | https://partvps.com/vps/almaty | 2026-12-19 |
| .com registrar narxlari | https://registrarprices.com/tld/com | 2026-12-16 |
| .com registry fee | https://itp.cdn.icann.org/en/files/registry-agreements/com/com-fees-01-11-2026-en.pdf | 2026-11-01 dan |
| UZ VPS katalogi | https://hostonota.ru/vps/location/uzbekistan/ | 2026-12-18 |

Katalog manbalari provayderning o'z sayti emas; narxlar checkout'da qayta tekshirilishi shart.
