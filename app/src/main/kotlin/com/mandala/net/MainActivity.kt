package com.mandala.net

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mandala.core.geo.Geo
import com.mandala.core.phone.Numbers
import com.mandala.net.service.CallCenter
import com.mandala.net.service.MockService
import com.mandala.net.ui.AppRoot
import com.mandala.net.ui.Navigator
import com.mandala.net.ui.Screen
import com.mandala.net.ui.phone.InCallActivity
import com.mandala.net.ui.theme.MandalaTheme
import com.mandala.net.ui.theme.isDark

class MainActivity : ComponentActivity() {
    private val navigator = Navigator()

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        val cold = savedInstanceState == null
        val animate =
            cold && graph.settings.animatedSplash.value && intent.getStringExtra(SCREEN) == null
        val start = SystemClock.uptimeMillis()
        // Layar pembuka ditahan sampai animasi logonya selesai diputar satu kali.
        splash.setKeepOnScreenCondition {
            animate && SystemClock.uptimeMillis() - start < SPLASH_MS
        }
        savedInstanceState?.getIntegerArrayList(STACK)?.let(navigator::restore)
        if (cold) open(intent)
        setContent {
            val choice by graph.settings.theme.flow.collectAsStateWithLifecycle()
            val dark = choice.isDark()
            SideEffect {
                val style =
                    if (dark) SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                    else
                        SystemBarStyle.light(
                            android.graphics.Color.TRANSPARENT,
                            android.graphics.Color.TRANSPARENT,
                        )
                enableEdgeToEdge(style, style)
            }
            MandalaTheme(dark) { AppRoot(navigator, animate) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        open(intent)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putIntegerArrayList(STACK, ArrayList(navigator.save()))
    }

    override fun onStart() {
        super.onStart()
        MockService.appVisible.value = true
        graph.updater.checkIfDue()
    }

    override fun onStop() {
        MockService.appVisible.value = false
        super.onStop()
    }

    /** Menerima tautan tel:, geo:, tombol panggil, pintasan, widget, dan notifikasi. */
    private fun open(intent: Intent) {
        intent.getStringExtra(SCREEN)?.let { name ->
            Screen.entries.firstOrNull { it.name == name }?.let(navigator::go)
            return
        }
        when (intent.action) {
            Intent.ACTION_DIAL,
            Intent.ACTION_VIEW -> {
                val data = intent.data
                if (data?.scheme == "geo") {
                    val text = data.schemeSpecificPart.orEmpty()
                    val query =
                        text.substringAfter("q=", "").substringBefore('&').substringBefore('(')
                    navigator.place =
                        Geo.parse(query)
                            ?: Geo.parse(text.substringBefore('?').substringBefore(';'))
                    navigator.go(Screen.LOCATION)
                } else if (intent.action == Intent.ACTION_DIAL || data?.scheme == "tel") {
                    navigator.dial = Numbers.clean(data?.schemeSpecificPart.orEmpty())
                    navigator.go(Screen.PHONE)
                }
            }
            Intent.ACTION_CALL_BUTTON -> {
                if (CallCenter.flow.value.any { it.live })
                    startActivity(InCallActivity.intent(this))
                else navigator.go(Screen.PHONE)
            }
        }
    }

    companion object {
        private const val SCREEN = "layar"
        private const val STACK = "tumpukan"
        private const val SPLASH_MS = 850L

        fun intent(context: Context, screen: Screen): Intent =
            Intent(context, MainActivity::class.java)
                .putExtra(SCREEN, screen.name)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
}
