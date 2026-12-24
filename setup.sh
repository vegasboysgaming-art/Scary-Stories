#!/bin/bash
# Installs the narration engine and voice model into ~/.scary (safe to re-run).
set -euo pipefail
D="$HOME/.scary"; mkdir -p "$D/models"
[ -x "$D/venv/bin/python" ] || python3 -m venv "$D/venv"
"$D/venv/bin/pip" install -q --disable-pip-version-check -r "$(dirname "$0")/requirements.txt"
B=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
get(){ [ -s "$D/models/$2" ] || { curl -sSL --fail --retry 3 -o "$D/models/$2.part" "$B/$1"; mv "$D/models/$2.part" "$D/models/$2"; }; }
get kokoro-v1.0.onnx model.onnx & a=$!; get voices-v1.0.bin voices.bin & b=$!; wait $a; wait $b
# expressive voice engine and the speech checker
mkdir -p "$D/chatterbox" "$D/whisper"
hf(){ [ -s "$3" ] || { curl -sSL --fail --retry 3 -o "$3.part" "https://huggingface.co/$1/resolve/main/$2"; mv "$3.part" "$3"; }; }
C=onnx-community/chatterbox-ONNX; hf $C tokenizer.json "$D/chatterbox/tokenizer.json"
for m in conditional_decoder embed_tokens language_model_q4 speech_encoder; do for x in onnx onnx_data; do hf $C onnx/$m.$x "$D/chatterbox/$m.$x"; done; done
for f in config.json model.bin tokenizer.json vocabulary.txt; do hf Systran/faster-whisper-base.en $f "$D/whisper/$f"; done
mkdir -p "$D/node"; [ -d "$D/node/node_modules/three" ] || (cd "$D/node" && npm init -y >/dev/null && npm i --silent three@0.170.0)
echo "ready: $D"
