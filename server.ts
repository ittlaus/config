import express from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { randomBytes, randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_TEMPLATE =
  'vless://5cb9a8d2-0e5b-46f6-8b0a-f605d1971761@[2a06:98c1:3100::fdc5]:443' +
  '?path=%2Fstream%2FDEVCOP%2Ff605d1971761%3Fed%3D2048&security=tls' +
  '&encryption=none&insecure=0&host=muro-xp6d.tafe-fpgx46.workers.dev' +
  '&fp=android&type=ws&allowInsecure=0' +
  '&sni=muro-xp6d.tafe-fpgx46.workers.dev#Dev.Cop+%7C+CF-Direct+%7C+fazel';

// Strict allowlist: candidate IPs and single-IP probes are ONLY allowed inside these public Cloudflare CIDRs.
const CF_IPV4_CIDRS: readonly string[] = [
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

const CF_IPV6_CIDRS: readonly string[] = [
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
  // Official Cloudflare AFRINIC (Africa / ZA) & EU/Global edge prefixes
  '2c0f:f248:100::/48',
  '2c0f:f248:200::/48',
  '2400:cb00:2048::/48',
];

type CountryCode = 'ALL' | 'US' | 'GB' | 'NL' | 'ZA';

interface CountryIpPool {
  code: Exclude<CountryCode, 'ALL'>;
  nameFa: string;
  flag: string;
  registry: string;
  ipv4: readonly string[];
  ipv6: readonly string[];
  colos: readonly string[];
}

// Curated country-focused Cloudflare Anycast subnets (all strictly inside CF_IPV4_CIDRS / CF_IPV6_CIDRS).
// Live /cf-ray PoP detection reports the actual answering datacenter (colo) & country on every scan.
const COUNTRY_IP_POOLS: readonly CountryIpPool[] = [
  {
    code: 'US',
    nameFa: 'آمریکا',
    flag: '🇺🇸',
    registry: 'ARIN',
    ipv4: [
      '104.16.0.0/13',
      '104.24.0.0/14',
      '172.64.0.0/13',
      '162.158.0.0/15',
      '198.41.128.0/17',
      '108.162.192.0/18',
      '173.245.48.0/20',
    ],
    ipv6: [
      '2606:4700:3030::/48',
      '2606:4700:3031::/48',
      '2606:4700:3032::/48',
      '2606:4700:3033::/48',
      '2606:4700:3034::/48',
    ],
    colos: [
      'IAD', 'EWR', 'JFK', 'ORD', 'DFW', 'LAX', 'SJC', 'SEA', 'ATL', 'MIA',
      'DEN', 'PHX', 'BOS', 'CLT', 'MCO', 'MCI', 'SLC', 'MSP', 'IAH', 'LAS',
      'SAN', 'PDX', 'DTW', 'TPA', 'RDU', 'AUS', 'BNA', 'IND', 'CMH', 'PIT',
      'RIC', 'SAT', 'STL', 'SMF', 'BUF', 'CLE', 'MEM', 'OMA', 'OAK', 'PHL',
    ],
  },
  {
    code: 'GB',
    nameFa: 'بریتانیا',
    flag: '🇬🇧',
    registry: 'RIPE',
    ipv4: [
      '141.101.64.0/18',
      '188.114.96.0/20',
      '104.18.0.0/16',
      '104.20.0.0/16',
      '104.21.0.0/16',
      '162.159.0.0/16',
    ],
    ipv6: [
      '2a06:98c1:3100::/48',
      '2a06:98c1:3101::/48',
      '2a06:98c1:3102::/48',
      '2606:4700:3035::/48',
    ],
    colos: ['LHR', 'MAN', 'EDI'],
  },
  {
    code: 'NL',
    nameFa: 'هلند',
    flag: '🇳🇱',
    registry: 'RIPE',
    ipv4: [
      '190.93.240.0/20',
      '104.16.0.0/16',
      '104.17.0.0/16',
      '104.22.0.0/16',
      '104.26.0.0/16',
      '172.67.0.0/16',
      '188.114.97.0/24',
    ],
    ipv6: [
      '2a06:98c1:3103::/48',
      '2a06:98c1:3104::/48',
      '2a06:98c1:3105::/48',
      '2606:4700:3036::/48',
    ],
    colos: ['AMS'],
  },
  {
    code: 'ZA',
    nameFa: 'آفریقای جنوبی',
    flag: '🇿🇦',
    registry: 'AFRINIC',
    ipv4: [
      '197.234.240.0/22',
      '104.25.0.0/16',
      '104.27.0.0/16',
      '172.66.0.0/16',
      '172.64.0.0/16',
      '103.21.244.0/22',
      '103.22.200.0/22',
      '103.31.4.0/22',
    ],
    ipv6: [
      '2c0f:f248:100::/48',
      '2c0f:f248:200::/48',
      '2606:4700:3037::/48',
      '2606:4700:3038::/48',
    ],
    colos: ['JNB', 'CPT', 'DUR'],
  },
];

const COUNTRY_POOL_MAP = new Map<Exclude<CountryCode, 'ALL'>, CountryIpPool>(
  COUNTRY_IP_POOLS.map((p) => [p.code, p]),
);

const COLO_TO_COUNTRY = new Map<string, string>();
for (const pool of COUNTRY_IP_POOLS) {
  for (const colo of pool.colos) {
    COLO_TO_COUNTRY.set(colo, pool.code);
  }
}
// Extra common European/global colos for accurate reporting
for (const [country, colos] of Object.entries({
  DE: ['FRA', 'MUC', 'DUS', 'BER', 'HAM', 'STR'],
  FR: ['CDG', 'MRS', 'LYS', 'BOD'],
  FI: ['HEL'],
  SE: ['ARN', 'GOT'],
  CA: ['YYZ', 'YVR', 'YUL', 'YYC'],
  SG: ['SIN'],
  JP: ['NRT', 'KIX'],
  AE: ['DXB'],
  TR: ['IST', 'ADB'],
  BR: ['GRU', 'GIG'],
  AU: ['SYD', 'MEL'],
  PL: ['WAW'],
  IT: ['MXP', 'FCO'],
  ES: ['MAD', 'BCN'],
  CH: ['ZRH', 'GVA'],
  BE: ['BRU'],
  AT: ['VIE'],
})) {
  for (const colo of colos) {
    COLO_TO_COUNTRY.set(colo, country);
  }
}

type SniCategory = 'cloudflare' | 'cdn' | 'tech' | 'global';

const FREE_SNI_CATALOG: Record<SniCategory, readonly string[]> = {
  cloudflare: [
    'speed.cloudflare.com',
    'cdnjs.cloudflare.com',
    'developers.cloudflare.com',
    'radar.cloudflare.com',
    'dash.cloudflare.com',
    'blog.cloudflare.com',
    'support.cloudflare.com',
    'challenges.cloudflare.com',
    'one.one.one.one',
    'cloudflarestatus.com',
    'www.cloudflare.com',
    'api.cloudflare.com',
    'images.cloudflare.com',
    'community.cloudflare.com',
    'workers.cloudflare.com',
    'pages.cloudflare.com',
  ],
  cdn: [
    'discord.com',
    'medium.com',
    'www.npmjs.com',
    'www.canva.com',
    'www.shopify.com',
    'www.notion.so',
    'www.figma.com',
    'stackoverflow.com',
    'www.digitalocean.com',
    'www.udemy.com',
    'www.patreon.com',
    'unsplash.com',
    'www.tradingview.com',
    'www.coingecko.com',
    'coinmarketcap.com',
    'www.producthunt.com',
    'gitlab.com',
    'www.hubspot.com',
    'www.zendesk.com',
    'www.postman.com',
    'vercel.com',
    'www.netlify.com',
    'supabase.com',
    'render.com',
    'sentry.io',
    'time.is',
    'ipinfo.io',
    'httpbin.org',
  ],
  tech: [
    'cdnjs.com',
    'unpkg.com',
    'cdn.jsdelivr.net',
    'fonts.bunny.net',
    'esm.sh',
    'fontawesome.com',
    'getbootstrap.com',
    'tailwindcss.com',
    'vuejs.org',
    'svelte.dev',
    'astro.build',
    'vitejs.dev',
    'www.typescriptlang.org',
    'www.python.org',
    'nodejs.org',
    'www.rust-lang.org',
    'go.dev',
    'www.docker.com',
    'redis.io',
    'www.mongodb.com',
    'www.sqlite.org',
    'www.cloudflare.net',
  ],
  global: [
    'www.bbc.com',
    'www.reuters.com',
    'www.theguardian.com',
    'www.wikimedia.org',
    'www.w3.org',
    'www.mozilla.org',
    'duckduckgo.com',
    'www.speedtest.net',
    'fast.com',
    'www.weather.com',
    'www.accuweather.com',
    'www.tripadvisor.com',
    'www.booking.com',
    'www.spotify.com',
    'www.twitch.tv',
    'soundcloud.com',
    'archive.org',
    'www.goodreads.com',
  ],
};

const COMMON_SUBDOMAIN_PREFIXES: readonly string[] = [
  'www', 'cdn', 'api', 'app', 'static', 'assets', 'img', 'media', 'blog',
  'docs', 'shop', 'm', 'dev', 'portal', 'auth', 'cloud', 'edge', 'ws',
  'stream', 'speed', 'files', 'dl', 'status', 'support', 'help', 'mail',
];

const BLOCKED_HOST_SUFFIXES: readonly string[] = [
  '.local', '.internal', '.localhost', '.arpa', '.home.arpa', '.lan',
];

const CF_IPV4_SET = new Set(CF_IPV4_CIDRS);
const CF_IPV6_SET = new Set(CF_IPV6_CIDRS);
const ALLOWED_TLS_PORTS = new Set([443, 2053, 2083, 2087, 2096, 8443]);
const ALLOWED_FPS = new Set(['chrome', 'android', 'firefox', 'safari', 'ios', 'edge', 'randomized', 'random']);
const HOSTNAME_RE = /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/;
const CF_RAY_RE = /cf-ray:\s*[^\r\n-]*-([A-Z]{3})/i;
const HTTP_STATUS_RE = /^HTTP\/\d(?:\.\d)?\s+(\d{3})/i;
const SERVER_HEADER_RE = /^server:\s*([^\r\n]+)/im;
const MAX_ACTIVE_SCANS = 6;
const MAX_ACTIVE_SNI_SCANS = 4;
let activeScans = 0;
let activeSniScans = 0;

type ScorePreset = 'balanced' | 'ping' | 'speed';
type RemarkFormat = 'detailed' | 'compact' | 'plain';

type FailReason = 'tls_failed' | 'ws_rejected' | 'cf_error' | 'timeout';

interface ParsedTemplate {
  uuid: string;
  port: number;
  query: string;
  remark: string;
  sni: string;
  host: string;
  path: string;
  type: string;
  security: string;
  allowInsecure: boolean;
  alpn: string;
}

interface LatencyResult {
  ip: string;
  pingMs: number;
  family: 4 | 6;
  colo?: string;
  country?: string;
  wsOk?: boolean;
  wsStatus?: number | null;
  httpStatus?: number | null;
  tlsVersion?: string;
  alpn?: string;
}

interface ProbeOutcome {
  ok: boolean;
  reason?: FailReason;
  result?: LatencyResult;
}

interface ScanDiagnostics {
  total: number;
  tlsFailed: number;
  wsRejected: number;
  cfError: number;
  highLoss: number;
  lowSpeed: number;
  passed: number;
}

interface ScoredResult {
  ip: string;
  family: 4 | 6;
  port: number;
  ping: number;
  jitter: number;
  loss: number;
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
  testedAt: string;
}

interface SniProbeResult {
  host: string;
  category: SniCategory | 'custom';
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

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const num = Number.parseInt(String(raw ?? ''), 10);
  if (Number.isNaN(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function decodePlus(str: string): string {
  try {
    return decodeURIComponent(str.replace(/\+/g, ' '));
  } catch {
    return str.replace(/\+/g, ' ');
  }
}

function encodePlus(str: string): string {
  return encodeURIComponent(str).replace(/%20/g, '+');
}

function parseVlessTemplate(rawUrl: string): ParsedTemplate {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('vless://')) {
    throw new Error('فرمت لینک باید با vless:// شروع شود.');
  }
  if (trimmed.length > 4096) {
    throw new Error('طول لینک قالب بیش از حد مجاز است.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('ساختار لینک VLESS نامعتبر است.');
  }

  if (parsed.protocol !== 'vless:') {
    throw new Error('پروتکل لینک باید vless باشد.');
  }

  const sniRaw = parsed.searchParams.get('sni') || '';
  const hostRaw = parsed.searchParams.get('host') || sniRaw;
  const sni = (sniRaw || hostRaw).trim();
  const host = (hostRaw || sni).trim();

  if (!sni) {
    throw new Error('فیلد sni یا host در لینک قالب یافت نشد.');
  }
  if (!HOSTNAME_RE.test(sni) || !HOSTNAME_RE.test(host)) {
    throw new Error('مقدار sni یا host دارای کاراکترهای غیرمجاز است.');
  }

  const port = parsed.port ? Number.parseInt(parsed.port, 10) : 443;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('شماره پورت نامعتبر است.');
  }

  const rawQuery = parsed.search.startsWith('?') ? parsed.search.slice(1) : parsed.search;
  const rawFragment = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
  const rawPath = (parsed.searchParams.get('path') || '/').trim();
  const safePath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const cleanPath = safePath.replace(/[\r\n]/g, '');
  const type = (parsed.searchParams.get('type') || 'ws').toLowerCase();
  const security = (parsed.searchParams.get('security') || 'tls').toLowerCase();
  const allowInsecure =
    parsed.searchParams.get('allowInsecure') === '1' ||
    parsed.searchParams.get('insecure') === '1';
  const alpn = (parsed.searchParams.get('alpn') || '').trim();

  return {
    uuid: decodeURIComponent(parsed.username || ''),
    port,
    query: rawQuery,
    remark: decodePlus(rawFragment || 'CF-Config'),
    sni,
    host,
    path: cleanPath,
    type,
    security,
    allowInsecure,
    alpn,
  };
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

function intToIpv4(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255,
  ].join('.');
}

function isValidIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

function parseIpv6ToBigInt(addr: string): bigint | null {
  try {
    const [leftRaw, rightRaw] = addr.split('::');
    if (addr.split('::').length > 2) return null;
    const left = leftRaw ? leftRaw.split(':').filter(Boolean) : [];
    const right = rightRaw !== undefined ? rightRaw.split(':').filter(Boolean) : [];
    const hasCompression = rightRaw !== undefined;
    if (!hasCompression && left.length !== 8) return null;
    const missing = hasCompression ? 8 - left.length - right.length : 0;
    if (missing < 0) return null;
    const groups = [
      ...left,
      ...Array.from({ length: missing }, () => '0'),
      ...right,
    ];
    if (groups.length !== 8) return null;
    let result = 0n;
    for (let i = 0; i < 8; i++) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(groups[i])) return null;
      result = (result << 16n) | BigInt(Number.parseInt(groups[i], 16));
    }
    return result;
  } catch {
    return null;
  }
}

function isIpInCloudflareAllowlist(ip: string): 4 | 6 | null {
  if (net.isIPv4(ip) && isValidIpv4(ip)) {
    const target = ipv4ToInt(ip);
    for (const cidr of CF_IPV4_CIDRS) {
      const [baseStr, prefixStr] = cidr.split('/');
      const prefix = Number.parseInt(prefixStr, 10);
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      if ((target & mask) === (ipv4ToInt(baseStr) & mask)) {
        return 4;
      }
    }
    return null;
  }

  if (net.isIPv6(ip)) {
    const target = parseIpv6ToBigInt(ip);
    if (target === null) return null;
    for (const cidr of CF_IPV6_CIDRS) {
      const [baseStr, prefixStr] = cidr.split('/');
      const prefix = Number.parseInt(prefixStr, 10);
      const base = parseIpv6ToBigInt(baseStr);
      if (base === null) continue;
      const shift = BigInt(128 - prefix);
      if ((target >> shift) === (base >> shift)) {
        return 6;
      }
    }
    return null;
  }

  return null;
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip) && isValidIpv4(ip)) {
    const n = ipv4ToInt(ip);
    const inCidr = (base: string, prefix: number) => {
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      return (n & mask) === (ipv4ToInt(base) & mask);
    };
    return (
      inCidr('0.0.0.0', 8) ||
      inCidr('10.0.0.0', 8) ||
      inCidr('100.64.0.0', 10) ||
      inCidr('127.0.0.0', 8) ||
      inCidr('169.254.0.0', 16) ||
      inCidr('172.16.0.0', 12) ||
      inCidr('192.0.0.0', 24) ||
      inCidr('192.0.2.0', 24) ||
      inCidr('192.168.0.0', 16) ||
      inCidr('198.18.0.0', 15) ||
      inCidr('198.51.100.0', 24) ||
      inCidr('203.0.113.0', 24) ||
      inCidr('224.0.0.0', 4) ||
      inCidr('240.0.0.0', 4)
    );
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower.startsWith('::ffff:')) {
      const embedded = lower.slice(7);
      if (net.isIPv4(embedded)) return isPrivateOrReservedIp(embedded);
    }
    const big = parseIpv6ToBigInt(lower);
    if (big === null) return true;
    const inV6 = (base: string, prefix: number) => {
      const b = parseIpv6ToBigInt(base);
      if (b === null) return false;
      const shift = BigInt(128 - prefix);
      return (big >> shift) === (b >> shift);
    };
    return (
      big === 0n ||
      big === 1n ||
      inV6('fc00::', 7) ||
      inV6('fe80::', 10) ||
      inV6('ff00::', 8) ||
      inV6('2001:db8::', 32)
    );
  }
  return true;
}

