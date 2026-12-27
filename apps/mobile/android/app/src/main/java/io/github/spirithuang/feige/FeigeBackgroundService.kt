package io.github.spirithuang.feige

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager

class FeigeBackgroundService : Service() {
  companion object {
    @Volatile var onDestroyHook: (() -> Unit)? = null
  }

  private var wakeLock: PowerManager.WakeLock? = null
  private var wifiLock: WifiManager.WifiLock? = null

  override fun onCreate() {
    super.onCreate()
    FeigeNotifications.ensureChannels(this)
    startForegroundCompat()
    acquireLocks()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    startForegroundCompat()
    acquireLocks()
    return START_NOT_STICKY
  }

  private fun startForegroundCompat() {
    val notification = FeigeNotifications.backgroundNotification(this)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        FeigeNotifications.BACKGROUND_NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
      )
    } else {
      startForeground(FeigeNotifications.BACKGROUND_NOTIFICATION_ID, notification)
    }
  }

  private fun acquireLocks() {
    try {
      if (wakeLock == null) {
        val power = getSystemService(Context.POWER_SERVICE) as? PowerManager
        wakeLock = power?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Feige:background")?.apply {
          setReferenceCounted(false)
          acquire()
        }
      }
    } catch (_: Throwable) {
      // ignore
    }

    try {
      if (wifiLock == null) {
        val wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        if (wifi != null) {
          val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            WifiManager.WIFI_MODE_FULL_LOW_LATENCY
          } else {
            @Suppress("DEPRECATION")
            WifiManager.WIFI_MODE_FULL_HIGH_PERF
          }
          wifiLock = wifi.createWifiLock(mode, "Feige:wifi")?.apply {
            setReferenceCounted(false)
            acquire()
          }
        }
      }
    } catch (_: Throwable) {
      // Some devices/emulators reject Wi-Fi locks; keep the service alive anyway.
    }
  }

  private fun releaseLocks() {
    try {
      wifiLock?.let { if (it.isHeld) it.release() }
    } catch (_: Throwable) {
      // ignore
    }
    wifiLock = null
    try {
      wakeLock?.let { if (it.isHeld) it.release() }
    } catch (_: Throwable) {
      // ignore
    }
    wakeLock = null
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    stopSelf()
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    releaseLocks()
    try {
      onDestroyHook?.invoke()
    } catch (_: Throwable) {
      // ignore
    }
    onDestroyHook = null
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null
}
