import type {
  AppNotification,
  AuthConfig,
  AuthUser,
  Invitation,
  MemberRole,
  ScheduleItem,
  ScheduleItemType,
  SchedulePriority,
  ScheduleStatus,
  Workgroup,
  WorkgroupMember,
} from '../types';
import { jalaliKeyToGregorianKey } from '../utils/jalali';

// Token stored strictly in JS memory (never localStorage or sessionStorage)
let sessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const res = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'خطا در ارتباط با سرور.');
  }
  return data as T;
}

export function fetchAuthConfig(): Promise<AuthConfig> {
  return apiFetch<AuthConfig>('/api/auth/config');
}

export function fetchCurrentSession(): Promise<{ token: string | null; user: AuthUser | null }> {
  return apiFetch<{ token: string | null; user: AuthUser | null }>('/api/auth/session');
}

export function logoutApi(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export function fetchGoogleAuthUrl(): Promise<{ url: string; callbackUrl: string }> {
  return apiFetch<{ url: string; callbackUrl: string }>('/api/auth/google/url');
}

export function fetchBootstrap(): Promise<{
  user: AuthUser;
  workgroups: Workgroup[];
  incomingInvites: Invitation[];
  sentInvites: Invitation[];
  notifications: AppNotification[];
}> {
  return apiFetch('/api/bootstrap');
}

export function fetchWorkgroupState(groupId: string): Promise<{
  members: WorkgroupMember[];
  items: ScheduleItem[];
  onlineUids: string[];
}> {
  return apiFetch(`/api/workgroups/${encodeURIComponent(groupId)}/state`);
}

export function updatePreferencesApi(
  reminderDefaultMinutes: number,
  browserNotificationsEnabled: boolean
): Promise<{ user: AuthUser }> {
  return apiFetch('/api/me/preferences', {
    method: 'PATCH',
    body: JSON.stringify({ reminderDefaultMinutes, browserNotificationsEnabled }),
  });
}

export function createWorkgroupApi(params: {
  name: string;
  description: string;
  role: MemberRole;
  workStartHour: number;
  workEndHour: number;
  requireApproval: boolean;
}): Promise<{ workgroup: Workgroup }> {
  return apiFetch('/api/workgroups', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function updateWorkgroupApi(
  groupId: string,
  params: {
    name: string;
    description: string;
    workStartHour: number;
    workEndHour: number;
    requireApproval: boolean;
  }
): Promise<{ workgroup: Workgroup }> {
  return apiFetch(`/api/workgroups/${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    body: JSON.stringify(params),
  });
}

export function updateMemberRoleApi(
  groupId: string,
  memberUid: string,
  role: MemberRole
): Promise<{ ok: boolean }> {
  return apiFetch(
    `/api/workgroups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberUid)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }
  );
}

export function removeMemberApi(groupId: string, memberUid: string): Promise<{ ok: boolean }> {
  return apiFetch(
    `/api/workgroups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberUid)}`,
    {
      method: 'DELETE',
    }
  );
}

export function sendInvitationApi(params: {
  groupId: string;
  inviteeEmail: string;
  role: MemberRole;
}): Promise<{ invitation: Invitation }> {
  return apiFetch('/api/invitations', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function acceptInvitationApi(inviteId: string): Promise<{ groupId: string }> {
  return apiFetch(`/api/invitations/${encodeURIComponent(inviteId)}/accept`, {
    method: 'POST',
  });
}

export function declineInvitationApi(inviteId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/invitations/${encodeURIComponent(inviteId)}/decline`, {
    method: 'POST',
  });
}

export function cancelInvitationApi(inviteId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/invitations/${encodeURIComponent(inviteId)}/cancel`, {
    method: 'POST',
  });
}

export function createScheduleItemApi(
  groupId: string,
  payload: {
    type: ScheduleItemType;
    title: string;
    description: string;
    jalaliDate: string;
    startMinutes: number;
    endMinutes: number;
    location: string;
    priority: SchedulePriority;
    reminderMinutes: number;
    assigneeUid: string;
    assigneeName: string;
  }
): Promise<{ item: ScheduleItem }> {
  return apiFetch(`/api/workgroups/${encodeURIComponent(groupId)}/items`, {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      gregorianDate: jalaliKeyToGregorianKey(payload.jalaliDate),
    }),
  });
}