function isSafeHostname(raw: string): boolean {
  const host = raw.trim().toLowerCase();
  if (!host || host.length > 253) return false;
  if (net.isIP(host) !== 0) return false;
  if (!host.includes('.')) return false;
  if (host === 'localhost') return false;
  if (BLOCKED_HOST_SUFFIXES.some((suf) => host.endsWith(suf))) return false;
  return HOSTNAME_RE.test(host);
}

function extractColoAndCountry(headersText: string): { colo: string; country: string } {
  const m = CF_RAY_RE.exec(headersText);
  if (!m) return { colo: '', country: '' };
  const colo = m[1].toUpperCase();
  return { colo, country: COLO_TO_COUNTRY.get(colo) || '' };
}

function randomIpv4FromCidr(cidr: string): string {
  const [baseStr, prefixStr] = cidr.split('/');
  const prefix = Number.parseInt(prefixStr, 10);
  const hostBits = 32 - prefix;
  const size = Math.pow(2, hostBits);
  const baseInt = ipv4ToInt(baseStr);
  const offset = randomInt(1, Math.max(2, size - 1));
  return intToIpv4((baseInt + offset) >>> 0);
}

function formatIpv6(addr: bigint): string {
  const groups: string[] = [];
  for (let i = 7; i >= 0; i--) {
    groups.push(((addr >> BigInt(i * 16)) & 0xffffn).toString(16));
  }
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (groups[i] === '0') {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) {
    return groups.join(':');
  }
  const before = groups.slice(0, bestStart).join(':');
  const after = groups.slice(bestStart + bestLen).join(':');
  return `${before}::${after}`;
}

