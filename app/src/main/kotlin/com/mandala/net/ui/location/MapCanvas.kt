package com.mandala.net.ui.location

import android.os.Bundle
import android.view.Gravity
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.mandala.core.geo.GeoBounds
import com.mandala.core.geo.GeoPoint
import com.mandala.net.data.MapStyle
import com.mandala.net.service.MockView
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapLibreMapOptions
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.expressions.Expression
import org.maplibre.android.style.layers.CircleLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.layers.TransitionOptions
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.Feature
import org.maplibre.geojson.FeatureCollection
import org.maplibre.geojson.LineString
import org.maplibre.geojson.Point

/** Kendali peta yang dipegang layar. */
@Stable
class MapHandle {
    internal var map by mutableStateOf<MapLibreMap?>(null)
    internal var style by mutableStateOf<Style?>(null)

    /** Peta mengikuti posisi sampai pengguna menggesernya. */
    var following by mutableStateOf(true)

    val center: GeoPoint?
        get() = map?.cameraPosition?.target?.let { GeoPoint(it.latitude, it.longitude) }

    fun goTo(p: GeoPoint, zoom: Double? = null) {
        val m = map ?: return
        val target = LatLng(p.lat, p.lng)
        m.animateCamera(
            if (zoom == null) CameraUpdateFactory.newLatLng(target)
            else CameraUpdateFactory.newLatLngZoom(target, zoom),
            600,
        )
    }

    fun show(points: List<GeoPoint>) {
        val m = map ?: return
        if (points.size < 2) return points.firstOrNull()?.let { goTo(it, 16.0) } ?: Unit
        following = false
        val b = GeoBounds.of(points) ?: return
        val box = LatLngBounds.from(b.north, b.east, b.south, b.west)
        runCatching {
            m.animateCamera(CameraUpdateFactory.newLatLngBounds(box, 90, 320, 90, 620), 700)
        }
    }

    fun zoom(delta: Double) {
        map?.animateCamera(CameraUpdateFactory.zoomBy(delta), 250)
    }

    fun north() {
        map?.animateCamera(
            CameraUpdateFactory.newCameraPosition(
                CameraPosition.Builder(map!!.cameraPosition).bearing(0.0).tilt(0.0).build()
            ),
            300,
        )
    }
}

data class MapContent(
    val live: MockView,
    val real: GeoPoint?,
    val selected: GeoPoint?,
    val stops: List<GeoPoint>,
    val routes: List<List<GeoPoint>>,
    val chosenRoute: Int,
    val places: List<GeoPoint>,
)

private const val STREET = "https://tiles.openfreemap.org/styles/liberty"
private const val DARK = "https://tiles.openfreemap.org/styles/fiord"
private const val SATELLITE =
    """{"version":8,"glyphs":"https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf","sources":{"sat":{"type":"raster","tileSize":256,"maxzoom":19,"attribution":"Esri, Maxar, Earthstar Geographics","tiles":["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"]}},"layers":[{"id":"sat","type":"raster","source":"sat"}]}"""

