export type MemberRole = 'admin' | 'member';

export type ScheduleItemType = 'meeting' | 'event' | 'task';

export type SchedulePriority = 'low' | 'medium' | 'high';

export type ScheduleStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'reschedule_requested'
  | 'completed';

export type NotificationKind =
  | 'meeting_requested'
  | 'meeting_approved'
  | 'meeting_rejected'
  | 'meeting_rescheduled'
  | 'task_assigned'
  | 'task_completed'
  | 'invite_accepted'
  | 'member_removed';

export interface AuthConfig {
  googleConfigured: boolean;
  appUrl: string;
  callbackUrl: string;
}

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  reminderDefaultMinutes: number;
  browserNotificationsEnabled: boolean;
}

export interface Workgroup {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  workStartHour: number;
  workEndHour: number;
  requireApproval: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface WorkgroupMember {
  uid: string;
  groupId: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: MemberRole;
  joinedAt: number;
}

export interface Invitation {
  id: string;
  groupId: string;
  groupName: string;
  inviteeEmail: string;
  role: MemberRole;
  senderUid: string;
  senderName: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  acceptedByUid: string;
  createdAt: number;
  updatedAt: number;
}

export interface ScheduleItem {
  id: string;
  groupId: string;
  type: ScheduleItemType;
  title: string;
  description: string;
  jalaliDate: string; // YYYY-MM-DD (e.g. 1405-09-07)
  gregorianDate: string; // YYYY-MM-DD
  startMinutes: number; // 0..1439
  endMinutes: number; // 1..1440
  location: string;
  priority: SchedulePriority;
  status: ScheduleStatus;
  statusNote: string;
  reminderMinutes: number;
  createdByUid: string;
  createdByName: string;
  createdByRole: MemberRole;
  assigneeUid: string;
  assigneeName: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  senderUid: string;
  senderName: string;
  groupId: string;
  groupName: string;
  itemId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: number;
}

export type AppTab = 'calendar' | 'availability' | 'tasks' | 'analytics' | 'team';

export interface ToastMessage {
  id: string;
  title: string;
  body?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}
