import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Globe,
  Play,
  ShieldCheck,
  Square,
  Zap,
} from 'lucide-react';
import {
  CF_TLS_PORTS,
  COUNTRY_PRESETS,
  formatDuration,
  getCountryMeta,
  type CountryCode,
  type SniCategory,
  type SniProbeResult,
} from '../lib/vless';
import { isNativeAndroidScanner } from '../lib/nativeBridge';

interface SniFinderPanelProps {
  currentSni: string;
  currentHost: string;
  defaultPort: number;
  defaultCountry: CountryCode;
  onApply: (updates: { sni?: string; host?: string }, switchToScanner?: boolean) => void;
  onCopy: (text: string, message?: string) => void;
  onNotify: (message: string) => void;
}

const SNI_STORAGE_KEY = 'cf_sni_finder_results_v1';

const CATEGORY_OPTIONS: readonly { id: SniCategory; label: string }[] = [
  { id: 'all', label: 'همه رایگان‌ها' },
  { id: 'cloudflare', label: 'سرویس‌های کلودفلر' },
  { id: 'cdn', label: 'CDN و سایت‌های برتر' },
  { id: 'tech', label: 'ابزار و کتابخانه' },
  { id: 'global', label: 'جهانی و خبری' },
  { id: 'custom', label: 'لیست دلخواه / کشف ساب‌دامین' },
];

const CATEGORY_LABEL: Record<Exclude<SniCategory, 'all'>, string> = {
  cloudflare: 'Cloudflare',
  cdn: 'CDN',
  tech: 'Tech',
  global: 'Global',
  custom: 'Custom',
};

