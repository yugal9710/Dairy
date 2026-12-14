package com.anayacraft.dairyerp

import android.content.Context
import android.graphics.Bitmap
import android.net.http.SslError
import android.webkit.SslErrorHandler
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient

class DairyWebViewClient(
    private val context: Context,
    private val isOnlineProvider: () -> Boolean,
    private val onPageReady: () -> Unit,
    private val onMainFrameLoadError: (isOffline: Boolean, description: String) -> Unit
) : WebViewClient() {

    companion object {
        val APK_UI_POLISH_JS: String = """
            (function() {
              if (window.__dairyApkUiPolishActive) return;
              window.__dairyApkUiPolishActive = true;

              var hiddenTitles = {
                'Farmer Milk Payments & Settlements': true,
                'कृषक दूध भुक्तानी तथा हिसाब मिलान': true,
                'Dairy Operations Overview': true,
                'डेरी सञ्चालन ड्यासबोर्ड': true,
                'Milk Collection Management': true,
                'दूध संकलन व्यवस्थापन': true
              };

              var applyHeaderTextRemoval = function() {
                try {
                  var targets = document.querySelectorAll('[data-apk-hide="farmer-payments-header"], [data-apk-hide="dashboard-header"], [data-apk-hide="milk-collection-header"], h1, h2');
                  for (var i = 0; i < targets.length; i++) {
                    var el = targets[i];
                    var attr = el.getAttribute ? el.getAttribute('data-apk-hide') : '';
                    var isMarked = attr === 'farmer-payments-header' || attr === 'dashboard-header' || attr === 'milk-collection-header';
                    var txt = (el.textContent || '').trim();
                    var isTargetTitle = Boolean(hiddenTitles[txt]);
                    if (!isMarked && !isTargetTitle) continue;

                    var card = el.closest ? el.closest('.rounded-2xl') : null;
                    var introBlock = null;
                    if (isMarked) {
                      introBlock = el;
                    } else if (card && card.firstElementChild) {
                      introBlock = card.firstElementChild;
                    } else {
                      var parentRow = el.parentElement && el.parentElement.parentElement;
                      introBlock = parentRow && !parentRow.querySelector('form, input, select, table, button')
                        ? parentRow
                        : (el.parentElement && !el.parentElement.querySelector('form, input, select, table, button') ? el.parentElement : null);
                    }
                    if (introBlock && introBlock !== card && !introBlock.querySelector('form, input, select, table, button')) {
                      introBlock.style.display = 'none';
                    }
                  }
                } catch (_) {}
              };

              var scheduled = false;
              var scheduleApply = function() {
                if (scheduled) return;
                scheduled = true;
                var raf = window.requestAnimationFrame || function(cb) { return setTimeout(cb, 16); };
                raf(function() {
                  scheduled = false;
                  applyHeaderTextRemoval();
                });
              };

              var startObserver = function() {
                applyHeaderTextRemoval();
                var root = document.body || document.documentElement;
                if (root && typeof MutationObserver !== 'undefined') {
                  new MutationObserver(scheduleApply).observe(root, { childList: true, subtree: true });
                }
              };

              if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', startObserver, { once: true });
              } else {
                startObserver();
              }
            })();
        """.trimIndent()
    }

    private var mainFrameHadError = false

    override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
        val url = request?.url?.toString() ?: return false
        if (ExternalNavigator.isExternalSchemeOrHost(url, BuildConfig.LIVE_HOST)) {
            ExternalNavigator.openUrl(context, url)
            return true
        }
        return false
    }

    @Deprecated("Deprecated in Java")
    override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        if (ExternalNavigator.isExternalSchemeOrHost(url, BuildConfig.LIVE_HOST)) {
            ExternalNavigator.openUrl(context, url)
            return true
        }
        return false
    }

    override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
        super.onPageStarted(view, url, favicon)
        mainFrameHadError = false
    }

    override fun onPageFinished(view: WebView?, url: String?) {
        super.onPageFinished(view, url)
        if (!mainFrameHadError && view != null) {
            injectAndroidHelpers(view)
            onPageReady()
        }
    }

    override fun onReceivedError(
        view: WebView?,
        request: WebResourceRequest?,
        error: WebResourceError?
    ) {
        super.onReceivedError(view, request, error)
        if (request?.isForMainFrame == true) {
            mainFrameHadError = true
            val offline = !isOnlineProvider() ||
                error?.errorCode == ERROR_HOST_LOOKUP ||
                error?.errorCode == ERROR_CONNECT ||
                error?.errorCode == ERROR_TIMEOUT
            onMainFrameLoadError(offline, error?.description?.toString() ?: "Network error")
        }
    }

    override fun onReceivedHttpError(
        view: WebView?,
        request: WebResourceRequest?,
        errorResponse: WebResourceResponse?
    ) {
        super.onReceivedHttpError(view, request, errorResponse)
        val status = errorResponse?.statusCode ?: 200
        if (request?.isForMainFrame == true && status >= 500) {
            mainFrameHadError = true
            onMainFrameLoadError(false, "HTTP $status")
        }
    }

    override fun onReceivedSslError(
        view: WebView?,
        handler: SslErrorHandler?,
        error: SslError?
    ) {
        handler?.cancel()
        mainFrameHadError = true
        onMainFrameLoadError(false, "SSL certificate validation error")
    }

    private fun injectAndroidHelpers(webView: WebView) {
        val script = """
            (function() {
              if (window.__dairyAndroidBridgeReady) return;
              window.__dairyAndroidBridgeReady = true;

              // 1. Native Android PrintManager integration for receipts & reports
              window.print = function() {
                if (window.AndroidBridge && typeof window.AndroidBridge.printPage === 'function') {
                  window.AndroidBridge.printPage(document.title || 'Dairy ERP 2.0');
                }
              };

              // 2. Intercept window.open(..., '_blank', 'noopener,noreferrer') for WhatsApp/external links
              var origWindowOpen = window.open;
              window.open = function(url, target, features) {
                try {
                  if (url && window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
                    var s = String(url);
                    var isExternal = /^(tel:|mailto:|whatsapp:|sms:)/i.test(s) ||
                      (/^https?:\/\//i.test(s) && s.indexOf('https://${BuildConfig.LIVE_HOST}') !== 0);
                    if (isExternal) {
                      window.AndroidBridge.openExternalUrl(s);
                      return null;
                    }
                  }
                } catch (_) {}
                return origWindowOpen ? origWindowOpen.apply(window, arguments) : null;
              };

              // 2b. Intercept <a target="_blank" rel="noopener"> and tel:/mailto:/whatsapp: anchor clicks
              document.addEventListener('click', function(e) {
                try {
                  var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
                  if (!a) return;
                  var href = a.getAttribute('href') || '';
                  var isExternalScheme = /^(tel:|mailto:|whatsapp:|sms:)/i.test(href);
                  var isExternalBlank = (a.getAttribute('target') === '_blank') &&
                    /^https?:\/\//i.test(href) &&
                    href.indexOf('https://${BuildConfig.LIVE_HOST}') !== 0;
                  if ((isExternalScheme || isExternalBlank) && window.AndroidBridge && window.AndroidBridge.openExternalUrl) {
                    e.preventDefault();
                    e.stopPropagation();
                    window.AndroidBridge.openExternalUrl(href);
                  }
                } catch (_) {}
              }, true);

              // 3. Intercept blob: anchor downloads (Excel backups) before URL.revokeObjectURL frees them
              var blobRegistry = new Map();
              var origCreateObjectURL = URL.createObjectURL.bind(URL);
              var origRevokeObjectURL = URL.revokeObjectURL.bind(URL);
              URL.createObjectURL = function(obj) {
                var url = origCreateObjectURL(obj);
                if (obj instanceof Blob) {
                  blobRegistry.set(url, obj);
                }
                return url;
              };
              URL.revokeObjectURL = function(url) {
                setTimeout(function() {
                  blobRegistry.delete(url);
                  origRevokeObjectURL(url);
                }, 30000);
              };

              var origAnchorClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function() {
                try {
                  var href = this.getAttribute('href') || this.href || '';
                  var fileName = this.getAttribute('download') || ('DairyERP_Export_' + Date.now() + '.xlsx');
                  if (href.indexOf('blob:') === 0 && blobRegistry.has(href)) {
                    var blob = blobRegistry.get(href);
                    var reader = new FileReader();
                    reader.onloadend = function() {
                      if (typeof reader.result === 'string' && window.AndroidBridge) {
                        window.AndroidBridge.saveBase64File(
                          reader.result,
                          fileName,
                          blob.type || 'application/octet-stream'
                        );
                      }
                    };
                    reader.readAsDataURL(blob);
                    return;
                  }
                } catch (_) {}
                return origAnchorClick.apply(this, arguments);
              };

              // 4. Close mobile drawer or dismissible modal on Android Back button
              window.__dairyHandleBack = function() {
                try {
                  var closeSidebarBtn = document.querySelector('aside.translate-x-0 button[aria-label="Close Sidebar"]');
                  if (closeSidebarBtn && closeSidebarBtn.offsetParent !== null) {
                    closeSidebarBtn.click();
                    return 'handled';
                  }
                  var overlays = document.querySelectorAll('div.fixed.inset-0');
                  for (var i = overlays.length - 1; i >= 0; i--) {
                    var ov = overlays[i];
                    if (ov.offsetParent === null) continue;
                    var closeBtn = ov.querySelector('button[aria-label="Close"]') ||
                      (function() {
                        var xSvg = ov.querySelector('svg.lucide-x');
                        return xSvg ? xSvg.closest('button') : null;
                      })();
                    if (closeBtn) {
                      closeBtn.click();
                      return 'handled';
                    }
                  }
                } catch (_) {}
                return 'none';
              };

              // 5. Sync native online/offline state with web page events
              window.__dairySetOnline = function(online) {
                try {
                  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
                } catch (_) {}
              };
            })();
        """.trimIndent()
        webView.evaluateJavascript(script, null)
        webView.evaluateJavascript(APK_UI_POLISH_JS, null)
    }
}
