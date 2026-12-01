import type {
  AppNotification,
  AuthUser,
  BackendMode,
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
import { localEngine } from './localEngine';

const SYNC_SERVER_KEY = 'hamzaman_sync_server_url_v1';
const REMOTE_TOKEN_KEY = 'hamzaman_remote_session_token_v1';

// In-memory session token for active web/remote session
let sessionToken: string | null = null;

declare global {
  interface Window {
    __HAMZAMAN_ANDROID__?: boolean;
    HamzamanAndroid?: {
      isAndroidApp?: () => boolean;
      showNotification?: (title: string, body: string) => void;
      signInWithGoogle?: () => void;
      signOutGoogle?: () => void;
    };
  }
  interface Window {
    __HAMZAMAN_GOOGLE_RESULT__?: (rawResult: string) => void;
  }
}

export interface NativeGoogleProfile {
  id: string;
  email: string;
  displayName: string;
  photoURL: string;
}

export function signInWithGoogleNative(): Promise<NativeGoogleProfile> {
  return new Promise((resolve, reject) => {
    const bridge = typeof window !== 'undefined' ? window.HamzamanAndroid : undefined;
    if (!isBundledAndroidApp() || !bridge?.signInWithGoogle) {
      reject(new Error('ورود با گوگل فقط در نسخه نصب‌شده اندروید در دسترس است.'));
      return;
    }

    let settled = false;
    let timeoutId = 0;
    const finish = (error?: Error, profile?: NativeGoogleProfile) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      window.__HAMZAMAN_GOOGLE_RESULT__ = undefined;
      if (error) reject(error);
      else if (profile) resolve(profile);
      else reject(new Error('پاسخ معتبری از گوگل دریافت نشد.'));
    };
    timeoutId = window.setTimeout(
      () => finish(new Error('زمان ورود با گوگل به پایان رسید. دوباره تلاش کنید.')),
      120000
    );

    window.__HAMZAMAN_GOOGLE_RESULT__ = (rawResult: string) => {
      try {
        const result = JSON.parse(rawResult) as NativeGoogleProfile & { error?: string };
        if (result.error) {
          finish(new Error(result.error));
          return;
        }
        if (!result.id || !result.email) {
          finish(new Error('اطلاعات حساب گوگل کامل دریافت نشد.'));
          return;
        }
        finish(undefined, result);
      } catch {
        finish(new Error('پاسخ ورود گوگل قابل خواندن نیست.'));
      }
    };

    try {
      bridge.signInWithGoogle();
    } catch {
      finish(new Error('امکان اجرای ورود گوگل در اندروید وجود ندارد.'));
    }
  });
}

export function signOutGoogleNative(): void {
  try {
    window.HamzamanAndroid?.signOutGoogle?.();
  } catch {
    // Native Google sign-out is best-effort; app session is cleared independently.
  }
}

export function isBundledAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hostname === 'appassets.androidplatform.net' ||
    window.location.protocol === 'file:' ||
    Boolean(window.__HAMZAMAN_ANDROID__) ||
    Boolean(window.HamzamanAndroid?.isAndroidApp?.())
  );
}

export function getCustomSyncServerUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(SYNC_SERVER_KEY) || '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setCustomSyncServerUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    if (!cleaned) {
      window.localStorage.removeItem(SYNC_SERVER_KEY);
      window.localStorage.removeItem(REMOTE_TOKEN_KEY);
    } else {
      window.localStorage.setItem(SYNC_SERVER_KEY, cleaned);
    }
  }
  return cleaned;
}

export function getBackendMode(): BackendMode {
  if (getCustomSyncServerUrl()) return 'remote';
  if (isBundledAndroidApp()) return 'local';
  return 'server';
}

