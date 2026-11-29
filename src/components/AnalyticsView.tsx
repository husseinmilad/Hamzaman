import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, CheckCircle2, Clock, CalendarDays } from 'lucide-react';
import type { ScheduleItem, WorkgroupMember } from '../types';
import {
  formatDurationPersian,
  getJalaliWeekKeys,
  getPersianWeekdayName,
  getTodayJalaliKey,
  toPersianDigits,
} from '../utils/jalali';

interface AnalyticsViewProps {
  items: ScheduleItem[];
  members: WorkgroupMember[];
  selectedDateKey: string;
}

const PIE_COLORS = ['#0D9488', '#1E3A5F', '#D97706', '#DC2626'];

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  items,
  members,
  selectedDateKey,
}) => {
  const weekKeys = useMemo(
    () => getJalaliWeekKeys(selectedDateKey || getTodayJalaliKey()),
    [selectedDateKey]
  );

  const stats = useMemo(() => {
    const meetingsAndEvents = items.filter((i) => i.type !== 'task');
    const tasks = items.filter((i) => i.type === 'task');
    const approvedMeetings = meetingsAndEvents.filter(
      (i) => i.status === 'approved' || i.status === 'completed'
    ).length;
    const pendingCount = items.filter(
      (i) => i.status === 'pending_approval' || i.status === 'reschedule_requested'
    ).length;
    const completedTasks = tasks.filter((i) => i.status === 'completed').length;
    const taskRate = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;
    const totalMeetingMinutes = meetingsAndEvents
      .filter((i) => i.status === 'approved' || i.status === 'completed')
      .reduce((acc, i) => acc + Math.max(0, i.endMinutes - i.startMinutes), 0);

    return {
      totalItems: items.length,
      approvedMeetings,
      pendingCount,
      completedTasks,
      totalTasks: tasks.length,
      taskRate,
      totalMeetingMinutes,
    };
  }, [items]);

  const weeklyBarData = useMemo(() => {
    return weekKeys.map((key) => {
      const dayItems = items.filter((i) => i.jalaliDate === key);
      return {
        day: getPersianWeekdayName(key),
        جلسات: dayItems.filter((i) => i.type === 'meeting' || i.type === 'event').length,
        کارها: dayItems.filter((i) => i.type === 'task').length,
      };
    });
  }, [items, weekKeys]);

  const statusPieData = useMemo(() => {
    const rows = [
      {
        name: 'ثبت و تاییدشده',
        value: items.filter((i) => i.status === 'approved').length,
      },
      {
        name: 'تکمیل‌شده',
        value: items.filter((i) => i.status === 'completed').length,
      },
      {
        name: 'در انتظار تایید',
        value: items.filter(
          (i) => i.status === 'pending_approval' || i.status === 'reschedule_requested'
        ).length,
      },
      {
        name: 'ردشده',
        value: items.filter((i) => i.status === 'rejected').length,
      },
    ].filter((r) => r.value > 0);
    return rows;
  }, [items]);

  const memberActivity = useMemo(() => {
    return members.map((m) => {
      const created = items.filter((i) => i.createdByUid === m.uid).length;
      const assignedCompleted = items.filter(
        (i) => i.assigneeUid === m.uid && i.status === 'completed'
      ).length;
      const assignedTotal = items.filter((i) => i.assigneeUid === m.uid).length;
      return {
        ...m,
        created,
        assignedCompleted,
        assignedTotal,
      };
    });
  }, [members, items]);

  return (
    <div className="space-y-5">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">جلسات تاییدشده</span>
            <CalendarDays className="h-4 w-4 text-[#1E3A5F]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#1E3A5F] tabular-nums">
            {toPersianDigits(stats.approvedMeetings)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            مجموع زمان: {formatDurationPersian(0, stats.totalMeetingMinutes)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">پیشرفت کارها</span>
            <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0F766E] tabular-nums">
            {toPersianDigits(stats.taskRate)}٪
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {toPersianDigits(stats.completedTasks)} از {toPersianDigits(stats.totalTasks)} کار انجام‌شده
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">در انتظار تصمیم</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-600 tabular-nums">
            {toPersianDigits(stats.pendingCount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">جلسات نیازمند تایید یا تغییر وقت</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">کل فعالیت گروه</span>
            <BarChart3 className="h-4 w-4 text-slate-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0F172A] tabular-nums">
            {toPersianDigits(stats.totalItems)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {toPersianDigits(members.length)} عضو متصل با جیمیل
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Weekly Shamsi Distribution Bar Chart */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-[#0F172A]">توزیع هفتگی جلسات و کارها (شمسی)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              تعداد جلسات و کارهای برنامه‌ریزی‌شده از شنبه تا جمعه هفته جاری
            </p>
          </div>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyBarData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: '#475569', fontFamily: 'Vazirmatn' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'Vazirmatn' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontFamily: 'Vazirmatn',
                    fontSize: '12px',
                    direction: 'rtl',
                  }}
                />
                <Bar dataKey="جلسات" fill="#1E3A5F" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Bar dataKey="کارها" fill="#0D9488" radius={[6, 6, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution Donut Chart */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[#0F172A]">وضعیت کلی برنامه‌ها</h3>
            <p className="text-xs text-slate-500 mt-0.5">تفکیک بر اساس وضعیت تایید و تکمیل</p>
          </div>

          {statusPieData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 min-h-[220px]">
              پس از ثبت اولین جلسه یا کار، نمودار وضعیت نمایش داده می‌شود.
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center">
              <div className="h-52 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {statusPieData.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontFamily: 'Vazirmatn',
                        fontSize: '12px',
                        direction: 'rtl',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs">
                {statusPieData.map((entry, idx) => (
                  <div key={entry.name} className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                    />
                    <span className="text-slate-600">{entry.name}:</span>
                    <span className="font-bold text-[#0F172A] tabular-nums">
                      {toPersianDigits(entry.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Member Contribution Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-[#0F172A] mb-3">عملکرد اعضای گروه</h3>
        <div className="divide-y divide-slate-100">
          {memberActivity.map((m) => (
            <div
              key={m.uid}
              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0F172A] truncate">{m.displayName}</p>
                <p className="text-xs text-slate-500">
                  {m.role === 'admin' ? 'سرپرست گروه' : 'همکار و عضو'}
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
                <div className="text-left">
                  <p className="text-slate-400">ثبت‌شده</p>
                  <p className="font-bold text-[#1E3A5F]">{toPersianDigits(m.created)} مورد</p>
                </div>
                <div className="text-left">
                  <p className="text-slate-400">تکمیل‌شده</p>
                  <p className="font-bold text-[#0F766E]">
                    {toPersianDigits(m.assignedCompleted)} از {toPersianDigits(m.assignedTotal)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
