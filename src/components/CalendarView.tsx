import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit3,
  MapPin,
  Plus,
  RefreshCw,
  Trash2,
  X,
  AlertCircle,
  Bell,
} from 'lucide-react';
import type { MemberRole, ScheduleItem, ScheduleStatus } from '../types';
import {
  addDaysToJalaliKey,
  formatDurationPersian,
  formatJalaliFull,
  formatJalaliShort,
  formatMinutesToPersianTime,
  getJalaliWeekKeys,
  getPersianWeekdayName,
  getTodayJalaliKey,
  parseJalaliKey,
  PERSIAN_MONTHS,
  toPersianDigits,
} from '../utils/jalali';
import { JalaliDatePicker } from './JalaliDatePicker';

interface CalendarViewProps {
  selectedDateKey: string;
  onSelectDateKey: (key: string) => void;
  items: ScheduleItem[];
  currentUserUid: string;
  currentUserRole: MemberRole;
  requireApproval: boolean;
  onOpenNewItem: (defaults?: { jalaliDate?: string; type?: 'meeting' | 'event' | 'task' }) => void;
  onEditItem: (item: ScheduleItem) => void;
  onDeleteItem: (item: ScheduleItem) => void;
  onCompleteTask: (item: ScheduleItem) => void;
  onDecideItem: (
    item: ScheduleItem,
    decision: 'approved' | 'rejected' | 'reschedule_requested' | 'completed',
    note: string
  ) => Promise<void>;
}

const STATUS_META: Record<ScheduleStatus, { label: string; colorClass: string }> = {
  pending_approval: { label: 'در انتظار تایید', colorClass: 'text-amber-700' },
  approved: { label: 'ثبت و تاییدشده', colorClass: 'text-emerald-700' },
  rejected: { label: 'ردشده', colorClass: 'text-red-700' },
  reschedule_requested: { label: 'پیشنهاد تغییر زمان', colorClass: 'text-orange-700' },
  completed: { label: 'تکمیل‌شده', colorClass: 'text-slate-500' },
};

const TYPE_LABEL: Record<ScheduleItem['type'], string> = {
  meeting: 'جلسه',
  event: 'رویداد',
  task: 'کار',
};

const PRIORITY_LABEL: Record<ScheduleItem['priority'], string> = {
  high: 'اولویت بالا',
  medium: 'اولویت متوسط',
  low: 'اولویت عادی',
};

