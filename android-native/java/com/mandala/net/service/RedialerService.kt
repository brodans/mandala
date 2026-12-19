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
    private var isPaused = false
    private var ringWindowDone = false

    companion object {
        private val _serviceState = MutableStateFlow(RedialerServiceState())
        val serviceState: StateFlow<RedialerServiceState> = _serviceState.asStateFlow()
    }

    override fun onCreate() {
        super.onCreate()
        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MandalaNet::RedialerWakeLock")
        callStateMonitor = CallStateMonitor(this) { state -> onCallStateChanged(state) }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: "ACTION_START_REDIAL"
        if (action == "ACTION_STOP_REDIAL" || action == "STOP_SERVICE") {
            stopRedialProcess()
            return START_NOT_STICKY
        }
        if (action == "ACTION_TOGGLE_PAUSE") {
            if (isPaused) resumeRedialing() else pauseRedialing()
            return START_STICKY
        }

        targetNumber = intent?.getStringExtra("EXTRA_TARGET_NUMBER") ?: ""
        delaySeconds = intent?.getIntExtra("EXTRA_DELAY_SECONDS", 5) ?: 5
        ringDurationSeconds = intent?.getIntExtra("EXTRA_RING_DURATION", 15) ?: 15
        maxRetries = intent?.getIntExtra("EXTRA_MAX_RETRIES", 100) ?: 100

        if (targetNumber.isBlank()) {
            stopSelf()
            return START_NOT_STICKY
        }

        if (wakeLock?.isHeld == false) {
            try { wakeLock?.acquire(10 * 60 * 1000L) } catch (_: Exception) {}
        }

        callCount = 0
        countdown = 0
        isPaused = false
        showInitialNotification()
        callStateMonitor?.startMonitoring()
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
        ringWindowDone = false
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
            var placed = false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    val telecom = getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
                    if (telecom != null) {
                        telecom.placeCall(uri, android.os.Bundle())
                        placed = true
                    }
                } catch (_: Throwable) { placed = false }
            }
            if (!placed) {
                val callIntent = Intent(Intent.ACTION_CALL).apply {
                    data = uri
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                startActivity(callIntent)
            }

            // Hold the call/ring window for the configured duration, then end and redial.
            startRingWindow()
        } catch (t: Throwable) {
            try {
                val dialIntent = Intent(Intent.ACTION_DIAL).apply {
                    data = Uri.parse("tel:$sanitized")
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                startActivity(dialIntent)
            } catch (_: Throwable) {}
            updateNotification("Gagal memulai panggilan: ${t.message ?: "unknown"}")
            stopRedialProcess()
        }
    }

    private fun startRingWindow() {
        ringTimerJob?.cancel()
        ringTimerJob = serviceScope.launch {
            var remaining = ringDurationSeconds.coerceAtLeast(1)
            while (remaining > 0) {
                if (isPaused) return@launch
                updateNotification("Memanggil: $targetNumber • sisa ${remaining}d")
                delay(1000)
                remaining--
            }
            if (isPaused) return@launch
            ringWindowDone = true
            endCall()
            // Give the system a moment to transition call state to IDLE.
            delay(800)
            if (!isPaused && _serviceState.value.state == RedialerState.CALLING) {
                scheduleRedial()
            }
        }
    }

    private fun onCallStateChanged(state: Int) {
        val current = _serviceState.value.state
        if (current == RedialerState.IDLE || current == RedialerState.STOPPED || current == RedialerState.CALL_SUCCESS) return

        when (state) {
            TelephonyManager.CALL_STATE_OFFHOOK -> {
                // Ensure ring window is running (holds call until configured ring duration).
                if ((ringTimerJob == null || ringTimerJob?.isActive == false) && !isPaused && !ringWindowDone) {
                    startRingWindow()
                }
            }
            TelephonyManager.CALL_STATE_IDLE -> {
                // If ring window is still active, keep waiting until the configured ring duration ends.
                if (ringTimerJob?.isActive == true && !ringWindowDone) {
                    return
                }
                if (isPaused) updateState(RedialerState.PAUSED) else scheduleRedial()
            }
        }
    }

    private fun pauseRedialing() {
        isPaused = true
        redialJob?.cancel()
        ringTimerJob?.cancel()
        updateState(RedialerState.PAUSED)
        updateNotification("Auto Redialer dijeda sementara")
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
        if (_serviceState.value.state == RedialerState.WAITING_TO_REDIAL && redialJob?.isActive == true) return
        ringTimerJob?.cancel()
        ringWindowDone = true
        updateState(RedialerState.WAITING_TO_REDIAL)
        redialJob?.cancel()
        redialJob = serviceScope.launch {
            for (i in delaySeconds downTo 1) {
                if (isPaused) {
                    updateState(RedialerState.PAUSED)
                    return@launch
                }
                countdown = i
                updateState(RedialerState.WAITING_TO_REDIAL)
                updateNotification("Menunggu redial dalam ${i} detik...")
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
        } catch (_: Throwable) {}
        if (!callEnded) {
            try { Runtime.getRuntime().exec(arrayOf("su", "-c", "input keyevent 6")) } catch (_: Exception) {}
        }
    }

    private fun stopRedialProcess() {
        redialJob?.cancel()
        ringTimerJob?.cancel()
        callStateMonitor?.stopMonitoring()
        try { if (wakeLock?.isHeld == true) wakeLock?.release() } catch (_: Exception) {}
        updateState(RedialerState.STOPPED)
        try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {}
        stopSelf()
    }

    private fun updateState(state: RedialerState) {
        _serviceState.value = RedialerServiceState(
            state = state,
            callCount = callCount,
            countdown = countdown,
            targetNumber = targetNumber
        )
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
        } catch (_: Exception) {
            try {
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.notify(2, notification)
            } catch (_: Exception) {}
        }
    }

    private fun updateNotification(text: String) {
        val notification = NotificationCompat.Builder(this, "RedialerChannel")
            .setContentTitle("Auto Redialer Aktif")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_notif_mandala)
            .setOngoing(true)
            .build()
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(2, notification)
        } catch (_: Exception) {}
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
        callStateMonitor?.stopMonitoring()
        try { if (wakeLock?.isHeld == true) wakeLock?.release() } catch (_: Exception) {}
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
