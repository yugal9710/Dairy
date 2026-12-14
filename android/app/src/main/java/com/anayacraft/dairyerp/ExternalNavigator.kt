package com.anayacraft.dairyerp

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast

object ExternalNavigator {

    fun isExternalSchemeOrHost(url: String, appHost: String): Boolean {
        val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return false
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme == "tel" || scheme == "mailto" || scheme == "whatsapp" || scheme == "sms") {
            return true
        }
        if (scheme == "http" || scheme == "https") {
            val host = uri.host?.lowercase() ?: return false
            if (host == appHost.lowercase()) {
                return false
            }
            return true
        }
        return scheme != "about" && scheme != "blob" && scheme != "data" && scheme != "javascript"
    }

    fun openUrl(context: Context, rawUrl: String): Boolean {
        val uri = runCatching { Uri.parse(rawUrl) }.getOrNull() ?: return false
        val scheme = uri.scheme?.lowercase() ?: ""

        val intent = when (scheme) {
            "tel" -> Intent(Intent.ACTION_DIAL, uri)
            "mailto" -> Intent(Intent.ACTION_SENDTO, uri)
            else -> Intent(Intent.ACTION_VIEW, uri)
        }.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        return try {
            context.startActivity(intent)
            true
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(
                context,
                context.getString(R.string.no_app_for_link),
                Toast.LENGTH_SHORT
            ).show()
            false
        }
    }
}
