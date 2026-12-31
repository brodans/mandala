package com.mandala.net.tile

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.mandala.net.MainActivity
import com.mandala.net.graph
import com.mandala.net.platform.Special
import com.mandala.net.service.VpnStatus
import com.mandala.net.ui.Screen
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

data class TileLook(val active: Boolean, val subtitle: String, val busy: Boolean = false)

abstract class MandalaTile : TileService() {
    private var scope: CoroutineScope? = null

    abstract val look: Flow<TileLook>
    abstract val screen: Screen

    abstract fun toggle()

    /** Benar bila layar aplikasi harus dibuka dulu, misalnya untuk meminta izin. */
    abstract fun needsApp(): Boolean

    override fun onStartListening() {
        scope?.cancel()
        scope =
            CoroutineScope(SupervisorJob() + Dispatchers.Main).also { s ->
                s.launch { look.collect(::draw) }
            }
    }

    override fun onStopListening() {
        scope?.cancel()
        scope = null
    }

    override fun onClick() {
        if (needsApp()) openApp() else toggle()
    }

    private fun draw(look: TileLook) {
        val tile = qsTile ?: return
        tile.state = if (look.active) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        if (Build.VERSION.SDK_INT >= 29) tile.subtitle = look.subtitle
        tile.contentDescription = "${tile.label}, ${look.subtitle}"
        tile.updateTile()
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    private fun openApp() {
        val intent = MainActivity.intent(this, screen).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (Build.VERSION.SDK_INT >= 34)
            startActivityAndCollapse(
                PendingIntent.getActivity(
                    this,
                    90,
                    intent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                )
            )
        else @Suppress("DEPRECATION") startActivityAndCollapse(intent)
    }
}

class VpnTile : MandalaTile() {
    override val screen = Screen.VPN
    override val look
        get() =
            graph.vpn.flow.map {
                TileLook(
                    it.active,
                    if (it.status == VpnStatus.ON) it.title
                    else if (it.active) it.status.label else "Mati",
                    it.busy,
                )
            }

    override fun needsApp() = !graph.vpn.flow.value.active && !Special.vpnReady(this)

    override fun toggle() = graph.vpn.toggle()
}

class FirewallTile : MandalaTile() {
    override val screen = Screen.FIREWALL
    override val look
        get() =
            graph.firewall.flow.map {
                TileLook(
                    it.running,
                    when {
                        it.pausedByVpn -> "Dijeda VPN"
                        it.running -> "${it.blockedApps.size} diblokir"
                        else -> "Mati"
                    },
                )
            }

    override fun needsApp() = !graph.settings.firewallOn.value && !Special.vpnReady(this)

    override fun toggle() = graph.firewall.toggle()
}
