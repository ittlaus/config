import JSZip from 'jszip';
import { ANDROID_V220_OVERRIDES } from './androidGenerated';

function escapeKotlinString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildScannerAssetHtml(templateUrl: string): string {
  const safeTpl = escapeHtml(templateUrl.trim());
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>اسکنر کلودفلر v2.1</title>
  <style>
    :root {
      --bg: #0b1120;
      --card: #131c31;
      --card-inner: #0b1222;
      --border: #233252;
      --border-soft: #1e2b45;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --primary: #3b82f6;
      --primary-hover: #2563eb;
      --success: #10b981;
      --danger: #ef4444;
      --warn: #f59e0b;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      padding: 14px 14px 48px;
    }
    .wrap { max-width: 680px; margin: 0 auto; }
    header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
      margin-bottom: 14px;
    }
    h1 { font-size: 1.18rem; color: #fff; font-weight: 700; }
    .ver { font-family: monospace; font-size: 0.72rem; color: #34d399; direction: ltr; }
    .sub { font-size: 0.78rem; color: var(--muted); margin-top: 2px; }
    .net-line { font-size: 0.76rem; color: #60a5fa; margin-top: 4px; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px;
      margin-bottom: 12px;
    }
    label { display: block; font-size: 0.76rem; color: var(--muted); margin-bottom: 5px; }
    textarea, select {
      width: 100%;
      background: var(--card-inner);
      color: #fff;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 11px;
      font-size: 0.82rem;
      outline: none;
    }
    textarea {
      direction: ltr;
      text-align: left;
      font-family: monospace;
      min-height: 76px;
      resize: vertical;
      line-height: 1.45;
    }
    textarea:focus, select:focus { border-color: var(--primary); }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 10px; }
    @media (max-width: 440px) { .grid-3 { grid-template-columns: 1fr 1fr; } }
    .preset-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-top: 10px;
      background: var(--card-inner);
      border: 1px solid var(--border-soft);
      border-radius: 10px;
      padding: 4px;
    }
    .preset-btn {
      border: none;
      background: transparent;
      color: var(--muted);
      font-size: 0.76rem;
      font-weight: 600;
      padding: 8px 6px;
      border-radius: 7px;
      cursor: pointer;
    }
    .preset-btn.active { background: var(--primary); color: #fff; }
    .adv-toggle {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 10px;
      background: transparent;
      border: 1px solid var(--border-soft);
      color: #cbd5e1;
      border-radius: 10px;
      padding: 9px 12px;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
    }
    .adv-panel {
      display: none;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid var(--border-soft);
    }
    .adv-panel.open { display: block; }
    .check-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 10px;
      font-size: 0.78rem;
      color: #cbd5e1;
      cursor: pointer;
    }
    .check-row input { width: 16px; height: 16px; accent-color: var(--primary); }
    .btn {
      width: 100%;
      border: none;
      border-radius: 12px;
      min-height: 46px;
      padding: 11px 14px;
      font-size: 0.9rem;
      font-weight: 700;
      color: #fff;
      cursor: pointer;
      margin-top: 12px;
    }
    .btn-primary { background: var(--primary); }
    .btn-danger { background: var(--danger); }
    .btn-success { background: var(--success); color: #052e16; }
    .btn-outline { background: transparent; border: 1px solid var(--border); color: #e2e8f0; }
    .btn-sm {
      width: auto;
      min-height: 34px;
      margin-top: 0;
      padding: 5px 10px;
      font-size: 0.74rem;
      border-radius: 8px;
      white-space: nowrap;
    }
    .bar-bg { width: 100%; height: 7px; background: var(--card-inner); border-radius: 999px; overflow: hidden; margin-top: 10px; }
    .bar-fill { height: 100%; width: 100%; background: var(--primary); transform-origin: left center; transform: scaleX(0); transition: transform 0.2s ease; }
    .bar-fill.done { background: var(--success); }
    .bar-fill.err { background: var(--danger); }
    .stats {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 6px;
      margin-top: 12px;
      border-top: 1px solid var(--border-soft);
      padding-top: 10px;
      font-size: 0.7rem;
      text-align: center;
    }
    @media (max-width: 460px) { .stats { grid-template-columns: repeat(3, 1fr); } }
    .stats span { display: block; color: var(--muted); }
    .stats strong { font-family: monospace; color: #fff; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
    .res-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .res-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .filter-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      border-top: 1px solid var(--border-soft);
      padding: 10px 0 6px;
    }
    .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
    .tab {
      border: 1px solid var(--border-soft);
      background: transparent;
      color: var(--muted);
      font-size: 0.72rem;
      font-weight: 600;
      padding: 5px 9px;
      border-radius: 7px;
      cursor: pointer;
    }
    .tab.active { border-color: var(--primary); color: #fff; background: rgba(59,130,246,0.16); }
    .item { border-top: 1px solid var(--border-soft); padding: 11px 0; }
    .item-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .item-left { display: flex; align-items: flex-start; gap: 8px; min-width: 0; flex: 1; }
    .item-check { width: 16px; height: 16px; margin-top: 3px; accent-color: var(--primary); flex-shrink: 0; }
    .ip-line { font-family: monospace; font-size: 0.86rem; font-weight: 700; color: #fff; direction: ltr; text-align: left; font-variant-numeric: tabular-nums; }
    .meta { font-family: monospace; font-size: 0.72rem; color: var(--muted); direction: ltr; text-align: left; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .meta .good { color: #34d399; }
    .meta .warn { color: #fbbf24; }
    .meta .bad { color: #f87171; }
    .row-btns { display: flex; gap: 5px; flex-wrap: wrap; justify-content: flex-end; }
    .link {
      font-family: monospace;
      font-size: 0.68rem;
      color: var(--muted);
      word-break: break-all;
      direction: ltr;
      text-align: left;
      background: var(--card-inner);
      padding: 7px 8px;
      border-radius: 8px;
      margin-top: 7px;
    }
    .empty { font-size: 0.8rem; color: var(--muted); text-align: center; padding: 14px 0; }
    .toast {
      position: fixed;
      bottom: 18px;
      left: 50%;
      transform: translateX(-50%);
      background: #0b1222;
      border: 1px solid rgba(16,185,129,0.5);
      color: #34d399;
      padding: 10px 16px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s;
      z-index: 99;
      white-space: nowrap;
      max-width: 92vw;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>اسکنر مستقیم کلودفلر</h1>
        <p class="sub">تست واقعی TLS + SNI، پایداری (Jitter/Loss) و سرعت دانلود روی سیم‌کارت</p>
        <p id="netInfo" class="net-line"></p>
      </div>
      <span class="ver">v2.1.0</span>
    </header>

    <section class="card">
      <label for="tpl">قالب لینک VLESS:</label>
      <textarea id="tpl">${safeTpl}</textarea>

      <div class="grid-2" style="margin-bottom:4px;">
        <div>
          <label for="country">کشور / منطقه آیپی:</label>
          <select id="country">
            <option value="ALL" selected>🌍 همه کشورها (Anycast)</option>
            <option value="US">🇺🇸 آمریکا (ARIN)</option>
            <option value="GB">🇬🇧 بریتانیا (LHR/MAN)</option>
            <option value="NL">🇳🇱 هلند (AMS)</option>
            <option value="ZA">🇿🇦 آفریقای جنوبی (JNB/CPT)</option>
          </select>
        </div>
        <div>
          <label for="mode">نوع آیپی:</label>
          <select id="mode">
            <option value="auto" selected>خودکار</option>
            <option value="ipv4">فقط IPv4</option>
            <option value="ipv6">فقط IPv6</option>
            <option value="both">ترکیبی</option>
          </select>
        </div>
      </div>

      <div class="grid-3">
        <div>
          <label for="count">حجم اسکن:</label>
          <select id="count">
            <option value="150">سریع (150)</option>
            <option value="300" selected>استاندارد (300)</option>
            <option value="500">عمیق (500)</option>
            <option value="800">حداکثر (800)</option>
          </select>
        </div>
        <div>
          <label for="top">خروجی:</label>
          <select id="top">
            <option value="5">5 کانفیگ</option>
            <option value="10" selected>10 کانفیگ</option>
            <option value="15">15 کانفیگ</option>
            <option value="25">25 کانفیگ</option>
          </select>
        </div>
        <div>
          <label for="timeout">مهلت (ms):</label>
          <select id="timeout">
            <option value="1600">1600ms</option>
            <option value="2200" selected>2200ms</option>
            <option value="3200">3200ms</option>
          </select>
        </div>
      </div>

      <div class="preset-row" role="group" aria-label="اولویت امتیازدهی">
        <button type="button" class="preset-btn active" data-preset="balanced" onclick="setPreset('balanced')">متعادل</button>
        <button type="button" class="preset-btn" data-preset="ping" onclick="setPreset('ping')">پینگ و پایداری</button>
        <button type="button" class="preset-btn" data-preset="speed" onclick="setPreset('speed')">حداکثر سرعت</button>
      </div>

      <button type="button" class="adv-toggle" onclick="toggleAdv()">
        <span>تنظیمات پیشرفته (پورت، Fingerprint، پایداری)</span>
        <span id="advArrow">▾</span>
      </button>
      <div id="advPanel" class="adv-panel">
        <div class="grid-2">
          <div>
            <label for="portOverride">پورت TLS:</label>
            <select id="portOverride">
              <option value="0" selected>پیش‌فرض قالب</option>
              <option value="443">443</option>
              <option value="2053">2053</option>
              <option value="2083">2083</option>
              <option value="2087">2087</option>
              <option value="2096">2096</option>
              <option value="8443">8443</option>
            </select>
          </div>
          <div>
            <label for="fpOverride">Fingerprint (uTLS):</label>
            <select id="fpOverride">
              <option value="" selected>پیش‌فرض قالب</option>
              <option value="chrome">chrome</option>
              <option value="firefox">firefox</option>
              <option value="safari">safari</option>
              <option value="ios">ios</option>
              <option value="android">android</option>
              <option value="edge">edge</option>
              <option value="randomized">randomized</option>
            </select>
          </div>
        </div>
        <div>
          <label for="remarkFormat">فرمت نام‌گذاری (Remark):</label>
          <select id="remarkFormat">
            <option value="detailed" selected>کامل (پینگ + جیتر + سرعت)</option>
            <option value="compact">خلاصه (IP · ms · Mbps)</option>
            <option value="plain">فقط نام قالب</option>
          </select>
        </div>
        <label class="check-row">
          <input type="checkbox" id="stabilityCheck" checked />
          <span>سنجش دقیق Jitter و Packet Loss (۲ تست اضافه روی کاندیداهای برتر)</span>
        </label>
      </div>

      <button type="button" class="adv-toggle" onclick="toggleSniPanel()">
        <span>موتور یافتن SNI و Host رایگان (تست زنده روی سیم‌کارت)</span>
        <span id="sniArrow">▾</span>
      </button>
      <div id="sniPanel" class="adv-panel">
        <label for="sniCustom">دامنه‌های دلخواه (اختیاری - جداشده با خط جدید یا کاما):</label>
        <textarea id="sniCustom" style="min-height:54px;" placeholder="example.com"></textarea>
        <button id="sniBtn" type="button" class="btn btn-outline" style="margin-top:8px;" onclick="toggleSniScan()">جست‌وجوی SNI و Host سالم</button>
        <p id="sniStatus" style="font-size:0.75rem;color:#94a3b8;margin-top:8px;"></p>
        <div id="sniList" style="margin-top:6px;"></div>
      </div>

      <button id="scanBtn" class="btn btn-primary" onclick="toggleScan()">شروع اسکن روی شبکه من</button>
    </section>

    <section id="progCard" class="card" style="display:none;">
      <p id="statusMsg" style="font-size:0.84rem;color:#fff;">در حال آماده‌سازی...</p>
      <div class="bar-bg" dir="ltr"><div id="barFill" class="bar-fill"></div></div>
      <div class="stats">
        <div><span>مرحله</span><strong id="stStage">—</strong></div>
        <div><span>پیشرفت</span><strong id="stDone" dir="ltr">0/0</strong></div>
        <div><span>سالم</span><strong id="stAlive" style="color:#34d399;">0</strong></div>
        <div><span>بهترین پینگ</span><strong id="stPing" dir="ltr">—</strong></div>
        <div><span>بهترین سرعت</span><strong id="stSpeed" dir="ltr" style="color:#60a5fa;">—</strong></div>
      </div>
    </section>

    <section id="resCard" class="card" style="display:none;">
      <div class="res-head">
        <strong id="resTitle" style="font-size:0.92rem;">کانفیگ‌های آماده v2rayNG</strong>
        <div class="res-actions">
          <button class="btn btn-success btn-sm" onclick="copySelected()">کپی</button>
          <button class="btn btn-outline btn-sm" onclick="copyBase64()">Base64</button>
          <button class="btn btn-outline btn-sm" onclick="shareSelected()">اشتراک‌گذاری</button>
          <button class="btn btn-outline btn-sm" onclick="openV2ray()">v2rayNG</button>
        </div>
      </div>

      <div class="filter-row">
        <div class="tabs">
          <button type="button" class="tab active" data-filter="all" onclick="setFilter('all')">همه</button>
          <button type="button" class="tab" data-filter="4" onclick="setFilter('4')">IPv4</button>
          <button type="button" class="tab" data-filter="6" onclick="setFilter('6')">IPv6</button>
          <button type="button" class="tab" data-filter="pinned" onclick="setFilter('pinned')">نشان‌شده</button>
        </div>
        <button type="button" class="tab" onclick="toggleSelectAll()" id="selAllBtn">انتخاب همه</button>
      </div>

      <div id="resList"></div>
    </section>
  </div>
  <div id="toast" class="toast"></div>

  <script>
    const STORAGE_KEY = 'cf_scanner_apk_state_v2';
    const DEFAULT_TPL = document.getElementById('tpl').value;
    let scanning = false;
    let preset = 'balanced';
    let filterMode = 'all';
    let results = [];
    let pinnedIps = [];
    let selectedIps = new Set();
    let probingIp = null;
    let toastTimer = null;

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2300);
    }

    function encodeBase64Utf8(str) {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
      }
      return btoa(bin);
    }

    function saveState() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          template: document.getElementById('tpl').value.trim() || DEFAULT_TPL,
          country: document.getElementById('country').value,
          mode: document.getElementById('mode').value,
          count: document.getElementById('count').value,
          top: document.getElementById('top').value,
          preset: preset,
          portOverride: document.getElementById('portOverride').value,
          fpOverride: document.getElementById('fpOverride').value,
          remarkFormat: document.getElementById('remarkFormat').value,
          timeout: document.getElementById('timeout').value,
          stabilityCheck: document.getElementById('stabilityCheck').checked,
          pinnedIps: pinnedIps,
          results: results.slice(0, 30)
        }));
      } catch (e) {}
    }

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const s = JSON.parse(raw);
        if (s.template) document.getElementById('tpl').value = s.template;
        if (s.country) document.getElementById('country').value = s.country;
        if (s.mode) document.getElementById('mode').value = s.mode;
        if (s.count) document.getElementById('count').value = s.count;
        if (s.top) document.getElementById('top').value = s.top;
        if (s.portOverride !== undefined) document.getElementById('portOverride').value = s.portOverride;
        if (s.fpOverride !== undefined) document.getElementById('fpOverride').value = s.fpOverride;
        if (s.remarkFormat) document.getElementById('remarkFormat').value = s.remarkFormat;
        if (s.timeout) document.getElementById('timeout').value = s.timeout;
        if (typeof s.stabilityCheck === 'boolean') document.getElementById('stabilityCheck').checked = s.stabilityCheck;
        if (s.preset) setPreset(s.preset, true);
        if (Array.isArray(s.pinnedIps)) pinnedIps = s.pinnedIps;
        if (Array.isArray(s.results) && s.results.length) {
          results = s.results;
          renderList();
        }
      } catch (e) {}
    }

    function setPreset(p, skipSave) {
      preset = p;
      document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.preset === p);
      });
      if (!skipSave) saveState();
    }

    function setFilter(f) {
      filterMode = f;
      document.querySelectorAll('.tab[data-filter]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === f);
      });
      renderList();
    }

    function toggleAdv() {
      const panel = document.getElementById('advPanel');
      const open = panel.classList.toggle('open');
      document.getElementById('advArrow').textContent = open ? '▴' : '▾';
    }

    let sniScanning = false;
    let sniResults = [];

    function toggleSniPanel() {
      const panel = document.getElementById('sniPanel');
      const open = panel.classList.toggle('open');
      document.getElementById('sniArrow').textContent = open ? '▴' : '▾';
    }

    function applySniToTpl(host) {
      try {
        const u = new URL(document.getElementById('tpl').value.trim());
        u.searchParams.set('sni', host);
        u.searchParams.set('host', host);
        document.getElementById('tpl').value = u.toString();
        saveState();
        showToast('SNI و Host روی ' + host + ' تنظیم شد');
      } catch (e) {
        showToast('ابتدا قالب معتبر vless:// وارد کنید');
      }
    }

    function toggleSniScan() {
      if (sniScanning) {
        if (window.AndroidScanner && window.AndroidScanner.stopScan) window.AndroidScanner.stopScan();
        sniScanning = false;
        document.getElementById('sniBtn').textContent = 'جست‌وجوی SNI و Host سالم';
        document.getElementById('sniStatus').textContent = 'متوقف شد.';
        return;
      }
      if (!window.AndroidScanner || !window.AndroidScanner.startSniScan) {
        showToast('موتور بومی اندروید در دسترس نیست');
        return;
      }
      sniResults = [];
      document.getElementById('sniList').innerHTML = '';
      document.getElementById('sniStatus').textContent = 'در حال تست زنده دامنه‌های رایگان SNI...';
      document.getElementById('sniBtn').textContent = 'توقف جست‌وجوی SNI';
      sniScanning = true;
      window.AndroidScanner.startSniScan(JSON.stringify({
        country: document.getElementById('country').value,
        portOverride: Number(document.getElementById('portOverride').value) || 0,
        custom: document.getElementById('sniCustom').value.trim()
      }));
    }

    function renderSniList() {
      const box = document.getElementById('sniList');
      box.innerHTML = '';
      sniResults.slice(0, 20).forEach(item => {
        const row = document.createElement('div');
        row.className = 'item';
        row.style.padding = '8px 0';
        const top = document.createElement('div');
        top.className = 'item-top';
        const info = document.createElement('div');
        info.style.minWidth = '0';
        const h = document.createElement('div');
        h.className = 'ip-line';
        h.style.fontSize = '0.8rem';
        h.textContent = item.host;
        const m = document.createElement('div');
        m.className = 'meta';
        m.textContent = Math.round(item.ping) + 'ms' + (item.colo ? ' · ' + item.colo : '') + (item.status ? ' · HTTP ' + item.status : '');
        info.appendChild(h);
        info.appendChild(m);
        const btn = document.createElement('button');
        btn.className = 'btn btn-primary btn-sm';
        btn.textContent = 'اعمال';
        btn.onclick = () => applySniToTpl(item.host);
        top.appendChild(info);
        top.appendChild(btn);
        row.appendChild(top);
        box.appendChild(row);
      });
    }

    function getVisibleResults() {
      if (filterMode === '4') return results.filter(r => r.family === 4);
      if (filterMode === '6') return results.filter(r => r.family === 6);
      if (filterMode === 'pinned') return results.filter(r => pinnedIps.includes(r.ip));
      return results;
    }

    function getExportItems() {
      const visible = getVisibleResults();
      if (selectedIps.size > 0) {
        const sel = visible.filter(r => selectedIps.has(r.ip));
        if (sel.length) return sel;
      }
      return visible;
    }

    function toggleSelectAll() {
      const visible = getVisibleResults();
      const allSelected = visible.length > 0 && visible.every(r => selectedIps.has(r.ip));
      if (allSelected) {
        visible.forEach(r => selectedIps.delete(r.ip));
      } else {
        visible.forEach(r => selectedIps.add(r.ip));
      }
      renderList();
    }

    function togglePin(ip) {
      if (pinnedIps.includes(ip)) {
        pinnedIps = pinnedIps.filter(x => x !== ip);
        showToast('از نشان‌شده‌ها حذف شد');
      } else {
        pinnedIps.push(ip);
        showToast('به نشان‌شده‌ها اضافه شد');
      }
      saveState();
      renderList();
    }

    function copyText(text, msg) {
      if (window.AndroidScanner && window.AndroidScanner.copyText) {
        window.AndroidScanner.copyText(text);
        showToast(msg || 'در کلیپ‌بورد کپی شد');
        return;
      }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => showToast(msg || 'در کلیپ‌بورد کپی شد'));
      }
    }

    function copySelected() {
      const items = getExportItems();
      if (!items.length) return showToast('موردی برای کپی وجود ندارد');
      copyText(items.map(r => r.config).join('\\n'), items.length + ' کانفیگ کپی شد');
    }

    function copyBase64() {
      const items = getExportItems();
      if (!items.length) return showToast('موردی برای خروجی وجود ندارد');
      const b64 = encodeBase64Utf8(items.map(r => r.config).join('\\n'));
      copyText(b64, 'اشتراک Base64 (' + items.length + ' کانفیگ) کپی شد');
    }

    function shareSelected() {
      const items = getExportItems();
      if (!items.length) return showToast('موردی برای اشتراک‌گذاری وجود ندارد');
      const text = items.map(r => r.config).join('\\n');
      if (window.AndroidScanner && window.AndroidScanner.shareText) {
        const ok = window.AndroidScanner.shareText(text);
        if (!ok) copyText(text, items.length + ' کانفیگ کپی شد');
      } else {
        copyText(text, items.length + ' کانفیگ کپی شد');
      }
    }

    function retestIp(ip) {
      if (probingIp || !window.AndroidScanner || !window.AndroidScanner.probeIp) return;
      probingIp = ip;
      renderList();
      const params = JSON.stringify({
        ip: ip,
        template: document.getElementById('tpl').value.trim(),
        portOverride: Number(document.getElementById('portOverride').value) || 0,
        fpOverride: document.getElementById('fpOverride').value,
        remarkFormat: document.getElementById('remarkFormat').value,
        preset: preset,
        timeout: Number(document.getElementById('timeout').value) || 2200,
        stabilityCheck: document.getElementById('stabilityCheck').checked
      });
      window.AndroidScanner.probeIp(params);
    }

    function openV2ray() {
      if (window.AndroidScanner && window.AndroidScanner.openV2rayNG) {
        const ok = window.AndroidScanner.openV2rayNG();
        if (!ok) showToast('برنامه v2rayNG روی دستگاه پیدا نشد');
      }
    }

    function refreshNetInfo() {
      try {
        if (window.AndroidScanner && window.AndroidScanner.getNetworkInfo) {
          const info = JSON.parse(window.AndroidScanner.getNetworkInfo());
          document.getElementById('netInfo').textContent = 'شبکه فعال: ' + info.label;
        }
      } catch (e) {}
    }

    function setScanning(active) {
      scanning = active;
      const btn = document.getElementById('scanBtn');
      btn.textContent = active ? 'توقف اسکن' : 'شروع اسکن روی شبکه من';
      btn.className = active ? 'btn btn-danger' : 'btn btn-primary';
    }

    function toggleScan() {
      if (scanning) {
        if (window.AndroidScanner) window.AndroidScanner.stopScan();
        setScanning(false);
        document.getElementById('statusMsg').textContent = 'اسکن متوقف شد.';
        return;
      }
      const tpl = document.getElementById('tpl').value.trim();
      if (!tpl.startsWith('vless://')) {
        showToast('لینک معتبر vless:// وارد کنید');
        return;
      }
      saveState();
      results = [];
      selectedIps.clear();
      document.getElementById('resList').innerHTML = '';
      document.getElementById('resCard').style.display = 'none';
      document.getElementById('progCard').style.display = 'block';
      const bar = document.getElementById('barFill');
      bar.className = 'bar-fill';
      bar.style.transform = 'scaleX(0)';
      document.getElementById('stStage').textContent = 'تشخیص';
      document.getElementById('stDone').textContent = '0/0';
      document.getElementById('stAlive').textContent = '0';
      document.getElementById('stPing').textContent = '—';
      document.getElementById('stSpeed').textContent = '—';
      refreshNetInfo();
      setScanning(true);

      const params = JSON.stringify({
        template: tpl,
        country: document.getElementById('country').value,
        mode: document.getElementById('mode').value,
        count: Number(document.getElementById('count').value),
        top: Number(document.getElementById('top').value),
        concurrency: 40,
        timeout: Number(document.getElementById('timeout').value) || 2200,
        includeMetrics: document.getElementById('remarkFormat').value !== 'plain',
        remarkFormat: document.getElementById('remarkFormat').value,
        preset: preset,
        portOverride: Number(document.getElementById('portOverride').value) || 0,
        fpOverride: document.getElementById('fpOverride').value,
        stabilityCheck: document.getElementById('stabilityCheck').checked
      });
      if (window.AndroidScanner) {
        window.AndroidScanner.startScan(params);
      } else {
        setScanning(false);
        document.getElementById('statusMsg').textContent = 'موتور بومی اندروید در دسترس نیست.';
      }
    }

    function renderList() {
      const list = document.getElementById('resList');
      list.innerHTML = '';
      const visible = getVisibleResults();
      const title = document.getElementById('resTitle');
      title.textContent = selectedIps.size > 0
        ? selectedIps.size + ' انتخاب‌شده از ' + results.length + ' کانفیگ'
        : 'کانفیگ‌های آماده v2rayNG (' + results.length + ')';

      const selAllBtn = document.getElementById('selAllBtn');
      const allSel = visible.length > 0 && visible.every(r => selectedIps.has(r.ip));
      selAllBtn.textContent = allSel ? 'لغو انتخاب' : 'انتخاب همه';

      if (!visible.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'موردی با این فیلتر پیدا نشد.';
        list.appendChild(empty);
        document.getElementById('resCard').style.display = results.length ? 'block' : 'none';
        return;
      }

      visible.forEach((item, idx) => {
        const div = document.createElement('div');
        div.className = 'item';

        const top = document.createElement('div');
        top.className = 'item-top';

        const left = document.createElement('div');
        left.className = 'item-left';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'item-check';
        cb.checked = selectedIps.has(item.ip);
        cb.onchange = () => {
          if (cb.checked) selectedIps.add(item.ip);
          else selectedIps.delete(item.ip);
          renderList();
        };

        const info = document.createElement('div');
        info.style.minWidth = '0';

        const ip = document.createElement('div');
        ip.className = 'ip-line';
        const portLabel = item.port ? ':' + item.port : '';
        const coloLabel = item.colo ? ' · ' + item.colo : '';
        ip.textContent = '#' + (idx + 1) + '  ' + item.ip + portLabel + coloLabel;

        const meta = document.createElement('div');
        meta.className = 'meta';
        const pingSpan = document.createElement('span');
        pingSpan.className = item.ping <= 140 ? 'good' : (item.ping <= 260 ? 'warn' : 'bad');
        pingSpan.textContent = Math.round(item.ping) + 'ms';
        meta.appendChild(pingSpan);

        if (typeof item.jitter === 'number' && item.jitter >= 0) {
          meta.appendChild(document.createTextNode(' · ±' + Math.round(item.jitter) + 'ms'));
        }
        if (typeof item.loss === 'number' && item.loss > 0) {
          const lossSpan = document.createElement('span');
          lossSpan.className = item.loss >= 34 ? 'bad' : 'warn';
          lossSpan.textContent = ' · loss ' + item.loss + '%';
          meta.appendChild(lossSpan);
        }
        meta.appendChild(document.createTextNode(' · ' + (item.speed > 0 ? item.speed.toFixed(1) + ' Mbps' : 'ping-only')));

        info.appendChild(ip);
        info.appendChild(meta);
        left.appendChild(cb);
        left.appendChild(info);

        const btns = document.createElement('div');
        btns.className = 'row-btns';

        const pinBtn = document.createElement('button');
        pinBtn.className = 'btn btn-outline btn-sm';
        const isPinned = pinnedIps.includes(item.ip);
        pinBtn.textContent = isPinned ? '★' : '☆';
        pinBtn.style.color = isPinned ? '#fbbf24' : '#94a3b8';
        pinBtn.onclick = () => togglePin(item.ip);

        const reBtn = document.createElement('button');
        reBtn.className = 'btn btn-outline btn-sm';
        reBtn.textContent = probingIp === item.ip ? '...' : 'تست';
        reBtn.disabled = probingIp === item.ip;
        reBtn.onclick = () => retestIp(item.ip);

        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn btn-primary btn-sm';
        copyBtn.textContent = 'کپی';
        copyBtn.onclick = () => copyText(item.config, 'کانفیگ کپی شد');

        btns.appendChild(pinBtn);
        btns.appendChild(reBtn);
        btns.appendChild(copyBtn);

        top.appendChild(left);
        top.appendChild(btns);

        const link = document.createElement('div');
        link.className = 'link';
        link.textContent = item.config;

        div.appendChild(top);
        div.appendChild(link);
        list.appendChild(div);
      });

      document.getElementById('resCard').style.display = results.length ? 'block' : 'none';
    }

    window.__onNativeScanEvent = function(raw) {
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const bar = document.getElementById('barFill');
      if (data.type === 'status') {
        document.getElementById('statusMsg').textContent = data.msg || '';
      } else if (data.type === 'progress') {
        document.getElementById('stStage').textContent = data.stage + '/2';
        document.getElementById('stDone').textContent = data.done + '/' + data.total;
        if (typeof data.alive === 'number') document.getElementById('stAlive').textContent = data.alive;
        if (typeof data.bestPing === 'number' && data.bestPing > 0) document.getElementById('stPing').textContent = Math.round(data.bestPing) + 'ms';
        if (typeof data.bestSpeed === 'number' && data.bestSpeed > 0) document.getElementById('stSpeed').textContent = data.bestSpeed.toFixed(1) + 'M';
        const r = data.total > 0 ? Math.min(1, data.done / data.total) : 0;
        bar.style.transform = 'scaleX(' + r + ')';
      } else if (data.type === 'candidate' && data.item) {
        results = results.filter(x => x.ip !== data.item.ip);
        results.push(data.item);
        results.sort((a, b) => b.score - a.score);
        renderList();
      } else if (data.type === 'done') {
        setScanning(false);
        bar.className = 'bar-fill done';
        bar.style.transform = 'scaleX(1)';
        document.getElementById('statusMsg').textContent = data.msg || 'اسکن تمام شد.';
        if (Array.isArray(data.results)) {
          results = data.results;
          renderList();
          saveState();
        }
      } else if (data.type === 'error') {
        setScanning(false);
        bar.className = 'bar-fill err';
        document.getElementById('statusMsg').textContent = 'خطا: ' + (data.msg || 'نامشخص');
      } else if (data.type === 'probeResult') {
        probingIp = null;
        if (data.ok && data.item) {
          results = results.map(x => x.ip === data.item.ip ? data.item : x);
          saveState();
          showToast('تست مجدد انجام شد: ' + Math.round(data.item.ping) + 'ms');
        } else {
          showToast(data.msg || 'پاسخی دریافت نشد');
        }
        renderList();
      } else if (data.type === 'sniFound' && data.item) {
        sniResults = sniResults.filter(x => x.host !== data.item.host);
        sniResults.push(data.item);
        sniResults.sort((a, b) => a.ping - b.ping);
        renderSniList();
      } else if (data.type === 'sniStatus') {
        document.getElementById('sniStatus').textContent = data.msg || '';
      } else if (data.type === 'sniDone') {
        sniScanning = false;
        document.getElementById('sniBtn').textContent = 'جست‌وجوی SNI و Host سالم';
        document.getElementById('sniStatus').textContent = data.msg || 'جست‌وجو پایان یافت.';
      }
    };

    ['tpl', 'country', 'mode', 'count', 'top', 'portOverride', 'fpOverride', 'remarkFormat', 'timeout', 'stabilityCheck'].forEach(id => {
      document.getElementById(id).addEventListener('change', saveState);
    });

    loadState();
    refreshNetInfo();
  </script>
