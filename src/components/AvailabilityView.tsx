import React, { useMemo } from 'react';
import { CalendarCheck2, Clock, Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ScheduleItem, Workgroup } from '../types';
import {
  addDaysToJalaliKey,
  formatDurationPersian,
  formatJalaliFull,
  formatMinutesToPersianTime,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';

interface AvailabilityViewProps {
  group: Workgroup;
  selectedDateKey: string;
  onSelectDateKey: (key: string) => void;
  items: ScheduleItem[];
  onBookSlot: (jalaliDate: string, startMinutes: number, endMinutes: number) => void;
  onSelectItem: (item: ScheduleItem) => void;
}

interface TimeBlock {
  kind: 'free' | 'busy';
  startMinutes: number;
  endMinutes: number;
  item?: ScheduleItem;
}

export const AvailabilityView: React.FC<AvailabilityViewProps> = ({
  group,
  selectedDateKey,
  onSelectDateKey,
  items,
  onBookSlot,
  onSelectItem,
}) => {
  const workStart = group.workStartHour * 60;
  const workEnd = group.workEndHour * 60;
  const todayKey = useMemo(() => getTodayJalaliKey(), []);

  const dayBusyItems = useMemo(() => {
    return items
      .filter(
        (i) =>
          i.jalaliDate === selectedDateKey &&
          i.type !== 'task' &&
          i.status !== 'rejected'
      )
      .sort((a, b) => a.startMinutes - b.startMinutes);
  }, [items, selectedDateKey]);

  const timelineBlocks = useMemo<TimeBlock[]>(() => {
    const blocks: TimeBlock[] = [];
    let cursor = workStart;

    for (const item of dayBusyItems) {
      const clampedStart = Math.max(workStart, item.startMinutes);
      const clampedEnd = Math.min(workEnd, item.endMinutes);
      if (clampedStart > cursor) {
        blocks.push({
          kind: 'free',
          startMinutes: cursor,
          endMinutes: clampedStart,
        });
      }
      blocks.push({
        kind: 'busy',
        startMinutes: item.startMinutes,
        endMinutes: item.endMinutes,
        item,
      });
      cursor = Math.max(cursor, clampedEnd);
    }

    if (cursor < workEnd) {
      blocks.push({
        kind: 'free',
        startMinutes: cursor,
        endMinutes: workEnd,
      });
    }

    return blocks;
  }, [dayBusyItems, workStart, workEnd]);

  const freeSlots = useMemo(
    () => timelineBlocks.filter((b) => b.kind === 'free' && b.endMinutes - b.startMinutes >= 15),
    [timelineBlocks]
  );

  const totalFreeMinutes = useMemo(
    () => freeSlots.reduce((sum, s) => sum + (s.endMinutes - s.startMinutes), 0),
    [freeSlots]
  );

  const totalWorkMinutes = Math.max(60, workEnd - workStart);
  const freePercent = Math.min(100, Math.max(0, Math.round((totalFreeMinutes / totalWorkMinutes) * 100)));

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
              ساعات خالی و زمان‌های آزاد گروه
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {formatJalaliFull(selectedDateKey)} · ساعات کاری{' '}
              {formatMinutesToPersianTime(workStart)} تا {formatMinutesToPersianTime(workEnd)}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectDateKey(addDaysToJalaliKey(selectedDateKey, -1))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="روز قبل"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectDateKey(todayKey)}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#1E3A5F] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              امروز
            </button>
            <button
              type="button"
              onClick={() => onSelectDateKey(addDaysToJalaliKey(selectedDateKey, 1))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="روز بعد"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-3 gap-3">
          <div>
            <p className="text-xs text-slate-500">مجموع وقت آزاد</p>
            <p className="mt-1 text-base sm:text-lg font-extrabold text-[#0F766E] tabular-nums">
              {formatDurationPersian(0, totalFreeMinutes)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">برنامه‌های روز</p>
            <p className="mt-1 text-base sm:text-lg font-extrabold text-[#1E3A5F] tabular-nums">
              {toPersianDigits(dayBusyItems.length)} مورد
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">ظرفیت آزاد روز</p>
            <p className="mt-1 text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">
              {toPersianDigits(freePercent)}٪
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#0F172A]">جدول زمانی روزانه</h3>
            <span className="text-xs text-slate-500">
              روی هر بازه آزاد ضربه بزنید تا جلسه ثبت شود
            </span>
          </div>

          <div className="space-y-2.5">
            {timelineBlocks.map((block, index) => {
              if (block.kind === 'free') {
                const duration = block.endMinutes - block.startMinutes;
                if (duration < 15) return null;
                const suggestedEnd = Math.min(block.endMinutes, block.startMinutes + 60);

                return (
                  <button
                    key={`free_${index}_${block.startMinutes}`}
                    type="button"
                    onClick={() => onBookSlot(selectedDateKey, block.startMinutes, suggestedEnd)}
                    className="w-full text-right rounded-2xl border border-dashed border-[#0D9488]/50 bg-[#0D9488]/6 hover:bg-[#0D9488]/12 p-4 flex items-center justify-between gap-3 transition-colors min-h-[68px] cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-white text-[#0F766E] border border-[#0D9488]/25 flex items-center justify-center shrink-0">
                        <Plus className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F766E]">
                          بازه آزاد برای تعیین وقت مشترک
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                          {formatMinutesToPersianTime(block.startMinutes)} تا{' '}
                          {formatMinutesToPersianTime(block.endMinutes)} ·{' '}
                          {formatDurationPersian(block.startMinutes, block.endMinutes)}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#0F766E] whitespace-nowrap shrink-0 group-hover:underline">
                      ثبت برنامه
                    </span>
                  </button>
                );
              }

              const item = block.item!;
              const isPending =
                item.status === 'pending_approval' || item.status === 'reschedule_requested';

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className={`w-full text-right rounded-2xl border p-4 flex items-center justify-between gap-3 transition-colors min-h-[68px] cursor-pointer ${
                    isPending
                      ? 'border-amber-200 bg-amber-50/60 hover:bg-amber-50'
                      : 'border-slate-200 bg-[#1E3A5F] text-white hover:bg-[#162C49]'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] font-semibold ${
                        isPending ? 'text-amber-700' : 'text-teal-300'
                      }`}
                    >
                      {isPending ? 'در انتظار تایید' : 'زمان پر'}
                      {' · '}
                      {item.createdByName}
                    </div>
                    <p
                      className={`mt-0.5 text-sm font-bold truncate ${
                        isPending ? 'text-[#0F172A]' : 'text-white'
                      }`}
                    >
                      {item.title}
                    </p>
                  </div>
                  <div className="text-left shrink-0 tabular-nums">
                    <p
                      className={`text-sm font-extrabold ${
                        isPending ? 'text-[#0F172A]' : 'text-white'
                      }`}
                    >
                      {formatMinutesToPersianTime(item.startMinutes)}
                    </p>
                    <p className={`text-[11px] ${isPending ? 'text-slate-600' : 'text-slate-300'}`}>
                      تا {formatMinutesToPersianTime(item.endMinutes)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#1E3A5F]">
            <CalendarCheck2 className="h-5 w-5 text-[#0D9488]" />
            <h3 className="text-sm font-bold">پیشنهاد سریع بازه‌های آزاد</h3>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            این بازه‌ها هیچ تداخلی با جلسات و رویدادهای ثبت‌شده اعضای گروه ندارند.
          </p>

          {freeSlots.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 text-center">
              تمامی ساعات کاری این روز تکمیل شده است. روز دیگری را انتخاب کنید.
            </div>
          ) : (
            <div className="space-y-2">
              {freeSlots.map((slot, idx) => {
                const quickEnd = Math.min(slot.endMinutes, slot.startMinutes + 60);
                return (
                  <button
                    key={`quick_${idx}`}
                    type="button"
                    onClick={() => onBookSlot(selectedDateKey, slot.startMinutes, quickEnd)}
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 hover:border-[#0D9488] px-3.5 py-2.5 flex items-center justify-between text-xs transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A] tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-[#0D9488]" />
                      {formatMinutesToPersianTime(slot.startMinutes)} تا{' '}
                      {formatMinutesToPersianTime(slot.endMinutes)}
                    </span>
                    <span className="font-semibold text-[#0F766E]">انتخاب</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
