import express from 'express';
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { randomInt } from 'node:crypto';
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

// Strict allowlist: candidate IPs are ONLY generated from these public Cloudflare CIDRs.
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
];

const HOSTNAME_RE = /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/;
const MAX_ACTIVE_SCANS = 6;
let activeScans = 0;

interface ParsedTemplate {
  uuid: string;
  port: number;
  query: string;
  remark: string;
  sni: string;
  host: string;
}

interface LatencyResult {
  ip: string;
  pingMs: number;
  family: 4 | 6;
}

interface ScoredResult {
  ip: string;
  family: 4 | 6;
  ping: number;
  speed: number;
  score: number;
  config: string;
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

  return {
    uuid: decodeURIComponent(parsed.username || ''),
    port,
    query: rawQuery,
    remark: decodePlus(rawFragment || 'CF-Config'),
    sni,
    host,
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

function randomIpv4FromCidr(cidr: string): string {
  const [baseStr, prefixStr] = cidr.split('/');
  const prefix = Number.parseInt(prefixStr, 10);
  const hostBits = 32 - prefix;
  const size = Math.pow(2, hostBits);
  const baseInt = ipv4ToInt(baseStr);
  const offset = randomInt(1, Math.max(2, size - 1));
  return intToIpv4((baseInt + offset) >>> 0);
}

function parseIpv6Prefix(cidr: string): bigint {
  const [addr] = cidr.split('/');
  const [leftRaw, rightRaw] = addr.split('::');
  const left = leftRaw ? leftRaw.split(':').filter(Boolean) : [];
  const right = rightRaw !== undefined ? rightRaw.split(':').filter(Boolean) : [];
  const missing = 8 - left.length - right.length;
  const groups = [
    ...left,
    ...Array.from({ length: Math.max(0, missing) }, () => '0'),
    ...right,
  ];
  let result = 0n;
  for (let i = 0; i < 8; i++) {
    result = (result << 16n) | BigInt(Number.parseInt(groups[i] || '0', 16));
  }
  return result;
}

function formatIpv6(addr: bigint): string {
  const groups: string[] = [];
  for (let i = 7; i >= 0; i--) {
    groups.push(((addr >> BigInt(i * 16)) & 0xffffn).toString(16));
  }
  // Compress longest run of zeros (RFC 5952 style)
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
  const base = parseIpv6Prefix(cidr);
  // Randomize lower 48 bits within /48 Cloudflare block while avoiding network address
  const g5 = BigInt(randomInt(0, 65536));
  const g6 = BigInt(randomInt(0, 65536));
  const g7 = BigInt(randomInt(1, 65535));
  const addr = base | (g5 << 32n) | (g6 << 16n) | g7;
  return formatIpv6(addr);
}

function generateRandomIps(cidrs: readonly string[], count: number, family: 4 | 6): string[] {
  const ips = new Set<string>();
  const maxAttempts = count * 5;
  let attempts = 0;
  while (ips.size < count && attempts < maxAttempts) {
    attempts++;
    const cidr = cidrs[randomInt(0, cidrs.length)];
    ips.add(family === 4 ? randomIpv4FromCidr(cidr) : randomIpv6FromCidr(cidr));
  }
  return Array.from(ips);
}

function buildVlessConfig(
  tpl: ParsedTemplate,
  ip: string,
  pingMs: number,
  speedMbps: number,
  includeMetrics: boolean,
): string {
  const formattedIp = ip.includes(':') ? `[${ip}]` : ip;
  let remark = tpl.remark;
  if (includeMetrics) {
    const speedPart = speedMbps > 0 ? ` | ${speedMbps.toFixed(1)}Mbps` : '';
    remark = `${tpl.remark} | ${Math.round(pingMs)}ms${speedPart}`;
  }
  const encodedRemark = encodePlus(remark);
  return `vless://${tpl.uuid}@${formattedIp}:${tpl.port}?${tpl.query}#${encodedRemark}`;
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
      if (responseBuf.includes('HTTP/')) {
        done({ ip, pingMs: Math.round(tlsMs * 10) / 10, family }, socket);
      } else if (responseBuf.length > 256) {
        done(null, socket);
      }
    });

    socket.once('end', () => {
      if (responseBuf.includes('HTTP/')) {
        done({ ip, pingMs: Math.round(tlsMs * 10) / 10, family }, socket);
      } else {
        done(null, socket);
      }
    });