@Composable
fun MapCanvas(
    handle: MapHandle,
    content: MapContent,
    style: MapStyle,
    dark: Boolean,
    start: GeoPoint,
    onTap: (GeoPoint) -> Unit,
    onLong: (GeoPoint) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val tap by rememberUpdatedState(onTap)
    val long by rememberUpdatedState(onLong)
    val view = remember {
        MapLibre.getInstance(context.applicationContext)
        val options =
            MapLibreMapOptions.createFromAttributes(context)
                .textureMode(true)
                .compassEnabled(false)
                .logoEnabled(false)
                .attributionGravity(Gravity.TOP or Gravity.START)
                .camera(
                    CameraPosition.Builder().target(LatLng(start.lat, start.lng)).zoom(15.5).build()
                )
        MapView(context, options).apply { onCreate(Bundle()) }
    }

    DisposableEffect(owner, view) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> view.onStart()
                Lifecycle.Event.ON_RESUME -> view.onResume()
                Lifecycle.Event.ON_PAUSE -> view.onPause()
                Lifecycle.Event.ON_STOP -> view.onStop()
                else -> Unit
            }
        }
        owner.lifecycle.addObserver(observer)
        view.getMapAsync { m ->
            m.uiSettings.setAttributionMargins(24, 330, 0, 0)
            m.addOnMapClickListener {
                tap(GeoPoint(it.latitude, it.longitude))
                true
            }
            m.addOnMapLongClickListener {
                long(GeoPoint(it.latitude, it.longitude))
                true
            }
            m.addOnCameraMoveStartedListener { reason ->
                if (reason == MapLibreMap.OnCameraMoveStartedListener.REASON_API_GESTURE)
                    handle.following = false
            }
            handle.map = m
        }
        onDispose {
            owner.lifecycle.removeObserver(observer)
            handle.map = null
            handle.style = null
            view.onPause()
            view.onStop()
            view.onDestroy()
        }
    }

    val night = style == MapStyle.DARK || style == MapStyle.AUTO && dark
    LaunchedEffect(handle.map, style, night) {
        val m = handle.map ?: return@LaunchedEffect
        handle.style = null
        val builder =
            when {
                style == MapStyle.SATELLITE -> Style.Builder().fromJson(SATELLITE)
                night -> Style.Builder().fromUri(DARK)
                else -> Style.Builder().fromUri(STREET)
            }
        m.setStyle(builder) { s ->
            addLayers(s)
            handle.style = s
        }
    }

    LaunchedEffect(
        handle.style,
        content.routes,
        content.chosenRoute,
        content.live.route.isEmpty(),
    ) {
        val s = handle.style ?: return@LaunchedEffect
        val lines =
            if (content.live.onRoute) listOf(content.live.route to true)
            else
                content.routes
                    .mapIndexed { i, r -> r to (i == content.chosenRoute) }
                    .sortedBy { it.second }
        s.source("rute")
            ?.setGeoJson(
                FeatureCollection.fromFeatures(
                    lines.map { (r, on) -> line(r).apply { addBooleanProperty("utama", on) } }
                )
            )
    }
    LaunchedEffect(handle.style, content.live.passed) {
        handle.style
            ?.source("lewat")
            ?.setGeoJson(
                FeatureCollection.fromFeatures(
                    if (content.live.passed.size < 2) emptyList()
                    else listOf(line(content.live.passed))
                )
            )
    }
    LaunchedEffect(handle.style, content.stops, content.selected, content.places) {
        val s = handle.style ?: return@LaunchedEffect
        s.source("titik")
            ?.setGeoJson(
                FeatureCollection.fromFeatures(
                    content.stops.mapIndexed { i, p ->
                        dot(p).apply {
                            addNumberProperty(
                                "urut",
                                if (i == 0) 0 else if (i == content.stops.lastIndex) 2 else 1,
                            )
                        }
                    }
                )
            )
        s.source("pilih")
            ?.setGeoJson(
                FeatureCollection.fromFeatures(listOfNotNull(content.selected?.let(::dot)))
            )
        s.source("simpan")?.setGeoJson(FeatureCollection.fromFeatures(content.places.map(::dot)))
    }
    val live = content.live
    LaunchedEffect(handle.style, live.point, live.bearing, content.real) {
        val s = handle.style ?: return@LaunchedEffect
        val p = live.point ?: content.real
        s.source("aku")
            ?.setGeoJson(
                FeatureCollection.fromFeatures(
                    listOfNotNull(
                        p?.let(::dot)?.apply {
                            addBooleanProperty("tiruan", live.running)
                        }
                    )
                )
            )
        if (live.running && handle.following && live.point != null)
            handle.map?.moveCamera(
                CameraUpdateFactory.newLatLng(LatLng(live.point.lat, live.point.lng))
            )
    }
    // Dibaca ulang setiap kamera bergerak supaya panah menempel pada titiknya.
    var camera by remember { mutableIntStateOf(0) }
    DisposableEffect(handle.map) {
        val m = handle.map
        val listener = MapLibreMap.OnCameraMoveListener { camera++ }
        m?.addOnCameraMoveListener(listener)
        onDispose { m?.removeOnCameraMoveListener(listener) }
    }
    Box(modifier.fillMaxSize()) {
        AndroidView({ view }, Modifier.fillMaxSize())
        Canvas(Modifier.fillMaxSize()) {
            camera
            val m = handle.map
            val p = live.point
            if (m != null && handle.style != null && live.running && p != null) {
                val at = m.projection.toScreenLocation(LatLng(p.lat, p.lng))
                arrow(Offset(at.x, at.y), (live.bearing - m.cameraPosition.bearing).toFloat())
            }
        }
    }
}

