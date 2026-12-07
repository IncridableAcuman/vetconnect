import { SETTINGS_MESSAGES, type SettingsMessages } from './settingsMessages';

export type Language = 'uz' | 'ru' | 'en';

export interface LanguageOption {
  code: Language;
  label: string;
  short: string;
}

export const LANGUAGES: readonly LanguageOption[] = [
  { code: 'uz', label: "O‘zbekcha", short: 'UZ' },
  { code: 'ru', label: 'Русский', short: 'RU' },
  { code: 'en', label: 'English', short: 'EN' },
] as const;

export const DEFAULT_LANGUAGE: Language = 'uz';

export function isLanguage(value: string | null | undefined): value is Language {
  return value === 'uz' || value === 'ru' || value === 'en';
}

export interface NavMessages {
  ariaLabel: string;
  home: string;
  veterinarians: string;
  pharmacies: string;
  livestock: string;
  about: string;
  contact: string;
  openMenu: string;
  closeMenu: string;
  languageLabel: string;
}

export interface ActionMessages {
  login: string;
  register: string;
  profile: string;
  provider: string;
  admin: string;
}

export interface HeroMessages {
  title: string;
  accent: string;
  description: string;
  primaryCta: string;
  secondaryCta: string;
  imageAlt: string;
}

export interface ServiceCopy {
  title: string;
  description: string;
  alt: string;
  view: string;
}

export interface ServicesMessages {
  ariaLabel: string;
  veterinarians: ServiceCopy;
  pharmacies: ServiceCopy;
  livestock: ServiceCopy;
}

export interface StatsMessages {
  ariaLabel: string;
  title: string;
  description: string;
  veterinarians: string;
  pharmacies: string;
  livestock: string;
}

export interface FeaturedCopy {
  title: string;
  description: string;
  cta: string;
  emptyTitle: string;
  emptyText: string;
  emptyCta: string;
  errorText: string;
  retry: string;
  loading: string;
}

export interface FeaturedMessages {
  veterinarians: FeaturedCopy;
  pharmacies: FeaturedCopy;
  livestock: FeaturedCopy;
}

export interface HowItWorksMessages {
  title: string;
  description: string;
  ownerTitle: string;
  ownerSteps: readonly string[];
  providerTitle: string;
  providerSteps: readonly string[];
  providerCta: string;
}

export interface ContactMessages {
  title: string;
  description: string;
  unavailableTitle: string;
  unavailableText: string;
  registerCta: string;
  providerCta: string;
}

export interface LandingAboutMessages {
  title: string;
  paragraphs: readonly string[];
  audienceTitle: string;
  audience: readonly string[];
}

export interface LandingMessages {
  servicesTitle: string;
  servicesDescription: string;
  about: LandingAboutMessages;
  featured: FeaturedMessages;
  howItWorks: HowItWorksMessages;
  contact: ContactMessages;
}

export interface AboutMessages {
  title: string;
  description: string;
  benefits: readonly string[];
  banner: string;
  imageAlt: string;
}

export interface FooterMessages {
  navLabel: string;
  tagline: string;
  copyright: string;
  slogan: string;
  telegram: string;
  youtube: string;
  instagram: string;
}

export interface MetaMessages {
  title: string;
  description: string;
}

export interface AuthMessages {
  loginTitle: string;
  loginDescription: string;
  registerTitle: string;
  registerDescription: string;
  heroBadge: string;
  heroHeadline: string;
  heroDescription: string;
  serviceVeterinarians: string;
  servicePharmacies: string;
  serviceMarketplace: string;
  securityText: string;
  tabsKirish: string;
  tabsRegister: string;
  phoneLabel: string;
  passwordLabel: string;
  firstNameLabel: string;
  lastNameLabel: string;
  emailLabel: string;
  emailOptionalLabel: string;
  confirmPasswordLabel: string;
  firstNamePlaceholder: string;
  lastNamePlaceholder: string;
  phonePlaceholder: string;
  emailPlaceholder: string;
  passwordPlaceholder: string;
  passwordStrengthLabel: string;
  passwordStrengthWeak: string;
  passwordStrengthMedium: string;
  passwordStrengthGood: string;
  passwordStrengthStrong: string;
  loginButton: string;
  registerButton: string;
  loggingIn: string;
  registering: string;
  noAccount: string;
  hasAccount: string;
}

