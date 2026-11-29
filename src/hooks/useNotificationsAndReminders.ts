import { useEffect, useRef } from 'react';
import type { AppNotification, ScheduleItem, ToastMessage } from '../types';
import { formatMinutesToPersianTime, getTodayJalaliKey } from '../utils/jalali';

function deliverNativeOrBrowserNotification(title: string, body: string, tag: string) {
  if (typeof window === 'undefined') return;

  // Native Android WebView bridge notification when running inside the APK
  if (window.HamzamanAndroid?.showNotification) {
    try {
      window.HamzamanAndroid.showNotification(title, body);
      return;
    } catch {
      // Fall through to Web Notification API
    }
  }

  if ('Notification' in window && window.Notification.permission === 'granted') {
    try {
      new window.Notification(title, {
        body,
        icon: '/pwa-192x192.png',
        tag,
      });
    } catch {
      // Ignore environments blocking constructor notifications
    }
  }
}

export function useNotificationsAndReminders(params: {
  notifications: AppNotification[];
  items: ScheduleItem[];
  isLoaded: boolean;
  browserNotificationsEnabled: boolean;
  onPushToast: (toast: Omit<ToastMessage, 'id'>) => void;
}) {
  const { notifications, items, isLoaded, browserNotificationsEnabled, onPushToast } = params;
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const remindedKeysRef = useRef<Set<string>>(new Set());

  // 1. Live cross-device notification alerts when new unread notifications arrive
  useEffect(() => {
    if (!isLoaded) {
      initializedRef.current = false;
      seenNotifIdsRef.current.clear();
      return;
    }

    if (!initializedRef.current) {
      notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
      initializedRef.current = true;
      return;
    }

    const newlyArrived = notifications.filter(
      (n) => !n.isRead && !seenNotifIdsRef.current.has(n.id)
    );

    newlyArrived.forEach((n) => {
      seenNotifIdsRef.current.add(n.id);
      const tone: ToastMessage['tone'] =
        n.kind === 'meeting_approved' || n.kind === 'task_completed' || n.kind === 'invite_accepted'
          ? 'success'
          : n.kind === 'meeting_rejected'
          ? 'error'
          : n.kind === 'meeting_rescheduled' || n.kind === 'meeting_requested'
          ? 'warning'
          : 'info';

      onPushToast({
        title: n.title,
        body: n.body,
        tone,
      });

      if (browserNotificationsEnabled) {
        deliverNativeOrBrowserNotification(n.title, n.body, n.id);
      }
    });
  }, [notifications, isLoaded, browserNotificationsEnabled, onPushToast]);

  // 2. Smart Pre-Meeting Reminder Scheduler (checks every 30s)
  useEffect(() => {
    const checkReminders = () => {
      const todayKey = getTodayJalaliKey();
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      items.forEach((item) => {
        if (item.jalaliDate !== todayKey) return;
        if (item.status !== 'approved' && item.status !== 'pending_approval') return;
        if (!item.reminderMinutes || item.reminderMinutes <= 0) return;

        const minsUntilStart = item.startMinutes - currentMinutes;
        const reminderKey = `${item.id}_${item.jalaliDate}_${item.startMinutes}`;

        if (
          minsUntilStart >= 0 &&
          minsUntilStart <= item.reminderMinutes &&
          !remindedKeysRef.current.has(reminderKey)
        ) {
          remindedKeysRef.current.add(reminderKey);
          const timeText = formatMinutesToPersianTime(item.startMinutes);
          const title = `یادآور پیش از شروع: ${item.title}`;
          const body = `ساعت ${timeText}${item.location ? ` · مکان: ${item.location}` : ''}`;

          onPushToast({ title, body, tone: 'warning' });

          if (browserNotificationsEnabled) {
            deliverNativeOrBrowserNotification(title, body, reminderKey);
          }
        }
      });
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 30_000);
    return () => window.clearInterval(timer);
  }, [items, browserNotificationsEnabled, onPushToast]);
}

export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (window.HamzamanAndroid?.showNotification) {
    return true;
  }
  if (!('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission === 'granted') {
    return true;
  }
  const result = await window.Notification.requestPermission();
  return result === 'granted';
}
