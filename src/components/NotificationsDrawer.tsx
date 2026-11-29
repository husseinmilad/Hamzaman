import React from 'react';
import { Bell, BellRing, CheckCheck, Trash2, X } from 'lucide-react';
import type { AppNotification } from '../types';
import { formatRelativeTimePersian, toPersianDigits } from '../utils/jalali';

interface NotificationsDrawerProps {
  isOpen: boolean;
  notifications: AppNotification[];
  browserNotificationsEnabled: boolean;
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
  onToggleBrowserNotifications: () => void;
  onOpenNotificationItem: (notif: AppNotification) => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  isOpen,
  notifications,
  browserNotificationsEnabled,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onToggleBrowserNotifications,
  onOpenNotificationItem,
}) => {
  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-slate-900/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[86vh] sm:max-h-full h-auto sm:h-full bg-white rounded-t-3xl sm:rounded-none sm:rounded-r-3xl border-t sm:border-t-0 sm:border-r border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-3 pb-4 border-b border-slate-100 shrink-0">
          <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#1E3A5F]" />
              <h2 className="text-base font-extrabold text-[#0F172A]">
                مرکز اعلان‌های زنده
              </h2>
              {unreadCount > 0 && (
                <span className="text-xs font-bold text-[#0F766E] tabular-nums">
                  ({toPersianDigits(unreadCount)} جدید)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="بستن اعلان‌ها"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleBrowserNotifications}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                browserNotificationsEnabled
                  ? 'bg-[#0D9488]/12 text-[#0F766E]'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>
                {browserNotificationsEnabled
                  ? 'اعلان روی گوشی فعال است'
                  : 'فعال‌سازی اعلان روی گوشی'}
              </span>
            </button>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold text-[#1E3A5F] hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="h-4 w-4" />
                <span>خواندن همه</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-10 text-center">
              <Bell className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-bold text-[#0F172A]">اعلانی وجود ندارد</p>
              <p className="mt-1 text-xs text-slate-500">
                هرگاه همکار یا اعضای گروه جلسه‌ای ثبت یا ویرایش کنند، اعلان آن بلافاصله اینجا نمایش داده می‌شود.
              </p>
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                className={`p-4 transition-colors ${
                  notif.isRead ? 'bg-white' : 'bg-[#0D9488]/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!notif.isRead) onMarkRead(notif.id);
                      onOpenNotificationItem(notif);
                    }}
                    className="text-right flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-[#1E3A5F]">{notif.groupName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatRelativeTimePersian(notif.createdAt ? new Date(notif.createdAt) : null)}
                      </span>
                      {!notif.isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-[#0F766E]">جدید</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-[#0F172A]">{notif.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{notif.body}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(notif.id)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0 cursor-pointer"
                    aria-label="حذف اعلان"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