export const CalendarView: React.FC<CalendarViewProps> = ({
  selectedDateKey,
  onSelectDateKey,
  items,
  currentUserUid,
  currentUserRole,
  requireApproval,
  onOpenNewItem,
  onEditItem,
  onDeleteItem,
  onCompleteTask,
  onDecideItem,
}) => {
  const [showMonthCalendar, setShowMonthCalendar] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'meetings' | 'events'>('all');
  const [decisionModal, setDecisionModal] = useState<{
    item: ScheduleItem;
    mode: 'rejected' | 'reschedule_requested';
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const todayKey = useMemo(() => getTodayJalaliKey(), []);
  const weekKeys = useMemo(() => getJalaliWeekKeys(selectedDateKey), [selectedDateKey]);

  const itemCountByDate = useMemo(() => {
    const map: Record<string, { total: number; pending: number }> = {};
    items.forEach((item) => {
      if (!map[item.jalaliDate]) map[item.jalaliDate] = { total: 0, pending: 0 };
      map[item.jalaliDate].total += 1;
      if (item.status === 'pending_approval') map[item.jalaliDate].pending += 1;
    });
    return map;
  }, [items]);

  const pendingApprovalsAll = useMemo(
    () => items.filter((i) => i.status === 'pending_approval'),
    [items]
  );

  const effectiveFilter = !requireApproval && filter === 'pending' ? 'all' : filter;

  const dayItems = useMemo(() => {
    return items
      .filter((item) => item.jalaliDate === selectedDateKey)
      .filter((item) => {
        if (effectiveFilter === 'pending')
          return item.status === 'pending_approval' || item.status === 'reschedule_requested';
        if (effectiveFilter === 'approved') return item.status === 'approved' || item.status === 'completed';
        if (effectiveFilter === 'meetings') return item.type === 'meeting';
        if (effectiveFilter === 'events') return item.type === 'event';
        return true;
      })
      .sort((a, b) => a.startMinutes - b.startMinutes);
  }, [items, selectedDateKey, effectiveFilter]);

  const selectedParsed = parseJalaliKey(selectedDateKey);

  const handleQuickApprove = async (item: ScheduleItem) => {
    setBusyItemId(item.id);
    try {
      await onDecideItem(item, 'approved', '');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleSubmitDecisionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModal) return;
    setBusyItemId(decisionModal.item.id);
    try {
      await onDecideItem(decisionModal.item, decisionModal.mode, decisionNote.trim());
      setDecisionModal(null);
      setDecisionNote('');
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Pending Approval Action Banner when approval workflow has pending items */}
      {currentUserRole === 'admin' && pendingApprovalsAll.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#0F172A]">
                {toPersianDigits(pendingApprovalsAll.length)} مورد در انتظار تایید است
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                اولین مورد: «{pendingApprovalsAll[0].title}» در تاریخ{' '}
                {formatJalaliShort(pendingApprovalsAll[0].jalaliDate)} ساعت{' '}
                {formatMinutesToPersianTime(pendingApprovalsAll[0].startMinutes)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectDateKey(pendingApprovalsAll[0].jalaliDate);
              setFilter('pending');
            }}
            className="min-h-[40px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            مشاهده و تصمیم‌گیری
          </button>
        </div>
      )}

      {/* Main Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Persistent Month Calendar */}
        <div className="hidden lg:block lg:col-span-4 space-y-4">
          <JalaliDatePicker
            selectedKey={selectedDateKey}
            onSelect={onSelectDateKey}
            itemCountByDate={itemCountByDate}
          />

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-500">خلاصه روز انتخاب‌شده</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#F8FAFC] p-3">
                <p className="text-xs text-slate-500">کل برنامه‌ها</p>
                <p className="mt-1 text-xl font-extrabold text-[#1E3A5F] tabular-nums">
                  {toPersianDigits(items.filter((i) => i.jalaliDate === selectedDateKey).length)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] p-3">
                <p className="text-xs text-slate-500">
                  {requireApproval ? 'در انتظار تایید' : 'جلسات و رویدادها'}
                </p>
                <p className="mt-1 text-xl font-extrabold text-[#0F766E] tabular-nums">
                  {toPersianDigits(
                    requireApproval
                      ? items.filter(
                          (i) => i.jalaliDate === selectedDateKey && i.status === 'pending_approval'
                        ).length
                      : items.filter(
                          (i) => i.jalaliDate === selectedDateKey && i.type !== 'task'
                        ).length
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenNewItem({ jalaliDate: selectedDateKey, type: 'meeting' })}
              className="w-full min-h-[44px] rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>ثبت جلسه یا رویداد در این روز</span>
            </button>
          </div>
        </div>

        {/* Feed & Mobile Week Scroller */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                  {formatJalaliFull(selectedDateKey)}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {selectedDateKey === todayKey
                    ? 'برنامه امروز'
                    : `ماه ${PERSIAN_MONTHS[selectedParsed.jm - 1]} ${toPersianDigits(selectedParsed.jy)}`}
                  {' · '}
                  {toPersianDigits(dayItems.length)} برنامه
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectDateKey(addDaysToJalaliKey(selectedDateKey, -7))}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  aria-label="هفته قبل"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDateKey(todayKey)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-[#1E3A5F] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  امروز
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDateKey(addDaysToJalaliKey(selectedDateKey, 7))}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  aria-label="هفته بعد"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowMonthCalendar((v) => !v)}
                  className="lg:hidden min-h-[40px] px-2.5 inline-flex items-center gap-1 rounded-xl bg-[#1E3A5F]/8 text-[#1E3A5F] text-xs font-semibold cursor-pointer"
                  aria-label="تقویم ماهانه"
                >
                  <CalendarIcon className="h-4 w-4" />
                  {showMonthCalendar ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* 7-day Horizontal Shamsi Scroller */}
            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {weekKeys.map((key, idx) => {
                const parsed = parseJalaliKey(key);
                const isSelected = key === selectedDateKey;
                const isToday = key === todayKey;
                const countInfo = itemCountByDate[key];
                const isFriday = idx === 6;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectDateKey(key)}
                    className={`min-h-[64px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1E3A5F] text-white shadow-xs'
                        : isToday
                        ? 'bg-[#0D9488]/10 text-[#0F766E] ring-1 ring-[#0D9488]/30'
                        : 'bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A]'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-medium ${
                        isSelected
                          ? 'text-slate-200'
                          : isFriday
                          ? 'text-red-500'
                          : 'text-slate-500'
                      }`}
                    >
                      {getPersianWeekdayName(key).slice(0, 3)}
                    </span>
                    <span className="text-sm font-extrabold tabular-nums">
                      {toPersianDigits(parsed.jd)}
                    </span>
                    <div className="h-1.5 flex items-center gap-0.5">
                      {countInfo && countInfo.total > 0 && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected
                              ? 'bg-teal-300'
                              : countInfo.pending > 0
                              ? 'bg-amber-500'
                              : 'bg-[#0D9488]'
                          }`}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Collapsible Mobile Month Picker */}
            {showMonthCalendar && (
              <div className="mt-4 lg:hidden">
                <JalaliDatePicker
                  selectedKey={selectedDateKey}
                  onSelect={(k) => {
                    onSelectDateKey(k);
                    setShowMonthCalendar(false);
                  }}
                  itemCountByDate={itemCountByDate}
                  compact
                />
              </div>
            )}
          </div>

          {/* Segmented Filter Controls */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-xl overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'همه' },
              { id: 'meetings', label: 'جلسات' },
              { id: 'events', label: 'رویدادها' },
              { id: 'approved', label: 'تاییدشده' },
              ...(requireApproval ? [{ id: 'pending', label: 'در انتظار تایید' }] : []),
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as typeof filter)}
                className={`flex-1 min-h-[38px] px-3 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  effectiveFilter === tab.id
                    ? 'bg-white text-[#1E3A5F] shadow-2xs'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Schedule Feed */}
          {dayItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F8FAFC] text-slate-400">
                <CalendarIcon className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
                برنامه‌ای برای این روز ثبت نشده است
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                می‌توانید همین حالا جلسه، رویداد یا کار جدیدی برای {formatJalaliShort(selectedDateKey)} ثبت کنید تا به همکاران اعلان شود.
              </p>
              <button
                type="button"
                onClick={() => onOpenNewItem({ jalaliDate: selectedDateKey, type: 'meeting' })}
                className="mt-4 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] px-5 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>ثبت اولین برنامه روز</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {dayItems.map((item) => {
                const statusInfo = STATUS_META[item.status];
                const canDelete =
                  currentUserRole === 'admin' || item.createdByUid === currentUserUid;

                return (
                  <article
                    key={item.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 transition-colors hover:border-slate-300"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="font-bold text-[#1E3A5F]">{TYPE_LABEL[item.type]}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${statusInfo.colorClass}`}>
                            {statusInfo.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{PRIORITY_LABEL[item.priority]}</span>
                        </div>

                        <h3
                          className={`mt-1.5 text-base font-bold leading-snug ${
                            item.status === 'completed'
                              ? 'line-through text-slate-400'
                              : 'text-[#0F172A]'
                          }`}
                        >
                          {item.title}
                        </h3>

                        {item.description && (
                          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="text-left shrink-0 rounded-xl bg-[#F8FAFC] px-3 py-2">
                        <p className="text-sm font-extrabold text-[#1E3A5F] tabular-nums">
                          {formatMinutesToPersianTime(item.startMinutes)}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          تا {formatMinutesToPersianTime(item.endMinutes)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {formatDurationPersian(item.startMinutes, item.endMinutes)}
                        </span>
                        {item.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {item.location}
                          </span>
                        )}
                        {item.reminderMinutes > 0 && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Bell className="h-3.5 w-3.5 text-[#0D9488]" />
                            یادآور {toPersianDigits(item.reminderMinutes)} دقیقه قبل
                          </span>
                        )}
                        <span>ثبت توسط {item.createdByName}</span>
                      </div>

                      <div className="flex items-center gap-1">
                        {item.type === 'task' && item.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => onCompleteTask(item)}
                            className="min-h-[38px] px-3 inline-flex items-center gap-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>انجام شد</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#1E3A5F] transition-colors cursor-pointer"
                          aria-label="ویرایش"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item)}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                            aria-label="حذف"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {item.statusNote && (
                      <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
                        <span className="font-bold text-[#1E3A5F]">یادداشت: </span>
                        {item.statusNote}
                      </div>
                    )}

                    {/* Optional Approval Controls when item is pending_approval */}
                    {currentUserRole === 'admin' && item.status === 'pending_approval' && (
                      <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyItemId === item.id}
                          onClick={() => handleQuickApprove(item)}
                          className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                          <span>تایید برنامه</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyItemId === item.id}
                          onClick={() => {
                            setDecisionModal({ item, mode: 'reschedule_requested' });
                            setDecisionNote('');
                          }}
                          className="flex-1 sm:flex-none min-h-[44px] px-3.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span>پیشنهاد تغییر زمان</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyItemId === item.id}
                          onClick={() => {
                            setDecisionModal({ item, mode: 'rejected' });
                            setDecisionNote('');
                          }}
                          className="min-h-[44px] px-3.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                          <span>رد</span>
                        </button>
                      </div>
                    )}

                    {item.status === 'reschedule_requested' && (
                      <div className="mt-3.5 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className="min-h-[44px] px-4 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span>ویرایش زمان و به‌روزرسانی برای گروه</span>
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Reject / Reschedule Reason Bottom Sheet Modal */}
      {decisionModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setDecisionModal(null)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
            <h3 className="text-base font-extrabold text-[#0F172A]">
              {decisionModal.mode === 'rejected'
                ? 'رد درخواست برنامه'
                : 'پیشنهاد تغییر زمان'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              پیام شما به همراه اعلان زنده برای سایر اعضای گروه ارسال خواهد شد.
            </p>
            <form onSubmit={handleSubmitDecisionModal} className="mt-4 space-y-4">
              <textarea
                rows={3}
                maxLength={400}
                required
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder={
                  decisionModal.mode === 'rejected'
                    ? 'علت رد برنامه را بنویسید...'
                    : 'مثلاً: لطفاً به ساعت ۱۵ همین روز یا فردا صبح منتقل شود...'
                }
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-sm text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busyItemId === decisionModal.item.id}
                  className={`flex-1 min-h-[46px] rounded-xl text-white text-sm font-bold transition-colors cursor-pointer ${
                    decisionModal.mode === 'rejected'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {decisionModal.mode === 'rejected' ? 'ثبت رد' : 'ارسال پیشنهاد تغییر زمان'}
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionModal(null)}
                  className="min-h-[46px] px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  انصراف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
