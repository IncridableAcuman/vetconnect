package com.vetconnect.devseed;

import com.vetconnect.livestock.domain.LivestockGender;
import com.vetconnect.livestock.domain.LivestockType;
import java.util.List;

/**
 * Fictional Uzbekistan-flavoured sample data for local development only.
 *
 * <p>Every person, phone number and business here is invented. Region codes and
 * district names must match the reference data seeded by Liquibase changeSet
 * {@code 002-seed-uzbekistan-geo}; the runner fails loudly if they do not.</p>
 */
final class DevSeedPersonas {

    /** Development-only shared password; documented in docs/DEVELOPMENT_TEST_ACCOUNTS.md. */
    static final String DEV_PASSWORD = "VetDev2026!";

    enum Kind {
        PROVIDER,
        USER,
        APPLICANT_PENDING,
        APPLICANT_REJECTED
    }

    enum Status {
        APPROVED,
        PENDING,
        REJECTED
    }

    record Persona(String phone, String firstName, String lastName, String email, Kind kind) {
    }

    record VetSpec(
            String phone,
            String firstName,
            String lastName,
            String title,
            String specialization,
            int experienceYears,
            String education,
            String description,
            String regionCode,
            String districtName,
            String address,
            Status status,
            String rejectionReason
    ) {
    }

    record PharmacySpec(
            String ownerPhone,
            String name,
            String description,
            String contactPhone,
            String regionCode,
            String districtName,
            String address,
            String workingHours,
            Status status,
            String rejectionReason
    ) {
    }

    record ListingSpec(
            String ownerPhone,
            String title,
            String description,
            LivestockType type,
            String breed,
            LivestockGender gender,
            Integer ageMonths,
            String weightKg,
            int quantity,
            String price,
            String regionCode,
            String districtName,
            String address,
            Status status,
            String rejectionReason,
            int photoCount,
            boolean sold,
            int daysAgo
    ) {
    }

    private DevSeedPersonas() {
    }

    static List<Persona> personas() {
        return List.of(
                new Persona("+998901200101", "Dilshod", "Rahimov",
                        "dilshod.rahimov@example.uz", Kind.PROVIDER),
                new Persona("+998901200102", "Nodira", "Yusupova",
                        "nodira.yusupova@example.uz", Kind.PROVIDER),
                new Persona("+998901200103", "Sanjar", "Qodirov",
                        "sanjar.qodirov@example.uz", Kind.PROVIDER),
                new Persona("+998901200104", "Zulfiya", "Ismoilova",
                        "zulfiya.ismoilova@example.uz", Kind.PROVIDER),
                new Persona("+998901200105", "Bekzod", "Tursunov",
                        "bekzod.tursunov@example.uz", Kind.PROVIDER),
                new Persona("+998901200106", "Gulnora", "Xolmatova",
                        "gulnora.xolmatova@example.uz", Kind.PROVIDER),
                new Persona("+998901200107", "Rustam", "Yo'ldoshev",
                        "rustam.yoldoshev@example.uz", Kind.PROVIDER),
                new Persona("+998901200108", "Madina", "Sattorova",
                        "madina.sattorova@example.uz", Kind.PROVIDER),
                new Persona("+998901200109", "Anvar", "Sobirov",
                        "anvar.sobirov@example.uz", Kind.PROVIDER),
                new Persona("+998901200110", "Kamola", "Ergasheva",
                        "kamola.ergasheva@example.uz", Kind.PROVIDER),

                new Persona("+998901200201", "Jasur", "Norboyev",
                        "jasur.norboyev@example.uz", Kind.USER),
                new Persona("+998901200202", "Feruza", "Abdullayeva",
                        "feruza.abdullayeva@example.uz", Kind.USER),
                new Persona("+998901200203", "Otabek", "Mirzayev",
                        "otabek.mirzayev@example.uz", Kind.USER),
                new Persona("+998901200204", "Shahnoza", "Karimova",
                        "shahnoza.karimova@example.uz", Kind.USER),
                new Persona("+998901200205", "Timur", "Aliyev",
                        "timur.aliyev@example.uz", Kind.USER),
                new Persona("+998901200206", "Nigora", "Yusupova",
                        "nigora.yusupova@example.uz", Kind.USER),
                new Persona("+998901200207", "Sardor", "Jo'rayev",
                        "sardor.jorayev@example.uz", Kind.USER),
                new Persona("+998901200208", "Malika", "Toshpo'latova",
                        "malika.toshpolatova@example.uz", Kind.USER),
                new Persona("+998901200209", "Aziz", "Bekmurodov",
                        "aziz.bekmurodov@example.uz", Kind.USER),

                new Persona("+998901200210", "Javohir", "Sultonov",
                        "javohir.sultonov@example.uz", Kind.APPLICANT_PENDING),
                new Persona("+998901200211", "Shohruh", "Nazarov",
                        "shohruh.nazarov@example.uz", Kind.APPLICANT_REJECTED)
        );
    }

