export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/** Public approved veterinarian directory profile. No internal moderation data. */
export interface Veterinarian {
  id: string;
  firstName: string;
  lastName: string;
  professionalTitle: string;
  specialization: string;
  experienceYears: number;
  education: string | null;
  description: string | null;
  phone: string;
  regionId: string;
  regionNameUz: string | null;
  districtId: string;
  districtNameUz: string | null;
  address: string;
}

/** Authenticated owner's own profile, including moderation status. */
export interface VeterinaryProfile extends Omit<Veterinarian, 'regionNameUz' | 'districtNameUz'> {
  providerUserId: string;
  approvalStatus: ApprovalStatus;
  rejectionReason: string | null;
  active?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Complete moderation view for ADMIN. */
export interface VeterinaryModerationProfile extends VeterinaryProfile {
  reviewedBy: string | null;
  reviewedAt: string | null;
  ownerBlocked: boolean;
  deletedAt?: string | null;
}

/** Owner-editable profile content. Never includes moderation or identity fields. */
export interface VeterinaryProfileInput {
  firstName: string;
  lastName: string;
  professionalTitle: string;
  specialization: string;
  experienceYears: number;
  education?: string;
  description?: string;
  phone: string;
  regionId: string;
  districtId: string;
  address: string;
}

export interface VeterinarianFilters {
  name?: string;
  specialization?: string;
  regionId?: string;
  districtId?: string;
  minExperience?: number;
}

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  PENDING: 'Kutilmoqda',
  APPROVED: 'Tasdiqlangan',
  REJECTED: 'Rad etilgan',
};

export const SPECIALIZATION_OPTIONS: readonly string[] = [
  'Cattle',
  'Small ruminants',
  'Poultry',
  'Equine',
  'Surgery',
  'Reproduction',
  'General practice',
  'Pets',
];
