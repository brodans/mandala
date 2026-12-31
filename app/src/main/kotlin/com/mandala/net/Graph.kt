package com.mandala.net

import android.annotation.SuppressLint
import android.app.Application
import android.content.Context
import com.mandala.core.speed.SpeedResult
import com.mandala.net.data.AppCatalog
import com.mandala.net.data.AppEvent
import com.mandala.net.data.BlockedCall
import com.mandala.net.data.BlockedTraffic
import com.mandala.net.data.CallHistory
import com.mandala.net.data.Contacts
import com.mandala.net.data.DeviceReader
import com.mandala.net.data.EventKind
import com.mandala.net.data.Journal
import com.mandala.net.data.LanScanner
import com.mandala.net.data.NetworkMonitor
import com.mandala.net.data.OuiBook
import com.mandala.net.data.PlaceService
import com.mandala.net.data.RecordDb
import com.mandala.net.data.RedialSession
import com.mandala.net.data.Settings
import com.mandala.net.data.SignalReader
import com.mandala.net.data.SpeedTester
import com.mandala.net.data.Updater
import com.mandala.net.data.VpnCatalog
import com.mandala.net.data.WifiReader
import com.mandala.net.platform.Notifications
import com.mandala.net.service.FirewallControl
import com.mandala.net.service.MockControl
import com.mandala.net.service.NetMeterService
import com.mandala.net.service.RedialControl
import com.mandala.net.service.UpdateJob
import com.mandala.net.service.VpnControl
import com.mandala.net.widget.Widgets
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import okhttp3.OkHttpClient

/** Semua objek yang berumur sepanjang aplikasi. */
class Graph(val context: Context) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val settings = Settings(context)

    val http: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                chain.proceed(
                    chain
                        .request()
                        .newBuilder()
                        .header("User-Agent", "Mandala/${BuildConfig.VERSION_NAME} (Android)")
                        .build()
                )
            }
            .build()
    }

    private val db = RecordDb(context)
    val events = Journal(db, scope, "peristiwa", AppEvent.serializer(), 400)
    val blockedCalls = Journal(db, scope, "panggilan_diblokir", BlockedCall.serializer(), 300)
    val redials = Journal(db, scope, "redial", RedialSession.serializer(), 100)
    val speeds = Journal(db, scope, "kecepatan", SpeedResult.serializer(), 200)
    val blockedTraffic = Journal(db, scope, "firewall", BlockedTraffic.serializer(), 400)

    val network by lazy { NetworkMonitor(context, scope) }
    val signal by lazy { SignalReader(context, scope) }
    val oui by lazy { OuiBook(context) }
    val wifi by lazy { WifiReader(context, scope, oui) }
    val lan by lazy { LanScanner(context, http) }
    val contacts by lazy { Contacts(context, scope) }
    val calls by lazy { CallHistory(context, scope) }
    val device by lazy { DeviceReader(context) }
    val apps by lazy { AppCatalog(context, scope) }
    val places by lazy { PlaceService(http) }
    val vpnCatalog by lazy { VpnCatalog(context, http) }

    val speed by lazy { SpeedTester(this) }
    val redial by lazy { RedialControl(this) }
    val vpn by lazy { VpnControl(this) }
    val firewall by lazy { FirewallControl(this) }
    val mock by lazy { MockControl(this) }
    val updater by lazy { Updater(this) }

    fun log(kind: EventKind, title: String, detail: String = "", problem: Boolean = false) =
        events.add(AppEvent(kind, title, detail, problem))
}

class MandalaApp : Application() {
    override fun onCreate() {
        super.onCreate()
        graph = Graph(this)
        Notifications.createChannels(this)
        Widgets.watch(graph)
        NetMeterService.sync(this)
        UpdateJob.sync(this)
    }

    companion object {
        @SuppressLint("StaticFieldLeak")
        lateinit var graph: Graph
            private set
    }
}

val graph: Graph
    get() = MandalaApp.graph
