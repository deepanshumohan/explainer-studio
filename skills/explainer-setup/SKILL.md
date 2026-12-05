---
name: explainer-setup
description: Guided one-time setup for Explainer Studio, connecting the explainer-video skill to the user's own machine and brand. It makes a workspace with a references folder (brand, product, style, voice), finds After Effects and installs the After Effects MCP, and checks ffmpeg, Python and Node. It builds brand.json from the user's brand material, offers the humanizer skill, and sets up the voice (recording, their TTS, or a local voice model from their own consented recording) and images. Use the first time someone makes an explainer, when explainer-video finds no workspace, or when the user wants to change brand, voice, image tool or After Effects version.
---

# Explainer setup

Goal: a guided setup, about 10–20 minutes depending on choices. After it, `explainer-video` can run on this machine without the user touching a script.
- Do every check and install yourself, saying each command and getting a yes before installing anything.
- Ask the user only for what you can't find or decide, with AskUserQuestion, recommended option first.
- Steps can be skipped and come back to later ("set up my voice").

KIT = `${CLAUDE_PLUGIN_ROOT}/skills/explainer-video/kit`. Tell the user what each step is for in one line before doing it.

## 1. Workspace and the references folder
Ask where explainers should live (default `~/Explainers`). Create:
```
<workspace>/
  references/
    brand/     logo, brand guide, fonts, past posts you like  -> becomes brand.json
    product/   screenshots and screen recordings of the product -> shown in polaroids, never redrawn
    style/     reels or ads whose pace and look you want        -> broken down into style notes
    voice/     a clean recording of the narrator (only for a local voice model)
    sounds/    sound effects or music you own the rights to
  episodes/
  voices/
```
Put a one-line `README.txt` in each references folder saying what goes there. Write `${CLAUDE_PLUGIN_DATA}/workspace.json` as `{ "workspace": "<absolute path>" }` so later sessions find it.

Ask the user to drop in what they have now; more can be added any time. Then:
- **For each file in `style/`:** run `zsh KIT/ref-shots.sh <video> references/style/<name>` (cuts, median shot length, contact sheets). Look at the sheets and write `references/style/NOTES.md`: pace, how captions sit, colour use, transitions, effects. Borrow grammar only; never the footage or art.
- **`product/`:** list what's there; the episode skill asks for more when a shot needs it.

## 2. After Effects and the After Effects MCP
1. **Find After Effects.**
   - macOS: `ls -d /Applications/Adobe\ After\ Effects\ 20*`.
   - Windows: `C:\Program Files\Adobe\Adobe After Effects 20*`.
   - If it's missing, stop: the build is native After Effects.
   - Record the app name and the `aerender` path.
2. **Scripting setting.** Have the user turn on Settings (Preferences on Windows) → Scripting & Expressions → "Allow Scripts to Write Files and Access Network", then restart AE.
3. **Install the After Effects MCP.** It's recommended: it lets Claude see frames, read comps and run scripts inside AE. Source: [a-y-ibrahim/after-effects-mcp](https://github.com/a-y-ibrahim/after-effects-mcp), MIT, needs Node 18+.
   ```bash
   git clone https://github.com/a-y-ibrahim/after-effects-mcp ~/mcp-servers/after-effects-mcp
   cd ~/mcp-servers/after-effects-mcp && npm install && npm run install-bridge
   claude mcp add AfterEffectsMCP node ~/mcp-servers/after-effects-mcp/build/index.js
   ```
   - **If `install-bridge` can't find the AE version** (it lists versions up to the year it was released), copy `build/scripts/mcp-bridge-auto.jsx` by hand into the version's ScriptUI Panels folder:
     - macOS: `~/Library/Preferences/Adobe/After Effects/<version>/Scripts/ScriptUI Panels/`; the app folder in /Applications is root-owned.
     - Windows: the `Scripts\ScriptUI Panels` folder under AE's install.
   - **Without the `claude` command** (the desktop app), add the server to `mcpServers` in `~/.claude.json` instead.
   - **In AE:** Window → `mcp-bridge-auto.jsx`, tick "Auto-run commands", and keep the panel open. You can open it for the user with `zsh KIT/run-ae.sh 'app.executeCommand(app.findMenuCommandId("mcp-bridge-auto.jsx")); return "ok";'`.
   - The panel only checks for commands while AE is the front app. If `check-bridge` times out with the panel open, ask the user to click into AE once and try again; builds never depend on it.
   - **Restart Claude Code** so the MCP's tools load. Then ask it to "check the After Effects bridge"; it should report `versionMatch: true`.
4. **The fallback that always works:** `zsh KIT/run-ae.sh 'return app.version;'` runs scripts through AppleScript with no panel. The bridge panel stops responding when AE isn't the front app, so long builds use this runner. macOS asks once for permission to control After Effects; tell the user to click OK. On Windows the equivalent is `AfterFX.exe -r <script.jsx>`.
5. **Fonts.** `zsh KIT/run-ae.sh '$.evalFile("KIT/fonts.jsx"); return listFonts("<family>");'` gives the brand fonts' PostScript names as AE sees them. Install any that are missing before the first build.

## 3. Tools
Check each; install only with a yes:

