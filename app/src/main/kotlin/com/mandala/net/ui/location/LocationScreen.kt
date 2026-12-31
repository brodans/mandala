package com.mandala.net.ui.location

import android.annotation.SuppressLint
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.DirectionsBike
import androidx.compose.material.icons.automirrored.rounded.DirectionsRun
import androidx.compose.material.icons.automirrored.rounded.DirectionsWalk
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AddLocationAlt
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.FileOpen
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.LocalTaxi
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Route
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.SwapVert
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.TwoWheeler
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.mandala.core.geo.Geo
import com.mandala.core.geo.GeoPoint
import com.mandala.core.geo.Gpx
import com.mandala.core.geo.Place
import com.mandala.core.geo.RouteEnd
import com.mandala.core.geo.RouteResult
import com.mandala.core.geo.TravelMode
import com.mandala.core.text.Formats
import com.mandala.net.data.MapStyle
import com.mandala.net.data.SavedPlace
import com.mandala.net.data.SavedRoute
import com.mandala.net.graph
import com.mandala.net.platform.Access
import com.mandala.net.platform.Special
import com.mandala.net.platform.copyText
import com.mandala.net.platform.openFirst
import com.mandala.net.platform.shareFile
import com.mandala.net.platform.shareText
import com.mandala.net.service.MockView
import com.mandala.net.ui.LocalMessenger
import com.mandala.net.ui.LocalNavigator
import com.mandala.net.ui.components.Bar
import com.mandala.net.ui.components.Chips
import com.mandala.net.ui.components.EmptyState
import com.mandala.net.ui.components.InputDialog
import com.mandala.net.ui.components.LocalSnackbar
import com.mandala.net.ui.components.NumberSlider
import com.mandala.net.ui.components.PrimaryButton
import com.mandala.net.ui.components.RowItem
import com.mandala.net.ui.components.SearchField
import com.mandala.net.ui.components.SecondaryButton
import com.mandala.net.ui.components.SectionTitle
import com.mandala.net.ui.components.Segments
import com.mandala.net.ui.components.Sheet
import com.mandala.net.ui.components.SwitchItem
import com.mandala.net.ui.components.Tone
import com.mandala.net.ui.components.rememberAccessRequest
import com.mandala.net.ui.components.rememberResumeCount
import com.mandala.net.ui.theme.LocalDark
import com.mandala.net.ui.theme.tabular
import kotlinx.coroutines.delay

private enum class LocationSheet {
    SAVED,
    OPTIONS,
    LAYERS,
    SETUP,
}

private fun TravelMode.icon(): ImageVector =
    when (this) {
        TravelMode.WALK -> Icons.AutoMirrored.Rounded.DirectionsWalk
        TravelMode.RUN -> Icons.AutoMirrored.Rounded.DirectionsRun
        TravelMode.BIKE -> Icons.AutoMirrored.Rounded.DirectionsBike
        TravelMode.MOTOR -> Icons.Rounded.TwoWheeler
        TravelMode.CAR -> Icons.Rounded.DirectionsCar
        TravelMode.TOLL -> Icons.Rounded.LocalTaxi
    }

