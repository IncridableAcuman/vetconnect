import type { Language } from './messages';

interface SettingsCopyRow {
  title: string;
  description: string;
}

interface SettingsTabCopy {
  label: string;
  description: string;
}

/**
 * Copy for the authenticated settings dashboard. Kept next to the existing
 * message catalogue so the page translates through the same `useI18n` context
 * instead of introducing a second translation system.
 */
export interface SettingsMessages {
  breadcrumbHome: string;
  breadcrumbDashboard: string;
  title: string;
  description: string;
  autoSaved: string;
  backToProfile: string;
  navigationLabel: string;
  navigationHint: string;
  comingSoon: string;
  active: string;
  unavailable: string;
  change: string;
  tabs: {
    general: SettingsTabCopy;
    appearance: SettingsTabCopy;
    language: SettingsTabCopy;
    notifications: SettingsTabCopy;
    security: SettingsTabCopy;
  };
  roles: {
    user: string;
    provider: string;
    admin: string;
  };
  statuses: {
    active: string;
    blocked: string;
  };
  general: {
    preferencesTitle: string;
    preferencesDescription: string;
    languageTitle: string;
    languageDescription: string;
    appearanceTitle: string;
    appearanceDescription: string;
    appearanceValue: string;
    notificationsTitle: string;
    notificationsDescription: string;
    notificationsValue: string;
    shortcutsTitle: string;
    shortcutsDescription: string;
    profileLink: string;
    profileLinkHint: string;
    editLink: string;
    editLinkHint: string;
    securityLink: string;
    securityLinkHint: string;
    profileNote: string;
  };
  appearance: {
    optionsTitle: string;
    optionsDescription: string;
    optionsLabel: string;
    lightTitle: string;
    lightDescription: string;
    darkTitle: string;
    darkDescription: string;
    systemTitle: string;
    systemDescription: string;
    noticeTitle: string;
    noticeText: string;
  };
  language: {
    selectorTitle: string;
    selectorDescription: string;
    selectorLabel: string;
    currentLabel: string;
    persistedNote: string;
    coverageNote: string;
    statusChanged: string;
  };
  notifications: {
    title: string;
    description: string;
    unavailableTitle: string;
    unavailableText: string;
    plannedTitle: string;
    planned: readonly SettingsCopyRow[];
    note: string;
  };
  security: {
    accountTitle: string;
    accountDescription: string;
    statusLabel: string;
    roleLabel: string;
    accountNote: string;
    passwordTitle: string;
    passwordDescription: string;
    passwordCurrentLabel: string;
    passwordNewLabel: string;
    passwordConfirmLabel: string;
    passwordSubmit: string;
    passwordSaving: string;
    passwordSuccess: string;
    passwordHint: string;
    sessionTitle: string;
    sessionNote: string;
    logout: string;
  };
}

