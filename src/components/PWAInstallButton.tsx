import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0D9488]/30 bg-[#0D9488]/10 text-[#0F766E] hover:bg-[#0D9488]/15 transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
          compact ? 'px-2.5 py-1.5 text-xs font-semibold' : 'px-3.5 py-2 text-xs font-semibold'
        }`}
        aria-label="نصب نسخه اندروید و موبایل"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{compact ? 'نصب اپ' : 'نصب روی گوشی'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1E3A5F] text-white">
                  <Smartphone className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-[#0F172A]">نصب اپلیکیشن هم‌زمان</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label="بستن"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-600 leading-relaxed list-decimal pr-5">
                <li>در مرورگر Safari دکمه <strong>Share</strong> (اشتراک‌گذاری) را در پایین صفحه لمس کنید.</li>
                <li>گزینه <strong>Add to Home Screen</strong> (افزودن به صفحه اصلی) را انتخاب کنید.</li>
                <li>روی <strong>Add</strong> بزنید تا هم‌زمان مانند یک اپلیکیشن مستقل روی گوشی نصب شود.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-600 leading-relaxed list-decimal pr-5">
                <li>در مرورگر Chrome گوشی اندروید، منوی سه‌نقطه بالا را لمس کنید.</li>
                <li>گزینه <strong>نصب برنامه (Install App)</strong> یا <strong>Add to Home screen</strong> را بزنید.</li>
                <li>اپلیکیشن تمام‌صفحه هم‌زمان با آیکون اختصاصی روی صفحه اصلی اندروید شما اضافه می‌شود.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#1E3A5F] py-3 text-sm font-semibold text-white hover:bg-[#162C49] transition-colors min-h-[44px]"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 right-4 sm:right-auto sm:left-6 z-50 flex items-center gap-2.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>حالت آفلاین — داده‌های ذخیره‌شده نمایش داده می‌شوند.</span>
    </div>
  );
};