    static List<VetSpec> veterinarians() {
        return List.of(
                new VetSpec("+998901200101", "Dilshod", "Rahimov",
                        "Katta hayvonlar veterinari", "Katta shoxli hayvonlar", 14,
                        "Samarqand davlat veterinariya instituti, 2010",
                        "Xorazm viloyatida 14 yildan beri qoramol va otlar bilan ishlayman. "
                                + "Emlash, tug'ruq yordami va podada profilaktika bo'yicha xizmat ko'rsataman.",
                        "UZ-XO", "Urganch tumani", "Al-Xorazmiy ko'chasi 14, Urganch",
                        Status.APPROVED, null),
                new VetSpec("+998901200102", "Nodira", "Yusupova",
                        "Veterinar-terapevt", "Umumiy veterinariya amaliyoti", 9,
                        "Toshkent davlat agrar universiteti, 2015",
                        "Uy hayvonlari va mayda chorva bilan ishlaydigan umumiy amaliyot veterinariman. " +
                                "Konsultatsiya, diagnostika va davolash xizmatlarini taklif qilaman.",
                        "UZ-TK", "Yunusobod tumani", "Amir Temur shoh ko'chasi 108, Toshkent",
                        Status.APPROVED, null),
                new VetSpec("+998901200103", "Sanjar", "Qodirov",
                        "Veterinar-jarroh", "Jarrohlik", 17,
                        "Samarqand davlat veterinariya instituti, 2007",
                        "Yirik va mayda chorva jarrohligi bo'yicha mutaxassisman. " +
                                "Kesarchilik, singan suyaklarni davolash va tug'ruq operatsiyalarini bajaraman.",
                        "UZ-SA", "Samarqand tumani", "Registon ko'chasi 42, Samarqand",
                        Status.APPROVED, null),
                new VetSpec("+998901200104", "Zulfiya", "Ismoilova",
                        "Veterinar-terapevt", "Umumiy veterinariya amaliyoti", 5,
                        "Buxoro davlat universiteti veterinariya fakulteti, 2019",
                        "Buxoro viloyatida uy hayvonlari va qoramol uchun umumiy veterinariya xizmatlari.",
                        "UZ-BU", "Buxoro tumani", "Bahouddin Naqshband ko'chasi 7, Buxoro",
                        Status.PENDING, null),
                new VetSpec("+998901200105", "Bekzod", "Tursunov",
                        "Veterinar", "Umumiy veterinariya amaliyoti", 3,
                        "Farg'ona politexnika instituti, 2021",
                        "Farg'ona vodiysida chorva uchun emlash va maslahat xizmatlari.",
                        "UZ-FA", "Farg'ona tumani", "Mustaqillik ko'chasi 25, Farg'ona",
                        Status.REJECTED, "Litsenziya va diplom nusxalari yuklanmagan."),
                new VetSpec("+998901200106", "Gulnora", "Xolmatova",
                        "Parranda veterinari", "Parranda kasalliklari", 7,
                        "Andijon davlat universiteti, 2017",
                        "Parrandachilik fermalarida profilaktika va kasalliklarni aniqlash bo'yicha mutaxassis. " +
                                "Broyler va tuxum yo'nalishidagi xo'jaliklar bilan ishlayman.",
                        "UZ-AN", "Andijon tumani", "Bobur shoh ko'chasi 61, Andijon",
                        Status.APPROVED, null),
                new VetSpec("+998901200107", "Rustam", "Yo'ldoshev",
                        "Qoramol mutaxassisi", "Qoramolchilik", 11,
                        "Qarshi davlat universiteti, 2013",
                        "Qashqadaryo viloyatida sut va go'sht yo'nalishidagi fermer xo'jaliklariga xizmat ko'rsataman. " +
                                "Ozuqa ratsioni va poda salomatligi bo'yicha maslahat beraman.",
                        "UZ-QA", "Qarshi tumani", "Nasaf ko'chasi 27, Qarshi",
                        Status.APPROVED, null),
                new VetSpec("+998901200108", "Madina", "Sattorova",
                        "Veterinar-diagnost", "Laboratoriya diagnostikasi", 8,
                        "Toshkent davlat agrar universiteti, 2016",
                        "Chorva kasalliklarini laboratoriya diagnostikasi bo'yicha mutaxassis. " +
                                "Qon va sut namunalarini tekshirish xizmatini ko'rsataman.",
                        "UZ-TK", "Chilonzor tumani", "Bunyodkor shoh ko'chasi 56, Toshkent",
                        Status.PENDING, null),
                new VetSpec("+998901200109", "Anvar", "Sobirov",
                        "Qo'y va echki mutaxassisi", "Mayda shoxli hayvonlar", 12,
                        "Samarqand davlat veterinariya instituti, 2012",
                        "Qorako'l va Hisor zotlari bilan ishlayman. " +
                                "Qo'ylar emlashi, parazitlarga qarshi ishlov va naslchilik maslahatlari.",
                        "UZ-SA", "Urgut tumani", "Urgut bozori yonidagi veterinariya punkti, Urgut",
                        Status.APPROVED, null),
                new VetSpec("+998901200110", "Kamola", "Ergasheva",
                        "Parranda veterinari", "Parranda kasalliklari", 4,
                        "Urganch davlat universiteti, 2020",
                        "Xorazm viloyatida parranda xo'jaliklari uchun veterinariya xizmatlari.",
                        "UZ-XO", "Xiva tumani", "Ichan Qal'a ko'chasi 3, Xiva",
                        Status.PENDING, null)
        );
    }

