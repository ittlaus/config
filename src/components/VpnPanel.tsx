import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FileJson,
  Power,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  buildXrayConfigJson,
  formatBytesPerSec,
  formatTotalBytes,
  parseProxyBatch,
  type SplitTunnelMode,
  type TunnelSettings,
  type UnifiedProxyConfig,
} from '../lib/xrayConfig';
import {
  getInstalledAndroidApps,
  isNativeAndroidVpn,
  type InstalledAppInfo,
  type VpnRuntimeState,
} from '../lib/nativeBridge';

interface VpnPanelProps {
  configs: UnifiedProxyConfig[];
  selectedConfigId: string;
  tunnelSettings: TunnelSettings;
  vpnState: VpnRuntimeState;
  speedHistory: { down: number; up: number }[];
  testingConfigId: string | null;
  onSelectConfig: (id: string) => void;
  onAddConfigs: (items: UnifiedProxyConfig[]) => void;
  onRemoveConfig: (id: string) => void;
  onClearConfigs: () => void;
  onUpdateTunnelSettings: (next: TunnelSettings) => void;
  onConnect: (config?: UnifiedProxyConfig) => void;
  onConnectFastest: () => void;
  onDisconnect: () => void;
  onTestDelay: (config: UnifiedProxyConfig) => void;
  onCopy: (text: string, msg?: string) => void;
  onNotify: (msg: string) => void;
  onOpenLocalRunner: () => void;
}

