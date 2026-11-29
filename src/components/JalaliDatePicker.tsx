import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatJalaliKey,
  getJalaliMonthGrid,
  getTodayJalaliKey,
  parseJalaliKey,
  PERSIAN_MONTHS,
  PERSIAN_WEEKDAYS_SHORT,
  toPersianDigits,
} from '../utils/jalali';

interface JalaliDatePickerProps {
  selectedKey: string;
  onSelect: (jalaliKey: string) => void;
  itemCountByDate?: Record<string, { total: number; pending: number }>;
  compact?: boolean;
}

export const JalaliDatePicker: React.FC<JalaliDatePickerProps> = ({
  selectedKey,
  onSelect,
  itemCountByDate = {},
  compact = false,
}) => {
  const initial = parseJalaliKey(selectedKey);
  const [viewYear, setViewYear] = useState(initial.jy);
  const [viewMonth, setViewMonth] = useState(initial.jm);
  const todayKey = useMemo(() => getTodayJalaliKey(), []);

  const grid = useMemo(() => getJalaliMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const t = parseJalaliKey(todayKey);
    setViewYear(t.jy);
    setViewMonth(t.jm);
    onSelect(todayKey);
  };

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="ماه قبل"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="text-sm font-bold text-[#0F172A] px-1 tabular-nums whitespace-nowrap">
            {PERSIAN_MONTHS[viewMonth - 1]} {toPersianDigits(viewYear)}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="ماه بعد"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleJumpToday}
          className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-[#0F766E] bg-[#0D9488]/10 hover:bg-[#0D9488]/15 transition-colors whitespace-nowrap cursor-pointer"
        >
          امروز
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
        {PERSIAN_WEEKDAYS_SHORT.map((day, idx) => (
          <div
            key={day}
            className={`text-[11px] font-semibold py-1 ${
              idx === 6 ? 'text-red-500' : 'text-slate-500'
            }`}
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {grid.map((cell) => {
          const isSelected = cell.jalaliKey === selectedKey;
          const isToday = cell.jalaliKey === todayKey;
          const counts = itemCountByDate[cell.jalaliKey];

          return (
            <button
              key={cell.jalaliKey}
              type="button"
              onClick={() => {
                if (!cell.isCurrentMonth) {
                  setViewYear(cell.jy);
                  setViewMonth(cell.jm);
                }
                onSelect(formatJalaliKey({ jy: cell.jy, jm: cell.jm, jd: cell.jd }));
              }}
              className={`relative min-h-[42px] rounded-xl flex flex-col items-center justify-center text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#1E3A5F] text-white'
                  : isToday
                  ? 'bg-[#0D9488]/12 text-[#0F766E] ring-1 ring-[#0D9488]/40'
                  : cell.isCurrentMonth
                  ? cell.isFriday
                    ? 'text-red-600 hover:bg-red-50'
                    : 'text-[#0F172A] hover:bg-slate-100'
                  : 'text-slate-300 hover:bg-slate-50'
              }`}
            >
              <span>{toPersianDigits(cell.jd)}</span>
              {counts && counts.total > 0 && (
                <span className="mt-0.5 flex items-center gap-0.5">
                  <span
                    className={`h-1 w-1 rounded-full ${
                      isSelected
                        ? 'bg-teal-300'
                        : counts.pending > 0
                        ? 'bg-amber-500'
                        : 'bg-[#0D9488]'
                    }`}
                  />
                  {counts.total > 1 && (
                    <span
                      className={`h-1 w-1 rounded-full ${
                        isSelected ? 'bg-white/70' : 'bg-[#1E3A5F]/50'
                      }`}
                    />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
