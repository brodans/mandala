package com.mandala.core.geo

import java.io.StringReader
import javax.xml.parsers.DocumentBuilderFactory
import org.w3c.dom.Element
import org.xml.sax.InputSource

/** Tukar-menukar rute dengan aplikasi peta lain. */
object Gpx {
    data class Track(val name: String, val points: List<GeoPoint>)

    fun write(name: String, points: List<GeoPoint>): String = buildString {
        append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n")
        append(
            "<gpx version=\"1.1\" creator=\"Mandala\" xmlns=\"http://www.topografix.com/GPX/1/1\">\n"
        )
        append("  <trk>\n    <name>${escape(name)}</name>\n    <trkseg>\n")
        points.forEach { append("      <trkpt lat=\"${it.lat}\" lon=\"${it.lng}\"/>\n") }
        append("    </trkseg>\n  </trk>\n</gpx>\n")
    }

    /** Menerima track, rute, atau titik jalan; yang pertama berisi dua titik atau lebih dipakai. */
    fun read(xml: String): Track {
        require(!xml.contains("<!DOCTYPE", ignoreCase = true)) { "Berkas GPX tidak didukung" }
        val doc = runCatching {
            DocumentBuilderFactory.newInstance()
                .newDocumentBuilder()
                .parse(InputSource(StringReader(xml)))
        }
            .getOrElse { throw IllegalArgumentException("Berkas ini bukan GPX yang sah") }
        for (tag in listOf("trkpt", "rtept", "wpt")) {
            val nodes = doc.getElementsByTagName(tag)
            val points =
                (0 until nodes.length).mapNotNull { i ->
                    val e = nodes.item(i) as Element
                    val lat = e.getAttribute("lat").toDoubleOrNull()
                    val lng = e.getAttribute("lon").toDoubleOrNull()
                    if (lat == null || lng == null) null else GeoPoint(lat, lng).takeIf { it.valid }
                }
            if (points.size >= 2) {
                val name = doc.getElementsByTagName("name").item(0)?.textContent?.trim().orEmpty()
                return Track(name.ifBlank { "Rute GPX" }, points)
            }
        }
        throw IllegalArgumentException("Berkas GPX tidak berisi rute")
    }

    private fun escape(s: String) =
        s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
}