function formatUptime(connectedSinceMs: number | null, nowMs: number): string {
  if (!connectedSinceMs || nowMs < connectedSinceMs) return '00:00:00';
  const totalSec = Math.floor((nowMs - connectedSinceMs) / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function VpnPanel({
  configs,
  selectedConfigId,
  tunnelSettings,
  vpnState,
  speedHistory,
  testingConfigId,
  onSelectConfig,
  onAddConfigs,
  onRemoveConfig,
  onClearConfigs,
  onUpdateTunnelSettings,
  onConnect,
  onConnectFastest,
  onDisconnect,
  onTestDelay,
  onCopy,
  onNotify,
  onOpenLocalRunner,
}: VpnPanelProps) {
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeSubTab, setActiveSubTab] = useState<'configs' | 'tunnel' | 'apps'>('configs');
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [appSearch, setAppSearch] = useState('');
  const [manualPkg, setManualPkg] = useState('');
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [appsLoaded, setAppsLoaded] = useState(false);

  const isNative = isNativeAndroidVpn();
  const isConnected = vpnState.status === 'connected';
  const isBusy = vpnState.status === 'connecting' || vpnState.status === 'reconnecting';

  const activeConfig = useMemo(
    () => configs.find((c) => c.id === selectedConfigId) || configs[0] || null,
    [configs, selectedConfigId],
  );

  useEffect(() => {
    if (!isConnected || !vpnState.connectedSinceMs) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isConnected, vpnState.connectedSinceMs]);

  useEffect(() => {
    if (activeSubTab === 'apps' && isNative && !appsLoaded) {
      setInstalledApps(getInstalledAndroidApps());
      setAppsLoaded(true);
    }
  }, [activeSubTab, isNative, appsLoaded]);

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    const list = installedApps.filter((app) => {
      if (!q) return !app.isSystem;
      return (
        app.label.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q)
      );
    });
    return list.slice(0, 80);
  }, [installedApps, appSearch]);

  const generatedJson = useMemo(() => {
    if (!activeConfig) return '';
    return buildXrayConfigJson(activeConfig, tunnelSettings, true);
  }, [activeConfig, tunnelSettings]);

  const sparkPath = useMemo(() => {
    const points = speedHistory.slice(-24);
    if (points.length < 2) return { down: '', up: '' };
    const maxVal = Math.max(
      1024,
      ...points.map((p) => Math.max(p.down, p.up)),
    );
    const w = 280;
    const h = 44;
    const toPath = (key: 'down' | 'up') =>
      points
        .map((p, idx) => {
          const x = (idx / (points.length - 1)) * w;
          const y = h - Math.min(1, p[key] / maxVal) * (h - 6) - 3;
          return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    return { down: toPath('down'), up: toPath('up') };
  }, [speedHistory]);

  const markCopied = (key: string) => {
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleImport = () => {
    setImportError(null);
    const { configs: parsed, errors } = parseProxyBatch(importText, 'manual');
    if (parsed.length === 0) {
      setImportError('هیچ لینک معتبری (vless://، vmess:// یا trojan://) پیدا نشد.');
      return;
    }
    onAddConfigs(parsed);
    setImportText('');
    onNotify(
      errors > 0
        ? `${parsed.length} کانفیگ اضافه شد (${errors} خط نامعتبر نادیده گرفته شد).`
        : `${parsed.length} کانفیگ با موفقیت اضافه شد.`,
    );
  };

  const handlePasteImport = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setImportText(text);
        setImportError(null);
      }
    } catch {
      setImportError('دسترسی به کلیپ‌بورد در دسترس نیست؛ لینک‌ها را دستی جای‌گذاری کنید.');
    }
  };

  const handleDownloadJson = () => {
    if (!activeConfig || !generatedJson) return;
    const blob = new Blob([generatedJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xray-${activeConfig.protocol}-${activeConfig.port}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('فایل JSON استاندارد Xray-core ذخیره شد.');
  };

  const togglePackage = (pkg: string) => {
    const clean = pkg.trim();
    if (!clean) return;
    const exists = tunnelSettings.splitPackages.includes(clean);
    const nextPackages = exists
      ? tunnelSettings.splitPackages.filter((p) => p !== clean)
      : [...tunnelSettings.splitPackages, clean];
    onUpdateTunnelSettings({ ...tunnelSettings, splitPackages: nextPackages });
  };

  const handleAddManualPkg = () => {
    const clean = manualPkg.trim();
    if (!/^[a-zA-Z0-9._-]{3,120}$/.test(clean)) {
      onNotify('نام پکیج اندروید معتبر نیست (مثال: ir.shaparak.app).');
      return;
    }
    if (!tunnelSettings.splitPackages.includes(clean)) {
      onUpdateTunnelSettings({
        ...tunnelSettings,
        splitPackages: [...tunnelSettings.splitPackages, clean],
      });
    }
    setManualPkg('');
  };

  const statusText =
    vpnState.status === 'connected'
      ? 'متصل به تونل Xray-core'
      : vpnState.status === 'connecting'
        ? 'در حال برقراری اتصال...'
        : vpnState.status === 'reconnecting'
          ? 'در حال جابه‌جایی خودکار...'
          : vpnState.status === 'error'
            ? vpnState.lastError || 'خطا در اتصال تونل'
            : 'قطع';

  return (
    <div className="space-y-6">
      {/* Main Connection Anchor */}
      <section className="rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
              <span
                className={
                  isConnected
                    ? 'font-medium text-[#34D399]'
                    : vpnState.status === 'error'
                      ? 'font-medium text-[#F87171]'
                      : isBusy
                        ? 'font-medium text-[#FBBF24]'
                        : 'text-[#CBD5E1]'
                }
              >
                {statusText}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isNative
                  ? vpnState.coreAvailable
                    ? 'هسته بومی Xray-core فعال'
                    : 'نیازمند بیلد با libv2ray.aar'
                  : 'پیش‌نمایش وب (تونل سیستمی در APK اندروید)'}
              </span>
              {tunnelSettings.fragment.enabled && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#60A5FA]">TLS Fragment</span>
                </>
              )}
              {tunnelSettings.iranBypass && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>عبور مستقیم ایران</span>
                </>
              )}
            </div>

            <h2 className="truncate text-xl font-bold text-white">
              {isConnected && vpnState.activeName
                ? vpnState.activeName
                : activeConfig
                  ? activeConfig.name
                  : 'کانفیگی انتخاب نشده است'}
            </h2>

            {activeConfig && (
              <p className="truncate font-mono text-xs text-[#94A3B8]" dir="ltr">
                {activeConfig.protocol.toUpperCase()} · {activeConfig.transport.toUpperCase()} ·{' '}
                {activeConfig.security.toUpperCase()} · {activeConfig.address}:{activeConfig.port}
                {vpnState.failoverCount > 0 ? ` · failover ${vpnState.failoverCount}` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isConnected || isBusy ? (
              <button
                type="button"
                onClick={onDisconnect}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#EF4444] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#DC2626] whitespace-nowrap"
              >
                <Power className="h-4 w-4" />
                قطع اتصال
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onConnect(activeConfig || undefined)}
                  disabled={!activeConfig}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 py-2.5 text-sm font-semibold text-[#052E16] transition-colors hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <Power className="h-4 w-4" />
                  اتصال VPN
                </button>
                <button
                  type="button"
                  onClick={onConnectFastest}
                  disabled={configs.length === 0}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#233252] bg-[#0B1222] px-4 py-2.5 text-sm font-medium text-[#E2E8F0] transition-colors hover:border-[#3B82F6] hover:text-white disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <Zap className="h-4 w-4 text-[#FBBF24]" />
                  اتصال به سریع‌ترین
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live Metrics Strip (real values only; dashes when disconnected or on web) */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#1E2B45] pt-5 sm:grid-cols-4">
          <div>
            <p className="text-xs text-[#94A3B8]">پینگ واقعی داخل تونل</p>
            <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums" dir="ltr">
              {vpnState.tunnelPingMs !== null ? `${vpnState.tunnelPingMs} ms` : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#94A3B8]">دانلود زنده</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#34D399] tabular-nums" dir="ltr">
              {isConnected ? formatBytesPerSec(vpnState.downloadBps) : '—'}
            </p>
            {isConnected && (
              <p className="font-mono text-[11px] text-[#64748B] tabular-nums" dir="ltr">
                {formatTotalBytes(vpnState.totalDownBytes)}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-[#94A3B8]">آپلود زنده</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#60A5FA] tabular-nums" dir="ltr">
              {isConnected ? formatBytesPerSec(vpnState.uploadBps) : '—'}
            </p>
            {isConnected && (
              <p className="font-mono text-[11px] text-[#64748B] tabular-nums" dir="ltr">
                {formatTotalBytes(vpnState.totalUpBytes)}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-[#94A3B8]">مدت اتصال</p>
            <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums" dir="ltr">
              {isConnected ? formatUptime(vpnState.connectedSinceMs, nowMs) : '00:00:00'}
            </p>
          </div>
        </div>

        {/* Live throughput sparkline when active */}
        {isConnected && sparkPath.down && (
          <div className="mt-4 rounded-xl border border-[#1E2B45] bg-[#0B1222] px-4 py-2.5">
            <svg viewBox="0 0 280 44" className="h-11 w-full" preserveAspectRatio="none" aria-hidden="true">
              <path d={sparkPath.down} fill="none" stroke="#10B981" strokeWidth="1.8" strokeLinejoin="round" />
              <path d={sparkPath.up} fill="none" stroke="#3B82F6" strokeWidth="1.4" strokeLinejoin="round" opacity="0.85" />
            </svg>
          </div>
        )}

        {/* Honest Web Browser Guidance */}
        {!isNative && (
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-[#233252] bg-[#0B1222] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                مرورگرها اجازه ایجاد تونل VPN سیستم‌عامل را ندارند. تمام تنظیمات چندپروتکلی، TLS Fragment، تفکیک برنامه‌ها و خروجی Xray JSON همین‌جا آماده است و اتصال سیستمی واقعی داخل{' '}
                <span className="font-mono text-white" dir="ltr">APK com.fazel.rezazadeh</span>{' '}
                با هسته Xray-core انجام می‌شود.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLocalRunner}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-[#233252] px-4 py-2 text-xs font-medium text-white transition-colors hover:border-[#3B82F6] whitespace-nowrap"
            >
              دریافت APK اندروید
            </button>
          </div>
        )}
      </section>

      {/* Sub-navigation for VPN Workspace */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#131C31] p-1 border border-[#233252] w-fit">
        {(
          [
            { id: 'configs', label: `کانفیگ‌ها (${configs.length})` },
            { id: 'tunnel', label: 'Fragment و مسیریابی' },
            { id: 'apps', label: `تفکیک برنامه‌ها (${tunnelSettings.splitPackages.length})` },
          ] as const
        ).map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active ? 'bg-[#1E2B45] text-white' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Configs Manager */}
      {activeSubTab === 'configs' && (
        <section className="space-y-5 rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
          <div className="space-y-3 border-b border-[#1E2B45] pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  افزودن کانفیگ (VLESS / VMess / Trojan)
                </h3>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  پشتیبانی از WS، gRPC، TCP و TLS / XTLS-Reality — تکی یا چندخطی
                </p>
              </div>
              <button
                type="button"
                onClick={handlePasteImport}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#233252] bg-[#0B1222] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                جای‌گذاری
              </button>
            </div>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={3}
              dir="ltr"
              placeholder="vless://... | vmess://... | trojan://..."
              className="w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3.5 py-2.5 font-mono text-xs text-[#E2E8F0] placeholder-[#475569] outline-none transition-colors focus:border-[#3B82F6]"
            />
            {importError && <p className="text-xs text-[#F87171]">{importError}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleImport}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
              >
                افزودن به لیست VPN
              </button>
              {activeConfig && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowJsonPreview((p) => !p)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#233252] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    {showJsonPreview ? 'بستن پیش‌نمایش Xray JSON' : 'پیش‌نمایش Xray JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#233252] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    دانلود JSON
                  </button>
                </>
              )}
              {configs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearConfigs}
                  className="mr-auto inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs text-[#94A3B8] transition-colors hover:bg-[#1E2B45] hover:text-[#F87171] whitespace-nowrap"
                >
                  پاک‌سازی لیست
                </button>
              )}
            </div>

            {showJsonPreview && generatedJson && (
              <div className="rounded-xl border border-[#1E2B45] bg-[#0B1222] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs text-[#94A3B8]">
                    خروجی کامل Xray-core (شامل Fragment و دور زدن ایران)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onCopy(generatedJson, 'پیکربندی Xray JSON کپی شد.');
                      markCopied('xray-json');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1E2B45] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#3B82F6]"
                  >
                    {copiedId === 'xray-json' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedId === 'xray-json' ? 'کپی شد' : 'کپی JSON'}
                  </button>
                </div>
                <pre
                  className="max-h-72 overflow-auto font-mono text-[11px] leading-relaxed text-[#CBD5E1]"
                  dir="ltr"
                >
                  {generatedJson}
                </pre>
              </div>
            )}
          </div>

          {configs.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#94A3B8]">
              هنوز کانفیگی در لیست VPN ذخیره نشده است. یک لینک وارد کنید یا از تب اسکنر روی «اتصال با VPN» بزنید.
            </p>
          ) : (
            <div className="divide-y divide-[#1E2B45]">
              {configs.map((cfg) => {
                const isSelected = activeConfig?.id === cfg.id;
                const isActiveTunnel = isConnected && vpnState.activeConfigId === cfg.id;
                const isTesting = testingConfigId === cfg.id;
                return (
                  <div
                    key={cfg.id}
                    className={`flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between ${
                      isSelected ? 'opacity-100' : 'opacity-90'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectConfig(cfg.id)}
                      className="min-w-0 flex-1 text-right"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate text-sm font-semibold text-white">
                          {cfg.name}
                        </span>
                        {isActiveTunnel && (
                          <span className="text-xs font-medium text-[#34D399]">· متصل</span>
                        )}
                        {!isActiveTunnel && isSelected && (
                          <span className="text-xs font-medium text-[#60A5FA]">· انتخاب‌شده</span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-[#94A3B8] tabular-nums" dir="ltr">
                        <span>{cfg.protocol.toUpperCase()}</span>
                        <span>·</span>
                        <span>{cfg.transport.toUpperCase()}</span>
                        <span>·</span>
                        <span>{cfg.security.toUpperCase()}</span>
                        <span>·</span>
                        <span className="truncate max-w-[200px]">
                          {cfg.address}:{cfg.port}
                        </span>
                        {typeof cfg.lastPingMs === 'number' && cfg.lastPingMs > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-[#34D399]">{Math.round(cfg.lastPingMs)} ms</span>
                          </>
                        )}
                        {cfg.lastPingMs === -1 && (
                          <>
                            <span>·</span>
                            <span className="text-[#F87171]">ناموفق</span>
                          </>
                        )}
                        {cfg.lastWsOk && (
                          <>
                            <span>·</span>
                            <span className="text-[#60A5FA]">WS 101</span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onTestDelay(cfg)}
                        disabled={isTesting}
                        aria-label={`تست پینگ واقعی ${cfg.name}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#233252] px-3 py-1.5 text-xs text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white disabled:opacity-45 whitespace-nowrap"
                      >
                        <Activity className={`h-3.5 w-3.5 ${isTesting ? 'animate-pulse text-[#60A5FA]' : ''}`} />
                        {isTesting ? 'در حال تست...' : 'تست پینگ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onConnect(cfg)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E2B45] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#10B981] hover:text-[#052E16] whitespace-nowrap"
                      >
                        <Power className="h-3.5 w-3.5" />
                        اتصال
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onCopy(cfg.rawUri, 'لینک کانفیگ کپی شد.');
                          markCopied(cfg.id);
                        }}
                        aria-label="کپی لینک کانفیگ"
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#233252] text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white"
                      >
                        {copiedId === cfg.id ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveConfig(cfg.id)}
                        aria-label="حذف کانفیگ"
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#233252] text-[#94A3B8] transition-colors hover:border-[#EF4444]/60 hover:text-[#F87171]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tunnel Settings: Fragment, Iran Bypass, Auto-Failover */}
      {activeSubTab === 'tunnel' && (
        <section className="space-y-6 rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
          <div className="space-y-4 border-b border-[#1E2B45] pb-5">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <span className="text-sm font-semibold text-white">TLS Fragment</span>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  قطعه‌قطعه کردن بسته TLS ClientHello برای عبور از محدودیت SNI در اپراتورها
                </p>
              </div>
              <input
                type="checkbox"
                checked={tunnelSettings.fragment.enabled}
                onChange={(e) =>
                  onUpdateTunnelSettings({
                    ...tunnelSettings,
                    fragment: { ...tunnelSettings.fragment, enabled: e.target.checked },
                  })
                }
                className="h-5 w-5 accent-[#3B82F6]"
              />
            </label>

            {tunnelSettings.fragment.enabled && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="space-y-1 text-xs text-[#94A3B8]">
                  <span>حالت بسته‌ها (Packets)</span>
                  <select
                    value={tunnelSettings.fragment.packets}
                    onChange={(e) =>
                      onUpdateTunnelSettings({
                        ...tunnelSettings,
                        fragment: {
                          ...tunnelSettings.fragment,
                          packets: e.target.value as TunnelSettings['fragment']['packets'],
                        },
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                    dir="ltr"
                  >
                    <option value="tlshello">tlshello</option>
                    <option value="1-3">1-3</option>
                    <option value="1-5">1-5</option>
                    <option value="1-1">1-1</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-[#94A3B8]">
                  <span>طول قطعه (Length)</span>
                  <input
                    type="text"
                    value={tunnelSettings.fragment.length}
                    onChange={(e) =>
                      onUpdateTunnelSettings({
                        ...tunnelSettings,
                        fragment: { ...tunnelSettings.fragment, length: e.target.value },
                      })
                    }
                    dir="ltr"
                    placeholder="100-200"
                    className="min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                  />
                </label>
                <label className="space-y-1 text-xs text-[#94A3B8]">
                  <span>فاصله زمانی (ms Interval)</span>
                  <input
                    type="text"
                    value={tunnelSettings.fragment.interval}
                    onChange={(e) =>
                      onUpdateTunnelSettings({
                        ...tunnelSettings,
                        fragment: { ...tunnelSettings.fragment, interval: e.target.value },
                      })
                    }
                    dir="ltr"
                    placeholder="10-20"
                    className="min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="space-y-4 border-b border-[#1E2B45] pb-5">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <span className="text-sm font-semibold text-white">دور زدن مستقیم سایت‌های ایران</span>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  عبور مستقیم <span className="font-mono" dir="ltr">geoip:ir</span>،{' '}
                  <span className="font-mono" dir="ltr">geosite:ir</span> و شبکه داخلی بدون تونل
                </p>
              </div>
              <input
                type="checkbox"
                checked={tunnelSettings.iranBypass}
                onChange={(e) =>
                  onUpdateTunnelSettings({ ...tunnelSettings, iranBypass: e.target.checked })
                }
                className="h-5 w-5 accent-[#3B82F6]"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-[#94A3B8]">
                <span>DNS خارج (از داخل تونل)</span>
                <input
                  type="text"
                  value={tunnelSettings.dnsRemote}
                  onChange={(e) =>
                    onUpdateTunnelSettings({ ...tunnelSettings, dnsRemote: e.target.value })
                  }
                  dir="ltr"
                  className="min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                />
              </label>
              <label className="space-y-1 text-xs text-[#94A3B8]">
                <span>DNS محلی ایران</span>
                <input
                  type="text"
                  value={tunnelSettings.dnsLocal}
                  onChange={(e) =>
                    onUpdateTunnelSettings({ ...tunnelSettings, dnsLocal: e.target.value })
                  }
                  dir="ltr"
                  className="min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                />
              </label>
            </div>
          </div>

          <div className="space-y-4">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <span className="text-sm font-semibold text-white">جابه‌جایی خودکار در قطعی (Auto-Failover)</span>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  پایش واقعی داخل تونل و سوئیچ خودکار به کانفیگ تأییدشده بعدی در صورت قطعی
                </p>
              </div>
              <input
                type="checkbox"
                checked={tunnelSettings.autoFailover}
                onChange={(e) =>
                  onUpdateTunnelSettings({ ...tunnelSettings, autoFailover: e.target.checked })
                }
                className="h-5 w-5 accent-[#3B82F6]"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-[#94A3B8]">
                <span>فاصله بررسی سلامت (ثانیه)</span>
                <input
                  type="number"
                  min={10}
                  max={120}
                  value={tunnelSettings.failoverIntervalSec}
                  onChange={(e) =>
                    onUpdateTunnelSettings({
                      ...tunnelSettings,
                      failoverIntervalSec: Math.max(10, Math.min(120, Number(e.target.value) || 20)),
                    })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                />
              </label>
              <label className="space-y-1 text-xs text-[#94A3B8]">
                <span>تعداد خطای متوالی قبل از جابه‌جایی</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={tunnelSettings.failoverMaxErrors}
                  onChange={(e) =>
                    onUpdateTunnelSettings({
                      ...tunnelSettings,
                      failoverMaxErrors: Math.max(1, Math.min(10, Number(e.target.value) || 3)),
                    })
                  }
                  className="min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                />
              </label>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-[#1E2B45] pt-4">
              <div>
                <span className="text-sm font-medium text-white">فعال‌سازی Mux</span>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  ترکیب چند اتصال روی یک کانال (برای Reality با Flow غیرفعال می‌ماند)
                </p>
              </div>
              <input
                type="checkbox"
                checked={tunnelSettings.muxEnabled}
                onChange={(e) =>
                  onUpdateTunnelSettings({ ...tunnelSettings, muxEnabled: e.target.checked })
                }
                className="h-5 w-5 accent-[#3B82F6]"
              />
            </label>
          </div>
        </section>
      )}

      {/* Per-App Split Tunneling */}
      {activeSubTab === 'apps' && (
        <section className="space-y-5 rounded-2xl border border-[#233252] bg-[#131C31] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">تفکیک ترافیک برنامه‌ها</h3>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                انتخاب کنید کدام برنامه‌های اندروید از تونل عبور کنند یا مستقیم وصل شوند
              </p>
            </div>
            {isNative && (
              <button
                type="button"
                onClick={() => {
                  setInstalledApps(getInstalledAndroidApps());
                  setAppsLoaded(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#233252] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                بروزرسانی لیست
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0B1222] p-1 w-fit">
            {(
              [
                { id: 'all', label: 'همه برنامه‌ها' },
                { id: 'include', label: 'فقط انتخاب‌شده‌ها' },
                { id: 'exclude', label: 'به جز انتخاب‌شده‌ها' },
              ] as { id: SplitTunnelMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateTunnelSettings({ ...tunnelSettings, splitMode: opt.id })}
                className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  tunnelSettings.splitMode === opt.id
                    ? 'bg-[#1E2B45] text-white'
                    : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {tunnelSettings.splitMode !== 'all' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualPkg}
                  onChange={(e) => setManualPkg(e.target.value)}
                  dir="ltr"
                  placeholder="com.example.app"
                  className="min-h-[42px] flex-1 rounded-xl border border-[#233252] bg-[#0B1222] px-3.5 py-2 font-mono text-xs text-white outline-none focus:border-[#3B82F6]"
                />
                <button
                  type="button"
                  onClick={handleAddManualPkg}
                  className="min-h-[42px] rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap"
                >
                  افزودن پکیج
                </button>
              </div>

              {tunnelSettings.splitPackages.length > 0 && (
                <div className="divide-y divide-[#1E2B45] rounded-xl border border-[#1E2B45] bg-[#0B1222] px-3">
                  {tunnelSettings.splitPackages.map((pkg) => (
                    <div key={pkg} className="flex min-h-[42px] items-center justify-between gap-2 py-2">
                      <span className="truncate font-mono text-xs text-[#E2E8F0]" dir="ltr">
                        {pkg}
                      </span>
                      <button
                        type="button"
                        onClick={() => togglePackage(pkg)}
                        className="text-xs text-[#F87171] hover:underline"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {isNative && (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={appSearch}
                      onChange={(e) => setAppSearch(e.target.value)}
                      placeholder="جست‌وجو در برنامه‌های نصب‌شده..."
                      className="min-h-[42px] w-full rounded-xl border border-[#233252] bg-[#0B1222] pr-9 pl-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
                    />
                  </div>
                  <div className="max-h-72 divide-y divide-[#1E2B45] overflow-y-auto rounded-xl border border-[#1E2B45] bg-[#0B1222]">
                    {filteredApps.map((app) => {
                      const checked = tunnelSettings.splitPackages.includes(app.packageName);
                      return (
                        <label
                          key={app.packageName}
                          className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 px-3.5 py-2 hover:bg-[#131C31]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-white">{app.label}</p>
                            <p className="truncate font-mono text-[11px] text-[#64748B]" dir="ltr">
                              {app.packageName}
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePackage(app.packageName)}
                            className="h-4 w-4 shrink-0 accent-[#3B82F6]"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tunnelSettings.splitMode === 'all' && (
            <div className="flex items-start gap-2.5 text-xs text-[#94A3B8]">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
              <p>در حال حاضر ترافیک تمام برنامه‌ها (به جز خود این برنامه برای جلوگیری از حلقه VPN) طبق قوانین مسیریابی مدیریت می‌شود.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
