import React, { useState } from 'react';
import {
  CalendarDays,
  BellRing,
  Users,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  Mail,
  Lock,
  User as UserIcon,
  Server,
  ChevronDown,
  ChevronUp,
  Check,
} from 'lucide-react';
import {
  getCustomSyncServerUrl,
  isBundledAndroidApp,
  testSyncServerUrl,
} from '../services/apiService';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  onLogin: (params: { email: string; password: string }) => Promise<void>;
  onGoogleLogin?: () => Promise<void>;
  onRegister: (params: { displayName: string; email: string; password: string }) => Promise<void>;
  onChangeSyncServer?: (url: string) => void;
  errorMessage: string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onLogin,
  onRegister,
  onGoogleLogin,
  onChangeSyncServer,
  errorMessage,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [heroLoaded, setHeroLoaded] = useState(true);
  const [emblemLoaded, setEmblemLoaded] = useState(true);

  // Optional sync server toggle (only shown inside standalone Android APK)
  const isAndroidApk = isBundledAndroidApp();
  const [showSyncSettings, setShowSyncSettings] = useState(false);
  const [syncUrlInput, setSyncUrlInput] = useState(() => getCustomSyncServerUrl());
  const [testingSync, setTestingSync] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const cleanedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setLocalError('لطفاً یک آدرس ایمیل معتبر وارد کنید.');
      return;
    }
    if (password.length < 6) {
      setLocalError('رمز عبور باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (mode === 'register' && displayName.trim().length < 2) {
      setLocalError('لطفاً نام و نام خانوادگی خود را وارد کنید (حداقل ۲ حرف).');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await onRegister({
          displayName: displayName.trim(),
          email: cleanedEmail,
          password,
        });
      } else {
        await onLogin({
          email: cleanedEmail,
          password,
        });
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'عملیات با خطا مواجه شد.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSubmit = async () => {
    setLocalError(null);
    if (!onGoogleLogin) {
      setLocalError('ورود با گوگل در این نسخه فعال نشده است.');
      return;
    }
    setSubmitting(true);
    try {
      await onGoogleLogin();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'ورود با گوگل ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSyncServer = async () => {
    setSyncMessage(null);
    const cleaned = syncUrlInput.trim().replace(/\/+$/, '');
    if (!cleaned) {
      onChangeSyncServer?.('');
      setSyncMessage({ tone: 'ok', text: 'حالت مستقل روی گوشی فعال شد.' });
      return;
    }
    setTestingSync(true);
    try {
      await testSyncServerUrl(cleaned);
      onChangeSyncServer?.(cleaned);
      setSyncMessage({ tone: 'ok', text: 'اتصال به سرور همگام‌سازی برقرار شد.' });
    } catch (err) {
      setSyncMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'امکان اتصال به این نشانی وجود ندارد.',
      });
    } finally {
      setTestingSync(false);
    }
  };

  const displayedError = localError || errorMessage;

  // Native Google sign-in is intentionally limited to the installed Android APK.
  // The web/PWA keeps its existing email/password flow.
  if (isAndroidApk) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col" dir="rtl">
        <header className="w-full max-w-3xl mx-auto flex items-center gap-3 px-5 py-5">
          {emblemLoaded ? (
            <img
              src="/src/assets/images/hamzaman_brand_emblem_1795937813755.jpg"
              alt="لوگوی هم‌زمان"
              onError={() => setEmblemLoaded(false)}
              className="h-11 w-11 rounded-xl object-cover shadow-xs"
            />
          ) : (
            <div className="h-11 w-11 rounded-xl bg-[#1E3A5F] text-white flex items-center justify-center font-bold text-lg">هـ</div>
          )}
          <span className="text-xl font-extrabold text-[#1E3A5F]">هم‌زمان</span>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-6">
          <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            <p className="text-xs font-semibold text-[#0D9488]">مدیریت جلسات، کارها و رویدادها</p>
            <h1 className="mt-2 text-2xl font-extrabold text-[#0F172A]">ورود به هم‌زمان</h1>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              برای ورود امن، حساب گوگل خود را انتخاب کنید. حساب‌های قبلی این گوشی با همان نشانی ایمیل حفظ می‌شوند.
            </p>

            {displayedError && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 leading-relaxed">
                {displayedError}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSubmit}
              disabled={submitting}
              className="mt-6 w-full min-h-[54px] rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-[#1E293B] font-bold text-sm flex items-center justify-center gap-3 transition-colors shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" />
              ) : (
                <span className="text-xl font-extrabold" aria-hidden="true">
                  <span className="text-[#4285F4]">G</span>
                </span>
              )}
              <span>{submitting ? 'در حال اتصال به گوگل...' : 'ورود با حساب گوگل'}</span>
            </button>

            <p className="mt-4 text-center text-[11px] leading-6 text-slate-500">
              احراز هویت مستقیماً با سرویس گوگل اندروید انجام می‌شود و از Firebase Authentication استفاده نمی‌شود.
            </p>

            <div className="mt-6 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowSyncSettings((prev) => !prev)}
                className="w-full min-h-[40px] flex items-center justify-between text-xs font-semibold text-slate-500 hover:text-[#1E3A5F] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-[#0D9488]" />
                  {getCustomSyncServerUrl() ? 'تنظیمات سرور همگام‌سازی' : 'تنظیم سرور همگام‌سازی (اختیاری)'}
                </span>
                {showSyncSettings ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showSyncSettings && (
                <div className="mt-3 space-y-2.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    در حالت پیش‌فرض اطلاعات روی همین گوشی ذخیره می‌شود. برای همگام‌سازی چند دستگاه، نشانی سرور مشترک را وارد کنید.
                  </p>
                  <input
                    type="url"
                    dir="ltr"
                    value={syncUrlInput}
                    onChange={(e) => setSyncUrlInput(e.target.value)}
                    placeholder="https://your-server-url"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-left text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                  />
                  {syncMessage && (
                    <p className={`text-[11px] font-medium ${syncMessage.tone === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
                      {syncMessage.text}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={testingSync}
                    onClick={handleSaveSyncServer}
                    className="w-full min-h-[40px] rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {testingSync ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>{syncUrlInput.trim() ? 'تست و اتصال به سرور' : 'بازگشت به حالت مستقل'}</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </main>
      </div>
    );
  }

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

        {!isAndroidApk && <PWAInstallButton />}
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-5 py-4 lg:py-8">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Right column (RTL first): Email & Password Auth Card */}
          <div className="lg:col-span-6 flex flex-col justify-center bg-white rounded-3xl border border-slate-200 p-6 sm:p-9">
            <p className="text-xs font-semibold text-[#0D9488]">
              مدیریت هماهنگ جلسات · کارها · رویدادها
            </p>
            <h1
              className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-[#0F172A] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              هماهنگی بی‌وقفه بین همکاران و افراد در تقویم شمسی
            </h1>
            <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              با ایمیل و رمز عبور وارد شوید، گروه بسازید و سایر افراد را با ایمیل دعوت کنید. دعوت‌نامه‌ها پس از پذیرش فرد مقابل به گروه متصل می‌شوند.
            </p>

            {/* Mode Switcher: Login / Register */}
            <div className="mt-6 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLocalError(null);
                }}
                className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#1E3A5F] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                ورود به حساب
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setLocalError(null);
                }}
                className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#1E3A5F] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                ثبت‌نام جدید
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-display-name"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    نام و نام خانوادگی
                  </label>
                  <div className="relative">
                    <UserIcon className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-display-name"
                      type="text"
                      required
                      maxLength={100}
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="مثلاً: سارا محمدی"
                      className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-[#F8FAFC] pr-10 pl-4 text-sm text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  آدرس ایمیل
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    dir="ltr"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-[#F8FAFC] pr-10 pl-4 text-sm text-left text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  رمز عبور
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    dir="ltr"
                    minLength={6}
                    maxLength={128}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="حداقل ۶ کاراکتر"
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-[#F8FAFC] pr-10 pl-12 text-sm text-left text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                    className="absolute left-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {displayedError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 leading-relaxed">
                  {displayedError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[50px] rounded-2xl bg-[#1E3A5F] hover:bg-[#162C49] active:scale-[0.99] text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>{mode === 'register' ? 'در حال ساخت حساب...' : 'در حال ورود...'}</span>
                  </>
                ) : (
                  <span>{mode === 'register' ? 'ثبت‌نام و ورود به هم‌زمان' : 'ورود با ایمیل'}</span>
                )}
              </button>

              <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500 pt-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>ذخیره امن نشست برای ماندگاری ورود پس از بستن برنامه</span>
              </p>
            </form>

            {/* Optional Remote Sync Server setting (visible only on bundled Android APK) */}
            {isAndroidApk && onChangeSyncServer && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSyncSettings((prev) => !prev)}
                  className="w-full min-h-[40px] flex items-center justify-between text-xs font-semibold text-slate-500 hover:text-[#1E3A5F] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Server className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>
                      {getCustomSyncServerUrl()
                        ? 'متصل به سرور همگام‌سازی'
                        : 'حالت مستقل روی گوشی (تنظیم سرور اختیاری)'}
                    </span>
                  </span>
                  {showSyncSettings ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {showSyncSettings && (
                  <div className="mt-3 space-y-2.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      به‌صورت پیش‌فرض اپلیکیشن بدون نیاز به سرور خارجی روی گوشی اجرا می‌شود. اگر می‌خواهید دو گوشی جداگانه زنده همگام شوند، نشانی سرور مشترک را وارد کنید:
                    </p>
                    <input
                      type="url"
                      dir="ltr"
                      value={syncUrlInput}
                      onChange={(e) => setSyncUrlInput(e.target.value)}
                      placeholder="https://your-server-url"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-left text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                    />
                    {syncMessage && (
                      <p
                        className={`text-[11px] font-medium ${
                          syncMessage.tone === 'ok' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {syncMessage.text}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={testingSync}
                      onClick={handleSaveSyncServer}
                      className="w-full min-h-[40px] rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      {testingSync ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      <span>
                        {syncUrlInput.trim() ? 'تست و اتصال به سرور' : 'بازگشت به حالت مستقل'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Concise Feature Highlights */}
            <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1E3A5F]/8 text-[#1E3A5F]">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#0F172A]">تقویم کامل شمسی</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">ساعات آزاد و بدون تداخل</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D9488]/10 text-[#0F766E]">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#0F172A]">دعوت با ایمیل</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">با تایید پذیرش عضو جدید</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <BellRing className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#0F172A]">یادآور و اعلان</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">هشدار پیش از شروع جلسه</p>
                </div>
              </div>
            </div>
          </div>

          {/* Left column (RTL second): Architectural Hero Visual */}
          <div className="lg:col-span-6 relative rounded-3xl overflow-hidden border border-slate-200 min-h-[240px] lg:min-h-full bg-[#1E3A5F]">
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
                تجربه روان روی اندروید و وب · بدون نیاز به حساب گوگل
              </p>
              <h2 className="mt-2 text-xl sm:text-2xl font-bold leading-snug">
                برنامه‌ریزی مشترک برای همکاران، تیم‌ها و افراد
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed max-w-md">
                همه جلسات، کارهای روزانه، ساعات آزاد و یادآورها را در یک تقویم شمسی یکپارچه همیشه در جیب خود داشته باشید.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
