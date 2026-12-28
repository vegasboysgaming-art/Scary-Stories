#!/bin/bash
# Installs the roast narrator (Qwen3-TTS, Apache 2.0). Run ../setup.sh first. Safe to re-run.
set -euo pipefail
D="$HOME/.scary"; [ -x "$D/qvenv/bin/python" ] || python3 -m venv "$D/qvenv"
"$D/qvenv/bin/pip" install -q --disable-pip-version-check qwen-tts==0.1.1 faster-whisper librosa soundfile
R=Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice; O="$D/qwen-voice"; mkdir -p "$O"
curl -sSf "https://huggingface.co/api/models/$R" | python3 -c "import json,sys;[print(x['rfilename']) for x in json.load(sys.stdin)['siblings']]" | grep -v gitattr | while read -r f; do
 [ -s "$O/$f" ] || { mkdir -p "$(dirname "$O/$f")"; curl -sSL --fail --retry 3 -o "$O/$f.part" "https://huggingface.co/$R/resolve/main/$f"; mv "$O/$f.part" "$O/$f"; }; done
echo "ready: $O"
