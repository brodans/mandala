package com.mandala.core.geo

import java.net.URLEncoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

data class Place(val name: String, val address: String, val point: GeoPoint)

/** Pencarian alamat lewat Nominatim. */
object Places {
    private val json = Json { ignoreUnknownKeys = true }
    private const val HOST = "https://nominatim.openstreetmap.org"

    fun searchUrl(query: String, near: GeoPoint?): String {
        val q = URLEncoder.encode(query.trim(), "UTF-8")
        val box =
            near
                ?.let { "&viewbox=${it.lng - 1},${it.lat + 1},${it.lng + 1},${it.lat - 1}" }
                .orEmpty()
        return "$HOST/search?format=jsonv2&limit=8&accept-language=id&q=$q$box"
    }

    fun reverseUrl(point: GeoPoint): String =
        "$HOST/reverse?format=jsonv2&accept-language=id&zoom=18&lat=${point.lat}&lon=${point.lng}"

    fun parseSearch(body: String): List<Place> =
        json.parseToJsonElement(body).jsonArray.mapNotNull { e ->
            val o = e.jsonObject
            val lat =
                o["lat"]?.jsonPrimitive?.contentOrNull?.toDoubleOrNull() ?: return@mapNotNull null
            val lng =
                o["lon"]?.jsonPrimitive?.contentOrNull?.toDoubleOrNull() ?: return@mapNotNull null
            val full = o["display_name"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val name = o["name"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val title = name.ifBlank { full.substringBefore(',') }
            Place(title, full.removePrefix(title).trimStart(',', ' '), GeoPoint(lat, lng))
        }

    fun parseReverse(body: String): String? =
        json.parseToJsonElement(body).jsonObject["display_name"]?.jsonPrimitive?.contentOrNull
}
