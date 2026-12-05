---
name: explainer-video
description: Make a short explainer video from a topic, end to end, in the user's own After Effects and brand. It runs the brief with sourced facts, the script, written and visual storyboards, image prompts, the voiceover, cue timing from the voice, a native After Effects build, a ~60 s master mixed to −14 LUFS, and two cuts under 30 s, then review and delivery, with the user approving the script and storyboard. Use when the user asks for an explainer, reel, short or video about a topic, product, feature or tool; for the next episode of their explainer series; or for a shorter, alternative or re-voiced cut of one already made.
---

# Explainer video

The user gives a **topic** (and optionally a product URL and a reference video). They get an editable After Effects project and finished MP4s:
- a ~60 s master;
- a quick product cut under 30 s;
- a story cut under 30 s.

Everything runs on their machine with their brand, voice and image tool. The user approves; Claude does the work.

## Before anything
1. Find the workspace. Read `${CLAUDE_PLUGIN_DATA}/workspace.json` (`{ "workspace": "<path>" }`), then `<workspace>/explainer.config.json` and `<workspace>/brand.json`. If any is missing, run the **explainer-setup** skill first; it takes a few minutes and is needed only once.
2. Tools live in `${CLAUDE_SKILL_DIR}/kit`. Call this KIT; it is the same as `${CLAUDE_PLUGIN_ROOT}/skills/explainer-video/kit`. Use the python, ffmpeg and ffprobe paths from the config (pass them as `PYTHON`, `FFMPEG` and `FFPROBE`), and pass the config's `ae.app` to `run-ae.sh` as `AE_APP`. Never ask the user to run a script; run it yourself and show the result.
3. The episode folder is `<workspace>/episodes/<NN>-<slug>/`, with `script/ assets/ assets/gen/ assets/sfx/ vo/ ae/ render/`. Keep a `LOG.md` in it: decisions, approvals, numbers.

## The steps
Check-ins are marked ✋. Ask with AskUserQuestion, recommended option first, so the user can answer in one click. Don't move past a ✋ without an answer.

1. **Brief** (`script/brief.md`):
   - Read the product's own page and docs; search the web for every fact about the topic.
   - List the facts we may say, each with its source link.
   - List the never-say items (brand.json `writing.neverSay` plus anything risky).
   - List the product's real assets from `<workspace>/references/product/` (screenshots, recordings, a character, sounds), and ask for any a shot will need.
   - Read `<workspace>/references/style/NOTES.md` for the house pace and look.
   - If the user gives a new reference video, put it in `references/style/` and break it down with `zsh KIT/ref-shots.sh <video> references/style/<name>` (cuts, median shot length, contact sheets). Add what to borrow as grammar (pace, composition, transitions) to NOTES.md. Never borrow the footage or art itself.
2. **Script** (`script/script.txt`):
   - Follow the arc and line rules in [references/story.md](references/story.md): one line per beat with an energy tag, about 2.5 words a second, a cold-open hook.
   - Run the humanizer skill on it if it's installed (config `humanizer`); otherwise use the plain-writing checklist in story.md. Keep every fact, number and name.
   - ✋ Show the script with the hook/re-hook table. Options: approve / change lines / different angle.
3. **Storyboard:**
   - Write `script/storyboard.md`: one shot per line, colour worlds, keyword, match cuts, sound (story.md).
   - Then make the visual board: `storyboard.json` (see `references/example-storyboard.json`) → `node KIT/board.mjs <episode>`. This writes storyboard.html, and storyboard.png when Playwright is available; otherwise screenshot the HTML in the browser pane.
   - If an image tool is connected, put a generated sketch in key panels (`"image"`).
   - ✋ Show the board. The user gives thumbs up or down per panel number; redraw what's down and ask again.
4. **Images** (`script/image-prompts.md`):
   - Only for what can't be drawn in AE or captured from the product ([references/look.md](references/look.md)): objects only, no faces, nothing copying someone else's art.
   - If the config's `images.method` is a connected tool, generate them into `assets/gen/`.
   - Otherwise give the user the prompts with exact file names and sizes, and carry on: the build uses labelled stand-ins and picks up the real images on the next build.
