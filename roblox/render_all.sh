#!/bin/bash
# Renders the picture in 20 resumable chunks, four at a time -> build/picture.mp4
cd "$(dirname "$0")"; ./build.sh || exit 1; mkdir -p build/seg
N=$(node -p "Math.round(JSON.parse(require('fs').readFileSync('build/timeline.json')).duration*30)"); C=20
export N C; seq 0 $((C-1)) | xargs -P4 -I{} bash -c 'i={}; f=build/seg/$(printf %02d $i).mp4; [ -s $f ] || node render.mjs seg $f $((N*i/C)) $((N*(i+1)/C)) > build/seg/$i.log 2>&1'
[ $(ls build/seg/[0-9][0-9].mp4 | wc -l) = $C ] || { echo missing chunks; exit 1; }
for f in build/seg/[0-9][0-9].mp4; do echo "file '$PWD/$f'"; done > build/seg/list.txt
ffmpeg -v error -y -f concat -safe 0 -i build/seg/list.txt -c copy build/picture.mp4 && echo picture ready $N frames
