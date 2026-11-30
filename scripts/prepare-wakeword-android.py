from pathlib import Path

ANDROID = Path("android")
APP = ANDROID / "app"
JAVA = APP / "src/main/java/com/vinaykola/puchuuu"
MANIFEST = APP / "src/main/AndroidManifest.xml"

if not ANDROID.exists() or not MANIFEST.exists():
    raise SystemExit("Android project or manifest not found.")

JAVA.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------
# Android permissions and foreground service declaration
# ---------------------------------------------------------

manifest = MANIFEST.read_text()

permissions = [
    "android.permission.RECORD_AUDIO",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MICROPHONE",
    "android.permission.POST_NOTIFICATIONS",
]

for permission_name in permissions:
    permission = (
        f'<uses-permission android:name="{permission_name}" />'
    )

    if permission not in manifest:
        manifest = manifest.replace(
            "<application",
            f"    {permission}\n    <application",
            1,
        )

service_declaration = """
        <service
            android:name=".PuchuuuWakeWordService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="microphone" />
"""

if "PuchuuuWakeWordService" not in manifest:
    manifest = manifest.replace(
        "</application>",
        service_declaration + "\n    </application>",
        1,
    )

MANIFEST.write_text(manifest)

# ---------------------------------------------------------
# Wake-word foreground service
# ---------------------------------------------------------

service = r'''
package com.vinaykola.puchuuu

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import android.content.pm.ServiceInfo
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.getFeatureConfig
import com.k2fsa.sherpa.onnx.getKwsModelConfig
import kotlin.concurrent.thread

class PuchuuuWakeWordService : Service() {

    companion object {
        const val ACTION_START =
            "com.vinaykola.puchuuu.WAKE_START"

        const val ACTION_STOP =
            "com.vinaykola.puchuuu.WAKE_STOP"

        const val ACTION_TRIGGERED =
            "com.vinaykola.puchuuu.WAKE_TRIGGERED"

        const val CHANNEL_ID = "puchuuu_wake_word"
        const val NOTIFICATION_ID = 7301

        private const val TAG = "PuchuuuWakeWord"
        private const val SAMPLE_RATE = 16000
    }

    @Volatile
    private var running = false

    private var recorder: AudioRecord? = null
    private var spotter: KeywordSpotter? = null
    private var worker: Thread? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(
        intent: Intent?,
        flags: Int,
        startId: Int
    ): Int {

        when (intent?.action) {
            ACTION_STOP -> {
                stopDetection()
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_START -> {
                startForegroundNotification()
                startDetection()
            }
        }

        return START_STICKY
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Puchuuu wake-word listening",
                NotificationManager.IMPORTANCE_LOW
            )

            channel.description =
                "Shown while offline wake-word detection is active."

            val manager =
                getSystemService(NotificationManager::class.java)

            manager.createNotificationChannel(channel)
        }
    }

    private fun startForegroundNotification() {
        val notification: Notification =
            NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Puchuuu is listening")
                .setContentText(
                    "Offline wake-word detection is active."
                )
                .setSmallIcon(
                    applicationInfo.icon
                )
                .setOngoing(true)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .build()

        if (Build.VERSION.SDK_INT >= 34) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(
                NOTIFICATION_ID,
                notification
            )
        }
    }

    private fun startDetection() {
        if (running) return

        worker = thread(
            name = "PuchuuuWakeWord",
            isDaemon = true
        ) {
            try {
                detectLoop()
            } catch (error: Exception) {
                Log.e(
                    TAG,
                    "Wake-word detection failed",
                    error
                )
            } finally {
                releaseResources()
            }
        }
    }

    private fun detectLoop() {
        val model = getKwsModelConfig(1)
            ?: throw IllegalStateException(
                "English wake-word model configuration unavailable."
            )

        val config = KeywordSpotterConfig(
            featConfig = getFeatureConfig(
                sampleRate = SAMPLE_RATE,
                featureDim = 80
            ),
            modelConfig = model,
            keywordsFile =
                "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01/keywords.txt"
        )

        spotter = KeywordSpotter(
            assetManager = assets,
            config = config
        )

        val stream = spotter!!.createStream()

        val minimumBuffer = AudioRecord.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        )

        if (minimumBuffer <= 0) {
            throw IllegalStateException(
                "Could not initialize microphone buffer."
            )
        }

        recorder = AudioRecord(
            MediaRecorder.AudioSource.MIC,
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            minimumBuffer * 2
        )

        if (recorder?.state != AudioRecord.STATE_INITIALIZED) {
            throw IllegalStateException(
                "Microphone initialization failed."
            )
        }

        running = true
        recorder?.startRecording()

        val buffer = ShortArray(1600)

        while (running) {
            val count = recorder?.read(
                buffer,
                0,
                buffer.size
            ) ?: -1

            if (count <= 0) continue

            val samples = FloatArray(count) {
                buffer[it] / 32768.0f
            }

            stream.acceptWaveform(
                samples,
                sampleRate = SAMPLE_RATE
            )

            while (spotter?.isReady(stream) == true) {
                spotter?.decode(stream)

                val keyword =
                    spotter?.getResult(stream)?.keyword.orEmpty()

                if (keyword.isNotBlank()) {
                    Log.i(TAG, "Wake word detected: $keyword")

                    spotter?.reset(stream)

                    sendBroadcast(
                        Intent(ACTION_TRIGGERED).apply {
                            setPackage(packageName)
                            putExtra("keyword", keyword)
                        }
                    )
                }
            }
        }

        stream.release()
    }

    private fun stopDetection() {
        running = false

        try {
            recorder?.stop()
        } catch (_: Exception) {
        }

        worker?.interrupt()
    }

    private fun releaseResources() {
        running = false

        try {
            recorder?.stop()
        } catch (_: Exception) {
        }

        recorder?.release()
        recorder = null

        spotter?.release()
        spotter = null
    }

    override fun onDestroy() {
        stopDetection()
        releaseResources()

        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
'''.strip() + "\n"

