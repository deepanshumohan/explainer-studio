#!/usr/bin/env python3
"""Every spoken word in a voiceover with its start and end time, as JSON, heard locally by faster-whisper.
usage: python kit/words.py vo/voice.wav > ae/words.json          (pip install faster-whisper)
       WHISPER_MODEL=small.en for speed, large-v3 for accuracy (default medium.en)."""
import json, os, sys
from faster_whisper import WhisperModel

model = WhisperModel(os.environ.get("WHISPER_MODEL", "medium.en"), device="cpu", compute_type="int8")
segments, _ = model.transcribe(sys.argv[1], word_timestamps=True, vad_filter=False, beam_size=5)
out = [{"w": w.word.strip(), "t0": round(w.start, 3), "t1": round(w.end, 3)} for s in segments for w in s.words]
json.dump(out, sys.stdout)
