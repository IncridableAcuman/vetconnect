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
  /** M06.1: distinct ACTIVE users holding USER or PROVIDER (ADMIN-only and blocked excluded). */
  active: number;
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
  /** M06.1: moderation_status = APPROVED only (not listing status). */
  approved: number;
  /** M06.1: listing_status = SOLD only. */
  sold: number;
  /** Listing status ACTIVE; kept for backward compatibility. */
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

/** Inclusive UTC date range returned by the analytics endpoint. */
export interface DashboardDateRange {
  from: string;
  to: string;
  days: number;
}

/** One day of a time series; days without rows are returned as zero. */
export interface DailySeriesPoint {
  date: string;
  count: number;
}

export interface DashboardActionCount {
  action: string;
  count: number;
}

export interface DashboardActivityAnalytics {
  total: number;
  byAction: DashboardActionCount[];
  series: DailySeriesPoint[];
}

/**
 * Time-series analytics from `GET /admin/dashboard/analytics`. Historical
 * values only: current-state totals remain on `AdminDashboardResponse`.
 */
export interface AdminAnalyticsResponse {
  range: DashboardDateRange;
  userRegistrations: DailySeriesPoint[];
  providerApplications: DailySeriesPoint[];
  livestockListings: DailySeriesPoint[];
  activity: DashboardActivityAnalytics;
}

/** Preset range used by the dashboard filter bar. */
export type DashboardRangePreset = '7d' | '30d' | '90d' | 'custom';

export interface DashboardRangeSelection {
  preset: DashboardRangePreset;
  from: string;
  to: string;
}