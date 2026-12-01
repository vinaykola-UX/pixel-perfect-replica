from pathlib import Path
import re
import urllib.request
import tarfile
import subprocess

ANDROID = Path("android")
APP = ANDROID / "app"
ASSETS = APP / "src/main/assets"
MANIFEST = APP / "src/main/AndroidManifest.xml"
ROOT_GRADLE = ANDROID / "build.gradle"
APP_GRADLE = APP / "build.gradle"

JAVA_DIR = APP / "src/main/java/com/vinaykola/puchuuu"
MAIN_ACTIVITY = JAVA_DIR / "MainActivity.java"

MODEL_NAME = "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"
MODEL_DIR = ASSETS / MODEL_NAME
ARCHIVE = Path("/tmp/jarvis-kws-model.tar.bz2")

MODEL_URL = (
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
    f"kws-models/{MODEL_NAME}.tar.bz2"
)

ENCODER = "encoder-epoch-12-avg-2-chunk-16-left-64.onnx"
DECODER = "decoder-epoch-12-avg-2-chunk-16-left-64.onnx"
JOINER = "joiner-epoch-12-avg-2-chunk-16-left-64.onnx"


def run_model_preparation():
    ASSETS.mkdir(parents=True, exist_ok=True)

    if not MODEL_DIR.exists():
        print("Downloading Sherpa-ONNX wake-word model...")

        urllib.request.urlretrieve(MODEL_URL, ARCHIVE)

        with tarfile.open(ARCHIVE, "r:bz2") as archive:
            archive.extractall(ASSETS, filter="data")

    required = [
        ENCODER,
        DECODER,
        JOINER,
        "tokens.txt",
        "bpe.model",
    ]

    for name in required:
        file = MODEL_DIR / name

        if not file.is_file() or file.stat().st_size == 0:
            raise SystemExit(f"Missing model file: {file}")

    raw = ASSETS / "keywords_raw.txt"
    keywords = MODEL_DIR / "keywords.txt"

    raw.write_text("JARVIS\n", encoding="utf-8")

    print("Generating JARVIS keyword tokens...")

    subprocess.run(
        [
            "sherpa-onnx-cli",
            "text2token",
            "--tokens",
            str(MODEL_DIR / "tokens.txt"),
            "--tokens-type",
            "bpe",
            "--bpe-model",
            str(MODEL_DIR / "bpe.model"),
            str(raw),
            str(keywords),
        ],
        check=True,
    )

    if not keywords.exists() or not keywords.read_text(
        encoding="utf-8"
    ).strip():
        raise SystemExit("JARVIS keyword generation failed.")

    print("JARVIS keyword tokens generated successfully.")


def add_jitpack_and_dependency():
    if not ROOT_GRADLE.exists() or not APP_GRADLE.exists():
        raise SystemExit("Android Gradle files are missing.")

    root = ROOT_GRADLE.read_text(encoding="utf-8")

    if "https://jitpack.io" not in root:
        match = re.search(
            r"(?m)^allprojects\s*\{\s*repositories\s*\{",
            root,
        )

        if not match:
            raise SystemExit(
                "Could not locate allprojects.repositories."
            )

        pos = match.end()

        root = (
            root[:pos]
            + "\n        maven { url 'https://jitpack.io' }"
            + root[pos:]
        )

        ROOT_GRADLE.write_text(root, encoding="utf-8")

    app = APP_GRADLE.read_text(encoding="utf-8")

    dependency = (
        "implementation 'com.github.k2-fsa.sherpa-onnx:"
        "sherpa-onnx:v1.13.5'"
    )

    if dependency not in app:
        match = re.search(r"(?m)^dependencies\s*\{", app)

        if not match:
            raise SystemExit(
                "Could not locate app dependencies block."
            )

        pos = match.end()

        app = app[:pos] + "\n    " + dependency + app[pos:]

        APP_GRADLE.write_text(app, encoding="utf-8")


