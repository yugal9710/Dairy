package com.anayacraft.dairyerp

import android.content.Context
import android.webkit.CookieManager
import android.webkit.WebStorage
import android.webkit.WebView
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.lang.ref.WeakReference

/**
 * Coordinates WebView session hygiene:
 * - Clears locally stored auth session when the app closes (finish / task removal / destroy).
 * - Prevents restoring any leftover auth session from prior app runs on cold launch,
 *   while keeping the user signed in across refreshes while the app stays open.
 */
object SessionCleanupHelper {

    private const val PREFS_NAME = "dairy_erp_session_prefs"
    private const val KEY_ACTIVE_SESSION_OPEN = "active_session_open"

    @Volatile
    private var activeWebViewRef: WeakReference<WebView>? = null

    val CLEAR_AUTH_STORAGE_JS: String = """
        (function() {
          try { window.sessionStorage.clear(); } catch (_) {}
          var authKeys = [
            'dairy_user',
            'dairy_token',
            'dairy_active_tenant',
            'dairy_active_tab',
            'dairy_milk_collection_date_lock',
            'dairy_reset_datetime_on_next_login'
          ];
          try {
            for (var i = 0; i < authKeys.length; i++) {
              window.localStorage.removeItem(authKeys[i]);
            }
          } catch (_) {}
        })();
    """.trimIndent()

    fun registerActiveWebView(webView: WebView) {
        activeWebViewRef = WeakReference(webView)
    }

    fun unregisterActiveWebView(webView: WebView) {
        val current = activeWebViewRef?.get()
        if (current === webView) {
            activeWebViewRef = null
        }
    }

    fun markAppSessionActive(context: Context, active: Boolean) {
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_ACTIVE_SESSION_OPEN, active)
            .apply()
    }

    fun hadUncleanSessionExit(context: Context): Boolean {
        return context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_ACTIVE_SESSION_OPEN, false)
    }

    /**
     * Arms a one-shot document-start script before the first cold-launch navigation completes,
     * ensuring neither sessionStorage nor leftover localStorage credentials are restored on launch.
     */
    fun prepareColdLaunchSessionReset(context: Context, webView: WebView): ScriptHandler? {
        clearSessionCookies()
        val targetOrigin = "https://${BuildConfig.LIVE_HOST}"

        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            return runCatching {
                WebViewCompat.addDocumentStartJavaScript(
                    webView,
                    CLEAR_AUTH_STORAGE_JS,
                    setOf(targetOrigin)
                )
            }.getOrNull()
        }

        // Legacy WebView fallback when DOCUMENT_START_SCRIPT is unavailable
        if (hadUncleanSessionExit(context)) {
            runCatching {
                WebStorage.getInstance().deleteOrigin(targetOrigin)
            }
        }
        return null
    }

    fun clearSessionCookies() {
        runCatching {
            val cookieManager = CookieManager.getInstance()
            cookieManager.removeSessionCookies(null)
            cookieManager.flush()
        }
    }

    fun clearAuthInWebView(context: Context, webView: WebView? = activeWebViewRef?.get(), onComplete: (() -> Unit)? = null) {
        clearSessionCookies()
        if (webView != null) {
            runCatching {
                webView.evaluateJavascript(CLEAR_AUTH_STORAGE_JS) {
                    markAppSessionActive(context, false)
                    onComplete?.invoke()
                }
                return
            }
        }
        markAppSessionActive(context, false)
        onComplete?.invoke()
    }
}