const uz: SettingsMessages = {
  breadcrumbHome: 'VetConnect',
  breadcrumbDashboard: 'Panel',
  title: 'Sozlamalar',
  description:
    'Platformadan foydalanish tajribangiz va akkaunt sozlamalarini boshqaring.',
  autoSaved: 'O‘zgarishlar avtomatik saqlanadi',
  backToProfile: 'Profilga qaytish',
  navigationLabel: 'Sozlamalar bo‘limlari',
  navigationHint: 'Sozlamalar',
  comingSoon: 'Tez orada',
  active: 'Faol',
  unavailable: 'Mavjud emas',
  change: 'O‘zgartirish',
  tabs: {
    general: {
      label: 'Umumiy sozlamalar',
      description: 'Amaldagi sozlamalar va tezkor havolalar.',
    },
    appearance: {
      label: 'Interfeys',
      description: 'Ko‘rinish va rejim sozlamalari.',
    },
    language: {
      label: 'Til',
      description: 'Interfeys tilini tanlang.',
    },
    notifications: {
      label: 'Bildirishnomalar',
      description: 'Platforma va hisob xabarnomalari.',
    },
    security: {
      label: 'Xavfsizlik',
      description: 'Hisob holati, parol va sessiya.',
    },
  },
  roles: {
    user: 'Foydalanuvchi',
    provider: 'Provayder',
    admin: 'Administrator',
  },
  statuses: {
    active: 'Faol',
    blocked: 'Bloklangan',
  },
  general: {
    preferencesTitle: 'Joriy sozlamalar',
    preferencesDescription: 'Amaldagi parametrlar va ularni o‘zgartirish havolalari',
    languageTitle: 'Interfeys tili',
    languageDescription: 'Sayt va panel matnlari qaysi tilda ko‘rsatiladi',
    appearanceTitle: 'Interfeys rejimi',
    appearanceDescription: 'Ranglar va yoritilish',
    appearanceValue: 'Yorug‘ rejim',
    notificationsTitle: 'Bildirishnomalar',
    notificationsDescription: 'Xabarnoma kanallari va turlari',
    notificationsValue: 'Hozircha mavjud emas',
    shortcutsTitle: 'Tezkor havolalar',
    shortcutsDescription: 'Hisobingiz bilan bog‘liq asosiy sahifalar',
    profileLink: 'Mening profilim',
    profileLinkHint: 'Shaxsiy ma’lumotlar va hisob holati',
    editLink: 'Profilni tahrirlash',
    editLinkHint: 'Ism, familiya va elektron pochta',
    securityLink: 'Akkaunt xavfsizligi',
    securityLinkHint: 'Parol va sessiya boshqaruvi',
    profileNote:
      'Ism, familiya, telefon raqami va elektron pochta /profile/me bo‘limida boshqariladi — bu yerda takrorlanmaydi.',
  },
  appearance: {
    optionsTitle: 'Interfeys rejimi',
    optionsDescription: 'Hozirda qo‘llab-quvvatlanadigan ko‘rinish',
    optionsLabel: 'Mavjud interfeys rejimlari',
    lightTitle: 'Yorug‘ rejim',
    lightDescription: 'VetConnect’ning standart va to‘liq qo‘llab-quvvatlanadigan ko‘rinishi.',
    darkTitle: 'Tungi rejim',
    darkDescription: 'Tayyorlanmoqda: panel komponentlari tungi rejimga hali to‘liq moslashtirilmagan.',
    systemTitle: 'Tizim sozlamasi',
    systemDescription: 'Qurilma mavzusiga avtomatik moslashish hali mavjud emas.',
    noticeTitle: 'Nega faqat yorug‘ rejim?',
    noticeText:
      'Tungi rejim butun ilova bo‘ylab ishonchli ishlashi uchun barcha sahifalar qayta ishlanishi kerak. Tayyor bo‘lmaguncha rejim tanlovi ko‘rsatilmaydi va saqlanmaydi.',
  },
  language: {
    selectorTitle: 'Interfeys tili',
    selectorDescription: 'Tanlangan til darhol qo‘llanadi va brauzeringizda saqlanadi.',
    selectorLabel: 'Tilni tanlang',
    currentLabel: 'Joriy til',
    persistedNote:
      'Tanlov brauzeringizda saqlanadi va keyingi tashrifda avtomatik tiklanadi.',
    coverageNote:
      'Eslatma: panelning barcha bo‘limlari hali to‘liq tarjima qilinmagan. Tarjima qilinmagan matn o‘zbek tilida ko‘rsatilishi mumkin.',
    statusChanged: 'Interfeys tili o‘zgartirildi:',
  },
  notifications: {
    title: 'Xabarnoma kanallari',
    description: 'Xabarnoma turlari va kanallari',
    unavailableTitle: 'Bildirishnoma sozlamalari hozircha mavjud emas',
    unavailableText:
      'Serverda bildirishnoma afzalliklarini saqlash uchun API yo‘q. Shuning uchun bu yerda hech qanday sozlama saqlanmaydi va o‘chirib-yoqiladigan boshqaruvlar ko‘rsatilmaydi.',
    plannedTitle: 'Rejalashtirilgan turlar',
    planned: [
      {
        title: 'Platforma',
        description: 'Platforma yangiliklari va e’lonlar holati.',
      },
      {
        title: 'Hisob',
        description: 'Hisob xavfsizligi va kirish ogohlantirishlari.',
      },
      {
        title: 'Xizmatlar',
        description: 'Xizmatlar, dorixonalar va veterinar javoblari.',
      },
    ],
    note: 'Bu bo‘lim faqat real bildirishnoma tizimi joriy etilgach faollashadi.',
  },
  security: {
    accountTitle: 'Hisob xavfsizligi',
    accountDescription: 'Serverdan olingan joriy hisob holati',
    statusLabel: 'Hisob holati',
    roleLabel: 'Foydalanuvchi roli',
    accountNote: 'Hisob holati va rol faqat administrator tomonidan o‘zgartiriladi.',
    passwordTitle: 'Parolni o‘zgartirish',
    passwordDescription: 'Joriy parolni yangilash',
    passwordCurrentLabel: 'Joriy parol',
    passwordNewLabel: 'Yangi parol',
    passwordConfirmLabel: 'Yangi parolni tasdiqlang',
    passwordSubmit: 'Parolni yangilash',
    passwordSaving: 'Saqlanmoqda...',
    passwordSuccess: 'Parol yangilandi. Boshqa qurilmalardagi sessiyalar yopildi.',
    passwordHint: 'Kamida 8 ta belgi, bitta harf va bitta raqam.',
    sessionTitle: 'Sessiya',
    sessionNote:
      'Bu qurilmadagi sessiyani yopadi va sizni tizimdan chiqaradi. Hisob ma’lumotlaringiz saqlanib qoladi.',
    logout: 'Tizimdan chiqish',
  },
};