def patch_manifest():
    text = MANIFEST.read_text(encoding="utf-8")

    permissions = [
        "android.permission.RECORD_AUDIO",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_MICROPHONE",
    ]

    for permission in permissions:
        tag = (
            f'<uses-permission android:name="{permission}" />'
        )

        if tag not in text:
            text = text.replace(
                "<application",
                f"    {tag}\n    <application",
                1,
            )

    if "PuchuuuWakeWordService" not in text:
        service = """
        <service
            android:name=".PuchuuuWakeWordService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="microphone" />
"""

        text = text.replace(
            "</application>",
            service + "\n    </application>",
            1,
        )

    MANIFEST.write_text(text, encoding="utf-8")


SERVICE = r'''package com.vinaykola.puchuuu

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.util.Log
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

class PuchuuuWakeWordService : Service() {

    companion object {
        const val ACTION_START =
            "com.vinaykola.puchuuu.wakeword.START"

        const val ACTION_STOP =
            "com.vinaykola.puchuuu.wakeword.STOP"

        const val ACTION_DETECTED =
            "com.vinaykola.puchuuu.wakeword.DETECTED"

        private const val TAG = "JarvisWakeWord"
        private const val CHANNEL_ID = "jarvis_wake_word"
        private const val NOTIFICATION_ID = 7314
        private const val SAMPLE_RATE = 16000

        private const val MODEL_DIR =
            "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"

        private const val ENCODER =
            "encoder-epoch-12-avg-2-chunk-16-left-64.onnx"

        private const val DECODER =
            "decoder-epoch-12-avg-2-chunk-16-left-64.onnx"

        private const val JOINER =
            "joiner-epoch-12-avg-2-chunk-16-left-64.onnx"
    }

    private val running = AtomicBoolean(false)

    @Volatile
    private var audioRecord: AudioRecord? = null

    private var worker: Thread? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(
        intent: Intent?,
        flags: Int,
        startId: Int
    ): Int {

        when (intent?.action) {

            ACTION_STOP -> {
                running.set(false)

                try {
                    audioRecord?.stop()
                } catch (_: Exception) {
                }

                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_START, null -> {
                startAsForeground()

                if (running.compareAndSet(false, true)) {
                    worker = thread(
                        name = "JarvisKeywordSpotter"
                    ) {
                        listen()
                    }
                }
            }
        }

        return START_STICKY
    }

    private fun startAsForeground() {

        val manager =
            getSystemService(NotificationManager::class.java)

        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_ID,
                    "JARVIS Wake Word",
                    NotificationManager.IMPORTANCE_LOW
                )
            )
        }

        val stopIntent =
            Intent(this, PuchuuuWakeWordService::class.java).apply {
                action = ACTION_STOP
            }

        val stopPending = PendingIntent.getService(
            this,
            7315,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or
                PendingIntent.FLAG_IMMUTABLE
        )

        val builder =
            if (Build.VERSION.SDK_INT >= 26) {
                Notification.Builder(this, CHANNEL_ID)
            } else {
                Notification.Builder(this)
            }

        val notification = builder
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("JARVIS is listening")
            .setContentText("Say JARVIS to activate your assistant.")
            .setOngoing(true)
            .addAction(
                android.R.drawable.ic_media_pause,
                "Stop",
                stopPending
            )
            .build()

        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(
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

    private fun copyModelAsset(
        name: String,
        destination: File
    ) {
        destination.parentFile?.mkdirs()

        assets.open("$MODEL_DIR/$name").use { input ->
            FileOutputStream(destination).use { output ->
                input.copyTo(output)
            }
        }
    }
      private fun getModelDirectory(): File {

        val dir = File(filesDir, MODEL_DIR)

        listOf(
            ENCODER,
            DECODER,
            JOINER,
            "tokens.txt",
            "bpe.model",
            "keywords.txt"
        ).forEach { name ->

            val target = File(dir, name)

            if (!target.exists() || target.length() == 0L) {
                copyModelAsset(name, target)
            }
        }

        return dir
    }

    private fun listen() {

        var spotter: KeywordSpotter? = null

        var stream:
            com.k2fsa.sherpa.onnx.OnlineStream? = null

        var recorder: AudioRecord? = null

        try {

            val dir = getModelDirectory()

            val model = OnlineModelConfig(
                transducer = OnlineTransducerModelConfig(
                    encoder = File(dir, ENCODER).absolutePath,
                    decoder = File(dir, DECODER).absolutePath,
                    joiner = File(dir, JOINER).absolutePath
                ),
                tokens = File(dir, "tokens.txt").absolutePath,
                numThreads = 2,
                provider = "cpu",
                modelType = "zipformer2",
                modelingUnit = "bpe",
                bpeVocab = File(dir, "bpe.model").absolutePath
            )

            val config = KeywordSpotterConfig(
                featConfig = FeatureConfig(
                    sampleRate = SAMPLE_RATE,
                    featureDim = 80
                ),
                modelConfig = model,
                keywordsFile =
                    File(dir, "keywords.txt").absolutePath,
                keywordsScore = 1.5f,
                keywordsThreshold = 0.25f,
                numTrailingBlanks = 2
            )

            spotter = KeywordSpotter(
                assetManager = null,
                config = config
            )

            stream = spotter.createStream()

            val minBuffer = AudioRecord.getMinBufferSize(
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            )

            check(minBuffer > 0) {
                "AudioRecord buffer unavailable: $minBuffer"
            }

            recorder = AudioRecord(
                MediaRecorder.AudioSource.MIC,
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                maxOf(minBuffer * 2, SAMPLE_RATE)
            )

            check(
                recorder.state == AudioRecord.STATE_INITIALIZED
            ) {
                "Microphone initialization failed."
            }

            audioRecord = recorder

            recorder.startRecording()

            Log.i(TAG, "JARVIS wake-word detection started")

            val buffer = ShortArray(1600)

            while (running.get()) {

                val count = recorder.read(
                    buffer,
                    0,
                    buffer.size
                )

                if (count > 0) {

                    val samples = FloatArray(count) {
                        buffer[it] / 32768.0f
                    }

                    stream.acceptWaveform(
                        samples,
                        SAMPLE_RATE
                    )

                    while (spotter.isReady(stream)) {

                        spotter.decode(stream)

                        val keyword =
                            spotter.getResult(stream).keyword

                        if (keyword.isNotBlank()) {

                            spotter.reset(stream)

                            Log.i(
                                TAG,
                                "JARVIS WAKE WORD DETECTED"
                            )

                            sendBroadcast(
                                Intent(ACTION_DETECTED)
                                    .setPackage(packageName)
                            )
                        }
                    }
                } else if (count < 0) {
                    Log.e(TAG, "AudioRecord read failed: $count")
                    break
                }
            }

        } catch (e: Exception) {

            Log.e(TAG, "JARVIS service failed", e)

            sendBroadcast(
                Intent(
                    PuchuuuWakeWordPlugin.ACTION_ERROR
                )
                    .setPackage(packageName)
                    .putExtra(
                        "message",
                        e.message ?: "JARVIS wake-word service failed"
                    )
            )

        } finally {

            running.set(false)

            try {
                recorder?.stop()
            } catch (_: Exception) {
            }

            recorder?.release()
            stream?.release()
            spotter?.release()

            audioRecord = null

            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    override fun onDestroy() {

        running.set(false)

        try {
            audioRecord?.stop()
        } catch (_: Exception) {
        }

        worker?.interrupt()

        super.onDestroy()
    }
}
'''