    static List<PharmacySpec> pharmacies() {
        return List.of(
                new PharmacySpec("+998901200101", "Xorazm Vet Servis",
                        "Veterinariya dorixonasi: emlash materiallari, vitaminlar va chorva dorilarining keng tanlovi.",
                        "+998901200101", "UZ-XO", "Urganch tumani",
                        "Al-Xorazmiy ko'chasi 14, Urganch", "Dushanba-Shanba, 08:00-19:00",
                        Status.APPROVED, null),
                new PharmacySpec("+998901200107", "Baraka Vet Farm",
                        "Qashqadaryo viloyatidagi veterinariya dorixonasi. Chorva uchun dori va emlash vositalari.",
                        "+998901200107", "UZ-QA", "Qarshi tumani",
                        "Mustaqillik ko'chasi 12, Qarshi", "Har kuni, 08:00-20:00",
                        Status.APPROVED, null),
                new PharmacySpec("+998901200107", "Baraka Vet Farm (2-filial)",
                        "Baraka Vet Farm tarmog'ining Qarshi shahridagi ikkinchi filiali.",
                        "+998901200107", "UZ-QA", "Qarshi tumani",
                        "Nasaf ko'chasi 27, Qarshi", "Dushanba-Juma, 09:00-18:00",
                        Status.PENDING, null),
                new PharmacySpec("+998901200108", "Hayvonlar Salomatligi",
                        "Toshkentdagi zamonaviy veterinariya dorixonasi: uy hayvonlari va chorva uchun preparatlar.",
                        "+998901200108", "UZ-TK", "Chilonzor tumani",
                        "Bunyodkor shoh ko'chasi 56, Toshkent", "Har kuni, 09:00-21:00",
                        Status.APPROVED, null),
                new PharmacySpec("+998901200108", "Hayvonlar Salomatligi (Yakkasaroy)",
                        "Hayvonlar Salomatligi tarmog'ining Yakkasaroy filiali.",
                        "+998901200108", "UZ-TK", "Yakkasaroy tumani",
                        "Shota Rustaveli ko'chasi 18, Toshkent", "Dushanba-Shanba, 09:00-20:00",
                        Status.APPROVED, null),
                new PharmacySpec("+998901200108", "Hayvonlar Salomatligi (Mirzo Ulug'bek)",
                        "Tarmoqning yangi ochilayotgan filiali.",
                        "+998901200108", "UZ-TK", "Mirzo Ulug'bek tumani",
                        "Buyuk Alisher ko'chasi 90, Toshkent", "Har kuni, 09:00-19:00",
                        Status.PENDING, null),
                new PharmacySpec("+998901200109", "Samarqand Vet Center",
                        "Samarqanddagi veterinariya markazi: dorilar, emlash va maslahat xizmatlari.",
                        "+998901200109", "UZ-SA", "Samarqand tumani",
                        "Registon ko'chasi 42, Samarqand", "Har kuni, 08:00-20:00",
                        Status.APPROVED, null),
                new PharmacySpec("+998901200109", "Agro Vet Market",
                        "Urgut tumanidagi qishloq xo'jaligi va veterinariya mollari do'koni.",
                        "+998901200109", "UZ-SA", "Urgut tumani",
                        "Bozor ko'chasi 5, Urgut", "Dushanba-Shanba, 07:00-18:00",
                        Status.APPROVED, null),
                new PharmacySpec("+998901200110", "Xorazm Agro Vet",
                        "Xiva va Urganch atrofidagi fermerlarga xizmat ko'rsatuvchi veterinariya dorixonasi.",
                        "+998901200110", "UZ-XO", "Xiva tumani",
                        "Ichan Qal'a ko'chasi 3, Xiva", "Har kuni, 08:00-19:00",
                        Status.APPROVED, null),
                new PharmacySpec("+998901200110", "Xorazm Agro Vet (ombor)",
                        "Ulgurji savdo ombori uchun ro'yxatdan o'tkazish arizasi.",
                        "+998901200110", "UZ-XO", "Urganch tumani",
                        "Sanoat ko'chasi 9, Urganch", "Dushanba-Juma, 09:00-17:00",
                        Status.REJECTED, "Manzil va ish vaqti to'liq ko'rsatilmagan."),
                new PharmacySpec("+998901200103", "Samarqand Nasl Vet",
                        "Naslchilik xo'jaliklari uchun ixtisoslashgan veterinariya dorixonasi.",
                        "+998901200103", "UZ-SA", "Jomboy tumani",
                        "Jomboy markazi, 11-uy, Jomboy", "Dushanba-Shanba, 08:00-18:00",
                        Status.APPROVED, null)
        );
    }

