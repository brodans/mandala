package com.mandala.net.platform

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.PixelFormat
import android.view.Gravity
import android.view.WindowManager
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.mandala.net.graph
import com.mandala.net.ui.theme.MandalaTheme
import com.mandala.net.ui.theme.isDark

/**
 * Jendela Compose yang mengambang di atas aplikasi lain. Semua fungsi dipanggil dari main thread.
 */
class Overlay(private val context: Context, private val key: String) :
    LifecycleOwner, SavedStateRegistryOwner {
    private val manager = context.getSystemService(WindowManager::class.java)
    private val prefs = context.getSharedPreferences("mengambang", Context.MODE_PRIVATE)
    private var registry = LifecycleRegistry(this)
    private var saved = SavedStateRegistryController.create(this)
    private var view: ComposeView? = null

    override val lifecycle: Lifecycle
        get() = registry

    override val savedStateRegistry: SavedStateRegistry
        get() = saved.savedStateRegistry

    val shown: Boolean
        get() = view != null

    private val params =
        WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT,
            )
            .apply { gravity = Gravity.TOP or Gravity.START }

    fun show(content: @Composable (drag: Modifier) -> Unit): Boolean {
        if (view != null) return true
        if (!Special.canOverlay(context)) return false
        registry = LifecycleRegistry(this)
        saved = SavedStateRegistryController.create(this).apply { performRestore(null) }
        val metrics = context.resources.displayMetrics
        params.x = prefs.getInt("$key.x", metrics.widthPixels / 12)
        params.y = prefs.getInt("$key.y", metrics.heightPixels / 2)
        val v =
            ComposeView(context).apply {
                setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow)
                setViewTreeLifecycleOwner(this@Overlay)
                setViewTreeSavedStateRegistryOwner(this@Overlay)
                setContent {
                    val theme by graph.settings.theme.flow.collectAsStateWithLifecycle()
                    MandalaTheme(theme.isDark()) { content(dragModifier()) }
                }
            }
        registry.currentState = Lifecycle.State.RESUMED
        return runCatching { manager.addView(v, params) }.onSuccess { view = v }.isSuccess
    }

    fun hide() {
        val v = view ?: return
        view = null
        registry.currentState = Lifecycle.State.DESTROYED
        runCatching { manager.removeViewImmediate(v) }
    }

    private fun dragModifier(): Modifier =
        Modifier.pointerInput(Unit) {
            detectDragGestures(
                onDragEnd = {
                    prefs.edit().putInt("$key.x", params.x).putInt("$key.y", params.y).apply()
                }
            ) { change, amount ->
                change.consume()
                move(amount.x, amount.y)
            }
        }

    @SuppressLint("RtlHardcoded")
    private fun move(dx: Float, dy: Float) {
        val v = view ?: return
        val metrics = context.resources.displayMetrics
        params.x =
            (params.x + dx.toInt()).coerceIn(0, (metrics.widthPixels - v.width).coerceAtLeast(0))
        params.y =
            (params.y + dy.toInt()).coerceIn(0, (metrics.heightPixels - v.height).coerceAtLeast(0))
        runCatching { manager.updateViewLayout(v, params) }
    }
}