function loadSavedSniResults(): SniProbeResult[] {
  try {
    const raw = localStorage.getItem(SNI_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function SniFinderPanel({
  currentSni,
  currentHost,
  defaultPort,
  defaultCountry,
  onApply,
  onCopy,
  onNotify,
}: SniFinderPanelProps) {
  const [category, setCategory] = useState<SniCategory>('all');
  const [country, setCountry] = useState<CountryCode>(defaultCountry);
  const [port, setPort] = useState<number>(
    CF_TLS_PORTS.includes(defaultPort) ? defaultPort : 443,
  );
  const [customDomains, setCustomDomains] = useState('');
  const [onlyCf, setOnlyCf] = useState(true);
  const [discoverSubs, setDiscoverSubs] = useState(true);
  const [filterQuery, setFilterQuery] = useState('');
  const [filterCfOnly, setFilterCfOnly] = useState(false);

  const [isScanning, setIsScanning] = useState(false);
  const [results, setResults] = useState<SniProbeResult[]>(loadSavedSniResults);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneCount, setDoneCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [edgeIp, setEdgeIp] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [copiedHost, setCopiedHost] = useState<string | null>(null);

  const esRef = useRef<EventSource | null>(null);
  const nativeSniHandlerRef = useRef<((raw: string) => void) | null>(null);
  const startRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SNI_STORAGE_KEY, JSON.stringify(results.slice(0, 120)));
    } catch {
      // ignore storage errors
    }
  }, [results]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopScan = useCallback(
    (msg?: string) => {
      if (nativeSniHandlerRef.current) {
        window.AndroidScanner?.stopScan();
        delete window.__onNativeScanEvent;
        nativeSniHandlerRef.current = null;
      }
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      stopTimer();
      setIsScanning(false);
      if (msg) setStatusMsg(msg);
    },
    [stopTimer],
  );

  useEffect(() => {
    return () => {
      if (esRef.current) esRef.current.close();
      if (
        nativeSniHandlerRef.current &&
        window.__onNativeScanEvent === nativeSniHandlerRef.current
      ) {
        window.AndroidScanner?.stopScan();
        delete window.__onNativeScanEvent;
      }
      stopTimer();
    };
  }, [stopTimer]);

  const startScan = useCallback(() => {
    if (category === 'custom' && !customDomains.trim()) {
      setErrorMsg('حداقل یک دامنه معتبر وارد کنید (مثلاً example.com).');
      return;
    }

    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    if (nativeSniHandlerRef.current) {
      delete window.__onNativeScanEvent;
      nativeSniHandlerRef.current = null;
    }
    stopTimer();

    setErrorMsg(null);
    setResults([]);
    setDoneCount(0);
    setTotalCount(0);
    setEdgeIp('');
    setElapsedMs(0);
    setStatusMsg('در حال اتصال به موتور جست‌وجوی SNI و Host...');
    setIsScanning(true);
    startRef.current = performance.now();

    timerRef.current = setInterval(() => {
      setElapsedMs(Math.round(performance.now() - startRef.current));
    }, 250);

    if (isNativeAndroidScanner() && window.AndroidScanner?.startSniScan) {
      let nativeEdgeIp = '';
      const handler = (raw: string) => {
        try {
          const data = JSON.parse(raw) as {
            type?: string;
            msg?: string;
            edgeIp?: string;
            done?: number;
            total?: number;
            item?: { host?: string; ping?: number; colo?: string; status?: number | null };
          };
          if (data.type === 'sniStatus') {
            if (data.msg) setStatusMsg(data.msg);
            if (data.edgeIp) {
              nativeEdgeIp = data.edgeIp;
              setEdgeIp(data.edgeIp);
            }
            if (typeof data.total === 'number') setTotalCount(data.total);
          } else if (data.type === 'sniProgress') {
            if (typeof data.done === 'number') setDoneCount(data.done);
            if (typeof data.total === 'number') setTotalCount(data.total);
          } else if (data.type === 'sniFound' && data.item?.host) {
            const ping = Number.isFinite(data.item.ping) ? Number(data.item.ping) : 0;
            const item: SniProbeResult = {
              host: data.item.host,
              category: category === 'all' ? 'cloudflare' : category,
              resolvedIp: nativeEdgeIp,
              isCloudflare: true,
              cfTlsOk: true,
              directTlsOk: false,
              httpStatus: typeof data.item.status === 'number' ? data.item.status : null,
              ping,
              tlsVersion: '',
              server: 'Cloudflare',
              colo: data.item.colo || '',
              country: '',
              score: Math.max(1, 1000 - ping),
            };
            setResults((prev) => {
              const next = prev.filter((result) => result.host !== item.host);
              next.push(item);
              next.sort((a, b) => b.score - a.score || a.ping - b.ping);
              return next;
            });
          } else if (data.type === 'sniDone') {
            stopTimer();
            setIsScanning(false);
            setElapsedMs(Math.round(performance.now() - startRef.current));
            setStatusMsg(data.msg || 'اسکن SNI با موفقیت پایان یافت.');
            if (data.msg?.startsWith('خطا')) setErrorMsg(data.msg);
            nativeSniHandlerRef.current = null;
            delete window.__onNativeScanEvent;
          }
        } catch {
          // Ignore malformed native scanner events.
        }
      };
      nativeSniHandlerRef.current = handler;
      window.__onNativeScanEvent = handler;
      window.AndroidScanner.startSniScan(
        JSON.stringify({
          country,
          portOverride: port,
          custom: customDomains.trim(),
        }),
      );
      return;
    }

    const params = new URLSearchParams({
      category,
      country,
      port: String(port),
      onlyCf: onlyCf ? '1' : '0',
      discover: category === 'custom' && discoverSubs ? '1' : '0',
      concurrency: '12',
      timeout: '2600',
    });
    if (customDomains.trim()) {
      params.set('custom', customDomains.trim());
    }

    const es = new EventSource(`/api/sni-scan?${params.toString()}`);
    esRef.current = es;

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as {
          type?: string;
          msg?: string;
          edgeIp?: string;
          done?: number;
          total?: number;
          elapsedMs?: number;
          item?: SniProbeResult;
          results?: SniProbeResult[];
        };
        if (data.type === 'status') {
          if (data.msg) setStatusMsg(data.msg);
          if (data.edgeIp) setEdgeIp(data.edgeIp);
        } else if (data.type === 'progress') {
          if (typeof data.done === 'number') setDoneCount(data.done);
          if (typeof data.total === 'number') setTotalCount(data.total);
          if (data.edgeIp) setEdgeIp(data.edgeIp);
        } else if (data.type === 'sni' && data.item) {
          const item = data.item;
          setResults((prev) => {
            const next = prev.filter((x) => x.host !== item.host);
            next.push(item);
            next.sort((a, b) => b.score - a.score || a.ping - b.ping);
            return next;
          });
        } else if (data.type === 'done') {
          stopTimer();
          if (esRef.current) {
            esRef.current.close();
            esRef.current = null;
          }
          setIsScanning(false);
          if (data.edgeIp) setEdgeIp(data.edgeIp);
          if (typeof data.elapsedMs === 'number') setElapsedMs(data.elapsedMs);
          if (Array.isArray(data.results)) setResults(data.results);
          setStatusMsg(data.msg || 'اسکن SNI با موفقیت پایان یافت.');
        } else if (data.type === 'error') {
          stopTimer();
          if (esRef.current) {
            esRef.current.close();
            esRef.current = null;
          }
          setIsScanning(false);
          setErrorMsg(data.msg || 'خطا در اجرای موتور SNI.');
          setStatusMsg(data.msg || 'خطا در اجرای موتور SNI.');
        }
      } catch {
        // ignore malformed frame
      }
    };

    es.onerror = () => {
      if (esRef.current === es) {
        es.close();
        esRef.current = null;
        stopTimer();
        setIsScanning(false);
        setErrorMsg(
          'ارتباط با سرور جست‌وجوی SNI انجام نشد. در نسخه وب بدون فیلترشکن، سرور ابری ممکن است روی نت سیم‌کارت مسدود باشد؛ برای تست مستقیم از APK اندروید (app-release.apk) استفاده کنید.',
        );
      }
    };
  }, [category, country, customDomains, discoverSubs, onlyCf, port, stopTimer]);

  const filteredResults = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return results.filter((r) => {
      if (filterCfOnly && !r.isCloudflare) return false;
      if (q && !r.host.includes(q) && !r.colo.toLowerCase().includes(q) && !r.resolvedIp.includes(q)) {
        return false;
      }
      return true;
    });
  }, [filterCfOnly, filterQuery, results]);

  const cfCount = useMemo(() => results.filter((r) => r.isCloudflare).length, [results]);
  const progressRatio = totalCount > 0 ? Math.min(1, doneCount / totalCount) : 0;

  const handleCopyOne = (host: string) => {
    onCopy(host, `دامنه ${host} کپی شد.`);
    setCopiedHost(host);
    setTimeout(() => setCopiedHost((prev) => (prev === host ? null : prev)), 1500);
  };

  const handleDownloadTxt = () => {
    if (!filteredResults.length) return;
    const text = filteredResults.map((r) => r.host).join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `free-sni-hosts-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(`${filteredResults.length} دامنه SNI سالم دانلود شد.`);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* Controls Column */}
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6 lg:col-span-5">
        <div className="flex items-start gap-3 border-b border-[#1E2B45] pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#60A5FA]">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">موتور یافتن SNI و Host رایگان</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              تست زنده DNS، دست‌دهی واقعی TLS + SNI روی آیپی کلودفلر، تشخیص دیتاسنتر (PoP)، نسخه TLS و کد وضعیت HTTP.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="block text-xs font-medium text-[#CBD5E1]">دسته‌بندی دامنه‌های رایگان</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SniCategory)}
              className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-[#CBD5E1]">آیپی مرجع کشور</span>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value as CountryCode)}
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                {COUNTRY_PRESETS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.nameFa}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[#CBD5E1]">پورت TLS</span>
              <select
                value={port}
                onChange={(e) => setPort(Number(e.target.value))}
                dir="ltr"
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                {CF_TLS_PORTS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="block text-xs font-medium text-[#CBD5E1]">
              {category === 'custom'
                ? 'دامنه‌های دلخواه برای بررسی یا کشف ساب‌دامین (هر خط یک دامنه)'
                : 'دامنه‌های اضافی دلخواه (اختیاری)'}
            </span>
            <textarea
              value={customDomains}
              onChange={(e) => setCustomDomains(e.target.value)}
              dir="ltr"
              rows={category === 'custom' ? 4 : 2}
              spellCheck={false}
              placeholder="example.com&#10;cdn.example.org"
              className="mt-1.5 w-full resize-y rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
            />
          </label>

          <div className="space-y-2.5 border-t border-[#1E2B45] pt-3">
            <label className="flex min-h-[34px] cursor-pointer items-center justify-between gap-3 text-xs text-[#CBD5E1]">
              <span>فقط دامنه‌های متصل به شبکه کلودفلر</span>
              <input
                type="checkbox"
                checked={onlyCf}
                onChange={(e) => setOnlyCf(e.target.checked)}
                className="h-4 w-4 accent-[#3B82F6]"
              />
            </label>

            {category === 'custom' && (
              <label className="flex min-h-[34px] cursor-pointer items-center justify-between gap-3 text-xs text-[#CBD5E1]">
                <span>کشف خودکار ساب‌دامین‌های رایج (cdn, api, static, ...)</span>
                <input
                  type="checkbox"
                  checked={discoverSubs}
                  onChange={(e) => setDiscoverSubs(e.target.checked)}
                  className="h-4 w-4 accent-[#3B82F6]"
                />
              </label>
            )}
          </div>

          <button
            type="button"
            onClick={isScanning ? () => stopScan('جست‌وجوی SNI متوقف شد.') : startScan}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition-colors ${
              isScanning ? 'bg-[#EF4444] hover:bg-[#DC2626]' : 'bg-[#3B82F6] hover:bg-[#2563EB]'
            }`}
          >
            {isScanning ? (
              <>
                <Square className="h-4 w-4 fill-current" />
                توقف جست‌وجو
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                شروع اسکن SNI و Host رایگان
              </>
            )}
          </button>

          <div className="border-t border-[#1E2B45] pt-3 text-[11px] leading-relaxed text-[#94A3B8]">
            <p>
              SNI فعلی قالب:{' '}
              <span className="font-mono text-[#CBD5E1]" dir="ltr">
                {currentSni || '—'}
              </span>
            </p>
            <p className="mt-0.5">
              Host فعلی قالب:{' '}
              <span className="font-mono text-[#CBD5E1]" dir="ltr">
                {currentHost || '—'}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Results Column */}
      <div className="space-y-5 lg:col-span-7">
        {(isScanning || statusMsg || errorMsg) && (
          <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={`text-sm font-medium ${errorMsg ? 'text-[#FCA5A5]' : 'text-white'}`}>
                {errorMsg || statusMsg}
              </p>
              {totalCount > 0 && (
                <span className="font-mono text-xs text-[#94A3B8] tabular-nums" dir="ltr">
                  {doneCount}/{totalCount} · {Math.round(progressRatio * 100)}%
                </span>
              )}
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#0B1222]" dir="ltr">
              <div
                className={`h-full origin-left rounded-full transition-transform duration-200 ${
                  errorMsg ? 'bg-[#EF4444]' : isScanning ? 'bg-[#3B82F6]' : 'bg-[#10B981]'
                }`}
                style={{ transform: `scaleX(${isScanning ? progressRatio : errorMsg ? progressRatio : 1})` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
              <span>
                دامنه سالم: <strong className="font-mono text-[#34D399] tabular-nums">{results.length}</strong>
                {' · '}
                کلودفلری: <strong className="font-mono text-[#60A5FA] tabular-nums">{cfCount}</strong>
              </span>
              <span className="font-mono text-[11px] tabular-nums" dir="ltr">
                {edgeIp ? `edge ${edgeIp} · ` : ''}
                {formatDuration(elapsedMs)}
              </span>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5">
          <div className="flex flex-col gap-3 border-b border-[#1E2B45] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">
                نتایج SNI و Host سالم ({filteredResults.length})
              </h3>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                روی «اعمال در قالب» بزنید تا SNI و Host به‌صورت خودکار وارد لینک VLESS شما شود.
              </p>
            </div>
            {filteredResults.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onCopy(
                      filteredResults.map((r) => r.host).join('\n'),
                      `${filteredResults.length} دامنه SNI کپی شد.`,
                    )
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#233252] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5" />
                  کپی لیست
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#233252] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  TXT
                </button>
              </div>
            )}
          </div>

          {results.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                dir="ltr"
                placeholder="Search host, colo, IP..."
                className="min-h-[38px] flex-1 rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
              />
              <button
                type="button"
                onClick={() => setFilterCfOnly((v) => !v)}
                className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterCfOnly
                    ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                    : 'border-[#233252] text-[#94A3B8] hover:text-white'
                }`}
              >
                فقط Cloudflare
              </button>
            </div>
          )}

          {filteredResults.length === 0 ? (
            <div className="py-10 text-center">
              <Zap className="mx-auto h-7 w-7 text-[#475569]" />
              <p className="mt-2.5 text-sm text-[#94A3B8]">
                {isScanning
                  ? 'در حال بررسی دامنه‌ها و تست دست‌دهی TLS...'
                  : 'هنوز نتیجه‌ای ثبت نشده است. برای یافتن دامنه‌های رایگان سالم، اسکن SNI را شروع کنید.'}
              </p>
            </div>
          ) : (
            <div className="mt-2 divide-y divide-[#1E2B45]">
              {filteredResults.map((item, idx) => {
                const countryMeta = item.country ? getCountryMeta(item.country) : null;
                return (
                  <div key={item.host} className="py-3.5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-[#64748B] tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="font-mono text-sm font-semibold text-white break-all" dir="ltr">
                            {item.host}
                          </span>
                          {item.isCloudflare && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#34D399]">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              CF
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-[#94A3B8] tabular-nums" dir="ltr">
                          {Math.round(item.ping)}ms
                          {item.httpStatus ? ` · HTTP ${item.httpStatus}` : ''}
                          {item.tlsVersion ? ` · ${item.tlsVersion}` : ''}
                          {item.colo ? ` · ${countryMeta ? `${countryMeta.flag} ` : ''}${item.colo}` : ''}
                          {` · ${CATEGORY_LABEL[item.category]}`}
                          {item.cfTlsOk ? ' · CF-SNI OK' : ' · Direct'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApply({ sni: item.host }, false)}
                          className="min-h-[34px] rounded-lg border border-[#233252] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
                        >
                          فقط SNI
                        </button>
                        <button
                          type="button"
                          onClick={() => onApply({ host: item.host }, false)}
                          className="min-h-[34px] rounded-lg border border-[#233252] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
                        >
                          فقط Host
                        </button>
                        <button
                          type="button"
                          onClick={() => onApply({ sni: item.host, host: item.host }, true)}
                          className="min-h-[34px] rounded-lg bg-[#3B82F6] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
                        >
                          اعمال در قالب
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyOne(item.host)}
                          aria-label={`کپی ${item.host}`}
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#3B82F6] hover:text-white"
                        >
                          {copiedHost === item.host ? (
                            <Check className="h-3.5 w-3.5 text-[#34D399]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
