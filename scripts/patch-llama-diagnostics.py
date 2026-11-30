#!/usr/bin/env python3

from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1] / "android" / "llama.cpp"

cpp = (
    root
    / "examples/llama.android/lib/src/main/cpp/ai_chat.cpp"
)

kotlin = (
    root
    / "examples/llama.android/lib/src/main/java/com/arm/aichat/internal/InferenceEngineImpl.kt"
)


def replace_once(path, old, new, description):
    if not path.exists():
        raise SystemExit(f"Missing file: {path}")

    content = path.read_text()

    if new in content:
        print(f"Already applied: {description}")
        return

    if old not in content:
        raise SystemExit(
            f"Could not find expected source block: {description}"
        )

    path.write_text(content.replace(old, new, 1))
    print(f"Applied: {description}")


# --------------------------------------------------
# C++: Capture native llama.cpp diagnostics
# --------------------------------------------------

replace_once(
    cpp,
    '#include <string>\n',
    '#include <string>\n#include <mutex>\n',
    "C++ mutex include"
)

replace_once(
    cpp,
    "static common_sampler                   * g_sampler;\n",
    """static common_sampler                   * g_sampler;

static std::mutex g_puchuuu_error_mutex;
static std::string g_puchuuu_model_error;

static void puchuuu_log_callback(
        enum ggml_log_level level,
        const char * text,
        void * user_data
) {
    aichat_android_log_callback(level, text, user_data);

    if (level >= GGML_LOG_LEVEL_WARN && text != nullptr) {
        std::lock_guard<std::mutex> lock(g_puchuuu_error_mutex);

        g_puchuuu_model_error += text;

        if (g_puchuuu_model_error.size() > 12000) {
            g_puchuuu_model_error.erase(
                0,
                g_puchuuu_model_error.size() - 12000
            );
        }
    }
}
""",
    "Native diagnostic capture callback"
)

replace_once(
    cpp,
    "llama_log_set(aichat_android_log_callback, nullptr);",
    "llama_log_set(puchuuu_log_callback, nullptr);",
    "Native logging callback registration"
)

replace_once(
    cpp,
    """    llama_model_params model_params = llama_model_default_params();

    const auto *model_path = env->GetStringUTFChars(jmodel_path, 0);""",
    """    {
        std::lock_guard<std::mutex> lock(g_puchuuu_error_mutex);
        g_puchuuu_model_error.clear();
    }

    llama_model_params model_params = llama_model_default_params();

    const auto *model_path = env->GetStringUTFChars(jmodel_path, 0);""",
    "Clear previous model error"
)

replace_once(
    cpp,
    """    g_model = model;
    return 0;
}

static llama_context *init_context""",
    """    g_model = model;
    return 0;
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_lastModelError(
        JNIEnv *env,
        jobject /*unused*/
) {
    std::lock_guard<std::mutex> lock(g_puchuuu_error_mutex);
    return env->NewStringUTF(g_puchuuu_model_error.c_str());
}

static llama_context *init_context""",
    "JNI native error retrieval method"
)


# --------------------------------------------------
# Kotlin: Retrieve native error instead of generic one
# --------------------------------------------------

replace_once(
    kotlin,
    """    @FastNative
    private external fun load(modelPath: String): Int
""",
    """    @FastNative
    private external fun load(modelPath: String): Int

    @FastNative
    private external fun lastModelError(): String
""",
    "Kotlin native error method"
)

replace_once(
    kotlin,
    """                load(pathToModel).let {
                    // TODO-han.yin: find a better way to pass other error codes
                    if (it != 0) throw UnsupportedArchitectureException()
                }""",
    """                load(pathToModel).let { result ->
                    if (result != 0) {
                        val nativeError = runCatching {
                            lastModelError()
                        }.getOrNull().orEmpty().trim()

                        val detail = nativeError.ifBlank {
                            "llama_model_load_from_file returned null. " +
                            "No additional native diagnostic was captured."
                        }

                        throw IOException(
                            "Native model loading failed " +
                            "(error code $result): $detail"
                        )
                    }
                }""",
    "Detailed Kotlin model loading exception"
)

print("")
print("Puchuuu native diagnostics patch completed.")