@SuppressLint("MissingPermission")
@Composable
fun LocationScreen() {
    val context = LocalContext.current
    val nav = LocalNavigator.current
    val messenger = LocalMessenger.current
    val s = graph.settings
    val live by graph.mock.flow.collectAsStateWithLifecycle()
    val style by s.mapStyle.flow.collectAsStateWithLifecycle()
    val modeName by s.travelMode.flow.collectAsStateWithLifecycle()
    val places by s.places.flow.collectAsStateWithLifecycle()
    val mode = TravelMode.entries.firstOrNull { it.name == modeName } ?: TravelMode.MOTOR
    val handle = remember { MapHandle() }
    val start = remember { live.point ?: s.lastPoint.value }

    var selected by remember { mutableStateOf<GeoPoint?>(null) }
    var address by remember { mutableStateOf<String?>(null) }
    var stops by remember { mutableStateOf<List<GeoPoint>>(emptyList()) }
    var routes by remember { mutableStateOf<List<RouteResult>>(emptyList()) }
    var chosen by remember { mutableIntStateOf(0) }
    var routing by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    var real by remember { mutableStateOf<GeoPoint?>(null) }
    var sheet by remember { mutableStateOf<LocationSheet?>(null) }
    var naming by remember { mutableStateOf<GeoPoint?>(null) }
    var namingRoute by remember { mutableStateOf(false) }

    fun locate(move: Boolean) {
        LocationServices.getFusedLocationProviderClient(context)
            .getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null)
            .addOnSuccessListener { l ->
                if (l == null) {
                    if (move) messenger.show("Lokasi belum terbaca. Nyalakan GPS lalu coba lagi.")
                    return@addOnSuccessListener
                }
                real = GeoPoint(l.latitude, l.longitude)
                if (move) real?.let { handle.goTo(it, 16.5) }
            }
    }
    val askLocation = rememberAccessRequest {
        if (Access.LOCATION.granted(context)) locate(true)
        else messenger.show("Izin Lokasi dibutuhkan")
    }
    var pending by remember { mutableStateOf<(() -> String?)?>(null) }
    val askStart = rememberAccessRequest {
        val action = pending
        pending = null
        // Layanan lokasi Android 14 ke atas mewajibkan izin Lokasi.
        if (!Access.LOCATION.granted(context))
            messenger.show("Izin Lokasi dibutuhkan untuk menjalankan simulasi")
        else if (graph.mock.blocker() != null) sheet = LocationSheet.SETUP
        else action?.invoke()?.let { messenger.show(it) } ?: run { handle.following = true }
    }
    fun begin(action: () -> String?) {
        pending = action
        askStart(listOf(Access.LOCATION, Access.NOTIFICATIONS))
    }
    fun clearPlan() {
        stops = emptyList()
        routes = emptyList()
        problem = null
    }

    LaunchedEffect(Unit) { if (Access.LOCATION.granted(context) && !live.running) locate(false) }
    LaunchedEffect(live.problem) { live.problem?.let { messenger.show(it) } }
    LaunchedEffect(nav.place, handle.map) {
        val p = nav.place ?: return@LaunchedEffect
        if (handle.map == null) return@LaunchedEffect
        nav.place = null
        selected = p
        handle.following = false
        handle.goTo(p, 16.0)
    }
    LaunchedEffect(selected) {
        address = null
        selected?.let {
            delay(400)
            address = graph.places.addressOf(it)
        }
    }
    LaunchedEffect(stops, mode) {
        routes = emptyList()
        problem = null
        if (stops.size < 2) return@LaunchedEffect
        routing = true
        delay(250)
        try {
            routes = graph.places.route(stops, mode)
            chosen = 0
            handle.show(routes.first().points)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            problem = e.message
        } finally {
            routing = false
        }
    }
    BackHandler(selected != null || stops.isNotEmpty()) {
        if (selected != null) selected = null else clearPlan()
    }

    Box(Modifier.fillMaxSize()) {
        MapCanvas(
            handle,
            MapContent(
                live,
                real,
                selected,
                stops,
                routes.map { it.points },
                chosen,
                places.map { it.point },
            ),
            style,
            LocalDark.current,
            start,
            onTap = { selected = it },
            onLong = { p ->
                stops = if (stops.isEmpty()) listOf(live.point ?: real ?: start, p) else stops + p
            },
        )
        Column(
            Modifier.statusBarsPadding().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            SearchBox(
                live.point ?: real,
                { p ->
                    selected = p.point
                    handle.following = false
                    handle.goTo(p.point, 16.0)
                },
            )
        }
        Column(
            Modifier.align(Alignment.CenterEnd).padding(end = 12.dp, bottom = 60.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            MapButton(Icons.Rounded.Layers, "Gaya peta") { sheet = LocationSheet.LAYERS }
            MapButton(Icons.Rounded.Bookmark, "Tempat dan rute tersimpan") {
                sheet = LocationSheet.SAVED
            }
            MapButton(Icons.Rounded.Explore, "Arahkan ke utara", handle::north)
            MapButton(Icons.Rounded.Add, "Perbesar") { handle.zoom(1.0) }
            MapButton(Icons.Rounded.Remove, "Perkecil") { handle.zoom(-1.0) }
            MapButton(Icons.Rounded.MyLocation, "Posisi saya") {
                if (live.running) {
                    handle.following = true
                    live.point?.let { handle.goTo(it, 16.5) }
                } else askLocation(listOf(Access.LOCATION))
            }
        }
        Column(Modifier.align(Alignment.BottomCenter).widthIn(max = 640.dp).padding(12.dp)) {
            if (live.running && !live.onRoute && selected == null && stops.isEmpty())
                Joystick(132.dp, false, Modifier.padding(start = 4.dp, bottom = 12.dp))
            SnackbarHost(LocalSnackbar.current)
            Surface(
                shape = MaterialTheme.shapes.extraLarge,
                color = MaterialTheme.colorScheme.surface,
                contentColor = MaterialTheme.colorScheme.onSurface,
                shadowElevation = 8.dp,
            ) {
                Column(
                    Modifier.padding(16.dp)
                        .heightIn(max = (LocalConfiguration.current.screenHeightDp * 0.5f).dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    val point = selected
                    when {
                        point != null ->
                            PointPanel(
                                point,
                                address,
                                live.point ?: real,
                                { selected = null },
                                {
                                    selected = null
                                    if (live.running) graph.mock.jump(point)
                                    else begin { graph.mock.start(point) }
                                    handle.following = true
                                },
                                {
                                    stops =
                                        if (stops.isEmpty())
                                            listOf(live.point ?: real ?: start, point)
                                        else stops + point
                                    selected = null
                                },
                                { naming = point },
                            )
                        stops.isNotEmpty() ->
                            PlanPanel(
                                stops,
                                routes,
                                chosen,
                                mode,
                                routing,
                                problem,
                                { chosen = it },
                                { m ->
                                    s.travelMode.value = m.name
                                    s.speedKmh.value = m.kmh.toInt()
                                },
                                { stops = it },
                                ::clearPlan,
                                { namingRoute = true },
                                {
                                    val path = routes[chosen].points
                                    begin {
                                        graph.mock.follow(path).also { if (it == null) clearPlan() }
                                    }
                                },
                            )
                        live.running -> LivePanel(live) { sheet = LocationSheet.OPTIONS }
                        else ->
                            IdlePanel(
                                { begin { graph.mock.start(handle.center ?: start) } },
                                { sheet = LocationSheet.OPTIONS },
                                {
                                    selected = null
                                    stops = listOf(real ?: start)
                                    messenger.show(
                                        "Tahan peta di tempat tujuan untuk menambah titik"
                                    )
                                },
                            )
                    }
                }
            }
        }
    }

    when (sheet) {
        LocationSheet.LAYERS ->
            Sheet("Gaya peta", { sheet = null }) {
                MapStyle.entries.forEach { m ->
                    RowItem(
                        m.label,
                        icon = Icons.Rounded.Map,
                        tone = if (m == style) Tone.SUCCESS else Tone.NEUTRAL,
                        chevron = false,
                        onClick = {
                            s.mapStyle.value = m
                            sheet = null
                        },
                    )
                }
                Text(
                    "Data peta © OpenStreetMap, OpenFreeMap. Citra satelit © Esri, Maxar.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        LocationSheet.OPTIONS -> OptionsSheet { sheet = null }
        LocationSheet.SETUP -> SetupSheet { sheet = null }
        LocationSheet.SAVED ->
            SavedSheet(
                { p ->
                    sheet = null
                    selected = p.point
                    handle.following = false
                    handle.goTo(p.point, 16.0)
                },
                { r ->
                    sheet = null
                    handle.show(r.path)
                    begin { graph.mock.follow(r.path) }
                },
                { sheet = null },
            )
        null -> Unit
    }
    naming?.let { p ->
        InputDialog(
            "Simpan tempat",
            "Nama tempat",
            "Simpan",
            { n -> s.places.update { it + SavedPlace(n, p) } },
            { naming = null },
            address.orEmpty().substringBefore(','),
        )
    }
    if (namingRoute)
        InputDialog(
            "Simpan rute",
            "Nama rute",
            "Simpan",
            { n ->
                routes.getOrNull(chosen)?.let { r ->
                    s.routes.update { it + SavedRoute(n, stops, r.points, r.meters, mode.name) }
                }
            },
            { namingRoute = false },
            routes.getOrNull(chosen)?.summary.orEmpty(),
        )
}

@Composable
private fun MapButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    Surface(
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 4.dp,
    ) {
        IconButton(onClick, Modifier.size(46.dp)) { Icon(icon, label, Modifier.size(22.dp)) }
    }
}

@Composable
private fun SearchBox(near: GeoPoint?, onPick: (Place) -> Unit) {
    var query by remember { mutableStateOf("") }
    var results by remember { mutableStateOf<List<Place>?>(null) }
    var busy by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    val focus = LocalFocusManager.current
    LaunchedEffect(query) {
        results = null
        problem = null
        if (query.trim().length < 3) return@LaunchedEffect
        // Nominatim membatasi satu permintaan tiap detik.
        delay(900)
        busy = true
        try {
            results = graph.places.search(query, near)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            problem = "Pencarian tidak bisa dihubungi"
        } finally {
            busy = false
        }
    }
    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 6.dp,
    ) {
        Column {
            SearchField(query, { query = it }, "Cari tempat atau koordinat")
            val list = results
            if (busy)
                Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                    Text("Mencari")
                }
            if (problem != null || list?.isEmpty() == true)
                Text(
                    problem ?: "Tidak ditemukan",
                    Modifier.padding(16.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            if (!list.isNullOrEmpty())
                Column(
                    Modifier.heightIn(max = 300.dp)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp)
                ) {
                    list.forEach { p ->
                        RowItem(
                            p.name,
                            detail = p.address,
                            icon =
                                if (p.name == "Koordinat") Icons.Rounded.Place
                                else Icons.Rounded.Search,
                            tone = Tone.NEUTRAL,
                            chevron = false,
                            onClick = {
                                focus.clearFocus()
                                query = ""
                                onPick(p)
                            },
                        )
                    }
                }
        }
    }
}

@Composable
private fun Head(title: String, detail: String?, onClose: (() -> Unit)?) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(
                title,
                style = MaterialTheme.typography.titleMedium,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (detail != null)
                Text(
                    detail,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
        }
        if (onClose != null) IconButton(onClose) { Icon(Icons.Rounded.Close, "Tutup") }
    }
}

