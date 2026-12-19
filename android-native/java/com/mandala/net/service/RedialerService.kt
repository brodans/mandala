package com.mandala.net.service

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.telecom.TelecomManager
import android.telephony.TelephonyManager
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import com.mandala.net.CallStateMonitor
import com.mandala.net.R
import com.mandala.net.RedialerState
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class RedialerServiceState(
    val state: RedialerState = RedialerState.IDLE,
    val callCount: Int = 0,
    val countdown: Int = 0,
    val targetNumber: String = ""
)

class RedialerService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null
    private var serviceScope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private var callStateMonitor: CallStateMonitor? = null

    private var targetNumber: String = ""
    private var delaySeconds: Int = 5
    private var ringDurationSeconds: Int = 15
    private var maxRetries: Int = 100

    private var callCount = 0
    private var countdown = 0
    private var redialJob: Job? = null
    private var ringTimerJob: Job? = null

    // Overlay fields
    private var overlayView: android.view.View? = null
    private var windowManager: android.view.WindowManager? = null
    private var overlayStatusText: android.widget.TextView? = null
    private var overlaySubText: android.widget.TextView? = null
    private var overlayCardBackground: android.graphics.drawable.GradientDrawable? = null
    private var overlayPauseButton: android.widget.Button? = null
    private var isPaused = false

    companion object {
        private val _serviceState = MutableStateFlow(RedialerServiceState())
        val serviceState: StateFlow<RedialerServiceState> = _serviceState.asStateFlow()
    }

    override fun onCreate() {
        super.onCreate()
        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = powerManager.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "MandalaNet::RedialerWakeLock"
        )
        callStateMonitor = CallStateMonitor(this) { state ->
            onCallStateChanged(state)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: "ACTION_START_REDIAL"

        if (action == "ACTION_STOP_REDIAL" || action == "STOP_SERVICE") {
            stopRedialProcess()
            return START_NOT_STICKY
        }

        if (action == "ACTION_TOGGLE_PAUSE") {
            if (isPaused) {
                resumeRedialing()
            } else {
                pauseRedialing()
            }
            return START_STICKY
        }

        // Extract settings
        targetNumber = intent?.getStringExtra("EXTRA_TARGET_NUMBER") ?: ""
        delaySeconds = intent?.getIntExtra("EXTRA_DELAY_SECONDS", 5) ?: 5
        ringDurationSeconds = intent?.getIntExtra("EXTRA_RING_DURATION", 15) ?: 15
        maxRetries = intent?.getIntExtra("EXTRA_MAX_RETRIES", 100) ?: 100

        if (targetNumber.isBlank()) {
            stopSelf()
            return START_NOT_STICKY
        }

        if (wakeLock?.isHeld == false) {
            wakeLock?.acquire(10 * 60 * 1000L /*10 minutes*/)
        }

        // Reset counters & state
        callCount = 0
        countdown = 0
        
        showInitialNotification()
        
        // Show floating window overlay on top of other apps
        showOverlay()

        // Start call monitoring
        callStateMonitor?.startMonitoring()

        // Trigger the very first call
        triggerCall()

        return START_STICKY
    }

    private fun triggerCall() {
        if (callCount >= maxRetries) {
            updateState(RedialerState.STOPPED)
            stopRedialProcess()
            return
        }

        callCount++
        updateState(RedialerState.CALLING)
        updateNotification("Memanggil: $targetNumber (Percobaan ke-$callCount)")

        val sanitized = targetNumber.replace(Regex("[^0-9+]"), "")
        if (sanitized.isBlank()) {
            updateNotification("Nomor tujuan tidak valid")
            stopRedialProcess()
            return
        }

        if (ActivityCompat.checkSelfPermission(this, Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            updateNotification("Izin CALL_PHONE belum diberikan")
            stopRedialProcess()
            return
        }

        try {
            val uri = Uri.parse("tel:$sanitized")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    val telecom = getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
                    if (telecom != null) {
                        val extras = android.os.Bundle()
                        telecom.placeCall(uri, extras)
                    } else {
                        throw IllegalStateException("TelecomManager unavailable")
                    }
                } catch (_: Throwable) {
                    val callIntent = Intent(Intent.ACTION_CALL).apply {
                        data = uri
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK
                    }
                    startActivity(callIntent)
                }
            } else {
                val callIntent = Intent(Intent.ACTION_CALL).apply {
                    data = uri
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                startActivity(callIntent)
            }
        } catch (t: Throwable) {
            t.printStackTrace()
            try {
                val dialIntent = Intent(Intent.ACTION_DIAL).apply {
                    data = Uri.parse("tel:$sanitized")
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                startActivity(dialIntent)
            } catch (_: Throwable) {}
            updateNotification("Gagal memulai panggilan: ${t.message ?: \"unknown\"}")
            stopRedialProcess()
        }
    }

    private fun onCallStateChanged(state: Int) {
        val current = _serviceState.value.state
        if (current == RedialerState.IDLE || current == RedialerState.STOPPED || current == RedialerState.CALL_SUCCESS) {
            return
        }

        when (state) {
            TelephonyManager.CALL_STATE_OFFHOOK -> {
                // Call is outgoing or active. Start the ring duration timer only if not already active.
                if (ringTimerJob == null || ringTimerJob?.isActive == false) {
                    if (!isPaused) {
                        ringTimerJob = serviceScope.launch {
                            delay(ringDurationSeconds * 1000L)
                            // If call lasts more than threshold, consider it either voicemail, answered, or done
                            endCall()
                        }
                    }
                }
            }
            TelephonyManager.CALL_STATE_IDLE -> {
                // Call ended
                ringTimerJob?.cancel()
                if (isPaused) {
                    updateState(RedialerState.PAUSED)
                } else {
                    scheduleRedial()
                }
            }
        }
    }

    private fun pauseRedialing() {
        isPaused = true
        redialJob?.cancel()
        ringTimerJob?.cancel()
        updateState(RedialerState.PAUSED)
        updateNotification("Auto Redialer ditangguhkan sementara")
    }

    private fun resumeRedialing() {
        isPaused = false
        scheduleRedial()
    }

    private fun scheduleRedial() {
        if (isPaused) {
            updateState(RedialerState.PAUSED)
            return
        }
        if (callCount >= maxRetries) {
            updateState(RedialerState.STOPPED)
            stopRedialProcess()
            return
        }

        updateState(RedialerState.WAITING_TO_REDIAL)
        redialJob?.cancel()
        redialJob = serviceScope.launch {
            for (i in delaySeconds downTo 1) {
                if (isPaused) {
                    updateState(RedialerState.PAUSED)
                    break
                }
                countdown = i
                updateState(RedialerState.WAITING_TO_REDIAL)
                updateNotification("Menunggu Redial dalam $i detik...")
                delay(1000)
            }
            if (!isPaused) {
                countdown = 0
                updateState(RedialerState.WAITING_TO_REDIAL)
                triggerCall()
            }
        }
    }

    private fun endCall() {
        var callEnded = false
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                if (ActivityCompat.checkSelfPermission(this, Manifest.permission.ANSWER_PHONE_CALLS) == PackageManager.PERMISSION_GRANTED) {
                    val telecomManager = getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
                    telecomManager?.endCall()
                    callEnded = true
                }
            }
        } catch (t: Throwable) {
            t.printStackTrace()
        }

        // Root fallback to forcefully hang up the call on rooted devices / custom ROMs
        if (!callEnded) {
            try {
                Runtime.getRuntime().exec(arrayOf("su", "-c", "input keyevent 6"))
            } catch (e: Exception) {
                // Ignore if not rooted or execution fails
            }
        }
    }

    private fun stopRedialProcess() {
        redialJob?.cancel()
        ringTimerJob?.cancel()
        callStateMonitor?.stopMonitoring()
        wakeLock?.let {
            if (it.isHeld) it.release()
        }
        removeOverlay()
        updateState(RedialerState.STOPPED)
        stopForeground(true)
        stopSelf()
    }

    private fun updateState(state: RedialerState) {
        _serviceState.value = RedialerServiceState(
            state = state,
            callCount = callCount,
            countdown = countdown,
            targetNumber = targetNumber
        )
        // Update overlay UI on main thread
        serviceScope.launch(Dispatchers.Main) {
            updateOverlayUI(state)
        }
    }

    private fun isDarkMode(): Boolean {
        val nightModeFlags = resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
        return nightModeFlags == android.content.res.Configuration.UI_MODE_NIGHT_YES
    }

    private fun dpToPx(dp: Float): Float {
        return dp * resources.displayMetrics.density
    }

    private fun showOverlay() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !android.provider.Settings.canDrawOverlays(this)) {
            return
        }
        if (overlayView != null) return

        windowManager = getSystemService(Context.WINDOW_SERVICE) as android.view.WindowManager

        val layoutFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            android.view.WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            android.view.WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = android.view.WindowManager.LayoutParams(
            android.view.WindowManager.LayoutParams.WRAP_CONTENT,
            android.view.WindowManager.LayoutParams.WRAP_CONTENT,
            layoutFlag,
            android.view.WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or android.view.WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            android.graphics.PixelFormat.TRANSLUCENT
        ).apply {
            gravity = android.view.Gravity.TOP or android.view.Gravity.START
            x = 80
            y = 250
        }

        // Root container (Card/Layout)
        val container = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            val paddingVal = dpToPx(12f).toInt()
            setPadding(paddingVal, paddingVal, paddingVal, paddingVal)
            gravity = android.view.Gravity.CENTER_HORIZONTAL
            minimumWidth = dpToPx(210f).toInt()
        }

        val isDark = isDarkMode()

        val bgDrawable = android.graphics.drawable.GradientDrawable().apply {
            setColor(if (isDark) 0xF20F172A.toInt() else 0xF9F8FAFC.toInt())
            cornerRadius = dpToPx(16f)
            val strokeColor = if (isDark) 0xFF334155.toInt() else 0xFFCBD5E1.toInt()
            setStroke(dpToPx(1.5f).toInt(), strokeColor)
        }
        container.background = bgDrawable
        overlayCardBackground = bgDrawable

        // Add a small drag handle line at the top
        val dragHandle = android.view.View(this).apply {
            layoutParams = android.widget.LinearLayout.LayoutParams(dpToPx(36f).toInt(), dpToPx(4f).toInt()).apply {
                bottomMargin = dpToPx(10f).toInt()
            }
            val handleBg = android.graphics.drawable.GradientDrawable().apply {
                setColor(if (isDark) 0xFF475569.toInt() else 0xFF94A3B8.toInt()) // slate-600 or slate-400
                cornerRadius = dpToPx(2f)
            }
            background = handleBg
        }
        container.addView(dragHandle)

        // Title/Header
        val titleText = android.widget.TextView(this).apply {
            text = "AUTO REDIAL"
            textSize = 9.5f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            setTextColor(if (isDark) 0xFF94A3B8.toInt() else 0xFF475569.toInt())
            gravity = android.view.Gravity.CENTER
            setPadding(0, 0, 0, dpToPx(4f).toInt())
        }
        container.addView(titleText)

        // Status Text (e.g. MENGHUBUNGI...)
        val statusText = android.widget.TextView(this).apply {
            text = "MEMULAI..."
            textSize = 13.5f
            typeface = android.graphics.Typeface.create("sans-serif-black", android.graphics.Typeface.BOLD)
            setTextColor(if (isDark) 0xFF00E5FF.toInt() else 0xFF0891B2.toInt())
            gravity = android.view.Gravity.CENTER
            setPadding(0, 0, 0, dpToPx(4f).toInt())
        }
        container.addView(statusText)
        overlayStatusText = statusText

        // Sub Text (Single line to prevent wrapping or collision)
        val subText = android.widget.TextView(this).apply {
            text = "Percobaan #$callCount \u2022 $targetNumber"
            textSize = 10.5f
            typeface = android.graphics.Typeface.DEFAULT
            setTextColor(if (isDark) 0xFFCBD5E1.toInt() else 0xFF1E293B.toInt())
            gravity = android.view.Gravity.CENTER
            setPadding(0, 0, 0, dpToPx(10f).toInt())
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }
        container.addView(subText)
        overlaySubText = subText

        // Buttons Container (Horizontal Layout)
        val buttonContainer = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER
            layoutParams = android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        // Pause/Mulai Button
        val pauseBtn = android.widget.Button(this).apply {
            text = if (isPaused) "MULAI" else "JEDA"
            textSize = 11f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            setTextColor(0xFFFFFFFF.toInt())
            setPadding(0, 0, 0, 0)
            
            val btnBg = android.graphics.drawable.GradientDrawable().apply {
                setColor(if (isPaused) 0xFF22C55E.toInt() else 0xFFF97316.toInt()) // green / orange
                cornerRadius = dpToPx(10f)
            }
            background = btnBg
            
            layoutParams = android.widget.LinearLayout.LayoutParams(
                0,
                dpToPx(34f).toInt(),
                1f
            ).apply {
                rightMargin = dpToPx(4f).toInt()
            }
            
            setOnClickListener {
                val toggleIntent = Intent(this@RedialerService, RedialerService::class.java).apply {
                    action = "ACTION_TOGGLE_PAUSE"
                }
                startService(toggleIntent)
            }
        }
        buttonContainer.addView(pauseBtn)
        overlayPauseButton = pauseBtn

        // Stop Button
        val stopBtn = android.widget.Button(this).apply {
            text = "STOP"
            textSize = 11f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            setTextColor(0xFFFFFFFF.toInt())
            setPadding(0, 0, 0, 0)
            
            val btnBg = android.graphics.drawable.GradientDrawable().apply {
                setColor(0xFFEF4444.toInt()) // Soft red
                cornerRadius = dpToPx(10f)
            }
            background = btnBg
            
            layoutParams = android.widget.LinearLayout.LayoutParams(
                0,
                dpToPx(34f).toInt(),
                1f
            ).apply {
                leftMargin = dpToPx(4f).toInt()
            }
            
            setOnClickListener {
                stopRedialProcess()
            }
        }
        buttonContainer.addView(stopBtn)

        container.addView(buttonContainer)

        // Add touch/drag support
        var initialX = 0
        var initialY = 0
        var initialTouchX = 0f
        var initialTouchY = 0f

        container.setOnTouchListener { _, event ->
            when (event.action) {
                android.view.MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    true
                }
                android.view.MotionEvent.ACTION_MOVE -> {
                    params.x = initialX + (event.rawX - initialTouchX).toInt()
                    params.y = initialY + (event.rawY - initialTouchY).toInt()
                    try {
                        windowManager?.updateViewLayout(container, params)
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                    true
                }
                else -> false
            }
        }

        overlayView = container
        try {
            windowManager?.addView(container, params)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun removeOverlay() {
        val overlay = overlayView
        if (overlay != null) {
            try {
                windowManager?.removeView(overlay)
            } catch (e: Exception) {
                e.printStackTrace()
            }
            overlayView = null
            overlayStatusText = null
            overlaySubText = null
            overlayCardBackground = null
            overlayPauseButton = null
        }
    }

    private fun updateOverlayUI(state: RedialerState) {
        val statusText = overlayStatusText ?: return
        val subText = overlaySubText ?: return
        val bg = overlayCardBackground ?: return
        val pauseBtn = overlayPauseButton

        if (pauseBtn != null) {
            if (isPaused || state == RedialerState.PAUSED) {
                pauseBtn.text = "MULAI"
                val btnBg = android.graphics.drawable.GradientDrawable().apply {
                    setColor(0xFF22C55E.toInt()) // green
                    cornerRadius = dpToPx(10f)
                }
                pauseBtn.background = btnBg
            } else {
                pauseBtn.text = "JEDA"
                val btnBg = android.graphics.drawable.GradientDrawable().apply {
                    setColor(0xFFF97316.toInt()) // orange
                    cornerRadius = dpToPx(10f)
                }
                pauseBtn.background = btnBg
            }
        }

        val isDark = isDarkMode()

        when (state) {
            RedialerState.CALLING -> {
                statusText.text = "MENGHUBUNGI..."
                val color = if (isDark) 0xFF00E5FF.toInt() else 0xFF0891B2.toInt()
                statusText.setTextColor(color)
                bg.setStroke(dpToPx(1.5f).toInt(), color)
                subText.text = "Percobaan #$callCount \u2022 $targetNumber"
            }
            RedialerState.WAITING_TO_REDIAL -> {
                statusText.text = "REDIAL: ${countdown}s"
                val color = if (isDark) 0xFFF97316.toInt() else 0xFFEA580C.toInt()
                statusText.setTextColor(color)
                bg.setStroke(dpToPx(1.5f).toInt(), color)
                subText.text = "Bersiap mengulang \u2022 $targetNumber"
            }
            RedialerState.CALL_SUCCESS -> {
                statusText.text = "TERHUBUNG!"
                val color = if (isDark) 0xFF22C55E.toInt() else 0xFF16A34A.toInt()
                statusText.setTextColor(color)
                bg.setStroke(dpToPx(1.5f).toInt(), color)
                subText.text = "Panggilan sukses \u2022 $targetNumber"
            }
            RedialerState.PAUSED -> {
                statusText.text = "DITANGGUHKAN"
                statusText.setTextColor(if (isDark) 0xFFE2E8F0.toInt() else 0xFF475569.toInt())
                bg.setStroke(dpToPx(1.5f).toInt(), 0xFF64748B.toInt())
                subText.text = "Panggilan dijeda \u2022 $targetNumber"
            }
            else -> {
                statusText.text = "DIHENTIKAN"
                statusText.setTextColor(if (isDark) 0xFF94A3B8.toInt() else 0xFF64748B.toInt())
                bg.setStroke(dpToPx(1.5f).toInt(), if (isDark) 0xFF334155.toInt() else 0xFFCBD5E1.toInt())
                subText.text = "Redialer dinonaktifkan"
            }
        }
    }

    private fun showInitialNotification() {
        createNotificationChannel()
        val notification = NotificationCompat.Builder(this, "RedialerChannel")
            .setContentTitle("Auto Redialer Aktif")
            .setContentText("Memulai Auto Redialer...")
            .setSmallIcon(R.drawable.ic_notif_mandala)
            .setOngoing(true)
            .build()
        
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(2, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
            } else {
                startForeground(2, notification)
            }
        } catch (e: Exception) {
            e.printStackTrace()
            val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.notify(2, notification)
        }
    }

    private fun updateNotification(text: String) {
        val notification = NotificationCompat.Builder(this, "RedialerChannel")
            .setContentTitle("Auto Redialer Aktif")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_notif_mandala)
            .setOngoing(true)
            .build()
        
        val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        try {
            notificationManager.notify(2, notification)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
        callStateMonitor?.stopMonitoring()
        wakeLock?.let {
            if (it.isHeld) it.release()
        }
        removeOverlay()
        _serviceState.value = RedialerServiceState(state = RedialerState.IDLE)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val serviceChannel = NotificationChannel(
                "RedialerChannel",
                "Redialer Service",
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(serviceChannel)
        }
    }
}
");
}

