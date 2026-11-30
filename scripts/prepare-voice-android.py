from pathlib import Path

ANDROID = Path("android")
PACKAGE_DIR = ANDROID / "app/src/main/java/com/vinaykola/puchuuu"
MANIFEST = ANDROID / "app/src/main/AndroidManifest.xml"

if not ANDROID.exists():
    raise SystemExit("Android project not found.")

if not MANIFEST.exists():
    raise SystemExit("Android manifest not found.")

PACKAGE_DIR.mkdir(parents=True, exist_ok=True)

manifest = MANIFEST.read_text()

permission = '<uses-permission android:name="android.permission.RECORD_AUDIO" />'

if permission not in manifest:
    manifest = manifest.replace(
        "<application",
        permission + "\n    <application",
        1,
    )

queries = """
    <queries>
        <intent>
            <action android:name="android.speech.RecognitionService" />
        </intent>
    </queries>
"""

if "<queries>" not in manifest:
    manifest = manifest.replace(
        "<application",
        queries + "\n    <application",
        1,
    )

MANIFEST.write_text(manifest)

plugin = r'''
package com.vinaykola.puchuuu

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.PermissionState
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.util.Locale

@CapacitorPlugin(
    name = "PuchuuuVoice",
    permissions = [
        Permission(
            alias = "microphone",
            strings = [Manifest.permission.RECORD_AUDIO]
        )
    ]
)
class PuchuuuVoicePlugin : Plugin() {

    private val mainHandler = Handler(Looper.getMainLooper())

    private var recognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private var listeningCall: PluginCall? = null
    private var speakingCall: PluginCall? = null

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val result = JSObject()

        result.put(
            "microphonePermission",
            getPermissionState("microphone").toString()
        )

        result.put(
            "onDeviceRecognitionAvailable",
            Build.VERSION.SDK_INT >= 31 &&
                SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        )

        result.put("speechOutputReady", ttsReady)

        call.resolve(result)
    }

    @PluginMethod
    fun startListening(call: PluginCall) {
        if (listeningCall != null) {
            call.reject("Speech recognition is already running.")
            return
        }

        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias(
                "microphone",
                call,
                "microphonePermissionCallback"
            )
            return
        }

        beginListening(call)
    }

    @PermissionCallback
    private fun microphonePermissionCallback(call: PluginCall) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject("Microphone permission was denied.")
            return
        }

        beginListening(call)
    }

    private fun beginListening(call: PluginCall) {
        if (Build.VERSION.SDK_INT < 31) {
            call.reject(
                "On-device speech recognition requires Android 12 or newer."
            )
            return
        }

        if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
            call.reject(
                "No on-device speech recognition service is available. " +
                "Install an offline speech recognition language pack."
            )
            return
        }

        mainHandler.post {
            try {
                destroyRecognizer()

                val speechRecognizer =
                    SpeechRecognizer.createOnDeviceSpeechRecognizer(context)

                recognizer = speechRecognizer
                listeningCall = call

                speechRecognizer.setRecognitionListener(
                    object : RecognitionListener {

                        override fun onReadyForSpeech(params: android.os.Bundle?) {}

                        override fun onBeginningOfSpeech() {}

                        override fun onRmsChanged(rmsdB: Float) {}

                        override fun onBufferReceived(buffer: ByteArray?) {}

                        override fun onEndOfSpeech() {}

                        override fun onPartialResults(
                            partialResults: android.os.Bundle?
                        ) {}

                        override fun onEvent(
                            eventType: Int,
                            params: android.os.Bundle?
                        ) {}

                        override fun onResults(results: android.os.Bundle?) {
                            val transcript = results
                                ?.getStringArrayList(
                                    SpeechRecognizer.RESULTS_RECOGNITION
                                )
                                ?.firstOrNull()
                                ?.trim()

                            val activeCall = listeningCall
                            listeningCall = null
                            destroyRecognizer()

                            if (transcript.isNullOrBlank()) {
                                activeCall?.reject(
                                    "No speech was recognized. Please try again."
                                )
                                return
                            }

                            val response = JSObject()
                            response.put("text", transcript)
                            activeCall?.resolve(response)
                        }

                        override fun onError(error: Int) {
                            val activeCall = listeningCall
                            listeningCall = null
                            destroyRecognizer()

                            activeCall?.reject(
                                recognitionError(error)
                            )
                        }
                    }
                )

                val intent = Intent(
                    RecognizerIntent.ACTION_RECOGNIZE_SPEECH
                ).apply {
                    putExtra(
                        RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                        RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                    )

                    putExtra(
                        RecognizerIntent.EXTRA_LANGUAGE,
                        Locale.getDefault().toLanguageTag()
                    )

                    putExtra(
                        RecognizerIntent.EXTRA_PREFER_OFFLINE,
                        true
                    )

                    putExtra(
                        RecognizerIntent.EXTRA_PARTIAL_RESULTS,
                        false
                    )

                    putExtra(
                        RecognizerIntent.EXTRA_MAX_RESULTS,
                        1
                    )
                }

                speechRecognizer.startListening(intent)

            } catch (error: Exception) {
                listeningCall = null
                destroyRecognizer()

                call.reject(
                    "Could not start on-device speech recognition: " +
                    (error.message ?: error.javaClass.simpleName)
                )
            }
        }
    }

    @PluginMethod
    fun stopListening(call: PluginCall) {
        mainHandler.post {
            try {
                recognizer?.cancel()
                destroyRecognizer()

                listeningCall?.reject("Speech recognition was cancelled.")
                listeningCall = null

                call.resolve()
            } catch (error: Exception) {
                call.reject(
                    error.message ?: "Could not stop speech recognition."
                )
            }
        }
    }

    @PluginMethod
    fun speak(call: PluginCall) {
        val text = call.getString("text")?.trim().orEmpty()

        if (text.isBlank()) {
            call.reject("There is no text to speak.")
            return
        }

        mainHandler.post {
            try {
                speakingCall?.reject("Previous speech was replaced.")
                speakingCall = call

                ensureTts { success ->
                    if (!success) {
                        speakingCall = null
                        call.reject(
                            "Android text-to-speech is unavailable."
                        )
                        return@ensureTts
                    }

                    val engine = tts

                    if (engine == null) {
                        speakingCall = null
                        call.reject("Text-to-speech engine is unavailable.")
                        return@ensureTts
                    }

                    val utteranceId =
                        "puchuuu-${System.currentTimeMillis()}"

                    engine.setOnUtteranceProgressListener(
                        object : UtteranceProgressListener() {

                            override fun onStart(id: String?) {}

                            override fun onDone(id: String?) {
                                if (id == utteranceId) {
                                    mainHandler.post {
                                        speakingCall?.resolve()
                                        speakingCall = null
                                    }
                                }
                            }

                            @Deprecated("Deprecated by Android")
                            override fun onError(id: String?) {
                                if (id == utteranceId) {
                                    mainHandler.post {
                                        speakingCall?.reject(
                                            "Text-to-speech failed."
                                        )
                                        speakingCall = null
                                    }
                                }
                            }

                            override fun onError(
                                id: String?,
                                errorCode: Int
                            ) {
                                if (id == utteranceId) {
                                    mainHandler.post {
                                        speakingCall?.reject(
                                            "Text-to-speech error: $errorCode"
                                        )
                                        speakingCall = null
                                    }
                                }
                            }
                        }
                    )

                    val result = engine.speak(
                        text,
                        TextToSpeech.QUEUE_FLUSH,
                        null,
                        utteranceId
                    )

                    if (result == TextToSpeech.ERROR) {
                        speakingCall = null
                        call.reject("Android could not start speaking.")
                    }
                }
            } catch (error: Exception) {
                speakingCall = null
                call.reject(
                    error.message ?: "Text-to-speech failed."
                )
            }
        }
    }

    @PluginMethod
    fun stopSpeaking(call: PluginCall) {
        mainHandler.post {
            tts?.stop()
            speakingCall?.reject("Speech was stopped.")
            speakingCall = null
            call.resolve()
        }
    }

    private fun ensureTts(callback: (Boolean) -> Unit) {
        if (ttsReady && tts != null) {
            callback(true)
            return
        }

        tts?.shutdown()
        ttsReady = false

        tts = TextToSpeech(context.applicationContext) { status ->
            mainHandler.post {
                if (status != TextToSpeech.SUCCESS) {
                    callback(false)
                    return@post
                }

                val engine = tts

                if (engine == null) {
                    callback(false)
                    return@post
                }

                val languageResult =
                    engine.setLanguage(Locale.getDefault())

                ttsReady =
                    languageResult != TextToSpeech.LANG_MISSING_DATA &&
                    languageResult != TextToSpeech.LANG_NOT_SUPPORTED

                callback(ttsReady)
            }
        }
    }

    private fun destroyRecognizer() {
        try {
            recognizer?.cancel()
            recognizer?.destroy()
        } catch (_: Exception) {
        }

        recognizer = null
    }

    private fun recognitionError(error: Int): String {
        return when (error) {
            SpeechRecognizer.ERROR_AUDIO ->
                "Audio recording failed."

            SpeechRecognizer.ERROR_CLIENT ->
                "Speech recognition was interrupted."

            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                "Microphone permission is missing."

            SpeechRecognizer.ERROR_NETWORK,
            SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                "The recognition service reported a network error. " +
                "Check that its offline language pack is installed."

            SpeechRecognizer.ERROR_NO_MATCH,
            SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                "No speech was detected. Please try again."

            SpeechRecognizer.ERROR_RECOGNIZER_BUSY ->
                "Speech recognition is busy. Try again."

            else ->
                "Speech recognition failed. Error code: $error"
        }
    }

    override fun handleOnDestroy() {
        mainHandler.post {
            destroyRecognizer()

            tts?.stop()
            tts?.shutdown()
            tts = null
            ttsReady = false

            listeningCall?.reject("Puchuuu was closed.")
            speakingCall?.reject("Puchuuu was closed.")

            listeningCall = null
            speakingCall = null
        }

        super.handleOnDestroy()
    }
}
'''.strip() + "\n"

(PACKAGE_DIR / "PuchuuuVoicePlugin.kt").write_text(plugin)

main_activity = PACKAGE_DIR / "MainActivity.java"

main_activity.write_text(r'''
package com.vinaykola.puchuuu;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalLlmPlugin.class);
        registerPlugin(PuchuuuVoicePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
'''.strip() + "\n")

print("Puchuuu native voice plugin generated.")
print("Microphone permission and speech recognition query configured.")
