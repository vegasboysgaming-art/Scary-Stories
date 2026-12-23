#!/bin/bash
# Installs the narration engine and voice model into ~/.scary (safe to re-run).
set -euo pipefail
D="$HOME/.scary"; mkdir -p "$D/models"
[ -x "$D/venv/bin/python" ] || python3 -m venv "$D/venv"
"$D/venv/bin/pip" install -q --disable-pip-version-check -r "$(dirname "$0")/requirements.txt"
B=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
get(){ [ -s "$D/models/$2" ] || { curl -sSL --fail --retry 3 -o "$D/models/$2.part" "$B/$1"; mv "$D/models/$2.part" "$D/models/$2"; }; }
get kokoro-v1.0.onnx model.onnx & a=$!; get voices-v1.0.bin voices.bin & b=$!; wait $a; wait $b
echo "ready: $D"
