import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
  onInstalled?: () => void;
}

export function PWAInstallButton({
  variant = 'header',
  onInstalled,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <p className="text-xs font-medium text-[#34D399]">
          برنامه هم‌اکنون روی این دستگاه نصب شده است.
        </p>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok && onInstalled) onInstalled();
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'card'
      ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] active:scale-[0.99] whitespace-nowrap shrink-0'
      : 'inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] active:scale-[0.99] whitespace-nowrap shrink-0';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        {variant === 'card' ? (
          <Smartphone className="h-4 w-4" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        <span>{variant === 'card' ? 'نصب روی گوشی' : 'نصب برنامه'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#233252] bg-[#131C31] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="pwa-guide-title" className="text-base font-semibold text-white">
                نصب مستقیم روی گوشی (بدون Termux)
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="بستن راهنما"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#3B82F6] hover:text-white shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm leading-relaxed text-[#CBD5E1]">
                <li>
                  ۱. این صفحه را در مرورگر <strong className="text-white">Safari</strong> باز کنید.
                </li>
                <li className="flex items-start gap-2">
                  <span>
                    ۲. دکمه <strong className="text-white">Share</strong> (آیکون مربع و فلش رو به بالا) را لمس کنید.
                  </span>
                  <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
                </li>
                <li>
                  ۳. گزینه <strong className="text-white">Add to Home Screen</strong> را انتخاب کنید و سپس <strong className="text-white">Add</strong> را بزنید.
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm leading-relaxed text-[#CBD5E1]">
                <li>
                  ۱. لینک برنامه را مستقیم در مرورگر <strong className="text-white">{isAndroid ? 'Chrome گوشی' : 'Chrome یا Edge'}</strong> باز کنید (اگر داخل پیش‌نمایش هستید، آدرس اصلی را باز کنید).
                </li>
                <li>
                  ۲. منوی سه نقطه بالای مرورگر را لمس کنید.
                </li>
                <li>
                  ۳. گزینه <strong className="text-white">Install app</strong> یا <strong className="text-white">Add to Home screen</strong> را بزنید تا آیکون برنامه روی صفحه اصلی اضافه شود.
                </li>
              </ol>
            )}

            <p className="mt-4 border-t border-[#1E2B45] pt-3 text-xs leading-relaxed text-[#94A3B8]">
              پس از نصب، برنامه تمام‌صفحه مانند اپلیکیشن بومی اجرا می‌شود و تاریخچه اسکن‌ها، قالب VLESS و ساخت کد QR بدون نیاز به Termux و حتی در حالت آفلاین در دسترس است.
            </p>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#1E2B45] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#3B82F6]"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
}
