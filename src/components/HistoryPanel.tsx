import { ArrowLeft, Copy, QrCode, Star, Trash2 } from 'lucide-react';
import {
  encodeConfigsBase64,
  formatDuration,
  formatRelativeDate,
  getModeLabel,
  getPresetLabel,
  type ScanHistoryEntry,
  type ScanResultItem,
} from '../lib/vless';

interface HistoryPanelProps {
  entries: ScanHistoryEntry[];
  pinnedItems: ScanResultItem[];
  onLoadEntry: (entry: ScanHistoryEntry) => void;
  onCopyConfigs: (entry: ScanHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onRemovePinned: (ip: string) => void;
  onCopyText: (text: string, message?: string) => void;
  onOpenQr: (item: ScanResultItem) => void;
  onGoToScanner: () => void;
}

export function HistoryPanel({
  entries,
  pinnedItems,
  onLoadEntry,
  onCopyConfigs,
  onDeleteEntry,
  onClearAll,
  onRemovePinned,
  onCopyText,
  onOpenQr,
  onGoToScanner,
}: HistoryPanelProps) {
  return (
    <div className="space-y-6">
      {/* Pinned / Favorite Clean IPs */}
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2B45] pb-4">
          <div>
            <h2 className="text-base font-semibold text-white">آیپی‌های پین‌شده و محبوب</h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              آیپی‌هایی که از نتایج اسکن نشانه‌گذاری کرده‌اید · {pinnedItems.length} مورد
            </p>
          </div>
          {pinnedItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    pinnedItems.map((i) => i.config).join('\n'),
                    `${pinnedItems.length} کانفیگ پین‌شده کپی شد.`,
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] whitespace-nowrap shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                کپی همه پین‌شده‌ها
              </button>
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    encodeConfigsBase64(pinnedItems.map((i) => i.config)),
                    `اشتراک Base64 برای ${pinnedItems.length} کانفیگ پین‌شده کپی شد.`,
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#233252] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
              >
                کپی Base64
              </button>
            </div>
          )}
        </div>

        {pinnedItems.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#94A3B8]">
            هنوز آیپی‌ای پین نشده است. روی آیکون ستاره کنار بهترین آیپی‌ها در نتایج اسکن بزنید تا همیشه اینجا در دسترس باشند.
          </p>
        ) : (
          <div className="divide-y divide-[#1E2B45]">
            {pinnedItems.map((item) => (
              <div
                key={item.ip}
                className="flex flex-col gap-3 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Star className="h-3.5 w-3.5 fill-[#FBBF24] text-[#FBBF24] shrink-0" />
                    <span className="truncate font-mono text-sm font-semibold text-white" dir="ltr">
                      {item.ip}
                    </span>
                    <span className="font-mono text-xs text-[#94A3B8]" dir="ltr">
                      IPv{item.family}
                      {item.port ? `:${item.port}` : ''}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums" dir="ltr">
                    <span className="text-[#60A5FA]">{Math.round(item.ping)} ms</span>
                    {typeof item.jitter === 'number' && ` · ±${Math.round(item.jitter)}ms`}
                    {' · '}
                    <span className="text-[#34D399]">
                      {item.speed > 0 ? `${item.speed.toFixed(1)} Mbps` : 'ping-only'}
                    </span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onCopyText(item.config, `کانفیگ ${item.ip} کپی شد.`)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1E2B45] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#3B82F6] whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    کپی
                  </button>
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
                    onClick={() => onRemovePinned(item.ip)}
                    aria-label={`حذف پین ${item.ip}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5] shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Scan History */}
      {entries.length === 0 ? (
        <section className="rounded-2xl border border-[#233252] bg-[#131C31] px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-white">هنوز اسکنی ذخیره نشده است</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#94A3B8]">
            نتایج اسکن‌های موفق به‌صورت خودکار در حافظه همین مرورگر ذخیره می‌شوند تا هر زمان نیاز داشتید دوباره به آن‌ها دسترسی داشته باشید.
          </p>
          <button
            type="button"
            onClick={onGoToScanner}
            className="mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
          >
            رفتن به اسکنر
            <ArrowLeft className="h-4 w-4" />
          </button>
        </section>
      ) : (
        <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2B45] pb-4">
            <div>
              <h2 className="text-base font-semibold text-white">تاریخچه اسکن‌های اخیر</h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                ذخیره‌شده در حافظه محلی مرورگر · {entries.length} گزارش
              </p>
            </div>
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#233252] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5] whitespace-nowrap shrink-0"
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
                    {entry.preset && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{getPresetLabel(entry.preset)}</span>
                      </>
                    )}
                    {entry.port && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono" dir="ltr">
                          :{entry.port}
                        </span>
                      </>
                    )}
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
                    className="min-h-[38px] rounded-lg bg-[#1E2B45] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#293B5E] whitespace-nowrap shrink-0"
                  >
                    مشاهده
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopyConfigs(entry)}
                    aria-label="کپی همه کانفیگ‌های این اسکن"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#233252] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    کپی همه
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label="حذف این مورد"
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5] shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
