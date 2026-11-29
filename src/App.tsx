import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  Clock,
  Loader2,
  LogOut,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type {
  AppNotification,
  AppTab,
  AuthConfig,
  AuthUser,
  Invitation,
  MemberRole,
  ScheduleItem,
  ScheduleItemType,
  SchedulePriority,
  ToastMessage,
  Workgroup,
  WorkgroupMember,
} from './types';
import {
  acceptInvitationApi,
  cancelInvitationApi,
  connectRealtimeSocket,
  createScheduleItemApi,
  createWorkgroupApi,
  decideScheduleItemApi,
  declineInvitationApi,
  deleteNotificationApi,
  deleteScheduleItemApi,
  fetchAuthConfig,
  fetchBootstrap,
  fetchCurrentSession,
  fetchGoogleAuthUrl,
  fetchWorkgroupState,
  getSessionToken,
  logoutApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  removeMemberApi,
  sendInvitationApi,
  setSessionToken,
  updateMemberRoleApi,
  updatePreferencesApi,
  updateScheduleItemApi,
  updateWorkgroupApi,
  type RealtimeEvent,
} from './services/apiService';
import {
  formatJalaliFull,
  getTodayJalaliKey,
  toPersianDigits,
} from './utils/jalali';
import {
  requestBrowserNotificationPermission,
  useNotificationsAndReminders,
} from './hooks/useNotificationsAndReminders';
import { LoginView } from './components/LoginView';
import { OnboardingView } from './components/OnboardingView';
import { CalendarView } from './components/CalendarView';
import { AvailabilityView } from './components/AvailabilityView';
import { TasksView } from './components/TasksView';
import { AnalyticsView } from './components/AnalyticsView';
import { TeamView } from './components/TeamView';
import { ScheduleItemSheet } from './components/ScheduleItemSheet';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'calendar', label: 'تقویم', icon: CalendarDays },
  { id: 'availability', label: 'ساعات خالی', icon: Clock },
  { id: 'tasks', label: 'کارها', icon: CheckSquare },
  { id: 'analytics', label: 'آمار', icon: BarChart3 },
  { id: 'team', label: 'گروه', icon: Users },
];

function sortScheduleItems(list: ScheduleItem[]): ScheduleItem[] {
  return [...list].sort((a, b) => {
    const dateCmp = a.jalaliDate.localeCompare(b.jalaliDate);
    if (dateCmp !== 0) return dateCmp;
    return a.startMinutes - b.startMinutes;
  });
}

function isAllowedOAuthOrigin(origin: string, appUrl?: string): boolean {
  if (origin === window.location.origin) return true;
  if (appUrl) {
    try {
      if (new URL(appUrl).origin === origin) return true;
    } catch {
      // ignore invalid URL
    }
  }
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.run.app')) return true;
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
  } catch {
    return false;
  }
  return false;
}