@Composable
private fun IdlePanel(onStart: () -> Unit, onOptions: () -> Unit, onPlan: () -> Unit) {
    val resumed = rememberResumeCount()
    val context = LocalContext.current
    val ready = remember(resumed.intValue) { Special.canMock(context) }
    Head(
        "Lokasi simulasi mati",
        if (ready) "Ketuk peta untuk memilih tempat, atau tahan untuk membuat rute."
        else "Mandala perlu dipilih dulu sebagai aplikasi lokasi simulasi.",
        null,
    )
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        PrimaryButton("Mulai di sini", onStart, Modifier.weight(1f), Icons.Rounded.PlayArrow)
        SecondaryButton("Rute", onPlan, icon = Icons.Rounded.Route)
        IconButton(onOptions) { Icon(Icons.Rounded.Tune, "Setelan simulasi") }
    }
}

@Composable
private fun PointPanel(
    point: GeoPoint,
    address: String?,
    from: GeoPoint?,
    onClose: () -> Unit,
    onMove: () -> Unit,
    onRoute: () -> Unit,
    onSave: () -> Unit,
) {
    val context = LocalContext.current
    val distance = from?.let {
        "${Formats.meters(Geo.distance(it, point))} ke arah ${Geo.windName(Geo.bearing(it, point))}"
    }
    Head(
        address ?: "Mencari alamat…",
        listOfNotNull(Formats.coordinate(point.lat, point.lng), distance).joinToString(" · "),
        onClose,
    )
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        PrimaryButton("Pindah ke sini", onMove, Modifier.weight(1f), Icons.Rounded.Place)
        SecondaryButton("Rute", onRoute, icon = Icons.Rounded.Route)
    }
    Row {
        IconButton(onSave) { Icon(Icons.Rounded.BookmarkAdd, "Simpan tempat") }
        IconButton({ context.copyText("Koordinat", "${point.lat}, ${point.lng}") }) {
            Icon(Icons.Rounded.ContentCopy, "Salin koordinat")
        }
        IconButton({
            context.shareText(
                "Bagikan tempat",
                "https://maps.google.com/?q=${point.lat},${point.lng}",
            )
        }) {
            Icon(Icons.Rounded.Share, "Bagikan tempat")
        }
    }
}

