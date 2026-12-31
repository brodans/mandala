package com.mandala.net.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.TrafficStats
import android.os.SystemClock
import com.mandala.core.firewall.Link
import java.net.Inet4Address
import java.net.Inet6Address
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn

data class NetworkState(
    val link: Link = Link.NONE,
    val vpn: Boolean = false,
    val validated: Boolean = false,
    val captive: Boolean = false,
    val metered: Boolean = false,
    val interfaceName: String? = null,
    val ipv4: String? = null,
    val prefix: Int? = null,
    val ipv6: String? = null,
    val gateway: String? = null,
    val dns: List<String> = emptyList(),
    val privateDns: String? = null,
    val mtu: Int? = null,
) {
    val label: String
        get() =
            when (link) {
                Link.WIFI -> "Wi-Fi"
                Link.MOBILE -> "Data seluler"
                Link.OTHER -> "Kabel atau lainnya"
                Link.NONE -> "Tidak ada jaringan"
            }
}

data class Traffic(val down: Long = 0, val up: Long = 0)

/** Jaringan aktif dan lalu lintas perangkat. */
class NetworkMonitor(context: Context, scope: CoroutineScope) {
    private val manager = context.getSystemService(ConnectivityManager::class.java)

    val state: StateFlow<NetworkState> = callbackFlow {
        fun push() = trySend(read())
        val callback =
            object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    push()
                }

                override fun onLost(network: Network) {
                    push()
                }

                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                    push()
                }

                override fun onLinkPropertiesChanged(network: Network, link: LinkProperties) {
                    push()
                }
            }
        push()
        manager.registerDefaultNetworkCallback(callback)
        awaitClose { manager.unregisterNetworkCallback(callback) }
    }
        .conflate()
        .distinctUntilChanged()
        .flowOn(Dispatchers.Default)
        .stateIn(scope, SharingStarted.WhileSubscribed(5_000), read())

    /** Byte per detik di seluruh perangkat, dibaca tiap detik. */
    val traffic: StateFlow<Traffic> = flow {
        var rx = TrafficStats.getTotalRxBytes()
        var tx = TrafficStats.getTotalTxBytes()
        var at = SystemClock.elapsedRealtime()
        while (true) {
            delay(1_000)
            val r = TrafficStats.getTotalRxBytes()
            val t = TrafficStats.getTotalTxBytes()
            val now = SystemClock.elapsedRealtime()
            val ms = (now - at).coerceAtLeast(1)
            // Penghitung kembali ke nol saat antarmuka berganti.
            emit(
                Traffic(
                    (r - rx).coerceAtLeast(0) * 1000 / ms,
                    (t - tx).coerceAtLeast(0) * 1000 / ms,
                )
            )
            rx = r
            tx = t
            at = now
        }
    }
        .stateIn(scope, SharingStarted.WhileSubscribed(3_000), Traffic())

    fun read(): NetworkState {
        val active = runCatching { manager.activeNetwork }.getOrNull() ?: return NetworkState()
        val caps = manager.getNetworkCapabilities(active) ?: return NetworkState()
        val vpn = caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
        val link = manager.getLinkProperties(active)
        val addresses = link?.linkAddresses.orEmpty()
        val v4 = addresses.firstOrNull { it.address is Inet4Address }
        val v6 = addresses.firstOrNull {
            it.address is Inet6Address && !it.address.isLinkLocalAddress
        }
        val gateway =
            link?.routes?.firstOrNull { it.isDefaultRoute && it.gateway is Inet4Address }?.gateway
        return NetworkState(
            link = linkOf(caps),
            vpn = vpn,
            validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED),
            captive = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL),
            metered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED),
            interfaceName = link?.interfaceName,
            ipv4 = v4?.address?.hostAddress,
            prefix = v4?.prefixLength,
            ipv6 = v6?.address?.hostAddress,
            gateway = gateway?.hostAddress?.takeIf { it != "0.0.0.0" },
            dns = link?.dnsServers.orEmpty().mapNotNull { it.hostAddress },
            privateDns =
                if (android.os.Build.VERSION.SDK_INT >= 28) link?.privateDnsServerName else null,
            mtu =
                if (android.os.Build.VERSION.SDK_INT >= 29) link?.mtu?.takeIf { it > 0 } else null,
        )
    }

    private fun linkOf(caps: NetworkCapabilities): Link =
        when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> Link.WIFI
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> Link.MOBILE
            // Beberapa versi Android tidak menyebut jaringan di balik VPN.
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> underlying()
            else -> Link.OTHER
        }

    /** Jaringan fisik yang tetap terbaca walaupun VPN sedang menyala. */
    @Suppress("DEPRECATION")
    fun underlying(): Link {
        val all =
            manager.allNetworks.mapNotNull(manager::getNetworkCapabilities).filter {
                it.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                    it.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
            }
        return when {
            all.any { it.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) } -> Link.WIFI
            all.any { it.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) } -> Link.MOBILE
            all.isNotEmpty() -> Link.OTHER
            else -> Link.NONE
        }
    }

    /** Jaringan Wi-Fi fisik, dipakai pemindai LAN supaya tidak lewat VPN. */
    @Suppress("DEPRECATION")
    fun wifiNetwork(): Pair<Network, LinkProperties>? =
        manager.allNetworks.firstNotNullOfOrNull { n ->
            val caps = manager.getNetworkCapabilities(n) ?: return@firstNotNullOfOrNull null
            if (
                !caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                    !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
            )
                return@firstNotNullOfOrNull null
            manager.getLinkProperties(n)?.let { n to it }
        }
}
