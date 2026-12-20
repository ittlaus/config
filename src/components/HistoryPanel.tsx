import { ArrowLeft, Copy, Trash2 } from 'lucide-react';
import {
  formatDuration,
  formatRelativeDate,
  getModeLabel,
  type ScanHistoryEntry,
} from '../lib/vless';

interface HistoryPanelProps {
  entries: ScanHistoryEntry[];
  onLoadEntry: (entry: ScanHistoryEntry) => void;
  onCopyConfigs: (entry: ScanHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onGoToScanner: () => void;
}

export function HistoryPanel({
  entries,
  onLoadEntry,
  onCopyConfigs,
  onDeleteEntry,
  onClearAll,
  onGoToScanner,
}: HistoryPanelProps) {
  if (entries.length === 0) {
    return (
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] px-6 py-14 text-center">
        <h2 className="text-lg font-semibold text-white">هنوز اسکنی ذخیره نشده است</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#94A3B8]">
          نتایج اسکن‌های موفق به‌صورت خودکار در حافظه همین مرورگر ذخیره می‌شوند تا هر زمان نیاز داشتید دوباره به کانفیگ‌ها دسترسی داشته باشید.
        </p>
        <button
          type="button"
          onClick={onGoToScanner}
          className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
        >
          رفتن به اسکنر
          <ArrowLeft className="h-4 w-4" />
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2B45] pb-4">
        <div>
          <h2 className="text-lg font-semibold text-white">تاریخچه اسکن‌های اخیر</h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            ذخیره‌شده در حافظه محلی مرورگر · {entries.length} گزارش
          </p>
        </div>
        <button
          type="button"
          onClick={onClearAll}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#233252] px-3 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5] whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" />
          پاک کردن همه
        </button>
      </div>

      <div className="divide-y divide-[#1E2B45]">
        {entries.map((entry) => (
          <article
            key={entry.id}
            className="flex flex-col gap-4 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
                <span className="font-medium text-[#E2E8F0]">
                  {formatRelativeDate(entry.createdAt)}
                </span>
                <span aria-hidden="true">·</span>
                <span>حالت {getModeLabel(entry.mode)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums" dir="ltr">
                  {entry.aliveCount}/{entry.totalScanned} alive
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatDuration(entry.elapsedMs)}</span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="truncate font-mono text-xs text-[#94A3B8]" dir="ltr">
                  SNI: {entry.sni}
                </span>
                {entry.bestPing !== null && (
                  <span className="font-mono text-xs text-[#60A5FA] tabular-nums" dir="ltr">
                    Best Ping: {Math.round(entry.bestPing)} ms
                  </span>
                )}
                {entry.bestSpeed > 0 && (
                  <span className="font-mono text-xs text-[#34D399] tabular-nums" dir="ltr">
                    Best Speed: {entry.bestSpeed.toFixed(1)} Mbps
                  </span>
                )}
                <span className="text-xs text-[#CBD5E1] tabular-nums">
                  {entry.results.length} کانفیگ
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onLoadEntry(entry)}
                className="min-h-[40px] rounded-lg bg-[#1E2B45] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#293B5E] whitespace-nowrap shrink-0"
              >
                مشاهده
              </button>
              <button
                type="button"
                onClick={() => onCopyConfigs(entry)}
                aria-label="کپی همه کانفیگ‌های این اسکن"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#233252] px-3 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                کپی همه
              </button>
              <button
                type="button"
                onClick={() => onDeleteEntry(entry.id)}
                aria-label="حذف این مورد"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5] shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
