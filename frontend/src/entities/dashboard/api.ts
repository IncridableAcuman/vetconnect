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
    return apiGet<AdminDashboardResponse>('/api/v1/admin/dashboard');
  },
};