(JAVA / "PuchuuuWakeWordService.kt").write_text(service)

# ---------------------------------------------------------
# Capacitor plugin
# ---------------------------------------------------------

plugin = r'''
package com.vinaykola.puchuuu

import android.Manifest
import android.content.Intent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "PuchuuuWakeWord")
class PuchuuuWakeWordPlugin : Plugin() {

    private var receiverRegistered = false

    private val wakeReceiver = object : BroadcastReceiver() {
        override fun onReceive(
            context: Context?,
            intent: Intent?
        ) {
            if (intent?.action !=
                PuchuuuWakeWordService.ACTION_TRIGGERED
            ) return

            val result = JSObject()
            result.put(
                "keyword",
                intent.getStringExtra("keyword") ?: "Puchuuu"
            )

            notifyListeners("wakeWordDetected", result)
        }
    }

    @PluginMethod
    fun start(call: PluginCall) {
        if (
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.RECORD_AUDIO
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            call.reject(
                "Microphone permission is required."
            )
            return
        }

        if (Build.VERSION.SDK_INT >= 34) {
            val notificationPermission =
                ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                )

            if (
                notificationPermission !=
                PackageManager.PERMISSION_GRANTED
            ) {
                call.reject(
                    "Allow notifications before enabling wake-word listening."
                )
                return
            }
        }

        registerWakeReceiver()

        val intent = Intent(
            context,
            PuchuuuWakeWordService::class.java
        ).apply {
            action = PuchuuuWakeWordService.ACTION_START
        }

        try {
            ContextCompat.startForegroundService(
                context,
                intent
            )

            call.resolve()
        } catch (error: Exception) {
            call.reject(
                error.message ?: "Could not start wake-word service."
            )
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        val intent = Intent(
            context,
            PuchuuuWakeWordService::class.java
        ).apply {
            action = PuchuuuWakeWordService.ACTION_STOP
        }

        context.startService(intent)
        call.resolve()
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val result = JSObject()

        result.put(
            "microphonePermission",
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED
        )

        result.put(
            "notificationPermission",
            Build.VERSION.SDK_INT < 33 ||
                ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
        )

        call.resolve(result)
    }

    private fun registerWakeReceiver() {
        if (receiverRegistered) return

        val filter = IntentFilter(
            PuchuuuWakeWordService.ACTION_TRIGGERED
        )

        if (Build.VERSION.SDK_INT >= 33) {
            context.registerReceiver(
                wakeReceiver,
                filter,
                Context.RECEIVER_NOT_EXPORTED
            )
        } else {
            @Suppress("DEPRECATION")
            context.registerReceiver(
                wakeReceiver,
                filter
            )
        }

        receiverRegistered = true
    }

    override fun handleOnDestroy() {
        if (receiverRegistered) {
            try {
                context.unregisterReceiver(wakeReceiver)
            } catch (_: Exception) {
            }

            receiverRegistered = false
        }

        super.handleOnDestroy()
    }
}
'''.strip() + "\n"

(JAVA / "PuchuuuWakeWordPlugin.kt").write_text(plugin)

# ---------------------------------------------------------
# Register plugin in MainActivity
# ---------------------------------------------------------

activity = JAVA / "MainActivity.java"

if not activity.exists():
    raise SystemExit(
        "MainActivity.java not found. Run prepare-voice-android.py first."
    )

activity.write_text(r'''
package com.vinaykola.puchuuu;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalLlmPlugin.class);
        registerPlugin(PuchuuuVoicePlugin.class);
        registerPlugin(PuchuuuWakeWordPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
'''.strip() + "\n")

print("Puchuuu wake-word native service generated.")
'''.strip() + "\n"

(JAVA / "PuchuuuWakeWordPlugin.kt").write_text(plugin)

activity = JAVA / "MainActivity.java"

if not activity.exists():
    raise SystemExit(
        "MainActivity.java not found. Run prepare-voice-android.py first."
    )

activity.write_text(r'''
package com.vinaykola.puchuuu;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalLlmPlugin.class);
        registerPlugin(PuchuuuVoicePlugin.class);
        registerPlugin(PuchuuuWakeWordPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
'''.strip() + "\n")

print("Puchuuu wake-word native integration generated.")
