package com.devcop.cfscanner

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
                webView.evaluateJavascript("window.__onNativeScanEvent && window.__onNativeScanEvent($quoted);", null)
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