@Composable
private fun PlanPanel(
    stops: List<GeoPoint>,
    routes: List<RouteResult>,
    chosen: Int,
    mode: TravelMode,
    busy: Boolean,
    problem: String?,
    onChoose: (Int) -> Unit,
    onMode: (TravelMode) -> Unit,
    onStops: (List<GeoPoint>) -> Unit,
    onClose: () -> Unit,
    onSave: () -> Unit,
    onStart: () -> Unit,
) {
    var steps by remember { mutableStateOf(false) }
    val route = routes.getOrNull(chosen)
    Head(
        if (route != null)
            "${Formats.meters(route.meters)} · ${Formats.duration((route.meters / (mode.kmh / 3.6)).toLong())}"
        else "Rute ${stops.size} titik",
        when {
            busy -> "Menghitung rute lewat jalan"
            problem != null -> problem
            stops.size < 2 -> "Tahan peta di tujuan untuk menambah titik"
            else -> route?.summary?.ifBlank { null } ?: "Lewat ${stops.size} titik"
        },
        onClose,
    )
    Chips(TravelMode.entries, mode, onMode, { it.label }, icon = { it.icon() })
    if (routes.size > 1)
        Chips(
            routes.indices.toList(),
            chosen,
            onChoose,
            { i -> "Rute ${i + 1} · ${Formats.meters(routes[i].meters)}" },
        )
    Row(
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        PrimaryButton(
            "Jalan",
            onStart,
            Modifier.weight(1f),
            Icons.Rounded.PlayArrow,
            enabled = route != null,
            busy = busy,
        )
        IconButton({ onStops(stops.reversed()) }, enabled = stops.size > 1) {
            Icon(Icons.Rounded.SwapVert, "Balik arah")
        }
        IconButton({ onStops(stops.dropLast(1)) }, enabled = stops.size > 1) {
            Icon(Icons.Rounded.Delete, "Hapus titik terakhir")
        }
        IconButton(onSave, enabled = route != null) {
            Icon(Icons.Rounded.BookmarkAdd, "Simpan rute")
        }
    }
    if (route != null && route.steps.isNotEmpty()) {
        Text(
            if (steps) "Sembunyikan petunjuk" else "Lihat ${route.steps.size} petunjuk",
            Modifier.clip(CircleShape).clickable { steps = !steps }.padding(8.dp),
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.primary,
        )
        if (steps)
            route.steps.forEach {
                RowItem(it.text, detail = if (it.meters > 0) Formats.meters(it.meters) else null)
            }
    }
}

