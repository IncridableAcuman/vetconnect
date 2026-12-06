/**
 * Admin Dashboard API types.
 */

export interface AdminDashboardResponse {
  users: UserStats;
  veterinary: VeterinaryStats;
  pharmacy: PharmacyStats;
  livestock: LivestockStats;
  providerApplications: ProviderApplicationStats;
  recentActivity: RecentActivity;
}

export interface UserStats {
  total: number;
  userRole: number;
  providerRole: number;
  adminRole: number;
  blocked: number;
}

export interface VeterinaryStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

export interface PharmacyStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

export interface LivestockStats {
  total: number;
  pendingModeration: number;
  active: number;
  rejected: number;
}

export interface ProviderApplicationStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

export interface RecentActivity {
  limit: number;
  actions: ModerationActionSummary[];
}

export interface ModerationActionSummary {
  id: string;
  targetType: string;
  targetId: string;
  actionType: string;
  reason: string | null;
  moderatorId: string;
  createdAt: string;
}