const ru: SettingsMessages = {
  breadcrumbHome: 'VetConnect',
  breadcrumbDashboard: 'Панель',
  title: 'Настройки',
  description: 'Управляйте настройками аккаунта и работой с платформой.',
  autoSaved: 'Изменения сохраняются автоматически',
  backToProfile: 'Вернуться в профиль',
  navigationLabel: 'Разделы настроек',
  navigationHint: 'Настройки',
  comingSoon: 'Скоро',
  active: 'Активно',
  unavailable: 'Недоступно',
  change: 'Изменить',
  tabs: {
    general: {
      label: 'Общие настройки',
      description: 'Текущие настройки и быстрые ссылки.',
    },
    appearance: {
      label: 'Интерфейс',
      description: 'Оформление и режим отображения.',
    },
    language: {
      label: 'Язык',
      description: 'Выберите язык интерфейса.',
    },
    notifications: {
      label: 'Уведомления',
      description: 'Уведомления платформы и аккаунта.',
    },
    security: {
      label: 'Безопасность',
      description: 'Статус аккаунта, пароль и сессия.',
    },
  },
  roles: {
    user: 'Пользователь',
    provider: 'Провайдер',
    admin: 'Администратор',
  },
  statuses: {
    active: 'Активен',
    blocked: 'Заблокирован',
  },
  general: {
    preferencesTitle: 'Текущие настройки',
    preferencesDescription: 'Действующие параметры и ссылки для их изменения',
    languageTitle: 'Язык интерфейса',
    languageDescription: 'На каком языке отображаются тексты сайта и панели',
    appearanceTitle: 'Режим интерфейса',
    appearanceDescription: 'Цвета и освещение',
    appearanceValue: 'Светлый режим',
    notificationsTitle: 'Уведомления',
    notificationsDescription: 'Каналы и типы уведомлений',
    notificationsValue: 'Пока недоступно',
    shortcutsTitle: 'Быстрые ссылки',
    shortcutsDescription: 'Основные страницы аккаунта',
    profileLink: 'Мой профиль',
    profileLinkHint: 'Личные данные и статус аккаунта',
    editLink: 'Редактировать профиль',
    editLinkHint: 'Имя, фамилия и электронная почта',
    securityLink: 'Безопасность аккаунта',
    securityLinkHint: 'Пароль и управление сессией',
    profileNote:
      'Имя, фамилия, номер телефона и электронная почта управляются в разделе /profile/me — здесь они не дублируются.',
  },
  appearance: {
    optionsTitle: 'Режим интерфейса',
    optionsDescription: 'Поддерживаемое оформление',
    optionsLabel: 'Доступные режимы интерфейса',
    lightTitle: 'Светлый режим',
    lightDescription: 'Стандартное и полностью поддерживаемое оформление VetConnect.',
    darkTitle: 'Тёмный режим',
    darkDescription: 'Готовится: компоненты панели ещё не полностью адаптированы к тёмному режиму.',
    systemTitle: 'Системная настройка',
    systemDescription: 'Автоматическая адаптация к теме устройства пока недоступна.',
    noticeTitle: 'Почему только светлый режим?',
    noticeText:
      'Чтобы тёмный режим надёжно работал во всём приложении, нужно переработать все страницы. Пока он не готов, выбор режима не отображается и не сохраняется.',
  },
  language: {
    selectorTitle: 'Язык интерфейса',
    selectorDescription: 'Выбранный язык применяется сразу и сохраняется в браузере.',
    selectorLabel: 'Выберите язык',
    currentLabel: 'Текущий язык',
    persistedNote:
      'Выбор сохраняется в браузере и автоматически восстанавливается при следующем визите.',
    coverageNote:
      'Примечание: не все разделы панели переведены полностью. Непереведённый текст может отображаться на узбекском языке.',
    statusChanged: 'Язык интерфейса изменён:',
  },
  notifications: {
    title: 'Каналы уведомлений',
    description: 'Типы и каналы уведомлений',
    unavailableTitle: 'Настройки уведомлений пока недоступны',
    unavailableText:
      'На сервере нет API для сохранения предпочтений уведомлений. Поэтому здесь ничего не сохраняется и переключатели не отображаются.',
    plannedTitle: 'Запланированные типы',
    planned: [
      {
        title: 'Платформа',
        description: 'Новости платформы и статус объявлений.',
      },
      {
        title: 'Аккаунт',
        description: 'Безопасность аккаунта и предупреждения о входе.',
      },
      {
        title: 'Сервисы',
        description: 'Услуги, аптеки и ответы ветеринаров.',
      },
    ],
    note: 'Раздел станет активным только после внедрения реальной системы уведомлений.',
  },
  security: {
    accountTitle: 'Безопасность аккаунта',
    accountDescription: 'Текущий статус аккаунта с сервера',
    statusLabel: 'Статус аккаунта',
    roleLabel: 'Роль пользователя',
    accountNote: 'Статус аккаунта и роль изменяются только администратором.',
    passwordTitle: 'Смена пароля',
    passwordDescription: 'Обновление текущего пароля',
    passwordCurrentLabel: 'Текущий пароль',
    passwordNewLabel: 'Новый пароль',
    passwordConfirmLabel: 'Подтвердите новый пароль',
    passwordSubmit: 'Обновить пароль',
    passwordSaving: 'Сохранение...',
    passwordSuccess: 'Пароль обновлён. Сессии на других устройствах закрыты.',
    passwordHint: 'Минимум 8 символов, одна буква и одна цифра.',
    sessionTitle: 'Сессия',
    sessionNote:
      'Завершает сессию на этом устройстве и выполняет выход. Данные аккаунта сохраняются.',
    logout: 'Выйти из системы',
  },
};