export interface Messages {
  meta: MetaMessages;
  nav: NavMessages;
  actions: ActionMessages;
  hero: HeroMessages;
  auth: AuthMessages;
  services: ServicesMessages;
  stats: StatsMessages;
  about: AboutMessages;
  landing: LandingMessages;
  footer: FooterMessages;
  settings: SettingsMessages;
}

const uz: Messages = {
  meta: {
    title: 'VetConnect — O‘zbekiston chorvachilik va veterinariya platformasi',
    description:
      'Veterinar, dorixona va chorva e’lonlarini bir joyda toping — VetConnect.',
  },
  nav: {
    ariaLabel: 'Asosiy navigatsiya',
    home: 'Bosh sahifa',
    veterinarians: 'Veterinarlar',
    pharmacies: 'Dorixonalar',
    livestock: 'Chorva e’lonlari',
    about: 'Haqqida',
    contact: 'Bog‘lanish',
    openMenu: 'Menyuni ochish',
    closeMenu: 'Menyuni yopish',
    languageLabel: 'Tilni tanlash',
  },
  actions: {
    login: 'Kirish',
    register: 'Ro‘yxatdan o‘tish',
    profile: 'Profil',
    provider: 'Provayder bo‘lish',
    admin: 'Administrator',
  },
  hero: {
    title: 'VetConnect — chorvachilik uchun',
    accent: 'bitta platforma',
    description: 'Veterinar, dorixona va chorva e’lonlarini bir joyda toping!',
    primaryCta: 'Xizmatlarni ko‘rish',
    secondaryCta: 'Chorva e’lonlarini ko‘rish',
    imageAlt: 'Yaylovda o‘tlab yurgan qoramol podasi',
  },
  auth: {
    loginTitle: 'Xush kelibsiz!',
    loginDescription: 'Hisobingizga kiring va davom eting',
    registerTitle: 'VetConnect bilan birga bo‘ling!',
    registerDescription: 'Ro‘yxatdan o‘ting va platforma imkoniyatlaridan foydalaning.',
    heroBadge: 'VetConnect',
    heroHeadline: 'Chorva hayvonlari uchun ishonchli raqamli hamkor',
    heroDescription: 'Veterinarlar, dorixonalar va chorva e’lonlari bir platformada. Chorva hayvoningiz salomatligi va farovonligi uchun eng yaxshi yechim.',
    serviceVeterinarians: 'Malakali veterinarlar',
    servicePharmacies: 'Sifatli dorixonalar',
    serviceMarketplace: 'Chorva bozori',
    securityText: 'Ma’lumotlaringiz xavfsiz va himoyalangan',
    tabsKirish: 'Kirish',
    tabsRegister: 'Ro‘yxatdan o‘tish',
    phoneLabel: 'Telefon raqami',
    passwordLabel: 'Parol',
    firstNameLabel: 'Ism',
    lastNameLabel: 'Familiya',
    emailLabel: 'Elektron pochta',
    emailOptionalLabel: 'Elektron pochta (ixtiyoriy)',
    confirmPasswordLabel: 'Parolni tasdiqlash',
    firstNamePlaceholder: 'Masalan, Ali',
    lastNamePlaceholder: 'Masalan, Valiyev',
    phonePlaceholder: '+998901234567',
    emailPlaceholder: 'ali@misol.uz',
    passwordPlaceholder: 'Kamida 8 ta belgi kiriting',
    passwordStrengthLabel: 'Parol kuchi',
    passwordStrengthWeak: 'Zaif',
    passwordStrengthMedium: 'O‘rtacha',
    passwordStrengthGood: 'Yaxshi',
    passwordStrengthStrong: 'Kuchli',
    loginButton: 'Kirish',
    registerButton: 'Ro‘yxatdan o‘tish',
    loggingIn: 'Kirilmoqda...',
    registering: 'Ro‘yxatdan o‘tilmoqda...',
    noAccount: 'Hisobingiz yo‘qmi?',
    hasAccount: 'Hisobingiz bormi?',
  },
  services: {
    ariaLabel: 'Asosiy xizmatlar',
    veterinarians: {
      title: 'Veterinarlar',
      description: 'Hududingizdagi tajribali veterinarlarni toping',
      alt: 'Veterinar buzoqni tekshirmoqda',
      view: 'Ko‘rish',
    },
    pharmacies: {
      title: 'Dorixonalar',
      description: 'Veterinariya dorixonalarini topib, bog‘laning',
      alt: 'Veterinariya dorixonasi javonlari',
      view: 'Ko‘rish',
    },
    livestock: {
      title: 'Chorva e’lonlari',
      description: 'Sog‘lom chorva mollarini sotib oling yoki soting',
      alt: 'Yaylovda turgan qoramol',
      view: 'Ko‘rish',
    },
  },
  stats: {
    ariaLabel: 'Platforma statistikasi',
    title: 'Platforma bugungi holati',
    description:
      'Tasdiqlangan va ochiq yozuvlar soni — hech qanday sun’iy ko‘rsatkichsiz.',
    veterinarians: 'Veterinarlar',
    pharmacies: 'Dorixonalar',
    livestock: 'Chorva e’lonlari',
  },
  about: {
    title: 'Nega aynan VetConnect?',
    description:
      'Biz chorvachilik sohasida zamonaviy texnologiyalarni joriy etib, sizga qulay va ishonchli xizmat taqdim etamiz.',
    benefits: [
      'Barcha xizmatlar bir platformada',
      'Tez va qulay qidiruv',
      'Ishonchli ma’lumotlar',
    ],
    banner: 'Birgalikda chorvachilikni rivojlantiramiz!',
    imageAlt: 'Fermer xo‘jaligi tasviri',
  },
  landing: {
    servicesTitle: 'Platforma xizmatlari',
    servicesDescription:
      'VetConnect chorvadorlar, veterinar mutaxassislar va veterinariya dorixonalarini bir joyda bog‘laydi.',
    about: {
      title: 'VetConnect haqida',
      paragraphs: [
        'VetConnect — O‘zbekistondagi chorvadorlar, veterinar mutaxassislar va veterinariya dorixonalarini bir platformada birlashtiruvchi raqamli xizmat. Platforma orqali kerakli mutaxassisni topish, dorixona manzilini aniqlash va chorva e’lonlarini ko‘rib chiqish mumkin.',
        'Chorvachilik bilan shug‘ullanuvchilar uchun asosiy muammo — ishonchli veterinar va dorixonani tez topish hamda chorva mollarini sotish yoki sotib olish uchun qulay joy. VetConnect bu jarayonlarni bitta joyga yig‘adi va har bir e’lon administrator tomonidan tekshirilishini ta’minlaydi.',
        'Veterinarlar va dorixonalar ro‘yxatdan o‘tib provayder arizasini yuboradi, tasdiqlangach o‘z profili yoki filialini yaratadi. Administrator ma’lumotlarni tasdiqlagach, ular barcha foydalanuvchilarga ochiq bo‘ladi.',
      ],
      audienceTitle: 'Kimlar uchun?',
      audience: [
        'Chorvadorlar va fermerlar — veterinar, dorixona va e’lonlarni topish uchun.',
        'Veterinar mutaxassislar — tasdiqlangan profil orqali mijozlarga ko‘rinish uchun.',
        'Veterinariya dorixonalari — filiallarini ochiq katalogda ko‘rsatish uchun.',
      ],
    },
    featured: {
      veterinarians: {
        title: 'Tasdiqlangan veterinar mutaxassislari',
        description:
          'Hududingizdagi administrator tomonidan tasdiqlangan veterinar profillari.',
        cta: 'Barcha veterinarlar',
        emptyTitle: 'Hozircha tasdiqlangan veterinar yo‘q',
        emptyText:
          'Yangi mutaxassislar tasdiqlangach, ular shu bo‘limda paydo bo‘ladi.',
        emptyCta: 'Veterinarlar katalogi',
        errorText: 'Veterinarlar ma’lumotlarini yuklab bo‘lmadi.',
        retry: 'Qayta urinish',
        loading: 'Veterinarlar yuklanmoqda',
      },
      pharmacies: {
        title: 'Veterinariya dorixonalari',
        description:
          'Tasdiqlangan dorixona filiallari — manzil, telefon va ish vaqti bilan.',
        cta: 'Barcha dorixonalar',
        emptyTitle: 'Hozircha tasdiqlangan dorixona yo‘q',
        emptyText:
          'Filiallar tasdiqlangach, ularning manzili va ish vaqti shu yerda ko‘rinadi.',
        emptyCta: 'Dorixonalar katalogi',
        errorText: 'Dorixonalar ma’lumotlarini yuklab bo‘lmadi.',
        retry: 'Qayta urinish',
        loading: 'Dorixonalar yuklanmoqda',
      },
      livestock: {
        title: 'So‘nggi chorva e’lonlari',
        description:
          'Tasdiqlangan va faol chorva e’lonlari: narxi, zoti va hududi bilan.',
        cta: 'Chorva bozori',
        emptyTitle: 'Hozircha faol e’lon yo‘q',
        emptyText:
          'Tasdiqlangan e’lonlar paydo bo‘lishi bilan shu bo‘limda ko‘rsatiladi.',
        emptyCta: 'Chorva e’lonlari',
        errorText: 'Chorva e’lonlarini yuklab bo‘lmadi.',
        retry: 'Qayta urinish',
        loading: 'Chorva e’lonlari yuklanmoqda',
      },
    },
    howItWorks: {
      title: 'VetConnect qanday ishlaydi?',
      description: 'Platformadan foydalanish oddiy va tushunarli.',
      ownerTitle: 'Chorvadorlar uchun',
      ownerSteps: [
        'VetConnect saytini oching va kerakli bo‘limni tanlang.',
        'Hududingizdagi veterinar yoki veterinariya dorixonasini toping.',
        'Chorva e’lonlarini ko‘rib chiqing va sotuvchi bilan bog‘laning.',
        'Ro‘yxatdan o‘tib, chorva e’loningizni joylashtiring — administrator tasdiqlagach e’lon chop etiladi.',
      ],
      providerTitle: 'Veterinar va dorixonalar uchun',
      providerSteps: [
        'Telefon raqamingiz bilan ro‘yxatdan o‘ting.',
        'Provayder uchun ariza yuboring.',
        'Ariza tasdiqlangach veterinar profili yoki dorixona filialini yarating.',
        'Ma’lumotlaringizni administrator ko‘rib chiqishini kuting.',
        'Tasdiqlangandan so‘ng profilingiz barchaga ochiq bo‘ladi.',
      ],
      providerCta: 'Provayder bo‘lish',
    },
    contact: {
      title: 'Bog‘lanish',
      description:
        'VetConnect bo‘yicha savollaringiz bormi? Rasmiy aloqa kanallari tayyorlangach shu yerda e’lon qilinadi.',
      unavailableTitle: 'Aloqa ma’lumotlari hali e’lon qilinmagan',
      unavailableText:
        'Tasdiqlangan telefon raqami, elektron pochta va ijtimoiy tarmoq manzillari hozircha mavjud emas. Ular rasmiy tasdiqlangach, shu bo‘limda paydo bo‘ladi.',
      registerCta: 'Ro‘yxatdan o‘tish',
      providerCta: 'Provayder bo‘lish',
    },
  },
  footer: {
    navLabel: 'Footer navigatsiyasi',
    tagline: 'Yangi imkoniyatlar – chorvachilik uchun',
    copyright: 'Barcha huquqlar himoyalangan.',
    slogan: 'O‘zbekiston, biz bilan yanada rivojlanadi! 🇺🇿',
    telegram: 'Telegram',
    youtube: 'YouTube',
    instagram: 'Instagram',
  },
  settings: SETTINGS_MESSAGES.uz,
};

