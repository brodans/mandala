package com.mandala.net.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.mandala.net.graph

/**
 * Menyalakan kembali firewall dan penunjuk kecepatan setelah HP dinyalakan atau aplikasi
 * diperbarui.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (
            intent.action != Intent.ACTION_BOOT_COMPLETED &&
                intent.action != Intent.ACTION_MY_PACKAGE_REPLACED
        )
            return
        if (graph.settings.firewallOn.value && !graph.firewall.flow.value.running)
            graph.firewall.start()
        NetMeterService.sync(context)
        if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) graph.updater.onReplaced()
    }
}
