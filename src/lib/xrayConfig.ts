export type ProxyProtocol = 'vless' | 'vmess' | 'trojan';
export type ProxyTransport = 'ws' | 'grpc' | 'tcp';
export type ProxySecurity = 'tls' | 'reality' | 'none';
export type SplitTunnelMode = 'all' | 'include' | 'exclude';

export interface UnifiedProxyConfig {
  id: string;
  protocol: ProxyProtocol;
  name: string;
  address: string;
  port: number;
  userId: string; // UUID for vless/vmess, password for trojan
  alterId?: number;
  cipher?: string; // vmess security e.g. auto
  encryption?: string; // vless encryption e.g. none
  flow?: string; // e.g. xtls-rprx-vision
  transport: ProxyTransport;
  security: ProxySecurity;
  sni: string;
  host: string;
  path: string; // ws path or grpc serviceName
  grpcMultiMode?: boolean;
  alpn: string; // comma separated e.g. http/1.1 or h2,http/1.1
  fingerprint: string;
  allowInsecure: boolean;
  publicKey?: string; // reality pbk
  shortId?: string; // reality sid
  spiderX?: string; // reality spx
  rawUri: string;
  // Last real measured status
  lastPingMs?: number | null;
  lastWsOk?: boolean;
  lastSpeedMbps?: number;
  lastColo?: string;
  lastCountry?: string;
  lastCheckedAt?: string;
  source?: 'scanner' | 'manual' | 'profile';
}

export interface FragmentSettings {
  enabled: boolean;
  packets: 'tlshello' | '1-3' | '1-5' | '1-1';
  length: string; // e.g. "100-200"
  interval: string; // e.g. "10-20"
}

export interface TunnelSettings {
  fragment: FragmentSettings;
  iranBypass: boolean;
  autoFailover: boolean;
  failoverIntervalSec: number;
  failoverMaxErrors: number;
  splitMode: SplitTunnelMode;
  splitPackages: string[];
  dnsRemote: string;
  dnsLocal: string;
  testUrl: string;
  muxEnabled: boolean;
}

export const DEFAULT_TUNNEL_SETTINGS: TunnelSettings = {
  fragment: {
    enabled: true,
    packets: 'tlshello',
    length: '100-200',
    interval: '10-20',
  },
  iranBypass: true,
  autoFailover: true,
  failoverMaxErrors: 3,
  failoverIntervalSec: 20,
  splitMode: 'all',
  splitPackages: [],
  dnsRemote: '1.1.1.1',
  dnsLocal: '223.5.5.5',
  testUrl: 'https://www.gstatic.com/generate_204',
  muxEnabled: false,
};

const SAFE_HOST_RE = /^[a-zA-Z0-9.:[\]-]{1,255}$/;
const FRAG_RANGE_RE = /^\d{1,4}(-\d{1,4})?$/;

function makeConfigId(protocol: string, address: string, port: number, userId: string): string {
  const short = userId.slice(0, 6).replace(/[^a-zA-Z0-9]/g, '') || 'cfg';
  const addrClean = address.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'node';
  return `${protocol}-${addrClean}-${port}-${short}-${Math.random().toString(36).slice(2, 6)}`;
}

function safeDecode(input: string): string {
  try {
    return decodeURIComponent(input.replace(/\+/g, ' '));
  } catch {
    return input.replace(/\+/g, ' ');
  }
}

