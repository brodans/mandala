package com.mandala.net.data

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.telephony.CellIdentityNr
import android.telephony.CellInfo
import android.telephony.CellInfoGsm
import android.telephony.CellInfoLte
import android.telephony.CellInfoNr
import android.telephony.CellInfoWcdma
import android.telephony.CellSignalStrengthLte
import android.telephony.CellSignalStrengthNr
import android.telephony.SubscriptionInfo
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import com.mandala.core.cell.CellBands
import com.mandala.core.cell.Channel
import com.mandala.core.cell.Radio
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn

data class CellSite(
    val radio: Radio,
    val registered: Boolean,
    val dbm: Int?,
    val plmn: String?,
    val cellId: Long?,
    val area: Int?,
    val physicalId: Int?,
    val channelNumber: Int?,
    val channel: Channel?,
    val rsrq: Int? = null,
    val sinr: Int? = null,
    val timingAdvance: Int? = null,
    val bandwidthKhz: Int? = null,
) {
    /** Nomor menara dan sektor. */
    val tower: Pair<Long, Long>?
        get() =
            when (radio) {
                Radio.LTE ->
                    cellId?.toInt()?.let(CellBands::enb)?.let {
                        it.first.toLong() to it.second.toLong()
                    }
                Radio.NR -> cellId?.let { CellBands.gnb(it) }
                else -> null
            }

    /** Jarak kasar dari timing advance LTE: 78 meter tiap langkah. */
    val distanceMeters: Int?
        get() = if (radio == Radio.LTE) timingAdvance?.let { it * 78 } else null
}

data class SimSignal(
    val slot: Int,
    val subscriptionId: Int,
    val name: String,
    val operator: String,
    val plmn: String,
    val networkLabel: String,
    val roaming: Boolean,
    val dataSim: Boolean,
    val serving: CellSite?,
    val dbm: Int?,
    val radio: Radio?,
    /** 5G NSA: jangkar LTE dengan tambahan NR. */
    val nsa: Boolean = false,
)

data class SignalSnapshot(
    val allowed: Boolean = false,
    val airplane: Boolean = false,
    val sims: List<SimSignal> = emptyList(),
    val neighbors: List<CellSite> = emptyList(),
    val history: Map<Int, List<Int?>> = emptyMap(),
) {
    val main: SimSignal?
        get() = sims.firstOrNull { it.dataSim } ?: sims.firstOrNull()
}

/** Membaca modem tiap dua detik selama ada layar atau widget yang melihatnya. */
class SignalReader(private val context: Context, scope: CoroutineScope) {
    private val telephony = context.getSystemService(TelephonyManager::class.java)
    private val subscriptions = context.getSystemService(SubscriptionManager::class.java)
    private val history = mutableMapOf<Int, ArrayDeque<Int?>>()

    val state: StateFlow<SignalSnapshot> = flow {
        while (true) {
            emit(record(read()))
            delay(2_000)
        }
    }
        .flowOn(Dispatchers.IO)
        .stateIn(scope, SharingStarted.WhileSubscribed(4_000), SignalSnapshot())

    private fun allowed(permission: String) =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    private fun record(s: SignalSnapshot): SignalSnapshot {
        s.sims.forEach { sim ->
            history
                .getOrPut(sim.slot) { ArrayDeque() }
                .apply {
                    addLast(sim.dbm)
                    while (size > HISTORY) removeFirst()
                }
        }
        return s.copy(history = history.mapValues { it.value.toList() })
    }

    @SuppressLint("MissingPermission")
    fun read(): SignalSnapshot {
        val airplane =
            android.provider.Settings.Global.getInt(
                context.contentResolver,
                android.provider.Settings.Global.AIRPLANE_MODE_ON,
                0,
            ) == 1
        if (!allowed(Manifest.permission.READ_PHONE_STATE))
            return SignalSnapshot(airplane = airplane)
        val cells =
            if (allowed(Manifest.permission.ACCESS_FINE_LOCATION)) refreshCells().mapNotNull(::site)
            else emptyList()
        val subs = runCatching { subscriptions.activeSubscriptionInfoList }.getOrNull().orEmpty()
        val used = mutableSetOf<CellSite>()
        val dataSub = SubscriptionManager.getDefaultDataSubscriptionId()
        val sims =
            subs
                .sortedBy { it.simSlotIndex }
                .map { sub ->
                    sim(sub, cells.filter { it.registered && it !in used }, dataSub).also { s ->
                        s.serving?.let(used::add)
                    }
                }
        return SignalSnapshot(
            allowed = true,
            airplane = airplane,
            sims = sims,
            neighbors = cells.filter { it !in used }.sortedByDescending { it.dbm ?: -999 },
        )
    }

