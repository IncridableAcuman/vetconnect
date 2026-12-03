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
  users: string;
  veterinarians: string;
  pharmacies: string;
  livestock: string;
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

export interface Messages {
  meta: MetaMessages;
  nav: NavMessages;
  actions: ActionMessages;
  hero: HeroMessages;
  services: ServicesMessages;
  stats: StatsMessages;
  about: AboutMessages;
  footer: FooterMessages;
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
    secondaryCta: 'Qanday ishlaydi?',
    imageAlt: 'Yaylovda o‘tlab yurgan qoramol podasi',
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
    users: 'Foydalanuvchilar',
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
  footer: {
    navLabel: 'Footer navigatsiyasi',
    tagline: 'Yangi imkoniyatlar – chorvachilik uchun',
    copyright: 'Barcha huquqlar himoyalangan.',
    slogan: 'O‘zbekiston, biz bilan yanada rivojlanadi! 🇺🇿',
    telegram: 'Telegram',
    youtube: 'YouTube',
    instagram: 'Instagram',
  },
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
    secondaryCta: 'Как это работает?',
    imageAlt: 'Стадо крупного рогатого скота на пастбище',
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
    users: 'Пользователи',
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
  footer: {
    navLabel: 'Навигация в подвале',
    tagline: 'Новые возможности — для животноводства',
    copyright: 'Все права защищены.',
    slogan: 'Узбекистан — развивается вместе с нами! 🇺🇿',
    telegram: 'Telegram',
    youtube: 'YouTube',
    instagram: 'Instagram',
  },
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
    secondaryCta: 'How does it work?',
    imageAlt: 'Herd of cattle grazing in a pasture',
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
    users: 'Users',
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
  footer: {
    navLabel: 'Footer navigation',
    tagline: 'New opportunities — for livestock farming',
    copyright: 'All rights reserved.',
    slogan: 'Uzbekistan grows stronger with us! 🇺🇿',
    telegram: 'Telegram',
    youtube: 'YouTube',
    instagram: 'Instagram',
  },
};

export const MESSAGES: Record<Language, Messages> = {
  uz,
  ru,
  en,
};
