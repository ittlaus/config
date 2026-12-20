import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, X } from 'lucide-react';
import type { ScanResultItem } from '../lib/vless';

interface QrModalProps {
  item: ScanResultItem | null;
  onClose: () => void;
  onCopy: (text: string, message?: string) => void;
}

export function QrModal({ item, onClose, onCopy }: QrModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!item) {
      setDataUrl(null);
      setError(null);
      return;
    }

    let cancelled = false;
    QRCode.toDataURL(item.config, {
      width: 280,
      margin: 2,
      color: {
        dark: '#0B1120',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('ساخت تصویر QR برای این کانفیگ انجام نشد.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, onClose]);

  if (!item) return null;

  const handleCopy = () => {
    onCopy(item.config, 'لینک کانفیگ کپی شد.');
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#233252] bg-[#131C31] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="qr-modal-title" className="text-base font-semibold text-white">
              اسکن با v2rayNG
            </h2>
            <p className="mt-0.5 truncate font-mono text-xs text-[#94A3B8] tabular-nums" dir="ltr">
              {item.ip} · {Math.round(item.ping)} ms ·{' '}
              {item.speed > 0 ? `${item.speed.toFixed(1)} Mbps` : 'ping-only'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#3B82F6] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-[260px] items-center justify-center rounded-xl bg-white p-4">
          {error ? (
            <p className="text-center text-sm text-[#DC2626]">{error}</p>
          ) : dataUrl ? (
            <img
              src={dataUrl}
              alt={`کد QR کانفیگ ${item.ip}`}
              className="h-[248px] w-[248px] object-contain"
            />
          ) : (
            <div className="h-[248px] w-[248px] animate-pulse rounded-lg bg-slate-200" />
          )}
        </div>

        <div className="mt-4 rounded-lg border border-[#1E2B45] bg-[#0B1222] p-3">
          <p className="break-all font-mono text-[11px] leading-relaxed text-[#94A3B8]" dir="ltr">
            {item.config}
          </p>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] active:scale-[0.99]"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span className="whitespace-nowrap">{copied ? 'کپی شد' : 'کپی لینک کانفیگ'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#233252] px-4 py-2.5 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-[#1B2742] hover:text-white whitespace-nowrap shrink-0"
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
}
