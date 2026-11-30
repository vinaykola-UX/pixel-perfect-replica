from pathlib import Path
import subprocess
import tarfile
import urllib.request

ROOT = Path("android/app/src/main/assets")
MODEL_NAME = "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"
MODEL_DIR = ROOT / MODEL_NAME

ROOT.mkdir(parents=True, exist_ok=True)

ARCHIVE = Path("/tmp/puchuuu-kws-model.tar.bz2")
URL = (
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
    "kws-models/"
    f"{MODEL_NAME}.tar.bz2"
)

print("Downloading Sherpa-ONNX English wake-word model...")

if not MODEL_DIR.exists():
    urllib.request.urlretrieve(URL, ARCHIVE)

    with tarfile.open(ARCHIVE, "r:bz2") as archive:
        archive.extractall(ROOT, filter="data")

if not MODEL_DIR.exists():
    raise SystemExit("ERROR: Wake-word model directory was not created.")

required = [
    "encoder-epoch-12-avg-2-chunk-16-left-64.onnx",
    "decoder-epoch-12-avg-2-chunk-16-left-64.onnx",
    "joiner-epoch-12-avg-2-chunk-16-left-64.onnx",
    "tokens.txt",
    "bpe.model",
]

for filename in required:
    if not (MODEL_DIR / filename).exists():
        raise SystemExit(f"ERROR: Missing model file: {filename}")

print("Installing Sherpa-ONNX keyword tools...")

subprocess.run(
    ["python3", "-m", "pip", "install", "sherpa-onnx==1.13.5"],
    check=True,
)

raw_keywords = ROOT / "keywords_raw.txt"
keywords_file = MODEL_DIR / "keywords.txt"

raw_keywords.write_text("PUCHUUU\n", encoding="utf-8")

print("Generating custom PUCHUUU keyword tokens...")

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
        str(raw_keywords),
        str(keywords_file),
    ],
    check=True,
)

if not keywords_file.exists() or not keywords_file.read_text().strip():
    raise SystemExit("ERROR: PUCHUUU keyword generation failed.")

print("Sherpa-ONNX model and PUCHUUU keyword configured successfully.")
