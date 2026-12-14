package com.anayacraft.dairyerp

import android.app.Service
import android.content.Intent
import android.os.Handler
import android.os.IBinder
import android.os.Looper

/**
 * Lightweight task-watcher service so when the user swipes Dairy ERP 2.0 away
 * from the Android Recents screen, the local auth session and session cookies
 * are ended immediately before process termination.
 */
class SessionCleanupService : Service() {

    private val mainHandler = Handler(Looper.getMainLooper())

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        mainHandler.post {
            SessionCleanupHelper.clearAuthInWebView(applicationContext) {
                stopSelf()
            }
        }
        SessionCleanupHelper.clearSessionCookies()
        super.onTaskRemoved(rootIntent)
    }
}
