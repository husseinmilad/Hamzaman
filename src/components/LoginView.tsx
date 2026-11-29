import React, { useState } from 'react';
import {
  CalendarDays,
  BellRing,
  Users,
  ShieldCheck,
  Loader2,
  Copy,
  Check,
  Info,
} from 'lucide-react';
import type { AuthConfig } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  authConfig: AuthConfig | null;
  onSignIn: () => Promise<void>;
  errorMessage: string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({
  authConfig,
  onSignIn,
  errorMessage,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [heroLoaded, setHeroLoaded] = useState(true);
  const [emblemLoaded, setEmblemLoaded] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyCallback = async () => {
    if (!authConfig?.callbackUrl) return;
    try {
      await navigator.clipboard.writeText(authConfig.callbackUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col" dir="rtl">
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          {emblemLoaded ? (
            <img
              src="/src/assets/images/hamzaman_brand_emblem_1795937813755.jpg"
              alt="لوگوی هم‌زمان"
              referrerPolicy="no-referrer"
              onError={() => setEmblemLoaded(false)}
              className="h-10 w-10 rounded-xl object-cover shadow-xs"
            />
          ) : (
            <div className="h-10 w-10 rounded-xl bg-[#1E3A5F] text-white flex items-center justify-center font-bold text-lg">
              هـ
            </div>
          )}
          <span className="text-xl font-extrabold tracking-tight text-[#1E3A5F] whitespace-nowrap">
            هم‌زمان
          </span>
        </div>

        <PWAInstallButton />
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-6 lg:py-10">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Right column (RTL first): Login & Value Prop */}
          <div className="lg:col-span-6 flex flex-col justify-center bg-white rounded-3xl border border-slate-200 p-6 sm:p-10">
            <p className="text-xs font-semibold text-[#0D9488] tracking-normal">
              مدیریت هماهنگ جلسات · کارها · رویدادها
            </p>
            <h1
              className="mt-3 text-2xl sm:text-4xl font-extrabold text-[#0F172A] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              هماهنگی بی‌وقفه بین همکاران و افراد در تقویم شمسی
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
              با حساب جیمیل خود وارد شوید، گروه کاری یا شخصی بسازید و همکاران، تیم یا اطرافیان خود را با آدرس جیمیل دعوت کنید. هر جلسه، رویداد یا کاری که ثبت شود، در همان لحظه با اعلان زنده روی گوشی دیگر اعضا ظاهر می‌شود.
            </p>

            <div className="mt-7 space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1E3A5F]/8 text-[#1E3A5F]">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    تقویم کامل شمسی و ساعات آزاد مشترک
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    مشاهده بازه‌های آزاد گروه و تعیین وقت جلسه یا رویداد بدون تداخل زمانی.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D9488]/10 text-[#0F766E]">
                  <BellRing className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    اعلان زنده روی گوشی و یادآور پیش از شروع
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    ثبت مستقیم برنامه بین همکاران (یا با تایید سرپرست در صورت فعال‌سازی) همراه با ارسال آنی اعلان.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    اتصال مستقیم افراد با جیمیل (بدون وابستگی به Firebase)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    ورود مستقیم با Google OAuth از طریق آدرس اپلیکیشن و همگام‌سازی لحظه‌ای روی سرور اختصاصی.
                  </p>
                </div>
              </div>
            </div>

            {errorMessage && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 leading-relaxed">
                {errorMessage}
              </div>
            )}

            {authConfig && !authConfig.googleConfigured && (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900 space-y-2">
                <div className="flex items-center gap-1.5 font-bold">
                  <Info className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>راهنمای اتصال مستقیم به Google OAuth</span>
                </div>
                <p className="leading-relaxed text-amber-800">
                  برای فعال‌سازی دکمه ورود با گوگل، نشانی بازگشت زیر را در Google Cloud Console ثبت کنید و مقادیر{' '}
                  <code className="font-mono font-bold">GOOGLE_CLIENT_ID</code> و{' '}
                  <code className="font-mono font-bold">GOOGLE_CLIENT_SECRET</code> را در تنظیمات Secrets اضافه کنید:
                </p>
                <div className="flex items-center gap-2 bg-white border border-amber-200 rounded-xl px-3 py-2">
                  <code
                    className="flex-1 text-[11px] font-mono text-slate-700 truncate text-left"
                    dir="ltr"
                  >
                    {authConfig.callbackUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyCallback}
                    className="min-h-[32px] px-2.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedUrl ? 'کپی شد' : 'کپی'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="mt-7">
              <button
                type="button"
                onClick={handleLogin}
                disabled={signingIn}
                className="w-full min-h-[52px] rounded-2xl bg-[#1E3A5F] hover:bg-[#162C49] active:scale-[0.99] text-white font-bold text-sm sm:text-base flex items-center justify-center gap-3 transition-all shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>در حال اتصال به حساب گوگل...</span>
                  </>
                ) : (
                  <>
                    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#FFFFFF"
                        d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.04 3.06v2.54h3.3c1.93-1.78 3.04-4.4 3.04-7.5 0-.28-.03-.56-.07-.83z"
                      />
                      <path
                        fill="#E2E8F0"
                        d="M12.17 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.54c-.91.61-2.08.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H3.03v2.62C4.71 19.72 8.17 22 12.17 22z"
                      />
                      <path
                        fill="#CBD5E1"
                        d="M6.43 13.75a6.03 6.03 0 0 1 0-3.5V7.63H3.03a10 10 0 0 0 0 8.74l3.4-2.62z"
                      />
                      <path
                        fill="#14B8A6"
                        d="M12.17 6.03c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.24 2.99 14.92 2 12.17 2 8.17 2 4.71 4.28 3.03 7.63l3.4 2.62c.81-2.42 3.07-4.22 5.74-4.22z"
                      />
                    </svg>
                    <span>ورود با حساب گوگل (جیمیل)</span>
                  </>
                )}
              </button>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>اتصال مستقیم Google OAuth 2.0 بدون Firebase</span>
              </p>
            </div>
          </div>

          {/* Left column (RTL second): Architectural Hero Visual */}
          <div className="lg:col-span-6 relative rounded-3xl overflow-hidden border border-slate-200 min-h-[280px] lg:min-h-full bg-[#1E3A5F]">
            {heroLoaded ? (
              <img
                src="/src/assets/images/hamzaman_login_hero_1795937816079.jpg"
                alt="فضای همکاری و جلسات هم‌زمان"
                referrerPolicy="no-referrer"
                onError={() => setHeroLoaded(false)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#1E3A5F] via-[#163252] to-[#0F766E]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/30 to-transparent flex flex-col justify-end p-6 sm:p-8 text-white">
              <p className="text-xs font-medium text-teal-300">
                تجربه بومی موبایل · قابل نصب روی اندروید
              </p>
              <h2 className="mt-2 text-xl sm:text-2xl font-bold leading-snug">
                برنامه‌ریزی مشترک برای همکاران، تیم‌ها و افراد
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed max-w-md">
                همه جلسات، کارهای روزانه، ساعات آزاد و اعلان‌های لحظه‌ای را در یک تقویم شمسی یکپارچه همیشه در جیب خود داشته باشید.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