    /** Meminta data segar; tanpa ini Android sering memberi hasil lama. */
    @SuppressLint("MissingPermission")
    private fun refreshCells(): List<CellInfo> {
        if (Build.VERSION.SDK_INT >= 29)
            runCatching {
                telephony.requestCellInfoUpdate(
                    { it.run() },
                    object : TelephonyManager.CellInfoCallback() {
                        override fun onCellInfo(cellInfo: MutableList<CellInfo>) = Unit
                    },
                )
            }
        return runCatching { telephony.allCellInfo }.getOrNull().orEmpty()
    }

    @SuppressLint("MissingPermission")
    private fun sim(sub: SubscriptionInfo, registered: List<CellSite>, dataSub: Int): SimSignal {
        val tm = telephony.createForSubscriptionId(sub.subscriptionId)
        val plmn = tm.networkOperator.orEmpty()
        val type = runCatching {
            tm.dataNetworkType
        }
            .getOrDefault(TelephonyManager.NETWORK_TYPE_UNKNOWN)
        val voice = runCatching {
            tm.voiceNetworkType
        }
            .getOrDefault(TelephonyManager.NETWORK_TYPE_UNKNOWN)
        val radio = radioOf(type) ?: radioOf(voice)
        val matches = registered.filter { plmn.isNotEmpty() && it.plmn == plmn }
        val serving =
            matches.firstOrNull { it.radio == radio }
                ?: matches.firstOrNull()
                ?: registered.firstOrNull { it.plmn == null }
        val strengths =
            if (Build.VERSION.SDK_INT >= 29)
                runCatching { tm.signalStrength?.cellSignalStrengths }.getOrNull().orEmpty()
            else emptyList()
        val nr =
            if (Build.VERSION.SDK_INT >= 29)
                strengths.filterIsInstance<CellSignalStrengthNr>().firstOrNull()
            else null
        val own = strengths.firstOrNull()?.dbm.known()
        val lte = strengths.filterIsInstance<CellSignalStrengthLte>().firstOrNull()
        val nsa = radio == Radio.LTE && nr?.dbm.known() != null
        val detailed = serving?.let {
            if (it.radio == Radio.LTE && lte != null)
                it.copy(
                    rsrq = it.rsrq ?: lte.rsrq.known(),
                    sinr = it.sinr ?: lte.rssnr.known()?.let(::snr),
                )
            else it
        }
        return SimSignal(
            slot = sub.simSlotIndex,
            subscriptionId = sub.subscriptionId,
            name = sub.displayName?.toString()?.ifBlank { null } ?: "SIM ${sub.simSlotIndex + 1}",
            operator =
                tm.networkOperatorName.orEmpty().ifBlank { sub.carrierName?.toString().orEmpty() },
            plmn = plmn,
            networkLabel = if (nsa) "5G NSA" else label(type).ifEmpty { label(voice) },
            roaming = tm.isNetworkRoaming,
            dataSim = sub.subscriptionId == dataSub,
            serving = detailed,
            dbm = own ?: serving?.dbm,
            radio = radio ?: serving?.radio,
            nsa = nsa,
        )
    }

