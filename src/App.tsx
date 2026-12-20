import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  History,
  Play,
  Radar,
  RotateCcw,
  Smartphone,
  Square,
} from 'lucide-react';
import {
  DEFAULT_TEMPLATE,
  formatDuration,
  parseVlessTemplateClient,
  truncateMiddle,
  type ScanHistoryEntry,
  type ScanMode,
  type ScanResultItem,
  type ScanSettings,
} from './lib/vless';
import { generateLocalPythonScript } from './lib/pythonScript';
import { ResultsList } from './components/ResultsList';
import { HistoryPanel } from './components/HistoryPanel';
import { LocalRunnerPanel } from './components/LocalRunnerPanel';
import { QrModal } from './components/QrModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  getDetectedNetworkInfo,
  isNativeAndroidScanner,
  type NativeScanPayload,
} from './lib/nativeBridge';

type ActiveTab = 'scanner' | 'history' | 'local';

const SETTINGS_STORAGE_KEY = 'cf_vless_scanner_settings_v1';
const HISTORY_STORAGE_KEY = 'cf_vless_scanner_history_v1';

const DEFAULT_SETTINGS: ScanSettings = {
  template: DEFAULT_TEMPLATE,
  mode: 'auto',
  count: 300,
  top: 10,
  concurrency: 40,
  timeout: 2200,
  includeMetrics: true,
};

interface ScanProgressState {
  stage: 0 | 1 | 2;
  done: number;
  total: number;
  alive: number;
  currentIp: string;
  bestPing: number | null;
  bestSpeed: number;
  ipv6Supported: boolean | null;
  statusMsg: string;
  errorMsg: string | null;
  elapsedMs: number;
  completed: boolean;
}

const INITIAL_PROGRESS: ScanProgressState = {
  stage: 0,
  done: 0,
  total: 0,
  alive: 0,
  currentIp: '',
  bestPing: null,
  bestSpeed: 0,
  ipv6Supported: null,
  statusMsg: '',
  errorMsg: null,
  elapsedMs: 0,
  completed: false,
};

