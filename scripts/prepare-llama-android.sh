#!/usr/bin/env bash
set -Eeuo pipefail

LLAMA_REPO="https://github.com/ggml-org/llama.cpp.git"
LLAMA_COMMIT="57577675aaefbc37119e7246f526843af2f44836"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
LLAMA_DIR="$ANDROID_DIR/llama.cpp"
LLAMA_MODULE="llama.cpp/examples/llama.android/lib"

echo "Preparing Puchuuu native AI runtime"

if [ ! -d "$ANDROID_DIR" ]; then
  echo "Android project not found"
  exit 1
fi

if [ ! -d "$LLAMA_DIR/.git" ]; then
  mkdir -p "$LLAMA_DIR"
  cd "$LLAMA_DIR"
  git init
  git remote add origin "$LLAMA_REPO"
  git fetch --depth 1 origin "$LLAMA_COMMIT"
  git checkout --detach FETCH_HEAD
fi

ACTUAL_COMMIT="$(git -C "$LLAMA_DIR" rev-parse HEAD)"

if [ "$ACTUAL_COMMIT" != "$LLAMA_COMMIT" ]; then
  echo "llama.cpp commit verification failed"
  exit 1
fi

echo "Patching llama.cpp initialization diagnostics"

python3 - "$LLAMA_DIR" <<'PY'
import pathlib
import sys

root = pathlib.Path(sys.argv[1])

source = (
    root
    / "examples/llama.android/lib/src/main/java/com/arm/aichat/internal/InferenceEngineImpl.kt"
)

if not source.exists():
    raise SystemExit(f"Missing inference engine source: {source}")

content = source.read_text()

old = '''            } catch (e: Exception) {
                Log.e(TAG, "Failed to load native library", e)
                throw e
            }'''

new = '''            } catch (e: Throwable) {
                val diagnostic = if (e is Exception) e else RuntimeException(
                    "Native library initialization failed: ${e.javaClass.name}: ${e.message}",
                    e
                )
                _state.value = InferenceEngine.State.Error(diagnostic)
                Log.e(TAG, "Failed to load native library from $nativeLibDir", e)
            }'''

if new in content:
    print("Initialization diagnostics already applied.")
elif old in content:
    source.write_text(content.replace(old, new, 1))
    print("Initialization diagnostics successfully applied.")
else:
    raise SystemExit(
        "Could not locate the expected initialization catch block. "
        "The upstream source may have changed."
    )
PY

test -f "$LLAMA_DIR/examples/llama.android/lib/src/main/cpp/CMakeLists.txt"
test -f "$LLAMA_DIR/examples/llama.android/lib/src/main/cpp/ai_chat.cpp"

sdkmanager --install "ndk;29.0.13113456" "cmake;3.31.6"

python3 - "$ANDROID_DIR" "$LLAMA_MODULE" <<'PY'
import pathlib
import re
import sys

android = pathlib.Path(sys.argv[1])
module_path = sys.argv[2]

settings = android / "settings.gradle"
root_build = android / "build.gradle"
app_build = android / "app" / "build.gradle"
variables = android / "variables.gradle"
manifest = android / "app" / "src" / "main" / "AndroidManifest.xml"

for path in (settings, root_build, app_build, variables, manifest):
    if not path.exists():
        raise SystemExit(f"Missing required file: {path}")

content = settings.read_text()

if "include ':llama'" not in content:
    content += (
        "\ninclude ':llama'\n"
        f"project(':llama').projectDir = new File(rootDir, '{module_path}')\n"
    )

settings.write_text(content)

content = root_build.read_text()
kotlin_classpath = (
    "classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.3.0'"
)

if kotlin_classpath not in content:
    match = re.search(
        r"classpath\s+['\"]com\.android\.tools\.build:gradle:[^'\"]+['\"]",
        content
    )
    if not match:
        raise SystemExit("Android Gradle plugin declaration not found")

    content = (
        content[:match.end()]
        + "\n        "
        + kotlin_classpath
        + content[match.end():]
    )

root_build.write_text(content)

content = app_build.read_text()

if "org.jetbrains.kotlin.android" not in content:
    match = re.search(
        r"apply plugin:\s*['\"]com\.android\.application['\"]",
        content
    )
    if not match:
        raise SystemExit("Android application plugin declaration not found")

    content = (
        content[:match.end()]
        + "\napply plugin: 'org.jetbrains.kotlin.android'"
        + content[match.end():]
    )

if "implementation project(':llama')" not in content:
    match = re.search(r"dependencies\s*\{", content)
    if not match:
        raise SystemExit("App dependencies block not found")

    content = (
        content[:match.end()]
        + "\n    implementation project(':llama')\n"
        + content[match.end():]
    )

app_build.write_text(content)

