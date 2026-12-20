export const DEFAULT_TEMPLATE =
  'vless://5cb9a8d2-0e5b-46f6-8b0a-f605d1971761@[2a06:98c1:3100::fdc5]:443' +
  '?path=%2Fstream%2FDEVCOP%2Ff605d1971761%3Fed%3D2048&security=tls' +
  '&encryption=none&insecure=0&host=muro-xp6d.tafe-fpgx46.workers.dev' +
  '&fp=android&type=ws&allowInsecure=0' +
  '&sni=muro-xp6d.tafe-fpgx46.workers.dev#Dev.Cop+%7C+CF-Direct+%7C+fazel';

export const CF_IPV4_CIDRS: readonly string[] = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
];

export const CF_IPV6_CIDRS: readonly string[] = [
  '2a06:98c1:3100::/48',
  '2a06:98c1:3101::/48',
  '2a06:98c1:3102::/48',
  '2a06:98c1:3103::/48',
  '2a06:98c1:3104::/48',
  '2a06:98c1:3105::/48',
  '2606:4700:3030::/48',
  '2606:4700:3031::/48',
  '2606:4700:3032::/48',
  '2606:4700:3033::/48',
  '2606:4700:3034::/48',
  '2606:4700:3035::/48',
  '2606:4700:3036::/48',
  '2606:4700:3037::/48',
  '2606:4700:3038::/48',
  '2c0f:f248:100::/48',
  '2c0f:f248:200::/48',
  '2400:cb00:2048::/48',
];

export type CountryCode = 'ALL' | 'US' | 'GB' | 'NL' | 'ZA';

export interface CountryPreset {
  code: CountryCode;
  nameFa: string;
  flag: string;
  registry: string;
  colosLabel: string;
  ipv4Count: number;
  ipv6Count: number;
}

export const COUNTRY_PRESETS: readonly CountryPreset[] = [
  {
    code: 'ALL',
    nameFa: 'همه کشورها',
    flag: '🌍',
    registry: 'Anycast',
    colosLabel: 'Global',
    ipv4Count: 15,
    ipv6Count: 18,
  },
  {
    code: 'US',
    nameFa: 'آمریکا',
    flag: '🇺🇸',
    registry: 'ARIN',
    colosLabel: 'IAD · EWR · LAX · ORD',
    ipv4Count: 7,
    ipv6Count: 5,
  },
  {
    code: 'GB',
    nameFa: 'بریتانیا',
    flag: '🇬🇧',
    registry: 'RIPE',
    colosLabel: 'LHR · MAN · EDI',
    ipv4Count: 6,
    ipv6Count: 4,
  },
  {
    code: 'NL',
    nameFa: 'هلند',
    flag: '🇳🇱',
    registry: 'RIPE',
    colosLabel: 'AMS',
    ipv4Count: 7,
    ipv6Count: 4,
  },
  {
    code: 'ZA',
    nameFa: 'آفریقای جنوبی',
    flag: '🇿🇦',
    registry: 'AFRINIC',
    colosLabel: 'JNB · CPT · DUR',
    ipv4Count: 8,
    ipv6Count: 4,
  },
];

export type SniCategory = 'all' | 'cloudflare' | 'cdn' | 'tech' | 'global' | 'custom';

export interface SniProbeResult {
  host: string;
  category: Exclude<SniCategory, 'all'>;
  resolvedIp: string;
  isCloudflare: boolean;
  cfTlsOk: boolean;
  directTlsOk: boolean;
  httpStatus: number | null;
  ping: number;
  tlsVersion: string;
  server: string;
  colo: string;
  country: string;
  score: number;
}

export const CF_TLS_PORTS: readonly number[] = [443, 2053, 2083, 2087, 2096, 8443];

export const FINGERPRINT_OPTIONS: readonly { value: string; label: string }[] = [
  { value: '', label: 'از لینک قالب' },
  { value: 'chrome', label: 'Chrome' },
  { value: 'android', label: 'Android' },
  { value: 'firefox', label: 'Firefox' },
  { value: 'safari', label: 'Safari' },
  { value: 'ios', label: 'iOS' },
  { value: 'edge', label: 'Edge' },
  { value: 'randomized', label: 'Randomized' },
];

export type ScanMode = 'auto' | 'ipv4' | 'ipv6' | 'both';
export type ScorePreset = 'balanced' | 'ping' | 'speed';
export type RemarkFormat = 'detailed' | 'compact' | 'plain';

export interface TemplateProfile {
  id: string;
  name: string;
  template: string;
}

export interface ScanDiagnostics {
  total: number;
  tlsFailed: number;
  wsRejected: number;
  cfError: number;
  highLoss: number;
  lowSpeed: number;
  passed: number;
}

export interface ScanSettings {
  template: string;
  mode: ScanMode;
  country: CountryCode;
  preset: ScorePreset;
  portOverride: number | null;
  fpOverride: string;
  remarkFormat: RemarkFormat;
  selectedCidrs: string[];
  count: number;
  top: number;
  concurrency: number;
  timeout: number;
  includeMetrics: boolean;
  stabilityCheck: boolean;
  strictMode: boolean;
  minSpeedMbps: number;
}

export interface ParsedVless {
  uuid: string;
  address: string;
  port: number;
  path: string;
  security: string;
  type: string;
  sni: string;
  host: string;
  remark: string;
  query: string;
  fingerprint: string;
  alpn?: string;
}

export interface ScanResultItem {
  ip: string;
  family: 4 | 6;
  port?: number;
  ping: number;
  jitter?: number;
  loss?: number;
  speed: number;
  score: number;
  colo?: string;
  country?: string;
  wsOk?: boolean;
  wsStatus?: number | null;
  httpStatus?: number | null;
  tlsVersion?: string;
  alpn?: string;
  verified?: boolean;
  config: string;
  testedAt?: string;
}