function normalizeBase64(b64: string): string {
  const cleaned = b64.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  const pad = cleaned.length % 4;
  return pad === 0 ? cleaned : cleaned + '='.repeat(4 - pad);
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(normalizeBase64(b64));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function normalizeTransport(raw?: string | null): ProxyTransport {
  const v = (raw || 'ws').toLowerCase();
  if (v === 'grpc') return 'grpc';
  if (v === 'tcp' || v === 'raw') return 'tcp';
  return 'ws';
}

function normalizeSecurity(raw?: string | null, fallbackTls = true): ProxySecurity {
  const v = (raw || '').toLowerCase();
  if (v === 'reality') return 'reality';
  if (v === 'tls' || v === 'xtls') return 'tls';
  if (v === 'none' || v === '') return fallbackTls ? 'none' : 'none';
  return fallbackTls ? 'tls' : 'none';
}

export function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

export function parseProxyUri(
  rawInput: string,
  source: UnifiedProxyConfig['source'] = 'manual',
): { ok: true; data: UnifiedProxyConfig } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'لینک کانفیگ خالی است.' };
  }

  if (trimmed.startsWith('vmess://')) {
    try {
      const payload = trimmed.slice('vmess://'.length);
      const jsonText = decodeBase64Utf8(payload);
      const obj = JSON.parse(jsonText) as Record<string, unknown>;
      const address = String(obj.add ?? '').trim().replace(/^\[|\]$/g, '');
      const port = Number.parseInt(String(obj.port ?? '443'), 10);
      const userId = String(obj.id ?? '').trim();
      if (!address || !SAFE_HOST_RE.test(address)) {
        return { ok: false, error: 'آدرس سرور در لینک VMess نامعتبر است.' };
      }
      if (!isValidPort(port)) {
        return { ok: false, error: 'پورت در لینک VMess نامعتبر است.' };
      }
      if (!userId) {
        return { ok: false, error: 'شناسه کاربری (id) در لینک VMess پیدا نشد.' };
      }
      const transport = normalizeTransport(String(obj.net ?? 'ws'));
      const tlsVal = String(obj.tls ?? '').toLowerCase();
      const security: ProxySecurity = tlsVal === 'reality' ? 'reality' : tlsVal === 'tls' ? 'tls' : 'none';
      const host = String(obj.host ?? '').trim();
      const sni = String(obj.sni ?? host ?? address).trim();
      const pathRaw = String(obj.path ?? (transport === 'ws' ? '/' : '')).trim();
      const fp = String(obj.fp ?? 'chrome').trim() || 'chrome';
      const alpn = String(obj.alpn ?? (transport === 'ws' ? 'http/1.1' : '')).trim();
      const name = String(obj.ps ?? `VMess ${address}:${port}`).trim();
      return {
        ok: true,
        data: {
          id: makeConfigId('vmess', address, port, userId),
          protocol: 'vmess',
          name,
          address,
          port,
          userId,
          alterId: Number.parseInt(String(obj.aid ?? '0'), 10) || 0,
          cipher: String(obj.scy ?? 'auto').trim() || 'auto',
          transport,
          security,
          sni: sni || host || address,
          host: host || sni || address,
          path: pathRaw || (transport === 'ws' ? '/' : ''),
          grpcMultiMode: String(obj.type ?? '').toLowerCase() === 'multi',
          alpn,
          fingerprint: fp,
          allowInsecure: String(obj.allowInsecure ?? '0') === '1',
          rawUri: trimmed,
          source,
        },
      };
    } catch {
      return { ok: false, error: 'ساختار Base64 یا JSON لینک VMess معتبر نیست.' };
    }
  }

  if (trimmed.startsWith('vless://') || trimmed.startsWith('trojan://')) {
    const protocol: ProxyProtocol = trimmed.startsWith('vless://') ? 'vless' : 'trojan';
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return { ok: false, error: `ساختار لینک ${protocol.toUpperCase()} معتبر نیست.` };
    }

    const address = parsed.hostname.replace(/^\[|\]$/g, '').trim();
    const port = parsed.port ? Number.parseInt(parsed.port, 10) : 443;
    const userId = safeDecode(parsed.username || '').trim();

    if (!address || !SAFE_HOST_RE.test(address)) {
      return { ok: false, error: 'آدرس سرور در لینک نامعتبر است.' };
    }
    if (!isValidPort(port)) {
      return { ok: false, error: 'پورت باید بین ۱ تا ۶۵۵۳۵ باشد.' };
    }
    if (!userId) {
      return {
        ok: false,
        error: protocol === 'vless' ? 'UUID در لینک VLESS پیدا نشد.' : 'رمز در لینک Trojan پیدا نشد.',
      };
    }

    const transport = normalizeTransport(parsed.searchParams.get('type'));
    const defaultSec = protocol === 'trojan' ? 'tls' : 'none';
    const security = normalizeSecurity(parsed.searchParams.get('security') || defaultSec, protocol === 'trojan');
    const hostParam = (parsed.searchParams.get('host') || '').trim();
    const sniParam = (parsed.searchParams.get('sni') || '').trim();
    const sni = sniParam || hostParam || address;
    const host = hostParam || sniParam || address;

    const path =
      transport === 'grpc'
        ? (parsed.searchParams.get('serviceName') || parsed.searchParams.get('path') || '').trim()
        : (parsed.searchParams.get('path') || '/').trim();

    const rawFrag = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
    const name = safeDecode(rawFrag || `${protocol.toUpperCase()} ${address}:${port}`).trim();
    const allowInsecure =
      parsed.searchParams.get('allowInsecure') === '1' ||
      parsed.searchParams.get('insecure') === '1';

    const alpn =
      (parsed.searchParams.get('alpn') || '').trim() ||
      (transport === 'ws' && security === 'tls' ? 'http/1.1' : '');

    return {
      ok: true,
      data: {
        id: makeConfigId(protocol, address, port, userId),
        protocol,
        name,
        address,
        port,
        userId,
        encryption: protocol === 'vless' ? parsed.searchParams.get('encryption') || 'none' : undefined,
        flow: (parsed.searchParams.get('flow') || '').trim() || undefined,
        transport,
        security,
        sni,
        host,
        path,
        grpcMultiMode: (parsed.searchParams.get('mode') || '').toLowerCase() === 'multi',
        alpn,
        fingerprint: (parsed.searchParams.get('fp') || 'chrome').trim() || 'chrome',
        allowInsecure,
        publicKey: (parsed.searchParams.get('pbk') || '').trim() || undefined,
        shortId: (parsed.searchParams.get('sid') || '').trim() || undefined,
        spiderX: (parsed.searchParams.get('spx') || '').trim() || undefined,
        rawUri: trimmed,
        source,
      },
    };
  }

  return {
    ok: false,
    error: 'پروتکل پشتیبانی نمی‌شود. فقط لینک‌های vless://، vmess:// یا trojan:// مجاز هستند.',
  };
}