5. **Voiceover** ([references/voice.md](references/voice.md)), using the config's `voice.method`:
   - **recording:** ask the user for the WAV.
   - **tts:** generate it with their connected tool, saying the cost first if it's paid.
   - **local:** their saved voice model. Run `python KIT/voice/vo.py script/script.txt --voice <config voice.voiceDir> --out vo/voice` in the background (about 13 s of compute per sentence). Check `vo/voice_scores.txt`: voice ≥ 0.85 is good, and low word scores on names or non-English words are the transcriber. Re-run a bad line with `--seed`.
   - If no voice is set up yet and the user wants one, run the voice step of **explainer-setup**.
   - **scratch:** `zsh KIT/scratch-vo.sh` to build ahead.
   - Save it as `vo/voice.wav`. Pad pauses where a shot needs time (`KIT/pad-pause.py`).
6. **Cue timing:** write `cues.config.json` (a named cue for every word a cut or caption lands on), then `node KIT/cues.mjs <episode>` → `ae/cues.json`. Check that "words heard" is close to the script's count and look at any "guessed" words.
7. **After Effects build** ([references/after-effects.md](references/after-effects.md)):
   - Write `ae/build.jsx` from the approved board, one `K.shot` per panel, starting from [references/example-build.jsx](references/example-build.jsx) and `KIT/ae-lib.jsx`.
   - Build in the background: `zsh KIT/run-ae.sh 'if (app.project && app.project.dirty && !app.project.file) return "UNSAVED"; if (app.project && app.project.file) app.project.save(); app.newProject(); var EP="<episode>", KIT="<kit>"; $.evalFile(EP + "/ae/build.jsx"); var r = build(EP, KIT); app.project.save(new File(EP + "/ae/<slug>.aep")); return r;'`.
   - Never call `app.project.save()` on an untitled project: it opens a Save As dialog that blocks the script until someone clicks it.
   - With the After Effects MCP connected (config `ae.mcp`), use its `see-frame` and `contact-sheet` tools to look at shots while fixing them, and `check-bridge` if it stops answering. Run long builds through `run-ae.sh`, because the MCP's panel pauses when AE is in the background.
   - If it returns `UNSAVED`, the user has an untitled project with unsaved work open: ask them to save or close it. Never discard it yourself.
8. **Master and cuts:**
   - Render the master with aerender. Run `zsh KIT/review.sh` and mix to −14 LUFS / ≤ −1 dB peak.
   - Make the two cuts under 30 s with `KIT/cutdown.jsx` ([references/cutdowns.md](references/cutdowns.md)): the quick product cut and the story cut. Render and review each.
9. **Review and deliver:**
   - Look at each contact sheet, and at stills on both sides of every cut.
   - Fix what's wrong (faint captions, a cue landing early, an orphaned tag) and re-render.
   - Send the MP4s. Report:
     - each file's length, LUFS and peak;
     - what the review caught and fixed;
     - the weakest shot;
     - what isn't verified: you can't listen to the audio, and you haven't watched the match cuts at full speed.
   - Write `ae/README.md` in the episode: comps, how to swap images, how to rebuild.
   - Ask what to change: story, look, pacing, sound.

## Later requests
- **"Make it shorter" / "another version":** use a new cutdown (cutdowns.md); never rebuild the master for it.
- **"Change what X means" / "say it differently":** re-voice that line only and splice it in (voice.md). Ask whether the master should change too.
- **Swap a generated image:** save it to `assets/gen/` and rebuild, or use File → Replace Footage in AE.

## Always
- **Brand rules come from brand.json:** palette, fonts, caption sizes, the accent limit per frame, never-say words and the end line. They beat any default here.
- **Claims:**
  - Every on-screen and spoken fact has a source in the brief.
  - No invented statistics.
  - No exclamation marks unless the brand's voice uses them.
- **People:** no faked photos of real people. Never clone a voice without its owner's consent.
- **Deleting and publishing:** ask before deleting anything (AE disk cache, old renders), and before publishing or posting anything.
