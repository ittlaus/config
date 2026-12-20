import JSZip from 'jszip';
import { ANDROID_V231_OVERRIDES } from './androidGenerated';

function escapeKotlinString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n');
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
        versionCode = 6
        versionName = "2.3.1"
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
        webView.loadUrl("https://appassets.androidplatform.net/index.html")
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
          name: Cloudflare Scanner & Xray VPN v2.3.1 (com.fazel.rezazadeh)
          prerelease: false
          make_latest: true
          files: |
            app/build/outputs/apk/debug/app-debug.apk
            app/build/outputs/bundle/release/*.aab
            app/build/outputs/apk/release/*.apk
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
`,

    'README.md': `# اسکنر کلودفلر و VPN Xray v2.3.1 (\`com.fazel.rezazadeh\`)

پروژه اندروید شامل رابط فعلی اسکنر و VPN، خلاصه نتایج، Kotlin و WebView بومی با شناسه بسته \`com.fazel.rezazadeh\`، آماده انتشار در **مایکت (APK)** و **گوگل پلی (AAB)**.

## امضای نسخه انتشار (Release Keystore) در GitHub Secrets

برای دریافت فایل‌های امضاشده رسمی (لازم برای آپلود در مایکت و گوگل پلی)، در تنظیمات مخزن GitHub بخش **Secrets → Actions** این ۴ متغیر را تعریف کنید:
- \`KEYSTORE_BASE64\`: محتوای base64 فایل \`.jks\` شما
- \`KEYSTORE_PASSWORD\`: رمز keystore
- \`KEY_ALIAS\`: نام alias کلید
- \`KEY_PASSWORD\`: رمز کلید

پس از اجرای Actions، در بخش **Releases → \`v2.3.1\`** این خروجی‌ها تولید می‌شوند:
- \`app-release.apk\`: نسخه ریلیز امضاشده برای **نصب مستقیم روی گوشی** و آپلود در **مایکت** (اگر قبلاً \`app-debug.apk\` نصب داشتید، ابتدا آن را حذف کنید).
- \`app-release.aab\`: آپلود در **Google Play Console**
- \`app-debug.apk\`: فقط نسخه تست پشتیبان
`,
  };
  Object.assign(files, ANDROID_V231_OVERRIDES);
  files['app/src/main/java/com/fazel/rezazadeh/ScannerEngine.kt'] =
    ANDROID_V231_OVERRIDES['app/src/main/java/com/fazel/rezazadeh/ScannerEngine.kt'].replace(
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

  const appUrl = new URL('/', window.location.href);
  const appResponse = await fetch(appUrl);
  if (!appResponse.ok) {
    throw new Error(`Could not load the current web app (${appResponse.status}).`);
  }
  let appHtml = await appResponse.text();
  if (appHtml.includes('/src/main.tsx')) {
    throw new Error('Download the Android package from a production build of the app.');
  }

  const templateState = JSON.stringify(JSON.stringify({ template: templateUrl.trim() }));
  appHtml = appHtml.replace(
    '</head>',
    `<script>localStorage.setItem('cf_vless_scanner_settings_v3', ${templateState});</script></head>`,
  );
  zip.file('app/src/main/assets/index.html', appHtml);

  const appAssetPaths = new Set([
    '/manifest.webmanifest',
    '/favicon.ico',
    '/icon.svg',
    '/apple-touch-icon.png',
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    '/pwa-maskable-512x512.png',
    '/sw.js',
  ]);
  const htmlAssetPattern = /(?:src|href)=["']([^"']+)["']/g;
  for (const match of appHtml.matchAll(htmlAssetPattern)) {
    const url = new URL(match[1], appUrl);
    if (url.origin === appUrl.origin && url.pathname !== '/') {
      appAssetPaths.add(url.pathname);
    }
  }

  const pendingAssetPaths = [...appAssetPaths];
  const addedAssetPaths = new Set<string>();
  while (pendingAssetPaths.length > 0) {
    const assetPath = pendingAssetPaths.pop()!;
    if (addedAssetPaths.has(assetPath)) continue;
    addedAssetPaths.add(assetPath);

    const assetUrl = new URL(assetPath, appUrl);
    const response = await fetch(assetUrl);
    if (!response.ok) {
      if (['/sw.js'].includes(assetPath)) continue;
      throw new Error(`Could not include app asset ${assetPath} (${response.status}).`);
    }
    const content = await response.arrayBuffer();
    zip.file(`app/src/main/assets${assetPath}`, content);

    if (/\.(?:js|css)$/i.test(assetPath)) {
      const source = new TextDecoder().decode(content);
      const nestedAssetPattern = /["'(]((?:\/|\.\/)[^"'()?#]+?\.(?:js|css|woff2?|svg|png))["')]/g;
      for (const nestedMatch of source.matchAll(nestedAssetPattern)) {
        const nestedUrl = new URL(nestedMatch[1], assetUrl);
        if (nestedUrl.origin === appUrl.origin && !addedAssetPaths.has(nestedUrl.pathname)) {
          pendingAssetPaths.push(nestedUrl.pathname);
        }
      }
    }
  }

  if (iconBytes) {
    zip.file('app/src/main/res/drawable/ic_launcher.png', iconBytes);
  }

  return zip.generateAsync({ type: 'blob' });
}
