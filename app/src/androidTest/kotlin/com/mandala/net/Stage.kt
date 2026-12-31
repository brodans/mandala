package com.mandala.net

import android.content.Context
import android.graphics.Bitmap
import android.os.SystemClock
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import com.mandala.net.ui.Screen
import java.io.File
import java.net.Socket

/** Alat bersama untuk uji di emulator: tangkapan layar, menunggu keadaan, dan konsol modem. */
object Stage {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    val context: Context = instrumentation.targetContext
    val device: UiDevice = UiDevice.getInstance(instrumentation)
    private val folder = File(context.getExternalFilesDir(null), "layar").apply { mkdirs() }

    fun shot(name: String) {
        SystemClock.sleep(300)
        val picture = instrumentation.uiAutomation.takeScreenshot() ?: return
        File(folder, "$name.png").outputStream().use {
            picture.compress(Bitmap.CompressFormat.PNG, 100, it)
        }
    }

    fun save(name: String, picture: Bitmap) =
        File(folder, "$name.png").outputStream().use {
            picture.compress(Bitmap.CompressFormat.PNG, 100, it)
        }

    fun note(text: String) = File(folder, "catatan.txt").appendText(text + "\n")

    fun shell(command: String): String = device.executeShellCommand(command).trim()

    fun open(screen: Screen) {
        context.startActivity(MainActivity.intent(context, screen))
        device.waitForIdle(3_000)
        SystemClock.sleep(900)
    }

    fun shows(text: String, timeout: Long = 8_000): Boolean =
        device.wait(androidx.test.uiautomator.Until.hasObject(By.textContains(text)), timeout) ==
            true

    fun tap(text: String): Boolean {
        val o =
            device.wait(androidx.test.uiautomator.Until.findObject(By.text(text)), 6_000)
                ?: return false
        o.click()
        device.waitForIdle(2_000)
        return true
    }

    fun scroll() {
        val x = device.displayWidth / 2
        device.swipe(x, device.displayHeight * 3 / 4, x, device.displayHeight / 4, 30)
        SystemClock.sleep(700)
    }

    fun until(what: String, timeout: Long, check: () -> Boolean) {
        val end = SystemClock.uptimeMillis() + timeout
        while (!check()) {
            if (SystemClock.uptimeMillis() > end) {
                shot("gagal-${what.take(30).replace(Regex("[^A-Za-z0-9]+"), "-")}")
                throw AssertionError("Tidak terjadi dalam ${timeout / 1000} detik: $what")
            }
            SystemClock.sleep(100)
        }
    }

    /** Mengirim perintah ke konsol emulator, dipakai untuk memainkan lawan bicara di telepon. */
    fun modem(command: String): String {
        val token = InstrumentationRegistry.getArguments().getString("konsol").orEmpty()
        Socket("10.0.2.2", 5554).use { s ->
            s.soTimeout = 4_000
            val reader = s.getInputStream().bufferedReader()
            val out = s.getOutputStream()
            fun answer(): String {
                val lines = StringBuilder()
                while (true) {
                    val l = reader.readLine() ?: break
                    lines.appendLine(l)
                    if (l.startsWith("OK") || l.startsWith("KO")) break
                }
                return lines.toString()
            }
            answer()
            out.write("auth $token\n".toByteArray())
            answer()
            out.write("$command\n".toByteArray())
            return answer()
        }
    }
}
