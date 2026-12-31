#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# Original geometry only: a gold square follows a closed four-second orbit.
ffmpeg -y -f lavfi -i 'color=c=0x2c2a27:s=1000x400:r=24:d=4' \
  -f lavfi -i 'color=c=0xc5a36c:s=70x70:r=24:d=4' \
  -filter_complex "[0:v][1:v]overlay=x='465+260*cos(PI*t/2)':y='165+100*sin(PI*t/2)':shortest=1" \
  -an -c:v libvpx-vp9 -crf 34 -b:v 0 -pix_fmt yuv420p panel-loop.webm
ffmpeg -y -i panel-loop.webm -frames:v 1 -update 1 loop-poster.png
