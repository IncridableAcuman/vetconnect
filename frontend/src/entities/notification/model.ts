export interface NotificationItem {
  id: number;
  type: string;
  category: string;
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  actionUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationUnreadCount {
  unreadCount: number;
}

export interface NotificationMarkAllResponse {
  updated: number;
}