private fun Style.source(id: String): GeoJsonSource? = getSourceAs(id)

private fun line(points: List<GeoPoint>): Feature =
    Feature.fromGeometry(LineString.fromLngLats(points.map { Point.fromLngLat(it.lng, it.lat) }))

private fun dot(p: GeoPoint): Feature = Feature.fromGeometry(Point.fromLngLat(p.lng, p.lat))

private fun addLayers(s: Style) {
    listOf("rute", "lewat", "simpan", "titik", "pilih", "aku").forEach {
        s.addSource(GeoJsonSource(it, FeatureCollection.fromFeatures(emptyList<Feature>())))
    }
    // Penanda bergerak berkali-kali tiap detik, jadi efek muncul perlahan membuatnya tidak
    // terlihat.
    s.transition = TransitionOptions(0, 0, false)
    val round =
        arrayOf(
            PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
            PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND),
        )
    s.addLayer(
        LineLayer("rute-tepi", "rute")
            .withProperties(
                *round,
                PropertyFactory.lineColor("#0B2B4A"),
                PropertyFactory.lineWidth(9f),
                PropertyFactory.lineOpacity(0.55f),
            )
    )
    s.addLayer(
        LineLayer("rute-isi", "rute")
            .withProperties(
                *round,
                PropertyFactory.lineWidth(6f),
                PropertyFactory.lineColor(
                    Expression.switchCase(
                        Expression.get("utama"),
                        Expression.color(0xFF22B8FF.toInt()),
                        Expression.color(0xFF8D99AE.toInt()),
                    )
                ),
            )
    )
    s.addLayer(
        LineLayer("lewat-isi", "lewat")
            .withProperties(
                *round,
                PropertyFactory.lineColor("#8B5CF6"),
                PropertyFactory.lineWidth(6f),
            )
    )
    fun circle(id: String, source: String, radius: Float, color: String) =
        CircleLayer(id, source)
            .withProperties(
                PropertyFactory.circleRadius(radius),
                PropertyFactory.circleColor(color),
                PropertyFactory.circleStrokeColor("#FFFFFF"),
                PropertyFactory.circleStrokeWidth(2.5f),
            )
    s.addLayer(circle("simpan-isi", "simpan", 6f, "#F5A524"))
    s.addLayer(
        circle("titik-isi", "titik", 8f, "#22B8FF")
            .withProperties(
                PropertyFactory.circleColor(
                    Expression.match(
                        Expression.get("urut"),
                        Expression.color(0xFF22B8FF.toInt()),
                        Expression.stop(0, Expression.color(0xFF12A150.toInt())),
                        Expression.stop(2, Expression.color(0xFFE5383B.toInt())),
                    )
                )
            )
    )
    s.addLayer(circle("pilih-isi", "pilih", 9f, "#E5383B"))
    s.addLayer(
        CircleLayer("aku-lingkar", "aku")
            .withProperties(
                PropertyFactory.circleRadius(22f),
                PropertyFactory.circleColor("#22B8FF"),
                PropertyFactory.circleOpacity(0.22f),
            )
    )
    s.addLayer(circle("aku-titik", "aku", 11f, "#0077C2"))
}

/** Panah arah di atas titik posisi. */
private fun DrawScope.arrow(at: Offset, degrees: Float) {
    val r = 8.dp.toPx()
    rotate(degrees, at) {
        drawPath(
            Path().apply {
                moveTo(at.x, at.y - r * 0.72f)
                lineTo(at.x + r * 0.52f, at.y + r * 0.55f)
                lineTo(at.x, at.y + r * 0.25f)
                lineTo(at.x - r * 0.52f, at.y + r * 0.55f)
                close()
            },
            Color.White,
        )
    }
}