| need | check | install |
|---|---|---|
| ffmpeg + ffprobe | `ffmpeg -version` (test it: some PATHs hold a broken wrapper) | `brew install ffmpeg` |
| Python 3.9+ with faster-whisper, numpy, soundfile | `python3 -c "import faster_whisper, numpy, soundfile"` | `python3 -m venv <workspace>/.venv && <workspace>/.venv/bin/pip install faster-whisper numpy soundfile` |
| Node 18+ | `node -v` | nodejs.org or `brew install node` |
| Playwright (optional, storyboard PNG) | `node -e "require('playwright')"` | `npm i -g playwright && npx playwright install chromium` (otherwise the board is an HTML page) |

## 4. Brand (`<workspace>/brand.json`)
Start from `KIT/brand.example.json`. Read `references/brand/` and the user's website.
- **Propose:**
  - the palette mapped to roles (ink, paper, primary, secondary, warm, bright, accent, shadow, sepia);
  - the fonts as PostScript names, and caption sizes;
  - the accent limit per frame;
  - the URL, tagline and its accent word;
  - never-say words (banned claims, competitor names, words the brand avoids);
  - the voice's tone.
- Show a swatch line plus the JSON. Ask: approve / change colours / change fonts / change words.
- Never put keys, passwords or private data in brand.json.

## 5. Writing: the humanizer skill
The script step runs a plain-writing pass. It's stronger with the open-source humanizer skill ([blader/humanizer](https://github.com/blader/humanizer), MIT). Offer to install it:
```
/plugin marketplace add blader/humanizer
/plugin install humanizer@humanizer
```
If the user declines, the episode skill uses its own checklist (story.md).

## 6. Voice
Ask how voiceovers will be made, and set config `voice.method`:
- **I'll record it:** they record each script into `episodes/<ep>/vo/`. Give them recording tips: phone or mic 15 cm away, a quiet soft room, one take per line, a breath between lines.
- **TTS I already use:** a connector in this session or a service they name. Ask which voice and how it's billed; say the cost before each paid run.
- **A local voice model** (free, runs on their machine; Chatterbox by Resemble AI, MIT):
  1. **Consent first:** only the user's own voice, or someone who has agreed in writing. Never a voice taken from other recordings.
  2. **Install:** `<workspace>/.venv/bin/pip install chatterbox-tts faster-whisper librosa soundfile`. A few GB of model weights download on first use. It runs on Apple Silicon (MPS), NVIDIA (CUDA) or CPU (slow).
  3. **Record:** 30–60 s of natural talking into `references/voice/take.wav`, close to the mic, quiet room, no music.
  4. **Cut clips:** `python KIT/voice/clips.py references/voice/take.wav references/voice/clips` (two or three clips of 10–14 s at pauses).
  5. **Build the voice:** `python KIT/voice/make_voice.py <workspace>/voices/<id> "<Name>" references/voice/take.wav references/voice/clips/clip_*.wav`.
  6. **Test it:** voice one line with `python KIT/voice/vo.py <line.txt> --voice <workspace>/voices/<id> --out <workspace>/voices/<id>/test`. Play it to the user and show the scores (voice ≥ 0.85 is good).
  7. **Watermark:** the model adds an inaudible watermark that marks the audio as AI-generated. Keep it.
- **Scratch only for now:** macOS speech for timing, replaced before publishing.

## 7. Images
Ask how generated images are made:
- **A tool connected in this session:** use it directly.
- **Prompts:** they paste them into their own generator (Codex, ChatGPT, Midjourney…) and save the results into `assets/gen/`.

## 8. Write the config and prove it
Write `<workspace>/explainer.config.json`:
```json
{ "ae": { "app": "Adobe After Effects 20xx", "aerender": "<path>", "mcp": true },
  "tools": { "python": "<path>", "ffmpeg": "<path>", "ffprobe": "<path>", "node": "<path>", "playwright": false },
  "voice": { "method": "recording | tts | local | scratch", "voiceDir": "<workspace>/voices/<id>", "notes": "" },
  "images": { "method": "connected | prompts", "tool": "" },
  "humanizer": true }
```
Then prove the chain with a 3-second test:
```
zsh KIT/run-ae.sh 'if (app.project && app.project.dirty) return "UNSAVED"; if (app.project && app.project.file) app.project.save(); app.newProject(); $.evalFile("KIT/ae-lib.jsx"); var K = ExplainerKit({ ep: "<workspace>", cues: { cues: { END: 3 }, lines: [] } }); K.shot("S01 Test", 0, "primary", function (c) { K.cap(c, "it", "works", 0, 0.2); }); var r = K.assemble({ name: "Setup test", end: 3 }); var comp; for (var i = 1; i <= app.project.numItems; i++) if (app.project.item(i).name == "Setup test") comp = app.project.item(i); comp.saveFrameToPng(2, new File("<workspace>/setup-test.png")); $.sleep(3000); app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES); return r.comp + ", " + r.shots + " shot, " + r.duration + " s";'
```
- If it returns `UNSAVED`, the user has unsaved work open: ask them to save or close it, then run it again. Never discard it yourself.
- Look at `<workspace>/setup-test.png`: the primary colour field with "it works" in the brand fonts.
- The test closes its own project without saving, so the next `app.newProject()` doesn't stop on a "Save changes?" dialog. Never `save()` an untitled project either: that opens a Save As dialog that blocks.
- Tell the user what's connected and what was skipped. Next they can ask for an explainer on any topic.
