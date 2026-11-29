import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = 'خطای غیرمنتظره‌ای در برنامه رخ داد.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        if (String(parsed.error).includes('Quota exceeded')) {
          readable = 'سهمیه روزانه پایگاه‌داده به پایان رسیده است. فردا مجدداً تمدید خواهد شد.';
        } else if (String(parsed.error).includes('permission')) {
          readable = 'دسترسی لازم برای انجام این عملیات وجود ندارد. لطفاً عضویت و نقش خود را بررسی کنید.';
        } else {
          readable = String(parsed.error);
        }
      }
    } catch {
      if (error.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-6" dir="rtl">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-[#0F172A]">مشکلی پیش آمد</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#162C49] transition-colors min-h-[44px]"
            >
              <RefreshCw className="h-4 w-4" />
              بارگذاری مجدد برنامه
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
