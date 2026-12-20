package com.fazel.rezazadeh

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.TrafficStats
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.Process
import androidx.core.app.NotificationCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class XrayVpnService : VpnService() {
    companion object {
        const val ACTION_START = "com.fazel.rezazadeh.VPN_START"
        const val ACTION_STOP = "com.fazel.rezazadeh.VPN_STOP"
        const val EXTRA_PAYLOAD = "vpn_payload"

        private const val CHANNEL_ID = "xray_vpn_channel"
        private const val NOTIF_ID = 4201

        @Volatile
        var currentState: JSONObject = JSONObject()
            .put("status", "disconnected")
            .put("activeConfigId", "")
            .put("activeName", "")
            .put("activeEndpoint", "")
            .put("activeProtocol", "")
            .put("uploadBps", 0)
            .put("downloadBps", 0)
            .put("totalUpBytes", 0)
            .put("totalDownBytes", 0)
            .put("tunnelPingMs", JSONObject.NULL)
            .put("connectedSinceMs", JSONObject.NULL)
            .put("failoverCount", 0)
            .put("lastError", JSONObject.NULL)
            .put("coreAvailable", false)

        @Volatile
        var stateListener: ((JSONObject) -> Unit)? = null

        fun updateState(block: JSONObject.() -> Unit) {
            val next = JSONObject(currentState.toString())
            next.block()
            currentState = next
            stateListener?.invoke(next)
        }
    }

    private data class QueuedConfig(
        val id: String,
        val name: String,
        val endpoint: String,
        val protocol: String,
        val configJson: String
    )

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var monitorJob: Job? = null
    private var tunInterface: ParcelFileDescriptor? = null
    private var coreController: Any? = null

    private var failoverQueue: List<QueuedConfig> = emptyList()
    private var currentQueueIndex = 0
    private var autoFailover = true
    private var failoverIntervalSec = 20
    private var failoverMaxErrors = 3
    private var testUrl = "https://www.gstatic.com/generate_204"
    private var splitMode = "all"
    private var splitPackages: List<String> = emptyList()
    private var failoverCount = 0
    private var connectedSinceMs = 0L

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        ensureGeoAssets()
        XrayCoreBridge.initCoreEnv(filesDir.absolutePath)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopTunnel()
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_START -> {
                val payloadRaw = intent.getStringExtra(EXTRA_PAYLOAD) ?: ""
                if (payloadRaw.isBlank()) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                startForegroundSafe("در حال برقراری اتصال VPN...")
                serviceScope.launch {
                    handleStartPayload(payloadRaw)
                }
                return START_STICKY
            }
        }
        return START_NOT_STICKY
    }

    override fun onRevoke() {
        stopTunnel()
        super.onRevoke()
    }

    override fun onDestroy() {
        stopTunnel()
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun handleStartPayload(payloadRaw: String) {
        try {
            val payload = JSONObject(payloadRaw)
            val settings = payload.optJSONObject("settings") ?: JSONObject()
            autoFailover = settings.optBoolean("autoFailover", true)
            failoverIntervalSec = settings.optInt("failoverIntervalSec", 20).coerceIn(10, 120)
            failoverMaxErrors = settings.optInt("failoverMaxErrors", 3).coerceIn(1, 10)
            testUrl = settings.optString("testUrl", "https://www.gstatic.com/generate_204")
                .ifBlank { "https://www.gstatic.com/generate_204" }
            splitMode = settings.optString("splitMode", "all")
            val pkgsArr = settings.optJSONArray("splitPackages") ?: JSONArray()
            splitPackages = (0 until pkgsArr.length()).mapNotNull { i ->
                pkgsArr.optString(i).takeIf { it.isNotBlank() }
            }

            val qArr = payload.optJSONArray("failoverQueue") ?: JSONArray()
            val list = mutableListOf<QueuedConfig>()
            for (i in 0 until qArr.length()) {
                val item = qArr.optJSONObject(i) ?: continue
                val cfg = item.optString("configJson")
                if (cfg.isBlank()) continue
                list.add(
                    QueuedConfig(
                        id = item.optString("id"),
                        name = item.optString("name", "Config"),
                        endpoint = item.optString("endpoint"),
                        protocol = item.optString("protocol", "vless"),
                        configJson = cfg
                    )
                )
            }
            if (list.isEmpty()) {
                list.add(
                    QueuedConfig(
                        id = payload.optString("activeId"),
                        name = payload.optString("activeName", "Xray Config"),
                        endpoint = payload.optString("activeEndpoint"),
                        protocol = payload.optString("activeProtocol", "vless"),
                        configJson = payload.optString("configJson")
                    )
                )
            }
            failoverQueue = list
            currentQueueIndex = 0
            failoverCount = 0

            val first = failoverQueue[0]
            connectConfig(first, isFailover = false)
        } catch (e: Exception) {
            failAndStop(e.message ?: "خطا در خواندن پیکربندی VPN.")
        }
    }

    private fun connectConfig(
        cfg: QueuedConfig,
        isFailover: Boolean,
        attemptsRemaining: Int = failoverQueue.size
    ) {
        val hasCore = XrayCoreBridge.isAvailable()
        if (!hasCore) {
            failAndStop("هسته Xray-core (libv2ray.aar) در این بیلد وجود ندارد.")
            return
        }

        stopActiveCoreOnly()

        updateState {
            put("status", if (isFailover) "reconnecting" else "connecting")
            put("activeConfigId", cfg.id)
            put("activeName", cfg.name)
            put("activeEndpoint", cfg.endpoint)
            put("activeProtocol", cfg.protocol)
            put("failoverCount", failoverCount)
            put("lastError", JSONObject.NULL)
            put("coreAvailable", true)
            put("coreVersion", XrayCoreBridge.getVersion())
        }
        updateNotification(if (isFailover) "جابه‌جایی به ${cfg.name}..." else "اتصال به ${cfg.name}...")

        val tun = establishTun()
        if (tun == null) {
            failAndStop("ایجاد رابط TUN سیستم‌عامل ناموفق بود.")
            return
        }
        tunInterface = tun

        val controller = XrayCoreBridge.createController(
            onProtect = { fd -> protect(fd) }
        ) { _, msg ->
            if (!msg.isNullOrBlank() && msg.contains("error", ignoreCase = true)) {
                updateState { put("lastError", msg.take(140)) }
            }
        }
        if (controller == null) {
            failAndStop("راه‌اندازی CoreController ناموفق بود.")
            return
        }
        coreController = controller

        val safeConfigJson = sanitizeGeoRulesIfMissing(cfg.configJson)
        val startRes = XrayCoreBridge.startLoop(controller, safeConfigJson, tun.fd)
        if (startRes.isFailure) {
            val err = startRes.exceptionOrNull()?.message ?: "خطا در شروع هسته Xray-core."
            if (attemptsRemaining > 1) {
                currentQueueIndex = (currentQueueIndex + 1) % failoverQueue.size
                failoverCount++
                connectConfig(
                    failoverQueue[currentQueueIndex],
                    isFailover = true,
                    attemptsRemaining = attemptsRemaining - 1
                )
                return
            }
            failAndStop(err)
            return
        }

        connectedSinceMs = System.currentTimeMillis()
        updateState {
            put("status", "connected")
            put("connectedSinceMs", connectedSinceMs)
            put("failoverCount", failoverCount)
            put("lastError", JSONObject.NULL)
            put("coreAvailable", true)
        }
        updateNotification("متصل به ${cfg.name}")
        startMonitorLoop(cfg)
    }

    private fun establishTun(): ParcelFileDescriptor? {
        return try {
            val builder = Builder()
                .setSession("CF-Scanner-Xray")
                .setMtu(1500)
                .addAddress("10.233.233.1", 30)
                .addRoute("0.0.0.0", 0)
                .addDnsServer("1.1.1.1")
                .addDnsServer("8.8.8.8")

            if (splitMode == "include" && splitPackages.isNotEmpty()) {
                for (pkg in splitPackages) {
                    if (pkg == packageName) continue
                    try { builder.addAllowedApplication(pkg) } catch (_: Exception) {}
                }
            } else {
                try { builder.addDisallowedApplication(packageName) } catch (_: Exception) {}
                if (splitMode == "exclude") {
                    for (pkg in splitPackages) {
                        if (pkg == packageName) continue
                        try { builder.addDisallowedApplication(pkg) } catch (_: Exception) {}
                    }
                }
            }
            builder.establish()
        } catch (_: Exception) {
            null
        }
    }

    private fun startMonitorLoop(activeCfg: QueuedConfig) {
        monitorJob?.cancel()
        monitorJob = serviceScope.launch {
            val uid = Process.myUid()
            var prevTx = TrafficStats.getUidTxBytes(uid).coerceAtLeast(0L)
            var prevRx = TrafficStats.getUidRxBytes(uid).coerceAtLeast(0L)
            var totalUp = 0L
            var totalDown = 0L
            var elapsedSec = 0
            var consecutiveErrors = 0
            var latestPing: Long? = null

            while (isActive && coreController != null) {
                delay(1000L)
                elapsedSec++

                val curTx = TrafficStats.getUidTxBytes(uid).coerceAtLeast(0L)
                val curRx = TrafficStats.getUidRxBytes(uid).coerceAtLeast(0L)
                val upBps = (curTx - prevTx).coerceAtLeast(0L)
                val downBps = (curRx - prevRx).coerceAtLeast(0L)
                prevTx = curTx
                prevRx = curRx
                totalUp += upBps
                totalDown += downBps

                if (elapsedSec == 2 || elapsedSec % failoverIntervalSec == 0) {
                    val delayMs = XrayCoreBridge.measureActiveDelay(coreController, testUrl)
                    if (delayMs > 0) {
                        latestPing = delayMs
                        consecutiveErrors = 0
                    } else {
                        consecutiveErrors++
                        if (autoFailover && consecutiveErrors >= failoverMaxErrors && failoverQueue.size > 1) {
                            currentQueueIndex = (currentQueueIndex + 1) % failoverQueue.size
                            failoverCount++
                            connectConfig(
                                failoverQueue[currentQueueIndex],
                                isFailover = true,
                                attemptsRemaining = failoverQueue.size - 1
                            )
                            return@launch
                        }
                    }
                }

                updateState {
                    put("uploadBps", upBps)
                    put("downloadBps", downBps)
                    put("totalUpBytes", totalUp)
                    put("totalDownBytes", totalDown)
                    put("tunnelPingMs", latestPing ?: JSONObject.NULL)
                    put("failoverCount", failoverCount)
                }

                if (elapsedSec % 3 == 0) {
                    val pingStr = if (latestPing != null) "${latestPing}ms" else "—"
                    updateNotification("${activeCfg.name} · $pingStr · ↓${formatRate(downBps)}")
                }
            }
        }
    }

    private fun stopActiveCoreOnly() {
        monitorJob?.cancel()
        monitorJob = null
        XrayCoreBridge.stopLoop(coreController)
        coreController = null
        try { tunInterface?.close() } catch (_: Exception) {}
        tunInterface = null
    }

    private fun stopTunnel() {
        stopActiveCoreOnly()
        connectedSinceMs = 0L
        updateState {
            put("status", "disconnected")
            put("uploadBps", 0)
            put("downloadBps", 0)
            put("tunnelPingMs", JSONObject.NULL)
            put("connectedSinceMs", JSONObject.NULL)
            put("lastError", JSONObject.NULL)
            put("coreAvailable", XrayCoreBridge.isAvailable())
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
        } catch (_: Exception) {}
    }

    private fun failAndStop(message: String) {
        stopActiveCoreOnly()
        updateState {
            put("status", "error")
            put("uploadBps", 0)
            put("downloadBps", 0)
            put("tunnelPingMs", JSONObject.NULL)
            put("connectedSinceMs", JSONObject.NULL)
            put("lastError", message)
            put("coreAvailable", XrayCoreBridge.isAvailable())
        }
        stopSelf()
    }

    private fun hasValidGeoFile(name: String): Boolean {
        val f = File(filesDir, name)
        return f.exists() && f.length() > 10_000L
    }

    private fun sanitizeGeoRulesIfMissing(rawJson: String): String {
        val hasGeoIp = hasValidGeoFile("geoip.dat")
        val hasGeoSite = hasValidGeoFile("geosite.dat")
        if (hasGeoIp && hasGeoSite) return rawJson
        return try {
            val root = JSONObject(rawJson)
            val routing = root.optJSONObject("routing")
            val rules = routing?.optJSONArray("rules")
            if (rules != null) {
                val filtered = JSONArray()
                for (i in 0 until rules.length()) {
                    val rule = rules.optJSONObject(i) ?: continue
                    val domains = rule.optJSONArray("domain")
                    val ips = rule.optJSONArray("ip")
                    val needsSite = !hasGeoSite && domains != null && (0 until domains.length()).any {
                        domains.optString(it).startsWith("geosite:")
                    }
                    val needsIp = !hasGeoIp && ips != null && (0 until ips.length()).any {
                        ips.optString(it).startsWith("geoip:") && ips.optString(it) != "geoip:private"
                    }
                    if (!needsSite && !needsIp) filtered.put(rule)
                }
                routing.put("rules", filtered)
            }
            val dns = root.optJSONObject("dns")
            val servers = dns?.optJSONArray("servers")
            if (!hasGeoSite && servers != null) {
                val cleanServers = JSONArray()
                for (i in 0 until servers.length()) {
                    val entry = servers.opt(i)
                    if (entry is JSONObject) {
                        val domains = entry.optJSONArray("domains")
                        val usesGeoSite = domains != null && (0 until domains.length()).any {
                            domains.optString(it).startsWith("geosite:")
                        }
                        if (!usesGeoSite) cleanServers.put(entry)
                    } else {
                        cleanServers.put(entry)
                    }
                }
                dns.put("servers", cleanServers)
            }
            root.toString()
        } catch (_: Exception) {
            rawJson
        }
    }

    private fun ensureGeoAssets() {
        val names = listOf("geoip.dat", "geosite.dat")
        for (name in names) {
            try {
                val outFile = File(filesDir, name)
                if (outFile.exists() && outFile.length() > 10_000L) continue
                assets.open(name).use { input ->
                    FileOutputStream(outFile).use { output ->
                        input.copyTo(output)
                    }
                }
            } catch (_: Exception) {
                // Geo assets are downloaded during GitHub Actions build
            }
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val ch = NotificationChannel(
                CHANNEL_ID,
                "اتصال VPN داخلی Xray",
                NotificationManager.IMPORTANCE_LOW
            )
            nm.createNotificationChannel(ch)
        }
    }

    private fun buildNotification(text: String): Notification {
        val openIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val stopIntent = PendingIntent.getService(
            this, 1,
            Intent(this, XrayVpnService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle("اسکنر و VPN کلودفلر")
            .setContentText(text)
            .setContentIntent(openIntent)
            .setOngoing(true)
            .addAction(0, "قطع اتصال", stopIntent)
            .build()
    }

    private fun startForegroundSafe(text: String) {
        val notif = buildNotification(text)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIF_ID, notif)
        }
    }

    private fun updateNotification(text: String) {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_ID, buildNotification(text))
        } catch (_: Exception) {}
    }

    private fun formatRate(bps: Long): String {
        return when {
            bps < 1024L -> "${bps}B/s"
            bps < 1024L * 1024L -> "${bps / 1024L}KB/s"
            else -> String.format("%.1fMB/s", bps / (1024.0 * 1024.0))
        }
    }
}