function randomIpv6FromCidr(cidr: string): string {
  const base = parseIpv6ToBigInt(cidr.split('/')[0]) ?? 0n;
  const g5 = BigInt(randomInt(0, 65536));
  const g6 = BigInt(randomInt(0, 65536));
  const g7 = BigInt(randomInt(1, 65535));
  const addr = base | (g5 << 32n) | (g6 << 16n) | g7;
  return formatIpv6(addr);
}

function generateRandomIps(cidrs: readonly string[], count: number, family: 4 | 6): string[] {
  if (cidrs.length === 0 || count <= 0) return [];
  const ips = new Set<string>();
  const maxAttempts = count * 6;
  let attempts = 0;
  while (ips.size < count && attempts < maxAttempts) {
    attempts++;
    const cidr = cidrs[randomInt(0, cidrs.length)];
    ips.add(family === 4 ? randomIpv4FromCidr(cidr) : randomIpv6FromCidr(cidr));
  }
  return Array.from(ips);
}

function applyQueryOverrides(
  rawQuery: string,
  fpOverride: string,
  ensureWsAlpn = false,
): string {
  const params = new URLSearchParams(rawQuery);
  if (fpOverride && ALLOWED_FPS.has(fpOverride)) {
    params.set('fp', fpOverride);
  }
  if (ensureWsAlpn) {
    const t = (params.get('type') || 'ws').toLowerCase();
    const s = (params.get('security') || 'tls').toLowerCase();
    if (t === 'ws' && s === 'tls' && !params.get('alpn')) {
      params.set('alpn', 'http/1.1');
    }
  }
  return params.toString();
}

function buildVlessConfig(
  tpl: ParsedTemplate,
  ip: string,
  effectivePort: number,
  effectiveQuery: string,
  pingMs: number,
  speedMbps: number,
  includeMetrics: boolean,
  remarkFormat: RemarkFormat,
): string {
  const formattedIp = ip.includes(':') ? `[${ip}]` : ip;
  let remark = tpl.remark;
  if (includeMetrics && remarkFormat !== 'plain') {
    if (remarkFormat === 'compact') {
      const speedPart = speedMbps > 0 ? ` · ${speedMbps.toFixed(1)}Mbps` : '';
      remark = `${Math.round(pingMs)}ms${speedPart}`;
    } else {
      const speedPart = speedMbps > 0 ? ` | ${speedMbps.toFixed(1)}Mbps` : '';
      remark = `${tpl.remark} | ${Math.round(pingMs)}ms${speedPart}`;
    }
  }
  const encodedRemark = encodePlus(remark);
  return `vless://${tpl.uuid}@${formattedIp}:${effectivePort}?${effectiveQuery}#${encodedRemark}`;
}

function calculateScore(
  pingMs: number,
  jitterMs: number,
  lossPct: number,
  speedMbps: number,
  preset: ScorePreset,
): number {
  let score = 0;
  if (preset === 'ping') {
    score = 1000 - pingMs * 1.4 - jitterMs * 1.8 - lossPct * 4 + speedMbps * 1.8;
  } else if (preset === 'speed') {
    score = speedMbps * 14.0 - pingMs * 0.08 - jitterMs * 0.4 - lossPct * 2;
  } else {
    score = speedMbps * 10.0 - pingMs * 0.15 - jitterMs * 0.6 - lossPct * 3;
  }
  return Math.round(score * 10) / 10;
}

function testIpLatency(
  ip: string,
  port: number,
  sni: string,
  host: string,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<LatencyResult | null> {
  if (signal.aborted) return Promise.resolve(null);

  const family: 4 | 6 = ip.includes(':') ? 6 : 4;

  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let responseBuf = '';
    const start = performance.now();
    let tlsMs = 0;

    const cleanup = (socket?: tls.TLSSocket) => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      signal.removeEventListener('abort', onAbort);
      if (socket && !socket.destroyed) {
        socket.destroy();
      }
    };

    const done = (result: LatencyResult | null, socket?: tls.TLSSocket) => {
      if (settled) return;
      settled = true;
      cleanup(socket);
      resolve(result);
    };

    const onAbort = () => done(null, socket);

    const rawSocket = net.connect({
      host: ip,
      port,
      family,
    });
    const socket = tls.connect({
      socket: rawSocket,
      servername: sni,
      rejectUnauthorized: false,
      minVersion: 'TLSv1.2',
    });

    rawSocket.once('error', () => done(null, socket));
    signal.addEventListener('abort', onAbort, { once: true });

    timer = setTimeout(() => {
      done(null, socket);
    }, timeoutMs);

    socket.once('secureConnect', () => {
      if (settled || signal.aborted) {
        done(null, socket);
        return;
      }
      tlsMs = performance.now() - start;
      const req =
        `HEAD / HTTP/1.1\r\n` +
        `Host: ${host}\r\n` +
        `Connection: close\r\n` +
        `User-Agent: Mozilla/5.0\r\n\r\n`;
      socket.write(req);
    });

    socket.on('data', (chunk: Buffer) => {
      if (settled) return;
      responseBuf += chunk.toString('ascii');
      if (responseBuf.includes('\r\n\r\n') || responseBuf.length > 2048) {
        if (responseBuf.includes('HTTP/')) {
          const { colo, country } = extractColoAndCountry(responseBuf);
          done({ ip, pingMs: Math.round(tlsMs * 10) / 10, family, colo, country }, socket);
        } else {
          done(null, socket);
        }
      }
    });

    socket.once('end', () => {
      if (responseBuf.includes('HTTP/')) {
        const { colo, country } = extractColoAndCountry(responseBuf);
        done({ ip, pingMs: Math.round(tlsMs * 10) / 10, family, colo, country }, socket);
      } else {
        done(null, socket);
      }
    });

    socket.once('error', () => done(null, socket));
  });
}

