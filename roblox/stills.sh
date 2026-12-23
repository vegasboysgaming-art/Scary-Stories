#!/bin/bash
# stills.sh DIR shots|t1 t2 ...   four renderers side by side
cd "$(dirname "$0")"; ./build.sh || exit 1; rm -rf "build/$1"; for k in 0 1 2 3; do SHARD=$k/4 node render.mjs still "build/$1" "${@:2}" & done | grep -v " ms$"; wait
