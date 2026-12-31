package com.mandala.net.platform

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.mandala.net.MainActivity
import com.mandala.net.R
import com.mandala.net.ui.Screen

/** Kanal, nomor, dan gaya notifikasi yang seragam. */
object Notifications {
    const val INCOMING = "panggilan_masuk"
    const val ONGOING_CALL = "panggilan_berjalan"
    const val REDIAL = "telepon_ulang"
    const val VPN = "vpn"
    const val FIREWALL = "firewall"
    const val LOCATION = "lokasi"
    const val METER = "meter"
    const val UPDATE = "pembaruan"
    const val ALERT = "pemberitahuan"

    const val ID_CALL = 10
    const val ID_REDIAL = 11
    const val ID_VPN = 12
    const val ID_FIREWALL = 13
    const val ID_LOCATION = 14
    const val ID_METER = 15
    const val ID_UPDATE = 16

    const val ACCENT = 0xFF22B8FF.toInt()

    fun createChannels(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java)
        fun channel(
            id: String,
            name: String,
            detail: String,
            importance: Int,
            set: NotificationChannel.() -> Unit = {},
        ) =
            NotificationChannel(id, name, importance).apply {
                description = detail
                setShowBadge(importance >= NotificationManager.IMPORTANCE_DEFAULT)
                set()
            }
        manager.createNotificationChannels(
            listOf(
                channel(
                    INCOMING,
                    "Panggilan masuk",
                    "Layar dan tombol jawab saat telepon berdering",
                    NotificationManager.IMPORTANCE_HIGH,
                ) {
                    // Nada dering dibunyikan sistem telepon, jadi kanal ini tidak bersuara.
                    setSound(null, null)
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                },
                channel(
                    ONGOING_CALL,
                    "Panggilan berjalan",
                    "Durasi dan tombol tutup",
                    NotificationManager.IMPORTANCE_LOW,
                ),
                channel(
                    REDIAL,
                    "Telepon ulang",
                    "Status percobaan dan tombol jeda",
                    NotificationManager.IMPORTANCE_LOW,
                ),
                channel(
                    VPN,
                    "VPN",
                    "Status sambungan dan lalu lintas",
                    NotificationManager.IMPORTANCE_LOW,
                ),
                channel(
                    FIREWALL,
                    "Firewall",
                    "Aplikasi yang sedang diblokir",
                    NotificationManager.IMPORTANCE_LOW,
                ),
                channel(
                    LOCATION,
                    "Lokasi simulasi",
                    "Posisi dan kecepatan saat ini",
                    NotificationManager.IMPORTANCE_LOW,
                ),
                channel(
                    METER,
                    "Kecepatan di status bar",
                    "Unduh dan unggah saat ini",
                    NotificationManager.IMPORTANCE_LOW,
                ),
                channel(
                    UPDATE,
                    "Unduhan pembaruan",
                    "Kemajuan unduhan versi baru",
                    NotificationManager.IMPORTANCE_LOW,
                ),
                channel(
                    ALERT,
                    "Pemberitahuan",
                    "Panggilan diblokir dan hasil telepon ulang",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ) {
                    setSound(
                        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .build(),
                    )
                },
            )
        )
    }

    fun allowed(context: Context): Boolean =
        NotificationManagerCompat.from(context).areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < 33 ||
                ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS,
                ) == PackageManager.PERMISSION_GRANTED)

    fun builder(context: Context, channel: String, screen: Screen): NotificationCompat.Builder =
        NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ACCENT)
            .setContentIntent(open(context, screen))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)

    /** Notifikasi layanan yang terus berjalan. */
    fun ongoing(context: Context, channel: String, screen: Screen): NotificationCompat.Builder =
        builder(context, channel, screen)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)

    fun open(context: Context, screen: Screen): PendingIntent =
        PendingIntent.getActivity(
            context,
            100 + screen.ordinal,
            MainActivity.intent(context, screen),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    fun service(
        context: Context,
        target: Class<out Service>,
        action: String,
        code: Int,
    ): PendingIntent {
        val intent = Intent(context, target).setAction(action)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        return PendingIntent.getForegroundService(context, code, intent, flags)
    }

    @SuppressLint("MissingPermission")
    fun show(context: Context, id: Int, notification: Notification) {
        if (allowed(context)) NotificationManagerCompat.from(context).notify(id, notification)
    }

    fun cancel(context: Context, id: Int) = NotificationManagerCompat.from(context).cancel(id)

    fun alert(context: Context, tag: Int, title: String, body: String, screen: Screen) =
        show(
            context,
            tag,
            builder(context, ALERT, screen)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .build(),
        )

    /** Mengembalikan false bila Android menolak, misalnya karena izin dicabut. */
    fun startForeground(service: Service, id: Int, notification: Notification, type: Int): Boolean =
        runCatching {
            ServiceCompat.startForeground(
                service,
                id,
                notification,
                if (Build.VERSION.SDK_INT >= 29) type else 0,
            )
        }
        .onFailure { android.util.Log.w("Mandala", "Layanan latar depan ditolak", it) }
        .isSuccess
}
