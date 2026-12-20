export type LivestockApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type LivestockType = 'CATTLE' | 'SHEEP' | 'GOAT' | 'HORSE' | 'OTHER';
export type LivestockGender = 'MALE' | 'FEMALE' | 'MIXED';
export type LivestockListingStatus = 'ACTIVE' | 'SOLD' | 'INACTIVE';

/** Public approved + active listing. No owner/moderation/internal data. */
export interface Livestock {
  id: string;
  title: string;
  description: string;
  livestockType: LivestockType;
  breed: string | null;
  gender: LivestockGender;
  ageInMonths: number | null;
  weightKg: number | null;
  quantity: number;
  price: number;
  currency: string;
  regionId: string;
  regionNameUz: string | null;
  districtId: string;
  districtNameUz: string | null;
  address: string | null;
  contactPhone: string;
  listingStatus: LivestockListingStatus;
  photos: LivestockPhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface LivestockPhoto {
  id: string;
  url: string;
  displayOrder: number;
  primary: boolean;
}

/** Aggregated listing stats for the owner dashboard. */
export interface LivestockOwnerStats {
  total: number;
  active: number;
  pending: number;
  sold: number;
  rejected: number;
}

/** Owner-only view incl. moderation. */
export interface LivestockOwner {
  id: string;
  ownerUserId: string;
  title: string;
  description: string;
  livestockType: LivestockType;
  breed: string | null;
  gender: LivestockGender;
  ageInMonths: number | null;
  weightKg: number | null;
  quantity: number;
  price: number;
  currency: string;
  regionId: string;
  districtId: string;
  address: string | null;
  contactPhone: string;
  moderationStatus: LivestockApprovalStatus;
  listingStatus: LivestockListingStatus;
  rejectionReason: string | null;
  photos: LivestockPhoto[];
  createdAt: string;
  updatedAt: string;
}

/** Complete moderation view for ADMIN. */
export interface LivestockModeration extends LivestockOwner {
  reviewedBy: string | null;
  reviewedAt: string | null;
  isOwnerBlocked: boolean;
  deletedAt: string | null;
}

/** Owner-editable content. No moderation/owner/listing-status fields. */
export interface LivestockInput {
  title: string;
  description: string;
  livestockType: LivestockType;
  breed?: string;
  gender: LivestockGender;
  ageInMonths?: number;
  weightKg?: number;
  quantity: number;
  price: number;
  currency: string;
  regionId: string;
  districtId: string;
  address?: string;
  contactPhone: string;
}

export interface LivestockFilters {
  name?: string;
  livestockType?: LivestockType;
  breed?: string;
  gender?: LivestockGender;
  minAgeMonths?: number;
  maxAgeMonths?: number;
  minPrice?: number;
  maxPrice?: number;
  regionId?: string;
  districtId?: string;
}

export const LIVESTOCK_TYPE_LABELS: Record<LivestockType, string> = {
  CATTLE: 'Qoramol', SHEEP: 'Qo\'y', GOAT: 'Echki', HORSE: 'Ot', OTHER: 'Boshqa',
};
export const LIVESTOCK_GENDER_LABELS: Record<LivestockGender, string> = {
  MALE: 'Erkak', FEMALE: 'Urg\'ochi', MIXED: 'Aralash',
};
export const LIVESTOCK_STATUS_LABELS: Record<LivestockListingStatus, string> = {
  ACTIVE: 'Faol', SOLD: 'Sotildi', INACTIVE: 'Nofaol',
};
export const LIVESTOCK_APPROVAL_LABELS: Record<LivestockApprovalStatus, string> = {
  PENDING: 'Kutilmoqda', APPROVED: 'Tasdiqlangan', REJECTED: 'Rad etilgan',
};
export const LIVESTOCK_TYPES: readonly LivestockType[] = ['CATTLE', 'SHEEP', 'GOAT', 'HORSE', 'OTHER'];
export const LIVESTOCK_GENDERS: readonly LivestockGender[] = ['MALE', 'FEMALE', 'MIXED'];
export const LIVESTOCK_LISTING_STATUSES: readonly LivestockListingStatus[] = ['ACTIVE', 'SOLD', 'INACTIVE'];
