package com.fazel.rezazadeh

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    companion object {
        private const val APP_ASSET_HOST = "appassets.androidplatform.net"
    }

    private lateinit var webView: WebView
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    @Volatile
    private var scanJob: Job? = null
    @Volatile
    private var pendingVpnPayload: String? = null

    private val vpnConsentLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val payload = pendingVpnPayload
        pendingVpnPayload = null
        if (result.resultCode == Activity.RESULT_OK && !payload.isNullOrBlank()) {
            launchVpnService(payload)
        } else {
            emitVpnState(
                JSONObject(XrayVpnService.currentState.toString())
                    .put("status", "disconnected")
                    .put("lastError", "مجوز VPN توسط کاربر رد شد.")
            )
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        XrayCoreBridge.initCoreEnv(filesDir.absolutePath)
        XrayVpnService.updateState {
            put("coreAvailable", XrayCoreBridge.isAvailable())
            put("coreVersion", XrayCoreBridge.getVersion())
        }
        XrayVpnService.stateListener = { state ->
            emitVpnState(state)
        }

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
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest
            ): Boolean {
                val uri = request.url
                return uri.scheme != "https" || uri.host != APP_ASSET_HOST
            }

            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val uri = request.url
                if (uri.scheme != "https" || uri.host != APP_ASSET_HOST) return null

                val assetPath = uri.path.orEmpty().trimStart('/').ifBlank { "index.html" }
                if (assetPath.contains("..") || assetPath.contains('\\')) {
                    return WebResourceResponse(
                        "text/plain",
                        "UTF-8",
                        400,
                        "Bad Request",
                        emptyMap(),
                        "Invalid asset path".byteInputStream()
                    )
                }
                val mimeType = when (assetPath.substringAfterLast('.', "").lowercase()) {
                    "css" -> "text/css"
                    "html" -> "text/html"
                    "ico" -> "image/x-icon"
                    "js", "mjs" -> "application/javascript"
                    "json", "webmanifest" -> "application/json"
                    "png" -> "image/png"
                    "svg" -> "image/svg+xml"
                    "woff" -> "font/woff"
                    "woff2" -> "font/woff2"
                    else -> "application/octet-stream"
                }

                return try {
                    WebResourceResponse(mimeType, "UTF-8", assets.open(assetPath))
                } catch (_: java.io.IOException) {
                    WebResourceResponse(
                        "text/plain",
                        "UTF-8",
                        404,
                        "Not Found",
                        emptyMap(),
                        "App asset not found".byteInputStream()
                    )
                }
            }
        }
        webView.addJavascriptInterface(AndroidScannerBridge(), "AndroidScanner")
        webView.addJavascriptInterface(AndroidVpnBridge(), "AndroidVpn")
        webView.loadUrl("https://$APP_ASSET_HOST/index.html")
    }

    override fun onDestroy() {
        XrayVpnService.stateListener = null
        scanJob?.cancel()
        scope.cancel()
        super.onDestroy()
    }

    private fun launchVpnService(payloadJson: String) {
        val intent = Intent(this, XrayVpnService::class.java).apply {
            action = XrayVpnService.ACTION_START
            putExtra(XrayVpnService.EXTRA_PAYLOAD, payloadJson)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(intent)
        } else {
            startService(intent)
        }
    }

    private fun emitToWeb(payload: JSONObject) {
        val quoted = JSONObject.quote(payload.toString())
        runOnUiThread {
            if (!isFinishing && !isDestroyed) {
                webView.evaluateJavascript("window.__onNativeScanEvent && window.__onNativeScanEvent($quoted);", null)
            }
        }
    }

    private fun emitVpnState(payload: JSONObject) {
        val quoted = JSONObject.quote(payload.toString())
        runOnUiThread {
            if (!isFinishing && !isDestroyed) {
                webView.evaluateJavascript("window.__onNativeVpnState && window.__onNativeVpnState($quoted);", null)
            }
        }
    }

    private fun emitDelayResult(payload: JSONObject) {
        val quoted = JSONObject.quote(payload.toString())
        runOnUiThread {
            if (!isFinishing && !isDestroyed) {
                webView.evaluateJavascript("window.__onNativeDelayResult && window.__onNativeDelayResult($quoted);", null)
            }
        }
    }

    private fun emitProbeResult(payload: JSONObject) {
        val quoted = JSONObject.quote(payload.toString())
        runOnUiThread {
            if (!isFinishing && !isDestroyed) {
                webView.evaluateJavascript("window.__onNativeProbeResult && window.__onNativeProbeResult($quoted);", null)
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
                emitProbeResult(res)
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

    inner class AndroidVpnBridge {
        @JavascriptInterface
        fun isXrayCoreAvailable(): Boolean = XrayCoreBridge.isAvailable()

        @JavascriptInterface
        fun getVpnState(): String {
            return JSONObject(XrayVpnService.currentState.toString())
                .put("coreAvailable", XrayCoreBridge.isAvailable())
                .put("coreVersion", XrayCoreBridge.getVersion())
                .toString()
        }

        @JavascriptInterface
        fun startVpn(payloadJson: String): Boolean {
            if (!XrayCoreBridge.isAvailable()) {
                emitVpnState(
                    JSONObject(XrayVpnService.currentState.toString())
                        .put("status", "error")
                        .put("coreAvailable", false)
                        .put("lastError", "هسته Xray-core (libv2ray.aar) در این APK نصب نشده است.")
                )
                return false
            }
            runOnUiThread {
                val prepareIntent = VpnService.prepare(this@MainActivity)
                if (prepareIntent != null) {
                    pendingVpnPayload = payloadJson
                    vpnConsentLauncher.launch(prepareIntent)
                } else {
                    launchVpnService(payloadJson)
                }
            }
            return true
        }

        @JavascriptInterface
        fun stopVpn(): Boolean {
            return try {
                val intent = Intent(this@MainActivity, XrayVpnService::class.java).apply {
                    action = XrayVpnService.ACTION_STOP
                }
                startService(intent)
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun testConfigDelay(id: String, configJson: String, testUrl: String) {
            scope.launch(Dispatchers.IO) {
                val delayMs = XrayCoreBridge.measureOutboundDelay(
                    configJson,
                    testUrl.ifBlank { "https://www.gstatic.com/generate_204" }
                )
                emitDelayResult(
                    JSONObject()
                        .put("id", id)
                        .put("delayMs", delayMs)
                )
            }
        }

        @JavascriptInterface
        fun saveTunnelSettings(settingsJson: String): Boolean {
            return try {
                getSharedPreferences("xray_vpn_prefs", Context.MODE_PRIVATE)
                    .edit()
                    .putString("tunnel_settings", settingsJson)
                    .apply()
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun getInstalledApps(): String {
            return try {
                val pm = packageManager
                val launcherIntent = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_LAUNCHER)
                }
                val resolveList = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.queryIntentActivities(launcherIntent, PackageManager.ResolveInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    pm.queryIntentActivities(launcherIntent, 0)
                }
                val seen = HashSet<String>()
                val arr = JSONArray()
                for (ri in resolveList) {
                    val pkg = ri.activityInfo?.packageName ?: continue
                    if (pkg == packageName || !seen.add(pkg)) continue
                    val appInfo = ri.activityInfo.applicationInfo
                    val isSys = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                    val label = ri.loadLabel(pm).toString()
                    arr.put(
                        JSONObject()
                            .put("packageName", pkg)
                            .put("label", label)
                            .put("isSystem", isSys)
                    )
                }
                arr.toString()
            } catch (_: Exception) {
                "[]"
            }
        }
    }
}
