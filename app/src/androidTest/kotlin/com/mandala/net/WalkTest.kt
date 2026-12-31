package com.mandala.net

import android.content.Intent
import android.graphics.Canvas
import android.os.SystemClock
import android.view.View
import android.widget.FrameLayout
import androidx.core.graphics.createBitmap
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import com.mandala.net.service.NetMeterService
import com.mandala.net.ui.Screen
import com.mandala.net.ui.theme.ThemeChoice
import com.mandala.net.widget.StatusWidget
import com.mandala.net.widget.Widgets
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Membuka semua layar dan memotretnya. */
@RunWith(AndroidJUnit4::class)
class WalkTest {
    private val s = Stage
    private val dark = InstrumentationRegistry.getArguments().getString("tema") == "DARK"

    @Before
    fun prepare() {
        graph.settings.theme.value = if (dark) ThemeChoice.DARK else ThemeChoice.LIGHT
        graph.settings.onboarded.value = true
    }

    @Test
    fun allScreens() {
        Screen.entries.forEach { screen ->
            s.open(screen)
            if (screen in listOf(Screen.LOCATION, Screen.WIFI, Screen.SIGNAL, Screen.VPN))
                SystemClock.sleep(6_000)
            assertTrue(
                "Layar ${screen.name} tidak tampil",
                s.device.hasObject(By.pkg(s.context.packageName).depth(0)),
            )
            s.shot("${screen.ordinal.toString().padStart(2, '0')}-${screen.name.lowercase()}")
            if (screen !in listOf(Screen.LOCATION, Screen.PHONE)) {
                s.scroll()
                s.shot(
                    "${screen.ordinal.toString().padStart(2, '0')}-${screen.name.lowercase()}-bawah"
                )
            }
        }
    }

    @Test
    fun wifiTabs() {
        s.open(Screen.WIFI)
        SystemClock.sleep(5_000)
        listOf("Kanal", "Grafik waktu", "Kanal terbaik", "Perangkat").forEach { tab ->
            if (tab == "Perangkat")
                s.device
                    .findObject(By.text("Grafik waktu"))
                    .let { it.parent ?: it }
                    .visibleBounds
                    .let { s.device.swipe(900, it.centerY(), 100, it.centerY(), 20) }
            assertTrue("Tab $tab tidak ada", s.tap(tab))
            SystemClock.sleep(800)
            s.shot("wifi-${tab.lowercase().replace(' ', '-')}")
        }
        assertTrue(s.tap("Cari perangkat"))
        assertTrue("Pemindaian jaringan lokal tidak selesai", s.shows("Cari lagi", 60_000))
        s.shot("wifi-hasil-perangkat")
    }

    @Test
    fun deviceTabs() {
        s.open(Screen.DEVICE)
        listOf("Spesifikasi", "Sensor").forEach { tab ->
            assertTrue(s.tap(tab))
            SystemClock.sleep(1_200)
            s.shot("perangkat-${tab.lowercase()}")
        }
    }

    @Test
    fun phoneTabs() {
        s.open(Screen.PHONE)
        listOf("Riwayat", "Kontak").forEach { tab ->
            assertTrue("Tab $tab tidak ada", s.tap(tab))
            SystemClock.sleep(800)
            s.shot("telepon-${tab.lowercase()}")
        }
    }

    @Test
    fun welcome() {
        graph.settings.onboarded.value = false
        s.context.startActivity(
            android.content
                .Intent(s.context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        )
        SystemClock.sleep(3_500)
        s.shot("sambutan")
        graph.settings.onboarded.value = true
    }

    /** Widget digambar lewat jalur RemoteViews yang sama dengan layar utama. */
    @Test
    fun widgets() {
        val density = s.context.resources.displayMetrics.density
        Widgets.all.forEach { w ->
            val views = w.provider.getDeclaredConstructor().newInstance().build(s.context)
            InstrumentationRegistry.getInstrumentation().runOnMainSync {
                val width = (330 * density).toInt()
                val height = (if (w.provider == StatusWidget::class.java) 120 else 100) * density
                val view = views.apply(s.context, FrameLayout(s.context))
                view.measure(
                    View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
                    View.MeasureSpec.makeMeasureSpec(height.toInt(), View.MeasureSpec.EXACTLY),
                )
                view.layout(0, 0, width, height.toInt())
                val picture = createBitmap(width, height.toInt())
                view.draw(Canvas(picture))
                s.save("widget-${w.provider.simpleName}", picture)
            }
        }
    }

    @Test
    fun splashAndMeter() {
        graph.settings.meterInStatusBar.value = true
        NetMeterService.sync(s.context)
        s.device.pressHome()
        val intent =
            Intent(s.context, MainActivity::class.java)
                .setAction(Intent.ACTION_MAIN)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        s.context.startActivity(intent)
        repeat(4) { s.shot("pembuka-$it") }
        SystemClock.sleep(2_000)
        s.device.openNotification()
        SystemClock.sleep(1_500)
        s.shot("notifikasi")
        s.device.pressBack()
        graph.settings.meterInStatusBar.value = false
        NetMeterService.sync(s.context)
    }
}
