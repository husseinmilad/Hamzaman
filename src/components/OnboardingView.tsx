import React, { useState } from 'react';
import {
  Briefcase,
  Check,
  Clock,
  Loader2,
  LogOut,
  Mail,
  Plus,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser, Invitation, MemberRole } from '../types';
import { toPersianDigits } from '../utils/jalali';

interface OnboardingViewProps {
  user: AuthUser;
  incomingInvites: Invitation[];
  onCreateWorkgroup: (params: {
    name: string;
    description: string;
    role: MemberRole;
    workStartHour: number;
    workEndHour: number;
    requireApproval: boolean;
  }) => Promise<void>;
  onAcceptInvite: (invite: Invitation) => Promise<void>;
  onDeclineInvite: (inviteId: string) => Promise<void>;
  onSignOut: () => void;
  onCancel?: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  user,
  incomingInvites,
  onCreateWorkgroup,
  onAcceptInvite,
  onDeclineInvite,
  onSignOut,
  onCancel,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [requireApproval, setRequireApproval] = useState(false);
  const [workStartHour, setWorkStartHour] = useState(8);
  const [workEndHour, setWorkEndHour] = useState(20);
  const [submitting, setSubmitting] = useState(false);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('لطفاً نام گروه را وارد کنید (حداقل ۲ حرف).');
      return;
    }
    if (workEndHour <= workStartHour) {
      setError('ساعت پایان باید بعد از ساعت شروع باشد.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateWorkgroup({
        name: name.trim(),
        description: description.trim(),
        role: 'admin',
        workStartHour,
        workEndHour,
        requireApproval,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ساخت گروه. لطفاً دوباره تلاش کنید.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccept = async (inv: Invitation) => {
    setBusyInviteId(inv.id);
    try {
      await onAcceptInvite(inv);
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleDecline = async (inviteId: string) => {
    setBusyInviteId(inviteId);
    try {
      await onDeclineInvite(inviteId);
    } finally {
      setBusyInviteId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-6 px-4 sm:px-6 flex flex-col items-center justify-center" dir="rtl">
      <div className="w-full max-w-2xl space-y-6">
        {/* Top account bar */}
        <div className="flex items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-[#1E3A5F] text-white flex items-center justify-center font-bold shrink-0">
                {user.displayName.charAt(0)}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#0F172A] truncate">{user.displayName}</p>
              <p className="text-xs text-slate-500 truncate" dir="ltr">
                {user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                بازگشت
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {/* Pending Email Invitations */}
        {incomingInvites.length > 0 && (
          <section className="bg-white rounded-3xl border border-[#0D9488]/40 p-5 sm:p-6">
            <div className="flex items-center gap-2.5 text-[#0F766E]">
              <Mail className="h-5 w-5" />
              <h2 className="text-base font-bold">
                دعوت‌نامه‌های ارسال‌شده به ایمیل شما ({toPersianDigits(incomingInvites.length)})
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              برای اتصال فوری به همکاران و افراد و مشاهده جلسات و اعلان‌های مشترک، دعوت‌نامه را بپذیرید.
            </p>

            <div className="mt-4 divide-y divide-slate-100">
              {incomingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">{inv.groupName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      دعوت از طرف {inv.senderName} · نقش شما:{' '}
                      <strong className="text-[#1E3A5F]">
                        {inv.role === 'admin' ? 'سرپرست گروه' : 'همکار / عضو'}
                      </strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyInviteId === inv.id}
                      onClick={() => handleAccept(inv)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] px-4 py-2 text-xs font-bold text-white transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {busyInviteId === inv.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      <span>قبول و اتصال</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyInviteId === inv.id}
                      onClick={() => handleDecline(inv.id)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                      <span>رد</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Create New Workgroup Form */}
        <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1E3A5F] text-white shrink-0">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                ساخت گروه هماهنگی جدید
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                گروه کاری، پروژه‌ای یا شخصی بسازید و همکاران یا افراد دیگر را با ایمیل دعوت کنید.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                نام گروه
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثلاً: تیم فنی محصول، هماهنگی همکاران، پروژه جدید یا دفتر مدیریت"
                className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                توضیحات کوتاه (اختیاری)
              </label>
              <input
                type="text"
                maxLength={250}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="مثلاً: ثبت جلسات مشترک، قرارهای کاری و پیگیری کارها بین اعضا"
                className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                شیوه هماهنگی در این گروه چگونه باشد؟
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRequireApproval(false)}
                  className={`text-right rounded-2xl border p-4 transition-all min-h-[86px] cursor-pointer ${
                    !requireApproval
                      ? 'border-[#0D9488] bg-[#0D9488]/6'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0F172A]">هماهنگی آزاد بین همکاران</span>
                    <Users
                      className={`h-4 w-4 ${!requireApproval ? 'text-[#0D9488]' : 'text-slate-300'}`}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    هر عضو مستقیماً جلسه، رویداد و کار ثبت می‌کند و اعلان فوری برای سایر اعضا ارسال می‌شود.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setRequireApproval(true)}
                  className={`text-right rounded-2xl border p-4 transition-all min-h-[86px] cursor-pointer ${
                    requireApproval
                      ? 'border-[#1E3A5F] bg-[#1E3A5F]/5'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0F172A]">با تایید سرپرست گروه</span>
                    <ShieldCheck
                      className={`h-4 w-4 ${requireApproval ? 'text-[#1E3A5F]' : 'text-slate-300'}`}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    جلسات ثبت‌شده توسط اعضا ابتدا برای تایید یا تغییر زمان به سرپرست اعلان می‌شوند.
                  </p>
                </button>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-2">
                <Clock className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>بازه ساعات کاری روزانه (برای محاسبه ساعات خالی گروه)</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-slate-500 mb-1">شروع روز</span>
                  <select
                    value={workStartHour}
                    onChange={(e) => setWorkStartHour(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm tabular-nums text-[#0F172A]"
                  >
                    {Array.from({ length: 15 }, (_, i) => i + 5).map((h) => (
                      <option key={h} value={h}>
                        ساعت {toPersianDigits(h < 10 ? `0${h}:00` : `${h}:00`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500 mb-1">پایان روز</span>
                  <select
                    value={workEndHour}
                    onChange={(e) => setWorkEndHour(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm tabular-nums text-[#0F172A]"
                  >
                    {Array.from({ length: 14 }, (_, i) => i + 10).map((h) => (
                      <option key={h} value={h}>
                        ساعت {toPersianDigits(h < 10 ? `0${h}:00` : `${h}:00`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[50px] rounded-2xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Plus className="h-5 w-5" />
              )}
              <span>ایجاد گروه و ورود به تقویم</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