export interface ScanHistoryEntry {
  id: string;
  createdAt: string;
  mode: ScanMode;
  country?: CountryCode;
  preset?: ScorePreset;
  port?: number;
  totalScanned: number;
  aliveCount: number;
  elapsedMs: number;
  ipv6Supported: boolean | null;
  bestPing: number | null;
  bestSpeed: number;
  sni: string;
  results: ScanResultItem[];
}

const HOSTNAME_RE = /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/;

function decodePlus(str: string): string {
  try {
    return decodeURIComponent(str.replace(/\+/g, ' '));
  } catch {
    return str.replace(/\+/g, ' ');
  }
}

export function parseVlessTemplateClient(
  rawUrl: string,
): { ok: true; data: ParsedVless } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'لطفاً یک لینک قالب VLESS وارد کنید.' };
  }
  if (!trimmed.startsWith('vless://')) {
    return { ok: false, error: 'لینک قالب باید با vless:// شروع شود.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'ساختار لینک VLESS معتبر نیست.' };
  }

  const sniRaw = parsed.searchParams.get('sni') || '';
  const hostRaw = parsed.searchParams.get('host') || sniRaw;
  const sni = (sniRaw || hostRaw).trim();
  const host = (hostRaw || sni).trim();

  if (!sni) {
    return { ok: false, error: 'فیلد sni یا host در لینک پیدا نشد.' };
  }
  if (!HOSTNAME_RE.test(sni) || !HOSTNAME_RE.test(host)) {
    return { ok: false, error: 'دامنه sni یا host نامعتبر است.' };
  }

  const port = parsed.port ? Number.parseInt(parsed.port, 10) : 443;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, error: 'پورت باید بین ۱ تا ۶۵۵۳۵ باشد.' };
  }

  const rawFragment = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
  const rawQuery = parsed.search.startsWith('?') ? parsed.search.slice(1) : parsed.search;

  return {
    ok: true,
    data: {
      uuid: decodeURIComponent(parsed.username || ''),
      address: parsed.hostname.replace(/^\[|\]$/g, ''),
      port,
      path: parsed.searchParams.get('path') || '/',
      security: parsed.searchParams.get('security') || 'tls',
      type: parsed.searchParams.get('type') || 'ws',
      fingerprint: parsed.searchParams.get('fp') || 'chrome',
      sni,
      host,
      remark: decodePlus(rawFragment || 'CF-Config'),
      query: rawQuery,
    },
  };
}

export function encodeConfigsBase64(configs: string[]): string {
  const joined = configs.join('\n');
  const bytes = new TextEncoder().encode(joined);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function getModeLabel(mode: ScanMode): string {
  switch (mode) {
    case 'auto':
      return 'خودکار';
    case 'ipv4':
      return 'IPv4';
    case 'ipv6':
      return 'IPv6';
    case 'both':
      return 'ترکیبی';
  }
}

export function getPresetLabel(preset: ScorePreset): string {
  switch (preset) {
    case 'balanced':
      return 'متعادل';
    case 'ping':
      return 'کمترین پینگ';
    case 'speed':
      return 'بیشترین سرعت';
  }
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)} ثانیه`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m} دقیقه و ${s} ثانیه`;
}

export function formatRelativeDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function applySniHostToTemplate(
  rawUrl: string,
  updates: { sni?: string; host?: string },
): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'vless:') return null;
    if (updates.sni && HOSTNAME_RE.test(updates.sni.trim())) {
      parsed.searchParams.set('sni', updates.sni.trim());
    }
    if (updates.host && HOSTNAME_RE.test(updates.host.trim())) {
      parsed.searchParams.set('host', updates.host.trim());
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getCountryMeta(code?: string): { flag: string; label: string } {
  const upper = (code || '').toUpperCase();
  const preset = COUNTRY_PRESETS.find((c) => c.code === upper);
  if (preset) return { flag: preset.flag, label: preset.nameFa };
  const extras: Record<string, { flag: string; label: string }> = {
    DE: { flag: '🇩🇪', label: 'آلمان' },
    FR: { flag: '🇫🇷', label: 'فرانسه' },
    FI: { flag: '🇫🇮', label: 'فنلاند' },
    SE: { flag: '🇸🇪', label: 'سوئد' },
    CA: { flag: '🇨🇦', label: 'کانادا' },
    SG: { flag: '🇸🇬', label: 'سنگاپور' },
    JP: { flag: '🇯🇵', label: 'ژاپن' },
    AE: { flag: '🇦🇪', label: 'امارات' },
    TR: { flag: '🇹🇷', label: 'ترکیه' },
    BR: { flag: '🇧🇷', label: 'برزیل' },
    AU: { flag: '🇦🇺', label: 'استرالیا' },
    PL: { flag: '🇵🇱', label: 'لهستان' },
    IT: { flag: '🇮🇹', label: 'ایتالیا' },
    ES: { flag: '🇪🇸', label: 'اسپانیا' },
    CH: { flag: '🇨🇭', label: 'سوئیس' },
    BE: { flag: '🇧🇪', label: 'بلژیک' },
    AT: { flag: '🇦🇹', label: 'اتریش' },
  };
  return extras[upper] || { flag: '🌐', label: upper || 'نامشخص' };
}

export function truncateMiddle(str: string, startLen = 8, endLen = 6): string {
  if (str.length <= startLen + endLen + 3) return str;
  return `${str.slice(0, startLen)}...${str.slice(-endLen)}`;
}
