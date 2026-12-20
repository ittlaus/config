import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileJson,
  Power,
  QrCode,
  RefreshCw,
  Star,
} from 'lucide-react';
import { encodeConfigsBase64, getCountryMeta, type ScanResultItem } from '../lib/vless';

interface ResultsListProps {
  results: ScanResultItem[];
  pinnedIps: Set<string>;
  isScanning: boolean;
  canRetest: boolean;
  retestingIp: string | null;
  stage: 0 | 1 | 2;
  expandedIp: string | null;
  onExpandedIpChange: (ip: string | null) => void;
  onTogglePin: (item: ScanResultItem) => void;
  onRetestIp: (item: ScanResultItem) => void;
  onCopy: (text: string, message?: string) => void;
  onNotify: (message: string) => void;
  onOpenQr: (item: ScanResultItem) => void;
  onOpenLocalRunner: () => void;
  onConnectConfig?: (item: ScanResultItem) => void;
  onExportXrayJson?: (item: ScanResultItem) => void;
}

type FamilyFilter = 'all' | '4' | '6' | 'pinned';
type SortKey = 'score' | 'ping' | 'jitter' | 'speed';

export function ResultsList({
  results,
  pinnedIps,
  isScanning,
  canRetest,
  retestingIp,
  stage,
  expandedIp,
  onExpandedIpChange,
  onTogglePin,
  onRetestIp,
  onCopy,
  onNotify,
  onOpenQr,
  onOpenLocalRunner,
  onConnectConfig,
  onExportXrayJson,
}: ResultsListProps) {
  const [familyFilter, setFamilyFilter] = useState<FamilyFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [selectedIps, setSelectedIps] = useState<Set<string>>(new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const counts = useMemo(() => {
    let v4 = 0;
    let v6 = 0;
    let pinned = 0;
    for (const r of results) {
      if (r.family === 4) v4++;
      else v6++;
      if (pinnedIps.has(r.ip)) pinned++;
    }
    return { all: results.length, v4, v6, pinned };
  }, [results, pinnedIps]);

  const maxSpeed = useMemo(
    () => results.reduce((max, r) => (r.speed > max ? r.speed : max), 0),
    [results],
  );

  const filteredResults = useMemo(() => {
    const filtered = results.filter((r) => {
      if (familyFilter === '4') return r.family === 4;
      if (familyFilter === '6') return r.family === 6;
      if (familyFilter === 'pinned') return pinnedIps.has(r.ip);
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortKey === 'ping') return a.ping - b.ping;
      if (sortKey === 'jitter') return (a.jitter ?? 999) - (b.jitter ?? 999) || a.ping - b.ping;
      if (sortKey === 'speed') return b.speed - a.speed || a.ping - b.ping;
      return b.score - a.score;
    });
    return sorted;
  }, [results, familyFilter, sortKey, pinnedIps]);

  const activeExportList = useMemo(() => {
    const selected = filteredResults.filter((r) => selectedIps.has(r.ip));
    return selected.length > 0 ? selected : filteredResults;
  }, [filteredResults, selectedIps]);

  const selectedCountInView = useMemo(
    () => filteredResults.filter((r) => selectedIps.has(r.ip)).length,
    [filteredResults, selectedIps],
  );

  const markCopied = (key: string) => {
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const toggleSelectIp = (ip: string) => {
    setSelectedIps((prev) => {
      const next = new Set(prev);
      if (next.has(ip)) next.delete(ip);
      else next.add(ip);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedCountInView === filteredResults.length && filteredResults.length > 0) {
      setSelectedIps(new Set());
    } else {
      setSelectedIps(new Set(filteredResults.map((r) => r.ip)));
    }
  };

  const handleCopyAll = () => {
    if (!activeExportList.length) return;
    const text = activeExportList.map((r) => r.config).join('\n');
    const label = selectedCountInView > 0 ? 'کانفیگ انتخاب‌شده' : 'کانفیگ';
    onCopy(text, `${activeExportList.length} ${label} کپی شد.`);
    markCopied('all');
  };

  const handleCopyBase64 = () => {
    if (!activeExportList.length) return;
    const b64 = encodeConfigsBase64(activeExportList.map((r) => r.config));
    onCopy(b64, `لینک اشتراک Base64 برای ${activeExportList.length} کانفیگ کپی شد.`);
    markCopied('b64');
  };

  const downloadBlob = (content: string, mime: string, filename: string, msg: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(msg);
  };

  const handleDownloadTxt = () => {
    if (!activeExportList.length) return;
    downloadBlob(
      activeExportList.map((r) => r.config).join('\n') + '\n',
      'text/plain;charset=utf-8',
      `cloudflare-vless-${new Date().toISOString().slice(0, 10)}.txt`,
      'فایل TXT کانفیگ‌ها ذخیره شد.',
    );
  };

  const handleDownloadJson = () => {
    if (!activeExportList.length) return;
    downloadBlob(
      JSON.stringify(activeExportList, null, 2),
      'application/json;charset=utf-8',
      `cloudflare-scan-${new Date().toISOString().slice(0, 10)}.json`,
      'گزارش JSON اسکن ذخیره شد.',
    );
  };

  if (results.length === 0) {
    return (
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] px-6 py-12 text-center">
        <h2 className="text-base font-semibold text-white">
          {isScanning
            ? stage === 1
              ? 'در حال غربال‌گری پینگ و TLS...'
              : 'در حال آماده‌سازی نتایج سرعت و ثبات...'
            : 'هنوز کانفیگی تولید نشده است'}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#94A3B8]">
          {isScanning
            ? 'پس از اتمام مرحله اول، آیپی‌های برتر وارد تست ثبات (Jitter) و سرعت دانلود می‌شوند و به‌صورت زنده در این جدول نمایش داده خواهند شد.'
            : 'پروفایل یا لینک VLESS خود را بررسی کنید و دکمه «شروع اسکن» را بزنید تا بهترین آیپی‌های کلودفلر رتبه‌بندی و آماده ایمپورت شوند.'}
        </p>
        {!isScanning && (
          <button
            type="button"
            onClick={onOpenLocalRunner}
            className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#233252] px-4 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
          >
            ساخت APK و نصب بدون Termux
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-[#1E2B45] pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              {isScanning ? 'نتایج زنده تست سرعت و ثبات' : 'کانفیگ‌های آماده برای v2rayNG'}
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
              {selectedCountInView > 0
                ? `${selectedCountInView} مورد انتخاب شده از ${filteredResults.length}`
                : `نمایش ${filteredResults.length} از ${results.length} آیپی برتر`}
              {counts.v4 > 0 && ` · ${counts.v4} IPv4`}
              {counts.v6 > 0 && ` · ${counts.v6} IPv6`}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleSelectAll}
            className="min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium text-[#60A5FA] transition-colors hover:bg-[#1E2B45] hover:text-white whitespace-nowrap shrink-0"
          >
            {selectedCountInView === filteredResults.length && filteredResults.length > 0
              ? 'لغو انتخاب همه'
              : 'انتخاب همه'}
          </button>
        </div>

        {/* Pro Export Action Row */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyAll}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] active:scale-[0.99] whitespace-nowrap shrink-0"
          >
            {copiedKey === 'all' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedKey === 'all'
              ? 'کپی شد'
              : selectedCountInView > 0
                ? `کپی انتخاب‌شده‌ها (${selectedCountInView})`
                : 'کپی همه کانفیگ‌ها'}
          </button>
          <button
            type="button"
            onClick={handleCopyBase64}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#233252] bg-[#0B1222] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
          >
            {copiedKey === 'b64' ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedKey === 'b64' ? 'کپی شد' : 'کپی اشتراک Base64'}
          </button>
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#233252] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            TXT
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#233252] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
          >
            <FileJson className="h-3.5 w-3.5" />
            JSON
          </button>
        </div>
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#0B1222] p-1"
          role="group"
          aria-label="فیلتر نتایج"
        >
          {(
            [
              { id: 'all', label: `همه (${counts.all})` },
              { id: '4', label: `IPv4 (${counts.v4})` },
              { id: '6', label: `IPv6 (${counts.v6})` },
              ...(counts.pinned > 0 ? [{ id: 'pinned' as const, label: `پین‌شده (${counts.pinned})` }] : []),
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
            <option value="jitter">پایدارترین (Jitter)</option>
            <option value="speed">بیشترین سرعت</option>
          </select>
        </label>
      </div>

      {/* Results List */}
      <div className="mt-4 divide-y divide-[#1E2B45]">
        {filteredResults.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#94A3B8]">
            هیچ آیپی در این فیلتر وجود ندارد.
          </p>
        ) : (
          filteredResults.map((item, idx) => {
            const isExpanded = expandedIp === item.ip;
            const isPinned = pinnedIps.has(item.ip);
            const isSelected = selectedIps.has(item.ip);
            const isRetesting = retestingIp === item.ip;
            const speedRatio = maxSpeed > 0 ? Math.max(0.06, Math.min(1, item.speed / maxSpeed)) : 0;
            const isRowCopied = copiedKey === item.ip;

            return (
              <div key={item.ip} className="py-3.5 first:pt-2 last:pb-1">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3 sm:items-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectIp(item.ip)}
                      aria-label={`انتخاب ${item.ip}`}
                      className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-[#233252] accent-[#3B82F6] sm:mt-0"
                    />
                    <span className="mt-0.5 w-5 shrink-0 font-mono text-xs text-[#64748B] tabular-nums sm:mt-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate font-mono text-sm font-semibold text-white" dir="ltr">
                          {item.ip}
                        </span>
                        <span className="text-xs text-[#475569]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-[#94A3B8]" dir="ltr">
                          IPv{item.family}
                          {item.port ? `:${item.port}` : ''}
                        </span>
                        {(item.colo || item.country) && (
                          <>
                            <span className="text-xs text-[#475569]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-xs text-[#CBD5E1]" dir="ltr">
                              {item.country ? `${getCountryMeta(item.country).flag} ` : ''}
                              {item.colo || item.country}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums" dir="ltr">
                        <span className="font-mono text-[#60A5FA]">
                          {Math.round(item.ping)} ms
                        </span>
                        {typeof item.jitter === 'number' && (
                          <>
                            <span className="text-[#334155]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[#CBD5E1]">
                              ±{Math.round(item.jitter)}ms jitter
                            </span>
                          </>
                        )}
                        {typeof item.loss === 'number' && item.loss > 0 && (
                          <>
                            <span className="text-[#334155]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[#F59E0B]">
                              {item.loss}% loss
                            </span>
                          </>
                        )}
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
                        {item.wsOk === true && (
                          <>
                            <span className="text-[#334155]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[#34D399]">
                              WS 101
                            </span>
                          </>
                        )}
                        {item.tlsVersion && (
                          <>
                            <span className="text-[#334155]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-[#CBD5E1]">
                              {item.tlsVersion}
                            </span>
                          </>
                        )}
                      </div>

                      {item.speed > 0 && (
                        <div
                          className="mt-2 h-1 w-full max-w-[240px] overflow-hidden rounded-full bg-[#0B1222]"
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

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 pr-7 sm:pr-0">
                    <button
                      type="button"
                      onClick={() => onTogglePin(item)}
                      aria-label={isPinned ? `حذف پین ${item.ip}` : `پین کردن ${item.ip}`}
                      className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border transition-colors shrink-0 ${
                        isPinned
                          ? 'border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#FBBF24]'
                          : 'border-[#233252] text-[#94A3B8] hover:border-[#F59E0B]/60 hover:text-[#FBBF24]'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${isPinned ? 'fill-current' : ''}`} />
                    </button>
                    {canRetest && (
                      <button
                        type="button"
                        onClick={() => onRetestIp(item)}
                        disabled={isRetesting || isScanning}
                        aria-label={`تست مجدد ${item.ip}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#233252] text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white disabled:opacity-45 shrink-0"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isRetesting ? 'animate-spin text-[#60A5FA]' : ''}`} />
                      </button>
                    )}
                    {onConnectConfig && (
                      <button
                        type="button"
                        onClick={() => onConnectConfig(item)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] whitespace-nowrap shrink-0"
                      >
                        <Power className="h-3.5 w-3.5" />
                        اتصال VPN
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onCopy(item.config, `کانفیگ ${item.ip} کپی شد.`);
                        markCopied(item.ip);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1E2B45] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#3B82F6] whitespace-nowrap shrink-0"
                    >
                      {isRowCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {isRowCopied ? 'کپی شد' : 'کپی'}
                    </button>
                    {onExportXrayJson && (
                      <button
                        type="button"
                        onClick={() => onExportXrayJson(item)}
                        aria-label={`دانلود Xray JSON برای ${item.ip}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#233252] text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white shrink-0"
                      >
                        <FileJson className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenQr(item)}
                      aria-label={`نمایش کد QR برای ${item.ip}`}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#233252] text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white shrink-0"
                    >
                      <QrCode className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onExpandedIpChange(isExpanded ? null : item.ip)}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? 'بستن لینک کانفیگ' : 'مشاهده لینک کانفیگ'}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#3B82F6] hover:text-white shrink-0"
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
