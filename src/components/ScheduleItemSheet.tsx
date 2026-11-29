import React, { useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Loader2, X } from 'lucide-react';
import type {
  MemberRole,
  ScheduleItem,
  ScheduleItemType,
  SchedulePriority,
  WorkgroupMember,
} from '../types';
import {
  formatJalaliFull,
  formatMinutesToInputTime,
  formatMinutesToPersianTime,
  parseInputTimeToMinutes,
} from '../utils/jalali';
import { JalaliDatePicker } from './JalaliDatePicker';

interface ScheduleItemSheetProps {
  isOpen: boolean;
  editingItem: ScheduleItem | null;
  defaultJalaliDate: string;
  defaultStartMinutes: number;
  defaultEndMinutes: number;
  defaultType: ScheduleItemType;
  defaultReminderMinutes: number;
  existingItems: ScheduleItem[];
  members: WorkgroupMember[];
  currentUserRole: MemberRole;
  requireApproval: boolean;
  onClose: () => void;
  onSave: (payload: {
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
  }) => Promise<void>;
}

export const ScheduleItemSheet: React.FC<ScheduleItemSheetProps> = ({
  isOpen,
  editingItem,
  defaultJalaliDate,
  defaultStartMinutes,
  defaultEndMinutes,
  defaultType,
  defaultReminderMinutes,
  existingItems,
  members,
  currentUserRole,
  requireApproval,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<ScheduleItemType>(editingItem?.type ?? defaultType);
  const [title, setTitle] = useState(editingItem?.title ?? '');
  const [description, setDescription] = useState(editingItem?.description ?? '');
  const [jalaliDate, setJalaliDate] = useState(editingItem?.jalaliDate ?? defaultJalaliDate);
  const [startStr, setStartStr] = useState(
    formatMinutesToInputTime(editingItem?.startMinutes ?? defaultStartMinutes)
  );
  const [endStr, setEndStr] = useState(
    formatMinutesToInputTime(editingItem?.endMinutes ?? defaultEndMinutes)
  );
  const [location, setLocation] = useState(editingItem?.location ?? '');
  const [priority, setPriority] = useState<SchedulePriority>(editingItem?.priority ?? 'medium');
  const [reminderMinutes, setReminderMinutes] = useState(
    editingItem?.reminderMinutes ?? defaultReminderMinutes
  );
  const [assigneeUid, setAssigneeUid] = useState(editingItem?.assigneeUid ?? '');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startMinutes = parseInputTimeToMinutes(startStr);
  const endMinutes = parseInputTimeToMinutes(endStr);

  const conflictingItems = useMemo(() => {
    if (type === 'task') return [];
    return existingItems.filter(
      (i) =>
        i.id !== editingItem?.id &&
        i.type !== 'task' &&
        i.status !== 'rejected' &&
        i.jalaliDate === jalaliDate &&
        startMinutes < i.endMinutes &&
        endMinutes > i.startMinutes
    );
  }, [existingItems, editingItem, jalaliDate, startMinutes, endMinutes, type]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 2) {
      setError('عنوان برنامه باید حداقل ۲ حرف باشد.');
      return;
    }
    if (endMinutes <= startMinutes) {
      setError('ساعت پایان باید پس از ساعت شروع باشد.');
      return;
    }

    const chosenAssignee = members.find((m) => m.uid === assigneeUid);
    setSubmitting(true);
    try {
      await onSave({
        type,
        title: title.trim(),
        description: description.trim(),
        jalaliDate,
        startMinutes,
        endMinutes,
        location: location.trim(),
        priority,
        reminderMinutes,
        assigneeUid: chosenAssignee?.uid ?? '',
        assigneeName: chosenAssignee?.displayName ?? '',
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ذخیره‌سازی با خطا مواجه شد. لطفاً مجدداً تلاش کنید.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle & Header */}
        <div className="px-5 pt-3 pb-4 border-b border-slate-100 shrink-0">
          <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#0F172A]">
              {editingItem ? 'ویرایش برنامه' : 'ثبت جلسه، رویداد یا کار جدید'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="بستن"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Type Switcher (only on create) */}
          {!editingItem && (
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: 'meeting', label: 'جلسه' },
                  { id: 'event', label: 'رویداد' },
                  { id: 'task', label: 'کار و پیگیری' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setType(option.id)}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    type === option.id
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}

          {/* Approval Notice (only if group approval mode is enabled) */}
          {requireApproval && currentUserRole !== 'admin' && type !== 'task' && (
            <div className="rounded-xl bg-[#0D9488]/10 border border-[#0D9488]/25 px-3.5 py-2.5 text-xs text-[#0F766E] leading-relaxed">
              این {type === 'meeting' ? 'جلسه' : 'رویداد'} با وضعیت <strong>«در انتظار تایید سرپرست گروه»</strong> ثبت شده و اعلان زنده آنی به اعضای گروه ارسال می‌شود.
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">عنوان</label>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'meeting'
                  ? 'مثلاً: جلسه هماهنگی پروژه با اعضای تیم'
                  : type === 'event'
                  ? 'مثلاً: رویداد یا کارگاه تخصصی هفته آینده'
                  : 'مثلاً: آماده‌سازی مستندات و ارسال برای همکاران'
              }
              className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
            />
          </div>

          {/* Jalali Date Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">تاریخ شمسی</label>
            <button
              type="button"
              onClick={() => setShowDatePicker((v) => !v)}
              className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 px-3.5 flex items-center justify-between text-sm font-semibold text-[#0F172A] cursor-pointer"
            >
              <span className="tabular-nums">{formatJalaliFull(jalaliDate)}</span>
              <Calendar className="h-4 w-4 text-[#0D9488]" />
            </button>
            {showDatePicker && (
              <div className="mt-2">
                <JalaliDatePicker
                  selectedKey={jalaliDate}
                  onSelect={(k) => {
                    setJalaliDate(k);
                    setShowDatePicker(false);
                  }}
                  compact
                />
              </div>
            )}
          </div>

          {/* Time Range */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">ساعت شروع</label>
              <input
                type="time"
                required
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm tabular-nums text-[#0F172A]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">ساعت پایان</label>
              <input
                type="time"
                required
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm tabular-nums text-[#0F172A]"
              />
            </div>
          </div>

          {/* Live Overlap Warning */}
          {conflictingItems.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-bold">هشدار تداخل زمانی در تقویم گروه:</p>
                <p className="mt-0.5">
                  تداخل با «{conflictingItems[0].title}» ({formatMinutesToPersianTime(conflictingItems[0].startMinutes)} تا {formatMinutesToPersianTime(conflictingItems[0].endMinutes)})
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                مکان یا لینک جلسه
              </label>
              <input
                type="text"
                maxLength={200}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="مثلاً: اتاق جلسات طبقه ۴ / آنلاین"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                مسئول پیگیری / فرد مرتبط
              </label>
              <select
                value={assigneeUid}
                onChange={(e) => setAssigneeUid(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A]"
              >
                <option value="">همه اعضای گروه</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName} ({m.role === 'admin' ? 'سرپرست' : 'همکار'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">اولویت</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as SchedulePriority)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A]"
              >
                <option value="low">عادی</option>
                <option value="medium">متوسط</option>
                <option value="high">بالا / فوری</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">یادآور هوشمند</label>
              <select
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A]"
              >
                <option value={0}>بدون یادآور</option>
                <option value={10}>۱۰ دقیقه قبل</option>
                <option value={15}>۱۵ دقیقه قبل</option>
                <option value={30}>۳۰ دقیقه قبل</option>
                <option value={60}>۱ ساعت قبل</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              توضیحات و دستور جلسه (اختیاری)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="نکات کلیدی، مدارک مورد نیاز یا خلاصه موضوع..."
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-sm text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Pinned Bottom Action Row */}
          <div className="pt-2 flex items-center gap-2.5">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[48px] rounded-2xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{editingItem ? 'ذخیره تغییرات و ارسال اعلان' : 'ثبت و ارسال اعلان به گروه'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              انصراف
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
