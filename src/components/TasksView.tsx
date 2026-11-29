import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Plus,
  Search,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { MemberRole, ScheduleItem } from '../types';
import {
  formatJalaliShort,
  formatMinutesToPersianTime,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';

interface TasksViewProps {
  items: ScheduleItem[];
  currentUserUid: string;
  currentUserRole: MemberRole;
  onOpenNewTask: () => void;
  onCompleteTask: (item: ScheduleItem) => void;
  onEditItem: (item: ScheduleItem) => void;
  onDeleteItem: (item: ScheduleItem) => void;
}

const PRIORITY_TEXT: Record<ScheduleItem['priority'], { label: string; className: string }> = {
  high: { label: 'فوری', className: 'text-red-700 font-bold' },
  medium: { label: 'متوسط', className: 'text-amber-700 font-semibold' },
  low: { label: 'عادی', className: 'text-slate-500' },
};

export const TasksView: React.FC<TasksViewProps> = ({
  items,
  currentUserUid,
  currentUserRole,
  onOpenNewTask,
  onCompleteTask,
  onEditItem,
  onDeleteItem,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'completed' | 'high'>('active');
  const todayKey = useMemo(() => getTodayJalaliKey(), []);

  const taskItems = useMemo(() => {
    return items
      .filter((i) => i.type === 'task')
      .filter((i) => {
        if (filter === 'active') return i.status !== 'completed' && i.status !== 'rejected';
        if (filter === 'completed') return i.status === 'completed';
        if (filter === 'high') return i.priority === 'high' && i.status !== 'completed';
        return true;
      })
      .filter((i) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          i.title.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.assigneeName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (a.status !== 'completed' && b.status === 'completed') return -1;
        return a.jalaliDate.localeCompare(b.jalaliDate);
      });
  }, [items, filter, search]);

  const totalTasks = items.filter((i) => i.type === 'task').length;
  const completedTasks = items.filter((i) => i.type === 'task' && i.status === 'completed').length;
  const progressPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
            کارها و پیگیری‌های گروه
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {toPersianDigits(completedTasks)} از {toPersianDigits(totalTasks)} کار تکمیل شده است (
            {toPersianDigits(progressPct)}٪)
          </p>
          <div className="mt-3 h-2 w-full max-w-md rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0D9488] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenNewTask}
          className="min-h-[44px] px-4 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>ثبت کار جدید</span>
        </button>
      </div>

      {/* Search & Segmented Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو در عنوان کار یا مسئول انجام..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pr-10 pl-4 text-xs sm:text-sm text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-xl shrink-0">
          {[
            { id: 'active', label: 'در جریان' },
            { id: 'high', label: 'فوری' },
            { id: 'completed', label: 'تکمیل‌شده' },
            { id: 'all', label: 'همه' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-[#1E3A5F] shadow-2xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Task List */}
      {taskItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <p className="text-sm font-bold text-[#0F172A]">موردی در این فهرست یافت نشد</p>
          <p className="mt-1 text-xs text-slate-500">
            برای ارجاع پیگیری یا کار جدید به همکاران و اعضای گروه، دکمه ثبت کار جدید را بزنید.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {taskItems.map((task) => {
            const isCompleted = task.status === 'completed';
            const isOverdue = !isCompleted && task.jalaliDate < todayKey;
            const priorityMeta = PRIORITY_TEXT[task.priority];
            const canEdit =
              currentUserRole === 'admin' ||
              (!isCompleted &&
                (task.createdByUid === currentUserUid || task.assigneeUid === currentUserUid));
            const canDelete =
              currentUserRole === 'admin' ||
              (task.createdByUid === currentUserUid && !isCompleted);

            return (
              <div
                key={task.id}
                className="p-4 flex items-start justify-between gap-3 hover:bg-[#F8FAFC]/80 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={isCompleted}
                    onClick={() => onCompleteTask(task)}
                    className={`mt-0.5 min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl transition-colors ${
                      isCompleted
                        ? 'text-[#0D9488] cursor-default'
                        : 'text-slate-400 hover:text-[#0D9488] hover:bg-[#0D9488]/10 cursor-pointer'
                    }`}
                    aria-label={isCompleted ? 'تکمیل‌شده' : 'علامت‌گذاری به‌عنوان انجام‌شده'}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className={priorityMeta.className}>{priorityMeta.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`tabular-nums ${isOverdue ? 'text-red-600 font-bold' : ''}`}>
                        سررسید: {formatJalaliShort(task.jalaliDate)} ({formatMinutesToPersianTime(task.startMinutes)})
                        {isOverdue ? ' — گذشته' : ''}
                      </span>
                      {task.assigneeName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <UserIcon className="h-3 w-3" />
                            {task.assigneeName}
                          </span>
                        </>
                      )}
                    </div>

                    <h3
                      className={`mt-1 text-sm sm:text-base font-bold ${
                        isCompleted ? 'line-through text-slate-400' : 'text-[#0F172A]'
                      }`}
                    >
                      {task.title}
                    </h3>

                    {task.description && (
                      <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                        {task.description}
                      </p>
                    )}

                    <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      ثبت‌شده توسط {task.createdByName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onEditItem(task)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-[#1E3A5F] cursor-pointer"
                      aria-label="ویرایش کار"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteItem(task)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      aria-label="حذف کار"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