content = variables.read_text()
match = re.search(r"minSdkVersion\s*=\s*\d+", content)

if not match:
    raise SystemExit("minSdkVersion not found")

content = (
    content[:match.start()]
    + "minSdkVersion = 33"
    + content[match.end():]
)

variables.write_text(content)

module = android / module_path
module.mkdir(parents=True, exist_ok=True)

(module / "build.gradle.kts").write_text(r'''
plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.arm.aichat"
    compileSdk = 36
    ndkVersion = "29.0.13113456"

    defaultConfig {
        minSdk = 33

        ndk {
            abiFilters += listOf("arm64-v8a", "x86_64")
        }

        externalNativeBuild {
            cmake {
                arguments += "-DCMAKE_BUILD_TYPE=Release"
                arguments += "-DBUILD_SHARED_LIBS=ON"
                arguments += "-DLLAMA_BUILD_APP=OFF"
                arguments += "-DLLAMA_BUILD_COMMON=ON"
                arguments += "-DLLAMA_OPENSSL=OFF"
                arguments += "-DGGML_NATIVE=OFF"
                arguments += "-DGGML_BACKEND_DL=ON"
                arguments += "-DGGML_CPU_ALL_VARIANTS=ON"
                arguments += "-DGGML_LLAMAFILE=OFF"
            }
        }

        aarMetadata {
            minCompileSdk = 35
        }
    }

    externalNativeBuild {
        cmake {
            path("src/main/cpp/CMakeLists.txt")
            version = "3.31.6"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(
            org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
        )
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.datastore:datastore-preferences:1.2.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
}
'''.strip() + "\n")
manifest_content = manifest.read_text()

if "android.permission.INTERNET" not in manifest_content:
    manifest_content = manifest_content.replace(
        "<application",
        '<uses-permission android:name="android.permission.INTERNET" />\n'
        "<application",
        1
    )

manifest.write_text(manifest_content)

package_dir = android / "app/src/main/java/com/vinaykola/puchuuu"
package_dir.mkdir(parents=True, exist_ok=True)

