function escapePythonDoubleQuoted(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
}

export function generateLocalPythonScript(templateUrl: string): string {
  const safeTemplate = escapePythonDoubleQuoted(templateUrl.trim());

  return `import asyncio
import html
import ipaddress
import json
import random
import socket
import ssl
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_TEMPLATE = "${safeTemplate}"

CF_IPV4_CIDRS = [
    "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
    "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
    "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
    "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
]

CF_IPV6_CIDRS = [
    "2a06:98c1:3100::/48", "2a06:98c1:3101::/48", "2a06:98c1:3102::/48",
    "2a06:98c1:3103::/48", "2a06:98c1:3104::/48", "2a06:98c1:3105::/48",
    "2606:4700:3030::/48", "2606:4700:3031::/48", "2606:4700:3032::/48",
    "2606:4700:3033::/48", "2606:4700:3034::/48", "2606:4700:3035::/48",
    "2606:4700:3036::/48", "2606:4700:3037::/48", "2606:4700:3038::/48",
]

HTML_PAGE = """<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>اسکنر هوشمند کلودفلر | VLESS</title>
  <style>
    :root {
      --bg: #0b1120;
      --card: #131c31;
      --border: #233252;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --primary: #3b82f6;
      --primary-hover: #2563eb;
      --success: #10b981;
      --danger: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      padding: 16px 16px 64px;
    }
    .container { max-width: 720px; margin: 0 auto; }
    header { text-align: center; margin-bottom: 20px; }
    header h1 { font-size: 1.35rem; color: #fff; margin-bottom: 4px; }
    header p { font-size: 0.85rem; color: var(--muted); }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      margin-bottom: 16px;
    }
    label { display: block; font-size: 0.85rem; color: var(--muted); margin-bottom: 6px; }
    textarea, select {
      width: 100%;
      background: #0b1222;
      color: #fff;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 0.85rem;
      outline: none;
    }
    textarea { direction: ltr; text-align: left; font-family: monospace; resize: vertical; min-height: 78px; }
    textarea:focus, select:focus { border-color: var(--primary); }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 12px; }
    @media (max-width: 520px) { .grid { grid-template-columns: 1fr; } }
    .btn {
      width: 100%;
      border: none;
      border-radius: 12px;
      padding: 13px 16px;
      font-size: 0.95rem;
      font-weight: 700;
      cursor: pointer;
      color: #fff;
      margin-top: 14px;
    }
    .btn-primary { background: var(--primary); }
    .btn-primary:hover { background: var(--primary-hover); }
    .btn-danger { background: var(--danger); }
    .btn-success { background: var(--success); }
    .btn-sm { padding: 7px 12px; font-size: 0.8rem; width: auto; margin-top: 0; border-radius: 8px; }
    .progress-wrap { display: none; }
    .status-text { font-size: 0.88rem; color: #cbd5e1; margin-bottom: 8px; }
    .bar-bg {
      width: 100%;
      height: 10px;
      background: #0b1222;
      border-radius: 999px;
      overflow: hidden;
      border: 1px solid var(--border);
    }
    .bar-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, var(--primary), var(--success));
      transition: width 0.25s ease;
    }
    .stats-row { display: flex; justify-content: space-between; font-size: 0.8rem; color: var(--muted); margin-top: 8px; }
    .results-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
    .config-item { border-bottom: 1px solid var(--border); padding: 12px 0; }
    .config-item:last-child { border-bottom: none; }
    .config-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
    .ip-text { font-family: monospace; font-size: 0.9rem; color: #fff; font-weight: bold; direction: ltr; }
    .meta-text { font-size: 0.8rem; color: var(--muted); font-family: monospace; direction: ltr; }
    .config-link {
      font-family: monospace;
      font-size: 0.75rem;
      color: var(--muted);
      word-break: break-all;
      direction: ltr;
      text-align: left;
      background: #0b1222;
      padding: 8px;
      border-radius: 8px;
    }
    .toast {
      position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
      background: var(--success); color: #fff; padding: 10px 20px; border-radius: 999px;
      font-size: 0.85rem; font-weight: bold; opacity: 0; pointer-events: none; transition: opacity 0.25s;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>اسکنر هوشمند کلودفلر برای اینترنت شما</h1>
      <p>پیدا کردن بهترین آیپی‌ها بر اساس پینگ و سرعت واقعی + ساخت کانفیگ v2rayNG</p>
    </header>
    <div class="card">
      <label for="tpl">قالب لینک VLESS شما:</label>
      <textarea id="tpl">__DEFAULT_TEMPLATE__</textarea>
      <div class="grid">
        <div>
          <label for="mode">نوع آیپی:</label>
          <select id="mode">
            <option value="auto" selected>خودکار (تشخیص IPv4 / IPv6)</option>
            <option value="ipv4">فقط IPv4</option>
            <option value="ipv6">فقط IPv6</option>
            <option value="both">ترکیبی (IPv4 + IPv6)</option>
          </select>
        </div>
        <div>
          <label for="count">حجم اسکن:</label>
          <select id="count">
            <option value="150">سریع (150 آیپی)</option>
            <option value="300" selected>استاندارد (300 آیپی)</option>
            <option value="500">عمیق (500 آیپی)</option>
          </select>
        </div>
        <div>
          <label for="top">تعداد کانفیگ خروجی:</label>
          <select id="top">
            <option value="5">5 کانفیگ برتر</option>
            <option value="10" selected>10 کانفیگ برتر</option>
            <option value="15">15 کانفیگ برتر</option>
          </select>
        </div>
      </div>
      <button id="startBtn" class="btn btn-primary" onclick="toggleScan()">شروع اسکن روی اینترنت من</button>
    </div>
    <div id="progressCard" class="card progress-wrap">
      <div id="statusText" class="status-text">در حال آماده‌سازی...</div>
      <div class="bar-bg"><div id="barFill" class="bar-fill"></div></div>
      <div class="stats-row">
        <span id="statLeft">پیشرفت: 0%</span>
        <span id="statRight">آیپی سالم: 0</span>
      </div>
    </div>
    <div id="resultsCard" class="card" style="display:none;">
      <div class="results-header">
        <h2>کانفیگ‌های آماده برای v2rayNG</h2>
        <button class="btn btn-success btn-sm" onclick="copyAll()">کپی همه کانفیگ‌ها</button>
      </div>
      <div id="resultsList"></div>
    </div>
  </div>
  <div id="toast" class="toast">در کلیپ‌بورد کپی شد!</div>
  <script>
    let evtSource = null;
    let scanning = false;
    let generatedConfigs = [];
    function showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), 2200);
    }
    async function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        try { await navigator.clipboard.writeText(text); showToast('در کلیپ‌بورد کپی شد!'); return; } catch (e) {}
      }
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      try { document.execCommand('copy'); showToast('در کلیپ‌بورد کپی شد!'); } catch (e) { showToast('کپی خودکار انجام نشد'); }
      document.body.removeChild(ta);
    }
    function copyAll() { if (generatedConfigs.length) copyText(generatedConfigs.join('\\n')); }
    function setScanningState(active) {
      scanning = active;
      const btn = document.getElementById('startBtn');
      btn.textContent = active ? 'توقف اسکن' : 'شروع مجدد اسکن';
      btn.className = active ? 'btn btn-danger' : 'btn btn-primary';
    }
    function toggleScan() {
      if (scanning) {
        if (evtSource) evtSource.close();
        setScanningState(false);
        document.getElementById('statusText').textContent = 'اسکن توسط شما متوقف شد.';
        return;
      }
      const tpl = document.getElementById('tpl').value.trim();
      if (!tpl.startsWith('vless://')) { showToast('لینک معتبر vless:// وارد کنید'); return; }
      generatedConfigs = [];
      document.getElementById('resultsCard').style.display = 'none';
      document.getElementById('resultsList').innerHTML = '';
      document.getElementById('progressCard').style.display = 'block';
      document.getElementById('barFill').style.width = '0%';
      setScanningState(true);
      const params = new URLSearchParams({
        template: tpl,
        mode: document.getElementById('mode').value,
        count: document.getElementById('count').value,
        top: document.getElementById('top').value
      });
      evtSource = new EventSource('/api/scan?' + params.toString());
      evtSource.onmessage = function(e) {
        const data = JSON.parse(e.data);
        if (data.type === 'status') {
          document.getElementById('statusText').textContent = data.msg;
        } else if (data.type === 'progress') {
          const pct = Math.round((data.done / data.total) * 100);
          document.getElementById('barFill').style.width = pct + '%';
          document.getElementById('statLeft').textContent = 'مرحله ' + data.stage + '/2: ' + data.done + '/' + data.total + ' (' + pct + '%)';
          if (data.alive !== undefined) document.getElementById('statRight').textContent = 'آیپی سالم: ' + data.alive;
        } else if (data.type === 'done') {
          evtSource.close(); setScanningState(false);
          document.getElementById('barFill').style.width = '100%';
          document.getElementById('statusText').textContent = data.msg;
          if (data.results && data.results.length) renderResults(data.results);
        } else if (data.type === 'error') {
          evtSource.close(); setScanningState(false);
          document.getElementById('statusText').textContent = 'خطا: ' + data.msg;
        }
      };
      evtSource.onerror = function() {
        if (scanning) { evtSource.close(); setScanningState(false); document.getElementById('statusText').textContent = 'ارتباط با سرور محلی قطع شد.'; }
      };
    }
    function renderResults(results) {
      const list = document.getElementById('resultsList');
      list.innerHTML = '';
      generatedConfigs = results.map(r => r.config);
      results.forEach((item, idx) => {
        const div = document.createElement('div');
        div.className = 'config-item';
        const speedLabel = item.speed > 0 ? item.speed.toFixed(1) + ' Mbps' : 'ping-only';
        const top = document.createElement('div');
        top.className = 'config-top';
        const ipSpan = document.createElement('span');
        ipSpan.className = 'ip-text';
        ipSpan.textContent = '#' + (idx + 1) + '  ' + item.ip;
        const right = document.createElement('div');
        right.style.display = 'flex'; right.style.gap = '10px'; right.style.alignItems = 'center';
        const meta = document.createElement('span');
        meta.className = 'meta-text';
        meta.textContent = Math.round(item.ping) + ' ms · ' + speedLabel;
        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn btn-primary btn-sm';
        copyBtn.textContent = 'کپی';
        copyBtn.onclick = () => copyText(item.config);
        right.appendChild(meta); right.appendChild(copyBtn);
        top.appendChild(ipSpan); top.appendChild(right);
        const link = document.createElement('div');
        link.className = 'config-link';
        link.textContent = item.config;
        div.appendChild(top); div.appendChild(link);
        list.appendChild(div);
      });
      document.getElementById('resultsCard').style.display = 'block';
    }
  </script>
</body>
</html>
"""


def make_ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


def parse_vless_template(url: str) -> dict:
    parsed = urllib.parse.urlparse(url.strip())
    if parsed.scheme != "vless":
        raise ValueError("فرمت لینک باید با vless:// شروع شود.")
    qs = urllib.parse.parse_qs(parsed.query)
    sni = qs.get("sni", [None])[0]
    host = qs.get("host", [None])[0] or sni
    if not sni:
        sni = host
    if not sni:
        raise ValueError("فیلد sni یا host در لینک قالب یافت نشد.")
    return {
        "uuid": parsed.username or "",
        "port": parsed.port or 443,
        "query": parsed.query,
        "remark": urllib.parse.unquote_plus(parsed.fragment or "CF-Config"),
        "sni": sni,
        "host": host,
    }


def generate_random_ips(cidrs: list[str], count: int) -> list[str]:
    networks = [ipaddress.ip_network(c) for c in cidrs]
    ips = set()
    while len(ips) < count:
        net = random.choice(networks)
        offset = random.randint(1, net.num_addresses - 2)
        ips.add(str(net.network_address + offset))
    return list(ips)


def build_vless_config(tpl: dict, ip: str, ping_ms: float, speed_mbps: float) -> str:
    formatted_ip = f"[{ip}]" if ":" in ip else ip
    speed_part = f" | {speed_mbps:.1f}Mbps" if speed_mbps > 0 else ""
    new_remark = f"{tpl['remark']} | {int(ping_ms)}ms{speed_part}"
    encoded_remark = urllib.parse.quote_plus(new_remark)
    return f"vless://{tpl['uuid']}@{formatted_ip}:{tpl['port']}?{tpl['query']}#{encoded_remark}"


async def test_ip_latency(sem, ssl_ctx, ip: str, port: int, sni: str, host: str, timeout: float = 2.3):
    async with sem:
        writer = None
        try:
            start = time.perf_counter()
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(ip, port, ssl=ssl_ctx, server_hostname=sni),
                timeout=timeout,
            )
            tls_ms = (time.perf_counter() - start) * 1000
            req = (
                f"HEAD / HTTP/1.1\\r\\n"
                f"Host: {host}\\r\\n"
                f"Connection: close\\r\\n"
                f"User-Agent: Mozilla/5.0\\r\\n\\r\\n"
            )
            writer.write(req.encode())
            await writer.drain()
            data = await asyncio.wait_for(reader.read(128), timeout=timeout)
            if b"HTTP/" in data:
                return (ip, tls_ms)
        except Exception:
            pass
        finally:
            if writer is not None:
                writer.close()
                try:
                    await writer.wait_closed()
                except Exception:
                    pass
    return None


async def test_ip_speed(ssl_ctx, ip: str, port: int, timeout: float = 3.5) -> float:
    writer = None
    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(ip, port, ssl=ssl_ctx, server_hostname="speed.cloudflare.com"),
            timeout=2.8,
        )
        req = (
            "GET /__down?bytes=2000000 HTTP/1.1\\r\\n"
            "Host: speed.cloudflare.com\\r\\n"
            "Connection: close\\r\\n\\r\\n"
        )
        writer.write(req.encode())
        await writer.drain()

        header_data = b""
        while b"\\r\\n\\r\\n" not in header_data:
            chunk = await asyncio.wait_for(reader.read(1024), timeout=2.8)
            if not chunk:
                break
            header_data += chunk

        if b"200 OK" not in header_data:
            return 0.0

        body_start = time.perf_counter()
        downloaded = len(header_data.split(b"\\r\\n\\r\\n", 1)[1])

        while True:
            try:
                chunk = await asyncio.wait_for(reader.read(32768), timeout=1.8)
                if not chunk:
                    break
                downloaded += len(chunk)
                if time.perf_counter() - body_start >= timeout:
                    break
            except asyncio.TimeoutError:
                break

        duration = time.perf_counter() - body_start
        if duration > 0 and downloaded > 10000:
            return (downloaded * 8) / (duration * 1_000_000)
    except Exception:
        pass
    finally:
        if writer is not None:
            writer.close()
            try:
                await writer.wait_closed()
            except Exception:
                pass
    return 0.0


async def run_scan_pipeline(tpl: dict, mode: str, count: int, top_count: int, send_sse):
    sem = asyncio.Semaphore(45)
    ssl_ctx = make_ssl_context()

    if mode == "auto":
        if not send_sse({"type": "status", "msg": "در حال تشخیص پشتیبانی اینترنت شما از IPv6..."}):
            return
        probe_v6 = generate_random_ips(CF_IPV6_CIDRS, 8)
        probe_res = await asyncio.gather(
            *[test_ip_latency(sem, ssl_ctx, ip, tpl["port"], tpl["sni"], tpl["host"], 1.6) for ip in probe_v6]
        )
        ipv6_ok = any(r is not None for r in probe_res)
        if ipv6_ok:
            if not send_sse({"type": "status", "msg": "اینترنت شما IPv6 فعال دارد! اسکن ترکیبی IPv4 و IPv6 آغاز شد..."}):
                return
            v4_n = int(count * 0.6)
            candidates = generate_random_ips(CF_IPV4_CIDRS, v4_n) + generate_random_ips(CF_IPV6_CIDRS, count - v4_n)
        else:
            if not send_sse({"type": "status", "msg": "IPv6 روی این اینترنت پاسخ نداد؛ تمرکز کامل روی اسکن IPv4..."}):
                return
            candidates = generate_random_ips(CF_IPV4_CIDRS, count)
    elif mode == "ipv4":
        candidates = generate_random_ips(CF_IPV4_CIDRS, count)
    elif mode == "ipv6":
        candidates = generate_random_ips(CF_IPV6_CIDRS, count)
    else:
        half = count // 2
        candidates = generate_random_ips(CF_IPV4_CIDRS, half) + generate_random_ips(CF_IPV6_CIDRS, count - half)

    if not send_sse({"type": "status", "msg": f"مرحله 1 از 2: تست پینگ و TLS روی {len(candidates)} آیپی..."}):
        return

    tasks = [
        asyncio.create_task(test_ip_latency(sem, ssl_ctx, ip, tpl["port"], tpl["sni"], tpl["host"]))
        for ip in candidates
    ]

    alive = []
    done = 0
    for coro in asyncio.as_completed(tasks):
        res = await coro
        done += 1
        if res is not None:
            alive.append(res)
        if done % 10 == 0 or done == len(candidates):
            if not send_sse({"type": "progress", "stage": 1, "done": done, "total": len(candidates), "alive": len(alive)}):
                for t in tasks:
                    t.cancel()
                return

    if not alive:
        send_sse({"type": "done", "msg": "هیچ آیپی سالمی پیدا نشد! اگر حالت IPv6 بود، حالت خودکار یا IPv4 را انتخاب کنید.", "results": []})
        return

    alive.sort(key=lambda x: x[1])
    speed_candidates = alive[: min(len(alive), max(top_count * 2, 12))]

    if not send_sse({"type": "status", "msg": f"مرحله 2 از 2: تست سرعت دانلود روی {len(speed_candidates)} آیپی برتر..."}):
        return

    scored = []
    for idx, (ip, ping_ms) in enumerate(speed_candidates, 1):
        if not send_sse({"type": "progress", "stage": 2, "done": idx - 1, "total": len(speed_candidates), "alive": len(alive)}):
            return
        mbps = await test_ip_speed(ssl_ctx, ip, tpl["port"])
        score = (mbps * 10.0) - (ping_ms * 0.15)
        scored.append((score, ip, ping_ms, mbps))
        if not send_sse({"type": "progress", "stage": 2, "done": idx, "total": len(speed_candidates), "alive": len(alive)}):
            return

    scored.sort(key=lambda x: x[0], reverse=True)
    best = scored[:top_count]

    results = [
        {
            "ip": ip,
            "ping": ping_ms,
            "speed": mbps,
            "config": build_vless_config(tpl, ip, ping_ms, mbps),
        }
        for _, ip, ping_ms, mbps in best
    ]

    send_sse({"type": "done", "msg": f"اسکن تمام شد! {len(results)} کانفیگ برتر آماده کپی هستند.", "results": results})


class WebAppHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)

        if parsed.path == "/":
            page = HTML_PAGE.replace("__DEFAULT_TEMPLATE__", html.escape(DEFAULT_TEMPLATE))
            body = page.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if parsed.path == "/api/scan":
            self.close_connection = True
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "close")
            self.end_headers()

            client_alive = True

            def send_sse(payload: dict) -> bool:
                nonlocal client_alive
                if not client_alive:
                    return False
                try:
                    chunk = f"data: {json.dumps(payload, ensure_ascii=False)}\\n\\n".encode("utf-8")
                    self.wfile.write(chunk)
                    self.wfile.flush()
                    return True
                except (BrokenPipeError, ConnectionResetError, OSError):
                    client_alive = False
                    return False

            qs = urllib.parse.parse_qs(parsed.query)
            template_url = qs.get("template", [DEFAULT_TEMPLATE])[0]
            mode = qs.get("mode", ["auto"])[0]
            try:
                count = max(30, min(800, int(qs.get("count", ["300"])[0])))
                top_count = max(1, min(30, int(qs.get("top", ["10"])[0])))
            except ValueError:
                count, top_count = 300, 10

            try:
                tpl = parse_vless_template(template_url)
            except Exception as e:
                send_sse({"type": "error", "msg": str(e)})
                return

            try:
                asyncio.run(run_scan_pipeline(tpl, mode, count, top_count, send_sse))
            except Exception as e:
                send_sse({"type": "error", "msg": str(e)})
            return

        self.send_response(404)
        self.end_headers()


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


if __name__ == "__main__":
    PORT = 8080
    server = ReusableThreadingHTTPServer(("0.0.0.0", PORT), WebAppHandler)
    lan_ip = get_lan_ip()
    print("=" * 56)
    print("  وب‌اپلیکیشن اسکنر کلودفلر با موفقیت اجرا شد!")
    print(f"  باز کردن در مرورگر همین دستگاه:  http://127.0.0.1:{PORT}")
    if lan_ip != "127.0.0.1":
        print(f"  باز کردن از مرورگر گوشی (در یک شبکه):  http://{lan_ip}:{PORT}")
    print("  برای خروج Ctrl+C بزنید.")
    print("=" * 56)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\\nسرور متوقف شد.")
        server.server_close()
`;
}
