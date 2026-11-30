#!/usr/bin/env bash

set -Eeuo pipefail

# Puchuuu - llama.cpp Android integration
LLAMA_REPO="https://github.com/ggml-org/llama.cpp.git"
LLAMA_COMMIT="57577675aaefbc37119e7246f526843af2f44836"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
LLAMA_DIR="$ANDROID_DIR/llama.cpp"
LLAMA_MODULE="llama.cpp/examples/llama.android/lib"

echo "======================================"
echo " Puchuuu - llama.cpp integration"
echo "======================================"

if [ ! -d "$ANDROID_DIR" ]; then
    echo "ERROR: Android project not found."
    exit 1
fi

# Download llama.cpp if it is not already present.
if [ -d "$LLAMA_DIR/.git" ]; then
    CURRENT_COMMIT="$(git -C "$LLAMA_DIR" rev-parse HEAD)"

    if [ "$CURRENT_COMMIT" != "$LLAMA_COMMIT" ]; then
        echo "ERROR: Incorrect llama.cpp commit."
        exit 1
    fi

    echo "Verified existing llama.cpp source."
elif [ ! -e "$LLAMA_DIR" ]; then
    mkdir -p "$LLAMA_DIR"
    cd "$LLAMA_DIR"

    git init
    git remote add origin "$LLAMA_REPO"

    git fetch --depth 1 origin "$LLAMA_COMMIT"
    git checkout --detach FETCH_HEAD

    ACTUAL_COMMIT="$(git rev-parse HEAD)"

    if [ "$ACTUAL_COMMIT" != "$LLAMA_COMMIT" ]; then
        echo "ERROR: Commit verification failed."
        exit 1
    fi
else
    echo "ERROR: Invalid llama.cpp directory."
    exit 1
fi

# Verify official Android library files.
test -f "$LLAMA_DIR/examples/llama.android/lib/src/main/cpp/CMakeLists.txt"
test -f "$LLAMA_DIR/examples/llama.android/lib/src/main/cpp/ai_chat.cpp"

echo "llama.cpp source verified."

# Install native Android build requirements.
if ! command -v sdkmanager >/dev/null 2>&1; then
    echo "ERROR: sdkmanager not found."
    exit 1
fi

sdkmanager --install \
    "ndk;29.0.13113456" \
    "cmake;3.31.6"

# Configure Gradle project.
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

for path in (settings, root_build, app_build, variables):
    if not path.exists():
        raise SystemExit(f"ERROR: Required Gradle file missing: {path}")

# Register llama.cpp as a Gradle module.
content = settings.read_text()

if "include ':llama'" not in content:
    content += (
        "\ninclude ':llama'\n"
        f"project(':llama').projectDir = new File(rootDir, '{module_path}')\n"
    )

settings.write_text(content)

# Add Kotlin Gradle plugin to the root build.
content = root_build.read_text()

kotlin_classpath = (
    "classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.3.0'"
)

if kotlin_classpath not in content:
    match = re.search(r"classpath\s+['\"]com\.android\.tools\.build:gradle:[^'\"]+['\"]", content)

    if not match:
        raise SystemExit("ERROR: Could not locate Android Gradle plugin declaration.")

    content = (
        content[:match.end()]
        + "\n        "
        + kotlin_classpath
        + content[match.end():]
    )

root_build.write_text(content)

# Add llama dependency to the Android app.
content = app_build.read_text()

if "implementation project(':llama')" not in content:
    match = re.search(r"dependencies\s*\{", content)

    if not match:
        raise SystemExit("ERROR: App dependencies block not found.")

    insert_at = match.end()
    content = (
        content[:insert_at]
        + "\n    implementation project(':llama')\n"
        + content[insert_at:]
    )

app_build.write_text(content)

# llama.cpp Android library requires API 33 or newer.
content = variables.read_text()

match = re.search(r"minSdkVersion\s*=\s*\d+", content)

if not match:
    raise SystemExit("ERROR: minSdkVersion not found.")

content = (
    content[:match.start()]
    + "minSdkVersion = 33"
    + content[match.end():]
)

variables.write_text(content)

# Configure the official llama.cpp Android library.
module = android / module_path
module.mkdir(parents=True, exist_ok=True)

gradle_file = module / "build.gradle.kts"

gradle_file.write_text(r'''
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

    kotlin {
        jvmToolchain(17)
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.datastore:datastore-preferences:1.2.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
}
'''.strip() + "\n")

print("Gradle integration configured.")
PY

echo "======================================"
echo " llama.cpp Gradle integration prepared"
echo "======================================"
