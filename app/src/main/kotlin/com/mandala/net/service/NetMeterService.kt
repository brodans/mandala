package com.mandala.net.service

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.os.Build
import android.os.IBinder
import androidx.core.content.ContextCompat
import androidx.core.graphics.createBitmap
import androidx.core.graphics.drawable.IconCompat
import com.mandala.core.text.Formats
import com.mandala.net.data.Traffic
import com.mandala.net.graph
import com.mandala.net.platform.Notifications
import com.mandala.net.ui.Screen
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/** Menampilkan kecepatan jaringan sebagai ikon di status bar. */
class NetMeterService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val type =
            if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
        if (
            !Notifications.startForeground(
                this,
                Notifications.ID_METER,
                notification(Traffic(), ""),
                type,
            )
        ) {
            stopSelf()
            return
        }
        scope.launch {
            combine(graph.network.traffic, graph.network.state, graph.signal.state) { t, net, signal
                    ->
                    val cell =
                        signal.main?.let {
                            "${it.operator} ${it.networkLabel} ${it.dbm?.let { d -> "$d dBm" }.orEmpty()}"
                                .trim()
                        }
                    t to
                        listOfNotNull(net.label + if (net.vpn) " + VPN" else "", cell)
                            .joinToString(" · ")
                }
                .collect { (t, text) ->
                    Notifications.show(
                        this@NetMeterService,
                        Notifications.ID_METER,
                        notification(t, text),
                    )
                }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            graph.settings.meterInStatusBar.value = false
            stopSelf()
        }
        return START_STICKY
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun notification(t: Traffic, text: String) =
        Notifications.ongoing(this, Notifications.METER, Screen.HOME)
            .setSmallIcon(IconCompat.createWithBitmap(icon(t.down + t.up)))
            .setContentTitle(
                "↓ ${Formats.bytesPerSecond(t.down)}   ↑ ${Formats.bytesPerSecond(t.up)}"
            )
            .setContentText(text)
            .addAction(
                0,
                "Matikan",
                Notifications.service(this, NetMeterService::class.java, STOP, 71),
            )
            .build()

    companion object {
        private const val STOP = "henti"
        private const val SIZE = 96

        /** Ikon status bar hanya memakai saluran alfa, jadi angkanya digambar putih. */
        fun icon(bytesPerSecond: Long): Bitmap {
            val (value, unit) =
                when {
                    bytesPerSecond >= 10_000_000 -> "${bytesPerSecond / 1_000_000}" to "MB/s"
                    bytesPerSecond >= 1_000_000 ->
                        Formats.decimal(bytesPerSecond / 1e6, 1) to "MB/s"
                    else -> "${bytesPerSecond / 1_000}" to "KB/s"
                }
            val bitmap = createBitmap(SIZE, SIZE)
            val canvas = Canvas(bitmap)
            val paint =
                Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = android.graphics.Color.WHITE
                    textAlign = Paint.Align.CENTER
                    typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
                }
            paint.textSize = 58f
            val wide = paint.measureText(value)
            if (wide > SIZE) paint.textSize = 58f * SIZE / wide
            canvas.drawText(value, SIZE / 2f, 50f, paint)
            paint.textSize = 36f
            canvas.drawText(unit, SIZE / 2f, 88f, paint)
            return bitmap
        }

        fun sync(context: Context) {
            val intent = Intent(context, NetMeterService::class.java)
            if (graph.settings.meterInStatusBar.value)
                runCatching { ContextCompat.startForegroundService(context, intent) }
            else context.stopService(intent)
        }
    }
}