export function parseProxyBatch(
  rawText: string,
  source: UnifiedProxyConfig['source'] = 'manual',
): { configs: UnifiedProxyConfig[]; errors: number } {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const configs: UnifiedProxyConfig[] = [];
  let errors = 0;
  for (const line of lines) {
    const res = parseProxyUri(line, source);
    if (res.ok) configs.push(res.data);
    else errors++;
  }
  return { configs, errors };
}

export function ensureVlessAlpn(rawUri: string, alpn = 'http/1.1'): string {
  try {
    if (!rawUri.startsWith('vless://') && !rawUri.startsWith('trojan://')) return rawUri;
    const parsed = new URL(rawUri.trim());
    const t = (parsed.searchParams.get('type') || 'ws').toLowerCase();
    const s = (parsed.searchParams.get('security') || 'tls').toLowerCase();
    if (t === 'ws' && s === 'tls' && !parsed.searchParams.get('alpn')) {
      parsed.searchParams.set('alpn', alpn);
    }
    return parsed.toString();
  } catch {
    return rawUri;
  }
}

export function buildXrayConfigObject(
  config: UnifiedProxyConfig,
  tunnel: TunnelSettings,
): Record<string, unknown> {
  const alpnList = config.alpn
    ? config.alpn
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean)
    : config.transport === 'ws' && config.security === 'tls'
      ? ['http/1.1']
      : config.transport === 'grpc'
        ? ['h2']
        : [];

  const streamSettings: Record<string, unknown> = {
    network: config.transport,
    security: config.security,
  };

  if (config.security === 'tls') {
    streamSettings.tlsSettings = {
      serverName: config.sni || config.host || config.address,
      allowInsecure: config.allowInsecure,
      fingerprint: config.fingerprint || 'chrome',
      ...(alpnList.length > 0 ? { alpn: alpnList } : {}),
    };
  } else if (config.security === 'reality') {
    streamSettings.realitySettings = {
      serverName: config.sni || config.address,
      fingerprint: config.fingerprint || 'chrome',
      publicKey: config.publicKey || '',
      shortId: config.shortId || '',
      spiderX: config.spiderX || '/',
    };
  }

  if (config.transport === 'ws') {
    streamSettings.wsSettings = {
      path: config.path || '/',
      headers: config.host ? { Host: config.host } : {},
    };
  } else if (config.transport === 'grpc') {
    streamSettings.grpcSettings = {
      serviceName: config.path || '',
      multiMode: Boolean(config.grpcMultiMode),
    };
  } else if (config.transport === 'tcp') {
    streamSettings.tcpSettings = {
      header: { type: 'none' },
    };
  }

  const useFragment =
    tunnel.fragment.enabled &&
    (config.security === 'tls' || config.security === 'reality');

  if (useFragment) {
    streamSettings.sockopt = {
      dialerProxy: 'fragment',
    };
  }

  let proxyOutbound: Record<string, unknown>;
  if (config.protocol === 'vless') {
    const user: Record<string, unknown> = {
      id: config.userId,
      encryption: config.encryption || 'none',
    };
    if (config.flow) user.flow = config.flow;
    proxyOutbound = {
      tag: 'proxy',
      protocol: 'vless',
      settings: {
        vnext: [
          {
            address: config.address,
            port: config.port,
            users: [user],
          },
        ],
      },
      streamSettings,
      mux: {
        enabled: tunnel.muxEnabled && !config.flow,
        concurrency: tunnel.muxEnabled && !config.flow ? 8 : -1,
      },
    };
  } else if (config.protocol === 'vmess') {
    proxyOutbound = {
      tag: 'proxy',
      protocol: 'vmess',
      settings: {
        vnext: [
          {
            address: config.address,
            port: config.port,
            users: [
              {
                id: config.userId,
                alterId: config.alterId ?? 0,
                security: config.cipher || 'auto',
              },
            ],
          },
        ],
      },
      streamSettings,
      mux: {
        enabled: tunnel.muxEnabled,
        concurrency: tunnel.muxEnabled ? 8 : -1,
      },
    };
  } else {
    proxyOutbound = {
      tag: 'proxy',
      protocol: 'trojan',
      settings: {
        servers: [
          {
            address: config.address,
            port: config.port,
            password: config.userId,
          },
        ],
      },
      streamSettings,
      mux: {
        enabled: tunnel.muxEnabled,
        concurrency: tunnel.muxEnabled ? 8 : -1,
      },
    };
  }

  const outbounds: Record<string, unknown>[] = [proxyOutbound];

  if (useFragment) {
    const safeLen = FRAG_RANGE_RE.test(tunnel.fragment.length)
      ? tunnel.fragment.length
      : '100-200';
    const safeInt = FRAG_RANGE_RE.test(tunnel.fragment.interval)
      ? tunnel.fragment.interval
      : '10-20';
    outbounds.push({
      tag: 'fragment',
      protocol: 'freedom',
      settings: {
        fragment: {
          packets: tunnel.fragment.packets || 'tlshello',
          length: safeLen,
          interval: safeInt,
        },
      },
      streamSettings: {
        sockopt: {
          tcpNoDelay: true,
          mark: 255,
        },
      },
    });
  }

  outbounds.push(
    {
      tag: 'direct',
      protocol: 'freedom',
      settings: { domainStrategy: 'UseIP' },
    },
    {
      tag: 'block',
      protocol: 'blackhole',
      settings: { response: { type: 'http' } },
    },
  );

  const routingRules: Record<string, unknown>[] = [
    {
      type: 'field',
      ip: ['geoip:private'],
      outboundTag: 'direct',
    },
  ];

  if (tunnel.iranBypass) {
    routingRules.push(
      {
        type: 'field',
        domain: ['geosite:ir'],
        outboundTag: 'direct',
      },
      {
        type: 'field',
        ip: ['geoip:ir'],
        outboundTag: 'direct',
      },
    );
  }

  routingRules.push({
    type: 'field',
    port: '0-65535',
    outboundTag: 'proxy',
  });

  const dnsServers: unknown[] = [
    tunnel.dnsRemote || '1.1.1.1',
    '8.8.8.8',
  ];
  if (tunnel.iranBypass) {
    dnsServers.push({
      address: tunnel.dnsLocal || '223.5.5.5',
      port: 53,
      domains: ['geosite:ir'],
    });
  }

  return {
    log: { loglevel: 'warning' },
    stats: {},
    dns: {
      servers: dnsServers,
    },
    inbounds: [
      {
        tag: 'socks-in',
        port: 10808,
        listen: '127.0.0.1',
        protocol: 'socks',
        sniffing: {
          enabled: true,
          destOverride: ['http', 'tls', 'quic'],
          routeOnly: true,
        },
        settings: {
          auth: 'noauth',
          udp: true,
        },
      },
      {
        tag: 'http-in',
        port: 10809,
        listen: '127.0.0.1',
        protocol: 'http',
        sniffing: {
          enabled: true,
          destOverride: ['http', 'tls', 'quic'],
          routeOnly: true,
        },
      },
    ],
    outbounds,
    routing: {
      domainStrategy: 'IPIfNonMatch',
      rules: routingRules,
    },
  };
}

export function buildXrayConfigJson(
  config: UnifiedProxyConfig,
  tunnel: TunnelSettings,
  pretty = true,
): string {
  return JSON.stringify(buildXrayConfigObject(config, tunnel), null, pretty ? 2 : 0);
}

export function formatBytesPerSec(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '0 KB/s';
  if (bps < 1024) return `${Math.round(bps)} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
}

export function formatTotalBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
