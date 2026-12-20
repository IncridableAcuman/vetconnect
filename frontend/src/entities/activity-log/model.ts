export type ActivityAction =
  | 'APPROVE'
  | 'REJECT'
  | 'BLOCK_USER'
  | 'UNBLOCK_USER'
  | 'ACTIVATE'
  | 'DEACTIVATE'
  | 'SOFT_DELETE'
  | 'RESTORE';

export type ActivityTargetType =
  | 'VETERINARIAN_PROFILE'
  | 'PHARMACY_PROFILE'
  | 'LIVESTOCK_LISTING'
  | 'USER'
  | 'PROVIDER_APPLICATION';

/** Minimal actor label resolved by the backend; never contact details. */
export interface ActivityActor {
  id: string;
  firstName: string;
  lastName: string;
}

export interface ActivityLogEntry {
  id: string;
  actorId: string;
  actor: ActivityActor;
  action: ActivityAction;
  targetType: ActivityTargetType;
  targetId: string;
  metadata: Record<string, string>;
  occurredAt: string;
}

export interface ActivityLogFilters {
  actorId?: string;
  action?: ActivityAction | 'ALL';
  targetType?: ActivityTargetType | 'ALL';
  targetId?: string;
  from?: string;
  to?: string;
}

export type ActivityLogSort =
  | 'createdAt,desc'
  | 'createdAt,asc'
  | 'action,asc'
  | 'targetType,asc';

export const DEFAULT_ACTIVITY_LOG_SORT: ActivityLogSort = 'createdAt,desc';

export const ACTIVITY_ACTION_LABELS: Record<ActivityAction, string> = {
  APPROVE: 'Tasdiqlash',
  REJECT: 'Rad etish',
  BLOCK_USER: 'Bloklash',
  UNBLOCK_USER: 'Blokdan chiqarish',
  ACTIVATE: 'Faollashtirish',
  DEACTIVATE: 'Nofaol qilish',
  SOFT_DELETE: 'O‘chirish',
  RESTORE: 'Tiklash',
};

export const ACTIVITY_TARGET_TYPE_LABELS: Record<ActivityTargetType, string> = {
  VETERINARIAN_PROFILE: 'Veterinar profili',
  PHARMACY_PROFILE: 'Dorixona filiali',
  LIVESTOCK_LISTING: 'Chorva e’loni',
  USER: 'Foydalanuvchi',
  PROVIDER_APPLICATION: 'Provayder arizasi',
};

export const METADATA_LABELS: Record<string, string> = {
  previousStatus: 'Oldingi holat',
  newStatus: 'Yangi holat',
  roles: 'Rollar',
  applicationId: 'Ariza ID',
};

export function actorName(actor: Pick<ActivityActor, 'firstName' | 'lastName'>): string {
  return `${actor.firstName} ${actor.lastName}`.trim() || 'Noma’lum';
}
