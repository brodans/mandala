package com.mandala.net.data

import com.mandala.core.geo.Geo
import com.mandala.core.geo.GeoPoint
import com.mandala.core.geo.Place
import com.mandala.core.geo.Places
import com.mandala.core.geo.RouteResult
import com.mandala.core.geo.Routing
import com.mandala.core.geo.RoutingException
import com.mandala.core.geo.TravelMode
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request

/** Pencarian alamat dan rute jalan. */
class PlaceService(private val http: OkHttpClient) {
    private fun get(url: String): Pair<Int, String> =
        http.newCall(Request.Builder().url(url).build()).execute().use {
            it.code to it.body.string()
        }

    suspend fun search(query: String, near: GeoPoint?): List<Place> =
        withContext(Dispatchers.IO) {
            Geo.parse(query)?.let {
                return@withContext listOf(Place("Koordinat", query.trim(), it))
            }
            val (code, body) = get(Places.searchUrl(query, near))
            if (code != 200) throw IOException("Pencarian ditolak ($code)")
            Places.parseSearch(body)
        }

    suspend fun addressOf(point: GeoPoint): String? =
        withContext(Dispatchers.IO) {
            runCatching { Places.parseReverse(get(Places.reverseUrl(point)).second) }.getOrNull()
        }

    /** Mencoba peladen cadangan bila yang utama tidak menjawab. */
    suspend fun route(stops: List<GeoPoint>, mode: TravelMode): List<RouteResult> =
        withContext(Dispatchers.IO) {
            var problem: Exception? = null
            for (url in Routing.urls(stops, mode)) {
                try {
                    return@withContext Routing.parse(get(url).second)
                } catch (e: RoutingException) {
                    problem = e
                } catch (e: IOException) {
                    problem =
                        problem
                            ?: RoutingException(
                                "Peladen rute tidak bisa dihubungi. Periksa internet Anda."
                            )
                }
            }
            throw problem ?: RoutingException("Rute tidak ditemukan")
        }
}
