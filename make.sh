#!/bin/bash
# ./make.sh 003-some-name   renders stories/003-some-name.json to videos/003-some-name.mp4
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p videos
"$HOME/.scary/venv/bin/python" make_video.py "stories/$1.json" "videos/$1.mp4" --models "$HOME/.scary/models"
