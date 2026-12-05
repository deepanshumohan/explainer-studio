"""Snap word starts to the real speech onset: around long pauses whisper can stretch a word's start back over the pause.
   A start moves only when the audio holds 150 ms of quiet followed by speech inside [t0, t1 + 1.2 s].
   usage: python onsets.py <wav>  (reads [[t0, t1], ...] JSON on stdin, prints the refined t0 list)"""
import json, sys
import numpy as np, soundfile as sf
x, sr = sf.read(sys.argv[1], always_2d=True); m = x.mean(1); hop = int(0.01 * sr)
lv = np.array([20 * np.log10(np.sqrt((m[i:i + hop] ** 2).mean()) + 1e-9) for i in range(0, len(m) - hop, hop)])
SPEECH, QUIET = -22, 15
out = []
for t0, t1 in json.load(sys.stdin):
    a, b = int(t0 * 100), min(len(lv), int(t1 * 100) + 120)
    if lv[a:a + 8].max() > SPEECH and a > QUIET and lv[a - QUIET:a].max() < SPEECH: out.append(round(t0, 3)); continue  # already on speech after quiet
    hit = next((i for i in range(max(a, QUIET), b) if lv[i] > SPEECH and lv[i - QUIET:i].max() < SPEECH), None)
    out.append(round(hit / 100 - 0.03, 3) if hit is not None and hit > a + 10 else round(t0, 3))
print(json.dumps(out))
