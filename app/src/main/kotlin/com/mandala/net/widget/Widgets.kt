package com.mandala.net.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import com.mandala.core.cell.CellQuality
import com.mandala.core.cell.Radio
import com.mandala.core.firewall.Link
import com.mandala.core.text.Formats
import com.mandala.net.Graph
import com.mandala.net.MainActivity
import com.mandala.net.R
import com.mandala.net.graph
import com.mandala.net.platform.Special
import com.mandala.net.service.VpnStatus
import com.mandala.net.ui.Screen
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class WidgetInfo(val title: String, val detail: String, val provider: Class<out MandalaWidget>)

object Widgets {
    val all =
        listOf(
            WidgetInfo(
                "Status jaringan",
                "Sinyal, operator, VPN, dan firewall",
                StatusWidget::class.java,
            ),
            WidgetInfo(
                "Tombol cepat",
                "VPN, firewall, telepon ulang, dan lokasi",
                ActionsWidget::class.java,
            ),
            WidgetInfo(
                "Kecepatan internet",
                "Hasil tes terakhir dan tombol tes",
                SpeedWidget::class.java,
            ),
        )

    /** Menggambar ulang widget setiap kali isinya berubah selama proses aplikasi hidup. */
    @OptIn(FlowPreview::class)
    fun watch(graph: Graph) {
        graph.scope.launch {
            combine(
                    graph.vpn.flow.map { it.status to it.title }.distinctUntilChanged(),
                    graph.firewall.flow
                        .map { Triple(it.running, it.pausedByVpn, it.blockedApps.size) }
                        .distinctUntilChanged(),
                    graph.speeds.flow.map { it.firstOrNull()?.id }.distinctUntilChanged(),
                    graph.speed.flow.map { it.phase }.distinctUntilChanged(),
                    graph.network.state,
                ) { a, b, c, d, e ->
                    listOf(a, b, c, d, e)
                }
                .debounce(400)
                .collect { refresh(graph.context) }
        }
    }

    suspend fun refresh(context: Context) =
        withContext(Dispatchers.IO) {
            val manager = AppWidgetManager.getInstance(context)
            all.forEach { w ->
                val ids = manager.getAppWidgetIds(ComponentName(context, w.provider))
                if (ids.isNotEmpty()) {
                    val views = w.provider.getDeclaredConstructor().newInstance().build(context)
                    runCatching { manager.updateAppWidget(ids, views) }
                }
            }
        }
}

abstract class MandalaWidget : AppWidgetProvider() {
    abstract fun build(context: Context): RemoteViews

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val pending = goAsync()
        graph.scope.launch(Dispatchers.IO) {
            try {
                manager.updateAppWidget(ids, build(context))
            } finally {
                pending.finish()
            }
        }
    }

    protected fun open(context: Context, screen: Screen): PendingIntent =
        PendingIntent.getActivity(
            context,
            200 + screen.ordinal,
            MainActivity.intent(context, screen).setAction("widget-${screen.name}"),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    protected fun action(context: Context, action: String): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            action.hashCode(),
            Intent(context, WidgetActionReceiver::class.java).setAction(action),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
}

class StatusWidget : MandalaWidget() {
    override fun build(context: Context): RemoteViews {
        val v = RemoteViews(context.packageName, R.layout.widget_status)
        val net = graph.network.read()
        val sim = runCatching { graph.signal.read().main }.getOrNull()
        val vpn = graph.vpn.flow.value
        val firewall = graph.firewall.flow.value
        val quality = CellQuality.ofPower(sim?.radio ?: Radio.LTE, sim?.dbm)
        v.setTextViewText(
            R.id.judul,
            if (net.link == Link.MOBILE) sim?.operator?.ifBlank { null } ?: net.label
            else net.label,
        )
        v.setTextViewText(
            R.id.rincian,
            if (sim == null) "Sinyal seluler tidak terbaca"
            else
                listOfNotNull(
                        if (net.link != Link.MOBILE) sim.operator.ifBlank { null } else null,
                        sim.networkLabel.ifBlank { null },
                        sim.dbm?.let { "$it dBm" },
                        quality.label,
                    )
                    .joinToString(" · "),
        )
        v.setProgressBar(
            R.id.sinyal,
            100,
            sim?.dbm?.let { (CellQuality.fraction(sim.radio ?: Radio.LTE, it) * 100).toInt() } ?: 0,
            false,
        )
        v.setTextViewText(
            R.id.vpn,
            "VPN " + if (vpn.status == VpnStatus.ON) vpn.title else vpn.status.label.lowercase(),
        )
        v.setTextViewText(
            R.id.firewall,
            if (firewall.running) "Firewall ${firewall.blockedApps.size} diblokir"
            else if (firewall.pausedByVpn) "Firewall dijeda" else "Firewall mati",
        )
        v.setOnClickPendingIntent(R.id.akar, open(context, Screen.HOME))
        v.setOnClickPendingIntent(R.id.segarkan, action(context, WidgetActionReceiver.REFRESH))
        return v
    }
}

