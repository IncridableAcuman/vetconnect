import type { Language } from './messages';

/**
 * Copy for the notification bell, dropdown and history page. Type titles map
 * the server notification `type` to the active language; unknown types fall
 * back to the server-provided title.
 */
export interface NotificationsMessages {
  bellLabel: string;
  title: string;
  markAllRead: string;
  markAllReadPending: string;
  loading: string;
  emptyTitle: string;
  emptyText: string;
  errorTitle: string;
  errorText: string;
  retry: string;
  viewAll: string;
  open: string;
  markRead: string;
  unreadLabel: string;
  readLabel: string;
  close: string;
  pageTitle: string;
  pageDescription: string;
  previous: string;
  next: string;
  pageStatus: string;
  typeTitles: Record<string, string>;
}

export const NOTIFICATIONS_MESSAGES: Record<Language, NotificationsMessages> = {
  uz: {
    bellLabel: 'Bildirishnomalar',
    title: 'Bildirishnomalar',
    markAllRead: 'Barchasini o‘qilgan deb belgilash',
    markAllReadPending: 'Belgilanmoqda…',
    loading: 'Bildirishnomalar yuklanmoqda…',
    emptyTitle: 'Bildirishnomalar yo‘q',
    emptyText: 'Yangi bildirishnomalar shu yerda ko‘rinadi.',
    errorTitle: 'Bildirishnomalarni yuklab bo‘lmadi',
    errorText: 'Qayta urinib ko‘ring.',
    retry: 'Qayta urinish',
    viewAll: 'Barcha bildirishnomalar',
    open: 'Ochish',
    markRead: 'O‘qilgan deb belgilash',
    unreadLabel: 'O‘qilmagan',
    readLabel: 'O‘qilgan',
    close: 'Yopish',
    pageTitle: 'Bildirishnomalar tarixi',
    pageDescription: 'Hisobingiz va e’lonlaringiz bo‘yicha barcha bildirishnomalar.',
    previous: 'Oldingi',
    next: 'Keyingi',
    pageStatus: 'Sahifa',
    typeTitles: {
      ACCOUNT_CREATED: 'Hisob yaratildi',
      ROLES_UPDATED: 'Hisob rollari yangilandi',
      ACCOUNT_BLOCKED: 'Hisob bloklandi',
      ACCOUNT_UNBLOCKED: 'Hisob blokdan chiqarildi',
      PASSWORD_CHANGED: 'Parol o‘zgartirildi',
      PASSWORD_RESET: 'Parol tiklandi',
      ADMIN_PASSWORD_RESET: 'Parolni tiklash boshlandi',
      VETERINARY_APPROVED: 'Veterinariya profili tasdiqlandi',
      VETERINARY_REJECTED: 'Veterinariya profili rad etildi',
      VETERINARY_ACTIVATED: 'Veterinariya profili faollashtirildi',
      VETERINARY_DEACTIVATED: 'Veterinariya profili o‘chirildi',
      VETERINARY_DELETED: 'Veterinariya profili olib tashlandi',
      VETERINARY_RESTORED: 'Veterinariya profili tiklandi',
      PHARMACY_APPROVED: 'Dorixona filiali tasdiqlandi',
      PHARMACY_REJECTED: 'Dorixona filiali rad etildi',
      PHARMACY_ACTIVATED: 'Dorixona filiali faollashtirildi',
      PHARMACY_DEACTIVATED: 'Dorixona filiali o‘chirildi',
      PHARMACY_DELETED: 'Dorixona filiali olib tashlandi',
      PHARMACY_RESTORED: 'Dorixona filiali tiklandi',
      LIVESTOCK_APPROVED: 'E’lon tasdiqlandi',
      LIVESTOCK_REJECTED: 'E’lon rad etildi',
    },
  },
  ru: {
    bellLabel: 'Уведомления',
    title: 'Уведомления',
    markAllRead: 'Отметить все как прочитанные',
    markAllReadPending: 'Отмечаем…',
    loading: 'Загрузка уведомлений…',
    emptyTitle: 'Уведомлений нет',
    emptyText: 'Новые уведомления появятся здесь.',
    errorTitle: 'Не удалось загрузить уведомления',
    errorText: 'Попробуйте ещё раз.',
    retry: 'Повторить',
    viewAll: 'Все уведомления',
    open: 'Открыть',
    markRead: 'Отметить как прочитанное',
    unreadLabel: 'Непрочитанное',
    readLabel: 'Прочитанное',
    close: 'Закрыть',
    pageTitle: 'История уведомлений',
    pageDescription: 'Все уведомления по вашему аккаунту и объявлениям.',
    previous: 'Назад',
    next: 'Вперёд',
    pageStatus: 'Страница',
    typeTitles: {
      ACCOUNT_CREATED: 'Аккаунт создан',
      ROLES_UPDATED: 'Роли аккаунта обновлены',
      ACCOUNT_BLOCKED: 'Аккаунт заблокирован',
      ACCOUNT_UNBLOCKED: 'Аккаунт разблокирован',
      PASSWORD_CHANGED: 'Пароль изменён',
      PASSWORD_RESET: 'Пароль восстановлен',
      ADMIN_PASSWORD_RESET: 'Запрошено восстановление пароля',
      VETERINARY_APPROVED: 'Ветеринарный профиль одобрен',
      VETERINARY_REJECTED: 'Ветеринарный профиль отклонён',
      VETERINARY_ACTIVATED: 'Ветеринарный профиль активирован',
      VETERINARY_DEACTIVATED: 'Ветеринарный профиль деактивирован',
      VETERINARY_DELETED: 'Ветеринарный профиль удалён',
      VETERINARY_RESTORED: 'Ветеринарный профиль восстановлен',
      PHARMACY_APPROVED: 'Филиал аптеки одобрен',
      PHARMACY_REJECTED: 'Филиал аптеки отклонён',
      PHARMACY_ACTIVATED: 'Филиал аптеки активирован',
      PHARMACY_DEACTIVATED: 'Филиал аптеки деактивирован',
      PHARMACY_DELETED: 'Филиал аптеки удалён',
      PHARMACY_RESTORED: 'Филиал аптеки восстановлен',
      LIVESTOCK_APPROVED: 'Объявление одобрено',
      LIVESTOCK_REJECTED: 'Объявление отклонено',
    },
  },
  en: {
    bellLabel: 'Notifications',
    title: 'Notifications',
    markAllRead: 'Mark all as read',
    markAllReadPending: 'Marking…',
    loading: 'Loading notifications…',
    emptyTitle: 'No notifications',
    emptyText: 'New notifications will appear here.',
    errorTitle: 'Could not load notifications',
    errorText: 'Try again.',
    retry: 'Try again',
    viewAll: 'All notifications',
    open: 'Open',
    markRead: 'Mark as read',
    unreadLabel: 'Unread',
    readLabel: 'Read',
    close: 'Close',
    pageTitle: 'Notification history',
    pageDescription: 'All notifications about your account and listings.',
    previous: 'Previous',
    next: 'Next',
    pageStatus: 'Page',
    typeTitles: {
      ACCOUNT_CREATED: 'Account created',
      ROLES_UPDATED: 'Account roles updated',
      ACCOUNT_BLOCKED: 'Account blocked',
      ACCOUNT_UNBLOCKED: 'Account unblocked',
      PASSWORD_CHANGED: 'Password changed',
      PASSWORD_RESET: 'Password reset',
      ADMIN_PASSWORD_RESET: 'Password reset requested',
      VETERINARY_APPROVED: 'Veterinary profile approved',
      VETERINARY_REJECTED: 'Veterinary profile rejected',
      VETERINARY_ACTIVATED: 'Veterinary profile activated',
      VETERINARY_DEACTIVATED: 'Veterinary profile deactivated',
      VETERINARY_DELETED: 'Veterinary profile deleted',
      VETERINARY_RESTORED: 'Veterinary profile restored',
      PHARMACY_APPROVED: 'Pharmacy branch approved',
      PHARMACY_REJECTED: 'Pharmacy branch rejected',
      PHARMACY_ACTIVATED: 'Pharmacy branch activated',
      PHARMACY_DEACTIVATED: 'Pharmacy branch deactivated',
      PHARMACY_DELETED: 'Pharmacy branch deleted',
      PHARMACY_RESTORED: 'Pharmacy branch restored',
      LIVESTOCK_APPROVED: 'Listing approved',
      LIVESTOCK_REJECTED: 'Listing rejected',
    },
  },
};
