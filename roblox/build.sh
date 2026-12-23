#!/bin/bash
cd "$(dirname "$0")" && npx esbuild src/film.js --bundle --format=esm --log-level=warning --outfile=build/film.js