const ru: Messages = {
  meta: {
    title: 'VetConnect — платформа животноводства и ветеринарии Узбекистана',
    description:
      'Ветеринары, аптеки и объявления о скоте — всё в одном месте. VetConnect.',
  },
  nav: {
    ariaLabel: 'Основная навигация',
    home: 'Главная',
    veterinarians: 'Ветеринары',
    pharmacies: 'Аптеки',
    livestock: 'Объявления скота',
    about: 'О нас',
    contact: 'Контакты',
    openMenu: 'Открыть меню',
    closeMenu: 'Закрыть меню',
    languageLabel: 'Выбор языка',
  },
  actions: {
    login: 'Войти',
    register: 'Регистрация',
    profile: 'Профиль',
    provider: 'Стать провайдером',
    admin: 'Администратор',
  },
  hero: {
    title: 'VetConnect — единая платформа',
    accent: 'для животноводства',
    description: 'Ветеринары, аптеки и объявления о скоте — всё в одном месте!',
    primaryCta: 'Смотреть услуги',
    secondaryCta: 'Смотреть объявления скота',
    imageAlt: 'Стадо крупного рогатого скота на пастбище',
  },
  auth: {
    loginTitle: 'Добро пожаловать!',
    loginDescription: 'Войдите в свой аккаунт, чтобы продолжить',
    registerTitle: 'Присоединяйтесь к VetConnect!',
    registerDescription: 'Зарегистрируйтесь и пользуйтесь возможностями платформы.',
    heroBadge: 'VetConnect',
    heroHeadline: 'Надежный цифровой партнер для вашего скота',
    heroDescription: 'Ветеринары, аптеки и объявления о скоте на одной платформе. Лучшее решение для здоровья и благополучия вашего скота.',
    serviceVeterinarians: 'Квалифицированные ветеринары',
    servicePharmacies: 'Качественные аптеки',
    serviceMarketplace: 'Рынок скота',
    securityText: 'Ваши данные в безопасности и под защитой',
      tabsKirish: 'Вход',
      tabsRegister: 'Регистрация',
      phoneLabel: 'Номер телефона',
    passwordLabel: 'Пароль',
    firstNameLabel: 'Имя',
    lastNameLabel: 'Фамилия',
    emailLabel: 'Электронная почта',
    emailOptionalLabel: 'Электронная почта (необязательно)',
    confirmPasswordLabel: 'Подтвердите пароль',
    firstNamePlaceholder: 'Например, Али',
    lastNamePlaceholder: 'Например, Валиев',
    phonePlaceholder: '+998901234567',
    emailPlaceholder: 'ali@example.uz',
    passwordPlaceholder: 'Минимум 8 символов',
    passwordStrengthLabel: 'Надёжность пароля',
    passwordStrengthWeak: 'Слабый',
    passwordStrengthMedium: 'Средний',
    passwordStrengthGood: 'Хороший',
    passwordStrengthStrong: 'Сильный',
    loginButton: 'Войти',
    registerButton: 'Регистрация',
    loggingIn: 'Вход...',
    registering: 'Регистрация...',
    noAccount: 'Нет аккаунта?',
    hasAccount: 'Уже есть аккаунт?',
  },
  services: {
    ariaLabel: 'Основные услуги',
    veterinarians: {
      title: 'Ветеринары',
      description: 'Найдите опытных ветеринаров в вашем районе',
      alt: 'Ветеринар осматривает телёнка',
      view: 'Смотреть',
    },
    pharmacies: {
      title: 'Аптеки',
      description: 'Найдите ветеринарные аптеки и свяжитесь с ними',
      alt: 'Полки ветеринарной аптеки',
      view: 'Смотреть',
    },
    livestock: {
      title: 'Объявления скота',
      description: 'Покупайте или продавайте здоровый скот',
      alt: 'Крупный рогатый скот на пастбище',
      view: 'Смотреть',
    },
  },
  stats: {
    ariaLabel: 'Статистика платформы',
    title: 'Платформа сегодня',
    description:
      'Количество подтверждённых и открытых записей — без искусственных показателей.',
    veterinarians: 'Ветеринары',
    pharmacies: 'Аптеки',
    livestock: 'Объявления скота',
  },
  about: {
    title: 'Почему именно VetConnect?',
    description:
      'Мы внедряем современные технологии в животноводство, чтобы предоставлять вам удобный и надёжный сервис.',
    benefits: [
      'Все услуги на одной платформе',
      'Быстрый и удобный поиск',
      'Достоверная информация',
    ],
    banner: 'Вместе развиваем животноводство!',
    imageAlt: 'Изображение фермерского хозяйства',
  },
  landing: {
    servicesTitle: 'Услуги платформы',
    servicesDescription:
      'VetConnect объединяет животноводов, ветеринаров и ветеринарные аптеки в одном месте.',
    about: {
      title: 'О VetConnect',
      paragraphs: [
        'VetConnect — цифровая платформа, объединяющая животноводов Узбекистана, ветеринаров и ветеринарные аптеки. Здесь можно найти специалиста, узнать адрес аптеки и просмотреть объявления о скоте.',
        'Главная сложность для животноводов — быстро найти надёжного ветеринара и аптеку, а также удобно продать или купить скот. VetConnect собирает эти процессы в одном месте, а каждое объявление проверяется администратором.',
        'Ветеринары и аптеки регистрируются, отправляют заявку провайдера и после одобрения создают профиль или филиал. После проверки администратором данные становятся публичными.',
      ],
      audienceTitle: 'Для кого?',
      audience: [
        'Животноводы и фермеры — чтобы найти ветеринара, аптеку и объявления.',
        'Ветеринары — чтобы быть видимыми для клиентов через проверенный профиль.',
        'Ветеринарные аптеки — чтобы показать свои филиалы в открытом каталоге.',
      ],
    },
    featured: {
      veterinarians: {
        title: 'Проверенные ветеринары',
        description: 'Профили ветеринаров, одобренные администратором.',
        cta: 'Все ветеринары',
        emptyTitle: 'Пока нет одобренных ветеринаров',
        emptyText: 'Новые специалисты появятся здесь после одобрения.',
        emptyCta: 'Каталог ветеринаров',
        errorText: 'Не удалось загрузить данные о ветеринарах.',
        retry: 'Повторить',
        loading: 'Загрузка ветеринаров',
      },
      pharmacies: {
        title: 'Ветеринарные аптеки',
        description:
          'Одобренные филиалы аптек — с адресом, телефоном и часами работы.',
        cta: 'Все аптеки',
        emptyTitle: 'Пока нет одобренных аптек',
        emptyText: 'Филиалы появятся здесь после одобрения.',
        emptyCta: 'Каталог аптек',
        errorText: 'Не удалось загрузить данные об аптеках.',
        retry: 'Повторить',
        loading: 'Загрузка аптек',
      },
      livestock: {
        title: 'Последние объявления скота',
        description:
          'Одобренные и активные объявления — с ценой, породой и регионом.',
        cta: 'Рынок скота',
        emptyTitle: 'Пока нет активных объявлений',
        emptyText: 'Одобренные объявления появятся здесь.',
        emptyCta: 'Объявления скота',
        errorText: 'Не удалось загрузить объявления скота.',
        retry: 'Повторить',
        loading: 'Загрузка объявлений скота',
      },
    },
    howItWorks: {
      title: 'Как работает VetConnect?',
      description: 'Пользоваться платформой просто и понятно.',
      ownerTitle: 'Для животноводов',
      ownerSteps: [
        'Откройте VetConnect и выберите нужный раздел.',
        'Найдите ветеринара или ветеринарную аптеку рядом с вами.',
        'Просмотрите объявления скота и свяжитесь с продавцом.',
        'Зарегистрируйтесь и разместите объявление — оно публикуется после одобрения администратором.',
      ],
      providerTitle: 'Для ветеринаров и аптек',
      providerSteps: [
        'Зарегистрируйтесь по номеру телефона.',
        'Отправьте заявку провайдера.',
        'После одобрения заявки создайте профиль ветеринара или филиал аптеки.',
        'Дождитесь проверки данных администратором.',
        'После одобрения ваш профиль станет публичным.',
      ],
      providerCta: 'Стать провайдером',
    },
    contact: {
      title: 'Контакты',
      description:
        'Есть вопросы о VetConnect? Официальные каналы связи будут опубликованы здесь.',
      unavailableTitle: 'Контакты пока не опубликованы',
      unavailableText:
        'Подтверждённых номера телефона, электронной почты и адресов в социальных сетях пока нет. Они появятся в этом разделе после официального подтверждения.',
      registerCta: 'Регистрация',
      providerCta: 'Стать провайдером',
    },
  },
  footer: {
    navLabel: 'Навигация в подвале',
    tagline: 'Новые возможности — для животноводства',
    copyright: 'Все права защищены.',
    slogan: 'Узбекистан — развивается вместе с нами! 🇺🇿',
    telegram: 'Telegram',
    youtube: 'YouTube',
    instagram: 'Instagram',
  },
  settings: SETTINGS_MESSAGES.ru,
};