    static List<ListingSpec> listings() {
        return List.of(
                // ---------------- Cattle ----------------
                new ListingSpec("+998901200201", "Sog'lom, emlangan yosh buzoq",
                        "2025-yil bahorida tug'ilgan buzoq. Barcha emlashlari o'z vaqtida qilingan, "
                                + "onasi sutdor sigir. Hujjatlari joyida.",
                        LivestockType.CATTLE, "Qora-oq", LivestockGender.MALE, 8, "180", 1,
                        "9500000", "UZ-XO", "Urganch tumani", "Al-Xorazmiy ko'chasi 21, Urganch",
                        Status.APPROVED, null, 2, false, 3),
                new ListingSpec("+998901200201", "Sut beradigan sigir",
                        "Ikkinchi laktatsiyadagi sog'lom sigir, kuniga 18-20 litr sut beradi. "
                                + "Emlangan, parazitlarga ishlov berilgan.",
                        LivestockType.CATTLE, "Qora-oq", LivestockGender.FEMALE, 48, "480", 1,
                        "24000000", "UZ-XO", "Urganch tumani", "Al-Xorazmiy ko'chasi 21, Urganch",
                        Status.APPROVED, null, 2, false, 8),
                new ListingSpec("+998901200203", "Bo'rdoqiga boqilgan buqa",
                        "14 oylik buqa, bo'rdoqiga boqilgan. Vazni 420 kg, sog'lom va faol.",
                        LivestockType.CATTLE, "Golshtin", LivestockGender.MALE, 14, "420", 1,
                        "28000000", "UZ-TK", "Olmazor tumani", "Qorasaroy ko'chasi 4, Toshkent",
                        Status.APPROVED, null, 1, false, 12),
                new ListingSpec("+998901200205", "Naslli qoramol buqasi",
                        "Nasl uchun mos Shvits zotli buqa. Zot hujjatlari va veterinariya pasporti mavjud.",
                        LivestockType.CATTLE, "Shvits", LivestockGender.MALE, 30, "650", 1,
                        "32000000", "UZ-BU", "G'ijduvon tumani", "G'ijduvon markazi, 18-uy",
                        Status.PENDING, null, 1, false, 2),
                new ListingSpec("+998901200207", "Yosh g'unajin",
                        "12 oylik g'unajin, emlangan. Kelgusi yilda sutga tushirish uchun mos.",
                        LivestockType.CATTLE, "Qora-oq", LivestockGender.FEMALE, 12, "260", 1,
                        "15500000", "UZ-AN", "Asaka tumani", "Asaka markazi, 7-uy",
                        Status.APPROVED, null, 1, false, 18),
                new ListingSpec("+998901200209", "Ikki bosh sigir birga sotiladi",
                        "Ikki bosh Simmental zotli sog'in sigir. Ikkalasi ham emlangan, sut mahsuldorligi yuqori.",
                        LivestockType.CATTLE, "Simmental", LivestockGender.FEMALE, 60, "520", 2,
                        "38000000", "UZ-TO", "Zangiota tumani", "Zangiota markazi, 33-uy",
                        Status.APPROVED, null, 2, false, 25),
                new ListingSpec("+998901200202", "Buzoq (6 oylik)",
                        "Sutdan chiqarilgan sog'lom buzoq. Ozuqaga o'rganib bo'lgan.",
                        LivestockType.CATTLE, "Qora-oq", LivestockGender.MALE, 6, "140", 1,
                        "7800000", "UZ-XO", "Yangiariq tumani", "Yangiariq markazi, 2-uy",
                        Status.PENDING, null, 0, false, 1),
                new ListingSpec("+998901200204", "Sutdor sigir, 3-laktatsiya",
                        "Kuniga 15 litr sut beradigan sigir. Sotish sababi - xo'jalikni qisqartirish.",
                        LivestockType.CATTLE, "Shvits", LivestockGender.FEMALE, 72, "500", 1,
                        "21000000", "UZ-SA", "Jomboy tumani", "Jomboy markazi, 14-uy",
                        Status.REJECTED, "Rasm va qo'shimcha ma'lumot yetarli emas.", 0, false, 6),
                new ListingSpec("+998901200206", "Yosh buqa, tez o'suvchi",
                        "10 oylik Golshtin buqasi. Yaxshi o'sish ko'rsatkichi, sog'lom.",
                        LivestockType.CATTLE, "Golshtin", LivestockGender.MALE, 10, "300", 1,
                        "18000000", "UZ-FA", "Quva tumani", "Quva markazi, 9-uy",
                        Status.APPROVED, null, 1, true, 30),
                new ListingSpec("+998901200208", "Qoramol podasi (5 bosh)",
                        "5 bosh yosh qoramol birgalikda sotiladi. Poda emlangan va veterinariya nazoratida.",
                        LivestockType.CATTLE, "Aralash", LivestockGender.MIXED, 18, "280", 5,
                        "72000000", "UZ-QA", "Kitob tumani", "Kitob markazi, 21-uy",
                        Status.APPROVED, null, 1, false, 40),

                // ---------------- Sheep ----------------
                new ListingSpec("+998901200201", "Naslli qo'chqor",
                        "Qorako'l naslli qo'chqor, nasl ishlari uchun. Sog'lom, emlangan.",
                        LivestockType.SHEEP, "Qorako'l", LivestockGender.MALE, 24, "75", 1,
                        "4200000", "UZ-XO", "Urganch tumani", "Al-Xorazmiy ko'chasi 21, Urganch",
                        Status.APPROVED, null, 1, false, 10),
                new ListingSpec("+998901200202", "20 bosh qo'y",
                        "Hisor zotli 20 bosh qo'y. Barchasi emlangan, yaylovda boqilgan.",
                        LivestockType.SHEEP, "Hisor", LivestockGender.MIXED, 20, "60", 20,
                        "28000000", "UZ-XO", "Yangiariq tumani", "Yangiariq markazi, 2-uy",
                        Status.APPROVED, null, 1, false, 16),
                new ListingSpec("+998901200204", "Yosh qo'zilar (10 bosh)",
                        "3 oylik 10 bosh qo'zi. Ona suti bilan boqilgan, sog'lom.",
                        LivestockType.SHEEP, "Qorako'l", LivestockGender.MIXED, 3, "18", 10,
                        "8500000", "UZ-SA", "Jomboy tumani", "Jomboy markazi, 14-uy",
                        Status.PENDING, null, 1, false, 4),
                new ListingSpec("+998901200205", "Hisor qo'chqori",
                        "Yirik Hisor qo'chqori, nasl uchun mos. Vazni 95 kg.",
                        LivestockType.SHEEP, "Hisor", LivestockGender.MALE, 30, "95", 1,
                        "5500000", "UZ-BU", "G'ijduvon tumani", "G'ijduvon markazi, 18-uy",
                        Status.APPROVED, null, 1, false, 22),
                new ListingSpec("+998901200206", "Qo'y podasi (15 bosh)",
                        "15 bosh urg'ochi qo'y, qo'zilash davri yaqinlashgan. Birgalikda sotiladi.",
                        LivestockType.SHEEP, "Hisor", LivestockGender.FEMALE, 24, "55", 15,
                        "19500000", "UZ-FA", "Quva tumani", "Quva markazi, 9-uy",
                        Status.APPROVED, null, 1, true, 35),
                new ListingSpec("+998901200207", "Qorako'l qo'zilari",
                        "Charm ishlab chiqarish uchun mos qorako'l qo'zilari, 12 bosh.",
                        LivestockType.SHEEP, "Qorako'l", LivestockGender.MIXED, 2, "12", 12,
                        "6000000", "UZ-AN", "Asaka tumani", "Asaka markazi, 7-uy",
                        Status.APPROVED, null, 1, false, 28),
                new ListingSpec("+998901200209", "Emlangan qo'ylar (8 bosh)",
                        "8 bosh qo'y, barcha emlashlar qilingan. Yaylovda boqilgan.",
                        LivestockType.SHEEP, "Aralash", LivestockGender.MIXED, 18, "50", 8,
                        "11000000", "UZ-TO", "Zangiota tumani", "Zangiota markazi, 33-uy",
                        Status.PENDING, null, 0, false, 2),

                // ---------------- Goats ----------------
                new ListingSpec("+998901200201", "Yosh echkilar (5 bosh)",
                        "5 bosh yosh echki, sutdor zot. Sog'lom va faol.",
                        LivestockType.GOAT, "Zaanen", LivestockGender.MIXED, 10, "30", 5,
                        "4500000", "UZ-XO", "Urganch tumani", "Al-Xorazmiy ko'chasi 21, Urganch",
                        Status.APPROVED, null, 1, false, 14),
                new ListingSpec("+998901200202", "Sutdor echki",
                        "Kuniga 3 litr sut beradigan Zaanen echkisi. Ikkinchi tug'ruqdan keyin.",
                        LivestockType.GOAT, "Zaanen", LivestockGender.FEMALE, 24, "45", 1,
                        "1900000", "UZ-XO", "Yangiariq tumani", "Yangiariq markazi, 2-uy",
                        Status.APPROVED, null, 1, false, 20),
                new ListingSpec("+998901200203", "Echki bolalari (6 bosh)",
                        "2 oylik 6 bosh echki bolasi. Sutdan chiqarilmoqda.",
                        LivestockType.GOAT, "Mahalliy", LivestockGender.MIXED, 2, "12", 6,
                        "2400000", "UZ-TK", "Olmazor tumani", "Qorasaroy ko'chasi 4, Toshkent",
                        Status.PENDING, null, 0, false, 5),
                new ListingSpec("+998901200208", "Naslli echki qo'chqori",
                        "Nasl uchun echki qo'chqori, Zaanen zoti. Sog'lom.",
                        LivestockType.GOAT, "Zaanen", LivestockGender.MALE, 20, "55", 1,
                        "2800000", "UZ-QA", "Kitob tumani", "Kitob markazi, 21-uy",
                        Status.APPROVED, null, 1, false, 24),
                new ListingSpec("+998901200205", "Echki podasi (12 bosh)",
                        "12 bosh sutdor echki birgalikda sotiladi.",
                        LivestockType.GOAT, "Zaanen", LivestockGender.FEMALE, 18, "40", 12,
                        "16800000", "UZ-BU", "G'ijduvon tumani", "G'ijduvon markazi, 18-uy",
                        Status.REJECTED, "Narx va manzil noto'g'ri kiritilgan.", 0, false, 9),

                // ---------------- Horses ----------------
                new ListingSpec("+998901200203", "Naslli ot",
                        "Qorabayir naslli ot, minishga o'rgatilgan. Yoshi 5 da.",
                        LivestockType.HORSE, "Qorabayir", LivestockGender.MALE, 60, "420", 1,
                        "38000000", "UZ-TK", "Olmazor tumani", "Qorasaroy ko'chasi 4, Toshkent",
                        Status.APPROVED, null, 2, false, 33),
                new ListingSpec("+998901200206", "Yosh toy",
                        "2 yashar toy, sog'lom va o'rgatilgan. Nasl uchun istiqbolli.",
                        LivestockType.HORSE, "Qorabayir", LivestockGender.MALE, 24, "300", 1,
                        "22000000", "UZ-FA", "Quva tumani", "Quva markazi, 9-uy",
                        Status.APPROVED, null, 1, false, 19),
                new ListingSpec("+998901200207", "Ot (ish hayvoni)",
                        "Kuchli ish otining yoshi 7 da. Qishloq xo'jaligi ishlari uchun mos.",
                        LivestockType.HORSE, "Mahalliy", LivestockGender.MALE, 84, "450", 1,
                        "18000000", "UZ-AN", "Asaka tumani", "Asaka markazi, 7-uy",
                        Status.PENDING, null, 0, false, 3),
                new ListingSpec("+998901200209", "Baytal",
                        "Sutdor baytal, quluni bilan birga sotiladi. Sog'lom.",
                        LivestockType.HORSE, "Qorabayir", LivestockGender.FEMALE, 72, "400", 1,
                        "27000000", "UZ-TO", "Zangiota tumani", "Zangiota markazi, 33-uy",
                        Status.APPROVED, null, 1, true, 38),

                // ---------------- Poultry / other ----------------
                new ListingSpec("+998901200202", "Tovuqlar (50 bosh)",
                        "50 bosh Lohman Brown tovuq, faol tuxum beradi. Birgalikda sotiladi.",
                        LivestockType.OTHER, "Lohman Brown", LivestockGender.FEMALE, 6, "2", 50,
                        "3500000", "UZ-XO", "Yangiariq tumani", "Yangiariq markazi, 2-uy",
                        Status.APPROVED, null, 1, false, 11),
                new ListingSpec("+998901200204", "Broyler jo'jalari (100 bosh)",
                        "100 bosh bir oylik broyler jo'jalari. Ross 308 zoti.",
                        LivestockType.OTHER, "Ross 308", LivestockGender.MIXED, 1, "1", 100,
                        "2500000", "UZ-SA", "Jomboy tumani", "Jomboy markazi, 14-uy",
                        Status.APPROVED, null, 1, false, 7),
                new ListingSpec("+998901200208", "O'rdaklar (30 bosh)",
                        "30 bosh Pekin o'rdagi. Sog'lom, suv havzasi shart emas.",
                        LivestockType.OTHER, "Pekin", LivestockGender.MIXED, 3, "2", 30,
                        "1800000", "UZ-QA", "Kitob tumani", "Kitob markazi, 21-uy",
                        Status.PENDING, null, 0, false, 4),
                new ListingSpec("+998901200205", "Kurka (20 bosh)",
                        "20 bosh BIG-6 kurka. Tez o'sadi, sog'lom.",
                        LivestockType.OTHER, "BIG-6", LivestockGender.MIXED, 4, "5", 20,
                        "3000000", "UZ-BU", "G'ijduvon tumani", "G'ijduvon markazi, 18-uy",
                        Status.APPROVED, null, 0, false, 26),
                new ListingSpec("+998901200207", "Tuxum beradigan tovuqlar",
                        "30 bosh Lohman Brown tovuq, faol tuxum beradi.",
                        LivestockType.OTHER, "Lohman Brown", LivestockGender.FEMALE, 10, "2", 30,
                        "2400000", "UZ-AN", "Asaka tumani", "Asaka markazi, 7-uy",
                        Status.APPROVED, null, 0, true, 32),
                new ListingSpec("+998901200203", "G'ozlar (25 bosh)",
                        "25 bosh yosh g'oz.",
                        LivestockType.OTHER, "Xolmo'g'or", LivestockGender.MIXED, 2, "3", 25,
                        "2000000", "UZ-TK", "Olmazor tumani", "Qorasaroy ko'chasi 4, Toshkent",
                        Status.REJECTED, "E'lon tavsifi yetarli emas.", 0, false, 13),
                new ListingSpec("+998901200201", "Tovuqlar (40 bosh)",
                        "40 bosh mahalliy zot tovuq. Barchasi sog'lom, emlangan.",
                        LivestockType.OTHER, "Mahalliy", LivestockGender.FEMALE, 8, "2", 40,
                        "2800000", "UZ-XO", "Urganch tumani", "Al-Xorazmiy ko'chasi 21, Urganch",
                        Status.APPROVED, null, 1, false, 6),
                new ListingSpec("+998901200209", "Broyler jo'jalari (150 bosh)",
                        "150 bosh 15 kunlik broyler jo'jalari. Ross 308 zoti.",
                        LivestockType.OTHER, "Ross 308", LivestockGender.MIXED, 1, "1", 150,
                        "3750000", "UZ-TO", "Zangiota tumani", "Zangiota markazi, 33-uy",
                        Status.APPROVED, null, 1, false, 5)
        );
    }
}
