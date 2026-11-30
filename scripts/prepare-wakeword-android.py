from pathlib import Path
import subprocess
import tarfile
import urllib.request

ASSETS = Path("android/app/src/main/assets")

MODEL_NAME = "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"
MODEL_DIR = ASSETS / MODEL_NAME

ARCHIVE = Path("/tmp/puchuuu-kws-model.tar.bz2")

MODEL_URL = (
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
    f"kws-models/{MODEL_NAME}.tar.bz2"
)

ASSETS.mkdir(parents=True, exist_ok=True)


def run(command):
    subprocess.run(command, check=True)


print("=== PUCHUUU WAKE WORD PREPARATION ===")

# 1. Download model
if not MODEL_DIR.exists():
    print("Downloading Sherpa-ONNX model...")

    urllib.request.urlretrieve(MODEL_URL, ARCHIVE)

    with tarfile.open(ARCHIVE, "r:bz2") as archive:
        archive.extractall(ASSETS, filter="data")

if not MODEL_DIR.exists():
    raise SystemExit("ERROR: Model directory was not created.")

# 2. Verify model files
required_files = [
    "encoder-epoch-12-avg-2-chunk-16-left-64.onnx",
    "decoder-epoch-12-avg-2-chunk-16-left-64.onnx",
    "joiner-epoch-12-avg-2-chunk-16-left-64.onnx",
    "tokens.txt",
    "bpe.model",
]

for filename in required_files:
    file_path = MODEL_DIR / filename

    if not file_path.exists() or file_path.stat().st_size == 0:
        raise SystemExit(f"ERROR: Missing model file: {filename}")

# 3. Verify Sherpa CLI
run(["sherpa-onnx-cli", "text2token", "--help"])

# 4. Generate custom keyword
raw_keywords = ASSETS / "keywords_raw.txt"
keywords_file = MODEL_DIR / "keywords.txt"

raw_keywords.write_text("puchuuu\n", encoding="utf-8")

print("Generating PUCHUUU keyword tokens...")

run([
    "sherpa-onnx-cli",
    "text2token",
    "--tokens",
    str(MODEL_DIR / "tokens.txt"),
    "--tokens-type",
    "bpe",
    "--bpe-model",
    str(MODEL_DIR / "bpe.model"),
    "--text",
    str(raw_keywords),
    str(keywords_file),
])

# 5. Verify output
if not keywords_file.exists():
    raise SystemExit("ERROR: keywords.txt was not generated.")

if not keywords_file.read_text(encoding="utf-8").strip():
    raise SystemExit("ERROR: Generated keyword file is empty.")

print("====================================")
print("PUCHUUU keyword preparation complete.")
print(f"Model: {MODEL_DIR}")
print(f"Keywords: {keywords_file}")
print("====================================")
