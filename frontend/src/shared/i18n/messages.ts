import {
  NOTIFICATIONS_MESSAGES,
  type NotificationsMessages,
} from './notificationsMessages';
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
  skipToContent: string;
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
  eyebrow: string;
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
  cta: string;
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
  eyebrow: string;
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

export interface FeaturedLivestockCopy extends FeaturedCopy {
  allListingsCta: string;
}

export interface FeaturedMessages {
  veterinarians: FeaturedCopy;
  pharmacies: FeaturedCopy;
  livestock: FeaturedLivestockCopy;
}

export interface HowItWorksMessages {
  eyebrow: string;
  title: string;
  description: string;
  ownerTitle: string;
  ownerSteps: readonly string[];
  providerTitle: string;
  providerSteps: readonly string[];
  providerCta: string;
}

export interface ContactMessages {
  eyebrow: string;
  title: string;
  description: string;
  unavailableTitle: string;
  unavailableText: string;
  registerCta: string;
  providerCta: string;
}

export interface LandingAboutMessages {
  eyebrow: string;
  title: string;
  paragraphs: readonly string[];
  audienceTitle: string;
  audience: readonly string[];
}

export interface LandingMessages {
  servicesEyebrow: string;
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
  forgotPasswordLink: string;
  forgotPasswordTitle: string;
  forgotPasswordDescription: string;
  forgotPasswordEmailLabel: string;
  forgotPasswordSubmit: string;
  forgotPasswordSending: string;
  forgotPasswordSentTitle: string;
  forgotPasswordSentText: string;
  resetPasswordTitle: string;
  resetPasswordDescription: string;
  resetPasswordNewLabel: string;
  resetPasswordConfirmLabel: string;
  resetPasswordSubmit: string;
  resetPasswordSaving: string;
  resetPasswordSuccessTitle: string;
  resetPasswordSuccessText: string;
  resetPasswordInvalid: string;
  backToLogin: string;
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
  notifications: NotificationsMessages;
}

