#!/bin/bash
# render.sh out.mp4   silent picture, split into short parts over 4 workers (finished parts are reused)
set -euo pipefail; cd "$(dirname "$0")"; export NODE_PATH=$(npm root -g); d=${PARTS:-$(mktemp -d)}; mkdir -p "$d"; N=1347; P=20
seq 0 $((P-1)) | xargs -P 4 -I{} bash -c 'i={}; o='"$d"'/$(printf %02d $i).mp4; [ -f $o ] || { node render.js timing.json $o.tmp.mp4 $(('$N'*i/'$P')) $(('$N'*(i+1)/'$P')) && mv $o.tmp.mp4 $o; }'
for f in "$d"/??.mp4; do echo "file '$f'"; done > "$d/l.txt"; ffmpeg -y -loglevel error -f concat -safe 0 -i "$d/l.txt" -c copy "$1"