const CF_ERROR_STATUSES = new Set([403, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530]);
const CF_ERROR_BODY_RE = /error code:\s*(1000|1001|1006|1010|1015|1016|1020|1033|1034)|cf-error/i;

function probeStrictWsOrTls(
  ip: string,
  port: number,
  tpl: ParsedTemplate,
  timeoutMs: number,
  strictMode: boolean,
  signal: AbortSignal,
): Promise<ProbeOutcome> {
  if (signal.aborted) return Promise.resolve({ ok: false, reason: 'timeout' });
  const family: 4 | 6 = ip.includes(':') ? 6 : 4;
  const isWs = tpl.type === 'ws';
  const alpnProtocols = isWs ? ['http/1.1'] : tpl.type === 'grpc' ? ['h2'] : ['h2', 'http/1.1'];
  const wsKey = randomBytes(16).toString('base64');

  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let secured = false;
    let responseBuf = '';
    const start = performance.now();
    let tlsMs = 0;
    let tlsVersion = '';
    let negotiatedAlpn = '';

    const cleanup = (socket?: tls.TLSSocket) => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      signal.removeEventListener('abort', onAbort);
      if (socket && !socket.destroyed) socket.destroy();
    };

    const done = (outcome: ProbeOutcome, socket?: tls.TLSSocket) => {
      if (settled) return;
      settled = true;
      cleanup(socket);
      resolve(outcome);
    };

    const onAbort = () => done({ ok: false, reason: 'timeout' }, socket);

    const rawSocket = net.connect({ host: ip, port, family });
    const socket = tls.connect({
      socket: rawSocket,
      servername: tpl.sni,
      rejectUnauthorized: strictMode ? !tpl.allowInsecure : false,
      minVersion: 'TLSv1.2',
      ALPNProtocols: alpnProtocols,
    });

    rawSocket.once('error', () => done({ ok: false, reason: 'tls_failed' }, socket));
    signal.addEventListener('abort', onAbort, { once: true });

    timer = setTimeout(() => {
      done({ ok: false, reason: secured ? 'ws_rejected' : 'timeout' }, socket);
    }, timeoutMs);

    socket.once('secureConnect', () => {
      if (settled || signal.aborted) {
        done({ ok: false, reason: 'timeout' }, socket);
        return;
      }
      secured = true;
      tlsMs = performance.now() - start;
      tlsVersion = socket.getProtocol() || '';
      negotiatedAlpn = typeof socket.alpnProtocol === 'string' ? socket.alpnProtocol : '';

      if (isWs) {
        const req =
          `GET ${tpl.path} HTTP/1.1\r\n` +
          `Host: ${tpl.host}\r\n` +
          `Upgrade: websocket\r\n` +
          `Connection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${wsKey}\r\n` +
          `Sec-WebSocket-Version: 13\r\n` +
          `User-Agent: Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36\r\n\r\n`;
        socket.write(req);
      } else {
        const req =
          `HEAD / HTTP/1.1\r\n` +
          `Host: ${tpl.host}\r\n` +
          `Connection: close\r\n` +
          `User-Agent: Mozilla/5.0\r\n\r\n`;
        socket.write(req);
      }
    });

    const evaluateResponse = (s: tls.TLSSocket) => {
      const statusMatch = HTTP_STATUS_RE.exec(responseBuf);
      if (!statusMatch) {
        done({ ok: false, reason: 'ws_rejected' }, s);
        return;
      }
      const statusCode = Number.parseInt(statusMatch[1], 10);
      const { colo, country } = extractColoAndCountry(responseBuf);
      const hasCfErrorBody = CF_ERROR_BODY_RE.test(responseBuf);
      const isCfError = CF_ERROR_STATUSES.has(statusCode) || hasCfErrorBody;
      const wsOk = isWs && statusCode === 101 && /upgrade:\s*websocket/i.test(responseBuf);
      const rttMs = Math.round((performance.now() - start) * 10) / 10;

      if (strictMode) {
        if (isCfError) {
          done({ ok: false, reason: 'cf_error' }, s);
          return;
        }
        if (isWs && !wsOk) {
          done({ ok: false, reason: 'ws_rejected' }, s);
          return;
        }
      } else if (isCfError && statusCode >= 520) {
        done({ ok: false, reason: 'cf_error' }, s);
        return;
      }

      done(
        {
          ok: true,
          result: {
            ip,
            pingMs: Math.round((isWs ? Math.min(rttMs, tlsMs * 2.5) : tlsMs) * 10) / 10,
            family,
            colo: colo || undefined,
            country: country || undefined,
            wsOk: isWs ? wsOk : undefined,
            wsStatus: isWs ? statusCode : null,
            httpStatus: statusCode,
            tlsVersion: tlsVersion || undefined,
            alpn: negotiatedAlpn || undefined,
          },
        },
        s,
      );
    };

    socket.on('data', (chunk: Buffer) => {
      if (settled) return;
      responseBuf += chunk.toString('ascii');
      if (responseBuf.includes('\r\n\r\n') || responseBuf.length > 4096) {
        evaluateResponse(socket);
      }
    });

    socket.once('end', () => {
      if (settled) return;
      if (responseBuf.includes('HTTP/')) evaluateResponse(socket);
      else done({ ok: false, reason: secured ? 'ws_rejected' : 'tls_failed' }, socket);
    });

    socket.once('error', () => {
      done({ ok: false, reason: secured ? 'ws_rejected' : 'tls_failed' }, socket);
    });
  });
}

function probeTlsHost(
  targetIp: string,
  port: number,
  sni: string,
  hostHeader: string,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<{
  ok: boolean;
  pingMs: number;
  httpStatus: number | null;
  tlsVersion: string;
  server: string;
  colo: string;
  country: string;
}> {
  const fail = {
    ok: false,
    pingMs: 0,
    httpStatus: null,
    tlsVersion: '',
    server: '',
    colo: '',
    country: '',
  };
  if (signal.aborted) return Promise.resolve(fail);
  const family: 4 | 6 = targetIp.includes(':') ? 6 : 4;

  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let buf = '';
    const start = performance.now();
    let pingMs = 0;
    let tlsVersion = '';

    const cleanup = (socket?: tls.TLSSocket) => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      signal.removeEventListener('abort', onAbort);
      if (socket && !socket.destroyed) socket.destroy();
    };

    const finish = (hasHttp: boolean, socket?: tls.TLSSocket) => {
      if (settled) return;
      settled = true;
      cleanup(socket);
      if (!hasHttp) {
        resolve(fail);
        return;
      }
      const statusMatch = HTTP_STATUS_RE.exec(buf);
      const serverMatch = SERVER_HEADER_RE.exec(buf);
      const { colo, country } = extractColoAndCountry(buf);
      resolve({
        ok: true,
        pingMs: Math.round(pingMs * 10) / 10,
        httpStatus: statusMatch ? Number.parseInt(statusMatch[1], 10) : null,
        tlsVersion,
        server: serverMatch ? serverMatch[1].trim().slice(0, 40) : '',
        colo,
        country,
      });
    };

    const onAbort = () => finish(false, socket);

    const rawSocket = net.connect({ host: targetIp, port, family });
    const socket = tls.connect({
      socket: rawSocket,
      servername: sni,
      rejectUnauthorized: false,
      minVersion: 'TLSv1.2',
    });

    rawSocket.once('error', () => finish(false, socket));
    signal.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => finish(false, socket), timeoutMs);

    socket.once('secureConnect', () => {
      if (settled || signal.aborted) {
        finish(false, socket);
        return;
      }
      pingMs = performance.now() - start;
      tlsVersion = socket.getProtocol() || '';
      const req =
        `HEAD / HTTP/1.1\r\n` +
        `Host: ${hostHeader}\r\n` +
        `Connection: close\r\n` +
        `User-Agent: Mozilla/5.0\r\n\r\n`;
      socket.write(req);
    });

    socket.on('data', (chunk: Buffer) => {
      if (settled) return;
      buf += chunk.toString('ascii');
      if (buf.includes('\r\n\r\n') || buf.length > 2048) {
        finish(buf.includes('HTTP/'), socket);
      }
    });

    socket.once('end', () => finish(buf.includes('HTTP/'), socket));
    socket.once('error', () => finish(false, socket));
  });
}

