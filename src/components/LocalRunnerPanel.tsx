import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Package,
  Terminal,
} from 'lucide-react';
import { generateLocalPythonScript } from '../lib/pythonScript';
import { generateAndroidProjectZip } from '../lib/androidProject';
import { PWAInstallButton } from './PWAInstallButton';

interface LocalRunnerPanelProps {
  template: string;
  onCopy: (text: string, message?: string) => void;
  onDownloadScript: () => void;
  onNotify: (message: string) => void;
}

const TERMUX_CMD = 'pkg install python -y && python webapp.py';

export function LocalRunnerPanel({
  template,
  onCopy,
  onDownloadScript,
  onNotify,
}: LocalRunnerPanelProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [showPythonScript, setShowPythonScript] = useState(false);
  const [isBuildingZip, setIsBuildingZip] = useState(false);

  const pythonCode = useMemo(() => generateLocalPythonScript(template), [template]);

  const handleDownloadAndroidZip = async () => {
    setIsBuildingZip(true);
    try {
      const blob = await generateAndroidProjectZip(template);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cloudflare-vless-android-apk.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify('پکیج کامل پروژه اندروید (APK) دانلود شد.');
    } catch {
      onNotify('ساخت فایل ZIP پروژه اندروید انجام نشد.');
    } finally {
      setIsBuildingZip(false);
    }
  };

  const handleCopyCode = () => {
    onCopy(pythonCode, 'کد کامل webapp.py کپی شد.');
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyCmd = () => {
    onCopy(TERMUX_CMD, 'دستور اجرای Termux کپی شد.');
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* 1. Native Android APK Kit (True SIM-Card Scanning, No Termux) */}
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#1E2B45] pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#34D399]">
              پیشنهادی برای اسکن واقعی روی سیم‌کارت (بدون Termux)
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">
              ساخت اپلیکیشن اندروید (APK) با اسکنر بومی SSLSocket + SNI
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#94A3B8]">
              این پکیج شامل پروژه کامل اندروید (Kotlin + Coroutines + WebView بومی) به‌همراه قالب VLESS فعلی شما و فایل ساخت خودکار GitHub Actions است. بعد از نصب APK روی گوشی، تمام اسکن‌ها مستقیم روی اینترنت سیم‌کارت خودتان و بدون نیاز به Termux یا سرور خارجی انجام می‌شود.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadAndroidZip}
            disabled={isBuildingZip}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#10B981] px-5 py-2.5 text-sm font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] disabled:opacity-60 whitespace-nowrap"
          >
            <Package className="h-4 w-4" />
            {isBuildingZip ? 'در حال ساخت ZIP...' : 'دانلود پکیج APK (.zip)'}
          </button>
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-[#60A5FA]">گام ۱ · دریافت پروژه</p>
            <h3 className="mt-1 text-sm font-semibold text-white">آپلود در یک مخزن GitHub</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
              فایل ZIP را استخراج کنید و تمام پوشه‌ها (شامل پوشه{' '}
              <span className="font-mono text-[#CBD5E1]" dir="ltr">
                .github/workflows
              </span>
              ) را در یک Repository جدید در GitHub قرار دهید.
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#60A5FA]">گام ۲ · ساخت ابری رایگان</p>
            <h3 className="mt-1 text-sm font-semibold text-white">دریافت فایل app-debug.apk</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
              در GitHub وارد تب Actions شوید؛ پس از حدود ۲ دقیقه بدون نیاز به Android Studio، فایل{' '}
              <span className="font-mono text-[#CBD5E1]" dir="ltr">
                app-debug.apk
              </span>{' '}
              آماده دانلود و نصب روی گوشی است.
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#60A5FA]">گام ۳ · اسکن و ایمپورت</p>
            <h3 className="mt-1 text-sm font-semibold text-white">اتصال یکجا به v2rayNG</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
              فیلترشکن را خاموش کنید، داخل اپلیکیشن اسکن را بزنید تا مستقیم روی سیم‌کارت IPv4/IPv6 اسکن شود و با دکمه «باز کردن v2rayNG» کانفیگ‌ها را ایمپورت کنید.
            </p>
          </div>
        </div>

        <p className="mt-5 border-t border-[#1E2B45] pt-4 text-xs leading-relaxed text-[#94A3B8]">
          فایل‌های اصلی داخل پکیج:{' '}
          <span className="font-mono text-[#CBD5E1]" dir="ltr">
            ScannerEngine.kt · MainActivity.kt · scanner.html · build.gradle.kts · .github/workflows/build-apk.yml
          </span>
        </p>
      </section>

      {/* 2. Instant Phone Install via PWA */}
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#1E2B45] pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <img
              src="/pwa-192x192.png"
              alt="آیکون اسکنر کلودفلر"
              className="h-12 w-12 shrink-0 rounded-xl object-cover"
            />
            <div className="max-w-xl">
              <h2 className="text-base font-semibold text-white">
                نصب فوری وب‌اپلیکیشن (PWA) روی اندروید و آیفون
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                بدون نیاز به ساخت APK یا Termux روی صفحه اصلی گوشی نصب می‌شود. مناسب برای استفاده سریع، دسترسی آفلاین به تاریخچه اسکن‌ها، قالب VLESS و ساخت کد QR (اسکن داخل PWA از شبکه سرور انجام می‌گیرد).
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <PWAInstallButton
              variant="card"
              onInstalled={() => onNotify('برنامه با موفقیت روی دستگاه نصب شد.')}
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 text-xs text-[#94A3B8] sm:grid-cols-2">
          <p>
            <strong className="text-[#E2E8F0]">اندروید (Chrome):</strong> دکمه «نصب روی گوشی» را بزنید یا از منوی سه‌نقطه گزینه Install app را انتخاب کنید.
          </p>
          <p>
            <strong className="text-[#E2E8F0]">آیفون (Safari):</strong> دکمه Share را لمس کنید و گزینه Add to Home Screen را بزنید.
          </p>
        </div>
      </section>

      {/* 3. Optional Python Local Script */}
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">
              اسکریپت اختیاری پایتون (webapp.py) برای کامپیوتر / هات‌اسپات / Termux
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              اگر بخواهید اسکن سیم‌کارت را از طریق هات‌اسپات کامپیوتر یا Termux اجرا کنید، فایل آماده با قالب فعلی شما اینجا قرار دارد.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onDownloadScript}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#233252] bg-[#0B1222] px-4 py-2 text-xs font-medium text-white transition-colors hover:border-[#3B82F6] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              دانلود webapp.py
            </button>
            <button
              type="button"
              onClick={() => setShowPythonScript((v) => !v)}
              aria-expanded={showPythonScript}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#233252] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
            >
              {showPythonScript ? 'بستن کد' : 'نمایش کد'}
              {showPythonScript ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {showPythonScript && (
          <div className="mt-5 space-y-4 border-t border-[#1E2B45] pt-5">
            <div className="flex flex-col gap-3 rounded-xl border border-[#1E2B45] bg-[#0B1222] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-2.5 text-[#E2E8F0]">
                <Terminal className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                <code className="truncate font-mono text-xs sm:text-sm" dir="ltr">
                  {TERMUX_CMD}
                </code>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCmd}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#233252] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
                >
                  {copiedCmd ? (
                    <Check className="h-3.5 w-3.5 text-[#34D399]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedCmd ? 'کپی شد' : 'کپی دستور'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#1E2B45] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#3B82F6] whitespace-nowrap shrink-0"
                >
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-[#34D399]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedCode ? 'کپی شد' : 'کپی کد'}
                </button>
              </div>
            </div>

            <div className="max-h-[400px] overflow-auto rounded-xl border border-[#1E2B45] bg-[#0B1222] p-4">
              <pre className="font-mono text-[12px] leading-relaxed text-[#CBD5E1]" dir="ltr">
                <code>{pythonCode}</code>
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
