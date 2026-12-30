#!/bin/bash
# sheet.sh out.jpg t1,t2,...  quick contact sheet, two renders side by side
cd "$(dirname "$0")"; export NODE_PATH=$(npm root -g); d=$(mktemp -d); IFS=, read -ra T <<<"$2"; n=${#T[@]}
for k in 0 1 2; do l=""; for((i=k;i<n;i+=3));do l+="${T[i]},";done; [ -n "$l" ] && node render.js timing.json $d/ --stills ${l%,} & done; wait
a=();for t in ${T[@]};do a+=(-i $d/$t.jpg);done; w=""; for((i=0;i<n;i++));do w+="[$i]scale=400:-1[v$i];";done; for((i=0;i<n;i++));do w+="[v$i]";done
c=${3:-5}; lay=""; for((i=0;i<n;i++));do lay+="$((i%c*400))_$((i/c*711))|";done; ffmpeg -y -loglevel error "${a[@]}" -filter_complex "${w}xstack=inputs=$n:layout=${lay%|}:fill=black" -q:v 4 $1; rm -r $d
