import { useMemo } from 'react';
import type { ScanResultItem } from '../lib/vless';

interface PerformanceChartProps {
  results: ScanResultItem[];
  onSelectIp?: (ip: string) => void;
}

export function PerformanceChart({ results, onSelectIp }: PerformanceChartProps) {
  const top = useMemo(() => results.slice(0, 8), [results]);

  const maxSpeed = useMemo(
    () => Math.max(1, ...top.map((r) => r.speed)),
    [top],
  );
  const maxPing = useMemo(
    () => Math.max(50, ...top.map((r) => r.ping)),
    [top],
  );

  if (top.length < 2) return null;

  return (
    <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">مقایسه سرعت و پینگ آیپی‌های برتر</h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            برای مشاهده لینک کانفیگ هر آیپی روی ردیف آن بزنید
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[#10B981]" />
            سرعت (Mbps)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[#3B82F6]" />
            پینگ (ms)
          </span>
        </div>
      </div>

      <div className="space-y-3" dir="ltr">
        {top.map((item) => {
          const speedScale = item.speed > 0 ? Math.max(0.04, Math.min(1, item.speed / maxSpeed)) : 0;
          const pingScale = Math.max(0.05, Math.min(1, item.ping / maxPing));
          return (
            <button
              key={item.ip}
              type="button"
              onClick={() => onSelectIp?.(item.ip)}
              className="group block w-full rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#19253F]"
            >
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-mono text-[#E2E8F0] group-hover:text-white">
                  {item.ip}
                </span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#94A3B8]">
                  <span className="text-[#34D399]">
                    {item.speed > 0 ? `${item.speed.toFixed(1)} Mbps` : 'ping-only'}
                  </span>
                  {' · '}
                  <span className="text-[#60A5FA]">{Math.round(item.ping)} ms</span>
                </span>
              </div>
              <div className="mt-1.5 space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B1222]">
                  <div
                    className="h-full origin-left rounded-full bg-[#10B981] transition-transform duration-300"
                    style={{ transform: `scaleX(${speedScale})` }}
                  />
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#0B1222]">
                  <div
                    className="h-full origin-left rounded-full bg-[#3B82F6] transition-transform duration-300"
                    style={{ transform: `scaleX(${pingScale})` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
