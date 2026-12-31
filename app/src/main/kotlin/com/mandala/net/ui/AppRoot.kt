package com.mandala.net.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.geo.GeoPoint
import com.mandala.net.graph
import com.mandala.net.service.CallCenter
import com.mandala.net.service.elapsed
import com.mandala.net.ui.components.LocalSnackbar
import com.mandala.net.ui.device.DeviceScreen
import com.mandala.net.ui.firewall.FirewallScreen
import com.mandala.net.ui.force.ForceScreen
import com.mandala.net.ui.guard.GuardScreen
import com.mandala.net.ui.home.HomeScreen
import com.mandala.net.ui.home.MoreScreen
import com.mandala.net.ui.home.SplashOverlay
import com.mandala.net.ui.home.WelcomeScreen
import com.mandala.net.ui.location.LocationScreen
import com.mandala.net.ui.more.LogsScreen
import com.mandala.net.ui.more.SettingsScreen
import com.mandala.net.ui.phone.InCallActivity
import com.mandala.net.ui.phone.PhoneScreen
import com.mandala.net.ui.redial.RedialScreen
import com.mandala.net.ui.signal.SignalScreen
import com.mandala.net.ui.speed.SpeedScreen
import com.mandala.net.ui.theme.LocalStatus
import com.mandala.net.ui.theme.tabular
import com.mandala.net.ui.update.UpdateSheet
import com.mandala.net.ui.vpn.VpnScreen
import com.mandala.net.ui.wifi.WifiScreen
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Tumpukan layar. Tab selalu berada di dasar, layar lain di atasnya. */
class Navigator {
    private val stack = mutableStateListOf(Screen.HOME)

    /** Nomor dan tempat yang dikirim aplikasi lain, diambil sekali oleh layar tujuannya. */
    var dial by mutableStateOf<String?>(null)
    var place by mutableStateOf<GeoPoint?>(null)
    var redialTo by mutableStateOf<Pair<String, String>?>(null)

    val current: Screen
        get() = stack.last()

    val canGoBack: Boolean
        get() = stack.size > 1

    fun go(screen: Screen) {
        if (screen == current) return
        if (screen in Screen.tabs) {
            stack.clear()
            stack += Screen.HOME
            if (screen != Screen.HOME) stack += screen
        } else {
            stack.remove(screen)
            stack += screen
        }
    }

    fun back() {
        if (canGoBack) stack.removeAt(stack.lastIndex)
    }

    fun save(): List<Int> = stack.map { it.ordinal }

    fun restore(saved: List<Int>) {
        val screens = saved.mapNotNull(Screen.entries::getOrNull)
        if (screens.isNotEmpty()) {
            stack.clear()
            stack += screens
        }
    }
}

val LocalNavigator = staticCompositionLocalOf<Navigator> { error("Navigator belum disediakan") }

/** Pesan singkat di bawah layar. */
class Messenger(private val scope: CoroutineScope, private val host: SnackbarHostState) {
    fun show(text: String, action: String? = null, onAction: () -> Unit = {}) {
        scope.launch {
            host.currentSnackbarData?.dismiss()
            val result =
                host.showSnackbar(
                    text,
                    action,
                    duration =
                        if (action == null) SnackbarDuration.Short else SnackbarDuration.Long,
                )
            if (result == SnackbarResult.ActionPerformed) onAction()
        }
    }
}

val LocalMessenger = staticCompositionLocalOf<Messenger> { error("Messenger belum disediakan") }

@Composable
fun AppRoot(navigator: Navigator, splash: Boolean) {
    val host = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val messenger = remember { Messenger(scope, host) }
    val onboarded by graph.settings.onboarded.flow.collectAsStateWithLifecycle()
    var intro by rememberSaveable { mutableStateOf(splash) }

    CompositionLocalProvider(
        LocalNavigator provides navigator,
        LocalSnackbar provides host,
        LocalMessenger provides messenger,
        LocalContentColor provides MaterialTheme.colorScheme.onBackground,
    ) {
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
            if (onboarded) MainFrame(navigator)
            else WelcomeScreen { graph.settings.onboarded.value = true }
            if (onboarded) UpdateSheet()
            if (intro) SplashOverlay { intro = false }
        }
    }
}

