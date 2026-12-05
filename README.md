# Explainer Studio

A Claude Code plugin that turns a topic into a finished explainer video, built in **your** After Effects with **your** brand.

You say "make an explainer about box breathing for our timer app". Claude researches it and writes the script, which you approve. It storyboards the video, and you approve the board. Then it times every cut to the voiceover, builds the whole thing natively in After Effects, renders it and checks it. You get an After Effects project where every element is its own editable layer, plus three videos ready to post.

## What it does
1. **Brief.** Facts about your topic, each with its source, and a list of what not to say.
2. **Script.** One line per beat. It opens cold on a number or an image, with a new hook every 8–12 seconds, and gets a plain-writing pass. You approve it.
3. **Storyboard.** A written shot list, then a visual board of 9:16 panels in your colours and fonts. You give a thumbs up or down per panel.
4. **Images.** Only what can't be drawn or captured, made with your image tool or given to you as ready-to-paste prompts.
5. **Voiceover.** Your recording, your text-to-speech, or your own consented voice clone.
6. **Cue timing.** Every word of the voiceover is heard and timed locally, so each cut and caption lands on the word that names it.
7. **After Effects build.** One precomp per storyboard panel, with:
   - spring motion stepped on twos;
   - match cuts;
   - torn-paper cut-outs with hard shadows;
   - archive frames, polaroids of your real product UI, and dotted traces;
   - a light leak, grain and a vignette over everything.
8. **Master and cuts.** A ~60-second master mixed to −14 LUFS, plus two versions under 30 seconds: a quick product cut and a story cut.
9. **Review and delivery.** Claude checks contact sheets and the frames at every cut, fixes what's wrong, and sends you the videos with the numbers.

Ask for changes in plain words afterwards ("make a shorter one", "say the meaning differently", "swap this image") and Claude edits the project.

## What you need
- **After Effects** 2024 or newer, on macOS. Windows should work with small changes (Claude runs After Effects through `AfterFX.exe -r` there), but it hasn't been tested yet.
- **Claude Code**, in the terminal or the desktop app.
- **ffmpeg, Python 3.9+ and Node 18+.** The setup checks for them and offers to install anything missing.

## Install
In Claude Code:
```
/plugin marketplace add deepanshumohan/explainer-studio
/plugin install explainer-studio@explainer-studio
```
Then say **"set up explainer studio"**. Claude walks you through it (10–20 minutes, and you can skip any step and come back later):
1. **Your workspace and references folder.** Drop in your logo and brand guide, screenshots and recordings of your product, reels whose pace you like, and sounds you own. Claude breaks the reels down into style notes (pace, captions, transitions) and builds your brand file from the rest.
2. **After Effects and the After Effects MCP.** It finds your After Effects, has you tick one setting, and installs the open-source [After Effects MCP](https://github.com/a-y-ibrahim/after-effects-mcp) so Claude can see frames and work inside AE. A direct script runner is the fallback for long builds.
3. **Tools.** ffmpeg, Python and Node. It offers to install anything missing, and you say yes to each.
4. **Your brand.** Colours, fonts, caption sizes, words to avoid and your end line, shown to you to approve.
5. **Writing.** It offers to install the open-source [humanizer](https://github.com/blader/humanizer) skill for the script pass.
6. **Voice.** You record it, use a text-to-speech you already have, or build a free local voice model from a minute of your own voice ([Chatterbox](https://github.com/resemble-ai/chatterbox), runs on your Mac). Claude installs the model, cuts the clips, builds the voice and plays you a test line.
7. **Images.** Your connected image tool, or ready-to-paste prompts for the generator you use.
8. **A three-second test render** in After Effects, to prove it's all connected.

## Make a video
Say what you want, for example:
- "Make an explainer about how compound interest works, for our savings app at example.com."
- "Next episode: our sleep timer. Here's a reel I like the pace of: reference.mp4."

Claude stops for your approval on the script and on the storyboard, and otherwise does the work. Each episode lives in its own folder in your workspace, with the script, the board, the voice, the After Effects project and the renders.

## Make it yours
- **Brand.** Colours, fonts, caption sizes, how many accent-coloured things a frame may hold, words to never say, and your end line. Change it any time ("our accent colour is now teal").
- **Voice.** Record it yourself, use any text-to-speech you already have, or build a local model of your own voice. Only your own voice, or one you have written consent for.
- **References.** Add reels, screenshots or brand files to your references folder at any time, and Claude uses them on the next episode.
- **Look and story rules** live in the plugin's skill files as plain Markdown. Fork the repo and edit them to change the house style.

## Privacy
- **Local work:** everything runs on your machine. The voiceover is transcribed locally, and nothing is uploaded by the plugin.
- **No keys:** the plugin has no API keys and stores none. A text-to-speech or image tool you connect uses its own account and billing, and Claude tells you the cost before a paid run.
- **Never:** it won't fake a photo of a real person, clone a voice without its owner's consent, or publish anything for you.

## Licence
MIT. Made by [deepanshumohan](https://github.com/deepanshumohan).