const en: SettingsMessages = {
  breadcrumbHome: 'VetConnect',
  breadcrumbDashboard: 'Dashboard',
  title: 'Settings',
  description: 'Manage your account settings and platform experience.',
  autoSaved: 'Changes are saved automatically',
  backToProfile: 'Back to profile',
  navigationLabel: 'Settings sections',
  navigationHint: 'Settings',
  comingSoon: 'Coming soon',
  active: 'Active',
  unavailable: 'Unavailable',
  change: 'Change',
  tabs: {
    general: {
      label: 'General settings',
      description: 'Current preferences and quick links.',
    },
    appearance: {
      label: 'Appearance',
      description: 'Display and theme preferences.',
    },
    language: {
      label: 'Language',
      description: 'Choose your interface language.',
    },
    notifications: {
      label: 'Notifications',
      description: 'Platform and account notifications.',
    },
    security: {
      label: 'Security',
      description: 'Account status, password and session.',
    },
  },
  roles: {
    user: 'User',
    provider: 'Provider',
    admin: 'Administrator',
  },
  statuses: {
    active: 'Active',
    blocked: 'Blocked',
  },
  general: {
    preferencesTitle: 'Current preferences',
    preferencesDescription: 'Active values and links to change them',
    languageTitle: 'Interface language',
    languageDescription: 'Language used for site and dashboard copy',
    appearanceTitle: 'Interface mode',
    appearanceDescription: 'Colors and lighting',
    appearanceValue: 'Light mode',
    notificationsTitle: 'Notifications',
    notificationsDescription: 'Notification channels and types',
    notificationsValue: 'Not available yet',
    shortcutsTitle: 'Quick links',
    shortcutsDescription: 'Key pages for your account',
    profileLink: 'My profile',
    profileLinkHint: 'Personal details and account status',
    editLink: 'Edit profile',
    editLinkHint: 'First name, last name and email',
    securityLink: 'Account security',
    securityLinkHint: 'Password and session management',
    profileNote:
      'First name, last name, phone number and email are managed on /profile/me — they are not duplicated here.',
  },
  appearance: {
    optionsTitle: 'Interface mode',
    optionsDescription: 'Currently supported appearance',
    optionsLabel: 'Available interface modes',
    lightTitle: 'Light mode',
    lightDescription: 'VetConnect’s standard, fully supported appearance.',
    darkTitle: 'Dark mode',
    darkDescription: 'In progress: dashboard components are not fully adapted to dark mode yet.',
    systemTitle: 'System preference',
    systemDescription: 'Automatic adaptation to the device theme is not available yet.',
    noticeTitle: 'Why light mode only?',
    noticeText:
      'Dark mode needs every page reworked before it can work reliably across the app. Until it is ready, the mode picker is not shown and no preference is stored.',
  },
  language: {
    selectorTitle: 'Interface language',
    selectorDescription: 'The selected language applies immediately and is saved in your browser.',
    selectorLabel: 'Choose a language',
    currentLabel: 'Current language',
    persistedNote:
      'Your choice is stored in this browser and restored automatically on your next visit.',
    coverageNote:
      'Note: not every dashboard section is fully translated yet. Untranslated copy may appear in Uzbek.',
    statusChanged: 'Interface language changed:',
  },
  notifications: {
    title: 'Notification channels',
    description: 'Notification types and channels',
    unavailableTitle: 'Notification settings are not available yet',
    unavailableText:
      'The backend has no API for storing notification preferences. Nothing is saved here and no toggles are shown.',
    plannedTitle: 'Planned types',
    planned: [
      {
        title: 'Platform',
        description: 'Platform news and listing status updates.',
      },
      {
        title: 'Account',
        description: 'Account security and sign-in alerts.',
      },
      {
        title: 'Services',
        description: 'Services, pharmacies and veterinarian replies.',
      },
    ],
    note: 'This section will activate only once a real notification system is in place.',
  },
  security: {
    accountTitle: 'Account security',
    accountDescription: 'Current account status from the server',
    statusLabel: 'Account status',
    roleLabel: 'User role',
    accountNote: 'Account status and role can only be changed by an administrator.',
    passwordTitle: 'Change password',
    passwordDescription: 'Update your current password',
    passwordCurrentLabel: 'Current password',
    passwordNewLabel: 'New password',
    passwordConfirmLabel: 'Confirm new password',
    passwordSubmit: 'Update password',
    passwordSaving: 'Saving...',
    passwordSuccess: 'Password updated. Sessions on other devices were signed out.',
    passwordHint: 'At least 8 characters with one letter and one digit.',
    sessionTitle: 'Session',
    sessionNote:
      'Ends the session on this device and signs you out. Your account data is kept.',
    logout: 'Sign out',
  },
};

export const SETTINGS_MESSAGES: Record<Language, SettingsMessages> = {
  uz,
  ru,
  en,
};