@Composable
private fun MainFrame(navigator: Navigator) {
    BackHandler(navigator.canGoBack) { navigator.back() }
    val holder = rememberSaveableStateHolder()
    val current = navigator.current
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = { ActiveCallBar() },
        bottomBar = {
            AnimatedVisibility(
                current in Screen.tabs,
                enter = expandVertically(),
                exit = shrinkVertically(),
            ) {
                BottomBar(current, navigator::go)
            }
        },
        contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0),
    ) { inner ->
        AnimatedContent(
            current,
            Modifier.fillMaxSize().padding(inner).consumeWindowInsets(inner),
            transitionSpec = {
                val deeper = targetState !in Screen.tabs
                val shallower = initialState !in Screen.tabs
                when {
                    deeper ->
                        (slideInHorizontally(tween(240)) { it / 6 } +
                            fadeIn(tween(200))) togetherWith fadeOut(tween(120))
                    shallower ->
                        fadeIn(tween(200)) togetherWith
                            (slideOutHorizontally(tween(220)) { it / 6 } + fadeOut(tween(160)))
                    else -> fadeIn(tween(180)) togetherWith fadeOut(tween(100))
                }
            },
            label = "layar",
        ) { screen ->
            holder.SaveableStateProvider(screen.name) { Content(screen, navigator) }
        }
    }
}

@Composable
private fun Content(screen: Screen, navigator: Navigator) {
    val back = navigator::back
    when (screen) {
        Screen.HOME -> HomeScreen()
        Screen.PHONE -> PhoneScreen()
        Screen.VPN -> VpnScreen()
        Screen.LOCATION -> LocationScreen()
        Screen.MORE -> MoreScreen()
        Screen.REDIAL -> RedialScreen(back)
        Screen.GUARD -> GuardScreen(back)
        Screen.SPEED -> SpeedScreen(back)
        Screen.SIGNAL -> SignalScreen(back)
        Screen.WIFI -> WifiScreen(back)
        Screen.FIREWALL -> FirewallScreen(back)
        Screen.FORCE -> ForceScreen(back)
        Screen.DEVICE -> DeviceScreen(back)
        Screen.LOGS -> LogsScreen(back)
        Screen.SETTINGS -> SettingsScreen(back)
    }
}

@Composable
private fun BottomBar(current: Screen, onSelect: (Screen) -> Unit) {
    NavigationBar(containerColor = MaterialTheme.colorScheme.surface, tonalElevation = 0.dp) {
        Screen.tabs.forEach { tab ->
            NavigationBarItem(
                selected = tab == current,
                onClick = { onSelect(tab) },
                icon = { Icon(tab.icon, null) },
                label = { Text(tab.title, maxLines = 1) },
                colors =
                    NavigationBarItemDefaults.colors(
                        indicatorColor = MaterialTheme.colorScheme.primaryContainer,
                        selectedIconColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        selectedTextColor = MaterialTheme.colorScheme.primary,
                    ),
            )
        }
    }
}

/** Pita hijau untuk kembali ke panggilan yang sedang berjalan. */
@Composable
private fun ActiveCallBar() {
    val calls by CallCenter.flow.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val call = calls.firstOrNull { it.live }
    AnimatedVisibility(call != null, enter = expandVertically(), exit = shrinkVertically()) {
        val shown = call ?: return@AnimatedVisibility
        val now by rememberNow()
        val status = LocalStatus.current
        Row(
            Modifier.fillMaxWidth()
                .background(status.successBg)
                .clickable { context.startActivity(InCallActivity.intent(context)) }
                .statusBarsPadding()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(Icons.Rounded.Call, null, Modifier.size(20.dp), tint = status.success)
            Column(Modifier.weight(1f)) {
                Text(
                    shown.title,
                    style = MaterialTheme.typography.titleSmall,
                    color = status.success,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Text(
                shown.elapsed(now) ?: shown.phase.label,
                style = MaterialTheme.typography.labelLarge.tabular,
                color = status.success,
            )
        }
    }
}

/** Jam yang berdetak tiap detik selama dipakai layar. */
@Composable
fun rememberNow(everyMs: Long = 1_000) =
    produceState(System.currentTimeMillis()) {
        while (true) {
            value = System.currentTimeMillis()
            delay(everyMs)
        }
    }