    private fun site(info: CellInfo): CellSite? =
        when {
            info is CellInfoLte -> {
                val id = info.cellIdentity
                val s = info.cellSignalStrength
                CellSite(
                    radio = Radio.LTE,
                    registered = info.isRegistered,
                    dbm = s.dbm.known(),
                    plmn = plmn(id.mcc(), id.mnc()),
                    cellId = id.ci.known()?.toLong(),
                    area = id.tac.known(),
                    physicalId = id.pci.known(),
                    channelNumber = id.earfcn.known(),
                    channel = id.earfcn.known()?.let(CellBands::lteOf),
                    rsrq = s.rsrq.known(),
                    sinr = s.rssnr.known()?.let(::snr),
                    timingAdvance = s.timingAdvance.known(),
                    bandwidthKhz = if (Build.VERSION.SDK_INT >= 28) id.bandwidth.known() else null,
                )
            }
            Build.VERSION.SDK_INT >= 29 && info is CellInfoNr -> {
                val id = info.cellIdentity as CellIdentityNr
                val s = info.cellSignalStrength as CellSignalStrengthNr
                val band = if (Build.VERSION.SDK_INT >= 30) id.bands.firstOrNull() else null
                CellSite(
                    radio = Radio.NR,
                    registered = info.isRegistered,
                    dbm = (s.ssRsrp.known() ?: s.csiRsrp.known()) ?: s.dbm.known(),
                    plmn = plmn(id.mccString, id.mncString),
                    cellId = id.nci.takeIf { it != Long.MAX_VALUE && it > 0 },
                    area = id.tac.known(),
                    physicalId = id.pci.known(),
                    channelNumber = id.nrarfcn.known(),
                    channel = id.nrarfcn.known()?.let { CellBands.nrOf(it, band) },
                    rsrq = s.ssRsrq.known(),
                    sinr = s.ssSinr.known(),
                )
            }
            info is CellInfoWcdma -> {
                val id = info.cellIdentity
                CellSite(
                    radio = Radio.WCDMA,
                    registered = info.isRegistered,
                    dbm = info.cellSignalStrength.dbm.known(),
                    plmn =
                        if (Build.VERSION.SDK_INT >= 28) plmn(id.mccString, id.mncString) else null,
                    cellId = id.cid.known()?.toLong(),
                    area = id.lac.known(),
                    physicalId = id.psc.known(),
                    channelNumber = id.uarfcn.known(),
                    channel = id.uarfcn.known()?.let(CellBands::wcdmaOf),
                )
            }
            info is CellInfoGsm -> {
                val id = info.cellIdentity
                CellSite(
                    radio = Radio.GSM,
                    registered = info.isRegistered,
                    dbm = info.cellSignalStrength.dbm.known(),
                    plmn =
                        if (Build.VERSION.SDK_INT >= 28) plmn(id.mccString, id.mncString) else null,
                    cellId = id.cid.known()?.toLong(),
                    area = id.lac.known(),
                    physicalId = id.bsic.known(),
                    channelNumber = id.arfcn.known(),
                    channel = id.arfcn.known()?.let(CellBands::gsmOf),
                    timingAdvance = info.cellSignalStrength.timingAdvance.known(),
                )
            }
            else -> null
        }

    private fun android.telephony.CellIdentityLte.mcc() =
        if (Build.VERSION.SDK_INT >= 28) mccString else null

    private fun android.telephony.CellIdentityLte.mnc() =
        if (Build.VERSION.SDK_INT >= 28) mncString else null

    private fun plmn(mcc: String?, mnc: String?) =
        if (mcc != null && mnc != null) mcc + mnc else null

    /** Android memakai Integer.MAX_VALUE untuk nilai yang tidak dilaporkan modem. */
    private fun Int?.known(): Int? = this?.takeIf { it != Int.MAX_VALUE && it != Int.MIN_VALUE }

    /** Sebagian modem lama melaporkan RSSNR dalam sepersepuluh dB. */
    private fun snr(v: Int): Int = if (v > 40 || v < -30) v / 10 else v

    companion object {
        const val HISTORY = 60

        fun radioOf(type: Int): Radio? =
            when (type) {
                TelephonyManager.NETWORK_TYPE_NR -> Radio.NR
                TelephonyManager.NETWORK_TYPE_LTE,
                TelephonyManager.NETWORK_TYPE_IWLAN -> Radio.LTE
                TelephonyManager.NETWORK_TYPE_HSPAP,
                TelephonyManager.NETWORK_TYPE_HSPA,
                TelephonyManager.NETWORK_TYPE_HSDPA,
                TelephonyManager.NETWORK_TYPE_HSUPA,
                TelephonyManager.NETWORK_TYPE_UMTS,
                TelephonyManager.NETWORK_TYPE_TD_SCDMA -> Radio.WCDMA
                TelephonyManager.NETWORK_TYPE_EDGE,
                TelephonyManager.NETWORK_TYPE_GPRS,
                TelephonyManager.NETWORK_TYPE_GSM -> Radio.GSM
                else -> null
            }

        fun label(type: Int): String =
            when (type) {
                TelephonyManager.NETWORK_TYPE_NR -> "5G SA"
                TelephonyManager.NETWORK_TYPE_LTE -> "4G LTE"
                TelephonyManager.NETWORK_TYPE_IWLAN -> "Wi-Fi Calling"
                TelephonyManager.NETWORK_TYPE_HSPAP -> "3G HSPA+"
                TelephonyManager.NETWORK_TYPE_HSPA,
                TelephonyManager.NETWORK_TYPE_HSDPA,
                TelephonyManager.NETWORK_TYPE_HSUPA -> "3G HSPA"
                TelephonyManager.NETWORK_TYPE_UMTS,
                TelephonyManager.NETWORK_TYPE_TD_SCDMA -> "3G"
                TelephonyManager.NETWORK_TYPE_EDGE -> "2G EDGE"
                TelephonyManager.NETWORK_TYPE_GPRS,
                TelephonyManager.NETWORK_TYPE_GSM -> "2G"
                else -> ""
            }
    }
}