</body>
</html>
`;
}

export function buildAndroidFiles(templateUrl: string, hasLauncherIcon: boolean): Record<string, string> {
  const safeTemplate = escapeKotlinString(templateUrl.trim());
  const iconAttrs = hasLauncherIcon
    ? `
        android:icon="@drawable/ic_launcher"
        android:roundIcon="@drawable/ic_launcher"`
    : '';

  const files: Record<string, string> = {
    'settings.gradle.kts': `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "CFVlessScanner"
include(":app")
`,

    'build.gradle.kts': `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`,

    'gradle.properties': `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,

    'app/build.gradle.kts': `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.fazel.rezazadeh"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.fazel.rezazadeh"
        minSdk = 24
        targetSdk = 34
        versionCode = 3
        versionName = "2.1.0"
    }

    signingConfigs {
        getByName("debug") {
            enableV1Signing = true
            enableV2Signing = true
            enableV3Signing = true
        }
        val keystorePath = System.getenv("KEYSTORE_FILE")
        if (!keystorePath.isNullOrBlank() && file(keystorePath).exists()) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("KEY_ALIAS") ?: ""
                keyPassword = System.getenv("KEY_PASSWORD") ?: ""
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug")
        }
        release {
            isMinifyEnabled = false
            signingConfigs.findByName("release")?.let {
                signingConfig = it
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
`,

    'app/src/main/AndroidManifest.xml': `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <queries>
        <package android:name="com.v2ray.ang" />
    </queries>

    <application
        android:allowBackup="true"${iconAttrs}
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/AppTheme">
        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,

    'app/src/main/res/values/strings.xml': `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">اسکنر CF</string>