PLUGIN = r'''package com.vinaykola.puchuuu

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "PuchuuuWakeWord")
class PuchuuuWakeWordPlugin : Plugin() {

    companion object {
        const val ACTION_ERROR =
            "com.vinaykola.puchuuu.wakeword.ERROR"
    }

    private var registered = false

    private val receiver = object : BroadcastReceiver() {

        override fun onReceive(
            context: Context?,
            intent: Intent?
        ) {

            when (intent?.action) {

                PuchuuuWakeWordService.ACTION_DETECTED -> {

                    notifyListeners(
                        "wakeWordDetected",
                        JSObject().put("keyword", "JARVIS")
                    )
                }

                ACTION_ERROR -> {

                    notifyListeners(
                        "wakeWordError",
                        JSObject().put(
                            "message",
                            intent.getStringExtra("message")
                                ?: "Unknown error"
                        )
                    )
                }
            }
        }
    }

    override fun load() {

        super.load()

        val filter = IntentFilter().apply {
            addAction(
                PuchuuuWakeWordService.ACTION_DETECTED
            )
            addAction(ACTION_ERROR)
        }

        if (Build.VERSION.SDK_INT >= 33) {

            context.registerReceiver(
                receiver,
                filter,
                Context.RECEIVER_NOT_EXPORTED
            )

        } else {

            @Suppress("DEPRECATION")
            context.registerReceiver(
                receiver,
                filter
            )
        }

        registered = true
    }

    @PluginMethod
    fun start(call: PluginCall) {

        if (
            context.checkSelfPermission(
                Manifest.permission.RECORD_AUDIO
            ) != PackageManager.PERMISSION_GRANTED
        ) {

            call.reject(
                "Grant microphone permission before enabling JARVIS."
            )

            return
        }

        try {

            val intent = Intent(
                context,
                PuchuuuWakeWordService::class.java
            ).setAction(
                PuchuuuWakeWordService.ACTION_START
            )

            if (Build.VERSION.SDK_INT >= 26) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }

            call.resolve(
                JSObject().put("started", true)
            )

        } catch (e: Exception) {

            call.reject(
                e.message ?: "Could not start JARVIS."
            )
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {

        try {

            context.startService(
                Intent(
                    context,
                    PuchuuuWakeWordService::class.java
                ).setAction(
                    PuchuuuWakeWordService.ACTION_STOP
                )
            )

            call.resolve(
                JSObject().put("stopped", true)
            )

        } catch (e: Exception) {

            call.reject(
                e.message ?: "Could not stop JARVIS."
            )
        }
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {

        call.resolve(
            JSObject()
                .put(
                    "microphonePermission",
                    context.checkSelfPermission(
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                )
                .put("supported", true)
        )
    }

    override fun handleOnDestroy() {

        if (registered) {

            try {
                context.unregisterReceiver(receiver)
            } catch (_: Exception) {
            }

            registered = false
        }

        super.handleOnDestroy()
    }
}
'''
def write_native_files():

    JAVA_DIR.mkdir(parents=True, exist_ok=True)

    (
        JAVA_DIR / "PuchuuuWakeWordService.kt"
    ).write_text(SERVICE, encoding="utf-8")

    (
        JAVA_DIR / "PuchuuuWakeWordPlugin.kt"
    ).write_text(PLUGIN, encoding="utf-8")

    if not MAIN_ACTIVITY.exists():
        raise SystemExit(
            "MainActivity.java missing. Run prepare-voice-android.py first."
        )

    activity = MAIN_ACTIVITY.read_text(
        encoding="utf-8"
    )

    registration = (
        "registerPlugin(PuchuuuWakeWordPlugin.class);"
    )

    if registration not in activity:

        anchor = (
            "registerPlugin(PuchuuuVoicePlugin.class);"
        )

        if anchor not in activity:
            raise SystemExit(
                "PuchuuuVoicePlugin registration missing."
            )

        activity = activity.replace(
            anchor,
            anchor + "\n        " + registration,
            1
        )

        MAIN_ACTIVITY.write_text(
            activity,
            encoding="utf-8"
        )


def main():

    print("=== JARVIS WAKE-WORD PREPARATION ===")

    if not MANIFEST.exists():
        raise SystemExit(
            "AndroidManifest.xml is missing. Run prepare-voice-android.py first."
        )

    run_model_preparation()
    add_jitpack_and_dependency()
    patch_manifest()
    write_native_files()

    print("====================================")
    print("JARVIS WAKE-WORD SETUP COMPLETED")
    print("====================================")


if __name__ == "__main__":
    main()
