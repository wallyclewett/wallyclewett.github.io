#!/bin/bash
# Join the three pieces, lay the sound under them, and save the finished film. join.sh <out.mp4>
cd "$(dirname "$0")/../cut" || exit 1
printf "file '%s'\n" part-a.mp4 part-b.mp4 part-c.mp4 > parts.txt
ffmpeg -v error -y -f concat -safe 0 -i parts.txt -i ../sound/stems/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ar 48000 -video_track_timescale 15360 -movflags +faststart -metadata title="Wally Weather" "$1" && ls -l "$1" | awk '{print $5,$9}'