export default function App() {
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // User preferences
  const [reminderDefaultMinutes, setReminderDefaultMinutes] = useState(15);
  const [browserNotificationsEnabled, setBrowserNotificationsEnabled] = useState(false);

  // Server & Real-Time WebSocket State
  const [workgroups, setWorkgroups] = useState<Workgroup[]>([]);
  const [workgroupsLoaded, setWorkgroupsLoaded] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string>('');
  const [members, setMembers] = useState<WorkgroupMember[]>([]);
  const [onlineUids, setOnlineUids] = useState<string[]>([]);
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<Invitation[]>([]);
  const [sentInvites, setSentInvites] = useState<Invitation[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const activeGroupIdRef = useRef<string>('');
  useEffect(() => {
    activeGroupIdRef.current = activeGroupId;
  }, [activeGroupId]);

  const authConfigRef = useRef<AuthConfig | null>(null);
  useEffect(() => {
    authConfigRef.current = authConfig;
  }, [authConfig]);

  // UI Navigation & Modals
  const [activeTab, setActiveTab] = useState<AppTab>('calendar');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => getTodayJalaliKey());
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [showNotificationsDrawer, setShowNotificationsDrawer] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'item' | 'member';
    id: string;
    label: string;
  } | null>(null);

  // Schedule Item Create/Edit Bottom Sheet
  const [sheetState, setSheetState] = useState<{
    open: boolean;
    editingItem: ScheduleItem | null;
    defaultJalaliDate: string;
    defaultStartMinutes: number;
    defaultEndMinutes: number;
    defaultType: ScheduleItemType;
  }>({
    open: false,
    editingItem: null,
    defaultJalaliDate: getTodayJalaliKey(),
    defaultStartMinutes: 600,
    defaultEndMinutes: 660,
    defaultType: 'meeting',
  });

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const loadBootstrap = useCallback(async (preferredGroupId?: string) => {
    const data = await fetchBootstrap();
    setUser(data.user);
    setReminderDefaultMinutes(data.user.reminderDefaultMinutes);
    setBrowserNotificationsEnabled(data.user.browserNotificationsEnabled);
    setWorkgroups(data.workgroups);
    setIncomingInvites(data.incomingInvites);
    setSentInvites(data.sentInvites);
    setNotifications(data.notifications);
    setWorkgroupsLoaded(true);

    setActiveGroupId((prev) => {
      if (preferredGroupId && data.workgroups.some((g) => g.id === preferredGroupId)) {
        return preferredGroupId;
      }
      if (prev && data.workgroups.some((g) => g.id === prev)) {
        return prev;
      }
      return data.workgroups[0]?.id || '';
    });
  }, []);

  const loadGroupState = useCallback(async (groupId: string) => {
    if (!groupId) {
      setMembers([]);
      setItems([]);
      setOnlineUids([]);
      return;
    }
    const state = await fetchWorkgroupState(groupId);
    if (activeGroupIdRef.current !== groupId) return;
    setMembers(state.members);
    setItems(sortScheduleItems(state.items));
    setOnlineUids(state.onlineUids);
  }, []);

  // Load Google OAuth config and restore HttpOnly session (for Android APK/TWA & PWA)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cfg, session] = await Promise.all([
          fetchAuthConfig().catch(() => null),
          fetchCurrentSession().catch(() => ({ token: null, user: null })),
        ]);
        if (!active) return;
        setAuthConfig(cfg);
        if (session?.token && session?.user) {
          setSessionToken(session.token);
          setUser(session.user);
          try {
            await loadBootstrap();
          } catch {
            setSessionToken(null);
            setUser(null);
          }
        }
      } finally {
        if (active) setAuthReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadBootstrap]);

  // Listen for Google OAuth popup postMessage callback
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (!isAllowedOAuthOrigin(event.origin, authConfigRef.current?.appUrl)) {
        return;
      }
      const data = event.data as
        | { type?: 'GOOGLE_AUTH_SUCCESS'; token?: string; user?: AuthUser }
        | { type?: 'GOOGLE_AUTH_ERROR'; error?: string }
        | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'GOOGLE_AUTH_SUCCESS' && data.token && data.user) {
        setSessionToken(data.token);
        setUser(data.user);
        setAuthError(null);
        setWorkgroupsLoaded(false);
        try {
          await loadBootstrap();
        } catch (err) {
          setAuthError(
            err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات حساب کاربری.'
          );
          setSessionToken(null);
          setUser(null);
        }
      } else if (data.type === 'GOOGLE_AUTH_ERROR') {
        setAuthError(data.error || 'ورود با حساب گوگل انجام نشد.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [loadBootstrap]);

  // Load active workgroup members & items whenever activeGroupId changes
  useEffect(() => {
    if (!user || !activeGroupId) {
      setMembers([]);
      setItems([]);
      setOnlineUids([]);
      return;
    }
    loadGroupState(activeGroupId).catch((err) => {
      pushToast({
        title: 'خطا در دریافت اطلاعات گروه',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    });
  }, [user, activeGroupId, loadGroupState, pushToast]);

  // Connect live WebSocket for instant colleague sync, notifications, and presence
  useEffect(() => {
    const token = getSessionToken();
    if (!user?.uid || !token) return;

    const handleRealtimeEvent = (event: RealtimeEvent) => {
      switch (event.type) {
        case 'workgroups:sync':
        case 'invites:sync': {
          loadBootstrap().catch(() => {});
          break;
        }
        case 'workgroup:updated': {
          setWorkgroups((prev) =>
            prev.map((g) => (g.id === event.workgroup.id ? event.workgroup : g))
          );
          break;
        }
        case 'members:sync': {
          if (event.groupId === activeGroupIdRef.current) {
            loadGroupState(event.groupId).catch(() => {});
          }
          break;
        }
        case 'item:created': {
          if (event.groupId === activeGroupIdRef.current) {
            setItems((prev) => {
              const filtered = prev.filter((i) => i.id !== event.item.id);
              return sortScheduleItems([...filtered, event.item]);
            });
          }
          break;
        }
        case 'item:updated': {
          if (event.groupId === activeGroupIdRef.current) {
            setItems((prev) =>
              sortScheduleItems(prev.map((i) => (i.id === event.item.id ? event.item : i)))
            );
          }
          break;
        }
        case 'item:deleted': {
          if (event.groupId === activeGroupIdRef.current) {
            setItems((prev) => prev.filter((i) => i.id !== event.itemId));
          }
          break;
        }
        case 'notification:created': {
          setNotifications((prev) => {
            if (prev.some((n) => n.id === event.notification.id)) return prev;
            return [event.notification, ...prev].slice(0, 100);
          });
          break;
        }
        case 'presence:updated': {
          if (event.groupId === activeGroupIdRef.current) {
            setOnlineUids(event.onlineUids);
          }
          break;
        }
        default:
          break;
      }
    };

    const disconnect = connectRealtimeSocket(token, handleRealtimeEvent, () => {
      loadBootstrap().catch(() => {});
      if (activeGroupIdRef.current) {
        loadGroupState(activeGroupIdRef.current).catch(() => {});
      }
    });

    return () => disconnect();
  }, [user?.uid, loadBootstrap, loadGroupState]);

  // Real-time Notifications Toast & Pre-Meeting Reminders
  useNotificationsAndReminders({
    notifications,
    items,
    isLoaded: Boolean(user && workgroupsLoaded),
    browserNotificationsEnabled,
    onPushToast: pushToast,
  });

  const activeGroup = useMemo(
    () => workgroups.find((g) => g.id === activeGroupId) || null,
    [workgroups, activeGroupId]
  );

  const currentMember = useMemo(
    () => members.find((m) => m.uid === user?.uid) || null,
    [members, user]
  );

  const currentUserRole: MemberRole = currentMember?.role ?? 'member';
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );
  const pendingApprovalCount = useMemo(
    () => items.filter((i) => i.status === 'pending_approval').length,
    [items]
  );

  // Auth Handlers
  const handleSignIn = async () => {
    setAuthError(null);
    try {
      const { url } = await fetchGoogleAuthUrl();
      const isStandaloneApp =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches ||
        document.referrer.startsWith('android-app://');

      // On Android APK (TWA) or installed PWA, full-page redirect works cleanly via HttpOnly cookie
      if (isStandaloneApp && window.top === window.self) {
        window.location.href = url;
        return;
      }

      const width = 540;
      const height = 680;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open(
        url,
        'hamzaman_google_oauth',
        `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no`
      );
      if (!popup) {
        if (window.top === window.self) {
          window.location.href = url;
          return;
        }
        setAuthError(
          'مرورگر پنجره ورود گوگل را مسدود کرده است. لطفاً اجازه باز شدن پاپ‌آپ (Popup) را فعال کرده و دوباره تلاش کنید.'
        );
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'امکان شروع ورود با گوگل وجود ندارد. لطفاً تنظیمات اتصال گوگل را بررسی کنید.'
      );
    }
  };

  const handleSignOut = () => {
    logoutApi().catch(() => {});
    setSessionToken(null);
    setUser(null);
    setWorkgroups([]);
    setWorkgroupsLoaded(false);
    setActiveGroupId('');
    setMembers([]);
    setOnlineUids([]);
    setItems([]);
    setIncomingInvites([]);
    setSentInvites([]);
    setNotifications([]);
    setShowCreateGroupModal(false);
    setShowNotificationsDrawer(false);
  };

  // Workgroup & Invitation Handlers
  const handleCreateWorkgroup = async (params: {
    name: string;
    description: string;
    role: MemberRole;
    workStartHour: number;
    workEndHour: number;
    requireApproval: boolean;
  }) => {
    const { workgroup } = await createWorkgroupApi(params);
    await loadBootstrap(workgroup.id);
    setShowCreateGroupModal(false);
    setActiveTab('team');
    pushToast({
      title: 'گروه کاری ایجاد شد',
      body: 'اکنون می‌توانید همکاران و افراد مورد نظر را با آدرس جیمیل به گروه دعوت کنید.',
      tone: 'success',
    });
  };

  const handleAcceptInvite = async (invite: Invitation) => {
    try {
      const { groupId } = await acceptInvitationApi(invite.id);
      await loadBootstrap(groupId);
      setShowCreateGroupModal(false);
      setActiveTab('calendar');
      pushToast({
        title: 'اتصال با موفقیت انجام شد',
        body: `شما اکنون عضو گروه «${invite.groupName}» هستید.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'خطا در پذیرش دعوت‌نامه',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleDeclineInvite = async (inviteId: string) => {
    try {
      await declineInvitationApi(inviteId);
      setIncomingInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
      pushToast({ title: 'دعوت‌نامه رد شد', tone: 'info' });
    } catch (err) {
      pushToast({
        title: 'خطا در رد دعوت‌نامه',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleCancelInvite = async (inviteId: string) => {
    try {
      await cancelInvitationApi(inviteId);
      setSentInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
      pushToast({ title: 'دعوت‌نامه لغو شد', tone: 'info' });
    } catch (err) {
      pushToast({
        title: 'خطا در لغو دعوت‌نامه',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleOpenNewItem = (defaults?: {
    jalaliDate?: string;
    startMinutes?: number;
    endMinutes?: number;
    type?: ScheduleItemType;
  }) => {
    setSheetState({
      open: true,
      editingItem: null,
      defaultJalaliDate: defaults?.jalaliDate ?? selectedDateKey,
      defaultStartMinutes: defaults?.startMinutes ?? 600,
      defaultEndMinutes: defaults?.endMinutes ?? 660,
      defaultType: defaults?.type ?? 'meeting',
    });
  };

  const handleEditItem = (item: ScheduleItem) => {
    setSheetState({
      open: true,
      editingItem: item,
      defaultJalaliDate: item.jalaliDate,
      defaultStartMinutes: item.startMinutes,
      defaultEndMinutes: item.endMinutes,
      defaultType: item.type,
    });
  };

  const handleSaveScheduleItem = async (payload: {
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
  }) => {
    if (!activeGroup) return;
    if (sheetState.editingItem) {
      const { item } = await updateScheduleItemApi(activeGroup.id, sheetState.editingItem.id, {
        title: payload.title,
        description: payload.description,
        jalaliDate: payload.jalaliDate,
        startMinutes: payload.startMinutes,
        endMinutes: payload.endMinutes,
        location: payload.location,
        priority: payload.priority,
        reminderMinutes: payload.reminderMinutes,
        assigneeUid: payload.assigneeUid,
        assigneeName: payload.assigneeName,
      });
      setItems((prev) => sortScheduleItems(prev.map((i) => (i.id === item.id ? item : i))));
      pushToast({
        title: 'تغییرات ذخیره شد',
        body: 'اعلان به‌روزرسانی برای اعضای گروه ارسال شد.',
        tone: 'success',
      });
    } else {
      const { item } = await createScheduleItemApi(activeGroup.id, payload);
      setItems((prev) => {
        const filtered = prev.filter((i) => i.id !== item.id);
        return sortScheduleItems([...filtered, item]);
      });
      setSelectedDateKey(payload.jalaliDate);
      pushToast({
        title:
          item.status === 'pending_approval'
            ? 'درخواست تایید برای سرپرست گروه ارسال شد'
            : 'با موفقیت ثبت شد',
        body: 'اعلان زنده برای همکاران متصل ارسال گردید.',
        tone: 'success',
      });
    }
  };

  const handleDecideItem = async (
    item: ScheduleItem,
    decision: 'approved' | 'rejected' | 'reschedule_requested' | 'completed',
    note: string
  ) => {
    if (!activeGroup) return;
    try {
      const { item: updated } = await decideScheduleItemApi(activeGroup.id, item.id, decision, note);
      setItems((prev) => sortScheduleItems(prev.map((i) => (i.id === updated.id ? updated : i))));
      const labels = {
        approved: 'جلسه تایید شد و اعلان به اعضای گروه ارسال گردید.',
        rejected: 'جلسه رد شد و علت آن اعلام گردید.',
        reschedule_requested: 'پیشنهاد تغییر زمان برای گروه ارسال شد.',
        completed: 'برنامه تکمیل شد.',
      };
      pushToast({ title: labels[decision], tone: decision === 'rejected' ? 'warning' : 'success' });
    } catch (err) {
      pushToast({
        title: 'خطا در ثبت وضعیت',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleCompleteTask = async (item: ScheduleItem) => {
    if (!activeGroup) return;
    try {
      const { item: updated } = await decideScheduleItemApi(activeGroup.id, item.id, 'completed', '');
      setItems((prev) => sortScheduleItems(prev.map((i) => (i.id === updated.id ? updated : i))));
      pushToast({ title: 'کار با موفقیت تکمیل شد', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'خطا در تکمیل کار',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleConfirmDeleteAction = async () => {
    if (!confirmDelete || !activeGroup) return;
    try {
      if (confirmDelete.kind === 'item') {
        await deleteScheduleItemApi(activeGroup.id, confirmDelete.id);
        setItems((prev) => prev.filter((i) => i.id !== confirmDelete.id));
        pushToast({ title: 'برنامه حذف شد', tone: 'info' });
      } else {
        await removeMemberApi(activeGroup.id, confirmDelete.id);
        setMembers((prev) => prev.filter((m) => m.uid !== confirmDelete.id));
        pushToast({ title: 'عضو از گروه حذف شد', tone: 'info' });
      }
    } catch (err) {
      pushToast({
        title: 'خطا در عملیات حذف',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    } finally {
      setConfirmDelete(null);
    }
  };

  const handleSendInvite = async (inviteeEmail: string, role: MemberRole) => {
    if (!activeGroup) return;
    const { invitation } = await sendInvitationApi({
      groupId: activeGroup.id,
      inviteeEmail,
      role,
    });
    setSentInvites((prev) => [invitation, ...prev]);
    pushToast({
      title: 'دعوت‌نامه جیمیل ثبت شد',
      body: `به محض ورود ${inviteeEmail} با جیمیل خود، دعوت‌نامه به او نمایش داده می‌شود.`,
      tone: 'success',
    });
  };

  const handleUpdateMemberRole = async (memberUid: string, role: MemberRole) => {
    if (!activeGroup) return;
    try {
      await updateMemberRoleApi(activeGroup.id, memberUid, role);
      setMembers((prev) => prev.map((m) => (m.uid === memberUid ? { ...m, role } : m)));
      pushToast({ title: 'نقش عضو به‌روزرسانی شد', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'خطا در تغییر نقش',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleUpdateGroupSettings = async (params: {
    name: string;
    description: string;
    workStartHour: number;
    workEndHour: number;
    requireApproval: boolean;
  }) => {
    if (!activeGroup) return;
    try {
      const { workgroup } = await updateWorkgroupApi(activeGroup.id, params);
      setWorkgroups((prev) => prev.map((g) => (g.id === workgroup.id ? workgroup : g)));
      pushToast({ title: 'تنظیمات گروه ذخیره شد', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'خطا در ذخیره تنظیمات',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleUpdateNotificationPrefs = async (
    reminderMins: number,
    enableBrowserNotif: boolean
  ) => {
    if (!user) return;
    let finalEnabled = enableBrowserNotif;
    if (enableBrowserNotif) {
      const granted = await requestBrowserNotificationPermission();
      if (!granted) {
        finalEnabled = false;
        pushToast({
          title: 'دسترسی اعلان مرورگر تایید نشد',
          body: 'می‌توانید از تنظیمات مرورگر یا گوشی اجازه ارسال اعلان را فعال کنید.',
          tone: 'warning',
        });
      }
    }
    setReminderDefaultMinutes(reminderMins);
    setBrowserNotificationsEnabled(finalEnabled);
    try {
      await updatePreferencesApi(reminderMins, finalEnabled);
      if (finalEnabled && enableBrowserNotif) {
        pushToast({ title: 'اعلان سیستمی روی گوشی فعال شد', tone: 'success' });
      }
    } catch (err) {
      pushToast({
        title: 'خطا در ذخیره تنظیمات اعلان',
        body: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleMarkNotifRead = async (notifId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, isRead: true } : n))
    );
    markNotificationReadApi(notifId).catch(() => {});
  };

  const handleMarkAllNotifsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    markAllNotificationsReadApi().catch(() => {});
  };

  const handleDeleteNotif = async (notifId: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== notifId));
    deleteNotificationApi(notifId).catch(() => {});
  };

  const handleOpenNotificationItem = (notif: AppNotification) => {
    if (notif.groupId && workgroups.some((g) => g.id === notif.groupId)) {
      setActiveGroupId(notif.groupId);
    }
    if (notif.itemId) {
      const target = items.find((i) => i.id === notif.itemId);
      if (target) {
        setSelectedDateKey(target.jalaliDate);
        setActiveTab(target.type === 'task' ? 'tasks' : 'calendar');
      } else {
        setActiveTab('calendar');
      }
    } else if (notif.kind === 'invite_accepted') {
      setActiveTab('team');
    }
    setShowNotificationsDrawer(false);
  };

  // Loading state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-3" dir="rtl">
        <Loader2 className="h-8 w-8 animate-spin text-[#1E3A5F]" />
        <p className="text-sm font-semibold text-slate-600">در حال آماده‌سازی هم‌زمان...</p>
      </div>
    );
  }

  // Unauthenticated -> Login View
  if (!user) {
    return (
      <>
        <LoginView authConfig={authConfig} onSignIn={handleSignIn} errorMessage={authError} />
        <OfflineIndicator />
      </>
    );
  }

  // Loading workgroups
  if (!workgroupsLoaded) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-3" dir="rtl">
        <Loader2 className="h-8 w-8 animate-spin text-[#0D9488]" />
        <p className="text-sm font-semibold text-slate-600">در حال بارگذاری گروه‌های کاری...</p>
      </div>
    );
  }

  // No workgroups yet OR user clicked "New Workgroup"
  if (workgroups.length === 0 || showCreateGroupModal || !activeGroup) {
    return (
      <>
        <OnboardingView
          user={user}
          incomingInvites={incomingInvites}
          onCreateWorkgroup={handleCreateWorkgroup}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={handleDeclineInvite}
          onSignOut={handleSignOut}
          onCancel={workgroups.length > 0 ? () => setShowCreateGroupModal(false) : undefined}
        />
        <OfflineIndicator />
      </>
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab)!;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col lg:flex-row" dir="rtl">
      {/* Desktop RTL Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-68 lg:fixed lg:inset-y-0 lg:right-0 bg-white border-l border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/hamzaman_brand_emblem_1795937813755.jpg"
              alt="هم‌زمان"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-xl object-cover"
            />
            <span className="text-lg font-extrabold text-[#1E3A5F] whitespace-nowrap">
              هم‌زمان
            </span>
          </div>

          {/* Workgroup Switcher */}
          <div className="mt-4">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              گروه فعال
            </label>
            <select
              value={activeGroup.id}
              onChange={(e) => setActiveGroupId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0F172A] cursor-pointer"
            >
              {workgroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>
                نقش:{' '}
                <strong className="text-[#0F766E]">
                  {currentUserRole === 'admin' ? 'سرپرست گروه' : 'همکار و عضو'}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums text-emerald-700 font-semibold">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {toPersianDigits(Math.max(1, onlineUids.length))} آنلاین
              </span>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const showBadge =
              (item.id === 'calendar' && pendingApprovalCount > 0) ||
              (item.id === 'team' && incomingInvites.length > 0);
            const badgeNum =
              item.id === 'calendar' ? pendingApprovalCount : incomingInvites.length;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </span>
                {showBadge && (
                  <span
                    className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                      active ? 'bg-teal-400/20 text-teal-200' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {toPersianDigits(badgeNum)}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-3">
            <button
              type="button"
              onClick={() => handleOpenNewItem({ type: activeTab === 'tasks' ? 'task' : 'meeting' })}
              className="w-full min-h-[46px] rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>ثبت جلسه یا کار جدید</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          <PWAInstallButton />
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'کاربر'}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-[#1E3A5F] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {(user.displayName || 'ک').charAt(0)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] truncate">
                  {user.displayName || 'کاربر هم‌زمان'}
                </p>
                <p className="text-[10px] text-slate-500 truncate" dir="ltr">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
              aria-label="خروج از حساب"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col lg:pr-68 min-h-screen">
        {/* Compact Sticky Top App Bar (Mobile <= 56px + Desktop Header) */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Mobile Workgroup Switcher / Desktop Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/src/assets/images/hamzaman_brand_emblem_1795937813755.jpg"
              alt="هم‌زمان"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover lg:hidden shrink-0"
            />
            <div className="lg:hidden min-w-0">
              <select
                value={activeGroup.id}
                onChange={(e) => setActiveGroupId(e.target.value)}
                aria-label="انتخاب گروه"
                className="bg-transparent text-sm font-extrabold text-[#1E3A5F] focus:outline-none max-w-[165px] truncate cursor-pointer"
              >
                {workgroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <h1 className="text-base font-extrabold text-[#0F172A] whitespace-nowrap">
                {activeNavMeta.label}
              </h1>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                {formatJalaliFull(getTodayJalaliKey())}
              </span>
            </div>
          </div>

          {/* Right/End Controls: PWA Install (mobile compact) + Live Notifications Bell + Sign Out (mobile) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={() => setShowNotificationsDrawer(true)}
              className="relative min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-[#1E3A5F] transition-colors cursor-pointer"
              aria-label="مرکز اعلان‌ها"
            >
              <Bell className="h-4.5 w-4.5" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[19px] h-[19px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {toPersianDigits(unreadNotifCount > 9 ? '9+' : unreadNotifCount)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 bg-white hover:bg-red-50 flex items-center justify-center text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
              aria-label="خروج"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Area */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 lg:pb-10">
          {activeTab === 'calendar' && (
            <CalendarView
              selectedDateKey={selectedDateKey}
              onSelectDateKey={setSelectedDateKey}
              items={items}
              currentUserUid={user.uid}
              currentUserRole={currentUserRole}
              requireApproval={activeGroup.requireApproval}
              onOpenNewItem={(d) => handleOpenNewItem(d)}
              onEditItem={handleEditItem}
              onDeleteItem={(item) =>
                setConfirmDelete({ kind: 'item', id: item.id, label: item.title })
              }
              onCompleteTask={handleCompleteTask}
              onDecideItem={handleDecideItem}
            />
          )}

          {activeTab === 'availability' && (
            <AvailabilityView
              group={activeGroup}
              selectedDateKey={selectedDateKey}
              onSelectDateKey={setSelectedDateKey}
              items={items}
              onBookSlot={(jDate, startMin, endMin) =>
                handleOpenNewItem({
                  jalaliDate: jDate,
                  startMinutes: startMin,
                  endMinutes: endMin,
                  type: 'meeting',
                })
              }
              onSelectItem={handleEditItem}
            />
          )}

          {activeTab === 'tasks' && (
            <TasksView
              items={items}
              currentUserUid={user.uid}
              currentUserRole={currentUserRole}
              onOpenNewTask={() => handleOpenNewItem({ type: 'task' })}
              onCompleteTask={handleCompleteTask}
              onEditItem={handleEditItem}
              onDeleteItem={(item) =>
                setConfirmDelete({ kind: 'item', id: item.id, label: item.title })
              }
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              items={items}
              members={members}
              selectedDateKey={selectedDateKey}
            />
          )}

          {activeTab === 'team' && (
            <TeamView
              key={activeGroup.id}
              group={activeGroup}
              members={members}
              onlineUids={onlineUids}
              sentInvites={sentInvites}
              incomingInvites={incomingInvites}
              currentUserUid={user.uid}
              currentUserRole={currentUserRole}
              browserNotificationsEnabled={browserNotificationsEnabled}
              reminderDefaultMinutes={reminderDefaultMinutes}
              onSendInvite={handleSendInvite}
              onCancelInvite={handleCancelInvite}
              onAcceptInvite={handleAcceptInvite}
              onDeclineInvite={handleDeclineInvite}
              onUpdateMemberRole={handleUpdateMemberRole}
              onRemoveMember={async (uid) => {
                const target = members.find((m) => m.uid === uid);
                setConfirmDelete({
                  kind: 'member',
                  id: uid,
                  label: target?.displayName || 'عضو گروه',
                });
              }}
              onUpdateGroupSettings={handleUpdateGroupSettings}
              onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
              onOpenCreateNewGroup={() => setShowCreateGroupModal(true)}
            />
          )}
        </main>
      </div>

      {/* Mobile Floating Action Button in Ergonomic Thumb Zone */}
      {(activeTab === 'calendar' || activeTab === 'availability' || activeTab === 'tasks') && (
        <button
          type="button"
          onClick={() => handleOpenNewItem({ type: activeTab === 'tasks' ? 'task' : 'meeting' })}
          className="lg:hidden fixed bottom-20 left-4 z-30 h-14 w-14 rounded-2xl bg-[#0D9488] hover:bg-[#0F766E] active:scale-95 text-white shadow-lg shadow-[#0D9488]/30 flex items-center justify-center transition-transform cursor-pointer"
          aria-label="ثبت جلسه یا کار جدید"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}

      {/* Mobile Android Bottom Navigation Bar */}
      <nav
        aria-label="ناوبری اصلی"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const hasAlert =
              (item.id === 'calendar' && pendingApprovalCount > 0) ||
              (item.id === 'team' && incomingInvites.length > 0);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative h-full flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#1E3A5F]' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition-colors ${
                    active ? 'bg-[#1E3A5F]/10 text-[#1E3A5F]' : ''
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-bold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
                {hasAlert && (
                  <span className="absolute top-2 left-1/2 -translate-x-4 h-2 w-2 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Schedule Create / Edit Bottom Sheet */}
      {sheetState.open && (
        <ScheduleItemSheet
          key={sheetState.editingItem?.id || 'new'}
          isOpen={sheetState.open}
          editingItem={sheetState.editingItem}
          defaultJalaliDate={sheetState.defaultJalaliDate}
          defaultStartMinutes={sheetState.defaultStartMinutes}
          defaultEndMinutes={sheetState.defaultEndMinutes}
          defaultType={sheetState.defaultType}
          defaultReminderMinutes={reminderDefaultMinutes}
          existingItems={items}
          members={members}
          currentUserRole={currentUserRole}
          requireApproval={activeGroup.requireApproval}
          onClose={() => setSheetState((s) => ({ ...s, open: false }))}
          onSave={handleSaveScheduleItem}
        />
      )}

      {/* Live Notifications Drawer */}
      <NotificationsDrawer
        isOpen={showNotificationsDrawer}
        notifications={notifications}
        browserNotificationsEnabled={browserNotificationsEnabled}
        onClose={() => setShowNotificationsDrawer(false)}
        onMarkRead={handleMarkNotifRead}
        onMarkAllRead={handleMarkAllNotifsRead}
        onDelete={handleDeleteNotif}
        onToggleBrowserNotifications={() =>
          handleUpdateNotificationPrefs(reminderDefaultMinutes, !browserNotificationsEnabled)
        }
        onOpenNotificationItem={handleOpenNotificationItem}
      />

      {/* Clean Confirmation Modal (replaces window.confirm) */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-[#0F172A]">
              {confirmDelete.kind === 'item' ? 'حذف برنامه' : 'حذف عضو از گروه'}
            </h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              آیا از حذف «<strong>{confirmDelete.label}</strong>» مطمئن هستید؟ این عملیات قابل بازگشت نیست.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmDeleteAction}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                بله، حذف شود
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Toast Alerts Stack */}
      {toasts.length > 0 && (
        <div className="fixed top-16 left-4 right-4 sm:right-auto sm:left-6 sm:w-96 z-50 space-y-2 pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto rounded-2xl border px-4 py-3 shadow-lg flex items-start justify-between gap-2 bg-white ${
                toast.tone === 'success'
                  ? 'border-[#0D9488]/40'
                  : toast.tone === 'error'
                  ? 'border-red-300'
                  : toast.tone === 'warning'
                  ? 'border-amber-300'
                  : 'border-slate-200'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F172A]">{toast.title}</p>
                {toast.body && (
                  <p className="mt-0.5 text-[11px] text-slate-600 leading-relaxed">{toast.body}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 shrink-0 cursor-pointer"
                aria-label="بستن اعلان"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
