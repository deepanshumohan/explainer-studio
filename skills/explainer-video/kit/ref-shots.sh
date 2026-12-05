#!/bin/zsh
# Break down a reference video you are allowed to study: every cut with its time and shot length, and a contact
# sheet of one frame per shot. Use it to measure pace (median shot length), where the cuts land, and the
# composition, captions and effects to borrow as grammar (never copy the footage or artwork itself).
# usage: kit/ref-shots.sh reference.mp4 out-folder [scene threshold 0.3]
# env: FFMPEG / FFPROBE (default ffmpeg / ffprobe)
set -e
IN=$1; OUT=$2; TH=${3:-0.3}; FF=${FFMPEG:-ffmpeg}; FP=${FFPROBE:-ffprobe}
mkdir -p "$OUT"
DUR=$("$FP" -v error -show_entries format=duration -of csv=p=0 "$IN")
"$FF" -hide_banner -i "$IN" -vf "select='gt(scene,$TH)',showinfo" -f null - 2>&1 | grep -o 'pts_time:[0-9.]*' | cut -d: -f2 > "$OUT/cuts.txt"
python3 - "$OUT/cuts.txt" "$DUR" > "$OUT/shots.tsv" <<'PY'
import sys, statistics
cuts = [0.0] + [float(l) for l in open(sys.argv[1]) if l.strip()] + [float(sys.argv[2])]
lens = [b - a for a, b in zip(cuts, cuts[1:]) if b - a > 0.04]
print("shot\tstart\tlength")
for i, (a, b) in enumerate(zip(cuts, cuts[1:])): print(f"{i + 1}\t{a:.2f}\t{b - a:.2f}")
print(f"# {len(lens)} shots, median {statistics.median(lens):.2f}s, mean {statistics.mean(lens):.2f}s, total {cuts[-1]:.1f}s", file=sys.stderr)
PY
"$FF" -loglevel error -y -i "$IN" -vf "select='eq(n\,0)+gt(scene,$TH)',scale=180:-1,tile=8x8" -vsync 0 -frames:v 1 "$OUT/shots.jpg"
"$FF" -loglevel error -y -i "$IN" -vf "fps=1,scale=180:-1,tile=10x8" -frames:v 1 "$OUT/1fps.jpg"
echo "$OUT/shots.tsv, shots.jpg (one frame per cut), 1fps.jpg"
