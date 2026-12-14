import { apiGet } from '@/shared/api/apiClient';
import type { AdminAnalyticsResponse, AdminDashboardResponse } from './model';

/**
 * Dashboard API calls.
 */
export const dashboardApi = {
  /**
   * Get admin dashboard statistics.
   */
  getDashboard(): Promise<AdminDashboardResponse> {
    // `apiBaseUrl` already ends with `/api/v1`; paths here are relative to it.
    return apiGet<AdminDashboardResponse>('/admin/dashboard');
  },

  /**
   * Bounded time-series analytics. `from`/`to` are inclusive ISO dates; the
   * backend defaults to the last 30 UTC days and caps the range at 366 days.
   */
  getAnalytics(from?: string, to?: string): Promise<AdminAnalyticsResponse> {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const query = params.toString();
    return apiGet<AdminAnalyticsResponse>(
      `/admin/dashboard/analytics${query ? `?${query}` : ''}`,
    );
  },
};