#!/bin/zsh
# A scratch voiceover from the script with macOS's own speech, so the whole edit can be timed and built before the
# real voice exists. Never ship it. Lines are joined with a pause; [tags] are dropped.
# usage: kit/scratch-vo.sh script/script.txt vo/voice.wav [voice name, e.g. Samantha] [words per minute]
# env: FFMPEG (default ffmpeg)
set -e
SCRIPT=$1; OUT=$2; VOICE=${3:-Samantha}; RATE=${4:-165}; FF=${FFMPEG:-ffmpeg}
TMP=$(mktemp -d)
sed -E 's/^\[[^]]*\][[:space:]]*//' "$SCRIPT" | grep -v '^#' | grep -v '^[[:space:]]*$' | awk '{print $0 " [[slnc 450]]"}' > "$TMP/text.txt"
say -v "$VOICE" -r "$RATE" -f "$TMP/text.txt" -o "$TMP/vo.aiff"
mkdir -p "$(dirname "$OUT")"
"$FF" -loglevel error -y -i "$TMP/vo.aiff" -af "adelay=600|600,apad=pad_dur=0.5,loudnorm=I=-16:TP=-1.5" -ar 48000 -ac 1 -c:a pcm_s24le "$OUT"
rm -rf "$TMP"; echo "scratch VO: $OUT"