    socket.once('error', () => done(null, socket));
  });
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
    let headerChunks: Buffer[] = [];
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

const app = express();
app.disable('x-powered-by');

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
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
  const count = clampInt(req.query.count, 300, 30, 800);
  const topCount = clampInt(req.query.top, 10, 1, 30);
  const concurrency = clampInt(req.query.concurrency, 40, 10, 60);
  const timeoutMs = clampInt(req.query.timeout, 2200, 1000, 4000);
  const includeMetrics = req.query.metrics !== '0';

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
      const probeV6 = generateRandomIps(CF_IPV6_CIDRS, 8, 6);
      const probeResults = await Promise.all(
        probeV6.map((ip) => testIpLatency(ip, tpl.port, tpl.sni, tpl.host, 1600, abortController.signal)),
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
          ...generateRandomIps(CF_IPV4_CIDRS, v4Count, 4),
          ...generateRandomIps(CF_IPV6_CIDRS, count - v4Count, 6),
        ];
      } else {
        sendSse({
          type: 'status',
          phase: 'detect',
          ipv6Supported: false,
          msg: 'IPv6 روی این شبکه پاسخ نداد؛ تمرکز کامل روی اسکن IPv4...',
        });
        candidates = generateRandomIps(CF_IPV4_CIDRS, count, 4);
      }
    } else if (mode === 'ipv4') {
      candidates = generateRandomIps(CF_IPV4_CIDRS, count, 4);
    } else if (mode === 'ipv6') {
      candidates = generateRandomIps(CF_IPV6_CIDRS, count, 6);
    } else {
      const half = Math.floor(count / 2);
      candidates = [
        ...generateRandomIps(CF_IPV4_CIDRS, half, 4),
        ...generateRandomIps(CF_IPV6_CIDRS, count - half, 6),
      ];
    }

    if (abortController.signal.aborted) return;

    sendSse({
      type: 'status',
      phase: 'stage1',
      ipv6Supported,
      msg: `مرحله ۱ از ۲: تست پینگ و TLS روی ${candidates.length} آیپی...`,
    });

    const alive: LatencyResult[] = [];
    let done = 0;
    let bestPing: number | undefined;

    await runWithConcurrency(
      candidates,
      concurrency,
      abortController.signal,
      (ip) => testIpLatency(ip, tpl.port, tpl.sni, tpl.host, timeoutMs, abortController.signal),
      (result, ip) => {
        done++;
        if (result) {
          alive.push(result);
          if (bestPing === undefined || result.pingMs < bestPing) {
            bestPing = result.pingMs;
          }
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
          });
        }
      },
    );

    if (abortController.signal.aborted) return;

    if (alive.length === 0) {
      sendSse({
        type: 'done',
        msg: 'هیچ آیپی سالمی پیدا نشد. اگر حالت روی IPv6 بوده، حالت خودکار یا IPv4 را امتحان کنید.',
        ipv6Supported,
        totalScanned: candidates.length,
        aliveCount: 0,
        elapsedMs: Math.round(performance.now() - startedAt),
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
      msg: `مرحله ۲ از ۲: تست سرعت دانلود واقعی روی ${speedCandidates.length} آیپی برتر...`,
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
      });

      const mbps = await testIpSpeed(cand.ip, tpl.port, 3200, abortController.signal);
      if (abortController.signal.aborted) return;

      if (mbps > bestSpeed) bestSpeed = mbps;
      const score = mbps * 10.0 - cand.pingMs * 0.15;
      const item: ScoredResult = {
        ip: cand.ip,
        family: cand.family,
        ping: cand.pingMs,
        speed: mbps,
        score: Math.round(score * 10) / 10,
        config: buildVlessConfig(tpl, cand.ip, cand.pingMs, mbps, includeMetrics),
      };
      scored.push(item);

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
        bestPing,
        bestSpeed,
      });
    }

    scored.sort((a, b) => b.score - a.score);
    const best = scored.slice(0, topCount);

    sendSse({
      type: 'done',
      msg: `اسکن تمام شد. ${best.length} کانفیگ برتر آماده کپی و ایمپورت هستند.`,
      ipv6Supported,
      totalScanned: candidates.length,
      aliveCount: alive.length,
      elapsedMs: Math.round(performance.now() - startedAt),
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
