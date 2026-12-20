import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Download, QrCode } from 'lucide-react';
import type { ScanResultItem } from '../lib/vless';

interface ResultsListProps {
  results: ScanResultItem[];
  isScanning: boolean;
  stage: 0 | 1 | 2;
  onCopy: (text: string, message?: string) => void;
  onNotify: (message: string) => void;
  onOpenQr: (item: ScanResultItem) => void;
  onOpenLocalRunner: () => void;
}

type FamilyFilter = 'all' | '4' | '6';
type SortKey = 'score' | 'ping' | 'speed';

export function ResultsList({
  results,
  isScanning,
  stage,
  onCopy,
  onNotify,
  onOpenQr,
  onOpenLocalRunner,
}: ResultsListProps) {
  const [familyFilter, setFamilyFilter] = useState<FamilyFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [expandedIp, setExpandedIp] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const counts = useMemo(() => {
    let v4 = 0;
    let v6 = 0;
    for (const r of results) {
      if (r.family === 4) v4++;
      else v6++;
    }
    return { all: results.length, v4, v6 };
  }, [results]);

  const maxSpeed = useMemo(() => {
    return results.reduce((max, r) => (r.speed > max ? r.speed : max), 0);
  }, [results]);

  const filteredResults = useMemo(() => {
    const filtered =
      familyFilter === 'all'
        ? results
        : results.filter((r) => String(r.family) === familyFilter);

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortKey === 'ping') return a.ping - b.ping;
      if (sortKey === 'speed') return b.speed - a.speed || a.ping - b.ping;
      return b.score - a.score;
    });
    return sorted;
  }, [results, familyFilter, sortKey]);

  const markCopied = (key: string) => {
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleCopyAll = () => {
    if (!filteredResults.length) return;
    const text = filteredResults.map((r) => r.config).join('\n');
    onCopy(text, `${filteredResults.length} کانفیگ آماده ایمپورت کپی شد.`);
    markCopied('all');
  };

  const handleDownloadTxt = () => {
    if (!filteredResults.length) return;
    const content = filteredResults.map((r) => r.config).join('\n') + '\n';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cloudflare-vless-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('فایل TXT کانفیگ‌ها ذخیره شد.');
  };

  if (results.length === 0) {
    return (
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] px-6 py-12 text-center">
        <h2 className="text-base font-semibold text-white">
          {isScanning
            ? stage === 1
              ? 'در حال غربال‌گری پینگ و TLS...'
              : 'در حال آماده‌سازی نتایج سرعت...'
            : 'هنوز کانفیگی تولید نشده است'}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#94A3B8]">
          {isScanning
            ? 'پس از اتمام مرحله اول، آیپی‌های برتر وارد تست سرعت دانلود می‌شوند و به‌صورت زنده در این جدول نمایش داده خواهند شد.'
            : 'قالب لینک VLESS خود را بررسی کنید و دکمه «شروع اسکن» را بزنید تا بهترین آیپی‌های کلودفلر مرتب‌سازی و تبدیل به کانفیگ v2rayNG شوند.'}
        </p>
        {!isScanning && (
          <button
            type="button"
            onClick={onOpenLocalRunner}
            className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#233252] px-4 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
          >
            نصب مستقیم روی گوشی (بدون Termux)
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-[#1E2B45] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">
            {isScanning ? 'نتایج زنده تست سرعت' : 'کانفیگ‌های آماده برای v2rayNG'}
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
            نمایش {filteredResults.length} از {results.length} آیپی برتر
            {counts.v4 > 0 && ` · ${counts.v4} IPv4`}
            {counts.v6 > 0 && ` · ${counts.v6} IPv6`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyAll}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] active:scale-[0.99] whitespace-nowrap shrink-0"
          >
            {copiedKey === 'all' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiedKey === 'all' ? 'کپی شد' : 'کپی همه کانفیگ‌ها'}
          </button>
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#233252] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            دانلود TXT
          </button>
        </div>
      </div>

      {/* Interactive Filter & Sort Toolbar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 rounded-lg bg-[#0B1222] p-1"
          role="group"
          aria-label="فیلتر نسخه IP"
        >
          {(
            [
              { id: 'all', label: `همه (${counts.all})` },
              { id: '4', label: `IPv4 (${counts.v4})` },
              { id: '6', label: `IPv6 (${counts.v6})` },
            ] as const
          ).map((tab) => {
            const active = familyFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFamilyFilter(tab.id)}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors tabular-nums whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1E2B45] text-white'
                    : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <span className="whitespace-nowrap">مرتب‌سازی:</span>
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="min-h-[38px] rounded-lg border border-[#233252] bg-[#0B1222] px-3 py-1.5 text-xs text-[#E2E8F0] outline-none transition-colors focus:border-[#3B82F6]"
          >
            <option value="score">امتیاز ترکیبی</option>
            <option value="ping">کمترین پینگ</option>
            <option value="speed">بیشترین سرعت</option>
          </select>
        </label>
      </div>

      {/* Results Table-like Rows */}
      <div className="mt-4 divide-y divide-[#1E2B45]">
        {filteredResults.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#94A3B8]">
            هیچ آیپی در این فیلتر وجود ندارد.
          </p>
        ) : (
          filteredResults.map((item, idx) => {
            const isExpanded = expandedIp === item.ip;
            const speedRatio = maxSpeed > 0 ? Math.max(0.06, Math.min(1, item.speed / maxSpeed)) : 0;
            const isRowCopied = copiedKey === item.ip;

            return (
              <div key={item.ip} className="py-3.5 first:pt-2 last:pb-1">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3 sm:items-center">
                    <span className="mt-0.5 w-6 shrink-0 font-mono text-xs text-[#64748B] tabular-nums sm:mt-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span
                          className="truncate font-mono text-sm font-semibold text-white"
                          dir="ltr"
                        >
                          {item.ip}
                        </span>
                        <span className="text-xs text-[#64748B]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-[#94A3B8]" dir="ltr">
                          IPv{item.family}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums" dir="ltr">
                        <span className="font-mono text-[#60A5FA]">
                          {Math.round(item.ping)} ms
                        </span>
                        <span className="text-[#334155]" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`font-mono ${
                            item.speed > 0 ? 'text-[#34D399]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {item.speed > 0 ? `${item.speed.toFixed(1)} Mbps` : 'ping-only'}
                        </span>
                        <span className="text-[#334155]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[#94A3B8]">
                          score {item.score.toFixed(1)}
                        </span>
                      </div>

                      {item.speed > 0 && (
                        <div
                          className="mt-2 h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-[#0B1222]"
                          dir="ltr"
                          aria-hidden="true"
                        >
                          <div
                            className="h-full origin-left rounded-full bg-[#10B981] transition-transform duration-300"
                            style={{ transform: `scaleX(${speedRatio})` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 pr-9 sm:pr-0">
                    <button
                      type="button"
                      onClick={() => {
                        onCopy(item.config, `کانفیگ ${item.ip} کپی شد.`);
                        markCopied(item.ip);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E2B45] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#3B82F6] whitespace-nowrap shrink-0"
                    >
                      {isRowCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {isRowCopied ? 'کپی شد' : 'کپی'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenQr(item)}
                      aria-label={`نمایش کد QR برای ${item.ip}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#233252] text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white shrink-0"
                    >
                      <QrCode className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedIp(isExpanded ? null : item.ip)}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? 'بستن لینک کانفیگ' : 'مشاهده لینک کانفیگ'}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#3B82F6] hover:text-white shrink-0"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 rounded-xl border border-[#1E2B45] bg-[#0B1222] p-3">
                    <p
                      className="break-all font-mono text-[11px] leading-relaxed text-[#94A3B8] select-all"
                      dir="ltr"
                    >
                      {item.config}
                    </p>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
