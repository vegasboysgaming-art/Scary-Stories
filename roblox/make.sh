#!/bin/bash
# ./make.sh ep1   full rebuild: voices, sound, picture, final file (about an hour)
set -e; cd "$(dirname "$0")"; PY="$HOME/.scary/venv/bin/python"; [ -d node_modules ] || npm ci
$PY voices.py "$1"; $PY laughs.py; $PY sound.py; $PY check_sound.py; rm -rf build/seg; ./render_all.sh; ./finish.sh
