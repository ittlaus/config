import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Globe,
  History,
  Play,
  Radar,
  RotateCcw,
  Shield,
  Smartphone,
  Square,
  Trash2,
} from 'lucide-react';
import {
  CF_IPV4_CIDRS,
  CF_IPV6_CIDRS,
  CF_TLS_PORTS,
  COUNTRY_PRESETS,
  DEFAULT_TEMPLATE,
  FINGERPRINT_OPTIONS,
  applySniHostToTemplate,
  formatDuration,
  parseVlessTemplateClient,
  truncateMiddle,
  type CountryCode,
  type RemarkFormat,
  type ScanDiagnostics,
  type ScanHistoryEntry,
  type ScanMode,
  type ScanResultItem,
  type ScanSettings,
  type ScorePreset,
  type TemplateProfile,
} from './lib/vless';
import {
  DEFAULT_TUNNEL_SETTINGS,
  buildXrayConfigJson,
  parseProxyUri,
  type TunnelSettings,
  type UnifiedProxyConfig,
} from './lib/xrayConfig';
import { generateLocalPythonScript } from './lib/pythonScript';
import { ResultsList } from './components/ResultsList';
import { PerformanceChart } from './components/PerformanceChart';
import { HistoryPanel } from './components/HistoryPanel';
import { LocalRunnerPanel } from './components/LocalRunnerPanel';
import { SniFinderPanel } from './components/SniFinderPanel';
import { VpnPanel } from './components/VpnPanel';
import { QrModal } from './components/QrModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  INITIAL_VPN_STATE,
  getDetectedNetworkInfo,
  isNativeAndroidScanner,
  isNativeAndroidVpn,
  isXrayCoreAvailable,
  type NativeScanPayload,
  type VpnRuntimeState,
} from './lib/nativeBridge';

type ActiveTab = 'scanner' | 'vpn' | 'sni' | 'history' | 'local';

const SETTINGS_STORAGE_KEY = 'cf_vless_scanner_settings_v3';
const HISTORY_STORAGE_KEY = 'cf_vless_scanner_history_v1';
const PROFILES_STORAGE_KEY = 'cf_vless_scanner_profiles_v1';
const PINNED_STORAGE_KEY = 'cf_vless_scanner_pinned_v1';
const VPN_CONFIGS_STORAGE_KEY = 'cf_xray_vpn_configs_v1';
const TUNNEL_SETTINGS_STORAGE_KEY = 'cf_xray_tunnel_settings_v1';

const DEFAULT_SETTINGS: ScanSettings = {
  template: DEFAULT_TEMPLATE,
  mode: 'auto',
  country: 'ALL',
  preset: 'balanced',
  portOverride: null,
  fpOverride: '',
  remarkFormat: 'detailed',
  selectedCidrs: [],
  count: 300,
  top: 10,
  concurrency: 40,
  timeout: 2200,
  includeMetrics: true,
  stabilityCheck: true,
  strictMode: true,
  minSpeedMbps: 0,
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
  diagnostics: ScanDiagnostics | null;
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
  diagnostics: null,
};