const uz: Messages = {
  meta: {
    title: 'VetConnect — O‘zbekiston chorvachilik va veterinariya platformasi',
    description:
      'Veterinar, dorixona va chorva e’lonlarini bir joyda toping — VetConnect.',
  },
  nav: {
    ariaLabel: 'Asosiy navigatsiya',
    skipToContent: 'Asosiy kontentga o‘tish',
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
    eyebrow: 'Chorvachilik uchun yagona platforma',
    title: 'VetConnect — chorvachilik uchun',
    accent: 'bitta platforma',
    description: 'Veterinar, dorixona va chorva e’lonlarini bir joyda toping!',
    primaryCta: 'Veterinar topish',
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
    forgotPasswordLink: 'Parolni unutdingizmi?',
    forgotPasswordTitle: 'Parolni tiklash',
    forgotPasswordDescription:
      'Hisobingizga bog‘langan elektron pochta manzilini kiriting. Tiklash havolasi yuboriladi.',
    forgotPasswordEmailLabel: 'Elektron pochta',
    forgotPasswordSubmit: 'Tiklash havolasini yuborish',
    forgotPasswordSending: 'Yuborilmoqda...',
    forgotPasswordSentTitle: 'Xat yuborildi',
    forgotPasswordSentText:
      'Agar bu manzil hisobga bog‘langan bo‘lsa, tiklash havolasi yuboriladi. Havola 30 daqiqa amal qiladi.',
    resetPasswordTitle: 'Yangi parol o‘rnatish',
    resetPasswordDescription: 'Tiklash havolasidagi token bilan yangi parol yarating.',
    resetPasswordNewLabel: 'Yangi parol',
    resetPasswordConfirmLabel: 'Yangi parolni tasdiqlang',
    resetPasswordSubmit: 'Parolni yangilash',
    resetPasswordSaving: 'Saqlanmoqda...',
    resetPasswordSuccessTitle: 'Parol yangilandi',
    resetPasswordSuccessText: 'Yangi parol bilan tizimga kirishingiz mumkin.',
    resetPasswordInvalid:
      'Tiklash havolasi yaroqsiz yoki muddati tugagan. Yangi havola so‘rang.',
    backToLogin: 'Kirish sahifasiga qaytish',
  },
  services: {
    ariaLabel: 'Asosiy xizmatlar',
    veterinarians: {
      title: 'Malakali veterinarlar',
      description:
        'Hududingizdagi veterinar mutaxassislarni toping va ular haqidagi ma’lumotlar bilan tanishing.',
      cta: 'Veterinarlarni ko‘rish',
    },
    pharmacies: {
      title: 'Veterinariya dorixonalari',
      description:
        'Veterinariya dorixonalari va ularning filiallari haqida ma’lumot oling.',
      cta: 'Dorixonalarni ko‘rish',
    },
    livestock: {
      title: 'Chorva savdosi',
      description:
        'Sotuvdagi chorva e’lonlarini ko‘ring yoki o‘z e’loningizni joylashtiring.',
      cta: 'E’lonlarni ko‘rish',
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
    servicesEyebrow: 'BIZNING XIZMATLAR',
    servicesTitle: 'Chorvachilik uchun barcha kerakli xizmatlar bir joyda',
    servicesDescription:
      'Ishonchli veterinarlarni toping, veterinariya dorixonalarini qidiring va chorva e’lonlarini ko‘rib chiqing.',
    about: {
      eyebrow: 'PLATFORMA HAQIDA',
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
        eyebrow: 'ISHONCHLI MUTAXASSISLAR',
        title: 'Malakali veterinarlar bilan tanishing',
        description:
          'Hududingizdagi veterinariya mutaxassislarini toping va ular haqidagi ma’lumotlarni ko‘ring.',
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
        eyebrow: 'VETERINARIYA DORIXONALARI',
        title: 'Kerakli dorixonani oson toping',
        description:
          'Hududingizdagi veterinariya dorixonalari va ularning filiallari bilan tanishing.',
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
        eyebrow: 'BOZORDAGI TAKLIFLAR',
        title: 'Siz uchun eng yaxshi chorva e’lonlari',
        description:
          'Sotuvdagi chorva hayvonlari bilan tanishing va o‘zingizga mos taklifni toping.',
        cta: 'Chorva bozori',
        allListingsCta: 'Barcha e’lonlar',
        emptyTitle: 'Hozircha e’lonlar mavjud emas',
        emptyText:
          'Tasdiqlangan va faol e’lonlar paydo bo‘lishi bilan shu bo‘limda ko‘rsatiladi.',
        emptyCta: 'Chorva e’lonlari',
        errorText: 'Chorva e’lonlarini yuklab bo‘lmadi.',
        retry: 'Qayta urinish',
        loading: 'Chorva e’lonlari yuklanmoqda',
      },
    },
    howItWorks: {
      eyebrow: 'QANDAY ISHLAYDI',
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
      eyebrow: 'ALOQA',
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
  notifications: NOTIFICATIONS_MESSAGES.uz,
};

const ru: Messages = {
  meta: {
    title: 'VetConnect — платформа животноводства и ветеринарии Узбекистана',
    description:
      'Ветеринары, аптеки и объявления о скоте — всё в одном месте. VetConnect.',
  },
  nav: {
    ariaLabel: 'Основная навигация',
    skipToContent: 'Перейти к основному содержимому',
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
    eyebrow: 'Единая платформа для животноводства',
    title: 'VetConnect — единая платформа',
    accent: 'для животноводства',
    description: 'Ветеринары, аптеки и объявления о скоте — всё в одном месте!',
    primaryCta: 'Найти ветеринара',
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
    forgotPasswordLink: 'Забыли пароль?',
    forgotPasswordTitle: 'Восстановление пароля',
    forgotPasswordDescription:
      'Введите электронную почту, привязанную к аккаунту. Мы отправим ссылку для восстановления.',
    forgotPasswordEmailLabel: 'Электронная почта',
    forgotPasswordSubmit: 'Отправить ссылку',
    forgotPasswordSending: 'Отправка...',
    forgotPasswordSentTitle: 'Письмо отправлено',
    forgotPasswordSentText:
      'Если этот адрес привязан к аккаунту, ссылка будет отправлена. Ссылка действует 30 минут.',
    resetPasswordTitle: 'Установка нового пароля',
    resetPasswordDescription: 'Создайте новый пароль с помощью токена из ссылки.',
    resetPasswordNewLabel: 'Новый пароль',
    resetPasswordConfirmLabel: 'Подтвердите новый пароль',
    resetPasswordSubmit: 'Обновить пароль',
    resetPasswordSaving: 'Сохранение...',
    resetPasswordSuccessTitle: 'Пароль обновлён',
    resetPasswordSuccessText: 'Теперь можно войти с новым паролем.',
    resetPasswordInvalid:
      'Ссылка недействительна или истекла. Запросите новую.',
    backToLogin: 'Вернуться ко входу',
  },
  services: {
    ariaLabel: 'Основные услуги',
    veterinarians: {
      title: 'Квалифицированные ветеринары',
      description:
        'Найдите ветеринарных специалистов в вашем районе и ознакомьтесь с информацией о них.',
      cta: 'Смотреть ветеринаров',
    },
    pharmacies: {
      title: 'Ветеринарные аптеки',
      description:
        'Узнайте о ветеринарных аптеках и их филиалах.',
      cta: 'Смотреть аптеки',
    },
    livestock: {
      title: 'Торговля скотом',
      description:
        'Просмотрите объявления о скоте на продажу или разместите своё объявление.',
      cta: 'Смотреть объявления',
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
    servicesEyebrow: 'НАШИ УСЛУГИ',
    servicesTitle: 'Все необходимые услуги для животноводства в одном месте',
    servicesDescription:
      'Найдите надёжных ветеринаров, найдите ветеринарные аптеки и просмотрите объявления о скоте.',
    about: {
      eyebrow: 'О ПЛАТФОРМЕ',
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
        eyebrow: 'НАДЁЖНЫЕ СПЕЦИАЛИСТЫ',
        title: 'Познакомьтесь с квалифицированными ветеринарами',
        description:
          'Найдите ветеринарных специалистов в вашем регионе и ознакомьтесь с информацией о них.',
        cta: 'Все ветеринары',
        emptyTitle: 'Пока нет одобренных ветеринаров',
        emptyText: 'Новые специалисты появятся здесь после одобрения.',
        emptyCta: 'Каталог ветеринаров',
        errorText: 'Не удалось загрузить данные о ветеринарах.',
        retry: 'Повторить',
        loading: 'Загрузка ветеринаров',
      },
      pharmacies: {
        eyebrow: 'ВЕТЕРИНАРНЫЕ АПТЕКИ',
        title: 'Легко найдите нужную аптеку',
        description:
          'Ознакомьтесь с ветеринарными аптеками и их филиалами в вашем регионе.',
        cta: 'Все аптеки',
        emptyTitle: 'Пока нет одобренных аптек',
        emptyText: 'Филиалы появятся здесь после одобрения.',
        emptyCta: 'Каталог аптек',
        errorText: 'Не удалось загрузить данные об аптеках.',
        retry: 'Повторить',
        loading: 'Загрузка аптек',
      },
      livestock: {
        eyebrow: 'ПРЕДЛОЖЕНИЯ НА РЫНКЕ',
        title: 'Лучшие объявления скота для вас',
        description:
          'Ознакомьтесь с животными в продаже и найдите подходящее предложение.',
        cta: 'Рынок скота',
        allListingsCta: 'Все объявления',
        emptyTitle: 'Объявлений пока нет',
        emptyText: 'Одобренные и активные объявления появятся в этом разделе.',
        emptyCta: 'Объявления скота',
        errorText: 'Не удалось загрузить объявления скота.',
        retry: 'Повторить',
        loading: 'Загрузка объявлений скота',
      },
    },
    howItWorks: {
      eyebrow: 'КАК ЭТО РАБОТАЕТ',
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
      eyebrow: 'КОНТАКТЫ',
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
  notifications: NOTIFICATIONS_MESSAGES.ru,
};

const en: Messages = {
  meta: {
    title: 'VetConnect — Uzbekistan livestock and veterinary platform',
    description:
      'Find veterinarians, pharmacies and livestock listings in one place. VetConnect.',
  },
  nav: {
    ariaLabel: 'Main navigation',
    skipToContent: 'Skip to main content',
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
    eyebrow: 'The leading platform for livestock farming',
    title: 'VetConnect — one platform',
    accent: 'for livestock',
    description: 'Find veterinarians, pharmacies and livestock listings in one place!',
    primaryCta: 'Find a veterinarian',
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
    forgotPasswordLink: 'Forgot password?',
    forgotPasswordTitle: 'Reset your password',
    forgotPasswordDescription:
      'Enter the email address linked to your account. We will send a reset link.',
    forgotPasswordEmailLabel: 'Email address',
    forgotPasswordSubmit: 'Send reset link',
    forgotPasswordSending: 'Sending...',
    forgotPasswordSentTitle: 'Email sent',
    forgotPasswordSentText:
      'If that address belongs to an account, a reset link will be sent. The link expires in 30 minutes.',
    resetPasswordTitle: 'Set a new password',
    resetPasswordDescription: 'Choose a new password using the token from your reset link.',
    resetPasswordNewLabel: 'New password',
    resetPasswordConfirmLabel: 'Confirm new password',
    resetPasswordSubmit: 'Update password',
    resetPasswordSaving: 'Saving...',
    resetPasswordSuccessTitle: 'Password updated',
    resetPasswordSuccessText: 'You can now sign in with your new password.',
    resetPasswordInvalid:
      'This reset link is invalid or has expired. Request a new one.',
    backToLogin: 'Back to sign in',
  },
  services: {
    ariaLabel: 'Core services',
    veterinarians: {
      title: 'Qualified veterinarians',
      description:
        'Find veterinary specialists in your area and learn more about them.',
      cta: 'View veterinarians',
    },
    pharmacies: {
      title: 'Veterinary pharmacies',
      description: 'Learn about veterinary pharmacies and their branches.',
      cta: 'View pharmacies',
    },
    livestock: {
      title: 'Livestock trade',
      description:
        'Browse livestock listings for sale or post your own listing.',
      cta: 'View listings',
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
    servicesEyebrow: 'OUR SERVICES',
    servicesTitle: 'All the services you need for livestock in one place',
    servicesDescription:
      'Find trusted veterinarians, search veterinary pharmacies and browse livestock listings.',
    about: {
      eyebrow: 'ABOUT THE PLATFORM',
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
        eyebrow: 'TRUSTED SPECIALISTS',
        title: 'Meet qualified veterinarians',
        description:
          'Find veterinary specialists in your area and learn about them.',
        cta: 'All veterinarians',
        emptyTitle: 'No approved veterinarians yet',
        emptyText: 'New specialists will appear here once they are approved.',
        emptyCta: 'Veterinarian directory',
        errorText: 'Could not load veterinarian data.',
        retry: 'Try again',
        loading: 'Loading veterinarians',
      },
      pharmacies: {
        eyebrow: 'VETERINARY PHARMACIES',
        title: 'Find the pharmacy you need with ease',
        description:
          'Get to know veterinary pharmacies and their branches in your area.',
        cta: 'All pharmacies',
        emptyTitle: 'No approved pharmacies yet',
        emptyText: 'Branches will appear here once they are approved.',
        emptyCta: 'Pharmacy directory',
        errorText: 'Could not load pharmacy data.',
        retry: 'Try again',
        loading: 'Loading pharmacies',
      },
      livestock: {
        eyebrow: 'OFFERS ON THE MARKET',
        title: 'The best livestock listings for you',
        description:
          'Browse the livestock for sale and find the offer that suits you.',
        cta: 'Livestock marketplace',
        allListingsCta: 'All listings',
        emptyTitle: 'No listings available yet',
        emptyText: 'Approved and active listings will appear in this section.',
        emptyCta: 'Livestock listings',
        errorText: 'Could not load livestock listings.',
        retry: 'Try again',
        loading: 'Loading livestock listings',
      },
    },
    howItWorks: {
      eyebrow: 'HOW IT WORKS',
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
      eyebrow: 'CONTACT',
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
  notifications: NOTIFICATIONS_MESSAGES.en,
};

export const MESSAGES: Record<Language, Messages> = {
  uz,
  ru,
  en,
};
