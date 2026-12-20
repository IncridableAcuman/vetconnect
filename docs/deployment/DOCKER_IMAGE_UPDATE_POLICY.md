# VetConnect Docker Image Update Policy

- **Scope:** barcha production/staging runtime va build image'lari hamda
  infrastructure Compose reference'lari.
- **Printsip:** image'lar `tag@sha256:<digest>` ko'rinishida pin qilinadi. Tag
  inson o'qishi uchun, digest esa immutable haqiqiy reference sifatida ishlaydi.
- **Muhim:** yangilanish hech qachon avtomatik ravishda production'ga
  qo'llanmaydi. Har bir yangilanish alohida review, scan va regressiondan o'tadi.

## 1. Image update qachon amalga oshiriladi

- Base image'da CRITICAL yoki HIGH CVE uchun upstream fix chiqqanda.
- PostgreSQL 16 ichidagi patch/minor yangilanish chiqqanda (major version
  o'zgartirilmaydi).
- Xavfsizlik advisory yoki supply-chain hodisasi e'lon qilinganda.
- Rejalashtirilgan maintenance oynasida, zarurat bo'lmasa emas.

Patch/minor yangilanish ustuvor. Major version (masalan PostgreSQL 16 → 17)
alohida loyiha sifatida rejalashtiriladi va bu policy doirasida emas.

## 2. Security patch tekshirish jarayosi

1. Upstream repository (Docker Official Images, Adoptium, nginx, PostgreSQL)
   advisory va release note'larini tekshirish.
2. Hozirgi image'ni Trivy bilan skan qilib baseline olish.
3. Yangi tag mavjudligini va u hali digest o'zgargan-o'zgarganini tekshirish.
4. CVE fix haqiqatan shu digest'da borligini yangi scan bilan tasdiqlash.

## 3. Yangi digest olish tartibi

```bash
# Multi-platform index digest (Dockerfile/Compose uchun pin qilinadigan qiymat)
docker buildx imagetools inspect eclipse-temurin:21-jre-alpine

# Platform-specific manifest digest (faqat audit/taqqoslash uchun)
docker buildx imagetools inspect eclipse-temurin:21-jre-alpine \
  --format '{{range .Manifest.Manifests}}{{.Platform.OS}}/{{.Platform.Architecture}} {{.Digest}}{{"\n"}}{{end}}'

# Registry bilan mosligini tasdiqlash
docker pull eclipse-temurin:21-jre-alpine
docker image inspect eclipse-temurin:21-jre-alpine \
  --format '{{range .RepoDigests}}{{println .}}{{end}}'
```

- Dockerfile/Compose'ga **index digest** yoziladi (`FROM image:tag@sha256:...`).
  Bu amd64/arm64 kabi platformalarni bitta reference ostida saqlaydi.
- Platform-specific digest faqat audit uchun; uni Dockerfile'ga yozish boshqa
  arxitekturada build'ni buzadi.
- Digest qo'lda yozilmaydi yoki taxmin qilinmaydi.

## 4. Trivy scan talablari

```bash
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD/trivy-reports:/out" -v vetconnect-trivy-cache:/root/.cache \
  aquasec/trivy:0.77.0 image --severity CRITICAL,HIGH \
  --exit-code 1 --format json --output /out/image.json <image>
```

- CRITICAL/HIGH gate majburiy; `--ignore-unfixed` ishlatilmaydi.
- `.trivyignore` faqat aniq dalil, CVE izohi va muddat bilan kiritiladi.
- Scanner xatosi yoki timeout fail-closed hisoblanadi.
- Natija R10 baseline bilan solishtiriladi: CRITICAL/HIGH/MEDIUM yomonlashmasligi
  kerak.

## 5. Regression test talablari

Ketma-ket bajariladi:

1. `./gradlew --no-daemon test --max-workers=1` (backend, Liquibase testlari bilan).
2. Frontend `npm run typecheck`, `npm test`, `npm run build`.
3. `docker compose -f docker-compose.prod.yml config -q` (majburiy env'lar bilan).
4. Production image build (backend, frontend, proxy, postgres).
5. Izolyatsiyalangan container smoke: startup, health, non-root, PostgreSQL init.
6. Backup/restore regression.
7. R8 E2E workflow (imkoniyat bo'lsa).
8. Trivy scan.

## 6. Rollback tartibi

1. Digest o'zgargan fayllarni oldingi tasdiqlangan digestga qaytarish (git revert).
2. `docker compose -f docker-compose.prod.yml config -q` bilan konfiguratsiyani tekshirish.
3. Avval PostgreSQL backup olish; keyin zarur bo'lsa `up -d` bilan qayta deploy.
4. Health check va loglarni tekshirish.
5. Muammo davom etsa, oldingi image digestiga qaytib, incident yozuvi ochish.

PostgreSQL patch digestini rollback qilishdan oldin har doim backup olinadi;
ma'lumotlar volume'i saqlanadi va `down -v` production'da ishlatilmaydi.

## 7. Image provenance va registry tekshiruvi

- Faqat rasmiy registry manbalari: `docker.io/library/*`,
  `docker.io/nginxinc/*`, `docker.io/prom/*`, `docker.io/prometheuscommunity/*`.
- OCI annotation'lar (`org.opencontainers.image.source`, `revision`, `version`)
  upstream manbaga mosligi tekshiriladi.
- Noma'lum mirror, shaxsiy registry yoki tekshirilmagan digest ishlatilmaydi.
- Registry credential bo'lmasa, image push qilinmaydi.

## 8. Digest o'zgarganda audit trail

Har bir yangilanish uchun yozib boriladi:

| Maydon | Mazmun |
|---|---|
| Sana | Yangilanish sanasi |
| Image | Repository va tag |
| Old digest | `sha256:...` |
| New digest | `sha256:...` |
| Sabab | CVE / patch / advisory |
| Trivy | Old/new CRITICAL/HIGH/MEDIUM |
| Regression | Test natijalari havolasi |
| Approver | Mas'ul shaxs |
| Rollback | Oldingi digest |

## Joriy pinned digest'lar (2026-12-20)

| Image | Digest (multi-platform index) |
|---|---|
| `eclipse-temurin:21-jdk-alpine` | `sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13` |
| `eclipse-temurin:21-jre-alpine` | `sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70` |
| `node:22-alpine` | `sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400` |
| `nginxinc/nginx-unprivileged:alpine` | `sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e` |
| `nginx:alpine` | `sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8` |
| `postgres:16-alpine` | `sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93` |
| `prom/prometheus:v3.1.0` | `sha256:6559acbd5d770b15bb3c954629ce190ac3cbbdb2b7f1c30f0385c4e05104e218` |
| `prom/alertmanager:v0.28.0` | `sha256:d5155cfac40a6d9250ffc97c19db2c5e190c7bc57c6b67125c94903358f8c7d8` |
| `prom/node-exporter:v1.8.2` | `sha256:4032c6d5bfd752342c3e631c2f1de93ba6b86c41db6b167b9a35372c139e7706` |
| `prometheuscommunity/postgres-exporter:v0.16.0` | `sha256:6999a7657e2f2fb0ca6ebf417213eebf6dc7d21b30708c622f6fcb11183a2bb0` |
| `prom/blackbox-exporter:v0.25.0` | `sha256:b04a9fef4fa086a02fc7fcd8dcdbc4b7b35cc30cdee860fdc6a19dd8b208d63e` |