plugin = r'''
package com.vinaykola.puchuuu

import com.arm.aichat.AiChat
import com.arm.aichat.InferenceEngine
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

@CapacitorPlugin(name = "LocalLlm")
class LocalLlmPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val operationMutex = Mutex()

    @Volatile
    private var engine: InferenceEngine? = null

    @Volatile
    private var modelLoaded = false

    private val modelFile: File
        get() = File(context.filesDir, MODEL_FILENAME)

    private fun getEngine(): InferenceEngine {
        return engine ?: synchronized(this) {
            engine ?: AiChat.getInferenceEngine(context.applicationContext)
                .also { engine = it }
        }
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val installed = modelFile.exists() &&
            modelFile.length() > MIN_MODEL_BYTES

        val result = JSObject()
        result.put("installed", installed)
        result.put("loaded", modelLoaded)
        result.put("sizeBytes", if (installed) modelFile.length() else 0L)
        call.resolve(result)
    }

    @PluginMethod
    fun downloadModel(call: PluginCall) {
        scope.launch {
            try {
                operationMutex.withLock {
                    if (!modelFile.exists() ||
                        modelFile.length() <= MIN_MODEL_BYTES
                    ) {
                        downloadModelFile()
                    }
                }

                val result = JSObject()
                result.put("sizeBytes", modelFile.length())
                call.resolve(result)
            } catch (error: Exception) {
                call.reject(
                    error.message ?: "Model download failed"
                )
            }
        }
    }

    private suspend fun downloadModelFile() = withContext(Dispatchers.IO) {
        val temporaryFile = File(
            context.filesDir,
            "$MODEL_FILENAME.part"
        )

        temporaryFile.delete()

        val connection = URL(MODEL_URL).openConnection()
            as HttpURLConnection

        try {
            connection.connectTimeout = 20000
            connection.readTimeout = 300000
            connection.instanceFollowRedirects = true
            connection.setRequestProperty(
                "User-Agent",
                "Puchuuu-Android"
            )

            connection.connect()

            if (connection.responseCode !in 200..299) {
                throw Exception(
                    "Model server returned HTTP ${connection.responseCode}"
                )
            }

            val totalBytes = connection.contentLengthLong
            var downloadedBytes = 0L

            connection.inputStream.buffered().use { input ->
                temporaryFile.outputStream().buffered().use { output ->
                    val buffer = ByteArray(65536)
                    var count: Int
                    var lastUpdate = 0L

                    while (input.read(buffer).also { count = it } != -1) {
                        output.write(buffer, 0, count)
                        downloadedBytes += count

                        if (downloadedBytes - lastUpdate >= 1048576L) {
                            lastUpdate = downloadedBytes

                            val progress = JSObject()
                            progress.put(
                                "downloadedBytes",
                                downloadedBytes
                            )
                            progress.put("totalBytes", totalBytes)

                            notifyListeners(
                                "downloadProgress",
                                progress
                            )
                        }
                    }
                }
            }

            if (downloadedBytes < MIN_MODEL_BYTES) {
                throw Exception(
                    "Downloaded file is too small to be a valid model"
                )
            }

            if (!temporaryFile.renameTo(modelFile)) {
                temporaryFile.copyTo(modelFile, overwrite = true)
                temporaryFile.delete()
            }
        } finally {
            connection.disconnect()
        }
    }

    @PluginMethod
    fun loadModel(call: PluginCall) {
        scope.launch {
            try {
                operationMutex.withLock {
                    if (!modelFile.exists() ||
                        modelFile.length() <= MIN_MODEL_BYTES
                    ) {
                        throw Exception("Download the model first")
                    }

                    val inference = getEngine()

                    val initialState = withTimeout(60000) {
                        inference.state.first {
                            it is InferenceEngine.State.Initialized ||
                            it is InferenceEngine.State.Error
                        }
                    }

                    if (initialState is InferenceEngine.State.Error) {
                        throw initialState.exception
                    }

                    inference.loadModel(modelFile.absolutePath)

                    inference.setSystemPrompt(
                        "You are Puchuuu, a concise personal assistant. " +
                        "Be accurate. If you do not know something, say so. " +
                        "Use simple language and respond in the language " +
                        "used by the user."
                    )

                    modelLoaded = true
                }

                val result = JSObject()
                result.put("loaded", true)
                call.resolve(result)
            } catch (error: Throwable) {
                modelLoaded = false

                val engineState = try {
                    engine?.state?.value?.javaClass?.simpleName
                        ?: "Engine not created"
                } catch (diagnosticError: Throwable) {
                    "State unavailable: ${diagnosticError.javaClass.simpleName}: ${diagnosticError.message}"
                }

                val detail = buildString {
                    append("Local model load failed: ")
                    append(error.javaClass.simpleName)
                    append(": ")
                    append(error.message ?: "No error message")
                    append(". Engine state: ")
                    append(engineState)

                    error.cause?.let {
                        append(". Cause: ")
                        append(it.javaClass.simpleName)
                        append(": ")
                        append(it.message ?: "No cause message")
                    }
                }

                android.util.Log.e("PuchuuuLocalLlm", detail, error)
                call.reject(detail)
            }
        }
    }

    @PluginMethod
    fun generate(call: PluginCall) {
        val prompt = call.getString("prompt")?.trim().orEmpty()

        if (prompt.isEmpty()) {
            call.reject("Message cannot be empty")
            return
        }

        scope.launch {
            try {
                operationMutex.withLock {
                    if (!modelLoaded) {
                        throw Exception(
                            "Local model is not loaded. Open Model Manager and load it first."
                        )
                    }

                    val inference = getEngine()

                    val response = inference
                        .sendUserPrompt(prompt, 256)
                        .toList()
                        .joinToString("")

                    if (response.isBlank()) {
                        throw Exception("The local model returned an empty response")
                    }

                    val result = JSObject()
                    result.put("response", response.trim())
                    call.resolve(result)
                }
            } catch (error: Exception) {
                call.reject(
                    error.message ?: "Local generation failed"
                )
            }
        }
    }

    @PluginMethod
    fun removeModel(call: PluginCall) {
        scope.launch {
            try {
                operationMutex.withLock {
                    if (modelLoaded) {
                        engine?.cleanUp()
                        modelLoaded = false
                    }

                    modelFile.delete()
                    File(
                        context.filesDir,
                        "$MODEL_FILENAME.part"
                    ).delete()
                }

                val result = JSObject()
                result.put("removed", true)
                call.resolve(result)
            } catch (error: Exception) {
                call.reject(
                    error.message ?: "Could not remove the model"
                )
            }
        }
    }

    override fun handleOnDestroy() {
        scope.cancel()
        engine?.destroy()
        engine = null
        modelLoaded = false
        super.handleOnDestroy()
    }

    companion object {
        private const val MODEL_FILENAME =
            "puchuuu-qwen-0.5b-q4km.gguf"

        private const val MIN_MODEL_BYTES =
            100L * 1024L * 1024L

        private const val MODEL_URL =
            "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf?download=true"
    }
}
'''.strip() + "\n"

(package_dir / "LocalLlmPlugin.kt").write_text(plugin)

main_activity = package_dir / "MainActivity.java"

main_activity.write_text(r'''
package com.vinaykola.puchuuu;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalLlmPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
'''.strip() + "\n")

print("Native LocalLlm plugin generated.")
print("llama.cpp Gradle module registered.")
PY

echo "Puchuuu native AI integration prepared."