</resources>
`,

    'app/src/main/res/values/styles.xml': `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:windowBackground">#0B1120</item>
        <item name="android:statusBarColor">#0B1120</item>
        <item name="android:navigationBarColor">#0B1120</item>
    </style>
</resources>
`,

    'app/src/main/java/com/fazel/rezazadeh/ScannerEngine.kt': `package com.fazel.rezazadeh

import android.net.Uri
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.isActive
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.math.BigInteger
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.random.Random

object ScannerEngine {
    const val DEFAULT_TEMPLATE = "${safeTemplate}"

    private val HOSTNAME_RE = Regex("^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$")

    private val ALLOWED_TLS_PORTS = setOf(443, 2053, 2083, 2087, 2096, 8443)
    private val ALLOWED_FPS = setOf(
        "chrome", "firefox", "safari", "ios", "android", "edge", "360", "qq", "random", "randomized"
    )

    private val CF_IPV4_CIDRS = listOf(
        "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
        "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
        "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
        "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22"
    )

    private val CF_IPV6_CIDRS = listOf(
        "2a06:98c1:3100::/48", "2a06:98c1:3101::/48", "2a06:98c1:3102::/48",
        "2a06:98c1:3103::/48", "2a06:98c1:3104::/48", "2a06:98c1:3105::/48",
        "2606:4700:3030::/48", "2606:4700:3031::/48", "2606:4700:3032::/48",
        "2606:4700:3033::/48", "2606:4700:3034::/48", "2606:4700:3035::/48",
        "2606:4700:3036::/48", "2606:4700:3037::/48", "2606:4700:3038::/48",
        "2c0f:f248:100::/48", "2c0f:f248:200::/48", "2400:cb00:2048::/48"
    )

