package com.anayacraft.dairyerp

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Message
import android.text.InputType
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout

class DairyWebChromeClient(
    private val activity: Activity,
    private val onProgressUpdate: (Int) -> Unit,
    private val onFileChooserLaunch: (ValueCallback<Array<Uri>>, Intent) -> Unit
) : WebChromeClient() {

    override fun onProgressChanged(view: WebView?, newProgress: Int) {
        super.onProgressChanged(view, newProgress)
        onProgressUpdate(newProgress)
    }

    override fun onCreateWindow(
        view: WebView?,
        isDialog: Boolean,
        isUserGesture: Boolean,
        resultMsg: Message?
    ): Boolean {
        val context = view?.context ?: return false
        val hit = view.hitTestResult
        if (hit.type == WebView.HitTestResult.SRC_ANCHOR_TYPE ||
            hit.type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE
        ) {
            val anchorUrl = hit.extra
            if (!anchorUrl.isNullOrBlank()) {
                handleWindowTarget(anchorUrl, view)
                return false
            }
        }
        val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false

        // Route window.open(...) / target="_blank" URLs cleanly to external apps or main WebView
        val tempWebView = WebView(context).apply {
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    temp: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val targetUrl = request?.url?.toString() ?: return false
                    handleWindowTarget(targetUrl, view)
                    temp?.destroy()
                    return true
                }

                @Deprecated("Deprecated in Java")
                override fun shouldOverrideUrlLoading(temp: WebView?, url: String?): Boolean {
                    if (!url.isNullOrBlank()) {
                        handleWindowTarget(url, view)
                    }
                    temp?.destroy()
                    return true
                }
            }
        }
        transport.webView = tempWebView
        resultMsg.sendToTarget()
        return true
    }

    private fun handleWindowTarget(targetUrl: String, mainWebView: WebView) {
        if (ExternalNavigator.isExternalSchemeOrHost(targetUrl, BuildConfig.LIVE_HOST)) {
            ExternalNavigator.openUrl(activity, targetUrl)
        } else {
            mainWebView.loadUrl(targetUrl)
        }
    }

    override fun onJsAlert(
        view: WebView?,
        url: String?,
        message: String?,
        result: JsResult?
    ): Boolean {
        if (activity.isFinishing || activity.isDestroyed) {
            result?.cancel()
            return true
        }
        AlertDialog.Builder(activity)
            .setTitle(R.string.alert_title)
            .setMessage(message ?: "")
            .setPositiveButton(R.string.ok) { _, _ -> result?.confirm() }
            .setOnCancelListener { result?.cancel() }
            .show()
        return true
    }

    override fun onJsConfirm(
        view: WebView?,
        url: String?,
        message: String?,
        result: JsResult?
    ): Boolean {
        if (activity.isFinishing || activity.isDestroyed) {
            result?.cancel()
            return true
        }
        AlertDialog.Builder(activity)
            .setTitle(R.string.confirm_title)
            .setMessage(message ?: "")
            .setPositiveButton(R.string.ok) { _, _ -> result?.confirm() }
            .setNegativeButton(R.string.cancel) { _, _ -> result?.cancel() }
            .setOnCancelListener { result?.cancel() }
            .show()
        return true
    }

    override fun onJsPrompt(
        view: WebView?,
        url: String?,
        message: String?,
        defaultValue: String?,
        result: JsPromptResult?
    ): Boolean {
        if (activity.isFinishing || activity.isDestroyed) {
            result?.cancel()
            return true
        }
        val input = EditText(activity).apply {
            inputType = InputType.TYPE_CLASS_TEXT
            setText(defaultValue ?: "")
            setSelection(text.length)
        }
        val container = FrameLayout(activity).apply {
            val pad = (20 * activity.resources.displayMetrics.density).toInt()
            setPadding(pad, pad / 2, pad, 0)
            addView(
                input,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                )
            )
        }

        AlertDialog.Builder(activity)
            .setTitle(R.string.alert_title)
            .setMessage(message ?: "")
            .setView(container)
            .setPositiveButton(R.string.ok) { _, _ ->
                result?.confirm(input.text?.toString() ?: "")
            }
            .setNegativeButton(R.string.cancel) { _, _ -> result?.cancel() }
            .setOnCancelListener { result?.cancel() }
            .show()
        return true
    }

    override fun onShowFileChooser(
        webView: WebView?,
        filePathCallback: ValueCallback<Array<Uri>>?,
        fileChooserParams: FileChooserParams?
    ): Boolean {
        if (filePathCallback == null) return false
        val chooserIntent = runCatching { fileChooserParams?.createIntent() }.getOrNull()
            ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
            }
        onFileChooserLaunch(filePathCallback, chooserIntent)
        return true
    }

    override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
        if (BuildConfig.DEBUG && consoleMessage != null) {
            Log.d(
                "DairyWebView",
                "${consoleMessage.messageLevel()}: ${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
            )
        }
        return super.onConsoleMessage(consoleMessage)
    }
}