writeNativeSources();
console.log('✅ Kotlin native sources generated');

// 2) Copy res (layout/xml/drawable) (merge)
const nativeRes = join(process.cwd(), 'android-native', 'res');
if (existsSync(nativeRes)) {
  for (const f of walk(nativeRes)) {
    const rel = f.substring(nativeRes.length + 1);
    const dest = join(resRoot, rel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(f, dest);
    console.log('  + res/' + rel);
  }
}

// 2b) Copy extra native java/kotlin sources (merge, overrides generated when same path)
const nativeJava = join(process.cwd(), 'android-native', 'java');
if (existsSync(nativeJava)) {
  for (const f of walk(nativeJava)) {
    const rel = f.substring(nativeJava.length + 1);
    const dest = join(javaRoot, rel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(f, dest);
    console.log('  + java/' + rel);
  }
}

// 3) Copy mandala icon as drawable
const mandalaPng = join(process.cwd(), 'public', 'mandala.png');
if (existsSync(mandalaPng)) {
  mkdirSync(join(resRoot, 'drawable'), { recursive: true });
  cpSync(mandalaPng, join(resRoot, 'drawable', 'mandala.png'));
  console.log('✅ mandala.png copied to drawable');
}

// 4) Patch AndroidManifest.xml
if (existsSync(manifestPath)) {
  let manifest = readFileSync(manifestPath, 'utf8');

  if (!manifest.includes('xmlns:tools=')) {
    manifest = manifest.replace(/<manifest\b/, '<manifest xmlns:tools="http://schemas.android.com/tools"');
  }

  const ensureAttr = (name: string, value: string) => {
    const re = new RegExp(`${name}\s*=\s*"[^"]*"`);
    if (re.test(manifest)) manifest = manifest.replace(re, `${name}="${value}"`);
    else manifest = manifest.replace(/<application\b/, `<application ${name}="${value}"`);
  };
  ensureAttr('android:usesCleartextTraffic', 'true');
  ensureAttr('android:networkSecurityConfig', '@xml/network_security_config');

  const permissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.CHANGE_WIFI_STATE',
    'android.permission.NEARBY_WIFI_DEVICES',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_MOCK_LOCATION',
    'android.permission.READ_PHONE_STATE',
    'android.permission.READ_PHONE_NUMBERS',
    'android.permission.CALL_PHONE',
    'android.permission.ANSWER_PHONE_CALLS',
    'android.permission.READ_CONTACTS',
    'android.permission.WAKE_LOCK',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
    'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
    'android.permission.FOREGROUND_SERVICE_SYSTEM_EXEMPTED',
    'android.permission.FOREGROUND_SERVICE_LOCATION',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SYSTEM_ALERT_WINDOW',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  ];
  for (const perm of permissions) {
    if (!manifest.includes(perm)) {
      const extra = perm === 'android.permission.ACCESS_MOCK_LOCATION' ? ' tools:ignore="MockLocation,ProtectedPermissions"' : '';
      manifest = manifest.replace(/<application\b/, `<uses-permission android:name="${perm}"${extra} />
    <application`);
    }
  }

  if (!manifest.includes('<queries>')) {
    const queries = `
    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
        <package android:name="com.android.settings" />
        <package android:name="com.samsung.android.app.telephonyui" />
    </queries>`;
    manifest = manifest.replace(/<application\b/, queries + '
    <application');
  }

  if (!manifest.includes('FirewallVpnService')) {
    const extra = `
        <activity
            android:name=".VpnPermissionActivity"
            android:theme="@android:style/Theme.Translucent.NoTitleBar"
            android:excludeFromRecents="true"
            android:exported="false" />

        <service
            android:name=".CallScreener"
            android:permission="android.permission.BIND_SCREENING_SERVICE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.telecom.CallScreeningService" />
            </intent-filter>
        </service>

        <service
            android:name=".FirewallVpnService"
            android:permission="android.permission.BIND_VPN_SERVICE"
            android:foregroundServiceType="systemExempted"
            android:exported="false">
            <intent-filter>
                <action android:name="android.net.VpnService" />
            </intent-filter>
        </service>

        <receiver
            android:name=".FirewallWidgetProvider"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="com.mandala.net.widget.TOGGLE_FIREWALL" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_firewall_info" />
        </receiver>

        <service
            android:name=".service.RedialerService"
            android:foregroundServiceType="dataSync"
            android:exported="false" />

        <service
            android:name=".service.MockLocationService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="location|specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="mock_location_spoofing_for_testing" />
        </service>

        <service
            android:name=".service.MandalaVpnService"
            android:permission="android.permission.BIND_VPN_SERVICE"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <intent-filter>
                <action android:name="android.net.VpnService" />
            </intent-filter>
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="vpn_profile_connection_manager" />
        </service>
    </application>`;
    manifest = manifest.replace(/<\/application>/, extra);
  }

  manifest = manifest.replace(/android:launchMode="[^"]*"/, 'android:launchMode="singleTask"');
  if (!manifest.includes('android:launchMode=')) {
    manifest = manifest.replace(/<activity\s+android:name="\.MainActivity"/, '<activity android:name=".MainActivity" android:launchMode="singleTask"');
  }

  writeFileSync(manifestPath, manifest, 'utf8');
  console.log('✅ AndroidManifest.xml dipatch');
}

// 5) Generate Android launcher mipmap icons from icon.png (like TETUKO)

const iconSrc = join(process.cwd(), 'src-tauri', 'icons', 'icon.png');
if (existsSync(iconSrc)) {
  console.log('🎨 Generating Android icons dari icon Mandala...');
  const iconOut = join(tmpdir(), 'mandala-icons-' + randomBytes(4).toString('hex'));
  mkdirSync(iconOut, { recursive: true });
  try {
    execFileSync('npx', ['@tauri-apps/cli', 'icon', iconSrc, '-o', iconOut], {
      stdio: 'inherit',
      cwd: process.cwd(),
    });
    for (const mipmap of ['mipmap-hdpi', 'mipmap-mdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi', 'mipmap-anydpi-v26']) {
      const sDir = join(iconOut, 'android', mipmap);
      const dDir = join(resRoot, mipmap);
      if (existsSync(sDir)) {
        cpSync(sDir, dDir, { recursive: true });
        console.log('  ✅ ' + mipmap);
      }
    }
    const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/ic_launcher_background" />
  <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
    put(join(resRoot, 'mipmap-anydpi-v26/ic_launcher.xml'), adaptiveXml);
    put(join(resRoot, 'mipmap-anydpi-v26/ic_launcher_round.xml'), adaptiveXml);
  } catch (e) {
    console.warn('⚠️  Gagal generate icon Android:', e);
  }
}

// 6) Patch MainActivity to inject MandalaBridge JS interface + handle activity results & widget intents
const mainKt = join(javaRoot, 'com', 'mandala', 'net', 'MainActivity.kt');
if (existsSync(mainKt)) {
  let kt = readFileSync(mainKt, 'utf8');
  if (!kt.includes('MandalaBridge')) {
    if (!kt.includes('import android.webkit.WebView')) {
      kt = kt.replace('import android.os.Bundle', 'import android.os.Bundle
import android.content.Intent
import android.provider.ContactsContract
import android.webkit.WebView
import android.annotation.SuppressLint');
      if (!kt.includes('import android.webkit.WebView')) {
        kt = kt.replace(/^package .*$/m, (m) => m + '

import android.content.Intent
import android.provider.ContactsContract
import android.webkit.WebView
import android.annotation.SuppressLint');
      }
    }
    if (/class\s+MainActivity\s*:\s*TauriActivity\(\)\s*$/.test(kt.trimEnd())) {
      kt = kt.trimEnd() + ' {
}
';
    }
    if (!kt.includes('mandalaBridge')) {
      kt = kt.replace(
        /class\s+MainActivity\s*:\s*TauriActivity\(\)\s*\{/,
        'class MainActivity : TauriActivity() {
  private var mandalaBridge: MandalaBridge? = null
  private var mandalaWebView: WebView? = null'
      );
    }
    if (!kt.includes('onWebViewCreate')) {
      kt = kt.replace(/
\}\s*$/, `

  @SuppressLint("JavascriptInterface", "SetJavaScriptEnabled")
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    try {
      val bridge = MandalaBridge(this)
      mandalaBridge = bridge
      mandalaWebView = webView
      webView.settings.javaScriptEnabled = true
      webView.addJavascriptInterface(bridge, "AndroidMandala")
      val initialTab = intent?.getIntExtra("tab_to_open", -1) ?: -1
      if (initialTab >= 0) {
        bridge.pendingTab = initialTab
      }
      applySystemBarStyle()
    } catch (_: Exception) {}
  }

  private fun applySystemBarStyle() {
    try {
      window.statusBarColor = android.graphics.Color.parseColor("#0A0F1A")
      window.navigationBarColor = android.graphics.Color.parseColor("#0A0F1A")
      val controller = androidx.core.view.WindowCompat.getInsetsController(window, window.decorView)
      controller.isAppearanceLightStatusBars = false
      controller.isAppearanceLightNavigationBars = false
    } catch (_: Exception) {}
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    val tabIdx = intent.getIntExtra("tab_to_open", -1)
    if (tabIdx >= 0) {
      mandalaBridge?.pendingTab = tabIdx
      mandalaWebView?.post {
        mandalaWebView?.evaluateJavascript("window.dispatchEvent(new CustomEvent('mandala-open-tab',{detail:$tabIdx}));", null)
      }
    }
  }

  override fun onDestroy() {
    try { mandalaBridge?.onDestroy() } catch (_: Exception) {}
    super.onDestroy()
  }

  @Deprecated("Deprecated in Java")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode == 3001) {
      if (resultCode == RESULT_OK) {
        try { FirewallVpnService.startService(this) } catch (_: Exception) {}
      }
      mandalaWebView?.post {
        val ok = resultCode == RESULT_OK
        mandalaWebView?.evaluateJavascript("window.dispatchEvent(new CustomEvent('mandala-vpn-result',{detail:$ok}));", null)
      }
    } else if (requestCode == 3002) {
      if (resultCode == RESULT_OK) {
        try {
          val cfg = mandalaBridge?.pendingVpnConfigJson
          if (cfg != null) {
            val o = org.json.JSONObject(cfg)
            val intentSvc = Intent(this, com.mandala.net.service.MandalaVpnService::class.java).apply {
              putExtra(com.mandala.net.service.MandalaVpnService.EXTRA_NAME, o.optString("name", "VPN"))
              putExtra(com.mandala.net.service.MandalaVpnService.EXTRA_SERVER, o.optString("server", ""))
              putExtra(com.mandala.net.service.MandalaVpnService.EXTRA_PORT, o.optInt("port", 1194))
              putExtra(com.mandala.net.service.MandalaVpnService.EXTRA_PROTO, o.optString("proto", "udp"))
              putExtra(com.mandala.net.service.MandalaVpnService.EXTRA_CONFIG, o.optString("config", ""))
            }
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) startForegroundService(intentSvc) else startService(intentSvc)
          }
        } catch (_: Exception) {}
      }
      mandalaBridge?.pendingVpnConfigJson = null
      mandalaWebView?.post {
        val ok = resultCode == RESULT_OK
        mandalaWebView?.evaluateJavascript("window.dispatchEvent(new CustomEvent('mandala-vpn-result',{detail:$ok}));", null)
      }
    } else if (requestCode == 2001) {
      mandalaWebView?.post {
        mandalaWebView?.evaluateJavascript("window.dispatchEvent(new CustomEvent('mandala-role-result'));", null)
      }
    } else if (requestCode == 4001 && resultCode == RESULT_OK) {
      val uri = data?.data ?: return
      try {
        contentResolver.query(uri, arrayOf(ContactsContract.CommonDataKinds.Phone.NUMBER), null, null, null)?.use { cursor ->
          if (cursor.moveToFirst()) {
            val number = cursor.getString(0) ?: ""
            val escaped = org.json.JSONObject.quote(number)
            mandalaWebView?.post {
              mandalaWebView?.evaluateJavascript("window.dispatchEvent(new CustomEvent('mandala-contact-picked',{detail:$escaped}));", null)
            }
          }
        }
      } catch (_: Exception) {}
    }
  }
}
`);
    }
    writeFileSync(mainKt, kt, 'utf8');
    console.log('✅ MainActivity.kt dipatch (MandalaBridge + callbacks injected)');
  } else {
    console.log('ℹ️  MainActivity.kt sudah berisi MandalaBridge');
  }
} else {
  console.log('⚠️  MainActivity.kt tidak ditemukan di', mainKt);
}

// 7) Write proguard-rules.pro to keep JS bridge & native classes
put(join(root, 'app', 'proguard-rules.pro'), `# Mandala Net ProGuard rules
-keep class com.mandala.net.MandalaBridge { *; }
-keepclassmembers class com.mandala.net.MandalaBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.mandala.net.** { *; }
-keepattributes JavascriptInterface,*Annotation*,Signature,InnerClasses,EnclosingMethod
-keep class androidx.core.** { *; }
-keep class kotlin.** { *; }
-keep class kotlinx.** { *; }
-keep class okhttp3.** { *; }
-keep class okio.** { *; }
-keepclasseswithmembernames class * { native <methods>; }
-keepclassmembers enum * { public static **[] values(); public static ** valueOf(java.lang.String); }
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
`);
console.log('✅ proguard-rules.pro ditulis');

// 8) Patch build.gradle.kts: dependencies + release signingConfigs (with safe fallback)
const appGradle = join(root, 'app', 'build.gradle.kts');
if (existsSync(appGradle)) {
  let gr = readFileSync(appGradle, 'utf8');
  const deps = [
    'implementation("com.squareup.okhttp3:okhttp:4.12.0")',
    'implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")',
    'implementation("androidx.core:core-ktx:1.13.1")',
    'implementation("androidx.annotation:annotation:1.8.2")',
  ];
  for (const dep of deps) {
    const key = dep.split('"')[1].split(':').slice(0, 2).join(':');
    if (!gr.includes(key) && gr.includes('dependencies {')) {
      gr = gr.replace('dependencies {', `dependencies {
    ${dep}`);
    }
  }

  if (!gr.includes('disable += "MockLocation"') && !gr.includes("disable += 'MockLocation'")) {
    if (gr.includes('lint {')) {
      gr = gr.replace('lint {', 'lint {
        disable += "MockLocation"
        abortOnError = false');
    } else {
      gr = gr.replace(/android\s*\{/, 'android {
    lint {
        disable += "MockLocation"
        abortOnError = false
    }');
    }
  }

  if (!gr.includes('signingConfigs {')) {
    const signingBlock = `
    signingConfigs {
        val ksPath = System.getenv("ANDROID_KEYSTORE_PATH") ?: "/tmp/mandala-release.jks"
        val ksFile = file(ksPath)
        val hasKs = ksFile.exists() && !System.getenv("ANDROID_KEYSTORE_PASSWORD").isNullOrEmpty()
        create("release") {
            if (hasKs) {
                storeFile = ksFile
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: ""
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: ""
            } else {
                initWith(signingConfigs.getByName("debug"))
            }
        }
    }
`;
    if (gr.includes('buildTypes {')) {
      gr = gr.replace('buildTypes {', signingBlock + '    buildTypes {');
    } else {
      gr = gr.replace(/android\s*\{/, 'android {
' + signingBlock);
    }
  }
  if (!gr.includes('signingConfig = signingConfigs.getByName("release")')) {
    gr = gr.replace(
      /(getByName\("release"\)\s*\{)/,
      '$1
            signingConfig = signingConfigs.getByName("release")'
    );
  }
  if (!gr.includes('proguard-rules.pro')) {
    gr = gr.replace(
      /(getByName\("release"\)\s*\{)/,
      '$1
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )'
    );
  }
  writeFileSync(appGradle, gr, 'utf8');
  console.log('✅ Patched app/build.gradle.kts (deps + signingConfigs + proguard)');
}

console.log('✅ Android native patch selesai.');