    private val COUNTRY_V4 = mapOf(
        "US" to listOf("104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "162.158.0.0/15", "198.41.128.0/17", "108.162.192.0/18", "173.245.48.0/20"),
        "GB" to listOf("141.101.64.0/18", "188.114.96.0/20", "104.18.0.0/16", "104.20.0.0/16", "104.21.0.0/16", "162.159.0.0/16"),
        "NL" to listOf("190.93.240.0/20", "104.16.0.0/16", "104.17.0.0/16", "104.22.0.0/16", "104.26.0.0/16", "172.67.0.0/16", "188.114.97.0/24"),
        "ZA" to listOf("197.234.240.0/22", "104.25.0.0/16", "104.27.0.0/16", "172.66.0.0/16", "172.64.0.0/16", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22")
    )

    private val COUNTRY_V6 = mapOf(
        "US" to listOf("2606:4700:3030::/48", "2606:4700:3031::/48", "2606:4700:3032::/48", "2606:4700:3033::/48", "2606:4700:3034::/48"),
        "GB" to listOf("2a06:98c1:3100::/48", "2a06:98c1:3101::/48", "2a06:98c1:3102::/48", "2606:4700:3035::/48"),
        "NL" to listOf("2a06:98c1:3103::/48", "2a06:98c1:3104::/48", "2a06:98c1:3105::/48", "2606:4700:3036::/48"),
        "ZA" to listOf("2c0f:f248:100::/48", "2c0f:f248:200::/48", "2606:4700:3037::/48", "2606:4700:3038::/48")
    )

    private val FREE_SNI_HOSTS = listOf(
        "speed.cloudflare.com", "cdnjs.cloudflare.com", "developers.cloudflare.com", "radar.cloudflare.com",
        "dash.cloudflare.com", "blog.cloudflare.com", "support.cloudflare.com", "challenges.cloudflare.com",
        "one.one.one.one", "cloudflarestatus.com", "www.cloudflare.com", "discord.com", "medium.com",
        "www.npmjs.com", "www.canva.com", "www.shopify.com", "www.notion.so", "www.figma.com",
        "stackoverflow.com", "www.digitalocean.com", "www.udemy.com", "unsplash.com", "gitlab.com",
        "www.tradingview.com", "www.coingecko.com", "vercel.com", "www.netlify.com", "supabase.com",
        "cdnjs.com", "unpkg.com", "cdn.jsdelivr.net", "fonts.bunny.net", "www.speedtest.net",
        "www.mozilla.org", "www.wikimedia.org", "time.is", "ipinfo.io", "httpbin.org"
    )

    private val CF_RAY_RE = Regex("cf-ray:\\\\s*[^\\\\r\\\\n-]*-([A-Z]{3})", RegexOption.IGNORE_CASE)
    private val HTTP_STATUS_RE = Regex("^HTTP/\\\\d(?:\\\\.\\\\d)?\\\\s+(\\\\d{3})", RegexOption.IGNORE_CASE)

    private val CF_IPV4_SET = CF_IPV4_CIDRS.toSet()
    private val CF_IPV6_SET = CF_IPV6_CIDRS.toSet()

    data class ParsedTemplate(
        val uuid: String,
        val port: Int,
        val query: String,
        val remark: String,
        val sni: String,
        val host: String
    )

    data class LatencyResult(
        val ip: String,
        val pingMs: Double,
        val family: Int,
        val colo: String = "",
        val status: Int = 0
    )

    data class StabilityResult(val avgPing: Double, val jitter: Double, val loss: Int)

    data class ScoredResult(
        val ip: String,
        val port: Int,
        val family: Int,
        val ping: Double,
        val jitter: Double,
        val loss: Int,
        val speed: Double,
        val score: Double,
        val colo: String,
        val config: String,
        val testedAt: String
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("ip", ip)
            put("port", port)
            put("family", family)
            put("ping", ping)
            put("jitter", jitter)
            put("loss", loss)
            put("speed", speed)
            put("score", score)
            put("colo", colo)
            put("config", config)
            put("testedAt", testedAt)
        }
    }

    private fun nowIsoUtc(): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date())
    }

    private fun createProbeSslContext(): SSLContext {
        // Scoped exclusively to raw-IP Cloudflare edge probes (no cookies or credentials sent).
        val trustAll = arrayOf<TrustManager>(object : X509TrustManager {
            override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {}
            override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {}
            override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
        })
        return SSLContext.getInstance("TLS").apply {
            init(null, trustAll, SecureRandom())
        }
    }

    private fun ipInCidr(ipBytes: ByteArray, cidr: String): Boolean {
        return try {
            val parts = cidr.split("/")
            val netBytes = InetAddress.getByName(parts[0]).address
            if (ipBytes.size != netBytes.size) return false
            val prefix = parts[1].toInt()
            val fullBytes = prefix / 8
            val remBits = prefix % 8
            for (i in 0 until fullBytes) {
                if (ipBytes[i] != netBytes[i]) return false
            }
            if (remBits > 0) {
                val mask = (0xFF shl (8 - remBits)) and 0xFF
                if ((ipBytes[fullBytes].toInt() and mask) != (netBytes[fullBytes].toInt() and mask)) {
                    return false
                }
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun isIpInCloudflareAllowlist(ip: String): Boolean {
        return try {
            val trimmed = ip.trim().trimStart('[').trimEnd(']')
            if (trimmed.isEmpty() || trimmed.any { it.isLetter() && !trimmed.contains(":") }) {
                return false
            }
            val bytes = InetAddress.getByName(trimmed).address
            val list = if (bytes.size == 4) CF_IPV4_CIDRS else CF_IPV6_CIDRS
            list.any { ipInCidr(bytes, it) }
        } catch (_: Exception) {
            false
        }
    }

    fun parseVlessTemplate(rawUrl: String): ParsedTemplate {
        val trimmed = rawUrl.trim()
        require(trimmed.startsWith("vless://")) { "فرمت لینک باید با vless:// شروع شود." }
        val uri = Uri.parse(trimmed)
        val sni = (uri.getQueryParameter("sni") ?: uri.getQueryParameter("host") ?: "").trim()
        val host = (uri.getQueryParameter("host") ?: sni).trim()
        require(sni.isNotEmpty()) { "فیلد sni یا host در لینک قالب یافت نشد." }
        require(HOSTNAME_RE.matches(sni) && HOSTNAME_RE.matches(host)) {
            "مقدار sni یا host نامعتبر است."
        }
        val port = if (uri.port > 0) uri.port else 443
        val rawRemark = uri.encodedFragment ?: "CF-Config"
        val decodedRemark = try {
            URLDecoder.decode(rawRemark, "UTF-8")
        } catch (_: Exception) {
            rawRemark
        }
        return ParsedTemplate(
            uuid = uri.userInfo ?: "",
            port = port,
            query = uri.encodedQuery ?: "",
            remark = decodedRemark,
            sni = sni,
            host = host
        )
    }

    private fun applyQueryOverrides(rawQuery: String, fpOverride: String): String {
        val cleanFp = fpOverride.trim().lowercase(Locale.US)
        if (cleanFp.isEmpty() || cleanFp !in ALLOWED_FPS) return rawQuery
        val parts = if (rawQuery.isBlank()) mutableListOf() else rawQuery.split("&").filter { it.isNotEmpty() }.toMutableList()
        var found = false
        for (i in parts.indices) {
            val key = parts[i].substringBefore("=")
            if (key == "fp") {
                parts[i] = "fp=\${URLEncoder.encode(cleanFp, "UTF-8")}"
                found = true
                break
            }
        }
        if (!found) parts.add("fp=\${URLEncoder.encode(cleanFp, "UTF-8")}")
        return parts.joinToString("&")
    }

    private fun calculateScore(pingMs: Double, speedMbps: Double, jitterMs: Double, lossPct: Int, preset: String): Double {
        val raw = when (preset) {
            "ping" -> 200.0 - pingMs * 0.65 - jitterMs * 0.9 - lossPct * 1.8 + speedMbps * 1.5
            "speed" -> speedMbps * 14.0 - pingMs * 0.08 - jitterMs * 0.2 - lossPct * 1.2
            else -> speedMbps * 10.0 - pingMs * 0.15 - jitterMs * 0.45 - lossPct * 1.5
        }
        return (max(0.0, raw) * 10.0).roundToInt() / 10.0
    }

    private fun randomIpv4(cidr: String): String {
        val parts = cidr.split("/")
        val baseBytes = InetAddress.getByName(parts[0]).address
        val prefix = parts[1].toInt()
        val baseInt = ((baseBytes[0].toLong() and 0xFF) shl 24) or
            ((baseBytes[1].toLong() and 0xFF) shl 16) or
            ((baseBytes[2].toLong() and 0xFF) shl 8) or
            (baseBytes[3].toLong() and 0xFF)
        val size = 1L shl (32 - prefix)
        val offset = Random.nextLong(1L, maxOf(2L, size - 1L))
        val target = baseInt + offset
        return "\${(target shr 24) and 0xFF}.\${(target shr 16) and 0xFF}.\${(target shr 8) and 0xFF}.\${target and 0xFF}"
    }

    private fun randomIpv6(cidr: String): String {
        val baseStr = cidr.substringBefore("/")
        val baseBytes = InetAddress.getByName(baseStr).address
        val baseBig = BigInteger(1, baseBytes)
        val g5 = BigInteger.valueOf(Random.nextLong(0, 65536))
        val g6 = BigInteger.valueOf(Random.nextLong(0, 65536))
        val g7 = BigInteger.valueOf(Random.nextLong(1, 65535))
        val addr = baseBig
            .or(g5.shiftLeft(32))
            .or(g6.shiftLeft(16))
            .or(g7)
        val raw = addr.toByteArray()
        val padded = ByteArray(16)
        if (raw.size <= 16) {
            System.arraycopy(raw, 0, padded, 16 - raw.size, raw.size)
        } else {
            System.arraycopy(raw, raw.size - 16, padded, 0, 16)
        }
        return compressIpv6(padded)
    }

    private fun compressIpv6(bytes: ByteArray): String {
        val groups = IntArray(8) { i ->
            ((bytes[i * 2].toInt() and 0xFF) shl 8) or (bytes[i * 2 + 1].toInt() and 0xFF)
        }
        var bestStart = -1
        var bestLen = 0
        var curStart = -1
        var curLen = 0
        for (i in 0..7) {
            if (groups[i] == 0) {
                if (curStart == -1) curStart = i
                curLen++
                if (curLen > bestLen) {
                    bestStart = curStart
                    bestLen = curLen
                }
            } else {
                curStart = -1
                curLen = 0
            }
        }
        if (bestLen < 2) {
            return groups.joinToString(":") { it.toString(16) }
        }
        val before = (0 until bestStart).joinToString(":") { groups[it].toString(16) }
        val after = ((bestStart + bestLen)..7).joinToString(":") { groups[it].toString(16) }
        return "\$before::\$after"
    }

    private fun generateRandomIps(cidrs: List<String>, count: Int, family: Int): List<String> {
        if (cidrs.isEmpty() || count <= 0) return emptyList()
        val set = LinkedHashSet<String>()
        var attempts = 0
        val maxAttempts = count * 5
        while (set.size < count && attempts < maxAttempts) {
            attempts++
            val cidr = cidrs[Random.nextInt(cidrs.size)]
            set.add(if (family == 4) randomIpv4(cidr) else randomIpv6(cidr))
        }
        return set.toList()
    }

    private fun buildVlessConfig(
        tpl: ParsedTemplate,
        effectivePort: Int,
        effectiveQuery: String,
        ip: String,
        pingMs: Double,
        jitterMs: Double,
        lossPct: Int,
        speedMbps: Double,
        includeMetrics: Boolean,
        remarkFormat: String
    ): String {
        val formattedIp = if (ip.contains(":")) "[\$ip]" else ip
        val remark = when {
            !includeMetrics || remarkFormat == "plain" -> tpl.remark
            remarkFormat == "compact" -> {
                val spd = if (speedMbps > 0) " · \${String.format(Locale.US, "%.1f", speedMbps)}M" else ""
                "\$ip · \${pingMs.roundToInt()}ms\$spd"
            }
            else -> {
                val speedPart = if (speedMbps > 0) " | \${String.format(Locale.US, "%.1f", speedMbps)}Mbps" else ""
                val jitterPart = if (jitterMs > 0) " | ±\${jitterMs.roundToInt()}ms" else ""
                val lossPart = if (lossPct > 0) " | L\${lossPct}%" else ""
                "\${tpl.remark} | \${pingMs.roundToInt()}ms\$jitterPart\$lossPart\$speedPart"
            }
        }
        val encodedRemark = URLEncoder.encode(remark, "UTF-8")
        return "vless://\${tpl.uuid}@\$formattedIp:\$effectivePort?\$effectiveQuery#\$encodedRemark"
    }

    private suspend fun testIpLatency(
        sslContext: SSLContext,
        ip: String,
        port: Int,
        sni: String,
        host: String,
        timeoutMs: Int
    ): LatencyResult? = withContext(Dispatchers.IO) {
        val family = if (ip.contains(":")) 6 else 4
        var rawSocket: Socket? = null
        var sslSocket: SSLSocket? = null
        try {
            val startNs = System.nanoTime()
            val s = Socket()
            rawSocket = s
            s.connect(InetSocketAddress(InetAddress.getByName(ip), port), timeoutMs)
            s.soTimeout = timeoutMs

            val tls = sslContext.socketFactory.createSocket(s, sni, port, true) as SSLSocket
            sslSocket = tls
            val params = tls.sslParameters
            if (sni.any { it.isLetter() }) {
                params.serverNames = listOf(SNIHostName(sni))
            }
            tls.sslParameters = params
            tls.startHandshake()

            val tlsMs = (System.nanoTime() - startNs) / 1_000_000.0

            val req = "HEAD / HTTP/1.1\\r\\nHost: \$host\\r\\nConnection: close\\r\\nUser-Agent: Mozilla/5.0\\r\\n\\r\\n"
            tls.outputStream.write(req.toByteArray(Charsets.US_ASCII))
            tls.outputStream.flush()

            val buf = ByteArray(1024)
            val read = tls.inputStream.read(buf)
            if (read > 0) {
                val resp = String(buf, 0, read, Charsets.US_ASCII)
                if (resp.contains("HTTP/")) {
                    val colo = CF_RAY_RE.find(resp)?.groupValues?.getOrNull(1)?.uppercase(Locale.US) ?: ""
                    val status = HTTP_STATUS_RE.find(resp)?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0
                    return@withContext LatencyResult(ip, (tlsMs * 10.0).roundToInt() / 10.0, family, colo, status)
                }
            }
        } catch (_: Exception) {
        } finally {
            try { sslSocket?.close() } catch (_: Exception) {}
            try { rawSocket?.close() } catch (_: Exception) {}
        }
        null
    }

    private suspend fun measureStability(
        sslContext: SSLContext,
        ip: String,
        port: Int,
        sni: String,
        host: String,
        timeoutMs: Int,
        initialPing: Double
    ): StabilityResult {
        val pings = mutableListOf(initialPing)
        var fails = 0
        repeat(2) {
            val res = testIpLatency(sslContext, ip, port, sni, host, timeoutMs)
            if (res != null) pings.add(res.pingMs) else fails++
        }
        val avg = (pings.average() * 10.0).roundToInt() / 10.0
        val jitter = if (pings.size > 1) {
            val diffs = (1 until pings.size).map { abs(pings[it] - pings[it - 1]) }
            (diffs.average() * 10.0).roundToInt() / 10.0
        } else {
            0.0
        }
        val loss = ((fails * 100.0) / 3.0).roundToInt()
        return StabilityResult(avg, jitter, loss)
    }

    private suspend fun testIpSpeed(
        sslContext: SSLContext,
        ip: String,
        port: Int,
        maxDurationMs: Long = 3200L
    ): Double = withContext(Dispatchers.IO) {
        var rawSocket: Socket? = null
        var sslSocket: SSLSocket? = null
        try {
            val s = Socket()
            rawSocket = s
            s.connect(InetSocketAddress(InetAddress.getByName(ip), port), 2800)
            s.soTimeout = 2800

            val tls = sslContext.socketFactory.createSocket(s, "speed.cloudflare.com", port, true) as SSLSocket
            sslSocket = tls
            val params = tls.sslParameters
            params.serverNames = listOf(SNIHostName("speed.cloudflare.com"))
            tls.sslParameters = params
            tls.startHandshake()

            val req = "GET /__down?bytes=2000000 HTTP/1.1\\r\\nHost: speed.cloudflare.com\\r\\nConnection: close\\r\\nUser-Agent: Mozilla/5.0\\r\\n\\r\\n"
            tls.outputStream.write(req.toByteArray(Charsets.US_ASCII))
            tls.outputStream.flush()

            val input = BufferedInputStream(tls.inputStream, 32768)
            val headerBuf = ByteArrayOutputStream()
            var matchState = 0
            while (headerBuf.size() < 16384) {
                val b = input.read()
                if (b == -1) return@withContext 0.0
                headerBuf.write(b)
                matchState = when {
                    matchState == 0 && b == '\\r'.code -> 1
                    matchState == 1 && b == '\\n'.code -> 2
                    matchState == 2 && b == '\\r'.code -> 3
                    matchState == 3 && b == '\\n'.code -> 4
                    else -> 0
                }
                if (matchState == 4) break
            }

            val headers = headerBuf.toString("US-ASCII")
            val statusLine = headers.substringBefore("\\r\\n")
            if (!statusLine.contains("200")) return@withContext 0.0

            val bodyStartNs = System.nanoTime()
            var downloaded = 0L
            val chunk = ByteArray(32768)
            s.soTimeout = 1800

            while (currentCoroutineContext().isActive) {
                val n = try {
                    input.read(chunk)
                } catch (_: Exception) {
                    break
                }
                if (n <= 0) break
                downloaded += n
                val elapsedMs = (System.nanoTime() - bodyStartNs) / 1_000_000L
                if (elapsedMs >= maxDurationMs) break
            }

            val durationSec = (System.nanoTime() - bodyStartNs) / 1_000_000_000.0
            if (durationSec > 0 && downloaded > 10000L) {
                return@withContext ((downloaded * 8.0) / (durationSec * 1_000_000.0) * 100.0).roundToInt() / 100.0
            }
        } catch (_: Exception) {
        } finally {
            try { sslSocket?.close() } catch (_: Exception) {}
            try { rawSocket?.close() } catch (_: Exception) {}
        }
        0.0
    }

    suspend fun probeSingleIp(paramsJson: String): JSONObject = withContext(Dispatchers.IO) {
        try {
            val params = JSONObject(paramsJson)
            val ip = params.optString("ip", "").trim()
            if (!isIpInCloudflareAllowlist(ip)) {
                return@withContext JSONObject().put("type", "probeResult").put("ok", false).put("msg", "آیپی خارج از محدوده مجاز کلودفلر است.")
            }
            val tpl = parseVlessTemplate(params.optString("template", DEFAULT_TEMPLATE))
            val portOverride = params.optInt("portOverride", 0)
            val effectivePort = if (portOverride in ALLOWED_TLS_PORTS) portOverride else tpl.port
            val fpOverride = params.optString("fpOverride", "")
            val effectiveQuery = applyQueryOverrides(tpl.query, fpOverride)
            val remarkFormat = params.optString("remarkFormat", "detailed")
            val preset = params.optString("preset", "balanced")
            val timeoutMs = params.optInt("timeout", 2200).coerceIn(1000, 4000)
            val stabilityCheck = params.optBoolean("stabilityCheck", true)

            val sslContext = createProbeSslContext()
            val first = testIpLatency(sslContext, ip, effectivePort, tpl.sni, tpl.host, timeoutMs)
                ?: return@withContext JSONObject().put("type", "probeResult").put("ok", false).put("msg", "آیپی پاسخ نداد یا TLS برقرار نشد.")

            val stability = if (stabilityCheck) {
                measureStability(sslContext, ip, effectivePort, tpl.sni, tpl.host, timeoutMs, first.pingMs)
            } else {
                StabilityResult(first.pingMs, 0.0, 0)
            }
            val mbps = testIpSpeed(sslContext, ip, effectivePort)
            val score = calculateScore(stability.avgPing, mbps, stability.jitter, stability.loss, preset)
            val item = ScoredResult(
                ip = ip,
                port = effectivePort,
                family = first.family,
                ping = stability.avgPing,
                jitter = stability.jitter,
                loss = stability.loss,
                speed = mbps,
                score = score,
                colo = first.colo,
                config = buildVlessConfig(
                    tpl, effectivePort, effectiveQuery, ip, stability.avgPing, stability.jitter,
                    stability.loss, mbps, remarkFormat != "plain", remarkFormat
                ),
                testedAt = nowIsoUtc()
            )
            JSONObject().put("type", "probeResult").put("ok", true).put("item", item.toJson())
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            JSONObject().put("type", "probeResult").put("ok", false).put("msg", e.message ?: "خطا در تست مجدد")
        }
    }

    suspend fun scanFreeSni(paramsJson: String, emit: (JSONObject) -> Unit) = coroutineScope {
        try {
            val params = JSONObject(paramsJson)
            val country = params.optString("country", "ALL").uppercase(Locale.US)
            val portOverride = params.optInt("portOverride", 0)
            val port = if (portOverride in ALLOWED_TLS_PORTS) portOverride else 443
            val customRaw = params.optString("custom", "")

            val hosts = LinkedHashSet<String>()
            customRaw.split(Regex("[\\\\n,\\\\s;]+")).take(30).forEach { raw ->
                val clean = raw.trim().lowercase(Locale.US)
                if (clean.contains(".") && HOSTNAME_RE.matches(clean) && !clean.endsWith(".local")) {
                    hosts.add(clean)
                }
            }
            hosts.addAll(FREE_SNI_HOSTS)

            val poolV4 = COUNTRY_V4[country] ?: CF_IPV4_CIDRS
            val sslContext = createProbeSslContext()
            emit(JSONObject().put("type", "sniStatus").put("msg", "در حال انتخاب آیپی سالم کلودفلر..."))
            var edgeIp = ""
            for (cand in generateRandomIps(poolV4, 10, 4)) {
                if (testIpLatency(sslContext, cand, port, "speed.cloudflare.com", "speed.cloudflare.com", 1600) != null) {
                    edgeIp = cand
                    break
                }
            }
            if (edgeIp.isEmpty()) edgeIp = "104.16.132.229"

            emit(JSONObject().put("type", "sniStatus").put("msg", "تست زنده \${hosts.size} دامنه روی \$edgeIp..."))
            val sem = Semaphore(12)
            val alive = AtomicInteger(0)
            hosts.map { host ->
                async {
                    sem.withPermit {
                        val res = testIpLatency(sslContext, edgeIp, port, host, host, 2200)
                        if (res != null) {
                            alive.incrementAndGet()
                            val item = JSONObject()
                                .put("host", host)
                                .put("ping", res.pingMs)
                                .put("colo", res.colo)
                                .put("status", res.status)
                            emit(JSONObject().put("type", "sniFound").put("item", item))
                        }
                    }
                }
            }.awaitAll()
            emit(JSONObject().put("type", "sniDone").put("msg", "جست‌وجو تمام شد: \${alive.get()} دامنه سالم پیدا شد."))
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            emit(JSONObject().put("type", "sniDone").put("msg", e.message ?: "خطا در تست SNI"))
        }
    }

    suspend fun runScan(paramsJson: String, emit: (JSONObject) -> Unit) = coroutineScope {
        val startedNs = System.nanoTime()
        try {
            val params = JSONObject(paramsJson)
            val templateStr = params.optString("template", DEFAULT_TEMPLATE)
            val mode = params.optString("mode", "auto")
            val country = params.optString("country", "ALL").uppercase(Locale.US)
            val count = params.optInt("count", 300).coerceIn(30, 800)
            val topCount = params.optInt("top", 10).coerceIn(1, 30)
            val concurrency = params.optInt("concurrency", 40).coerceIn(10, 60)
            val timeoutMs = params.optInt("timeout", 2200).coerceIn(1000, 4000)
            val includeMetrics = params.optBoolean("includeMetrics", true)
            val remarkFormat = params.optString("remarkFormat", "detailed")
            val preset = params.optString("preset", "balanced")
            val portOverride = params.optInt("portOverride", 0)
            val fpOverride = params.optString("fpOverride", "")
            val stabilityCheck = params.optBoolean("stabilityCheck", true)

            val selectedV4 = mutableListOf<String>()
            val selectedV6 = mutableListOf<String>()
            val cidrsArr = params.optJSONArray("cidrs")
            if (cidrsArr != null) {
                for (i in 0 until cidrsArr.length()) {
                    val c = cidrsArr.optString(i, "").trim()
                    if (c in CF_IPV4_SET) selectedV4.add(c)
                    if (c in CF_IPV6_SET) selectedV6.add(c)
                }
            }
            val activeV4 = if (selectedV4.isNotEmpty()) selectedV4 else (COUNTRY_V4[country] ?: CF_IPV4_CIDRS)
            val activeV6 = if (selectedV6.isNotEmpty()) selectedV6 else (COUNTRY_V6[country] ?: CF_IPV6_CIDRS)

            val tpl = parseVlessTemplate(templateStr)
            val effectivePort = if (portOverride in ALLOWED_TLS_PORTS) portOverride else tpl.port
            val effectiveQuery = applyQueryOverrides(tpl.query, fpOverride)
            val sslContext = createProbeSslContext()
            val sem = Semaphore(concurrency)

            var ipv6Supported: Boolean? = null
            val candidates: List<String> = when (mode) {
                "auto" -> {
                    emit(JSONObject().put("type", "status").put("phase", "detect").put("msg", "در حال تشخیص پشتیبانی سیم‌کارت از IPv6..."))
                    val probeV6 = generateRandomIps(activeV6, 8, 6)
                    val probeResults = probeV6.map { ip ->
                        async {
                            sem.withPermit {
                                testIpLatency(sslContext, ip, effectivePort, tpl.sni, tpl.host, 1600)
                            }
                        }
                    }.awaitAll()
                    val v6Ok = probeResults.any { it != null }
                    ipv6Supported = v6Ok
                    if (v6Ok) {
                        emit(JSONObject().put("type", "status").put("ipv6Supported", true).put("msg", "IPv6 فعال است! اسکن ترکیبی آغاز شد..."))
                        val v4n = (count * 0.6).toInt()
                        generateRandomIps(activeV4, v4n, 4) + generateRandomIps(activeV6, count - v4n, 6)
                    } else {
                        emit(JSONObject().put("type", "status").put("ipv6Supported", false).put("msg", "IPv6 پاسخ نداد؛ تمرکز کامل روی IPv4..."))
                        generateRandomIps(activeV4, count, 4)
                    }
                }
                "ipv4" -> generateRandomIps(activeV4, count, 4)
                "ipv6" -> generateRandomIps(activeV6, count, 6)
                else -> {
                    val half = count / 2
                    generateRandomIps(activeV4, half, 4) + generateRandomIps(activeV6, count - half, 6)
                }
            }

            emit(
                JSONObject()
                    .put("type", "status")
                    .put("phase", "stage1")
                    .put("msg", "مرحله ۱ از ۲: تست پینگ و TLS روی پورت \$effectivePort برای \${candidates.size} آیپی...")
            )

            val doneCount = AtomicInteger(0)
            val aliveCount = AtomicInteger(0)
            val bestPingBits = java.util.concurrent.atomic.AtomicLong(java.lang.Double.doubleToLongBits(99999.0))
            val alive = java.util.Collections.synchronizedList(mutableListOf<LatencyResult>())

            candidates.map { ip ->
                async {
                    sem.withPermit {
                        val res = testIpLatency(sslContext, ip, effectivePort, tpl.sni, tpl.host, timeoutMs)
                        val d = doneCount.incrementAndGet()
                        val a = if (res != null) {
                            alive.add(res)
                            while (true) {
                                val prevBits = bestPingBits.get()
                                val prevVal = java.lang.Double.longBitsToDouble(prevBits)
                                if (res.pingMs >= prevVal) break
                                if (bestPingBits.compareAndSet(prevBits, java.lang.Double.doubleToLongBits(res.pingMs))) break
                            }
                            aliveCount.incrementAndGet()
                        } else {
                            aliveCount.get()
                        }
                        if (d % 5 == 0 || d == candidates.size) {
                            val bp = java.lang.Double.longBitsToDouble(bestPingBits.get())
                            emit(
                                JSONObject()
                                    .put("type", "progress")
                                    .put("stage", 1)
                                    .put("done", d)
                                    .put("total", candidates.size)
                                    .put("alive", a)
                                    .put("bestPing", if (bp < 99990.0) bp else 0.0)
                                    .put("currentIp", ip)
                            )
                        }
                    }
                }
            }.awaitAll()

            if (alive.isEmpty()) {
                emit(
                    JSONObject()
                        .put("type", "done")
                        .put("msg", "هیچ آیپی سالمی پیدا نشد. پورت یا حالت IPv4 را امتحان کنید.")
                        .put("totalScanned", candidates.size)
                        .put("aliveCount", 0)
                        .put("elapsedMs", (System.nanoTime() - startedNs) / 1_000_000L)
                        .put("results", JSONArray())
                )
                return@coroutineScope
            }

            val sortedAlive = alive.sortedBy { it.pingMs }
            val speedCandidates = sortedAlive.take(minOf(sortedAlive.size, maxOf(topCount * 2, 12)))

            emit(
                JSONObject()
                    .put("type", "status")
                    .put("phase", "stage2")
                    .put("msg", "مرحله ۲ از ۲: تست سرعت دانلود و پایداری روی \${speedCandidates.size} آیپی برتر...")
            )

            val scored = mutableListOf<ScoredResult>()
            var bestSpeed = 0.0
            var bestPing = sortedAlive.first().pingMs
            for ((idx, cand) in speedCandidates.withIndex()) {
                if (!currentCoroutineContext().isActive) return@coroutineScope
                emit(
                    JSONObject()
                        .put("type", "progress")
                        .put("stage", 2)
                        .put("done", idx)
                        .put("total", speedCandidates.size)
                        .put("alive", alive.size)
                        .put("bestPing", bestPing)
                        .put("bestSpeed", bestSpeed)
                        .put("currentIp", cand.ip)
                )
                val stability = if (stabilityCheck) {
                    measureStability(sslContext, cand.ip, effectivePort, tpl.sni, tpl.host, timeoutMs, cand.pingMs)
                } else {
                    StabilityResult(cand.pingMs, 0.0, 0)
                }
                val mbps = testIpSpeed(sslContext, cand.ip, effectivePort)
                if (mbps > bestSpeed) bestSpeed = mbps
                if (stability.avgPing < bestPing) bestPing = stability.avgPing
                val score = calculateScore(stability.avgPing, mbps, stability.jitter, stability.loss, preset)
                val item = ScoredResult(
                    ip = cand.ip,
                    port = effectivePort,
                    family = cand.family,
                    ping = stability.avgPing,
                    jitter = stability.jitter,
                    loss = stability.loss,
                    speed = mbps,
                    score = score,
                    colo = cand.colo,
                    config = buildVlessConfig(
                        tpl, effectivePort, effectiveQuery, cand.ip, stability.avgPing,
                        stability.jitter, stability.loss, mbps, includeMetrics, remarkFormat
                    ),
                    testedAt = nowIsoUtc()
                )
                scored.add(item)
                emit(JSONObject().put("type", "candidate").put("item", item.toJson()))
                emit(
                    JSONObject()
                        .put("type", "progress")
                        .put("stage", 2)
                        .put("done", idx + 1)
                        .put("total", speedCandidates.size)
                        .put("alive", alive.size)
                        .put("bestPing", bestPing)
                        .put("bestSpeed", bestSpeed)
                )
            }

            val best = scored.sortedByDescending { it.score }.take(topCount)
            val arr = JSONArray()
            best.forEach { arr.put(it.toJson()) }

            emit(
                JSONObject()
                    .put("type", "done")
                    .put("msg", "اسکن تمام شد. \${best.size} کانفیگ برتر آماده کپی و ایمپورت هستند.")
                    .put("totalScanned", candidates.size)
                    .put("aliveCount", alive.size)
                    .put("elapsedMs", (System.nanoTime() - startedNs) / 1_000_000L)
                    .put("ipv6Supported", ipv6Supported ?: JSONObject.NULL)
                    .put("results", arr)
            )
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            emit(
                JSONObject()
                    .put("type", "error")
                    .put("msg", e.message ?: "خطای غیرمنتظره در اسکن شبکه")
            )
        }
    }
}
`,

    'app/src/main/java/com/fazel/rezazadeh/MainActivity.kt': `package com.fazel.rezazadeh

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    @Volatile
    private var scanJob: Job? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        webView.setBackgroundColor(0xFF0B1120.toInt())
        webView.webViewClient = WebViewClient()
        webView.addJavascriptInterface(AndroidScannerBridge(), "AndroidScanner")
        webView.loadUrl("file:///android_asset/scanner.html")
    }

    override fun onDestroy() {
        scanJob?.cancel()
        scope.cancel()
        super.onDestroy()
    }

    private fun emitToWeb(payload: JSONObject) {
        val quoted = JSONObject.quote(payload.toString())
        runOnUiThread {
            if (!isFinishing && !isDestroyed) {
                webView.evaluateJavascript("window.__onNativeScanEvent && window.__onNativeScanEvent(\$quoted);", null)
            }
        }
    }

    inner class AndroidScannerBridge {
        @JavascriptInterface
        fun startScan(paramsJson: String) {
            runOnUiThread {
                scanJob?.cancel()
                scanJob = scope.launch {
                    ScannerEngine.runScan(paramsJson) { event ->
                        emitToWeb(event)
                    }
                }
            }
        }

        @JavascriptInterface
        fun stopScan() {
            runOnUiThread {
                scanJob?.cancel()
                scanJob = null
            }
        }

        @JavascriptInterface
        fun startSniScan(paramsJson: String) {
            runOnUiThread {
                scanJob?.cancel()
                scanJob = scope.launch {
                    ScannerEngine.scanFreeSni(paramsJson) { event ->
                        emitToWeb(event)
                    }
                }
            }
        }

        @JavascriptInterface
        fun probeIp(paramsJson: String) {
            scope.launch {
                val res = ScannerEngine.probeSingleIp(paramsJson)
                emitToWeb(res)
            }
        }

        @JavascriptInterface
        fun copyText(text: String): Boolean {
            return try {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("vless", text))
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun shareText(text: String): Boolean {
            return try {
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, text)
                }
                startActivity(Intent.createChooser(intent, "اشتراک‌گذاری کانفیگ‌ها"))
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun getNetworkInfo(): String {
            return try {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                val net = cm.activeNetwork
                val caps = cm.getNetworkCapabilities(net)
                val (transport, label) = when {
                    caps == null -> "unknown" to "آفلاین"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular" to "اینترنت سیم‌کارت"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi" to "وای‌فای"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet" to "اترنت"
                    else -> "unknown" to "شبکه دستگاه"
                }
                JSONObject()
                    .put("transport", transport)
                    .put("label", label)
                    .toString()
            } catch (_: Exception) {
                JSONObject().put("transport", "unknown").put("label", "شبکه دستگاه").toString()
            }
        }

        @JavascriptInterface
        fun openV2rayNG(): Boolean {
            return try {
                val intent = packageManager.getLaunchIntentForPackage("com.v2ray.ang") ?: return false
                startActivity(intent)
                true
            } catch (_: Exception) {
                false
            }
        }
    }
}
`,

    'app/src/main/assets/scanner.html': buildScannerAssetHtml(templateUrl),

    '.github/workflows/build-apk.yml': `name: Build Android APK & AAB (Google Play / Myket)

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"

      - name: Set up Gradle 8.7
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: "8.7"

      - name: Decode release keystore (optional)
        env:
          KEYSTORE_BASE64: \${{ secrets.KEYSTORE_BASE64 }}
        run: |
          if [ -n "$KEYSTORE_BASE64" ]; then
            printf '%s' "$KEYSTORE_BASE64" | tr -d '[:space:]' | base64 -d > "$RUNNER_TEMP/upload-keystore.jks"
            echo "KEYSTORE_FILE=$RUNNER_TEMP/upload-keystore.jks" >> "$GITHUB_ENV"
            echo "Release keystore decoded successfully."
          else
            echo "KEYSTORE_BASE64 not set; building unsigned release APK/AAB."
          fi

      - name: Build Debug APK + Release APK (Myket) + Release AAB (Google Play)
        env:
          KEYSTORE_PASSWORD: \${{ secrets.KEYSTORE_PASSWORD }}
          KEY_ALIAS: \${{ secrets.KEY_ALIAS }}
          KEY_PASSWORD: \${{ secrets.KEY_PASSWORD }}
        run: gradle assembleDebug assembleRelease bundleRelease --no-daemon

      - name: Verify APK integrity and signature
        run: |
          APK="app/build/outputs/apk/debug/app-debug.apk"
          ls -lh "$APK"
          BUILD_TOOLS="$(ls -d "$ANDROID_HOME/build-tools/"* | sort -V | tail -n 1)"
          "$BUILD_TOOLS/zipalign" -c 4 "$APK"
          "$BUILD_TOOLS/apksigner" verify --verbose "$APK"
          "$BUILD_TOOLS/aapt" dump badging "$APK" | head -n 15

      - name: Upload debug APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: fazel-rezazadeh-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk

      - name: Upload Google Play AAB & Myket Release APK
        uses: actions/upload-artifact@v4
        with:
          name: fazel-rezazadeh-store-bundles
          path: |
            app/build/outputs/bundle/release/*.aab
            app/build/outputs/apk/release/*.apk

      - name: Publish direct APK release
        if: github.event_name == 'push' || github.event_name == 'workflow_dispatch'
        uses: softprops/action-gh-release@v2
        with:
          tag_name: latest
          name: Cloudflare Scanner v2.1.0 (com.fazel.rezazadeh)
          prerelease: false
          make_latest: true
          files: |
            app/build/outputs/apk/debug/app-debug.apk
            app/build/outputs/bundle/release/*.aab
            app/build/outputs/apk/release/*.apk
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
`,

    'README.md': `# اسکنر کلودفلر v2.1.0 (\`com.fazel.rezazadeh\`)

پروژه کامل اندروید (Kotlin + Coroutines + WebView بومی) با شناسه بسته \`com.fazel.rezazadeh\`، آماده نصب مستقیم، انتشار در **مایکت (APK)** و **گوگل پلی (AAB)**.

## امضای نسخه انتشار (Release Keystore) در GitHub Secrets

برای دریافت فایل‌های امضاشده رسمی (لازم برای آپلود در مایکت و گوگل پلی)، در تنظیمات مخزن GitHub بخش **Secrets → Actions** این ۴ متغیر را تعریف کنید:
- \`KEYSTORE_BASE64\`: محتوای base64 فایل \`.jks\` شما
- \`KEYSTORE_PASSWORD\`: رمز keystore
- \`KEY_ALIAS\`: نام alias کلید
- \`KEY_PASSWORD\`: رمز کلید

پس از اجرای Actions، در بخش **Releases** این خروجی‌ها تولید می‌شوند:
- \`app-debug.apk\`: نصب مستقیم روی گوشی
- \`app-release.apk\`: آپلود در پنل توسعه‌دهندگان **مایکت**
- \`app-release.aab\`: آپلود در **Google Play Console**
`,
  };
  Object.assign(files, ANDROID_V220_OVERRIDES);
  files['app/src/main/java/com/fazel/rezazadeh/ScannerEngine.kt'] =
    ANDROID_V220_OVERRIDES['app/src/main/java/com/fazel/rezazadeh/ScannerEngine.kt'].replace(
      'const val DEFAULT_TEMPLATE = "vless://00000000-0000-0000-0000-000000000000@example.com:443?encryption=none&security=tls&type=ws#example"',
      `const val DEFAULT_TEMPLATE = "${safeTemplate}"`,
    );
  return files;
}

export async function generateAndroidProjectZip(templateUrl: string): Promise<Blob> {
  const zip = new JSZip();

  let iconBytes: ArrayBuffer | null = null;
  if (typeof fetch === 'function') {
    try {
      const resp = await fetch('/pwa-192x192.png');
      if (resp.ok) {
        iconBytes = await resp.arrayBuffer();
      }
    } catch {
      iconBytes = null;
    }
  }

  const files = buildAndroidFiles(templateUrl, Boolean(iconBytes));
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content);
  }
  if (iconBytes) {
    zip.file('app/src/main/res/drawable/ic_launcher.png', iconBytes);
  }

  return zip.generateAsync({ type: 'blob' });
}