export function updateScheduleItemApi(
  groupId: string,
  itemId: string,
  payload: {
    title: string;
    description: string;
    jalaliDate: string;
    startMinutes: number;
    endMinutes: number;
    location: string;
    priority: SchedulePriority;
    reminderMinutes: number;
    assigneeUid: string;
    assigneeName: string;
  }
): Promise<{ item: ScheduleItem }> {
  return apiFetch(
    `/api/workgroups/${encodeURIComponent(groupId)}/items/${encodeURIComponent(itemId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        ...payload,
        gregorianDate: jalaliKeyToGregorianKey(payload.jalaliDate),
      }),
    }
  );
}

export function decideScheduleItemApi(
  groupId: string,
  itemId: string,
  status: ScheduleStatus,
  statusNote: string
): Promise<{ item: ScheduleItem }> {
  return apiFetch(
    `/api/workgroups/${encodeURIComponent(groupId)}/items/${encodeURIComponent(itemId)}/decide`,
    {
      method: 'POST',
      body: JSON.stringify({ status, statusNote }),
    }
  );
}

export function deleteScheduleItemApi(groupId: string, itemId: string): Promise<{ ok: boolean }> {
  return apiFetch(
    `/api/workgroups/${encodeURIComponent(groupId)}/items/${encodeURIComponent(itemId)}`,
    {
      method: 'DELETE',
    }
  );
}

export function markNotificationReadApi(notifId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/notifications/${encodeURIComponent(notifId)}/read`, {
    method: 'PATCH',
  });
}

export function markAllNotificationsReadApi(): Promise<{ ok: boolean }> {
  return apiFetch('/api/notifications/read-all', {
    method: 'POST',
  });
}

export function deleteNotificationApi(notifId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/notifications/${encodeURIComponent(notifId)}`, {
    method: 'DELETE',
  });
}

export type RealtimeEvent =
  | { type: 'auth:ok' }
  | { type: 'workgroups:sync' }
  | { type: 'workgroup:updated'; workgroup: Workgroup }
  | { type: 'members:sync'; groupId: string }
  | { type: 'invites:sync' }
  | { type: 'item:created'; groupId: string; item: ScheduleItem }
  | { type: 'item:updated'; groupId: string; item: ScheduleItem }
  | { type: 'item:deleted'; groupId: string; itemId: string }
  | { type: 'notification:created'; notification: AppNotification }
  | { type: 'presence:updated'; groupId: string; onlineUids: string[] };

export function connectRealtimeSocket(
  token: string,
  onEvent: (event: RealtimeEvent) => void,
  onReconnected?: () => void
): () => void {
  let ws: WebSocket | null = null;
  let closedByClient = false;
  let reconnectTimer: number | null = null;
  let hasConnectedOnce = false;

  const openSocket = () => {
    if (closedByClient) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${window.location.host}/ws`);

    ws.onopen = () => {
      ws?.send(JSON.stringify({ type: 'auth', token }));
      if (hasConnectedOnce) {
        onReconnected?.();
      }
      hasConnectedOnce = true;
    };

    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data)) as RealtimeEvent;
        onEvent(parsed);
      } catch {
        // Ignore non-JSON frames
      }
    };

    ws.onclose = () => {
      if (!closedByClient) {
        reconnectTimer = window.setTimeout(openSocket, 2500);
      }
    };
  };

  openSocket();

  return () => {
    closedByClient = true;
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    ws?.close();
  };
}
