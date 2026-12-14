package com.anayacraft.dairyerp

import android.annotation.SuppressLint
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.android.material.button.MaterialButton

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: View
    private lateinit var webView: WebView
    private lateinit var loadingOverlay: LinearLayout
    private lateinit var loadingStatusText: TextView
    private lateinit var offlineOverlay: ScrollView
    private lateinit var offlineTitle: TextView
    private lateinit var offlineTitleNe: TextView
    private lateinit var offlineMessage: TextView
    private lateinit var offlineUrlBadge: TextView
    private lateinit var btnRetry: MaterialButton
    private lateinit var btnNetworkSettings: MaterialButton
    private lateinit var networkBanner: LinearLayout
    private lateinit var networkBannerText: TextView

    private lateinit var connectivityManager: ConnectivityManager
    private val mainHandler = Handler(Looper.getMainLooper())

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var hasLoadedMainApp = false
    private var lastBackPressedMs = 0L
    private var networkCallbackRegistered = false
    private var coldLaunchResetScriptHandler: ScriptHandler? = null
    private var sessionCleanedOnClose = false

    private val coldStartHintRunnable = Runnable {
        if (!hasLoadedMainApp && loadingOverlay.visibility == View.VISIBLE) {
            loadingStatusText.text = getString(R.string.waking_server)
        }
    }

    private val hideOnlineBannerRunnable = Runnable {
        networkBanner.visibility = View.GONE
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        val uris = if (result.resultCode == RESULT_OK && result.data != null) {
            val data = result.data!!
            when {
                data.clipData != null -> Array(data.clipData!!.itemCount) { i ->
                    data.clipData!!.getItemAt(i).uri
                }
                data.data != null -> arrayOf(data.data!!)
                else -> emptyArray()
            }
        } else {
            emptyArray()
        }
        callback.onReceiveValue(uris)
    }

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            mainHandler.post { handleConnectivityChanged(true) }
        }

        override fun onLost(network: Network) {
            mainHandler.post {
                val stillOnline = isNetworkAvailable()
                if (!stillOnline) handleConnectivityChanged(false)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        bindViews()
        applyWindowInsets()
        configureWebView()
        setupActions()
        setupBackNavigation()

        connectivityManager = getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager
        registerNetworkObserver()
        SessionCleanupHelper.registerActiveWebView(webView)
        runCatching { startService(Intent(this, SessionCleanupService::class.java)) }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
            hasLoadedMainApp = true
            loadingOverlay.visibility = View.GONE
            SessionCleanupHelper.markAppSessionActive(this, true)
            if (!isNetworkAvailable()) {
                showOfflineBanner()
            }
        } else {
            // Ensure fresh launches never restore a prior session, while reloads within an open app keep the user signed in.
            coldLaunchResetScriptHandler = SessionCleanupHelper.prepareColdLaunchSessionReset(this, webView)
            SessionCleanupHelper.markAppSessionActive(this, true)
            loadLiveApp()
        }
    }

    private fun bindViews() {
        rootContainer = findViewById(R.id.rootContainer)
        webView = findViewById(R.id.webView)
        loadingOverlay = findViewById(R.id.loadingOverlay)
        loadingStatusText = findViewById(R.id.loadingStatusText)
        offlineOverlay = findViewById(R.id.offlineOverlay)
        offlineTitle = findViewById(R.id.offlineTitle)
        offlineTitleNe = findViewById(R.id.offlineTitleNe)
        offlineMessage = findViewById(R.id.offlineMessage)
        offlineUrlBadge = findViewById(R.id.offlineUrlBadge)
        btnRetry = findViewById(R.id.btnRetry)
        btnNetworkSettings = findViewById(R.id.btnNetworkSettings)
        networkBanner = findViewById(R.id.networkBanner)
        networkBannerText = findViewById(R.id.networkBannerText)

        offlineUrlBadge.text = BuildConfig.LIVE_URL
    }

    private fun applyWindowInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime()
            )
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
            windowInsets
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            textZoom = 100
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = true
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = false
        }

        webView.addJavascriptInterface(WebAppBridge(this, webView), "AndroidBridge")

        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            runCatching {
                WebViewCompat.addDocumentStartJavaScript(
                    webView,
                    DairyWebViewClient.APK_UI_POLISH_JS,
                    setOf("https://${BuildConfig.LIVE_HOST}")
                )
            }
        }

        webView.webViewClient = DairyWebViewClient(
            context = this,
            isOnlineProvider = { isNetworkAvailable() },
            onPageReady = {
                mainHandler.removeCallbacks(coldStartHintRunnable)
                // Remove one-shot cold-launch auth clear script after initial load so in-session reloads keep the user signed in
                coldLaunchResetScriptHandler?.remove()
                coldLaunchResetScriptHandler = null
                hasLoadedMainApp = true
                offlineOverlay.visibility = View.GONE
                loadingOverlay.visibility = View.GONE
                if (!isNetworkAvailable()) {
                    showOfflineBanner()
                }
            },
            onMainFrameLoadError = { isOffline, _ ->
                mainHandler.removeCallbacks(coldStartHintRunnable)
                loadingOverlay.visibility = View.GONE
                showErrorOverlay(isOffline)
            }
        )

        webView.webChromeClient = DairyWebChromeClient(
            activity = this,
            onProgressUpdate = { progress ->
                if (progress >= 95 && hasLoadedMainApp) {
                    loadingOverlay.visibility = View.GONE
                }
            },
            onFileChooserLaunch = { callback, intent ->
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                fileChooserLauncher.launch(intent)
            }
        )

        webView.setDownloadListener { url, _, contentDisposition, mimeType, _ ->
            if (url.startsWith("blob:", ignoreCase = true)) {
                val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
                webView.evaluateJavascript(
                    """
                    (function() {
                      fetch("$url").then(function(r){ return r.blob(); }).then(function(b){
                        var reader = new FileReader();
                        reader.onloadend = function() {
                          if (window.AndroidBridge && typeof reader.result === 'string') {
                            window.AndroidBridge.saveBase64File(reader.result, "$fileName", b.type || "$mimeType");
                          }
                        };
                        reader.readAsDataURL(b);
                      }).catch(function(){});
                    })();
                    """.trimIndent(),
                    null
                )
            } else {
                ExternalNavigator.openUrl(this, url)
            }
        }
    }

    private fun setupActions() {
        btnRetry.setOnClickListener {
            loadLiveApp()
        }
        btnNetworkSettings.setOnClickListener {
            val intent = Intent(Settings.ACTION_WIRELESS_SETTINGS)
            runCatching { startActivity(intent) }
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (offlineOverlay.visibility == View.VISIBLE) {
                    handleExitPrompt()
                    return
                }
                webView.evaluateJavascript("window.__dairyHandleBack ? window.__dairyHandleBack() : 'none'") { res ->
                    val cleaned = res?.trim('"')
                    if (cleaned == "handled") {
                        return@evaluateJavascript
                    }
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        handleExitPrompt()
                    }
                }
            }
        })
    }

    private fun endSessionAndFinish() {
        if (sessionCleanedOnClose) {
            super.finish()
            return
        }
        sessionCleanedOnClose = true
        SessionCleanupHelper.clearAuthInWebView(this, webView)
        runCatching { stopService(Intent(this, SessionCleanupService::class.java)) }
        super.finish()
    }

    private fun handleExitPrompt() {
        val now = System.currentTimeMillis()
        if (now - lastBackPressedMs < 2000L) {
            endSessionAndFinish()
        } else {
            lastBackPressedMs = now
            Toast.makeText(this, R.string.press_back_again, Toast.LENGTH_SHORT).show()
        }
    }

    override fun finish() {
        endSessionAndFinish()
    }

    private fun loadLiveApp() {
        if (!isNetworkAvailable()) {
            loadingOverlay.visibility = View.GONE
            showErrorOverlay(isOffline = true)
            return
        }
        offlineOverlay.visibility = View.GONE
        loadingStatusText.text = getString(R.string.connecting_cloud)
        loadingOverlay.visibility = View.VISIBLE
        mainHandler.removeCallbacks(coldStartHintRunnable)
        mainHandler.postDelayed(coldStartHintRunnable, 4000L)
        webView.loadUrl(BuildConfig.LIVE_URL)
    }

    private fun showErrorOverlay(isOffline: Boolean) {
        if (isOffline) {
            offlineTitle.setText(R.string.offline_title)
            offlineTitleNe.visibility = View.VISIBLE
            offlineMessage.setText(R.string.offline_message)
        } else {
            offlineTitle.setText(R.string.server_error_title)
            offlineTitleNe.visibility = View.GONE
            offlineMessage.setText(R.string.server_error_message)
        }
        offlineOverlay.visibility = View.VISIBLE
    }

    private fun handleConnectivityChanged(online: Boolean) {
        if (online) {
            webView.evaluateJavascript("window.__dairySetOnline && window.__dairySetOnline(true)", null)
            if (offlineOverlay.visibility == View.VISIBLE) {
                loadLiveApp()
            } else if (networkBanner.visibility == View.VISIBLE) {
                mainHandler.removeCallbacks(hideOnlineBannerRunnable)
                networkBanner.setBackgroundColor(ContextCompat.getColor(this, R.color.banner_online_bg))
                networkBannerText.setText(R.string.banner_online)
                mainHandler.postDelayed(hideOnlineBannerRunnable, 2500L)
            }
        } else {
            webView.evaluateJavascript("window.__dairySetOnline && window.__dairySetOnline(false)", null)
            if (hasLoadedMainApp) {
                showOfflineBanner()
            } else {
                loadingOverlay.visibility = View.GONE
                showErrorOverlay(isOffline = true)
            }
        }
    }

    private fun showOfflineBanner() {
        mainHandler.removeCallbacks(hideOnlineBannerRunnable)
        networkBanner.setBackgroundColor(ContextCompat.getColor(this, R.color.banner_offline_bg))
        networkBannerText.setText(R.string.banner_offline)
        networkBanner.visibility = View.VISIBLE
    }

    private fun isNetworkAvailable(): Boolean {
        val activeNetwork = connectivityManager.activeNetwork ?: return false
        val caps = connectivityManager.getNetworkCapabilities(activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun registerNetworkObserver() {
        if (networkCallbackRegistered) return
        runCatching {
            connectivityManager.registerDefaultNetworkCallback(networkCallback)
            networkCallbackRegistered = true
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        if (hasLoadedMainApp && !isNetworkAvailable()) {
            showOfflineBanner()
        }
    }

    override fun onPause() {
        super.onPause()
        webView.onPause()
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        coldLaunchResetScriptHandler?.remove()
        coldLaunchResetScriptHandler = null
        if (networkCallbackRegistered) {
            runCatching { connectivityManager.unregisterNetworkCallback(networkCallback) }
            networkCallbackRegistered = false
        }
        if (isFinishing && !sessionCleanedOnClose) {
            sessionCleanedOnClose = true
            SessionCleanupHelper.clearAuthInWebView(this, webView)
            runCatching { stopService(Intent(this, SessionCleanupService::class.java)) }
        }
        SessionCleanupHelper.unregisterActiveWebView(webView)
        webView.destroy()
        super.onDestroy()
    }
}
