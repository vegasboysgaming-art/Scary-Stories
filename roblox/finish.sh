#!/bin/bash
# Joins picture and sound -> ../videos/in-this-town-ep1.mp4 (1080x1920, loudness set for Shorts/TikTok)
cd "$(dirname "$0")"; set -e
M=$(ffmpeg -hide_banner -i build/sound.wav -af loudnorm=I=-15:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p'); g(){ echo "$M" | grep "\"$1\"" | sed 's/.*: "\(.*\)".*/\1/'; }
ffmpeg -v error -y -i build/picture.mp4 -i build/sound.wav -map 0:v -map 1:a -c:v libx264 -preset ${P:-medium} -crf 19 -maxrate 14M -bufsize 28M -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -af "loudnorm=I=-15:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset)" -ar 48000 -c:a aac -b:a 256k -movflags +faststart ../videos/in-this-town-ep1.mp4
