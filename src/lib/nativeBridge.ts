import type { ScanDiagnostics, ScanResultItem } from './vless';

export interface NativeScanPayload {
  type: 'status' | 'progress' | 'candidate' | 'done' | 'error';
  msg?: string;
  phase?: 'detect' | 'stage1' | 'stage2';
  stage?: 1 | 2;
  done?: number;
  total?: number;
  alive?: number;
  currentIp?: string;
  bestPing?: number;
  bestSpeed?: number;
  ipv6Supported?: boolean | null;
  totalScanned?: number;
  aliveCount?: number;
  elapsedMs?: number;
  diagnostics?: ScanDiagnostics;
  item?: ScanResultItem;
  results?: ScanResultItem[];
}

export type VpnConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface VpnRuntimeState {
  status: VpnConnectionStatus;
  activeConfigId: string;
  activeName: string;
  activeEndpoint: string;
  activeProtocol: string;
  uploadBps: number;
  downloadBps: number;
  totalUpBytes: number;
  totalDownBytes: number;
  tunnelPingMs: number | null;
  connectedSinceMs: number | null;
  failoverCount: number;
  lastError: string | null;
  coreAvailable: boolean;
  coreVersion?: string;
}

export const INITIAL_VPN_STATE: VpnRuntimeState = {
  status: 'disconnected',
  activeConfigId: '',
  activeName: '',
  activeEndpoint: '',
  activeProtocol: '',
  uploadBps: 0,
  downloadBps: 0,
  totalUpBytes: 0,
  totalDownBytes: 0,
  tunnelPingMs: null,
  connectedSinceMs: null,
  failoverCount: 0,
  lastError: null,
  coreAvailable: false,
};

export interface InstalledAppInfo {
  packageName: string;
  label: string;
  isSystem: boolean;
}

export interface NativeAndroidScannerBridge {
  startScan: (paramsJson: string) => void;
  startSniScan?: (paramsJson: string) => void;
  probeIp?: (paramsJson: string) => void;
  stopScan: () => void;
  copyText?: (text: string) => boolean;
  shareText?: (text: string) => boolean;
  getNetworkInfo?: () => string;
  openV2rayNG?: () => boolean;
}

export interface NativeAndroidVpnBridge {
  startVpn: (payloadJson: string) => boolean;
  stopVpn: () => boolean;
  getVpnState: () => string;
  testConfigDelay: (id: string, configJson: string, testUrl: string) => void;
  getInstalledApps: () => string;
  isXrayCoreAvailable: () => boolean;
  saveTunnelSettings?: (settingsJson: string) => boolean;
}

declare global {
  interface Window {
    AndroidScanner?: NativeAndroidScannerBridge;
    AndroidVpn?: NativeAndroidVpnBridge;
    __onNativeScanEvent?: (jsonPayload: string) => void;
    __onNativeProbeResult?: (jsonPayload: string) => void;
    __onNativeVpnState?: (jsonPayload: string) => void;
    __onNativeDelayResult?: (jsonPayload: string) => void;
  }
}

export interface DetectedNetworkInfo {
  label: string;
  connectionType: 'cellular' | 'wifi' | 'ethernet' | 'unknown';
  effectiveType?: string;
  downlinkMbps?: number;
  rttMs?: number;
  source: 'native' | 'browser';
}

interface NetworkInformationLike {
  type?: string;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
}

export function isNativeAndroidScanner(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.AndroidScanner === 'object' &&
    window.AndroidScanner !== null &&
    typeof window.AndroidScanner.startScan === 'function'
  );
}

export function isNativeAndroidVpn(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.AndroidVpn === 'object' &&
    window.AndroidVpn !== null &&
    typeof window.AndroidVpn.startVpn === 'function'
  );
}

export function isXrayCoreAvailable(): boolean {
  if (!isNativeAndroidVpn()) return false;
  try {
    return Boolean(window.AndroidVpn?.isXrayCoreAvailable?.());
  } catch {
    return false;
  }
}

export function getInstalledAndroidApps(): InstalledAppInfo[] {
  if (!isNativeAndroidVpn() || !window.AndroidVpn?.getInstalledApps) return [];
  try {
    const parsed = JSON.parse(window.AndroidVpn.getInstalledApps()) as InstalledAppInfo[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getDetectedNetworkInfo(): DetectedNetworkInfo {
  if (isNativeAndroidScanner() && window.AndroidScanner?.getNetworkInfo) {
    try {
      const raw = JSON.parse(window.AndroidScanner.getNetworkInfo()) as {
        transport?: string;
        label?: string;
      };
      const transport =
        raw.transport === 'cellular' || raw.transport === 'wifi' || raw.transport === 'ethernet'
          ? raw.transport
          : 'unknown';
      return {
        label:
          raw.label ||
          (transport === 'cellular'
            ? 'اینترنت سیم‌کارت'
            : transport === 'wifi'
              ? 'وای‌فای'
              : 'شبکه دستگاه'),
        connectionType: transport,
        source: 'native',
      };
    } catch {
      // fall through to browser detection
    }
  }

  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { connection?: NetworkInformationLike })
      : null;
  const conn = nav?.connection;

  if (!conn) {
    return {
      label: 'مرورگر دستگاه',
      connectionType: 'unknown',
      source: 'browser',
    };
  }

  const rawType = (conn.type || '').toLowerCase();
  let connectionType: DetectedNetworkInfo['connectionType'] = 'unknown';
  let label = 'شبکه نامشخص';

  if (rawType === 'cellular') {
    connectionType = 'cellular';
    label = 'اینترنت سیم‌کارت';
  } else if (rawType === 'wifi') {
    connectionType = 'wifi';
    label = 'وای‌فای';
  } else if (rawType === 'ethernet') {
    connectionType = 'ethernet';
    label = 'اترنت';
  } else if (conn.effectiveType) {
    label = `اتصال ${conn.effectiveType.toUpperCase()}`;
  }

  return {
    label,
    connectionType,
    effectiveType: conn.effectiveType,
    downlinkMbps: typeof conn.downlink === 'number' ? conn.downlink : undefined,
    rttMs: typeof conn.rtt === 'number' ? conn.rtt : undefined,
    source: 'browser',
  };
}
