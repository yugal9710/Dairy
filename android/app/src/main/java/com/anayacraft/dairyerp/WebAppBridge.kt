package com.anayacraft.dairyerp

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

class WebAppBridge(
    private val activity: Activity,
    private val webView: WebView
) {

    @JavascriptInterface
    fun printPage(title: String?) {
        activity.runOnUiThread {
            if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
            val printManager = activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager
                ?: return@runOnUiThread
            val jobName = title?.takeIf { it.isNotBlank() }
                ?: activity.getString(R.string.print_job_name)
            val printAdapter = webView.createPrintDocumentAdapter(jobName)
            printManager.print(
                jobName,
                printAdapter,
                PrintAttributes.Builder().build()
            )
        }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String?) {
        if (url.isNullOrBlank()) return
        activity.runOnUiThread {
            ExternalNavigator.openUrl(activity, url)
        }
    }

    @JavascriptInterface
    fun copyToClipboard(text: String?) {
        if (text == null) return
        activity.runOnUiThread {
            val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            clipboard?.setPrimaryClip(ClipData.newPlainText("Dairy ERP", text))
            Toast.makeText(
                activity,
                activity.getString(R.string.copied_to_clipboard),
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    @JavascriptInterface
    fun saveBase64File(dataUrl: String?, fileName: String?, mimeType: String?) {
        if (dataUrl.isNullOrBlank()) return
        Thread {
            try {
                val base64Part = dataUrl.substringAfter("base64,", dataUrl)
                val bytes = Base64.decode(base64Part, Base64.DEFAULT)
                val cleanName = sanitizeFileName(
                    fileName ?: "DairyERP_Backup_${System.currentTimeMillis()}.xlsx"
                )
                val resolvedMime = mimeType?.takeIf { it.isNotBlank() }
                    ?: guessMimeType(cleanName)

                val savedUri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    saveViaMediaStore(cleanName, resolvedMime, bytes)
                } else {
                    saveToAppDownloadsAndGetUri(cleanName, bytes)
                }

                activity.runOnUiThread {
                    Toast.makeText(
                        activity,
                        activity.getString(R.string.saved_to_downloads, cleanName),
                        Toast.LENGTH_LONG
                    ).show()
                    if (savedUri != null) {
                        val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(savedUri, resolvedMime)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        val chooser = Intent.createChooser(viewIntent, cleanName)
                        runCatching { activity.startActivity(chooser) }
                    }
                }
            } catch (err: Exception) {
                activity.runOnUiThread {
                    Toast.makeText(
                        activity,
                        activity.getString(R.string.download_failed, err.message ?: "Error"),
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }.start()
    }

    private fun saveViaMediaStore(
        fileName: String,
        mimeType: String,
        bytes: ByteArray
    ): android.net.Uri? {
        val resolver = activity.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, fileName)
            put(MediaStore.Downloads.MIME_TYPE, mimeType)
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        val itemUri = resolver.insert(collection, values) ?: return null
        resolver.openOutputStream(itemUri)?.use { out ->
            out.write(bytes)
        }
        values.clear()
        values.put(MediaStore.Downloads.IS_PENDING, 0)
        resolver.update(itemUri, values, null, null)
        return itemUri
    }

    private fun saveToAppDownloadsAndGetUri(
        fileName: String,
        bytes: ByteArray
    ): android.net.Uri {
        val publicDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
        val canWritePublic = publicDir != null && (publicDir.exists() || publicDir.mkdirs()) && publicDir.canWrite()
        if (canWritePublic) {
            val outFile = File(publicDir, fileName)
            FileOutputStream(outFile).use { it.write(bytes) }
        }
        val appDownloads = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: activity.cacheDir
        if (!appDownloads.exists()) appDownloads.mkdirs()
        val shareFile = File(appDownloads, fileName)
        FileOutputStream(shareFile).use { it.write(bytes) }
        return FileProvider.getUriForFile(
            activity,
            "${activity.packageName}.fileprovider",
            shareFile
        )
    }

    private fun sanitizeFileName(raw: String): String {
        return raw.replace(Regex("[^a-zA-Z0-9._-]"), "_")
    }

    private fun guessMimeType(fileName: String): String {
        return when {
            fileName.endsWith(".xlsx", ignoreCase = true) ->
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            fileName.endsWith(".pdf", ignoreCase = true) -> "application/pdf"
            fileName.endsWith(".csv", ignoreCase = true) -> "text/csv"
            else -> "application/octet-stream"
        }
    }
}