const en: Messages = {
  meta: {
    title: 'VetConnect — Uzbekistan livestock and veterinary platform',
    description:
      'Find veterinarians, pharmacies and livestock listings in one place. VetConnect.',
  },
  nav: {
    ariaLabel: 'Main navigation',
    home: 'Home',
    veterinarians: 'Veterinarians',
    pharmacies: 'Pharmacies',
    livestock: 'Livestock listings',
    about: 'About',
    contact: 'Contact',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    languageLabel: 'Choose language',
  },
  actions: {
    login: 'Log in',
    register: 'Sign up',
    profile: 'Profile',
    provider: 'Become a provider',
    admin: 'Administrator',
  },
  hero: {
    title: 'VetConnect — one platform',
    accent: 'for livestock',
    description: 'Find veterinarians, pharmacies and livestock listings in one place!',
    primaryCta: 'Explore services',
    secondaryCta: 'Browse livestock listings',
    imageAlt: 'Herd of cattle grazing in a pasture',
  },
  auth: {
    loginTitle: 'Welcome back!',
    loginDescription: 'Log in to your account to continue',
    registerTitle: 'Join VetConnect!',
    registerDescription: 'Sign up and start using the platform features.',
    heroBadge: 'VetConnect',
    heroHeadline: 'Reliable digital partner for your livestock',
    heroDescription: 'Veterinarians, pharmacies and livestock listings all in one platform. The best solution for your livestock health and well-being.',
    serviceVeterinarians: 'Qualified veterinarians',
    servicePharmacies: 'Quality pharmacies',
    serviceMarketplace: 'Livestock marketplace',
    securityText: 'Your data is safe and protected',
      tabsKirish: 'Log in',
      tabsRegister: 'Sign up',
      phoneLabel: 'Phone number',
    passwordLabel: 'Password',
    firstNameLabel: 'First name',
    lastNameLabel: 'Last name',
    emailLabel: 'Email address',
    emailOptionalLabel: 'Email address (optional)',
    confirmPasswordLabel: 'Confirm password',
    firstNamePlaceholder: 'e.g. Ali',
    lastNamePlaceholder: 'e.g. Valiyev',
    phonePlaceholder: '+998901234567',
    emailPlaceholder: 'ali@example.com',
    passwordPlaceholder: 'Enter at least 8 characters',
    passwordStrengthLabel: 'Password strength',
    passwordStrengthWeak: 'Weak',
    passwordStrengthMedium: 'Medium',
    passwordStrengthGood: 'Good',
    passwordStrengthStrong: 'Strong',
    loginButton: 'Log in',
    registerButton: 'Sign up',
    loggingIn: 'Logging in...',
    registering: 'Registering...',
    noAccount: 'Don\'t have an account?',
    hasAccount: 'Already have an account?',
  },
  services: {
    ariaLabel: 'Core services',
    veterinarians: {
      title: 'Veterinarians',
      description: 'Find experienced veterinarians near you',
      alt: 'A veterinarian examining a calf',
      view: 'View',
    },
    pharmacies: {
      title: 'Pharmacies',
      description: 'Find veterinary pharmacies and get in touch',
      alt: 'Shelves inside a veterinary pharmacy',
      view: 'View',
    },
    livestock: {
      title: 'Livestock listings',
      description: 'Buy or sell healthy livestock',
      alt: 'Cattle standing in a pasture',
      view: 'View',
    },
  },
  stats: {
    ariaLabel: 'Platform statistics',
    title: 'The platform today',
    description:
      'Counts of approved and public records — no fabricated figures.',
    veterinarians: 'Veterinarians',
    pharmacies: 'Pharmacies',
    livestock: 'Livestock listings',
  },
  about: {
    title: 'Why VetConnect?',
    description:
      'We bring modern technology to livestock farming so you get a convenient and reliable service.',
    benefits: [
      'All services on one platform',
      'Fast and convenient search',
      'Trusted information',
    ],
    banner: 'Let’s grow livestock farming together!',
    imageAlt: 'A farm landscape',
  },
  landing: {
    servicesTitle: 'Platform services',
    servicesDescription:
      'VetConnect connects livestock owners, veterinarians and veterinary pharmacies in one place.',
    about: {
      title: 'About VetConnect',
      paragraphs: [
        'VetConnect is a digital service that brings livestock owners, veterinarians and veterinary pharmacies in Uzbekistan together on one platform. You can find a specialist, look up a pharmacy address and browse livestock listings.',
        'For livestock owners the main challenge is quickly finding a trusted veterinarian and pharmacy, plus a convenient place to buy or sell animals. VetConnect brings these processes together and ensures every listing is reviewed by an administrator.',
        'Veterinarians and pharmacies register, submit a provider application and, once approved, create a profile or branch. After administrator approval their details become publicly visible.',
      ],
      audienceTitle: 'Who is it for?',
      audience: [
        'Livestock owners and farmers — to find veterinarians, pharmacies and listings.',
        'Veterinarians — to be discovered by clients through an approved profile.',
        'Veterinary pharmacies — to show their branches in the public directory.',
      ],
    },
    featured: {
      veterinarians: {
        title: 'Approved veterinarians',
        description:
          'Veterinarian profiles approved by an administrator.',
        cta: 'All veterinarians',
        emptyTitle: 'No approved veterinarians yet',
        emptyText: 'New specialists will appear here once they are approved.',
        emptyCta: 'Veterinarian directory',
        errorText: 'Could not load veterinarian data.',
        retry: 'Try again',
        loading: 'Loading veterinarians',
      },
      pharmacies: {
        title: 'Veterinary pharmacies',
        description:
          'Approved pharmacy branches with address, phone and opening hours.',
        cta: 'All pharmacies',
        emptyTitle: 'No approved pharmacies yet',
        emptyText: 'Branches will appear here once they are approved.',
        emptyCta: 'Pharmacy directory',
        errorText: 'Could not load pharmacy data.',
        retry: 'Try again',
        loading: 'Loading pharmacies',
      },
      livestock: {
        title: 'Latest livestock listings',
        description:
          'Approved and active listings with price, breed and location.',
        cta: 'Livestock marketplace',
        emptyTitle: 'No active listings yet',
        emptyText: 'Approved listings will appear here.',
        emptyCta: 'Livestock listings',
        errorText: 'Could not load livestock listings.',
        retry: 'Try again',
        loading: 'Loading livestock listings',
      },
    },
    howItWorks: {
      title: 'How does VetConnect work?',
      description: 'Using the platform is simple and clear.',
      ownerTitle: 'For livestock owners',
      ownerSteps: [
        'Open VetConnect and choose the section you need.',
        'Find a veterinarian or veterinary pharmacy near you.',
        'Browse livestock listings and contact the seller.',
        'Sign up and publish your listing — it goes live after administrator approval.',
      ],
      providerTitle: 'For veterinarians and pharmacies',
      providerSteps: [
        'Sign up with your phone number.',
        'Submit a provider application.',
        'Once approved, create a veterinary profile or pharmacy branch.',
        'Wait for an administrator to review your details.',
        'After approval your profile becomes publicly visible.',
      ],
      providerCta: 'Become a provider',
    },
    contact: {
      title: 'Contact',
      description:
        'Have questions about VetConnect? Official contact channels will be published here.',
      unavailableTitle: 'Contact details are not published yet',
      unavailableText:
        'A verified phone number, email address and social media accounts are not available yet. They will appear in this section once officially confirmed.',
      registerCta: 'Sign up',
      providerCta: 'Become a provider',
    },
  },
  footer: {
    navLabel: 'Footer navigation',
    tagline: 'New opportunities — for livestock farming',
    copyright: 'All rights reserved.',
    slogan: 'Uzbekistan grows stronger with us! 🇺🇿',
    telegram: 'Telegram',
    youtube: 'YouTube',
    instagram: 'Instagram',
  },
  settings: SETTINGS_MESSAGES.en,
};

export const MESSAGES: Record<Language, Messages> = {
  uz,
  ru,
  en,
};