async function resolvePublicIp(hostname: string): Promise<string | null> {
  try {
    const v4 = await dns.resolve4(hostname);
    for (const ip of v4) {
      if (!isPrivateOrReservedIp(ip)) return ip;
    }
  } catch {
    // fallback to IPv6
  }
  try {
    const v6 = await dns.resolve6(hostname);
    for (const ip of v6) {
      if (!isPrivateOrReservedIp(ip)) return ip;
    }
  } catch {
    // unresolved
  }
  return null;
}

async function pickLiveEdgeIp(port: number, signal: AbortSignal): Promise<string> {
  const fromDns = await resolvePublicIp('speed.cloudflare.com');
  if (fromDns && isIpInCloudflareAllowlist(fromDns)) {
    const ok = await testIpLatency(fromDns, port, 'speed.cloudflare.com', 'speed.cloudflare.com', 1800, signal);
    if (ok) return fromDns;
  }
  const sample = generateRandomIps(['104.16.0.0/13', '172.64.0.0/13'], 6, 4);
  for (const ip of sample) {
    if (signal.aborted) break;
    const ok = await testIpLatency(ip, port, 'speed.cloudflare.com', 'speed.cloudflare.com', 1500, signal);
    if (ok) return ip;
  }
  return fromDns || '104.16.132.229';
}

function scoreSniCandidate(res: Omit<SniProbeResult, 'score'>): number {
  let s = 0;
  if (res.cfTlsOk) s += 45;
  if (res.isCloudflare) s += 25;
  if (res.directTlsOk) s += 12;
  if (res.tlsVersion === 'TLSv1.3') s += 8;
  if (res.httpStatus !== null) {
    if ([200, 204, 101].includes(res.httpStatus)) s += 14;
    else if ([301, 302, 307, 308].includes(res.httpStatus)) s += 10;
    else if ([403, 404, 405].includes(res.httpStatus)) s += 6;
  }
  if (res.ping > 0) {
    s += Math.max(0, 16 - res.ping / 30);
  }
  return Math.round(s * 10) / 10;
}

async function measureStability(
  ip: string,
  firstPing: number,
  port: number,
  tpl: ParsedTemplate,
  timeoutMs: number,
  strictMode: boolean,
  signal: AbortSignal,
): Promise<{ avgPing: number; jitter: number; loss: number }> {
  const samples: number[] = [firstPing];
  let failures = 0;
  const extraProbes = strictMode ? 3 : 2;

  for (let i = 0; i < extraProbes; i++) {
    if (signal.aborted) break;
    const outcome = await probeStrictWsOrTls(ip, port, tpl, Math.min(timeoutMs, 2400), strictMode, signal);
    if (outcome.ok && outcome.result) {
      samples.push(outcome.result.pingMs);
    } else {
      failures++;
    }
  }

  const totalAttempts = extraProbes + 1;
  const loss = Math.round((failures / totalAttempts) * 100);
  const avgPing =
    Math.round((samples.reduce((sum, v) => sum + v, 0) / samples.length) * 10) / 10;

  let jitter = 0;
  if (samples.length >= 2) {
    let diffSum = 0;
    for (let i = 1; i < samples.length; i++) {
      diffSum += Math.abs(samples[i] - samples[i - 1]);
    }
    jitter = Math.round((diffSum / (samples.length - 1)) * 10) / 10;
  }

  return { avgPing, jitter, loss };
}

function testIpSpeed(
  ip: string,
  port: number,
  maxDurationMs: number,
  signal: AbortSignal,
): Promise<number> {
  if (signal.aborted) return Promise.resolve(0);

  const family: 4 | 6 = ip.includes(':') ? 6 : 4;

  return new Promise((resolve) => {
    let settled = false;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let bodyTimer: ReturnType<typeof setTimeout> | null = null;
    let headerParsed = false;
    const headerChunks: Buffer[] = [];
    let headerBytes = 0;
    let downloaded = 0;
    let bodyStart = 0;

    const cleanup = (socket?: tls.TLSSocket) => {
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
      if (bodyTimer) {
        clearTimeout(bodyTimer);
        bodyTimer = null;
      }
      signal.removeEventListener('abort', onAbort);
      if (socket && !socket.destroyed) {
        socket.destroy();
      }
    };

    const finish = (socket?: tls.TLSSocket) => {
      if (settled) return;
      settled = true;
      cleanup(socket);
      if (bodyStart > 0 && downloaded > 10000) {
        const durationSec = (performance.now() - bodyStart) / 1000;
        if (durationSec > 0) {
          const mbps = (downloaded * 8) / (durationSec * 1_000_000);
          resolve(Math.round(mbps * 100) / 100);
          return;
        }
      }
      resolve(0);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup(socket);
      resolve(0);
    };

    const rawSocket = net.connect({
      host: ip,
      port,
      family,
    });
    const socket = tls.connect({
      socket: rawSocket,
      servername: 'speed.cloudflare.com',
      rejectUnauthorized: false,
      minVersion: 'TLSv1.2',
    });

    rawSocket.once('error', () => finish(socket));
    signal.addEventListener('abort', onAbort, { once: true });

    connectTimer = setTimeout(() => {
      finish(socket);
    }, 3000);

    socket.once('secureConnect', () => {
      if (settled || signal.aborted) {
        finish(socket);
        return;
      }
      const req =
        'GET /__down?bytes=2000000 HTTP/1.1\r\n' +
        'Host: speed.cloudflare.com\r\n' +
        'Connection: close\r\n' +
        'User-Agent: Mozilla/5.0\r\n\r\n';
      socket.write(req);
    });

    socket.on('data', (chunk: Buffer) => {
      if (settled) return;

      if (!headerParsed) {
        headerChunks.push(chunk);
        headerBytes += chunk.length;
        const combined = Buffer.concat(headerChunks);
        const sepIdx = combined.indexOf('\r\n\r\n');
        if (sepIdx === -1) {
          if (headerBytes > 16384) finish(socket);
          return;
        }

        const headerText = combined.subarray(0, sepIdx).toString('ascii');
        const statusLine = headerText.split('\r\n')[0] || '';
        if (!statusLine.includes('200')) {
          finish(socket);
          return;
        }

        if (connectTimer) {
          clearTimeout(connectTimer);
          connectTimer = null;
        }

        headerParsed = true;
        bodyStart = performance.now();
        downloaded = combined.length - (sepIdx + 4);

        bodyTimer = setTimeout(() => {
          finish(socket);
        }, maxDurationMs);
      } else {
        downloaded += chunk.length;
        if (performance.now() - bodyStart >= maxDurationMs) {
          finish(socket);
        }
      }
    });

    socket.once('end', () => finish(socket));
    socket.once('error', () => finish(socket));
  });
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  signal: AbortSignal,
  worker: (item: T) => Promise<R>,
  onResult: (result: R, item: T) => void,
): Promise<void> {
  let index = 0;
  const workerCount = Math.min(concurrency, items.length);

  const runners = Array.from({ length: workerCount }, async () => {
    while (index < items.length && !signal.aborted) {
      const currentIdx = index++;
      const item = items[currentIdx];
      const result = await worker(item);
      if (signal.aborted) return;
      onResult(result, item);
    }
  });

  await Promise.all(runners);
}

function resolveEffectivePort(tplPort: number, portRaw: unknown): number {
  const num = Number.parseInt(String(portRaw ?? ''), 10);
  if (ALLOWED_TLS_PORTS.has(num)) return num;
  return tplPort;
}

const app = express();
app.disable('x-powered-by');

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/cidrs', (_req: Request, res: Response) => {
  res.json({
    ipv4: CF_IPV4_CIDRS,
    ipv6: CF_IPV6_CIDRS,
    ports: Array.from(ALLOWED_TLS_PORTS),
    countries: COUNTRY_IP_POOLS.map((p) => ({
      code: p.code,
      nameFa: p.nameFa,
      flag: p.flag,
      registry: p.registry,
      ipv4: p.ipv4,
      ipv6: p.ipv6,
      colos: p.colos,
    })),
  });
});

app.get('/api/sni-catalog', (_req: Request, res: Response) => {
  res.json({
    categories: {
      cloudflare: FREE_SNI_CATALOG.cloudflare.length,
      cdn: FREE_SNI_CATALOG.cdn.length,
      tech: FREE_SNI_CATALOG.tech.length,
      global: FREE_SNI_CATALOG.global.length,
    },
    total:
      FREE_SNI_CATALOG.cloudflare.length +
      FREE_SNI_CATALOG.cdn.length +
      FREE_SNI_CATALOG.tech.length +
      FREE_SNI_CATALOG.global.length,
  });
});

