#!/usr/bin/env python3
"""Voice a script in a saved voice (make_voice.py) as a mastered WAV, plus captions and per-take scores.

usage: python vo.py <script.txt> --voice <voice dir> --out <folder>/<name> [-n takes] [--seed N]
Script: one thought per line; an optional tag sets the energy for that line:
  [calm] 0.35  [natural] 0.5 (default)  [warm] 0.55  [punchy] 0.7  [hype] 0.85  or a number like [0.6]
  A blank line gives a longer pause. Lines starting with # are ignored. Web addresses are read as "example dot com".
Each sentence gets N takes, scored on voice match (against the saved fingerprint) and words (transcribed back with
faster-whisper); the best is kept and re-rolled up to 3 more times if the words are still off.
Writes <name>.wav (48 kHz, mastered to -14 LUFS / -1 dBTP), <name>_raw.wav, <name>.srt and <name>_scores.txt.
Chatterbox adds an inaudible watermark that marks the audio as AI-generated: keep it.
env: FFMPEG (default: ffmpeg on PATH)
"""
import argparse, os, re, sys, json, shutil, subprocess, difflib
import numpy as np, soundfile as sf, torch, librosa

TAGS = {"calm": 0.35, "natural": 0.5, "warm": 0.55, "punchy": 0.7, "hype": 0.85}
ap = argparse.ArgumentParser(); ap.add_argument("script"); ap.add_argument("--voice", required=True); ap.add_argument("--out", required=True)
ap.add_argument("-n", "--takes", type=int); ap.add_argument("--seed", type=int, default=0)
a = ap.parse_args()
prof = json.load(open(os.path.join(a.voice, "profile.json"))); takes = a.takes or prof["takes"]
os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)

def spoken(s):
    return re.sub(r"\b([\w-]+(?:\.[\w-]+)+)\b", lambda m: m.group(1).replace(".", " dot ") if re.search(r"\.(com|in|co|io|ai|org|net|app|dev)\b", m.group(1)) else m.group(1), s)

units, para = [], False
for line in open(a.script).read().splitlines():
    line = line.strip()
    if not line: para = True; continue
    if line.startswith("#"): continue
    ex, m = 0.5, re.match(r"^\[([a-z]+|[0-9.]+)\]\s*", line, re.I)
    if m:
        t = m.group(1).lower(); ex = TAGS[t] if t in TAGS else float(t); line = line[m.end():]
    if para and units: units[-1][2] = prof["pause_paragraph"]
    para = False
    sents = [s for s in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])", line) if s.strip()]
    merged = []   # sentences under 5 words come out thin alone: voice them with a neighbour
    for s in sents:
        if merged and len(merged[-1].split()) < 5: merged[-1] += " " + s
        else: merged.append(s)
    if len(merged) > 1 and len(merged[-1].split()) < 5: last = merged.pop(); merged[-1] += " " + last
    for i, s in enumerate(merged): units.append([s, ex, prof["pause_sentence"] if i < len(merged) - 1 else prof["pause_line"]])
if not units: sys.exit("empty script")
units[-1][2] = 0.0

from chatterbox.tts import ChatterboxTTS, Conditionals
from faster_whisper import WhisperModel
dev = "mps" if torch.backends.mps.is_available() else ("cuda" if torch.cuda.is_available() else "cpu")
_load = torch.load
torch.load = lambda *x, **k: _load(*x, **{**k, "map_location": torch.device(dev)})
model = ChatterboxTTS.from_pretrained(device=dev); sr = model.sr
asr = WhisperModel("base.en", device="cpu", compute_type="int8")
conds = [Conditionals.load(os.path.join(a.voice, c), map_location=dev).to(dev) for c in prof["conds"]]
me = np.load(os.path.join(a.voice, "embed.npy"))
tone, tsr = sf.read(os.path.join(a.voice, "tone.wav"))
if tsr != sr: tone = librosa.resample(tone, orig_sr=tsr, target_sr=sr)

def words(s): return [w for w in re.sub(r"[^a-z0-9 ]", " ", s.lower()).split() if w != "dot"]
def sim(y):
    e = np.asarray(model.ve.embeds_from_wavs([librosa.resample(y, orig_sr=sr, target_sr=16000)], sample_rate=16000)).reshape(-1)
    return float(me @ (e / np.linalg.norm(e)))

tmp, rows, chosen = a.out + "_take.wav", [], []
for ui, (text, ex, pause) in enumerate(units, 1):
    say, best, t = spoken(text), None, 0
    while t < takes or (best[2] < 0.8 and t < takes + 3):
        torch.manual_seed(a.seed + 1000 * ui + t); model.conds = conds[t % len(conds)]
        y = model.generate(say, exaggeration=ex, cfg_weight=prof["cfg_weight"], temperature=prof["temperature"]).squeeze(0).cpu().numpy()
        sf.write(tmp, y, sr)
        heard = " ".join(s.text for s in asr.transcribe(tmp, beam_size=5, condition_on_previous_text=False)[0]).strip()
        acc = difflib.SequenceMatcher(None, words(say), words(heard)).ratio(); v = sim(y)
        rows.append(f"{ui:>2}.{t + 1} voice {v:.3f} words {acc:.2f} | {heard}"); print(rows[-1], flush=True)
        if best is None or v + 0.6 * acc > best[0]: best = (v + 0.6 * acc, y, acc)
        t += 1
    chosen.append((text, best[1], pause))
os.remove(tmp)

parts, cues, pos = [], [], 0.0
for text, y, pause in chosen:   # stitch with room-tone pauses and 10 ms edge fades
    f = int(0.01 * sr); y = y.copy(); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    cues.append((pos, pos + len(y) / sr, text)); pos += len(y) / sr
    gap = np.resize(tone, int(pause * sr)) if pause else np.zeros(0); parts += [y, gap]; pos += len(gap) / sr
sf.write(a.out + "_raw.wav", np.concatenate(parts), sr)
def ts(t):
    h, r = divmod(t, 3600); m, s = divmod(r, 60); return f"{int(h):02}:{int(m):02}:{int(s):02},{int(round((s % 1) * 1000)):03}"
with open(a.out + ".srt", "w") as fh:
    for i, (s, e, text) in enumerate(cues, 1): fh.write(f"{i}\n{ts(s)} --> {ts(e)}\n{text}\n\n")
open(a.out + "_scores.txt", "w").write("\n".join(rows) + "\n")
FF = os.environ.get("FFMPEG") or shutil.which("ffmpeg")
if FF:
    chain = f"aresample=48000,{prof['master']},loudnorm=I={prof['loudness_lufs']}:TP=-1:LRA=7"
    subprocess.run([FF, "-nostdin", "-v", "error", "-y", "-i", a.out + "_raw.wav", "-af", chain, "-ar", "48000", a.out + ".wav"], check=True)
else:
    shutil.copy(a.out + "_raw.wav", a.out + ".wav"); print("warning: no ffmpeg, saved unmastered")
print(f"\n{prof['name']}: {a.out}.wav  ({pos:.1f}s, {len(units)} sentences)  captions: {a.out}.srt")