class ActionsWidget : MandalaWidget() {
    override fun build(context: Context): RemoteViews {
        val v = RemoteViews(context.packageName, R.layout.widget_actions)
        val vpn = graph.vpn.flow.value
        val firewall = graph.firewall.flow.value
        fun mark(id: Int, on: Boolean) =
            v.setInt(
                id,
                "setBackgroundResource",
                if (on) R.drawable.widget_button_on else R.drawable.widget_button,
            )
        mark(R.id.tombol_vpn, vpn.active)
        mark(R.id.tombol_firewall, firewall.running)
        mark(R.id.tombol_telepon, graph.redial.flow.value.running)
        mark(R.id.tombol_lokasi, graph.mock.flow.value.running)
        v.setTextViewText(R.id.teks_vpn, if (vpn.active) "VPN nyala" else "VPN")
        v.setTextViewText(
            R.id.teks_firewall,
            if (firewall.running) "${firewall.blockedApps.size} diblokir" else "Firewall",
        )
        val ready = Special.vpnReady(context)
        v.setOnClickPendingIntent(
            R.id.tombol_vpn,
            if (vpn.active || ready) action(context, WidgetActionReceiver.VPN)
            else open(context, Screen.VPN),
        )
        v.setOnClickPendingIntent(
            R.id.tombol_firewall,
            if (firewall.running || ready) action(context, WidgetActionReceiver.FIREWALL)
            else open(context, Screen.FIREWALL),
        )
        v.setOnClickPendingIntent(R.id.tombol_telepon, open(context, Screen.REDIAL))
        v.setOnClickPendingIntent(R.id.tombol_lokasi, open(context, Screen.LOCATION))
        return v
    }
}

class SpeedWidget : MandalaWidget() {
    override fun build(context: Context): RemoteViews {
        val v = RemoteViews(context.packageName, R.layout.widget_speed)
        val s = graph.speed.flow.value
        val last = graph.speeds.flow.value.firstOrNull()?.value
        v.setTextViewText(R.id.unduh, last?.let { Formats.mbps(it.downloadMbps) } ?: "–")
        v.setTextViewText(R.id.unggah, last?.let { Formats.mbps(it.uploadMbps) } ?: "–")
        v.setTextViewText(
            R.id.keterangan,
            if (s.running) s.phase.label
            else
                last?.let { "${it.network} · ${Formats.ago(it.at, System.currentTimeMillis())}" }
                    ?: "Belum pernah dites",
        )
        v.setViewVisibility(R.id.proses, if (s.running) View.VISIBLE else View.GONE)
        v.setOnClickPendingIntent(R.id.tes, open(context, Screen.SPEED))
        v.setOnClickPendingIntent(R.id.akar, open(context, Screen.SPEED))
        return v
    }
}

/** Tombol pada widget. Sentuhan widget memberi izin sementara untuk menyalakan layanan. */
class WidgetActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            VPN -> graph.vpn.toggle()
            FIREWALL -> graph.firewall.toggle()
            REFRESH -> {
                val pending = goAsync()
                graph.scope.launch {
                    try {
                        Widgets.refresh(context)
                    } finally {
                        pending.finish()
                    }
                }
            }
        }
    }

    companion object {
        const val VPN = "com.mandala.net.WIDGET_VPN"
        const val FIREWALL = "com.mandala.net.WIDGET_FIREWALL"
        const val REFRESH = "com.mandala.net.WIDGET_SEGARKAN"
    }
}
