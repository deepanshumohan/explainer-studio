#!/usr/bin/env python3
"""Lengthen pauses in a voiceover with the take's own room tone, so a shot gets time to land
(a morph, a count, the silence before a payoff). The fill is the quietest 160 ms inside each pause, looped with
short crossfades, never the tail of the word before it.
usage: python kit/pad-pause.py in.wav out.wav 28.40:1.0 45.13:0.5     (pause time in seconds : seconds to add)
Times are in the ORIGINAL file; afterwards rerun cues.mjs, since every later cue moves."""
import sys
import numpy as np, soundfile as sf

src, dst, *edits = sys.argv[1:]
x, sr = sf.read(src, always_2d=True)
edits = sorted((float(a), float(b)) for a, b in (e.split(":") for e in edits))
win, fade = int(0.16 * sr), int(0.02 * sr)
out, last = [], 0
for t, add in edits:
    at = int(t * sr)
    lo, hi = max(0, at - int(0.4 * sr)), min(len(x) - win, at + int(0.4 * sr))   # look for the quietest window near the point
    best = min(range(lo, hi, int(0.01 * sr)), key=lambda i: float((x[i:i + win] ** 2).mean()))
    tone = x[best:best + win]
    need = int(add * sr); fill = np.zeros((0, x.shape[1]))
    ramp = np.linspace(0, 1, fade)[:, None]
    while len(fill) < need:
        if len(fill) >= fade:
            fill[-fade:] = fill[-fade:] * (1 - ramp) + tone[:fade] * ramp
            fill = np.vstack([fill, tone[fade:]])
        else:
            fill = np.vstack([fill, tone])
    out += [x[last:at], fill[:need]]; last = at
    print(f"+{add:.2f}s at {t:.2f}s (tone from {best / sr:.2f}s, {10 * np.log10(float((tone ** 2).mean()) + 1e-12):.0f} dB)")
out.append(x[last:])
y = np.vstack(out); sf.write(dst, y, sr, subtype="PCM_24")
print(f"{len(x) / sr:.2f}s -> {len(y) / sr:.2f}s  {dst}")
