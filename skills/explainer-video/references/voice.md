# Voice: recording, timing, pauses

The voice is the clock. Every cut and caption is pinned to a spoken word.

## Where the voice comes from (`voice.method` in explainer.config.json)
- **recording:** the user records the script and gives a WAV (one take, or one file per line joined with about 0.4 s gaps).
- **tts:** whatever text-to-speech the user has connected in this session (for example an ElevenLabs connector) or names. Generate one line per beat, then join. Say the cost before a paid run.
- **local:** a voice model saved by the setup skill from the user's own consented recording (Chatterbox, MIT, runs locally).
  - Generate with `python kit/voice/vo.py script.txt --voice <voice dir> --out vo/voice`.
  - Each sentence gets four takes, scored on voice match and on words heard back; the best is kept. Output is mastered to −14 LUFS with captions.
  - Keep the watermark the model adds.
- **scratch:** macOS speech via `zsh kit/scratch-vo.sh`. Use it only to build and time the edit before the real voice exists, and never ship it.

Never clone or sample a voice from someone else's recording.

## Timing (`kit/cues.mjs`)
1. `kit/words.py` hears every word with faster-whisper, locally.
2. The heard words are aligned to the script with Needleman-Wunsch, so "47" matches "Forty-seven" and a misheard name still pairs.
3. Missed words are interpolated between their neighbours.
4. Each line's first word snaps to the real speech onset (`kit/onsets.py`). Whisper stretches word starts back over pauses, which would make shots start early.
5. Named cues come from `cues.config.json` (`"w_name": [line, "word", nth, "end"]`) and are written to `ae/cues.json`, with `L1s`/`L1e`… for every line and `END`.

Low "words" scores on brand names or non-English words are the transcriber, not the voice. A wrong cue shows up as a caption landing early or late on the review sheet.

## Giving a shot time to land
If a morph, a count or a payoff needs more room than the narrator left, lengthen the pause with the take's own room tone:
`python kit/pad-pause.py vo/voice_raw.wav vo/voice.wav 28.40:1.0`
- It copies the quietest 160 ms near that point, never the tail of a word.
- Keep the unpadded take beside the padded one.
- Rerun `cues.mjs` afterwards.

## Re-voicing one line
Make the new line as its own file. Time its words with `kit/words.py` and its onset and pauses from the audio level. Then splice it into a cut over copies of the shots it covers (see cutdowns.md). The master keeps its original line unless the user asks to change it too.
