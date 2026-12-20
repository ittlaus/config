export const DEFAULT_TEMPLATE =
  'vless://5cb9a8d2-0e5b-46f6-8b0a-f605d1971761@[2a06:98c1:3100::fdc5]:443' +
  '?path=%2Fstream%2FDEVCOP%2Ff605d1971761%3Fed%3D2048&security=tls' +
  '&encryption=none&insecure=0&host=muro-xp6d.tafe-fpgx46.workers.dev' +
  '&fp=android&type=ws&allowInsecure=0' +
  '&sni=muro-xp6d.tafe-fpgx46.workers.dev#Dev.Cop+%7C+CF-Direct+%7C+fazel';

export type ScanMode = 'auto' | 'ipv4' | 'ipv6' | 'both';

export interface ScanSettings {
  template: string;
  mode: ScanMode;
  count: number;
  top: number;
  concurrency: number;
  timeout: number;
  includeMetrics: boolean;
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
}

export interface ScanResultItem {
  ip: string;
  family: 4 | 6;
  ping: number;
  speed: number;
  score: number;
  config: string;
}

export interface ScanHistoryEntry {
  id: string;
  createdAt: string;
  mode: ScanMode;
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

export function truncateMiddle(str: string, startLen = 8, endLen = 6): string {
  if (str.length <= startLen + endLen + 3) return str;
  return `${str.slice(0, startLen)}...${str.slice(-endLen)}`;
}
