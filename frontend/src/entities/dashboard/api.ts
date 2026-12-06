import { apiGet } from '@/shared/api/apiClient';
import type { AdminDashboardResponse } from './model';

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
};