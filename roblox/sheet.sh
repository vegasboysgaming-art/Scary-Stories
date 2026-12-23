#!/bin/bash
# sheet.sh DIR OUT.jpg COLS WIDTH [glob]
cd "$1"; montage=$(ls ${5:-*.jpg}|wc -l); ffmpeg -v error -y -pattern_type glob -i "${5:-*.jpg}" -vf "scale=$4:-1,tile=$3x$(( (montage+$3-1)/$3 ))" -frames:v 1 "$2"