export function setSessionToken(token: string | null) {
  sessionToken = token;
  if (typeof window !== 'undefined' && getBackendMode() === 'remote') {
    if (token) {
      window.localStorage.setItem(REMOTE_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(REMOTE_TOKEN_KEY);
    }
  }
}

export function getSessionToken(): string | null {
  if (sessionToken) return sessionToken;
  if (typeof window !== 'undefined' && getBackendMode() === 'remote') {
    const saved = window.localStorage.getItem(REMOTE_TOKEN_KEY);
    if (saved) {
      sessionToken = saved;
      return saved;
    }
  }
  return null;
}

function resolveApiBase(): string {
  const custom = getCustomSyncServerUrl();
  return custom ? custom : '';
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = resolveApiBase();
  const mode = getBackendMode();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'HamzamanApp',
    ...((init.headers as Record<string, string>) || {}),
  };
  const token = getSessionToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${base}${path}`, {
    ...init,
    credentials: mode === 'server' ? 'same-origin' : 'omit',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'خطا در ارتباط با سرور.');
  }
  return data as T;
}

export async function testSyncServerUrl(url: string): Promise<boolean> {
  const cleaned = url.trim().replace(/\/+$/, '');
  const parsed = new URL(cleaned);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('نشانی سرور باید با https:// یا http:// شروع شود.');
  }
  const res = await fetch(`${cleaned}/api/health`, {
    method: 'GET',
    headers: { 'X-Requested-With': 'HamzamanApp' },
  });
  if (!res.ok) {
    throw new Error('سرور هم‌زمان در این نشانی در دسترس نیست.');
  }
  const data = await res.json().catch(() => ({}));
  if (!data?.ok) {
    throw new Error('پاسخ معتبری از سرور هم‌زمان دریافت نشد.');
  }
  return true;
}

export function registerApi(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  if (getBackendMode() === 'local') {
    return localEngine.register(params);
  }
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function loginApi(params: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  if (getBackendMode() === 'local') {
    return localEngine.login(params);
  }
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function googleLoginApi(profile: NativeGoogleProfile): Promise<{ token: string; user: AuthUser }> {
  if (getBackendMode() !== 'local') {
    throw new Error('ورود گوگل در حال حاضر برای حالت مستقل APK فعال است. برای ورود با گوگل روی سرور مشترک، تنظیم احراز هویت سرور نیز لازم است.');
  }
  return localEngine.loginWithGoogle(profile);
}

export function fetchCurrentSession(): Promise<{ token: string | null; user: AuthUser | null }> {
  if (getBackendMode() === 'local') {
    return localEngine.getSession();
  }
  return apiFetch<{ token: string | null; user: AuthUser | null }>('/api/auth/session');
}

export function logoutApi(): Promise<{ ok: boolean }> {
  if (getBackendMode() === 'local') {
    return localEngine.logout();
  }
  return apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export function fetchBootstrap(): Promise<{
  user: AuthUser;
  workgroups: Workgroup[];
  incomingInvites: Invitation[];
  sentInvites: Invitation[];
  notifications: AppNotification[];
}> {
  if (getBackendMode() === 'local') {
    return localEngine.bootstrap();
  }
  return apiFetch('/api/bootstrap');
}

export function fetchWorkgroupState(groupId: string): Promise<{
  members: WorkgroupMember[];
  items: ScheduleItem[];
  onlineUids: string[];
}> {
  if (getBackendMode() === 'local') {
    return localEngine.getWorkgroupState(groupId);
  }
  return apiFetch(`/api/workgroups/${encodeURIComponent(groupId)}/state`);
}

export function updatePreferencesApi(
  reminderDefaultMinutes: number,
  browserNotificationsEnabled: boolean
): Promise<{ user: AuthUser }> {
  if (getBackendMode() === 'local') {
    return localEngine.updatePreferences(reminderDefaultMinutes, browserNotificationsEnabled);
  }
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
  if (getBackendMode() === 'local') {
    return localEngine.createWorkgroup(params);
  }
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
  if (getBackendMode() === 'local') {
    return localEngine.updateWorkgroup(groupId, params);
  }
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
  if (getBackendMode() === 'local') {
    return localEngine.updateMemberRole(groupId, memberUid, role);
  }
  return apiFetch(
    `/api/workgroups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberUid)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }
  );
}

export function removeMemberApi(groupId: string, memberUid: string): Promise<{ ok: boolean }> {
  if (getBackendMode() === 'local') {
    return localEngine.removeMember(groupId, memberUid);
  }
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
  if (getBackendMode() === 'local') {
    return localEngine.sendInvitation(params);
  }
  return apiFetch('/api/invitations', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function acceptInvitationApi(inviteId: string): Promise<{ groupId: string }> {
  if (getBackendMode() === 'local') {
    return localEngine.acceptInvitation(inviteId);
  }
  return apiFetch(`/api/invitations/${encodeURIComponent(inviteId)}/accept`, {
    method: 'POST',
  });
}

export function declineInvitationApi(inviteId: string): Promise<{ ok: boolean }> {
  if (getBackendMode() === 'local') {
    return localEngine.declineInvitation(inviteId);
  }
  return apiFetch(`/api/invitations/${encodeURIComponent(inviteId)}/decline`, {
    method: 'POST',
  });
}

export function cancelInvitationApi(inviteId: string): Promise<{ ok: boolean }> {
  if (getBackendMode() === 'local') {
    return localEngine.cancelInvitation(inviteId);
  }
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
  if (getBackendMode() === 'local') {
    return localEngine.createScheduleItem(groupId, payload);
  }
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
  if (getBackendMode() === 'local') {
    return localEngine.updateScheduleItem(groupId, itemId, payload);
  }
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
  if (getBackendMode() === 'local') {
    return localEngine.decideScheduleItem(groupId, itemId, status, statusNote);
  }
  return apiFetch(
    `/api/workgroups/${encodeURIComponent(groupId)}/items/${encodeURIComponent(itemId)}/decide`,
    {
      method: 'POST',
      body: JSON.stringify({ status, statusNote }),
    }
  );
}

export function deleteScheduleItemApi(groupId: string, itemId: string): Promise<{ ok: boolean }> {
  if (getBackendMode() === 'local') {
    return localEngine.deleteScheduleItem(groupId, itemId);
  }
  return apiFetch(
    `/api/workgroups/${encodeURIComponent(groupId)}/items/${encodeURIComponent(itemId)}`,
    {
      method: 'DELETE',
    }
  );
}

export function markNotificationReadApi(notifId: string): Promise<{ ok: boolean }> {
  if (getBackendMode() === 'local') {
    return localEngine.markNotificationRead(notifId);
  }
  return apiFetch(`/api/notifications/${encodeURIComponent(notifId)}/read`, {
    method: 'PATCH',
  });
}

export function markAllNotificationsReadApi(): Promise<{ ok: boolean }> {
  if (getBackendMode() === 'local') {
    return localEngine.markAllNotificationsRead();
  }
  return apiFetch('/api/notifications/read-all', {
    method: 'POST',
  });
}

export function deleteNotificationApi(notifId: string): Promise<{ ok: boolean }> {
  if (getBackendMode() === 'local') {
    return localEngine.deleteNotification(notifId);
  }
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
  if (getBackendMode() === 'local') {
    return () => {};
  }

  let ws: WebSocket | null = null;
  let closedByClient = false;
  let reconnectTimer: number | null = null;
  let hasConnectedOnce = false;

  const resolveWsUrl = () => {
    const custom = getCustomSyncServerUrl();
    if (custom) {
      const parsed = new URL(custom);
      const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${parsed.host}/ws`;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  };

  const openSocket = () => {
    if (closedByClient) return;
    try {
      ws = new WebSocket(resolveWsUrl());
    } catch {
      return;
    }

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
