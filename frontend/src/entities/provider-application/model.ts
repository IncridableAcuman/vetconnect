export type ProviderApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ProviderApplication {
  id: string;
  userId: string;
  status: ProviderApplicationStatus;
  applicationNote: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Non-sensitive applicant context exposed to administrators. */
export interface ApplicantSummary {
  userId: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string | null;
  accountStatus: 'ACTIVE' | 'BLOCKED';
  roles: string[];
}

/** Admin queue row from `GET /api/v1/admin/identity/provider-applications`. */
export interface AdminProviderApplicationSummary extends ProviderApplication {
  applicant: ApplicantSummary;
}

/** Admin detail from `GET /api/v1/admin/identity/provider-applications/{id}`. */
export type AdminProviderApplicationDetail = AdminProviderApplicationSummary;

export interface ProviderApplicationFilters {
  query?: string;
  status?: ProviderApplicationStatus | 'ALL';
}

export type ProviderApplicationSort =
  | 'createdAt,asc'
  | 'createdAt,desc'
  | 'reviewedAt,desc'
  | 'status,asc';

export const DEFAULT_PROVIDER_APPLICATION_SORT: ProviderApplicationSort = 'createdAt,asc';

export const PROVIDER_APPLICATION_STATUS_LABELS: Record<ProviderApplicationStatus, string> = {
  PENDING: 'Kutilmoqda',
  APPROVED: 'Tasdiqlangan',
  REJECTED: 'Rad etilgan',
};

export function applicantName(
  applicant: Pick<ApplicantSummary, 'firstName' | 'lastName'>,
): string {
  return `${applicant.firstName} ${applicant.lastName}`.trim();
}
