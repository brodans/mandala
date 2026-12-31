package com.mandala.core.geo

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

data class RouteStep(val text: String, val meters: Double, val at: GeoPoint)

data class RouteResult(
    val points: List<GeoPoint>,
    val meters: Double,
    val seconds: Double,
    val summary: String,
    val steps: List<RouteStep>,
)

class RoutingException(message: String) : Exception(message)

/** Alamat dan pembaca jawaban OSRM. */
object Routing {
    private val json = Json { ignoreUnknownKeys = true }

    /** Peladen FOSSGIS memisahkan profil mobil, sepeda, dan jalan kaki. */
    fun urls(stops: List<GeoPoint>, mode: TravelMode): List<String> {
        val path = stops.joinToString(";") { "${it.lng},${it.lat}" }
        val query = "overview=full&geometries=polyline6&steps=true&alternatives=${stops.size == 2}"
        val (host, profile) =
            when (mode.profile) {
                "foot" -> "routed-foot" to "foot"
                "bike" -> "routed-bike" to "bike"
                else -> "routed-car" to "driving"
            }
        val main = "https://routing.openstreetmap.de/$host/route/v1/$profile/$path?$query"
        // Peladen demo hanya punya profil mobil, jadi hanya menjadi cadangan untuk kendaraan.
        return if (profile == "driving")
            listOf(main, "https://router.project-osrm.org/route/v1/driving/$path?$query")
        else listOf(main)
    }

    fun parse(body: String): List<RouteResult> {
        val root =
            runCatching { json.parseToJsonElement(body).jsonObject }.getOrNull()
                ?: throw RoutingException("Jawaban peladen rute tidak terbaca")
        when (val code = root["code"]?.jsonPrimitive?.contentOrNull) {
            "Ok" -> Unit
            "NoRoute" ->
                throw RoutingException("Tidak ada jalan yang menghubungkan titik-titik ini")
            "NoSegment" -> throw RoutingException("Ada titik yang terlalu jauh dari jalan")
            else ->
                throw RoutingException("Peladen rute menolak permintaan (${code ?: "tanpa kode"})")
        }
        return root["routes"]!!
            .jsonArray
            .map { route(it.jsonObject) }
            .filter { it.points.size >= 2 }
    }

    private fun route(o: JsonObject): RouteResult {
        val legs = o["legs"]?.jsonArray ?: JsonArray(emptyList())
        val steps =
            legs.flatMap { it.jsonObject["steps"]?.jsonArray.orEmpty() }.map { it.jsonObject }
        val names = legs.mapNotNull { it.jsonObject["summary"]?.jsonPrimitive?.contentOrNull }
        return RouteResult(
            points = decode(o["geometry"]!!.jsonPrimitive.content, 1e6),
            meters = o["distance"]?.jsonPrimitive?.doubleOrNull ?: 0.0,
            seconds = o["duration"]?.jsonPrimitive?.doubleOrNull ?: 0.0,
            summary = names.filter { it.isNotBlank() }.joinToString(" · "),
            steps = steps.map(::step),
        )
    }

    private fun step(o: JsonObject): RouteStep {
        val maneuver = o["maneuver"]!!.jsonObject
        val at = maneuver["location"]!!.jsonArray
        val name = o["name"]?.jsonPrimitive?.contentOrNull.orEmpty()
        val type = maneuver["type"]?.jsonPrimitive?.contentOrNull.orEmpty()
        val modifier = maneuver["modifier"]?.jsonPrimitive?.contentOrNull.orEmpty()
        return RouteStep(
            text = instruction(type, modifier, name),
            meters = o["distance"]?.jsonPrimitive?.doubleOrNull ?: 0.0,
            at =
                GeoPoint(
                    at[1].jsonPrimitive.content.toDouble(),
                    at[0].jsonPrimitive.content.toDouble(),
                ),
        )
    }

    fun instruction(type: String, modifier: String, name: String): String {
        val direction =
            when (modifier) {
                "left" -> "Belok kiri"
                "right" -> "Belok kanan"
                "slight left" -> "Serong kiri"
                "slight right" -> "Serong kanan"
                "sharp left" -> "Belok tajam ke kiri"
                "sharp right" -> "Belok tajam ke kanan"
                "uturn" -> "Putar balik"
                else -> "Lurus"
            }
        val action =
            when (type) {
                "depart" -> "Mulai"
                "arrive" -> return "Tiba di tujuan"
                "roundabout",
                "rotary" -> "Masuk bundaran"
                "exit roundabout",
                "exit rotary" -> "Keluar bundaran"
                "merge" -> "Bergabung"
                "on ramp" -> "Masuk jalur penghubung"
                "off ramp" -> "Keluar jalur"
                else -> direction
            }
        return if (name.isBlank()) action else "$action ke $name"
    }

    /** Algoritme polyline Google. [factor] 1e6 untuk polyline6. */
    fun decode(text: String, factor: Double): List<GeoPoint> {
        val out = ArrayList<GeoPoint>()
        var i = 0
        var lat = 0L
        var lng = 0L
        fun next(): Long {
            var shift = 0
            var result = 0L
            while (i < text.length) {
                val b = text[i++].code - 63
                result = result or ((b and 0x1f).toLong() shl shift)
                shift += 5
                if (b < 0x20) break
            }
            return if (result and 1L != 0L) (result shr 1).inv() else result shr 1
        }
        while (i < text.length) {
            lat += next()
            lng += next()
            out += GeoPoint(lat / factor, lng / factor)
        }
        return out
    }

    fun encode(points: List<GeoPoint>, factor: Double): String {
        val out = StringBuilder()
        var lat = 0L
        var lng = 0L
        fun put(value: Long) {
            var v = if (value < 0) (value shl 1).inv() else value shl 1
            while (v >= 0x20) {
                out.append(((0x20L or (v and 0x1f)) + 63).toInt().toChar())
                v = v shr 5
            }
            out.append((v + 63).toInt().toChar())
        }
        points.forEach {
            val a = Math.round(it.lat * factor)
            val b = Math.round(it.lng * factor)
            put(a - lat)
            put(b - lng)
            lat = a
            lng = b
        }
        return out.toString()
    }
}