@Composable
private fun LivePanel(v: MockView, onOptions: () -> Unit) {
    val speed by graph.settings.speedKmh.flow.collectAsStateWithLifecycle()
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Row(
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    Formats.decimal(v.kmh, 0),
                    style = MaterialTheme.typography.displaySmall.tabular,
                )
                Text(
                    "km/jam",
                    Modifier.padding(bottom = 8.dp),
                    style = MaterialTheme.typography.labelMedium,
                )
            }
            Text(
                when {
                    v.arrived -> "Tiba di tujuan"
                    v.onRoute ->
                        "Sisa ${Formats.meters(v.routeMeters * (1 - v.progress))} · ${Formats.duration(v.remainingSeconds(speed))}"
                    else ->
                        v.point
                            ?.let {
                                "${Formats.coordinate(it.lat, it.lng)} · ${Geo.windName(v.bearing)}"
                            }
                            .orEmpty()
                },
                style = MaterialTheme.typography.bodySmall.tabular,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        IconButton(onOptions) { Icon(Icons.Rounded.Tune, "Setelan simulasi") }
    }
    if (v.onRoute)
        Slider(
            v.progress.toFloat(),
            { graph.mock.seek(it.toDouble()) },
            colors =
                androidx.compose.material3.SliderDefaults.colors(
                    inactiveTrackColor = MaterialTheme.colorScheme.surfaceContainerHighest
                ),
        )
    else Bar((v.kmh / speed.coerceAtLeast(1)).toFloat())
    NumberSlider(
        "Kecepatan",
        speed,
        { graph.settings.speedKmh.value = it },
        1..MAX_SPEED,
        { "$it km/jam" },
    )
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (v.onRoute && !v.arrived)
            SecondaryButton(
                if (v.paused) "Lanjut" else "Jeda",
                { graph.mock.pause(!v.paused) },
                Modifier.weight(1f),
                if (v.paused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
            )
        if (v.onRoute) SecondaryButton("Lepas", graph.mock::clearRoute, Modifier.weight(1f))
        PrimaryButton(
            "Stop",
            graph.mock::stop,
            Modifier.weight(1f),
            Icons.Rounded.Stop,
            danger = true,
        )
    }
}

