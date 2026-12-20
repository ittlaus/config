package com.devcop.cfscanner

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
    const val DEFAULT_TEMPLATE = "vless://5cb9a8d2-0e5b-46f6-8b0a-f605d1971761@[2a06:98c1:3100::fdc5]:443?path=%2Fstream%2FDEVCOP%2Ff605d1971761%3Fed%3D2048&security=tls&encryption=none&insecure=0&host=muro-xp6d.tafe-fpgx46.workers.dev&fp=android&type=ws&allowInsecure=0&sni=muro-xp6d.tafe-fpgx46.workers.dev#Dev.Cop+%7C+CF-Direct+%7C+fazel"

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
        val formattedIp = if (ip.contains(":")) "[$ip]" else ip
        val remark = if (includeMetrics) {
            val speedPart = if (speedMbps > 0) " | ${String.format(java.util.Locale.US, "%.1f", speedMbps)}Mbps" else ""
            "${tpl.remark} | ${pingMs.roundToInt()}ms$speedPart"
        } else {
            tpl.remark
        }
        val encodedRemark = URLEncoder.encode(remark, "UTF-8")
        return "vless://${tpl.uuid}@$formattedIp:${tpl.port}?${tpl.query}#$encodedRemark"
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

            val req = "GET /__down?bytes=2000000 HTTP/1.1\r\nHost: speed.cloudflare.com\r\nConnection: close\r\nUser-Agent: Mozilla/5.0\r\n\r\n"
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
                    .put("msg", "مرحله ۱ از ۲: تست پینگ و TLS روی ${candidates.size} آیپی...")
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
                    .put("msg", "مرحله ۲ از ۲: تست سرعت دانلود واقعی روی ${speedCandidates.size} آیپی برتر...")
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
                    .put("msg", "اسکن تمام شد. ${best.size} کانفیگ برتر آماده کپی و ایمپورت هستند.")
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
