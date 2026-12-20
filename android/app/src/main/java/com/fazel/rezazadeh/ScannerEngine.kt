package com.fazel.rezazadeh

import android.net.Uri
import android.os.Build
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
import android.util.Base64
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
    const val DEFAULT_TEMPLATE = "vless://00000000-0000-0000-0000-000000000000@example.com:443?encryption=none&security=tls&type=ws#example"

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

    private val CF_RAY_RE = Regex("cf-ray:\\s*[^\\r\\n-]*-([A-Z]{3})", RegexOption.IGNORE_CASE)
    private val HTTP_STATUS_RE = Regex("^HTTP/\\d(?:\\.\\d)?\\s+(\\d{3})", RegexOption.IGNORE_CASE)

    private val CF_IPV4_SET = CF_IPV4_CIDRS.toSet()
    private val CF_IPV6_SET = CF_IPV6_CIDRS.toSet()

    private val CF_ERROR_STATUSES = setOf(403, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530)

    data class ParsedTemplate(
        val uuid: String,
        val port: Int,
        val query: String,
        val remark: String,
        val sni: String,
        val host: String,
        val path: String = "/",
        val type: String = "ws",
        val security: String = "tls"
    )

    data class LatencyResult(
        val ip: String,
        val pingMs: Double,
        val family: Int,
        val colo: String = "",
        val status: Int = 0,
        val wsOk: Boolean = false
    )

    data class ProbeOutcome(
        val ok: Boolean,
        val reason: String = "tls_failed",
        val result: LatencyResult? = null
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
        val testedAt: String,
        val wsOk: Boolean = false,
        val wsStatus: Int = 0,
        val verified: Boolean = false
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
            put("wsOk", wsOk)
            put("wsStatus", wsStatus)
            put("verified", verified)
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
        val rawPath = (uri.getQueryParameter("path") ?: "/").trim().replace("\r", "").replace("\n", "")
        val cleanPath = if (rawPath.startsWith("/")) rawPath else "/$rawPath"
        val type = (uri.getQueryParameter("type") ?: "ws").lowercase(Locale.US)
        val security = (uri.getQueryParameter("security") ?: "tls").lowercase(Locale.US)
        return ParsedTemplate(
            uuid = uri.userInfo ?: "",
            port = port,
            query = uri.encodedQuery ?: "",
            remark = decodedRemark,
            sni = sni,
            host = host,
            path = cleanPath,
            type = type,
            security = security
        )
    }

    private fun applyQueryOverrides(rawQuery: String, fpOverride: String, ensureWsAlpn: Boolean = true): String {
        val parts = if (rawQuery.isBlank()) mutableListOf() else rawQuery.split("&").filter { it.isNotEmpty() }.toMutableList()
        val cleanFp = fpOverride.trim().lowercase(Locale.US)
        if (cleanFp.isNotEmpty() && cleanFp in ALLOWED_FPS) {
            var found = false
            for (i in parts.indices) {
                if (parts[i].substringBefore("=") == "fp") {
                    parts[i] = "fp=${URLEncoder.encode(cleanFp, "UTF-8")}"
                    found = true
                    break
                }
            }
            if (!found) parts.add("fp=${URLEncoder.encode(cleanFp, "UTF-8")}")
        }
        if (ensureWsAlpn) {
            val hasAlpn = parts.any { it.substringBefore("=") == "alpn" }
            val isWs = parts.none { it.startsWith("type=") } || parts.any { it.equals("type=ws", ignoreCase = true) }
            val isTls = parts.none { it.startsWith("security=") } || parts.any { it.equals("security=tls", ignoreCase = true) }
            if (!hasAlpn && isWs && isTls) {
                parts.add("alpn=http%2F1.1")
            }
        }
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
        return "${(target shr 24) and 0xFF}.${(target shr 16) and 0xFF}.${(target shr 8) and 0xFF}.${target and 0xFF}"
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
        return "$before::$after"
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
        val formattedIp = if (ip.contains(":")) "[$ip]" else ip
        val remark = when {
            !includeMetrics || remarkFormat == "plain" -> tpl.remark
            remarkFormat == "compact" -> {
                val spd = if (speedMbps > 0) " · ${String.format(Locale.US, "%.1f", speedMbps)}M" else ""
                "$ip · ${pingMs.roundToInt()}ms$spd"
            }
            else -> {
                val speedPart = if (speedMbps > 0) " | ${String.format(Locale.US, "%.1f", speedMbps)}Mbps" else ""
                val jitterPart = if (jitterMs > 0) " | ±${jitterMs.roundToInt()}ms" else ""
                val lossPart = if (lossPct > 0) " | L${lossPct}%" else ""
                "${tpl.remark} | ${pingMs.roundToInt()}ms$jitterPart$lossPart$speedPart"
            }
        }
        val encodedRemark = URLEncoder.encode(remark, "UTF-8")
        return "vless://${tpl.uuid}@$formattedIp:$effectivePort?$effectiveQuery#$encodedRemark"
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

            val req = "HEAD / HTTP/1.1\r\nHost: $host\r\nConnection: close\r\nUser-Agent: Mozilla/5.0\r\n\r\n"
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

    private suspend fun probeStrictWsOrTls(
        sslContext: SSLContext,
        ip: String,
        port: Int,
        tpl: ParsedTemplate,
        timeoutMs: Int,
        strictMode: Boolean
    ): ProbeOutcome = withContext(Dispatchers.IO) {
        val family = if (ip.contains(":")) 6 else 4
        val isWs = tpl.type == "ws"
        var rawSocket: Socket? = null
        var sslSocket: SSLSocket? = null
        var secured = false
        try {
            val startNs = System.nanoTime()
            val s = Socket()
            rawSocket = s
            s.connect(InetSocketAddress(InetAddress.getByName(ip), port), timeoutMs)
            s.soTimeout = timeoutMs

            val tls = sslContext.socketFactory.createSocket(s, tpl.sni, port, true) as SSLSocket
            sslSocket = tls
            val params = tls.sslParameters
            if (tpl.sni.any { it.isLetter() }) {
                params.serverNames = listOf(SNIHostName(tpl.sni))
            }
            if (isWs && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    params.applicationProtocols = arrayOf("http/1.1")
                } catch (_: Throwable) {
                    // Ignore on older/OEM Conscrypt implementations
                }
            }
            tls.sslParameters = params
            tls.startHandshake()
            secured = true

            val tlsMs = (System.nanoTime() - startNs) / 1_000_000.0
            val req = if (isWs) {
                val keyBytes = ByteArray(16)
                SecureRandom().nextBytes(keyBytes)
                val wsKey = Base64.encodeToString(keyBytes, Base64.NO_WRAP)
                "GET ${tpl.path} HTTP/1.1\r\n" +
                    "Host: ${tpl.host}\r\n" +
                    "Upgrade: websocket\r\n" +
                    "Connection: Upgrade\r\n" +
                    "Sec-WebSocket-Key: $wsKey\r\n" +
                    "Sec-WebSocket-Version: 13\r\n" +
                    "User-Agent: Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36\r\n\r\n"
            } else {
                "HEAD / HTTP/1.1\r\nHost: ${tpl.host}\r\nConnection: close\r\nUser-Agent: Mozilla/5.0\r\n\r\n"
            }
            tls.outputStream.write(req.toByteArray(Charsets.US_ASCII))
            tls.outputStream.flush()

            val buf = ByteArray(2048)
            val read = tls.inputStream.read(buf)
            if (read <= 0) {
                return@withContext ProbeOutcome(false, "ws_rejected")
            }
            val resp = String(buf, 0, read, Charsets.US_ASCII)
            val status = HTTP_STATUS_RE.find(resp)?.groupValues?.getOrNull(1)?.toIntOrNull()
                ?: return@withContext ProbeOutcome(false, "ws_rejected")
            val colo = CF_RAY_RE.find(resp)?.groupValues?.getOrNull(1)?.uppercase(Locale.US) ?: ""
            val isCfErr = status in CF_ERROR_STATUSES || resp.contains("error code: 10", ignoreCase = true)
            val wsOk = isWs && status == 101 && resp.contains("upgrade: websocket", ignoreCase = true)
            val rttMs = (System.nanoTime() - startNs) / 1_000_000.0

            if (strictMode) {
                if (isCfErr) return@withContext ProbeOutcome(false, "cf_error")
                if (isWs && !wsOk) return@withContext ProbeOutcome(false, "ws_rejected")
            } else if (isCfErr && status >= 520) {
                return@withContext ProbeOutcome(false, "cf_error")
            }
            val measured = if (isWs) minOf(rttMs, tlsMs * 2.5) else tlsMs
            return@withContext ProbeOutcome(
                true,
                "ok",
                LatencyResult(ip, (measured * 10.0).roundToInt() / 10.0, family, colo, status, wsOk)
            )
        } catch (_: Throwable) {
            return@withContext ProbeOutcome(false, if (secured) "ws_rejected" else "tls_failed")
        } finally {
            try { sslSocket?.close() } catch (_: Exception) {}
            try { rawSocket?.close() } catch (_: Exception) {}
        }
    }

    private suspend fun measureStability(
        sslContext: SSLContext,
        ip: String,
        port: Int,
        tpl: ParsedTemplate,
        timeoutMs: Int,
        strictMode: Boolean,
        initialPing: Double
    ): StabilityResult {
        val pings = mutableListOf(initialPing)
        var fails = 0
        val extra = if (strictMode) 3 else 2
        repeat(extra) {
            val out = probeStrictWsOrTls(sslContext, ip, port, tpl, timeoutMs, strictMode)
            if (out.ok && out.result != null) pings.add(out.result.pingMs) else fails++
        }
        val avg = (pings.average() * 10.0).roundToInt() / 10.0
        val jitter = if (pings.size > 1) {
            val diffs = (1 until pings.size).map { abs(pings[it] - pings[it - 1]) }
            (diffs.average() * 10.0).roundToInt() / 10.0
        } else {
            0.0
        }
        val loss = ((fails * 100.0) / (extra + 1).toDouble()).roundToInt()
        return StabilityResult(avg, jitter, loss)
    }

    private suspend fun testIpSpeed(
        sslContext: SSLContext,
        ip: String,
        port: Int,
        maxDurationMs: Long = 3200L,
        fallbackHost: String = ""
    ): Double = withContext(Dispatchers.IO) {
        val targets = linkedSetOf(
            "speed.cloudflare.com" to "/__down?bytes=2000000",
            "cdnjs.cloudflare.com" to "/ajax/libs/three.js/r128/three.min.js"
        )
        val cleanFallback = fallbackHost.trim()
        if (cleanFallback.isNotEmpty() && HOSTNAME_RE.matches(cleanFallback)) {
            targets.add(cleanFallback to "/")
        }
        for ((sniHost, reqPath) in targets) {
            val mbps = runSingleSpeedProbe(sslContext, ip, port, sniHost, reqPath, maxDurationMs)
            if (mbps > 0.0) return@withContext mbps
        }
        0.0
    }

    private suspend fun runSingleSpeedProbe(
        sslContext: SSLContext,
        ip: String,
        port: Int,
        sniHost: String,
        reqPath: String,
        maxDurationMs: Long
    ): Double = withContext(Dispatchers.IO) {
        var rawSocket: Socket? = null
        var sslSocket: SSLSocket? = null
        try {
            val s = Socket()
            rawSocket = s
            s.connect(InetSocketAddress(InetAddress.getByName(ip), port), 2800)
            s.soTimeout = 2800

            val tls = sslContext.socketFactory.createSocket(s, sniHost, port, true) as SSLSocket
            sslSocket = tls
            val params = tls.sslParameters
            params.serverNames = listOf(SNIHostName(sniHost))
            tls.sslParameters = params
            tls.startHandshake()

            val req = "GET $reqPath HTTP/1.1\r\nHost: $sniHost\r\nConnection: close\r\nUser-Agent: Mozilla/5.0\r\n\r\n"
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
                    matchState == 0 && b == '\r'.code -> 1
                    matchState == 1 && b == '\n'.code -> 2
                    matchState == 2 && b == '\r'.code -> 3
                    matchState == 3 && b == '\n'.code -> 4
                    else -> 0
                }
                if (matchState == 4) break
            }

            val headers = headerBuf.toString("US-ASCII")
            val statusLine = headers.substringBefore("\r\n")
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
        } catch (_: Throwable) {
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
            val strictMode = params.optBoolean("strictMode", true)

            val sslContext = createProbeSslContext()
            val firstOut = probeStrictWsOrTls(sslContext, ip, effectivePort, tpl, timeoutMs, strictMode)
            val first = firstOut.result
                ?: return@withContext JSONObject()
                    .put("type", "probeResult")
                    .put("ok", false)
                    .put("msg", if (firstOut.reason == "ws_rejected") "هندشیک WebSocket (101) رد شد." else "آیپی پاسخ نداد یا TLS برقرار نشد.")

            val stability = if (stabilityCheck) {
                measureStability(sslContext, ip, effectivePort, tpl, timeoutMs, strictMode, first.pingMs)
            } else {
                StabilityResult(first.pingMs, 0.0, 0)
            }
            val mbps = testIpSpeed(sslContext, ip, effectivePort, fallbackHost = tpl.sni)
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
                testedAt = nowIsoUtc(),
                wsOk = first.wsOk,
                wsStatus = first.status,
                verified = strictMode && (tpl.type != "ws" || first.wsOk) && stability.loss <= 34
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
            customRaw.split(Regex("[\\n,\\s;]+")).take(30).forEach { raw ->
                val clean = raw.trim().lowercase(Locale.US)
                if (clean.contains(".") && HOSTNAME_RE.matches(clean) && !clean.endsWith(".local")) {
                    hosts.add(clean)
                }
            }
            hosts.addAll(FREE_SNI_HOSTS)

            val poolV4 = COUNTRY_V4[country] ?: CF_IPV4_CIDRS
            val sslContext = createProbeSslContext()
            emit(JSONObject().put("type", "sniStatus").put("msg", "در حال انتخاب آیپی سالم کلودفلر..."))
            val probeSnis = listOf(
                "cdnjs.cloudflare.com",
                "www.cloudflare.com",
                "one.one.one.one",
                "speed.cloudflare.com",
                "developers.cloudflare.com"
            )
            var edgeIp = ""
            val fallbackEdges = generateRandomIps(poolV4, 12, 4) + listOf(
                "104.16.132.229", "104.18.2.161", "162.159.135.42", "172.64.155.209", "188.114.96.3"
            )
            outer@ for (cand in fallbackEdges) {
                for (probeSni in probeSnis.take(2)) {
                    if (testIpLatency(sslContext, cand, port, probeSni, probeSni, 1600) != null) {
                        edgeIp = cand
                        break@outer
                    }
                }
            }
            if (edgeIp.isEmpty()) edgeIp = fallbackEdges.firstOrNull() ?: "104.16.132.229"

            emit(
                JSONObject()
                    .put("type", "sniStatus")
                    .put("msg", "تست زنده ${hosts.size} دامنه روی $edgeIp...")
                    .put("edgeIp", edgeIp)
                    .put("total", hosts.size)
            )
            val sem = Semaphore(12)
            val alive = AtomicInteger(0)
            val tested = AtomicInteger(0)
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
                        emit(
                            JSONObject()
                                .put("type", "sniProgress")
                                .put("done", tested.incrementAndGet())
                                .put("total", hosts.size)
                        )
                    }
                }
            }.awaitAll()
            emit(JSONObject().put("type", "sniDone").put("msg", "جست‌وجو تمام شد: ${alive.get()} دامنه سالم پیدا شد."))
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
            val strictMode = params.optBoolean("strictMode", true)
            val minSpeedMbps = params.optDouble("minSpeedMbps", 0.0).coerceIn(0.0, 50.0)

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
                    .put("msg", "مرحله ۱ از ۲: تست سخت‌گیرانه TLS + WebSocket روی پورت $effectivePort برای ${candidates.size} آیپی...")
            )

            val doneCount = AtomicInteger(0)
            val aliveCount = AtomicInteger(0)
            val tlsFailed = AtomicInteger(0)
            val wsRejected = AtomicInteger(0)
            val cfError = AtomicInteger(0)
            val highLoss = AtomicInteger(0)
            val lowSpeed = AtomicInteger(0)
            val passedCount = AtomicInteger(0)
            val bestPingBits = java.util.concurrent.atomic.AtomicLong(java.lang.Double.doubleToLongBits(99999.0))
            val alive = java.util.Collections.synchronizedList(mutableListOf<LatencyResult>())

            fun buildDiag(): JSONObject = JSONObject()
                .put("total", candidates.size)
                .put("tlsFailed", tlsFailed.get())
                .put("wsRejected", wsRejected.get())
                .put("cfError", cfError.get())
                .put("highLoss", highLoss.get())
                .put("lowSpeed", lowSpeed.get())
                .put("passed", passedCount.get())

            candidates.map { ip ->
                async {
                    sem.withPermit {
                        val out = probeStrictWsOrTls(sslContext, ip, effectivePort, tpl, timeoutMs, strictMode)
                        val res = out.result
                        val d = doneCount.incrementAndGet()
                        val a = if (out.ok && res != null) {
                            alive.add(res)
                            while (true) {
                                val prevBits = bestPingBits.get()
                                val prevVal = java.lang.Double.longBitsToDouble(prevBits)
                                if (res.pingMs >= prevVal) break
                                if (bestPingBits.compareAndSet(prevBits, java.lang.Double.doubleToLongBits(res.pingMs))) break
                            }
                            aliveCount.incrementAndGet()
                        } else {
                            when (out.reason) {
                                "ws_rejected" -> wsRejected.incrementAndGet()
                                "cf_error" -> cfError.incrementAndGet()
                                else -> tlsFailed.incrementAndGet()
                            }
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
                                    .put("diagnostics", buildDiag())
                            )
                        }
                    }
                }
            }.awaitAll()

            if (alive.isEmpty()) {
                val diagMsg = when {
                    tlsFailed.get() >= candidates.size ->
                        "هیچ اتصال TLS برقرار نشد (احتمالاً SNI قالب روی نت سیم‌کارت محدود شده یا اینترنت قطع است). حالت سخت‌گیرانه یا SNI قالب را تغییر دهید."
                    wsRejected.get() > tlsFailed.get() ->
                        "TLS برقرار شد ولی هندشیک WebSocket (101) رد شد. مقدار Path/Host/SNI قالب یا پورت را بررسی کنید."
                    else ->
                        "هیچ آیپی از تست واقعی WebSocket (101) / TLS عبور نکرد. لینک قالب، SNI یا پورت را بررسی کنید."
                }
                emit(
                    JSONObject()
                        .put("type", "done")
                        .put("msg", diagMsg)
                        .put("totalScanned", candidates.size)
                        .put("aliveCount", 0)
                        .put("elapsedMs", (System.nanoTime() - startedNs) / 1_000_000L)
                        .put("diagnostics", buildDiag())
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
                    .put("msg", "مرحله ۲ از ۲: تست سرعت دانلود و پایداری روی ${speedCandidates.size} آیپی تأییدشده...")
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
                        .put("diagnostics", buildDiag())
                )
                val stability = if (stabilityCheck) {
                    measureStability(sslContext, cand.ip, effectivePort, tpl, timeoutMs, strictMode, cand.pingMs)
                } else {
                    StabilityResult(cand.pingMs, 0.0, 0)
                }
                if (strictMode && stability.loss > 34) {
                    highLoss.incrementAndGet()
                    continue
                }
                val mbps = testIpSpeed(sslContext, cand.ip, effectivePort, fallbackHost = tpl.sni)
                if (strictMode && minSpeedMbps > 0.0 && mbps < minSpeedMbps) {
                    lowSpeed.incrementAndGet()
                    continue
                }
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
                    testedAt = nowIsoUtc(),
                    wsOk = cand.wsOk,
                    wsStatus = cand.status,
                    verified = strictMode && (tpl.type != "ws" || cand.wsOk) && stability.loss <= 34
                )
                scored.add(item)
                passedCount.incrementAndGet()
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
                        .put("diagnostics", buildDiag())
                )
            }

            val best = scored.sortedByDescending { it.score }.take(topCount)
            val arr = JSONArray()
            best.forEach { arr.put(it.toJson()) }

            emit(
                JSONObject()
                    .put("type", "done")
                    .put("msg", "اسکن تمام شد. ${best.size} آیپی تأییدشده واقعی آماده اتصال با VPN داخلی و v2rayNG هستند.")
                    .put("totalScanned", candidates.size)
                    .put("aliveCount", alive.size)
                    .put("elapsedMs", (System.nanoTime() - startedNs) / 1_000_000L)
                    .put("ipv6Supported", ipv6Supported ?: JSONObject.NULL)
                    .put("diagnostics", buildDiag())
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