app.get('/api/sni-scan', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const abortController = new AbortController();
  let closed = false;

  const sendSse = (payload: Record<string, unknown>): boolean => {
    if (closed || res.writableEnded || res.destroyed) return false;
    try {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
      return true;
    } catch {
      closed = true;
      abortController.abort();
      return false;
    }
  };

  const onClose = () => {
    if (!closed) {
      closed = true;
      abortController.abort();
    }
  };
  req.on('close', onClose);
  res.on('close', onClose);

  if (activeSniScans >= MAX_ACTIVE_SNI_SCANS) {
    sendSse({ type: 'error', msg: 'ظرفیت اسکن هم‌زمان SNI پر است. چند ثانیه دیگر تلاش کنید.' });
    res.end();
    return;
  }

  const categoryRaw = typeof req.query.category === 'string' ? req.query.category : 'all';
  const port = resolveEffectivePort(443, req.query.port);
  const timeoutMs = clampInt(req.query.timeout, 2500, 1000, 4500);
  const concurrency = clampInt(req.query.concurrency, 12, 4, 20);
  const onlyCf = req.query.onlyCf === '1';
  const discoverSubs = req.query.discover === '1';
  const countryRaw = (typeof req.query.country === 'string' ? req.query.country : 'ALL').toUpperCase();
  const countryPool =
    countryRaw === 'US' || countryRaw === 'GB' || countryRaw === 'NL' || countryRaw === 'ZA'
      ? COUNTRY_POOL_MAP.get(countryRaw)
      : undefined;

  const requestedEdgeIp = typeof req.query.edgeIp === 'string' ? req.query.edgeIp.trim() : '';
  const customRaw = typeof req.query.custom === 'string' ? req.query.custom : '';

  const candidateMap = new Map<string, SniCategory | 'custom'>();
  const addHost = (raw: string, cat: SniCategory | 'custom') => {
    const clean = raw
      .trim()
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .split(':')[0]
      .toLowerCase();
    if (isSafeHostname(clean) && !candidateMap.has(clean)) {
      candidateMap.set(clean, cat);
    }
  };

  if (categoryRaw === 'custom') {
    const tokens = customRaw
      .split(/[\n,\s;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 60);
    for (const token of tokens) {
      addHost(token, 'custom');
    }
    if (discoverSubs) {
      const bases = Array.from(candidateMap.keys()).slice(0, 3);
      for (const base of bases) {
        for (const sub of COMMON_SUBDOMAIN_PREFIXES) {
          if (candidateMap.size >= 110) break;
          if (!base.startsWith(`${sub}.`)) {
            addHost(`${sub}.${base}`, 'custom');
          }
        }
      }
    }
  } else if (
    categoryRaw === 'cloudflare' ||
    categoryRaw === 'cdn' ||
    categoryRaw === 'tech' ||
    categoryRaw === 'global'
  ) {
    for (const h of FREE_SNI_CATALOG[categoryRaw]) addHost(h, categoryRaw);
    if (customRaw.trim()) {
      for (const token of customRaw.split(/[\n,\s;]+/).slice(0, 20)) addHost(token, 'custom');
    }
  } else {
    for (const cat of ['cloudflare', 'cdn', 'tech', 'global'] as const) {
      for (const h of FREE_SNI_CATALOG[cat]) addHost(h, cat);
    }
    if (customRaw.trim()) {
      for (const token of customRaw.split(/[\n,\s;]+/).slice(0, 20)) addHost(token, 'custom');
    }
  }

  const candidates = Array.from(candidateMap.entries());
  if (candidates.length === 0) {
    sendSse({ type: 'error', msg: 'هیچ دامنه معتبری برای اسکن SNI/Host وجود ندارد.' });
    res.end();
    return;
  }

  activeSniScans++;
  const startedAt = performance.now();

  try {
    let edgeIp = '';
    if (requestedEdgeIp && isIpInCloudflareAllowlist(requestedEdgeIp)) {
      edgeIp = requestedEdgeIp;
    } else if (countryPool) {
      sendSse({
        type: 'status',
        msg: `در حال انتخاب آیپی سالم کلودفلر برای ${countryPool.nameFa} (${countryPool.registry})...`,
      });
      const sample = generateRandomIps(countryPool.ipv4, 12, 4);
      let bestFound = '';
      for (const ip of sample) {
        if (abortController.signal.aborted) return;
        const hit = await testIpLatency(ip, port, 'speed.cloudflare.com', 'speed.cloudflare.com', 1600, abortController.signal);
        if (hit) {
          bestFound = ip;
          break;
        }
      }
      edgeIp = bestFound || (await pickLiveEdgeIp(port, abortController.signal));
    } else {
      sendSse({ type: 'status', msg: 'در حال آماده‌سازی آیپی مرجع کلودفلر برای تست SNI...' });
      edgeIp = await pickLiveEdgeIp(port, abortController.signal);
    }

    if (abortController.signal.aborted) return;

    sendSse({
      type: 'status',
      edgeIp,
      msg: `در حال تست زنده ${candidates.length} دامنه روی پورت ${port} (آیپی مرجع: ${edgeIp})...`,
    });

    const found: SniProbeResult[] = [];
    let done = 0;

    await runWithConcurrency(
      candidates,
      concurrency,
      abortController.signal,
      async ([host, category]): Promise<SniProbeResult | null> => {
        const resolvedIp = await resolvePublicIp(host);
        if (!resolvedIp || abortController.signal.aborted) return null;

        const isCf = isIpInCloudflareAllowlist(resolvedIp) !== null;
        if (onlyCf && !isCf) return null;

        const [cfRes, directRes] = await Promise.all([
          probeTlsHost(edgeIp, port, host, host, timeoutMs, abortController.signal),
          isCf
            ? Promise.resolve(null)
            : probeTlsHost(resolvedIp, port, host, host, Math.min(timeoutMs, 2200), abortController.signal),
        ]);

        const primary = cfRes.ok ? cfRes : directRes;
        if (!primary || !primary.ok) return null;

        const base: Omit<SniProbeResult, 'score'> = {
          host,
          category,
          resolvedIp,
          isCloudflare: isCf,
          cfTlsOk: cfRes.ok,
          directTlsOk: isCf ? cfRes.ok : Boolean(directRes?.ok),
          httpStatus: primary.httpStatus,
          ping: primary.pingMs,
          tlsVersion: primary.tlsVersion,
          server: primary.server,
          colo: cfRes.colo || primary.colo,
          country: cfRes.country || primary.country,
        };
        return {
          ...base,
          score: scoreSniCandidate(base),
        };
      },
      (item, [host]) => {
        done++;
        if (item) {
          found.push(item);
          sendSse({ type: 'sni', item });
        }
        sendSse({
          type: 'progress',
          done,
          total: candidates.length,
          alive: found.length,
          currentHost: host,
          edgeIp,
        });
      },
    );

    if (abortController.signal.aborted) return;

    found.sort((a, b) => b.score - a.score || a.ping - b.ping);

    sendSse({
      type: 'done',
      edgeIp,
      totalScanned: candidates.length,
      aliveCount: found.length,
      elapsedMs: Math.round(performance.now() - startedAt),
      results: found,
      msg: `اسکن SNI تمام شد؛ ${found.length} دامنه سالم و قابل استفاده پیدا شد.`,
    });
  } catch (err) {
    if (!abortController.signal.aborted) {
      sendSse({
        type: 'error',
        msg: err instanceof Error ? err.message : 'خطای غیرمنتظره در موتور یافتن SNI.',
      });
    }
  } finally {
    activeSniScans = Math.max(0, activeSniScans - 1);
    req.off('close', onClose);
    res.off('close', onClose);
    if (!res.writableEnded) res.end();
  }
});