function loadSettings(): ScanSettings {
  try {
    const raw =
      localStorage.getItem(SETTINGS_STORAGE_KEY) ||
      localStorage.getItem('cf_vless_scanner_settings_v1');
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ScanSettings>;
    return {
      template:
        typeof parsed.template === 'string' && parsed.template.trim()
          ? parsed.template
          : DEFAULT_TEMPLATE,
      mode:
        parsed.mode && ['auto', 'ipv4', 'ipv6', 'both'].includes(parsed.mode)
          ? parsed.mode
          : 'auto',
      country:
        parsed.country && ['ALL', 'US', 'GB', 'NL', 'ZA'].includes(parsed.country)
          ? parsed.country
          : 'ALL',
      preset:
        parsed.preset && ['balanced', 'ping', 'speed'].includes(parsed.preset)
          ? parsed.preset
          : 'balanced',
      portOverride:
        typeof parsed.portOverride === 'number' && CF_TLS_PORTS.includes(parsed.portOverride)
          ? parsed.portOverride
          : null,
      fpOverride: typeof parsed.fpOverride === 'string' ? parsed.fpOverride : '',
      remarkFormat:
        parsed.remarkFormat && ['detailed', 'compact', 'plain'].includes(parsed.remarkFormat)
          ? parsed.remarkFormat
          : 'detailed',
      selectedCidrs: Array.isArray(parsed.selectedCidrs)
        ? parsed.selectedCidrs.filter((c): c is string => typeof c === 'string')
        : [],
      count: typeof parsed.count === 'number' ? Math.max(30, Math.min(800, parsed.count)) : 300,
      top: typeof parsed.top === 'number' ? Math.max(1, Math.min(30, parsed.top)) : 10,
      concurrency:
        typeof parsed.concurrency === 'number'
          ? Math.max(10, Math.min(60, parsed.concurrency))
          : 40,
      timeout:
        typeof parsed.timeout === 'number' ? Math.max(1000, Math.min(4000, parsed.timeout)) : 2200,
      includeMetrics:
        typeof parsed.includeMetrics === 'boolean' ? parsed.includeMetrics : true,
      stabilityCheck:
        typeof parsed.stabilityCheck === 'boolean' ? parsed.stabilityCheck : true,
      strictMode:
        typeof parsed.strictMode === 'boolean' ? parsed.strictMode : true,
      minSpeedMbps:
        typeof parsed.minSpeedMbps === 'number' && Number.isFinite(parsed.minSpeedMbps)
          ? Math.max(0, Math.min(50, parsed.minSpeedMbps))
          : 0,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadVpnConfigs(): UnifiedProxyConfig[] {
  try {
    const raw = localStorage.getItem(VPN_CONFIGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UnifiedProxyConfig[]).slice(0, 60) : [];
  } catch {
    return [];
  }
}

function loadTunnelSettings(): TunnelSettings {
  try {
    const raw = localStorage.getItem(TUNNEL_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_TUNNEL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<TunnelSettings>;
    return {
      ...DEFAULT_TUNNEL_SETTINGS,
      ...parsed,
      fragment: {
        ...DEFAULT_TUNNEL_SETTINGS.fragment,
        ...(parsed.fragment || {}),
      },
      splitPackages: Array.isArray(parsed.splitPackages)
        ? parsed.splitPackages.filter((p): p is string => typeof p === 'string')
        : [],
    };
  } catch {
    return DEFAULT_TUNNEL_SETTINGS;
  }
}

function loadHistory(): ScanHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 15) : [];
  } catch {
    return [];
  }
}

function loadProfiles(): TemplateProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPinned(): ScanResultItem[] {
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('scanner');
  const [settings, setSettings] = useState<ScanSettings>(loadSettings);
  const [history, setHistory] = useState<ScanHistoryEntry[]>(loadHistory);
  const [profiles, setProfiles] = useState<TemplateProfile[]>(loadProfiles);
  const [pinnedItems, setPinnedItems] = useState<ScanResultItem[]>(loadPinned);
  const [vpnConfigs, setVpnConfigs] = useState<UnifiedProxyConfig[]>(loadVpnConfigs);
  const [selectedVpnConfigId, setSelectedVpnConfigId] = useState<string>('');
  const [tunnelSettings, setTunnelSettings] = useState<TunnelSettings>(loadTunnelSettings);
  const [vpnState, setVpnState] = useState<VpnRuntimeState>(() => ({
    ...INITIAL_VPN_STATE,
    coreAvailable: isXrayCoreAvailable(),
  }));
  const [speedHistory, setSpeedHistory] = useState<{ down: number; up: number }[]>([]);
  const [testingConfigId, setTestingConfigId] = useState<string | null>(null);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showCidrPicker, setShowCidrPicker] = useState(false);
  const [showSaveProfile, setShowSaveProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');

  const [isScanning, setIsScanning] = useState(false);
  const [retestingIp, setRetestingIp] = useState<string | null>(null);
  const [expandedIp, setExpandedIp] = useState<string | null>(null);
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

  const pinnedIpSet = useMemo(
    () => new Set(pinnedItems.map((i) => i.ip)),
    [pinnedItems],
  );

  const effectivePort = useMemo(() => {
    if (settings.portOverride) return settings.portOverride;
    return parsedTemplate.ok ? parsedTemplate.data.port : 443;
  }, [settings.portOverride, parsedTemplate]);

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

  useEffect(() => {
    try {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
    } catch {
      // ignore storage quota errors
    }
  }, [profiles]);

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(pinnedItems));
    } catch {
      // ignore storage quota errors
    }
  }, [pinnedItems]);

  useEffect(() => {
    try {
      localStorage.setItem(VPN_CONFIGS_STORAGE_KEY, JSON.stringify(vpnConfigs));
    } catch {
      // ignore storage quota errors
    }
  }, [vpnConfigs]);

  useEffect(() => {
    try {
      localStorage.setItem(TUNNEL_SETTINGS_STORAGE_KEY, JSON.stringify(tunnelSettings));
      if (isNativeAndroidVpn()) {
        window.AndroidVpn?.saveTunnelSettings?.(JSON.stringify(tunnelSettings));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [tunnelSettings]);

  useEffect(() => {
    if (!isNativeAndroidVpn()) return;
    window.__onNativeVpnState = (raw: string) => {
      try {
        const next = JSON.parse(raw) as Partial<VpnRuntimeState>;
        setVpnState((prev) => ({ ...prev, ...next }));
        if (next.status === 'connected') {
          setSpeedHistory((prev) => [
            ...prev.slice(-29),
            { down: Number(next.downloadBps || 0), up: Number(next.uploadBps || 0) },
          ]);
        } else if (next.status === 'disconnected') {
          setSpeedHistory([]);
        }
      } catch {
        // ignore malformed state
      }
    };
    window.__onNativeDelayResult = (raw: string) => {
      try {
        const res = JSON.parse(raw) as { id?: string; delayMs?: number; error?: string };
        setTestingConfigId(null);
        if (res.id) {
          setVpnConfigs((prev) =>
            prev.map((c) =>
              c.id === res.id
                ? {
                    ...c,
                    lastPingMs: typeof res.delayMs === 'number' ? res.delayMs : -1,
                    lastCheckedAt: new Date().toISOString(),
                  }
                : c,
            ),
          );
        }
      } catch {
        setTestingConfigId(null);
      }
    };
    try {
      const initial = window.AndroidVpn?.getVpnState?.();
      if (initial) {
        setVpnState((prev) => ({ ...prev, ...(JSON.parse(initial) as Partial<VpnRuntimeState>) }));
      }
    } catch {
      // ignore
    }
    return () => {
      delete window.__onNativeVpnState;
      delete window.__onNativeDelayResult;
    };
  }, []);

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
      if (timerRef.current) clearInterval(timerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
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
    setExpandedIp(null);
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
          diagnostics: data.diagnostics ?? prev.diagnostics,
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
        const totalScanned =
          typeof data.totalScanned === 'number' ? data.totalScanned : settings.count;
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
          diagnostics: data.diagnostics ?? prev.diagnostics,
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
            country: settings.country,
            preset: settings.preset,
            port: effectivePort,
            totalScanned,
            aliveCount,
            elapsedMs,
            ipv6Supported,
            bestPing,
            bestSpeed,
            sni: parsedTemplate.data.sni,
            results: finalResults,
          };

          setHistory((prev) => [entry, ...prev].slice(0, 15));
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
          // ignore malformed event
        }
      };
      window.AndroidScanner!.startScan(
        JSON.stringify({
          template: settings.template.trim(),
          mode: settings.mode,
          country: settings.country,
          preset: settings.preset,
          portOverride: settings.portOverride || 0,
          fpOverride: settings.fpOverride,
          remarkFormat: settings.remarkFormat,
          cidrs: settings.selectedCidrs,
          count: settings.count,
          top: settings.top,
          concurrency: settings.concurrency,
          timeout: settings.timeout,
          includeMetrics: settings.includeMetrics,
          stabilityCheck: settings.stabilityCheck,
          strictMode: settings.strictMode,
          minSpeedMbps: settings.minSpeedMbps,
        }),
      );
      return;
    }

    const params = new URLSearchParams({
      template: settings.template.trim(),
      mode: settings.mode,
      country: settings.country,
      preset: settings.preset,
      remarkFormat: settings.remarkFormat,
      count: String(settings.count),
      top: String(settings.top),
      concurrency: String(settings.concurrency),
      timeout: String(settings.timeout),
      metrics: settings.includeMetrics ? '1' : '0',
      stability: settings.stabilityCheck ? '1' : '0',
      strict: settings.strictMode ? '1' : '0',
      minSpeed: String(settings.minSpeedMbps || 0),
    });
    if (settings.portOverride) params.set('port', String(settings.portOverride));
    if (settings.fpOverride) params.set('fp', settings.fpOverride);
    if (settings.selectedCidrs.length > 0) {
      params.set('cidrs', settings.selectedCidrs.join(','));
    }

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
        const msg =
          'ارتباط با سرور اسکن انجام نشد. در نسخه وب/مرورگر اسکن از سرور ابری انجام می‌شود که بدون فیلترشکن روی نت سیم‌کارت ممکن است مسدود باشد؛ برای اسکن مستقیم روی سیم‌کارت بدون فیلترشکن از اپلیکیشن اندروید (app-release.apk) استفاده کنید.';
        setProgress((prev) => ({
          ...prev,
          errorMsg: msg,
          statusMsg: msg,
        }));
      }
    };
  }, [effectivePort, parsedTemplate, settings, stopTimer]);

  const handleRetestIp = useCallback(
    async (item: ScanResultItem) => {
      if (!parsedTemplate.ok) return;
      if (isNativeAndroidScanner() && window.AndroidScanner?.probeIp) {
        setRetestingIp(item.ip);
        const timer = setTimeout(() => {
          setRetestingIp((prev) => (prev === item.ip ? null : prev));
        }, 12000);
        window.__onNativeProbeResult = (raw: string) => {
          clearTimeout(timer);
          try {
            const data = JSON.parse(raw) as {
              ok?: boolean;
              item?: ScanResultItem;
              msg?: string;
            };
            if (data.ok && data.item) {
              const updated = data.item;
              setResults((prev) => {
                const next = prev.map((r) => (r.ip === updated.ip ? updated : r));
                next.sort((a, b) => b.score - a.score);
                return next;
              });
              setPinnedItems((prev) =>
                prev.map((p) => (p.ip === updated.ip ? updated : p)),
              );
              showToast(
                `تست مجدد ${updated.ip}: ${Math.round(updated.ping)}ms · ${updated.speed.toFixed(1)}Mbps`,
              );
            } else {
              showToast(data.msg || 'آیپی در تست مجدد پاسخ نداد.');
            }
          } catch {
            showToast('خطا در خواندن نتیجه تست مجدد.');
          } finally {
            setRetestingIp(null);
          }
        };
        window.AndroidScanner.probeIp(
          JSON.stringify({
            ip: item.ip,
            template: settings.template.trim(),
            portOverride: settings.portOverride || 0,
            fpOverride: settings.fpOverride,
            remarkFormat: settings.remarkFormat,
            preset: settings.preset,
            timeout: settings.timeout,
            stabilityCheck: settings.stabilityCheck,
            strictMode: settings.strictMode,
          }),
        );
        return;
      }
      if (isNativeAndroidScanner()) return;
      setRetestingIp(item.ip);
      try {
        const params = new URLSearchParams({
          ip: item.ip,
          template: settings.template.trim(),
          preset: settings.preset,
          remarkFormat: settings.remarkFormat,
          timeout: String(settings.timeout),
          metrics: settings.includeMetrics ? '1' : '0',
          strict: settings.strictMode ? '1' : '0',
        });
        if (settings.portOverride) params.set('port', String(settings.portOverride));
        if (settings.fpOverride) params.set('fp', settings.fpOverride);

        const res = await fetch(`/api/probe?${params.toString()}`);
        const data = (await res.json()) as {
          ok?: boolean;
          item?: ScanResultItem;
          error?: string;
        };
        if (data.ok && data.item) {
          const updated = data.item;
          setResults((prev) => {
            const next = prev.map((r) => (r.ip === updated.ip ? updated : r));
            next.sort((a, b) => b.score - a.score);
            return next;
          });
          setPinnedItems((prev) =>
            prev.map((p) => (p.ip === updated.ip ? updated : p)),
          );
          showToast(
            `تست مجدد ${updated.ip}: ${Math.round(updated.ping)}ms · ${updated.speed.toFixed(1)}Mbps`,
          );
        } else {
          showToast(data.error || 'آیپی در تست مجدد پاسخ نداد.');
        }
      } catch {
        showToast('ارتباط با سرور برای تست مجدد انجام نشد (در نت سیم‌کارت بدون فیلترشکن از APK استفاده کنید).');
      } finally {
        setRetestingIp(null);
      }
    },
    [parsedTemplate.ok, settings, showToast],
  );

  const handleTogglePin = useCallback(
    (item: ScanResultItem) => {
      setPinnedItems((prev) => {
        const exists = prev.some((p) => p.ip === item.ip);
        if (exists) {
          showToast(`${item.ip} از پین‌شده‌ها حذف شد.`);
          return prev.filter((p) => p.ip !== item.ip);
        }
        showToast(`${item.ip} به آیپی‌های پین‌شده اضافه شد.`);
        return [item, ...prev].slice(0, 40);
      });
    },
    [showToast],
  );

  const handleSaveProfile = () => {
    const cleanName = newProfileName.trim();
    if (!cleanName) {
      showToast('یک نام برای پروفایل وارد کنید.');
      return;
    }
    if (!parsedTemplate.ok) {
      showToast(parsedTemplate.error);
      return;
    }
    const id = `${Date.now()}`;
    const nextProfile: TemplateProfile = {
      id,
      name: cleanName,
      template: settings.template.trim(),
    };
    setProfiles((prev) => [nextProfile, ...prev].slice(0, 15));
    setSelectedProfileId(id);
    setNewProfileName('');
    setShowSaveProfile(false);
    showToast(`پروفایل «${cleanName}» ذخیره شد.`);
  };

  const handleDeleteProfile = () => {
    if (!selectedProfileId) return;
    setProfiles((prev) => prev.filter((p) => p.id !== selectedProfileId));
    setSelectedProfileId('');
    showToast('پروفایل حذف شد.');
  };

  const toggleCidrSelection = (cidr: string) => {
    setSettings((prev) => {
      const exists = prev.selectedCidrs.includes(cidr);
      return {
        ...prev,
        selectedCidrs: exists
          ? prev.selectedCidrs.filter((c) => c !== cidr)
          : [...prev.selectedCidrs, cidr],
      };
    });
  };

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

  const showProgressCard =
    isScanning || progress.completed || Boolean(progress.errorMsg) || Boolean(progress.statusMsg);

  const handleApplySniHost = useCallback(
    (updates: { sni?: string; host?: string }, switchToScanner = false) => {
      const updated = applySniHostToTemplate(settings.template, updates);
      if (!updated) {
        showToast('ابتدا یک لینک قالب معتبر VLESS وارد کنید.');
        return;
      }
      setSettings((prev) => ({ ...prev, template: updated }));
      const label =
        updates.sni && updates.host
          ? `SNI و Host روی ${updates.sni} تنظیم شد.`
          : updates.sni
            ? `SNI روی ${updates.sni} تنظیم شد.`
            : `Host روی ${updates.host} تنظیم شد.`;
      showToast(label);
      if (switchToScanner) setActiveTab('scanner');
    },
    [settings.template, showToast],
  );

  const selectedCountryMeta = useMemo(
    () => COUNTRY_PRESETS.find((c) => c.code === settings.country) || COUNTRY_PRESETS[0],
    [settings.country],
  );

  const connectToVpnConfig = useCallback(
    (target?: UnifiedProxyConfig, fallbackQueue?: UnifiedProxyConfig[]) => {
      const pool = fallbackQueue && fallbackQueue.length > 0 ? fallbackQueue : vpnConfigs;
      const chosen = target || pool.find((c) => c.id === selectedVpnConfigId) || pool[0];
      if (!chosen) {
        showToast('ابتدا یک کانفیگ معتبر اضافه یا اسکن کنید.');
        return;
      }
      setSelectedVpnConfigId(chosen.id);
      if (!isNativeAndroidVpn()) {
        setActiveTab('vpn');
        showToast('کانفیگ در تب VPN آماده شد؛ اتصال سیستمی در APK اندروید فعال است.');
        return;
      }
      const ordered = [chosen, ...pool.filter((c) => c.id !== chosen.id)].slice(0, 12);
      const payload = {
        activeId: chosen.id,
        activeName: chosen.name,
        activeEndpoint: `${chosen.address}:${chosen.port}`,
        activeProtocol: chosen.protocol,
        configJson: buildXrayConfigJson(chosen, tunnelSettings, false),
        failoverQueue: ordered.map((cfg) => ({
          id: cfg.id,
          name: cfg.name,
          endpoint: `${cfg.address}:${cfg.port}`,
          protocol: cfg.protocol,
          configJson: buildXrayConfigJson(cfg, tunnelSettings, false),
        })),
        settings: tunnelSettings,
      };
      const ok = window.AndroidVpn?.startVpn?.(JSON.stringify(payload));
      if (ok) {
        showToast(`درخواست اتصال به ${chosen.name} ارسال شد.`);
        setActiveTab('vpn');
      } else {
        showToast('شروع سرویس VPN ناموفق بود. بررسی کنید libv2ray.aar داخل APK باشد.');
      }
    },
    [selectedVpnConfigId, showToast, tunnelSettings, vpnConfigs],
  );

  const handleConnectFromScanItem = useCallback(
    (item: ScanResultItem) => {
      const parsed = parseProxyUri(item.config, 'scanner');
      if (!parsed.ok) {
        showToast(parsed.error);
        return;
      }
      const enriched: UnifiedProxyConfig = {
        ...parsed.data,
        lastPingMs: Math.round(item.ping),
        lastWsOk: item.wsOk,
        lastSpeedMbps: item.speed,
        lastColo: item.colo,
        lastCountry: item.country,
        lastCheckedAt: item.testedAt || new Date().toISOString(),
      };
      const nextQueue = [
        enriched,
        ...results
          .filter((r) => r.ip !== item.ip)
          .map((r): UnifiedProxyConfig | null => {
            const p = parseProxyUri(r.config, 'scanner');
            return p.ok ? { ...p.data, lastPingMs: Math.round(r.ping), lastWsOk: r.wsOk } : null;
          })
          .filter((x): x is UnifiedProxyConfig => x !== null),
      ];
      setVpnConfigs((prev) => {
        const filtered = prev.filter((c) => c.rawUri !== enriched.rawUri);
        return [enriched, ...filtered].slice(0, 60);
      });
      connectToVpnConfig(enriched, nextQueue);
    },
    [connectToVpnConfig, results, showToast],
  );

  const handleExportXrayJson = useCallback(
    (item: ScanResultItem) => {
      const parsed = parseProxyUri(item.config, 'scanner');
      if (!parsed.ok) {
        showToast(parsed.error);
        return;
      }
      const json = buildXrayConfigJson(parsed.data, tunnelSettings, true);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `xray-${item.ip.replace(/[:.]/g, '-')}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('فایل Xray JSON شامل Fragment ذخیره شد.');
    },
    [showToast, tunnelSettings],
  );

  const handleTestVpnConfigDelay = useCallback(
    (cfg: UnifiedProxyConfig) => {
      if (isNativeAndroidVpn() && window.AndroidVpn?.testConfigDelay) {
        setTestingConfigId(cfg.id);
        window.AndroidVpn.testConfigDelay(
          cfg.id,
          buildXrayConfigJson(cfg, tunnelSettings, false),
          tunnelSettings.testUrl,
        );
        showToast(`تست پینگ واقعی Xray روی ${cfg.name} شروع شد...`);
        return;
      }
      showToast('تست پینگ واقعی Xray-core (generate_204) روی APK اندروید اجرا می‌شود.');
    },
    [showToast, tunnelSettings],
  );

  const navItems: { id: ActiveTab; label: string; icon: typeof Radar }[] = [
    { id: 'scanner', label: 'اسکنر', icon: Radar },
    { id: 'vpn', label: vpnState.status === 'connected' ? 'VPN · متصل' : 'VPN', icon: Shield },
    { id: 'sni', label: 'موتور SNI', icon: Globe },
    {
      id: 'history',
      label: `تاریخچه${history.length + pinnedItems.length ? ` (${history.length})` : ''}`,
      icon: History,
    },
    { id: 'local', label: 'نصب برنامه', icon: Smartphone },
  ];

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E2E8F0]">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1E2B45] bg-[#0B1120]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            اسکنر کلودفلر
          </button>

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

          <div className="flex items-center shrink-0">
            <PWAInstallButton
              variant="header"
              onInstalled={() => showToast('برنامه با موفقیت روی دستگاه نصب شد.')}
            />
          </div>
        </div>
      </header>

      <OfflineIndicator />

      <main className="mx-auto max-w-7xl px-4 pt-6 pb-24 sm:px-6 md:pb-12 lg:px-8 lg:pt-8">
        <div className="mb-6">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-white sm:text-3xl">
            اسکنر هوشمند آیپی تمیز کلودفلر
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-[#94A3B8]">
            تست واقعی اتصال TLS + SNI، اندازه‌گیری ثبات (Jitter و Packet Loss) و سرعت دانلود، با پروفایل‌های ذخیره و خروجی Base64 / TXT / JSON / QR برای v2rayNG.
          </p>
        </div>

        {activeTab === 'scanner' && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Configuration Column */}
            <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6 lg:col-span-5">
              {/* Saved Profiles Bar */}
              <div className="mb-4 border-b border-[#1E2B45] pb-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#CBD5E1]">پروفایل‌های ذخیره‌شده</span>
                  <button
                    type="button"
                    onClick={() => setShowSaveProfile((v) => !v)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#60A5FA] transition-colors hover:bg-[#1E2B45] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    ذخیره پروفایل
                  </button>
                </div>

                {profiles.length > 0 && (
                  <div className="mt-2 flex items-center gap-2">
                    <select
                      value={selectedProfileId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedProfileId(id);
                        const match = profiles.find((p) => p.id === id);
                        if (match) {
                          setSettings((prev) => ({ ...prev, template: match.template }));
                          showToast(`پروفایل «${match.name}» بارگذاری شد.`);
                        }
                      }}
                      className="min-h-[40px] flex-1 rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                    >
                      <option value="">انتخاب پروفایل ذخیره‌شده...</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    {selectedProfileId && (
                      <button
                        type="button"
                        onClick={handleDeleteProfile}
                        aria-label="حذف پروفایل انتخاب‌شده"
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5] shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}

                {showSaveProfile && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      value={newProfileName}
                      onChange={(e) => setNewProfileName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveProfile();
                      }}
                      placeholder="نام پروفایل (مثلاً ورکر اصلی)"
                      className="min-h-[40px] flex-1 rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      className="min-h-[40px] rounded-xl bg-[#3B82F6] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap shrink-0"
                    >
                      ثبت
                    </button>
                  </div>
                )}
              </div>

              {/* Template Editor */}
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
                    onClick={() => {
                      setSettings((prev) => ({ ...prev, template: DEFAULT_TEMPLATE }));
                      setSelectedProfileId('');
                    }}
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
                    <dt className="text-[#64748B]">پورت · FP · نوع</dt>
                    <dd className="mt-0.5 truncate font-mono text-[#CBD5E1] tabular-nums" dir="ltr">
                      {effectivePort} · {settings.fpOverride || parsedTemplate.data.fingerprint} ·{' '}
                      {parsedTemplate.data.type}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-2 text-xs text-[#FCA5A5]">{parsedTemplate.error}</p>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('sni')}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#60A5FA] transition-colors hover:text-white"
              >
                <Globe className="h-3.5 w-3.5" />
                جست‌وجو و تست رایگان SNI و Host سالم
              </button>

              {/* Country IP Pool Selector */}
              <div className="mt-5 border-t border-[#1E2B45] pt-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#CBD5E1]">کشور / منطقه آیپی</span>
                  <span className="font-mono text-[11px] text-[#64748B]" dir="ltr">
                    {selectedCountryMeta.registry} · {selectedCountryMeta.colosLabel}
                  </span>
                </div>
                <div
                  className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3"
                  role="group"
                  aria-label="انتخاب کشور آیپی"
                >
                  {COUNTRY_PRESETS.map((c) => {
                    const active = settings.country === c.code;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            country: c.code as CountryCode,
                            selectedCidrs: [],
                          }))
                        }
                        className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                            : 'border-[#233252] bg-[#0B1222] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        <span aria-hidden="true">{c.flag}</span>
                        <span>{c.nameFa}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* IP Mode */}
              <div className="mt-4">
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
                        className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active ? 'bg-[#3B82F6] text-white' : 'text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scoring Preset */}
              <div className="mt-4">
                <span className="block text-xs font-medium text-[#CBD5E1]">اولویت رتبه‌بندی</span>
                <div
                  className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-[#0B1222] p-1"
                  role="group"
                  aria-label="انتخاب اولویت اسکن"
                >
                  {(
                    [
                      { id: 'balanced', label: 'متعادل' },
                      { id: 'ping', label: 'کمترین پینگ' },
                      { id: 'speed', label: 'بیشترین سرعت' },
                    ] as const
                  ).map((option) => {
                    const active = settings.preset === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({ ...prev, preset: option.id as ScorePreset }))
                        }
                        className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active ? 'bg-[#1E2B45] text-white' : 'text-[#94A3B8] hover:text-white'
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
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 text-xs text-white outline-none transition-colors focus:border-[#3B82F6]"
                  >
                    <option value={150}>سریع (۱۵۰ آیپی)</option>
                    <option value={300}>استاندارد (۳۰۰ آیپی)</option>
                    <option value={500}>عمیق (۵۰۰ آیپی)</option>
                    <option value={800}>حداکثری (۸۰۰ آیپی)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#CBD5E1]">تعداد خروجی</span>
                  <select
                    value={settings.top}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, top: Number(e.target.value) }))
                    }
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 text-xs text-white outline-none transition-colors focus:border-[#3B82F6]"
                  >
                    <option value={5}>۵ کانفیگ برتر</option>
                    <option value={10}>۱۰ کانفیگ برتر</option>
                    <option value={15}>۱۵ کانفیگ برتر</option>
                    <option value={20}>۲۰ کانفیگ برتر</option>
                    <option value={30}>۳۰ کانفیگ برتر</option>
                  </select>
                </label>
              </div>

              {/* Pro Advanced Settings */}
              <div className="mt-4 border-t border-[#1E2B45] pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  aria-expanded={showAdvanced}
                  className="flex min-h-[40px] w-full items-center justify-between text-xs font-medium text-[#94A3B8] transition-colors hover:text-white"
                >
                  <span>
                    تنظیمات حرفه‌ای اسکن
                    {settings.selectedCidrs.length > 0
                      ? ` (${settings.selectedCidrs.length} بازه انتخابی)`
                      : ''}
                  </span>
                  {showAdvanced ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {showAdvanced && (
                  <div className="mt-3 space-y-4 pb-1">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="block text-xs text-[#CBD5E1]">پورت TLS</span>
                        <select
                          value={settings.portOverride ?? ''}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              portOverride: e.target.value ? Number(e.target.value) : null,
                            }))
                          }
                          className="mt-1.5 min-h-[40px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                          dir="ltr"
                        >
                          <option value="">Template ({parsedTemplate.ok ? parsedTemplate.data.port : 443})</option>
                          {CF_TLS_PORTS.map((port) => (
                            <option key={port} value={port}>
                              {port}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block">
                        <span className="block text-xs text-[#CBD5E1]">Fingerprint</span>
                        <select
                          value={settings.fpOverride}
                          onChange={(e) =>
                            setSettings((prev) => ({ ...prev, fpOverride: e.target.value }))
                          }
                          className="mt-1.5 min-h-[40px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                        >
                          {FINGERPRINT_OPTIONS.map((opt) => (
                            <option key={opt.value || 'default'} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="block">
                      <span className="block text-xs text-[#CBD5E1]">قالب نام کانفیگ (Remark)</span>
                      <select
                        value={settings.remarkFormat}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            remarkFormat: e.target.value as RemarkFormat,
                          }))
                        }
                        className="mt-1.5 min-h-[40px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                      >
                        <option value="detailed">کامل (نام اصلی | پینگ | سرعت)</option>
                        <option value="compact">خلاصه (پینگ · سرعت)</option>
                        <option value="plain">فقط نام اصلی قالب</option>
                      </select>
                    </label>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#CBD5E1]">اتصال هم‌زمان</span>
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
                        className="mt-1.5 w-full accent-[#3B82F6]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#CBD5E1]">مهلت پاسخ (Timeout)</span>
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
                        className="mt-1.5 w-full accent-[#3B82F6]"
                      />
                    </div>

                    <div className="space-y-2.5">
                      <label className="flex min-h-[34px] cursor-pointer items-center justify-between gap-3 text-xs text-[#CBD5E1]">
                        <span>حالت سخت‌گیرانه (تأیید واقعی WebSocket 101 و TLS)</span>
                        <input
                          type="checkbox"
                          checked={settings.strictMode}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              strictMode: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-[#233252] accent-[#10B981]"
                        />
                      </label>

                      <div className="flex items-center justify-between gap-3 text-xs text-[#CBD5E1]">
                        <span>حداقل سرعت قابل قبول (Mbps)</span>
                        <select
                          value={settings.minSpeedMbps}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              minSpeedMbps: Number(e.target.value) || 0,
                            }))
                          }
                          className="min-h-[34px] rounded-lg border border-[#233252] bg-[#0B1222] px-2.5 py-1 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                          dir="ltr"
                        >
                          <option value={0}>بدون محدودیت</option>
                          <option value={0.5}>0.5 Mbps</option>
                          <option value={1}>1 Mbps</option>
                          <option value={2}>2 Mbps</option>
                          <option value={5}>5 Mbps</option>
                        </select>
                      </div>

                      <label className="flex min-h-[34px] cursor-pointer items-center justify-between gap-3 text-xs text-[#CBD5E1]">
                        <span>تست ثبات و Jitter (۳ پروب اضافی روی برترها)</span>
                        <input
                          type="checkbox"
                          checked={settings.stabilityCheck}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              stabilityCheck: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-[#233252] accent-[#3B82F6]"
                        />
                      </label>

                      <label className="flex min-h-[34px] cursor-pointer items-center justify-between gap-3 text-xs text-[#CBD5E1]">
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

                    {/* Selective CIDR Range Picker */}
                    <div className="border-t border-[#1E2B45] pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setShowCidrPicker((v) => !v)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1] hover:text-white"
                        >
                          <span>
                            انتخاب بازه‌های CIDR{' '}
                            {settings.selectedCidrs.length === 0
                              ? '(همه بازه‌ها)'
                              : `(${settings.selectedCidrs.length})`}
                          </span>
                          {showCidrPicker ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {settings.selectedCidrs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSettings((prev) => ({ ...prev, selectedCidrs: [] }))}
                            className="text-[11px] text-[#60A5FA] hover:text-white"
                          >
                            ریست
                          </button>
                        )}
                      </div>

                      {showCidrPicker && (
                        <div className="mt-3 space-y-3">
                          <div>
                            <p className="mb-1.5 text-[11px] text-[#64748B]">IPv4</p>
                            <div className="flex flex-wrap gap-1.5" dir="ltr">
                              {CF_IPV4_CIDRS.map((cidr) => {
                                const active = settings.selectedCidrs.includes(cidr);
                                return (
                                  <button
                                    key={cidr}
                                    type="button"
                                    onClick={() => toggleCidrSelection(cidr)}
                                    className={`rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                                      active
                                        ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                                        : 'border-[#233252] bg-[#0B1222] text-[#94A3B8] hover:text-white'
                                    }`}
                                  >
                                    {cidr}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <div>
                            <p className="mb-1.5 text-[11px] text-[#64748B]">IPv6</p>
                            <div className="flex flex-wrap gap-1.5" dir="ltr">
                              {CF_IPV6_CIDRS.map((cidr) => {
                                const active = settings.selectedCidrs.includes(cidr);
                                return (
                                  <button
                                    key={cidr}
                                    type="button"
                                    onClick={() => toggleCidrSelection(cidr)}
                                    className={`rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                                      active
                                        ? 'border-[#10B981] bg-[#10B981]/20 text-white'
                                        : 'border-[#233252] bg-[#0B1222] text-[#94A3B8] hover:text-white'
                                    }`}
                                  >
                                    {cidr}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Primary CTA */}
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

            {/* Pipeline, Chart & Results Column */}
            <div className="space-y-5 lg:col-span-7">
              {/* Honest Network Context Bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-[#233252] bg-[#131C31] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs leading-relaxed text-[#CBD5E1]">
                    {nativeMode
                      ? 'اسکن مستقیم از طریق موتور بومی اندروید روی اینترنت واقعی سیم‌کارت یا وای‌فای شما اجرا می‌شود.'
                      : 'برای اسکن مستقیم روی شبکه سیم‌کارت بدون Termux، نسخه ۲ اپلیکیشن اندروید (APK) با تست Jitter و Base64 آماده دریافت است.'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    شبکه فعلی: <span className="text-[#E2E8F0]">{networkInfo.label}</span>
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
                      <dd
                        className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums"
                        dir="ltr"
                      >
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
                      <dd
                        className="mt-0.5 font-mono text-sm font-semibold text-[#60A5FA] tabular-nums"
                        dir="ltr"
                      >
                        {progress.bestPing !== null ? `${Math.round(progress.bestPing)} ms` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">
                        {progress.bestSpeed > 0 ? 'بهترین سرعت' : 'زمان سپری‌شده'}
                      </dt>
                      <dd
                        className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums"
                        dir="ltr"
                      >
                        {progress.bestSpeed > 0
                          ? `${progress.bestSpeed.toFixed(1)} Mbps`
                          : formatDuration(progress.elapsedMs)}
                      </dd>
                    </div>
                  </dl>

                  {progress.currentIp && isScanning && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                      <span className="truncate font-mono" dir="ltr">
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

                  {progress.diagnostics && (
                    <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-[#1E2B45] pt-3 text-[11px] text-[#94A3B8] tabular-nums">
                      <span>
                        تأییدشده: <strong className="font-mono text-[#34D399]">{progress.diagnostics.passed}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        رد WS: <strong className="font-mono text-[#F59E0B]">{progress.diagnostics.wsRejected}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        خطای TLS: <strong className="font-mono text-[#F87171]">{progress.diagnostics.tlsFailed}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        خطای کلودفلر: <strong className="font-mono text-[#F87171]">{progress.diagnostics.cfError}</strong>
                      </span>
                      {progress.diagnostics.highLoss > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            افت بسته: <strong className="font-mono text-[#F59E0B]">{progress.diagnostics.highLoss}</strong>
                          </span>
                        </>
                      )}
                      {progress.diagnostics.lowSpeed > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            سرعت کم: <strong className="font-mono text-[#94A3B8]">{progress.diagnostics.lowSpeed}</strong>
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* Visual Speed & Ping Comparison */}
              {results.length >= 2 && (
                <PerformanceChart
                  results={results}
                  onSelectIp={(ip) => setExpandedIp((prev) => (prev === ip ? null : ip))}
                />
              )}

              {/* Results */}
              <ResultsList
                results={results}
                pinnedIps={pinnedIpSet}
                isScanning={isScanning}
                canRetest={!nativeMode}
                retestingIp={retestingIp}
                stage={progress.stage}
                expandedIp={expandedIp}
                onExpandedIpChange={setExpandedIp}
                onTogglePin={handleTogglePin}
                onRetestIp={handleRetestIp}
                onCopy={copyText}
                onNotify={showToast}
                onOpenQr={(item) => setQrItem(item)}
                onOpenLocalRunner={() => setActiveTab('local')}
                onConnectConfig={handleConnectFromScanItem}
                onExportXrayJson={handleExportXrayJson}
              />
            </div>
          </div>
        )}

        {activeTab === 'vpn' && (
          <VpnPanel
            configs={vpnConfigs}
            selectedConfigId={selectedVpnConfigId}
            tunnelSettings={tunnelSettings}
            vpnState={vpnState}
            speedHistory={speedHistory}
            testingConfigId={testingConfigId}
            onSelectConfig={setSelectedVpnConfigId}
            onAddConfigs={(items) => {
              setVpnConfigs((prev) => [...items, ...prev].slice(0, 60));
              if (items[0]) setSelectedVpnConfigId(items[0].id);
            }}
            onRemoveConfig={(id) => {
              setVpnConfigs((prev) => prev.filter((c) => c.id !== id));
              if (selectedVpnConfigId === id) setSelectedVpnConfigId('');
            }}
            onClearConfigs={() => {
              setVpnConfigs([]);
              setSelectedVpnConfigId('');
              showToast('لیست کانفیگ‌های VPN پاک شد.');
            }}
            onUpdateTunnelSettings={setTunnelSettings}
            onConnect={(cfg) => connectToVpnConfig(cfg)}
            onConnectFastest={() => {
              const sorted = [...vpnConfigs].sort((a, b) => {
                const pa = typeof a.lastPingMs === 'number' && a.lastPingMs > 0 ? a.lastPingMs : 99999;
                const pb = typeof b.lastPingMs === 'number' && b.lastPingMs > 0 ? b.lastPingMs : 99999;
                return pa - pb;
              });
              connectToVpnConfig(sorted[0], sorted);
            }}
            onDisconnect={() => {
              if (isNativeAndroidVpn()) {
                window.AndroidVpn?.stopVpn?.();
                showToast('درخواست قطع اتصال ارسال شد.');
              }
            }}
            onTestDelay={handleTestVpnConfigDelay}
            onCopy={copyText}
            onNotify={showToast}
            onOpenLocalRunner={() => setActiveTab('local')}
          />
        )}

        {activeTab === 'sni' && (
          <SniFinderPanel
            currentSni={parsedTemplate.ok ? parsedTemplate.data.sni : ''}
            currentHost={parsedTemplate.ok ? parsedTemplate.data.host : ''}
            defaultPort={effectivePort}
            defaultCountry={settings.country}
            onApply={handleApplySniHost}
            onCopy={copyText}
            onNotify={showToast}
          />
        )}

        {activeTab === 'history' && (
          <HistoryPanel
            entries={history}
            pinnedItems={pinnedItems}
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
            onRemovePinned={(ip) => {
              setPinnedItems((prev) => prev.filter((item) => item.ip !== ip));
              showToast(`${ip} از پین‌شده‌ها حذف شد.`);
            }}
            onCopyText={copyText}
            onOpenQr={(item) => setQrItem(item)}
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

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="ناوبری موبایل"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1E2B45] bg-[#0B1120]/95 backdrop-blur-md md:hidden pb-safe"
      >
        <div className="grid h-14 grid-cols-5 items-center">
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

      <QrModal item={qrItem} onClose={() => setQrItem(null)} onCopy={copyText} />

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
