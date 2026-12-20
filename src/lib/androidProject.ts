import JSZip from 'jszip';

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
  <title>اسکنر کلودفلر</title>
  <style>
    :root {
      --bg: #0b1120;
      --card: #131c31;
      --border: #233252;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --primary: #3b82f6;
      --success: #10b981;
      --danger: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      padding: 16px 16px 40px;
    }
    .wrap { max-width: 640px; margin: 0 auto; }
    header { margin-bottom: 16px; }
    h1 { font-size: 1.25rem; color: #fff; font-weight: 700; }
    .sub { font-size: 0.8rem; color: var(--muted); margin-top: 2px; }
    .net-line { font-size: 0.78rem; color: #60a5fa; margin-top: 6px; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      margin-bottom: 14px;
    }
    label { display: block; font-size: 0.8rem; color: var(--muted); margin-bottom: 6px; }
    textarea, select {
      width: 100%;
      background: #0b1222;
      color: #fff;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 0.82rem;
      outline: none;
    }
    textarea { direction: ltr; text-align: left; font-family: monospace; min-height: 82px; resize: vertical; }
    textarea:focus, select:focus { border-color: var(--primary); }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
    @media (max-width: 480px) { .grid { grid-template-columns: 1fr; } }
    .btn {
      width: 100%;
      border: none;
      border-radius: 12px;
      min-height: 46px;
      padding: 12px 16px;
      font-size: 0.92rem;
      font-weight: 700;
      color: #fff;
      cursor: pointer;
      margin-top: 14px;
    }
    .btn-primary { background: var(--primary); }
    .btn-danger { background: var(--danger); }
    .btn-success { background: var(--success); color: #052e16; }
    .btn-outline { background: transparent; border: 1px solid var(--border); color: #e2e8f0; }
    .btn-sm { width: auto; min-height: 36px; margin-top: 0; padding: 6px 12px; font-size: 0.78rem; border-radius: 8px; }
    .bar-bg { width: 100%; height: 8px; background: #0b1222; border-radius: 999px; overflow: hidden; margin-top: 10px; }
    .bar-fill { height: 100%; width: 100%; background: var(--primary); transform-origin: left center; transform: scaleX(0); transition: transform 0.2s ease; }
    .bar-fill.done { background: var(--success); }
    .bar-fill.err { background: var(--danger); }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; border-top: 1px solid #1e2b45; padding-top: 10px; font-size: 0.76rem; }
    .stats span { display: block; color: var(--muted); }
    .stats strong { font-family: monospace; color: #fff; font-size: 0.88rem; }
    .res-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .res-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .item { border-top: 1px solid #1e2b45; padding: 12px 0; }
    .item-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .ip { font-family: monospace; font-size: 0.9rem; font-weight: 700; color: #fff; direction: ltr; }
    .meta { font-family: monospace; font-size: 0.76rem; color: var(--muted); direction: ltr; margin-top: 2px; }
    .link { font-family: monospace; font-size: 0.7rem; color: var(--muted); word-break: break-all; direction: ltr; text-align: left; background: #0b1222; padding: 8px; border-radius: 8px; margin-top: 8px; }
    .toast {
      position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%);
      background: #0b1222; border: 1px solid rgba(16,185,129,0.5); color: #34d399;
      padding: 10px 18px; border-radius: 999px; font-size: 0.8rem; font-weight: 600;
      opacity: 0; pointer-events: none; transition: opacity 0.2s; z-index: 99; white-space: nowrap;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>اسکنر مستقیم کلودفلر</h1>
      <p class="sub">اسکن واقعی TLS + SNI و سرعت دانلود روی اینترنت سیم‌کارت (بدون Termux)</p>
      <p id="netInfo" class="net-line"></p>
    </header>

    <section class="card">
      <label for="tpl">قالب لینک VLESS:</label>
      <textarea id="tpl">${safeTpl}</textarea>
      <div class="grid">
        <div>
          <label for="mode">نوع آیپی:</label>
          <select id="mode">
            <option value="auto" selected>خودکار (IPv4 / IPv6)</option>
            <option value="ipv4">فقط IPv4</option>
            <option value="ipv6">فقط IPv6</option>
            <option value="both">ترکیبی</option>
          </select>
        </div>
        <div>
          <label for="count">حجم اسکن:</label>
          <select id="count">
            <option value="150">سریع (150)</option>
            <option value="300" selected>استاندارد (300)</option>
            <option value="500">عمیق (500)</option>
          </select>
        </div>
        <div>
          <label for="top">تعداد خروجی:</label>
          <select id="top">
            <option value="5">5 کانفیگ</option>
            <option value="10" selected>10 کانفیگ</option>
            <option value="15">15 کانفیگ</option>
          </select>
        </div>
      </div>
      <button id="scanBtn" class="btn btn-primary" onclick="toggleScan()">شروع اسکن روی شبکه من</button>
    </section>

    <section id="progCard" class="card" style="display:none;">
      <p id="statusMsg" style="font-size:0.86rem;color:#fff;">در حال آماده‌سازی...</p>
      <div class="bar-bg" dir="ltr"><div id="barFill" class="bar-fill"></div></div>
      <div class="stats">
        <div><span>مرحله</span><strong id="stStage">—</strong></div>
        <div><span>پیشرفت</span><strong id="stDone" dir="ltr">0/0</strong></div>
        <div><span>آیپی سالم</span><strong id="stAlive" style="color:#34d399;">0</strong></div>
      </div>
    </section>

    <section id="resCard" class="card" style="display:none;">
      <div class="res-head">
        <strong style="font-size:0.95rem;">کانفیگ‌های آماده v2rayNG</strong>
        <div class="res-actions">
          <button class="btn btn-success btn-sm" onclick="copyAll()">کپی همه</button>
          <button class="btn btn-outline btn-sm" onclick="openV2ray()">باز کردن v2rayNG</button>
        </div>
      </div>
      <div id="resList"></div>
    </section>
  </div>
  <div id="toast" class="toast"></div>

  <script>
    let scanning = false;
    let results = [];
    let toastTimer = null;

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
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

    function copyAll() {
      if (!results.length) return;
      copyText(results.map(r => r.config).join('\\n'), results.length + ' کانفیگ کپی شد');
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
      btn.textContent = active ? 'توقف اسکن' : 'شروع مجدد اسکن';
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
      results = [];
      document.getElementById('resList').innerHTML = '';
      document.getElementById('resCard').style.display = 'none';
      document.getElementById('progCard').style.display = 'block';
      const bar = document.getElementById('barFill');
      bar.className = 'bar-fill';
      bar.style.transform = 'scaleX(0)';
      document.getElementById('stStage').textContent = 'تشخیص';
      document.getElementById('stDone').textContent = '0/0';
      document.getElementById('stAlive').textContent = '0';
      refreshNetInfo();
      setScanning(true);

      const params = JSON.stringify({
        template: tpl,
        mode: document.getElementById('mode').value,
        count: Number(document.getElementById('count').value),
        top: Number(document.getElementById('top').value),
        concurrency: 40,
        timeout: 2200,
        includeMetrics: true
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
      results.forEach((item, idx) => {
        const div = document.createElement('div');
        div.className = 'item';
        const top = document.createElement('div');
        top.className = 'item-top';
        const info = document.createElement('div');
        const ip = document.createElement('div');
        ip.className = 'ip';
        ip.textContent = '#' + (idx + 1) + '  ' + item.ip;
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = Math.round(item.ping) + ' ms · ' + (item.speed > 0 ? item.speed.toFixed(1) + ' Mbps' : 'ping-only');
        info.appendChild(ip);
        info.appendChild(meta);
        const btn = document.createElement('button');
        btn.className = 'btn btn-primary btn-sm';
        btn.textContent = 'کپی';
        btn.onclick = () => copyText(item.config, 'کانفیگ کپی شد');
        top.appendChild(info);
        top.appendChild(btn);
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
        }
      } else if (data.type === 'error') {
        setScanning(false);
        bar.className = 'bar-fill err';
        document.getElementById('statusMsg').textContent = 'خطا: ' + (data.msg || 'نامشخص');
      }
    };

    refreshNetInfo();
  </script>
</body>
</html>
`;
}

export async function generateAndroidProjectZip(templateUrl: string): Promise<Blob> {
  const zip = new JSZip();
  const safeTemplate = escapeKotlinString(templateUrl.trim());

  zip.file(
    'settings.gradle.kts',
    `pluginManagement {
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
  );

  zip.file(
    'build.gradle.kts',
    `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`,
  );

  zip.file(
    'gradle.properties',
    `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
  );

  zip.file(
    'app/build.gradle.kts',
    `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.devcop.cfscanner"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.devcop.cfscanner"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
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
  );

  zip.file(
    'app/src/main/AndroidManifest.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <queries>
        <package android:name="com.v2ray.ang" />
    </queries>

    <application
        android:allowBackup="true"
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
  );

  zip.file(
    'app/src/main/res/values/strings.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">اسکنر CF</string>
</resources>
`,
  );

  zip.file(
    'app/src/main/res/values/styles.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:windowBackground">#0B1120</item>
        <item name="android:statusBarColor">#0B1120</item>
        <item name="android:navigationBarColor">#0B1120</item>
    </style>
</resources>
`,
  );

  zip.file(
    'app/src/main/java/com/devcop/cfscanner/ScannerEngine.kt',
    `package com.devcop.cfscanner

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
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager
import kotlin.math.roundToInt
import kotlin.random.Random

object ScannerEngine {
    const val DEFAULT_TEMPLATE = "${safeTemplate}"

    private val HOSTNAME_RE = Regex("^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$")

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
        "2606:4700:3036::/48", "2606:4700:3037::/48", "2606:4700:3038::/48"
    )

    data class ParsedTemplate(
        val uuid: String,
        val port: Int,
        val query: String,
        val remark: String,
        val sni: String,
        val host: String
    )

    data class LatencyResult(val ip: String, val pingMs: Double, val family: Int)

    data class ScoredResult(
        val ip: String,
        val family: Int,
        val ping: Double,
        val speed: Double,
        val score: Double,
        val config: String
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("ip", ip)
            put("family", family)
            put("ping", ping)
            put("speed", speed)
            put("score", score)
            put("config", config)
        }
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
        ip: String,
        pingMs: Double,
        speedMbps: Double,
        includeMetrics: Boolean
    ): String {
        val formattedIp = if (ip.contains(":")) "[\$ip]" else ip
        val remark = if (includeMetrics) {
            val speedPart = if (speedMbps > 0) " | \${String.format(java.util.Locale.US, "%.1f", speedMbps)}Mbps" else ""
            "\${tpl.remark} | \${pingMs.roundToInt()}ms\$speedPart"
        } else {
            tpl.remark
        }
        val encodedRemark = URLEncoder.encode(remark, "UTF-8")
        return "vless://\${tpl.uuid}@\$formattedIp:\${tpl.port}?\${tpl.query}#\$encodedRemark"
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

            val buf = ByteArray(128)
            val read = tls.inputStream.read(buf)
            if (read > 0) {
                val resp = String(buf, 0, read, Charsets.US_ASCII)
                if (resp.contains("HTTP/")) {
                    return@withContext LatencyResult(ip, (tlsMs * 10.0).roundToInt() / 10.0, family)
                }
            }
        } catch (_: Exception) {
        } finally {
            try { sslSocket?.close() } catch (_: Exception) {}
            try { rawSocket?.close() } catch (_: Exception) {}
        }
        null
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

    suspend fun runScan(paramsJson: String, emit: (JSONObject) -> Unit) = coroutineScope {
        val startedNs = System.nanoTime()
        try {
            val params = JSONObject(paramsJson)
            val templateStr = params.optString("template", DEFAULT_TEMPLATE)
            val mode = params.optString("mode", "auto")
            val count = params.optInt("count", 300).coerceIn(30, 800)
            val topCount = params.optInt("top", 10).coerceIn(1, 30)
            val concurrency = params.optInt("concurrency", 40).coerceIn(10, 60)
            val timeoutMs = params.optInt("timeout", 2200).coerceIn(1000, 4000)
            val includeMetrics = params.optBoolean("includeMetrics", true)

            val tpl = parseVlessTemplate(templateStr)
            val sslContext = createProbeSslContext()
            val sem = Semaphore(concurrency)

            var ipv6Supported: Boolean? = null
            val candidates: List<String> = when (mode) {
                "auto" -> {
                    emit(JSONObject().put("type", "status").put("phase", "detect").put("msg", "در حال تشخیص پشتیبانی سیم‌کارت از IPv6..."))
                    val probeV6 = generateRandomIps(CF_IPV6_CIDRS, 8, 6)
                    val probeResults = probeV6.map { ip ->
                        async {
                            sem.withPermit {
                                testIpLatency(sslContext, ip, tpl.port, tpl.sni, tpl.host, 1600)
                            }
                        }
                    }.awaitAll()
                    val v6Ok = probeResults.any { it != null }
                    ipv6Supported = v6Ok
                    if (v6Ok) {
                        emit(JSONObject().put("type", "status").put("ipv6Supported", true).put("msg", "IPv6 فعال است! اسکن ترکیبی آغاز شد..."))
                        val v4n = (count * 0.6).toInt()
                        generateRandomIps(CF_IPV4_CIDRS, v4n, 4) + generateRandomIps(CF_IPV6_CIDRS, count - v4n, 6)
                    } else {
                        emit(JSONObject().put("type", "status").put("ipv6Supported", false).put("msg", "IPv6 پاسخ نداد؛ تمرکز کامل روی IPv4..."))
                        generateRandomIps(CF_IPV4_CIDRS, count, 4)
                    }
                }
                "ipv4" -> generateRandomIps(CF_IPV4_CIDRS, count, 4)
                "ipv6" -> generateRandomIps(CF_IPV6_CIDRS, count, 6)
                else -> {
                    val half = count / 2
                    generateRandomIps(CF_IPV4_CIDRS, half, 4) + generateRandomIps(CF_IPV6_CIDRS, count - half, 6)
                }
            }

            emit(
                JSONObject()
                    .put("type", "status")
                    .put("phase", "stage1")
                    .put("msg", "مرحله ۱ از ۲: تست پینگ و TLS روی \${candidates.size} آیپی...")
            )

            val doneCount = AtomicInteger(0)
            val aliveCount = AtomicInteger(0)
            val alive = java.util.Collections.synchronizedList(mutableListOf<LatencyResult>())

            candidates.map { ip ->
                async {
                    sem.withPermit {
                        val res = testIpLatency(sslContext, ip, tpl.port, tpl.sni, tpl.host, timeoutMs)
                        val d = doneCount.incrementAndGet()
                        val a = if (res != null) {
                            alive.add(res)
                            aliveCount.incrementAndGet()
                        } else {
                            aliveCount.get()
                        }
                        if (d % 5 == 0 || d == candidates.size) {
                            emit(
                                JSONObject()
                                    .put("type", "progress")
                                    .put("stage", 1)
                                    .put("done", d)
                                    .put("total", candidates.size)
                                    .put("alive", a)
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
                        .put("msg", "هیچ آیپی سالمی پیدا نشد. اگر حالت روی IPv6 بود، حالت خودکار یا IPv4 را امتحان کنید.")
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
                    .put("msg", "مرحله ۲ از ۲: تست سرعت دانلود واقعی روی \${speedCandidates.size} آیپی برتر...")
            )

            val scored = mutableListOf<ScoredResult>()
            var bestSpeed = 0.0
            for ((idx, cand) in speedCandidates.withIndex()) {
                if (!currentCoroutineContext().isActive) return@coroutineScope
                emit(
                    JSONObject()
                        .put("type", "progress")
                        .put("stage", 2)
                        .put("done", idx)
                        .put("total", speedCandidates.size)
                        .put("alive", alive.size)
                        .put("currentIp", cand.ip)
                )
                val mbps = testIpSpeed(sslContext, cand.ip, tpl.port)
                if (mbps > bestSpeed) bestSpeed = mbps
                val score = ((mbps * 10.0 - cand.pingMs * 0.15) * 10.0).roundToInt() / 10.0
                val item = ScoredResult(
                    ip = cand.ip,
                    family = cand.family,
                    ping = cand.pingMs,
                    speed = mbps,
                    score = score,
                    config = buildVlessConfig(tpl, cand.ip, cand.pingMs, mbps, includeMetrics)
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
  );

  zip.file(
    'app/src/main/java/com/devcop/cfscanner/MainActivity.kt',
    `package com.devcop.cfscanner

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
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
  );

  zip.file('app/src/main/assets/scanner.html', buildScannerAssetHtml(templateUrl));

  zip.file(
    '.github/workflows/build-apk.yml',
    `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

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

      - name: Build debug APK
        run: gradle assembleDebug --no-daemon

      - name: Upload APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: cloudflare-vless-scanner-apk
          path: app/build/outputs/apk/debug/app-debug.apk
`,
  );

  zip.file(
    'README.md',
    `# اسکنر مستقیم کلودفلر برای اندروید (بدون Termux)

این پروژه یک اپلیکیشن کامل اندروید (Kotlin + Coroutines + WebView بومی) است که مستقیماً روی **اینترنت سیم‌کارت یا وای‌فای گوشی** با سوکت واقعی \`SSLSocket + SNI\` اسکن انجام می‌دهد و نیازی به Termux یا سرور خارجی ندارد.

## ساخت فایل APK آماده نصب (رایگان و بدون نیاز به Android Studio)

1. یک مخزن (Repository) جدید در **GitHub** بسازید.
2. تمام فایل‌ها و پوشه‌های داخل این ZIP (شامل پوشه مخفی \`.github/workflows/build-apk.yml\`) را در مخزن آپلود کنید.
3. وارد تب **Actions** در GitHub شوید، روی آخرین اجرا کلیک کنید و پس از اتمام ساخت (~2 دقیقه)، فایل \`cloudflare-vless-scanner-apk\` (\`app-debug.apk\`) را دانلود و روی گوشی نصب کنید.

## قابلیت‌ها
- تشخیص خودکار IPv6 روی سیم‌کارت و اسکن ترکیبی IPv4/IPv6
- تست واقعی TLS + SNI و تست سرعت دانلود روی \`speed.cloudflare.com\`
- تولید خودکار کانفیگ‌های آماده \`v2rayNG\` و دکمه باز کردن مستقیم \`v2rayNG\`
`,
  );

  return zip.generateAsync({ type: 'blob' });
}
