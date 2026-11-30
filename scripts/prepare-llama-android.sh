#!/usr/bin/env bash

set -Eeuo pipefail

# Puchuuu - llama.cpp Android source preparation
# Pinned to a known upstream commit.

LLAMA_REPO="https://github.com/ggml-org/llama.cpp.git"
LLAMA_COMMIT="57577675aaefbc37119e7246f526843af2f44836"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
LLAMA_DIR="$ANDROID_DIR/llama.cpp"

echo "======================================"
echo " Puchuuu - llama.cpp preparation"
echo "======================================"

if ! command -v git >/dev/null 2>&1; then
    echo "ERROR: Git is not installed."
    exit 1
fi

if [ ! -d "$ANDROID_DIR" ]; then
    echo "ERROR: Android project not found."
    echo "Run npx cap add android first."
    exit 1
fi

if [ -d "$LLAMA_DIR/.git" ]; then
    CURRENT_COMMIT="$(git -C "$LLAMA_DIR" rev-parse HEAD)"

    if [ "$CURRENT_COMMIT" = "$LLAMA_COMMIT" ]; then
        echo "llama.cpp source already prepared."
        exit 0
    fi

    echo "ERROR: Existing llama.cpp checkout has a different commit."
    echo "Remove android/llama.cpp before running again."
    exit 1
fi

if [ -e "$LLAMA_DIR" ]; then
    echo "ERROR: Target directory already exists."
    exit 1
fi

mkdir -p "$LLAMA_DIR"

cd "$LLAMA_DIR"

git init
git remote add origin "$LLAMA_REPO"

echo "Downloading pinned llama.cpp source..."

git fetch --depth 1 origin "$LLAMA_COMMIT"
git checkout --detach FETCH_HEAD

ACTUAL_COMMIT="$(git rev-parse HEAD)"

if [ "$ACTUAL_COMMIT" != "$LLAMA_COMMIT" ]; then
    echo "ERROR: Commit verification failed."
    exit 1
fi

if [ ! -f "examples/llama.android/lib/build.gradle.kts" ]; then
    echo "ERROR: Official Android library not found."
    exit 1
fi

if [ ! -f "examples/llama.android/lib/src/main/cpp/CMakeLists.txt" ]; then
    echo "ERROR: Android CMake configuration not found."
    exit 1
fi

echo "======================================"
echo " llama.cpp source prepared successfully"
echo " Commit: $ACTUAL_COMMIT"
echo "======================================"