@Composable
private fun OptionsSheet(onDismiss: () -> Unit) {
    val context = LocalContext.current
    val s = graph.settings
    val overlay by s.joystickOverlay.flow.collectAsStateWithLifecycle()
    val jitter by s.jitter.flow.collectAsStateWithLifecycle()
    val altitude by s.altitude.flow.collectAsStateWithLifecycle()
    val alpha by s.joystickAlpha.flow.collectAsStateWithLifecycle()
    val size by s.joystickSize.flow.collectAsStateWithLifecycle()
    val end by s.routeEnd.flow.collectAsStateWithLifecycle()
    val resumed = rememberResumeCount()
    val allowed = remember(resumed.intValue) { Special.canOverlay(context) }
    Sheet("Setelan simulasi", onDismiss) {
        Text("Di ujung rute", style = MaterialTheme.typography.titleSmall)
        Segments(
            RouteEnd.entries,
            RouteEnd.entries.firstOrNull { it.name == end } ?: RouteEnd.STOP,
            { s.routeEnd.value = it.name },
            {
                if (it == RouteEnd.STOP) "Berhenti"
                else if (it == RouteEnd.LOOP) "Ulangi" else "Bolak-balik"
            },
        )
        Column {
            SwitchItem(
                "Joystick mengambang",
                overlay && allowed,
                { on ->
                    s.joystickOverlay.value = on
                    if (on && !allowed) context.openFirst(Special.overlayIntent(context))
                },
                "Tampil begitu Anda pindah ke Google Maps atau aplikasi lain",
            )
            SwitchItem(
                "Getaran GPS",
                jitter,
                { s.jitter.value = it },
                "Posisi bergeser sekitar satu meter seperti GPS asli",
            )
        }
        NumberSlider(
            "Ukuran joystick",
            size,
            { s.joystickSize.value = it },
            110..220,
            { "$it dp" },
            step = 10,
        )
        NumberSlider(
            "Kepekatan joystick",
            alpha,
            { s.joystickAlpha.value = it },
            30..100,
            { "$it%" },
            step = 5,
        )
        NumberSlider(
            "Ketinggian",
            altitude,
            { s.altitude.value = it },
            0..3_000,
            { "$it m" },
            step = 5,
        )
        RowItem(
            "Cara menyiapkan",
            detail = "Memilih Mandala di Opsi Pengembang",
            onClick = { context.openFirst(Special.developerIntent(context)) },
        )
    }
}

