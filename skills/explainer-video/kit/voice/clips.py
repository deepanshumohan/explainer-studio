#!/usr/bin/env python3
"""Cut 2-3 clean clips of 10-14 s from a longer recording, at its pauses, for make_voice.py.
usage: python clips.py whole_take.wav <out dir> [count 3]     prints the clip paths"""
import sys, os, numpy as np, soundfile as sf
x, sr = sf.read(sys.argv[1]); x = x.mean(1) if x.ndim > 1 else x
out, n = sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 3
os.makedirs(out, exist_ok=True); hop = int(0.02 * sr)
lv = np.array([20 * np.log10(np.sqrt((x[i:i + hop] ** 2).mean()) + 1e-9) for i in range(0, len(x) - hop, hop)])
quiet = lv < np.percentile(lv, 20) + 6
pauses = [i for i in range(5, len(quiet)) if quiet[i] and quiet[i - 1] and quiet[i - 2]]   # 60 ms+ of quiet
clips, start = [], (pauses[0] if pauses else 0)
for p in pauses:
    d = (p - start) * hop / sr
    if 10 <= d <= 14:
        clips.append((start, p)); start = next((q for q in pauses if q > p + 5), p)
        if len(clips) == n: break
if not clips: sys.exit("no 10-14 s stretch between pauses: record a longer, steadier take")
for i, (a, b) in enumerate(clips, 1):
    path = os.path.join(out, f"clip_{i}.wav"); sf.write(path, x[a * hop:b * hop], sr); print(path)