app.get('/api/probe', async (req: Request, res: Response) => {
  const ip = typeof req.query.ip === 'string' ? req.query.ip.trim() : '';
  const family = isIpInCloudflareAllowlist(ip);
  if (!family) {
    res.status(400).json({ error: 'آیپی انتخاب‌شده در بازه‌های عمومی مجاز کلودفلر نیست.' });
    return;
  }

  const templateUrl = typeof req.query.template === 'string' ? req.query.template : DEFAULT_TEMPLATE;
  const fpOverride = typeof req.query.fp === 'string' && ALLOWED_FPS.has(req.query.fp) ? req.query.fp : '';
  const remarkFormatRaw = typeof req.query.remarkFormat === 'string' ? req.query.remarkFormat : 'detailed';
  const remarkFormat: RemarkFormat =
    remarkFormatRaw === 'compact' || remarkFormatRaw === 'plain' ? remarkFormatRaw : 'detailed';
  const presetRaw = typeof req.query.preset === 'string' ? req.query.preset : 'balanced';
  const preset: ScorePreset =
    presetRaw === 'ping' || presetRaw === 'speed' ? presetRaw : 'balanced';
  const includeMetrics = req.query.metrics !== '0';
  const timeoutMs = clampInt(req.query.timeout, 2500, 1000, 4000);

  let tpl: ParsedTemplate;
  try {
    tpl = parseVlessTemplate(templateUrl);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'لینک قالب نامعتبر است.' });
    return;
  }

  const effectivePort = resolveEffectivePort(tpl.port, req.query.port);
  const strictMode = req.query.strict !== '0';
  const effectiveQuery = applyQueryOverrides(tpl.query, fpOverride, true);
  const abortController = new AbortController();
  const onClose = () => abortController.abort();
  req.on('close', onClose);

  try {
    const first = await probeStrictWsOrTls(ip, effectivePort, tpl, timeoutMs, strictMode, abortController.signal);
    if (!first.ok || !first.result) {
      const reasonMsg =
        first.reason === 'ws_rejected'
          ? 'هندشیک WebSocket (کد 101) روی مسیر کانفیگ رد شد.'
          : first.reason === 'cf_error'
            ? 'کلودفلر خطای دسترسی/پراکسی برگرداند.'
            : first.reason === 'tls_failed'
              ? 'خطا در برقراری TLS یا گواهی معتبر.'
              : 'آیپی در تست مجدد پاسخ نداد.';
      res.json({ ok: false, reason: first.reason, error: reasonMsg });
      return;
    }

    const stability = await measureStability(
      ip,
      first.result.pingMs,
      effectivePort,
      tpl,
      timeoutMs,
      strictMode,
      abortController.signal,
    );
    const speed = await testIpSpeed(ip, effectivePort, 3000, abortController.signal);
    const score = calculateScore(stability.avgPing, stability.jitter, stability.loss, speed, preset);

    const item: ScoredResult = {
      ip,
      family,
      port: effectivePort,
      ping: stability.avgPing,
      jitter: stability.jitter,
      loss: stability.loss,
      speed,
      score,
      colo: first.result.colo || undefined,
      country: first.result.country || undefined,
      wsOk: first.result.wsOk,
      wsStatus: first.result.wsStatus,
      httpStatus: first.result.httpStatus,
      tlsVersion: first.result.tlsVersion,
      alpn: first.result.alpn,
      verified: strictMode && (tpl.type !== 'ws' || first.result.wsOk === true) && stability.loss <= 34,
      config: buildVlessConfig(
        tpl,
        ip,
        effectivePort,
        effectiveQuery,
        stability.avgPing,
        speed,
        includeMetrics,
        remarkFormat,
      ),
      testedAt: new Date().toISOString(),
    };

    res.json({ ok: true, item });
  } catch {
    res.status(500).json({ ok: false, error: 'خطا در تست مجدد آیپی.' });
  } finally {
    req.off('close', onClose);
  }
});