@Composable
private fun SetupSheet(onDismiss: () -> Unit) {
    val context = LocalContext.current
    val resumed = rememberResumeCount()
    val developer = remember(resumed.intValue) { Special.developerOptionsOn(context) }
    LaunchedEffect(resumed.intValue) { if (Special.canMock(context)) onDismiss() }
    Sheet("Siapkan lokasi simulasi", onDismiss) {
        Text(
            "Android meminta Anda memilih sendiri aplikasi yang boleh mengatur lokasi. Cukup sekali.",
            style = MaterialTheme.typography.bodyMedium,
        )
        Column {
            Step(
                1,
                "Nyalakan Opsi Pengembang",
                if (developer) "Sudah menyala"
                else "Di Tentang ponsel, ketuk Nomor build tujuh kali",
                developer,
            )
            Step(
                2,
                "Pilih aplikasi lokasi simulasi",
                "Buka Opsi Pengembang, cari \"lokasi simulasi\", lalu pilih Mandala",
                false,
            )
        }
        PrimaryButton(
            if (developer) "Buka Opsi Pengembang" else "Buka Tentang ponsel",
            { context.openFirst(Special.developerIntent(context)) },
            Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun Step(number: Int, title: String, detail: String, done: Boolean) {
    Row(
        Modifier.padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val tone = if (done) Tone.SUCCESS else Tone.INFO
        Box(
            Modifier.size(32.dp).clip(CircleShape).background(tone.background),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                if (done) "✓" else "$number",
                color = tone.foreground,
                style = MaterialTheme.typography.labelLarge,
            )
        }
        Column {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(
                detail,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun SavedSheet(
    onPlace: (SavedPlace) -> Unit,
    onRoute: (SavedRoute) -> Unit,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val messenger = LocalMessenger.current
    val s = graph.settings
    val places by s.places.flow.collectAsStateWithLifecycle()
    val routes by s.routes.flow.collectAsStateWithLifecycle()
    val importer =
        rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
            if (uri == null) return@rememberLauncherForActivityResult
            runCatching {
                val t =
                    Gpx.read(
                        context.contentResolver.openInputStream(uri)!!.use {
                            it.readBytes().decodeToString()
                        }
                    )
                require(t.points.size >= 2)
                s.routes.update {
                    it +
                        SavedRoute(
                            t.name.ifBlank { "Rute GPX" },
                            listOf(t.points.first(), t.points.last()),
                            t.points,
                            Geo.length(t.points),
                            TravelMode.CAR.name,
                        )
                }
            }
                .onSuccess { messenger.show("Rute GPX ditambahkan") }
                .onFailure { messenger.show("Berkas GPX ini tidak berisi rute") }
        }
    Sheet("Tersimpan", onDismiss) {
        SectionTitle("Tempat")
        if (places.isEmpty())
            EmptyState(
                Icons.Rounded.AddLocationAlt,
                "Belum ada tempat",
                "Ketuk peta lalu tekan ikon simpan.",
            )
        places.forEach { p ->
            RowItem(
                p.name,
                detail = Formats.coordinate(p.point.lat, p.point.lng),
                icon = Icons.Rounded.Place,
                tone = Tone.WARNING,
                chevron = false,
                onClick = { onPlace(p) },
                trailing = {
                    IconButton({ s.places.update { it - p } }) {
                        Icon(Icons.Rounded.Delete, "Hapus ${p.name}")
                    }
                },
            )
        }
        SectionTitle("Rute", "Impor GPX") { importer.launch(arrayOf("*/*")) }
        if (routes.isEmpty())
            EmptyState(
                Icons.Rounded.FileOpen,
                "Belum ada rute",
                "Simpan rute dari peta atau impor berkas GPX.",
            )
        routes.forEach { r ->
            RowItem(
                r.name,
                detail = "${Formats.meters(r.meters)} · ${r.stops.size} titik",
                icon = Icons.Rounded.Route,
                chevron = false,
                onClick = { onRoute(r) },
                trailing = {
                    Row {
                        IconButton({
                            context.shareFile(
                                "${r.name}.gpx",
                                "application/gpx+xml",
                                Gpx.write(r.name, r.path),
                            )
                        }) {
                            Icon(Icons.Rounded.Share, "Bagikan ${r.name}")
                        }
                        IconButton({ s.routes.update { it - r } }) {
                            Icon(Icons.Rounded.Delete, "Hapus ${r.name}")
                        }
                    }
                },
            )
        }
        Spacer(Modifier.height(8.dp))
    }
}
