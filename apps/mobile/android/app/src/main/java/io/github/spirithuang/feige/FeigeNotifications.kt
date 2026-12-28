package io.github.spirithuang.feige

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

object FeigeNotifications {
  const val CHANNEL_BACKGROUND = "feige_background"
  const val CHANNEL_MESSAGES = "feige_messages_v3"
  const val CHANNEL_TRANSFERS = "feige_transfers"
  const val BACKGROUND_NOTIFICATION_ID = 1001

  private val LEGACY_CHANNEL_MESSAGES = listOf("feige_messages", "feige_messages_v2")
  private const val TYPE_MESSAGE = 1
  private const val TYPE_TRANSFER = 2

  data class Status(
    val permissionGranted: Boolean,
    val enabled: Boolean,
    val channelExists: Boolean,
    val soundEnabled: Boolean,
    val vibrateEnabled: Boolean,
    val importance: Int
  )

  fun status(context: Context): Status {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    val permissionGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
    } else {
      true
    }
    val enabled = manager?.areNotificationsEnabled() ?: true
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || manager == null) {
      return Status(
        permissionGranted = permissionGranted,
        enabled = enabled,
        channelExists = true,
        soundEnabled = enabled,
        vibrateEnabled = enabled,
        importance = NotificationManager.IMPORTANCE_HIGH
      )
    }
    val channel = manager.getNotificationChannel(CHANNEL_MESSAGES)
    val exists = channel != null
    val importance = channel?.importance ?: NotificationManager.IMPORTANCE_NONE
    val soundEnabled = exists &&
      importance >= NotificationManager.IMPORTANCE_DEFAULT &&
      channel?.sound != null
    val vibrateEnabled = exists &&
      importance >= NotificationManager.IMPORTANCE_DEFAULT &&
      channel?.shouldVibrate() == true
    return Status(
      permissionGranted = permissionGranted,
      enabled = enabled,
      channelExists = exists,
      soundEnabled = soundEnabled,
      vibrateEnabled = vibrateEnabled,
      importance = importance
    )
  }

  fun openSettings(context: Context, activity: Activity?): Boolean {
    ensureChannels(context)
    val packageName = context.packageName
    val candidates = mutableListOf<Intent>()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      candidates.add(
        Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).apply {
          putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
          putExtra(Settings.EXTRA_CHANNEL_ID, CHANNEL_MESSAGES)
        }
      )
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      candidates.add(
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
          putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        }
      )
    }
    candidates.add(
      Intent(
        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
        Uri.parse("package:$packageName")
      )
    )
    for (intent in candidates) {
      try {
        if (activity != null) {
          activity.startActivity(intent)
        } else {
          intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
        }
        return true
      } catch (_: Throwable) {
        // Try the next system settings screen on this device.
      }
    }
    return false
  }

  private fun messageSoundUri(context: Context): Uri {
    return Uri.parse("android.resource://${context.packageName}/${R.raw.notify}")
  }

  private fun appIconBitmap(context: Context): Bitmap? {
    return try {
      BitmapFactory.decodeResource(context.resources, R.drawable.ic_notification_large)
    } catch (_: Throwable) {
      null
    }
  }

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    manager.createNotificationChannel(
      NotificationChannel(
        CHANNEL_BACKGROUND,
        "后台运行",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "保持飞鸽在后台接收消息和文件"
        setShowBadge(false)
      }
    )
    for (legacy in LEGACY_CHANNEL_MESSAGES) {
      if (manager.getNotificationChannel(legacy) != null) {
        manager.deleteNotificationChannel(legacy)
      }
    }
    manager.createNotificationChannel(
      NotificationChannel(
        CHANNEL_MESSAGES,
        "消息通知",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "收到新消息或文件请求时提醒"
        val audioAttributes = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_NOTIFICATION)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
        setSound(messageSoundUri(context), audioAttributes)
        enableVibration(true)
        lockscreenVisibility = Notification.VISIBILITY_PRIVATE
        setShowBadge(true)
      }
    )
    manager.createNotificationChannel(
      NotificationChannel(
        CHANNEL_TRANSFERS,
        "传输通知",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "后台文件传输完成或失败时提醒"
        setShowBadge(false)
      }
    )
  }

  fun backgroundNotification(context: Context): Notification {
    ensureChannels(context)
    val intent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pendingIntent = PendingIntent.getActivity(
      context,
      0,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val builder = NotificationCompat.Builder(context, CHANNEL_BACKGROUND)
      .setSmallIcon(R.drawable.ic_stat_feige)
      .setContentTitle("飞鸽正在后台运行")
      .setContentText("可随时接收消息和文件")
      .setContentIntent(pendingIntent)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
    appIconBitmap(context)?.let { builder.setLargeIcon(it) }
    return builder.build()
  }

  fun notifyMessage(context: Context, peerKey: String, title: String, body: String) {
    notify(
      context = context,
      key = "message:$peerKey",
      type = TYPE_MESSAGE,
      channel = CHANNEL_MESSAGES,
      title = title,
      body = body,
      peerKey = peerKey,
      priority = NotificationCompat.PRIORITY_HIGH,
      category = NotificationCompat.CATEGORY_MESSAGE,
      privateContent = true
    )
  }

  fun notifyTransfer(
    context: Context,
    peerKey: String,
    transferId: String,
    title: String,
    body: String
  ) {
    notify(
      context = context,
      key = "transfer:$transferId",
      type = TYPE_TRANSFER,
      channel = CHANNEL_TRANSFERS,
      title = title,
      body = body,
      peerKey = peerKey,
      priority = NotificationCompat.PRIORITY_LOW,
      category = NotificationCompat.CATEGORY_STATUS,
      privateContent = false
    )
  }

  fun cancelPeerMessages(context: Context, peerKey: String) {
    try {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      manager.cancel(notificationId(TYPE_MESSAGE, "message:$peerKey"))
    } catch (_: Throwable) {
      // ignore
    }
  }

  private fun notify(
    context: Context,
    key: String,
    type: Int,
    channel: String,
    title: String,
    body: String,
    peerKey: String,
    priority: Int,
    category: String,
    privateContent: Boolean
  ) {
    try {
      ensureChannels(context)
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val contentIntent = openAppIntent(context, peerKey)
      val builder = NotificationCompat.Builder(context, channel)
        .setSmallIcon(R.drawable.ic_stat_feige)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setAutoCancel(true)
        .setContentIntent(contentIntent)
        .setPriority(priority)
        .setCategory(category)
        .setVisibility(
          if (privateContent) NotificationCompat.VISIBILITY_PRIVATE
          else NotificationCompat.VISIBILITY_PUBLIC
        )
      appIconBitmap(context)?.let { builder.setLargeIcon(it) }
      if (channel == CHANNEL_MESSAGES) {
        builder
          .setSound(messageSoundUri(context))
          .setDefaults(NotificationCompat.DEFAULT_SOUND or NotificationCompat.DEFAULT_VIBRATE)
          .setVibrate(longArrayOf(0, 250, 200, 250))
          .setOnlyAlertOnce(false)
      }
      if (privateContent) {
        val publicVersion = NotificationCompat.Builder(context, channel)
          .setSmallIcon(R.drawable.ic_stat_feige)
          .setContentTitle("飞鸽")
          .setContentText("收到新消息")
          .setAutoCancel(true)
          .setContentIntent(contentIntent)
          .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
          .build()
        builder.setPublicVersion(publicVersion)
      }
      manager.notify(notificationId(type, key), builder.build())
    } catch (_: Throwable) {
      // Notifications can fail when the OS restricts them; background service still runs.
    }
  }

  private fun openAppIntent(context: Context, peerKey: String): PendingIntent {
    val intent = if (peerKey.isNotBlank()) {
      Intent(Intent.ACTION_VIEW, Uri.parse("feige://chat/${Uri.encode(peerKey)}")).apply {
        setClass(context, MainActivity::class.java)
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
    } else {
      Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
    }
    val requestCode = if (peerKey.isBlank()) 0 else peerKey.hashCode()
    return PendingIntent.getActivity(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun notificationId(type: Int, key: String): Int {
    val hash = key.hashCode() and 0x7fffffff
    return type * 100_000_000 + 2000 + (hash % 100_000_000)
  }
}