app.get('/api/scan', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const abortController = new AbortController();
  let closed = false;

  const sendSse = (payload: Record<string, unknown>): boolean => {
    if (closed || res.writableEnded || res.destroyed) return false;
    try {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
      return true;
    } catch {
      closed = true;
      abortController.abort();
      return false;
    }
  };

  const onClose = () => {
    if (!closed) {
      closed = true;
      abortController.abort();
    }
  };

  req.on('close', onClose);
  res.on('close', onClose);

  if (activeScans >= MAX_ACTIVE_SCANS) {
    sendSse({
      type: 'error',
      msg: 'در حال حاضر ظرفیت اسکن‌های هم‌زمان پر است. لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    });
    res.end();
    return;
  }

  const templateUrl = typeof req.query.template === 'string' ? req.query.template : DEFAULT_TEMPLATE;
  const rawMode = typeof req.query.mode === 'string' ? req.query.mode : 'auto';
  const mode = ['auto', 'ipv4', 'ipv6', 'both'].includes(rawMode) ? rawMode : 'auto';
  const presetRaw = typeof req.query.preset === 'string' ? req.query.preset : 'balanced';
  const preset: ScorePreset =
    presetRaw === 'ping' || presetRaw === 'speed' ? presetRaw : 'balanced';
  const remarkFormatRaw = typeof req.query.remarkFormat === 'string' ? req.query.remarkFormat : 'detailed';
  const remarkFormat: RemarkFormat =
    remarkFormatRaw === 'compact' || remarkFormatRaw === 'plain' ? remarkFormatRaw : 'detailed';
  const fpOverride = typeof req.query.fp === 'string' && ALLOWED_FPS.has(req.query.fp) ? req.query.fp : '';
  const count = clampInt(req.query.count, 300, 30, 800);
  const topCount = clampInt(req.query.top, 10, 1, 30);
  const concurrency = clampInt(req.query.concurrency, 40, 10, 60);
  const timeoutMs = clampInt(req.query.timeout, 2200, 1000, 4000);
  const includeMetrics = req.query.metrics !== '0';
  const stabilityCheck = req.query.stability !== '0';
  const strictMode = req.query.strict !== '0';
  const minSpeedRaw = Number.parseFloat(String(req.query.minSpeed ?? '0'));
  const minSpeedMbps = Number.isFinite(minSpeedRaw) ? Math.max(0, Math.min(50, minSpeedRaw)) : 0;

  // Filter optional country preset or CIDR selection strictly against the hardcoded Cloudflare allowlist
  const countryRaw = (typeof req.query.country === 'string' ? req.query.country : 'ALL').toUpperCase();
  const countryPool =
    countryRaw === 'US' || countryRaw === 'GB' || countryRaw === 'NL' || countryRaw === 'ZA'
      ? COUNTRY_POOL_MAP.get(countryRaw)
      : undefined;

  const rawCidrs = typeof req.query.cidrs === 'string' ? req.query.cidrs : '';
  const requestedCidrs = rawCidrs
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  const selectedV4 = requestedCidrs.filter((c) => CF_IPV4_SET.has(c));
  const selectedV6 = requestedCidrs.filter((c) => CF_IPV6_SET.has(c));
  const activeV4Cidrs =
    selectedV4.length > 0 ? selectedV4 : countryPool ? countryPool.ipv4 : CF_IPV4_CIDRS;
  const activeV6Cidrs =
    selectedV6.length > 0 ? selectedV6 : countryPool ? countryPool.ipv6 : CF_IPV6_CIDRS;

  let tpl: ParsedTemplate;
  try {
    tpl = parseVlessTemplate(templateUrl);
  } catch (err) {
    sendSse({
      type: 'error',
      msg: err instanceof Error ? err.message : 'لینک قالب نامعتبر است.',
    });
    res.end();
    return;
  }

  const effectivePort = resolveEffectivePort(tpl.port, req.query.port);
  const effectiveQuery = applyQueryOverrides(tpl.query, fpOverride, true);

  activeScans++;
  const startedAt = performance.now();
  let ipv6Supported: boolean | null = null;

  try {
    let candidates: string[] = [];

    if (mode === 'auto') {
      sendSse({
        type: 'status',
        phase: 'detect',
        msg: 'در حال تشخیص پشتیبانی شبکه از IPv6...',
      });
      const probeV6 = generateRandomIps(activeV6Cidrs, 8, 6);
      const probeResults = await Promise.all(
        probeV6.map((ip) =>
          testIpLatency(ip, effectivePort, tpl.sni, tpl.host, 1600, abortController.signal),
        ),
      );
      if (abortController.signal.aborted) return;

      ipv6Supported = probeResults.some((r) => r !== null);
      if (ipv6Supported) {
        sendSse({
          type: 'status',
          phase: 'detect',
          ipv6Supported: true,
          msg: 'IPv6 فعال است! اسکن ترکیبی IPv4 و IPv6 آغاز شد...',
        });
        const v4Count = Math.floor(count * 0.6);
        candidates = [
          ...generateRandomIps(activeV4Cidrs, v4Count, 4),
          ...generateRandomIps(activeV6Cidrs, count - v4Count, 6),
        ];
      } else {
        sendSse({
          type: 'status',
          phase: 'detect',
          ipv6Supported: false,
          msg: 'IPv6 روی این شبکه پاسخ نداد؛ تمرکز کامل روی اسکن IPv4...',
        });
        candidates = generateRandomIps(activeV4Cidrs, count, 4);
      }
    } else if (mode === 'ipv4') {
      candidates = generateRandomIps(activeV4Cidrs, count, 4);
    } else if (mode === 'ipv6') {
      candidates = generateRandomIps(activeV6Cidrs, count, 6);
    } else {
      const half = Math.floor(count / 2);
      candidates = [
        ...generateRandomIps(activeV4Cidrs, half, 4),
        ...generateRandomIps(activeV6Cidrs, count - half, 6),
      ];
    }

    if (abortController.signal.aborted) return;

    const modeLabel = strictMode && tpl.type === 'ws' ? 'TLS + WebSocket (101)' : 'پینگ و TLS';
    sendSse({
      type: 'status',
      phase: 'stage1',
      ipv6Supported,
      msg: `مرحله ۱ از ۲: غربال‌گری واقعی ${modeLabel} روی ${candidates.length} آیپی (پورت ${effectivePort})...`,
    });

    const diagnostics: ScanDiagnostics = {
      total: candidates.length,
      tlsFailed: 0,
      wsRejected: 0,
      cfError: 0,
      highLoss: 0,
      lowSpeed: 0,
      passed: 0,
    };

    const alive: LatencyResult[] = [];
    let done = 0;
    let bestPing: number | undefined;

    await runWithConcurrency(
      candidates,
      concurrency,
      abortController.signal,
      (ip) => probeStrictWsOrTls(ip, effectivePort, tpl, timeoutMs, strictMode, abortController.signal),
      (outcome, ip) => {
        done++;
        if (outcome.ok && outcome.result) {
          alive.push(outcome.result);
          if (bestPing === undefined || outcome.result.pingMs < bestPing) {
            bestPing = outcome.result.pingMs;
          }
        } else {
          if (outcome.reason === 'ws_rejected') diagnostics.wsRejected++;
          else if (outcome.reason === 'cf_error') diagnostics.cfError++;
          else diagnostics.tlsFailed++;
        }
        if (done % 5 === 0 || done === candidates.length) {
          sendSse({
            type: 'progress',
            stage: 1,
            done,
            total: candidates.length,
            alive: alive.length,
            currentIp: ip,
            bestPing,
            diagnostics,
          });
        }
      },
    );

    if (abortController.signal.aborted) return;

    if (alive.length === 0) {
      sendSse({
        type: 'done',
        msg:
          strictMode && tpl.type === 'ws' && diagnostics.wsRejected > 0
            ? `هیچ آی‌پی هندشیک واقعی WebSocket (101) را روی مسیر کانفیگ عبور نداد (${diagnostics.wsRejected} رد WS، ${diagnostics.tlsFailed} خطای TLS، ${diagnostics.cfError} خطای کلودفلر). لینک قالب/Host/Path را بررسی کنید یا روی APK اندروید اسکن بگیرید.`
            : 'هیچ آیپی سالمی پیدا نشد. بازه‌های انتخابی، پورت یا حالت IP را تغییر دهید.',
        ipv6Supported,
        totalScanned: candidates.length,
        aliveCount: 0,
        elapsedMs: Math.round(performance.now() - startedAt),
        diagnostics,
        results: [],
      });
      return;
    }

    alive.sort((a, b) => a.pingMs - b.pingMs);
    const speedCandidates = alive.slice(0, Math.min(alive.length, Math.max(topCount * 2, 12)));

    sendSse({
      type: 'status',
      phase: 'stage2',
      ipv6Supported,
      msg: stabilityCheck
        ? `مرحله ۲ از ۲: تست ثبات (Jitter/Loss) و سرعت دانلود واقعی روی ${speedCandidates.length} آیپی تأییدشده...`
        : `مرحله ۲ از ۲: تست سرعت دانلود واقعی روی ${speedCandidates.length} آیپی تأییدشده...`,
    });

    const scored: ScoredResult[] = [];
    let bestSpeed = 0;

    for (let i = 0; i < speedCandidates.length; i++) {
      if (abortController.signal.aborted) return;
      const cand = speedCandidates[i];

      sendSse({
        type: 'progress',
        stage: 2,
        done: i,
        total: speedCandidates.length,
        alive: alive.length,
        currentIp: cand.ip,
        bestPing,
        bestSpeed,
        diagnostics,
      });

      const stability = stabilityCheck
        ? await measureStability(
            cand.ip,
            cand.pingMs,
            effectivePort,
            tpl,
            timeoutMs,
            strictMode,
            abortController.signal,
          )
        : { avgPing: cand.pingMs, jitter: 0, loss: 0 };

      if (abortController.signal.aborted) return;

      if (strictMode && stability.loss > 34) {
        diagnostics.highLoss++;
        continue;
      }

      const mbps = await testIpSpeed(cand.ip, effectivePort, 3200, abortController.signal);
      if (abortController.signal.aborted) return;

      if (strictMode && minSpeedMbps > 0 && mbps < minSpeedMbps) {
        diagnostics.lowSpeed++;
        continue;
      }

      if (mbps > bestSpeed) bestSpeed = mbps;
      const score = calculateScore(stability.avgPing, stability.jitter, stability.loss, mbps, preset);
      const verified =
        strictMode &&
        (tpl.type !== 'ws' || cand.wsOk === true) &&
        stability.loss <= 34 &&
        (minSpeedMbps === 0 || mbps >= minSpeedMbps);

      const item: ScoredResult = {
        ip: cand.ip,
        family: cand.family,
        port: effectivePort,
        ping: stability.avgPing,
        jitter: stability.jitter,
        loss: stability.loss,
        speed: mbps,
        score,
        colo: cand.colo || undefined,
        country: cand.country || undefined,
        wsOk: cand.wsOk,
        wsStatus: cand.wsStatus,
        httpStatus: cand.httpStatus,
        tlsVersion: cand.tlsVersion,
        alpn: cand.alpn,
        verified,
        config: buildVlessConfig(
          tpl,
          cand.ip,
          effectivePort,
          effectiveQuery,
          stability.avgPing,
          mbps,
          includeMetrics,
          remarkFormat,
        ),
        testedAt: new Date().toISOString(),
      };
      scored.push(item);
      diagnostics.passed++;

      sendSse({
        type: 'candidate',
        item,
      });

      sendSse({
        type: 'progress',
        stage: 2,
        done: i + 1,
        total: speedCandidates.length,
        alive: alive.length,
        currentIp: cand.ip,
        bestPing: Math.min(bestPing ?? stability.avgPing, stability.avgPing),
        bestSpeed,
        diagnostics,
      });
    }

    scored.sort((a, b) => b.score - a.score);
    const best = scored.slice(0, topCount);

    sendSse({
      type: 'done',
      msg:
        best.length > 0
          ? `اسکن تمام شد. ${best.length} آی‌پی تأییدشده واقعی آماده اتصال و ایمپورت هستند.`
          : 'آی‌پی‌های مرحله اول در بررسی سخت‌گیرانه پایداری/سرعت حذف شدند. حداقل سرعت را کاهش دهید یا تعداد نمونه را بیشتر کنید.',
      ipv6Supported,
      totalScanned: candidates.length,
      aliveCount: alive.length,
      elapsedMs: Math.round(performance.now() - startedAt),
      diagnostics,
      results: best,
    });
  } catch (err) {
    if (!abortController.signal.aborted) {
      sendSse({
        type: 'error',
        msg: err instanceof Error ? err.message : 'خطای غیرمنتظره در اجرای اسکن.',
      });
    }
  } finally {
    activeScans = Math.max(0, activeScans - 1);
    req.off('close', onClose);
    res.off('close', onClose);
    if (!res.writableEnded) {
      res.end();
    }
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number.parseInt(process.env.PORT || '3000', 10);

  if (!isProd) {
    // Serve a no-WebSocket Vite client shim in Express middleware mode so CSS injection works
    // cleanly without triggering unroutable HMR WebSocket errors on port 24678.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const [pathPart, hash = ''] = url.split('#');
  const sep = pathPart.includes('?') ? '&' : '?';
  return pathPart + sep + queryToInject + (hash ? '#' + hash : '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Cloudflare VLESS Scanner running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
