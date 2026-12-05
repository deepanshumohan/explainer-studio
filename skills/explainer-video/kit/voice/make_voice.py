#!/usr/bin/env python3
"""Save a reusable voice for vo.py from clean recordings of ONE consenting speaker (Chatterbox, MIT, runs locally).

usage: python make_voice.py <voices dir>/<voice id> "<Display name>" <whole_take.wav> <clip1.wav> [clip2.wav clip3.wav]
  whole_take.wav  30-60 s of the speaker, close to the mic, quiet room, no music (used for the voice fingerprint and room tone)
  clipN.wav       2-3 clips of 10-14 s each, cut at sentence breaks (each one conditions the model; takes rotate across them)

Writes into <voice dir>: conds_N.pt, embed.npy (fingerprint that scores takes), tone.wav (room tone for pauses),
refs/ (copies of the source audio) and profile.json (settings vo.py reads).
Only build a voice from recordings of yourself, or of someone who has agreed in writing.
"""
import sys, os, json, shutil
import numpy as np, soundfile as sf, torch, librosa
from chatterbox.tts import ChatterboxTTS

d, display, take_path, refs = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
if not refs: sys.exit(__doc__)
os.makedirs(os.path.join(d, "refs"), exist_ok=True)
dev = "mps" if torch.backends.mps.is_available() else ("cuda" if torch.cuda.is_available() else "cpu")
_load = torch.load
torch.load = lambda *a, **k: _load(*a, **{**k, "map_location": torch.device(dev)})
model = ChatterboxTTS.from_pretrained(device=dev)

conds = []
for i, r in enumerate(refs, 1):
    shutil.copy(r, os.path.join(d, "refs", f"clip_{i}.wav"))
    model.prepare_conditionals(r, exaggeration=0.5)
    model.conds.save(os.path.join(d, f"conds_{i}.pt")); conds.append(f"conds_{i}.pt")

take, sr = sf.read(take_path)
if take.ndim > 1: take = take.mean(1)
shutil.copy(take_path, os.path.join(d, "refs", "whole_take.wav"))
e = np.asarray(model.ve.embeds_from_wavs([librosa.resample(take.astype(np.float32), orig_sr=sr, target_sr=16000)], sample_rate=16000)).reshape(-1)
np.save(os.path.join(d, "embed.npy"), e / np.linalg.norm(e))

# room tone: the quietest 0.6 s of the take
hop = int(sr * 0.005)
db = 20 * np.log10(np.sqrt(np.convolve(take ** 2, np.ones(hop) / hop, "same")[::hop]) + 1e-12)
win = int(0.6 / 0.005); k = int(np.argmin(np.convolve(db, np.ones(win) / win, "valid"))) * hop
sf.write(os.path.join(d, "tone.wav"), take[k:k + int(0.6 * sr)], sr)

json.dump({
    "name": display, "conds": conds, "cfg_weight": 0.45, "temperature": 0.8, "takes": 4,
    "pause_line": 0.35, "pause_sentence": 0.22, "pause_paragraph": 0.65, "loudness_lufs": -14,
    "master": "highpass=f=75,equalizer=f=250:t=q:w=1:g=-2,equalizer=f=3500:t=q:w=1.2:g=2.5,"
              "highshelf=f=8000:g=2,deesser=i=0.4,acompressor=threshold=-20dB:ratio=3:attack=5:release=80:makeup=2",
}, open(os.path.join(d, "profile.json"), "w"), indent=2)
print("saved voice", display, "->", d)
