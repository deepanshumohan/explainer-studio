#!/bin/zsh
# Check a render: length, loudness (integrated LUFS and peak) and a contact sheet at 2 fps to look at.
# Target for social video: -14 LUFS integrated, peak at or under -1 dB. If it's off, change the audio levels in AE
# (every audio layer of the main comp by the same dB) and re-render, or for a quick share file:
#   ffmpeg -i in.mp4 -c:v copy -af volume=-2.6dB -c:a aac -b:a 256k out.mp4
# usage: kit/review.sh render/master.mp4        env: FFMPEG / FFPROBE
set -e
IN=$1; FF=${FFMPEG:-ffmpeg}; FP=${FFPROBE:-ffprobe}; SHEET=${IN%.*}-sheet.jpg
DUR=$("$FP" -v error -show_entries format=duration -of csv=p=0 "$IN"); ROWS=$(( ${DUR%.*} / 5 + 1 ))
echo "length  $DUR s"
"$FF" -hide_banner -i "$IN" -af ebur128=peak=true -f null - 2>&1 | grep -E "^ *(I|LRA|Peak):" | tail -3
"$FF" -loglevel error -y -i "$IN" -vf "fps=2,scale=150:-1,tile=10x$ROWS" -frames:v 1 "$SHEET"
echo "sheet   $SHEET"
