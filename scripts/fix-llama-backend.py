#!/usr/bin/env python3

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

GRADLE_FILE = (
    ROOT
    / "android"
    / "llama.cpp"
    / "examples"
    / "llama.android"
    / "lib"
    / "build.gradle.kts"
)

if not GRADLE_FILE.exists():
    raise SystemExit(
        f"Native Gradle configuration not found: {GRADLE_FILE}"
    )

content = GRADLE_FILE.read_text()

changes = {
    'arguments += "-DGGML_BACKEND_DL=ON"':
        'arguments += "-DGGML_BACKEND_DL=OFF"',

    'arguments += "-DGGML_CPU_ALL_VARIANTS=ON"':
        'arguments += "-DGGML_CPU_ALL_VARIANTS=OFF"',
}

for old, new in changes.items():
    if new in content:
        print(f"Already configured: {new}")
    elif old in content:
        content = content.replace(old, new, 1)
        print(f"Updated: {new}")
    else:
        raise SystemExit(
            f"Expected configuration not found: {old}"
        )

GRADLE_FILE.write_text(content)

print("")
print("Puchuuu CPU backend configuration updated.")
print("Dynamic backend loading: OFF")
print("CPU backend variants: OFF")