function loadSettings(): ScanSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ScanSettings>;
    return {
      template: typeof parsed.template === 'string' && parsed.template.trim() ? parsed.template : DEFAULT_TEMPLATE,
      mode: parsed.mode && ['auto', 'ipv4', 'ipv6', 'both'].includes(parsed.mode) ? parsed.mode : 'auto',
      count: typeof parsed.count === 'number' ? Math.max(30, Math.min(800, parsed.count)) : 300,
      top: typeof parsed.top === 'number' ? Math.max(1, Math.min(30, parsed.top)) : 10,
      concurrency: typeof parsed.concurrency === 'number' ? Math.max(10, Math.min(60, parsed.concurrency)) : 40,
      timeout: typeof parsed.timeout === 'number' ? Math.max(1000, Math.min(4000, parsed.timeout)) : 2200,
      includeMetrics: typeof parsed.includeMetrics === 'boolean' ? parsed.includeMetrics : true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadHistory(): ScanHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('scanner');
  const [settings, setSettings] = useState<ScanSettings>(loadSettings);
  const [history, setHistory] = useState<ScanHistoryEntry[]>(loadHistory);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgressState>(INITIAL_PROGRESS);
  const [results, setResults] = useState<ScanResultItem[]>([]);
  const [qrItem, setQrItem] = useState<ScanResultItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [networkInfo] = useState(() => getDetectedNetworkInfo());
  const nativeMode = useMemo(() => isNativeAndroidScanner(), []);

  const eventSourceRef = useRef<EventSource | null>(null);
  const scanStartRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const parsedTemplate = useMemo(
    () => parseVlessTemplateClient(settings.template),
    [settings.template],
  );

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore storage quota errors
    }
  }, [history]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2400);
  }, []);

  const copyText = useCallback(
    async (text: string, message = 'در کلیپ‌بورد کپی شد.') => {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          showToast(message);
          return;
        }
      } catch {
        // fallback below
      }
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try {
        document.execCommand('copy');
        showToast(message);
      } catch {
        showToast('کپی خودکار انجام نشد؛ لطفاً متن را دستی کپی کنید.');
      }
      document.body.removeChild(ta);
    },
    [showToast],
  );

  const handleDownloadPython = useCallback(() => {
    const code = generateLocalPythonScript(settings.template);
    const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'webapp.py';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('فایل webapp.py با قالب فعلی شما دانلود شد.');
  }, [settings.template, showToast]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopScan = useCallback(
    (reason?: string) => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (isNativeAndroidScanner()) {
        window.AndroidScanner?.stopScan();
      }
      stopTimer();
      setIsScanning(false);
      if (reason) {
        setProgress((prev) => ({
          ...prev,
          statusMsg: reason,
        }));
      }
    },
    [stopTimer],
  );

  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
      if (isNativeAndroidScanner()) {
        window.AndroidScanner?.stopScan();
      }
      delete window.__onNativeScanEvent;
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const startScan = useCallback(() => {
    if (!parsedTemplate.ok) {
      setProgress({
        ...INITIAL_PROGRESS,
        errorMsg: parsedTemplate.error,
        statusMsg: parsedTemplate.error,
      });
      return;
    }

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    stopTimer();

    setActiveTab('scanner');
    setResults([]);
    setIsScanning(true);
    scanStartRef.current = performance.now();

    setProgress({
      ...INITIAL_PROGRESS,
      statusMsg: 'در حال برقراری ارتباط با موتور اسکن...',
    });

    timerRef.current = setInterval(() => {
      setProgress((prev) => ({
        ...prev,
        elapsedMs: Math.round(performance.now() - scanStartRef.current),
      }));
    }, 250);

    const handlePayload = (data: NativeScanPayload) => {
      if (data.type === 'status') {
        setProgress((prev) => ({
          ...prev,
          statusMsg: typeof data.msg === 'string' ? data.msg : prev.statusMsg,
          ipv6Supported:
            typeof data.ipv6Supported === 'boolean' ? data.ipv6Supported : prev.ipv6Supported,
        }));
      } else if (data.type === 'progress') {
        setProgress((prev) => ({
          ...prev,
          stage: data.stage === 2 ? 2 : 1,
          done: typeof data.done === 'number' ? data.done : prev.done,
          total: typeof data.total === 'number' ? data.total : prev.total,
          alive: typeof data.alive === 'number' ? data.alive : prev.alive,
          currentIp: typeof data.currentIp === 'string' ? data.currentIp : prev.currentIp,
          bestPing: typeof data.bestPing === 'number' ? data.bestPing : prev.bestPing,
          bestSpeed: typeof data.bestSpeed === 'number' ? data.bestSpeed : prev.bestSpeed,
        }));
      } else if (data.type === 'candidate' && data.item) {
        const item = data.item;
        setResults((prev) => {
          const next = prev.filter((r) => r.ip !== item.ip);
          next.push(item);
          next.sort((a, b) => b.score - a.score);
          return next;
        });
      } else if (data.type === 'done') {
        if (eventSourceRef.current) {
          eventSourceRef.current.close();
          eventSourceRef.current = null;
        }
        stopTimer();
        setIsScanning(false);

        const finalResults = Array.isArray(data.results) ? data.results : [];
        const elapsedMs =
          typeof data.elapsedMs === 'number'
            ? data.elapsedMs
            : Math.round(performance.now() - scanStartRef.current);
        const totalScanned = typeof data.totalScanned === 'number' ? data.totalScanned : settings.count;
        const aliveCount = typeof data.aliveCount === 'number' ? data.aliveCount : 0;
        const ipv6Supported =
          typeof data.ipv6Supported === 'boolean' ? data.ipv6Supported : null;

        setResults(finalResults);
        setProgress((prev) => ({
          ...prev,
          stage: finalResults.length > 0 ? 2 : prev.stage,
          done: prev.total > 0 ? prev.total : 1,
          total: prev.total > 0 ? prev.total : 1,
          alive: aliveCount,
          elapsedMs,
          ipv6Supported,
          completed: true,
          errorMsg: null,
          statusMsg: typeof data.msg === 'string' ? data.msg : 'اسکن با موفقیت پایان یافت.',
        }));

        if (finalResults.length > 0) {
          const bestPing = finalResults.reduce(
            (min, r) => (r.ping < min ? r.ping : min),
            finalResults[0].ping,
          );
          const bestSpeed = finalResults.reduce((max, r) => (r.speed > max ? r.speed : max), 0);

          const entry: ScanHistoryEntry = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            createdAt: new Date().toISOString(),
            mode: settings.mode,
            totalScanned,
            aliveCount,
            elapsedMs,
            ipv6Supported,
            bestPing,
            bestSpeed,
            sni: parsedTemplate.data.sni,
            results: finalResults,
          };

          setHistory((prev) => [entry, ...prev].slice(0, 10));
        }
      } else if (data.type === 'error') {
        if (eventSourceRef.current) {
          eventSourceRef.current.close();
          eventSourceRef.current = null;
        }
        stopTimer();
        setIsScanning(false);
        const msg = typeof data.msg === 'string' ? data.msg : 'خطا در اجرای اسکن.';
        setProgress((prev) => ({
          ...prev,
          errorMsg: msg,
          statusMsg: msg,
        }));
      }
    };

    if (isNativeAndroidScanner()) {
      window.__onNativeScanEvent = (raw: string) => {
        try {
          handlePayload(JSON.parse(raw) as NativeScanPayload);
        } catch {
          // ignore malformed bridge event
        }
      };
      window.AndroidScanner!.startScan(
        JSON.stringify({
          template: settings.template.trim(),
          mode: settings.mode,
          count: settings.count,
          top: settings.top,
          concurrency: settings.concurrency,
          timeout: settings.timeout,
          includeMetrics: settings.includeMetrics,
        }),
      );
      return;
    }

    const params = new URLSearchParams({
      template: settings.template.trim(),
      mode: settings.mode,
      count: String(settings.count),
      top: String(settings.top),
      concurrency: String(settings.concurrency),
      timeout: String(settings.timeout),
      metrics: settings.includeMetrics ? '1' : '0',
    });

    const es = new EventSource(`/api/scan?${params.toString()}`);
    eventSourceRef.current = es;

    es.onmessage = (event) => {
      try {
        handlePayload(JSON.parse(event.data) as NativeScanPayload);
      } catch {
        // ignore invalid SSE frame
      }
    };

    es.onerror = () => {
      if (eventSourceRef.current === es) {
        es.close();
        eventSourceRef.current = null;
        stopTimer();
        setIsScanning(false);
        setProgress((prev) => ({
          ...prev,
          errorMsg: 'ارتباط با سرور اسکن قطع شد. دوباره تلاش کنید.',
          statusMsg: 'ارتباط با سرور اسکن قطع شد.',
        }));
      }
    };
  }, [parsedTemplate, settings, stopTimer]);

  const handlePasteTemplate = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        const text = await navigator.clipboard.readText();
        if (text.trim()) {
          setSettings((prev) => ({ ...prev, template: text.trim() }));
          showToast('لینک قالب از کلیپ‌بورد جای‌گذاری شد.');
          return;
        }
      }
      showToast('متنی در کلیپ‌بورد یافت نشد.');
    } catch {
      showToast('دسترسی به کلیپ‌بورد داده نشد؛ لطفاً دستی paste کنید.');
    }
  };

  const progressRatio = useMemo(() => {
    if (progress.completed) return 1;
    if (progress.total <= 0) return 0;
    return Math.max(0, Math.min(1, progress.done / progress.total));
  }, [progress.completed, progress.done, progress.total]);

  const showProgressCard = isScanning || progress.completed || Boolean(progress.errorMsg) || Boolean(progress.statusMsg);

  const navItems: { id: ActiveTab; label: string; icon: typeof Radar }[] = [
    { id: 'scanner', label: 'اسکنر', icon: Radar },
    { id: 'history', label: `تاریخچه${history.length ? ` (${history.length})` : ''}`, icon: History },
    { id: 'local', label: 'نصب برنامه', icon: Smartphone },
  ];

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0]">
      {/* Clean 3-Zone Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#1E2B45] bg-[#0B1120]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            اسکنر کلودفلر
          </button>

          {/* Zone 2: Concise single-line nav links (desktop) */}
          <nav className="hidden md:flex items-center gap-7" aria-label="ناوبری اصلی">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-white' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#3B82F6]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton
              variant="header"
              onInstalled={() => showToast('برنامه با موفقیت روی دستگاه نصب شد.')}
            />
          </div>
        </div>
      </header>

      <OfflineIndicator />

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-24 sm:px-6 md:pb-12 lg:px-8 lg:pt-8">
        <div className="mb-6">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-white sm:text-3xl">
            اسکنر هوشمند آیپی تمیز کلودفلر
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-[#94A3B8]">
            تست واقعی اتصال TLS به همراه SNI و اندازه‌گیری سرعت دانلود، و ساخت خودکار کانفیگ‌های آماده ایمپورت در v2rayNG.
          </p>
        </div>

        {activeTab === 'scanner' && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Configuration Column (Start/Right in RTL) */}
            <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="vless-template" className="text-sm font-semibold text-white">
                  قالب لینک VLESS
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePasteTemplate}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-[#1E2B45] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    جای‌گذاری
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettings((prev) => ({ ...prev, template: DEFAULT_TEMPLATE }))}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-[#1E2B45] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    پیش‌فرض
                  </button>
                </div>
              </div>

              <textarea
                id="vless-template"
                value={settings.template}
                onChange={(e) => setSettings((prev) => ({ ...prev, template: e.target.value }))}
                dir="ltr"
                rows={4}
                spellCheck={false}
                placeholder="vless://uuid@address:443?sni=...&host=...#remark"
                className={`mt-2.5 w-full resize-y rounded-xl border bg-[#0B1222] px-3.5 py-3 font-mono text-xs leading-relaxed text-[#E2E8F0] outline-none transition-colors ${
                  parsedTemplate.ok
                    ? 'border-[#233252] focus:border-[#3B82F6]'
                    : 'border-[#EF4444]/70 focus:border-[#EF4444]'
                }`}
              />

              {/* Live Parsed Template Summary */}
              {parsedTemplate.ok ? (
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#1E2B45] pt-3 text-xs">
                  <div className="min-w-0">
                    <dt className="text-[#64748B]">SNI</dt>
                    <dd className="mt-0.5 truncate font-mono text-[#CBD5E1]" dir="ltr">
                      {parsedTemplate.data.sni}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[#64748B]">Host</dt>
                    <dd className="mt-0.5 truncate font-mono text-[#CBD5E1]" dir="ltr">
                      {parsedTemplate.data.host}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[#64748B]">UUID</dt>
                    <dd className="mt-0.5 truncate font-mono text-[#CBD5E1]" dir="ltr">
                      {truncateMiddle(parsedTemplate.data.uuid)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[#64748B]">پورت · نوع</dt>
                    <dd className="mt-0.5 truncate font-mono text-[#CBD5E1] tabular-nums" dir="ltr">
                      {parsedTemplate.data.port} · {parsedTemplate.data.type}/{parsedTemplate.data.security}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-2 text-xs text-[#FCA5A5]">{parsedTemplate.error}</p>
              )}

              {/* IP Mode Segmented Control */}
              <div className="mt-5 border-t border-[#1E2B45] pt-5">
                <span className="block text-xs font-medium text-[#CBD5E1]">نوع آیپی</span>
                <div
                  className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-[#0B1222] p-1"
                  role="group"
                  aria-label="انتخاب نوع آیپی"
                >
                  {(
                    [
                      { id: 'auto', label: 'خودکار' },
                      { id: 'ipv4', label: 'IPv4' },
                      { id: 'ipv6', label: 'IPv6' },
                      { id: 'both', label: 'ترکیبی' },
                    ] as const
                  ).map((option) => {
                    const active = settings.mode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({ ...prev, mode: option.id as ScanMode }))
                        }
                        className={`min-h-[40px] rounded-lg px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#3B82F6] text-white'
                            : 'text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Count & Top Output */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[#CBD5E1]">حجم اسکن</span>
                  <select
                    value={settings.count}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, count: Number(e.target.value) }))
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-[#3B82F6]"
                  >
                    <option value={150}>سریع (۱۵۰ آیپی)</option>
                    <option value={300}>استاندارد (۳۰۰ آیپی)</option>
                    <option value={500}>عمیق (۵۰۰ آیپی)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#CBD5E1]">تعداد خروجی</span>
                  <select
                    value={settings.top}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, top: Number(e.target.value) }))
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 text-sm text-white outline-none transition-colors focus:border-[#3B82F6]"
                  >
                    <option value={5}>۵ کانفیگ برتر</option>
                    <option value={10}>۱۰ کانفیگ برتر</option>
                    <option value={15}>۱۵ کانفیگ برتر</option>
                    <option value={20}>۲۰ کانفیگ برتر</option>
                  </select>
                </label>
              </div>

              {/* Collapsible Advanced Settings */}
              <div className="mt-4 border-t border-[#1E2B45] pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  aria-expanded={showAdvanced}
                  className="flex min-h-[40px] w-full items-center justify-between text-xs font-medium text-[#94A3B8] transition-colors hover:text-white"
                >
                  <span>تنظیمات پیشرفته اسکن</span>
                  {showAdvanced ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {showAdvanced && (
                  <div className="mt-3 space-y-4 pb-1">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#CBD5E1]">تعداد اتصال هم‌زمان</span>
                        <span className="font-mono text-[#60A5FA] tabular-nums">
                          {settings.concurrency}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={60}
                        step={5}
                        value={settings.concurrency}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            concurrency: Number(e.target.value),
                          }))
                        }
                        className="mt-2 w-full accent-[#3B82F6]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#CBD5E1]">مهلت پاسخ هر آیپی (Timeout)</span>
                        <span className="font-mono text-[#60A5FA] tabular-nums" dir="ltr">
                          {settings.timeout} ms
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1000}
                        max={4000}
                        step={200}
                        value={settings.timeout}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            timeout: Number(e.target.value),
                          }))
                        }
                        className="mt-2 w-full accent-[#3B82F6]"
                      />
                    </div>

                    <label className="flex min-h-[38px] cursor-pointer items-center justify-between gap-3 text-xs text-[#CBD5E1]">
                      <span>درج پینگ و سرعت در نام کانفیگ</span>
                      <input
                        type="checkbox"
                        checked={settings.includeMetrics}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            includeMetrics: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-[#233252] accent-[#3B82F6]"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Single Dominant Primary CTA */}
              <button
                type="button"
                onClick={isScanning ? () => stopScan('اسکن توسط شما متوقف شد.') : startScan}
                disabled={!isScanning && !parsedTemplate.ok}
                className={`mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition-colors active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
                  isScanning
                    ? 'bg-[#EF4444] hover:bg-[#DC2626]'
                    : 'bg-[#3B82F6] hover:bg-[#2563EB]'
                }`}
              >
                {isScanning ? (
                  <>
                    <Square className="h-4 w-4 fill-current" />
                    توقف اسکن
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    شروع اسکن
                  </>
                )}
              </button>
            </section>

            {/* Live Pipeline & Results Column (End/Left in RTL) */}
            <div className="space-y-5 lg:col-span-7">
              {/* Quiet Honest Install & Network Context Note */}
              <div className="flex flex-col gap-3 rounded-2xl border border-[#233252] bg-[#131C31] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs leading-relaxed text-[#CBD5E1]">
                    {nativeMode
                      ? 'اسکن مستقیم از طریق موتور بومی اندروید روی اینترنت واقعی سیم‌کارت یا وای‌فای شما اجرا می‌شود.'
                      : 'برای اسکن مستقیم روی شبکه سیم‌کارت بدون Termux، پکیج کامل ساخت APK اندروید (Kotlin + GitHub Actions) آماده دانلود است.'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    شبکه تشخیص‌داده‌شده: <span className="text-[#E2E8F0]">{networkInfo.label}</span>
                    {networkInfo.effectiveType && (
                      <>
                        {' · '}
                        <span className="font-mono" dir="ltr">
                          {networkInfo.effectiveType.toUpperCase()}
                        </span>
                      </>
                    )}
                    {!nativeMode && ' · حالت فعلی: اسکن ابری'}
                  </p>
                </div>
                {!nativeMode && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('local')}
                    className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#233252] px-3.5 py-1.5 text-xs font-medium text-[#60A5FA] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap shrink-0"
                  >
                    ساخت APK / نصب
                  </button>
                )}
              </div>

              {/* Live Progress Card */}
              {showProgressCard && (
                <section
                  className="rounded-2xl border border-[#233252] bg-[#131C31] p-5"
                  aria-live="polite"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      className={`text-sm font-medium ${
                        progress.errorMsg ? 'text-[#FCA5A5]' : 'text-white'
                      }`}
                    >
                      {progress.statusMsg}
                    </p>
                    {progress.stage > 0 && (
                      <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                        مرحله {progress.stage} از ۲ · {Math.round(progressRatio * 100)}%
                      </span>
                    )}
                  </div>

                  <div
                    className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#0B1222]"
                    dir="ltr"
                  >
                    <div
                      className={`h-full origin-left rounded-full transition-transform duration-200 ${
                        progress.errorMsg
                          ? 'bg-[#EF4444]'
                          : progress.completed
                            ? 'bg-[#10B981]'
                            : 'bg-[#3B82F6]'
                      }`}
                      style={{ transform: `scaleX(${progressRatio})` }}
                    />
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-[#1E2B45] pt-4 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-[#64748B]">پیشرفت</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums" dir="ltr">
                        {progress.done}/{progress.total || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">آیپی سالم</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-[#34D399] tabular-nums">
                        {progress.alive}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">بهترین پینگ</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-[#60A5FA] tabular-nums" dir="ltr">
                        {progress.bestPing !== null ? `${Math.round(progress.bestPing)} ms` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">
                        {progress.bestSpeed > 0 ? 'بهترین سرعت' : 'زمان سپری‌شده'}
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums" dir="ltr">
                        {progress.bestSpeed > 0
                          ? `${progress.bestSpeed.toFixed(1)} Mbps`
                          : formatDuration(progress.elapsedMs)}
                      </dd>
                    </div>
                  </dl>

                  {progress.currentIp && isScanning && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                      <span className="font-mono truncate" dir="ltr">
                        {progress.currentIp}
                      </span>
                      <span className="tabular-nums">{formatDuration(progress.elapsedMs)}</span>
                    </div>
                  )}

                  {progress.ipv6Supported !== null && (
                    <p className="mt-3 text-xs text-[#94A3B8]">
                      وضعیت IPv6 در این شبکه:{' '}
                      <span className={progress.ipv6Supported ? 'text-[#34D399]' : 'text-[#F59E0B]'}>
                        {progress.ipv6Supported ? 'پشتیبانی می‌شود' : 'پاسخ نداد (تمرکز روی IPv4)'}
                      </span>
                    </p>
                  )}
                </section>
              )}

              {/* Results */}
              <ResultsList
                results={results}
                isScanning={isScanning}
                stage={progress.stage}
                onCopy={copyText}
                onNotify={showToast}
                onOpenQr={(item) => setQrItem(item)}
                onOpenLocalRunner={() => setActiveTab('local')}
              />
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <HistoryPanel
            entries={history}
            onLoadEntry={(entry) => {
              setResults(entry.results);
              setProgress({
                ...INITIAL_PROGRESS,
                completed: true,
                stage: 2,
                done: entry.totalScanned,
                total: entry.totalScanned,
                alive: entry.aliveCount,
                elapsedMs: entry.elapsedMs,
                ipv6Supported: entry.ipv6Supported,
                bestPing: entry.bestPing,
                bestSpeed: entry.bestSpeed,
                statusMsg: `بارگذاری نتایج ذخیره‌شده (${entry.results.length} کانفیگ برتر).`,
              });
              setActiveTab('scanner');
            }}
            onCopyConfigs={(entry) => {
              copyText(
                entry.results.map((r) => r.config).join('\n'),
                `${entry.results.length} کانفیگ از تاریخچه کپی شد.`,
              );
            }}
            onDeleteEntry={(id) => {
              setHistory((prev) => prev.filter((item) => item.id !== id));
              showToast('گزارش از تاریخچه حذف شد.');
            }}
            onClearAll={() => {
              setHistory([]);
              showToast('تاریخچه پاک شد.');
            }}
            onGoToScanner={() => setActiveTab('scanner')}
          />
        )}

        {activeTab === 'local' && (
          <LocalRunnerPanel
            template={settings.template}
            onCopy={copyText}
            onDownloadScript={handleDownloadPython}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone, compact height) */}
      <nav
        aria-label="ناوبری موبایل"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1E2B45] bg-[#0B1120]/95 backdrop-blur-md md:hidden pb-safe"
      >
        <div className="grid h-14 grid-cols-3 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-[#60A5FA]' : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
                <span className="truncate max-w-[110px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Local QR Code Modal */}
      <QrModal item={qrItem} onClose={() => setQrItem(null)} onCopy={copyText} />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#10B981]/40 bg-[#0B1222]/95 px-5 py-2.5 text-xs font-semibold text-[#34D399] shadow-xl backdrop-blur-md md:bottom-6 whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
