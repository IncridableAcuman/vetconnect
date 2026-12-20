export type PharmacyApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/** Public approved pharmacy branch. No internal moderation data. */
export interface Pharmacy {
  id: string;
  name: string;
  description: string | null;
  phone: string;
  regionId: string;
  regionNameUz: string | null;
  districtId: string;
  districtNameUz: string | null;
  address: string;
  workingHours: string;
}

/** Authenticated owner's own view of one branch, including moderation status. */
export interface PharmacyBranch {
  id: string;
  providerUserId: string;
  name: string;
  description: string | null;
  phone: string;
  regionId: string;
  districtId: string;
  address: string;
  workingHours: string;
  approvalStatus: PharmacyApprovalStatus;
  rejectionReason: string | null;
  active?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Complete moderation view for ADMIN. */
export interface PharmacyModeration extends PharmacyBranch {
  reviewedBy: string | null;
  reviewedAt: string | null;
  deletedAt?: string | null;
  /** Owner-blocked flag (server sends `isOwnerBlocked`; `ownerBlocked` kept for compatibility). */
  isOwnerBlocked?: boolean;
  ownerBlocked?: boolean;
}

export type PharmacyModerationBranch = PharmacyModeration;

/** Owner-editable branch content. Never includes moderation or identity fields. */
export interface PharmacyBranchInput {
  name: string;
  description?: string;
  phone: string;
  regionId: string;
  districtId: string;
  address: string;
  workingHours: string;
}

export interface PharmacyFilters {
  name?: string;
  regionId?: string;
  districtId?: string;
}

export const PHARMACY_APPROVAL_STATUS_LABELS: Record<PharmacyApprovalStatus, string> = {
  PENDING: 'Kutilmoqda',
  APPROVED: 'Tasdiqlangan',
  REJECTED: 'Rad etilgan',
};
