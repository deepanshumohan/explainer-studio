# After Effects: building, rendering, mixing

## How Claude drives After Effects
- **macOS:** `zsh kit/run-ae.sh '<ExtendScript body ending in return …>'`. It runs the body through AppleScript's `DoScriptFile` with a one-hour timeout, so it needs no panel, no MCP bridge and no plugin. It uses the app named in `AE_APP` (set it from the config's `ae.app`), or else the newest `/Applications/Adobe After Effects 20xx`. Errors come back as `ERR line N: message`.
- **Windows:** write the body into a .jsx and run `"<AE folder>\Support Files\AfterFX.exe" -r <file.jsx>`.
- **One AE setting is needed once:** Settings → Scripting & Expressions → "Allow Scripts to Write Files and Access Network". The setup skill walks the user through it.
- Big builds take minutes. Run them in the background, and never start a second build while one is running.
- **Modal dialogs block the script.** `app.project.save()` on an untitled project opens Save As, and `app.newProject()` with unsaved changes asks to save. Save only projects that have a file, and save new ones with `save(new File(path))`. If a build hangs, look at AE's windows for a dialog before doing anything else.

## The build (`ae/build.jsx` per episode)
Start from `example-build.jsx` (a complete seven-shot episode) and write one `K.shot(...)` per storyboard panel:
```js
function build(EP, KIT) {
  $.evalFile(KIT + '/ae-lib.jsx');
  var K = ExplainerKit({ ep: EP }), q = K.q;            // brand.json + ae/cues.json
  K.shot('S01 Hook', 0, 'ink', function (c, a) {       // a(t): VO time -> time inside this shot
    K.cap(c, 'just', 'four counts', a(q('L1s')), a(q('w_counts')));
  });
  // ...
  return K.assemble({ name: '<Episode> · master', vo: EP + '/vo/voice.wav',
    after: function (main, L) { K.cam(L[0], 540, 820, [[L[0].outPoint - 0.35, 100], [L[0].outPoint, 320]]); } });
}
```

### The library (`kit/ae-lib.jsx`)
- **Colours and fonts** are names from brand.json (`'ink'`, `'accent'`, `'keyword'`, `'italic'`), or raw hex and PostScript names.
- **Motion:** `K.mv(layer, {t, x, y, s, r, from: pop|drop|left|right|up|fade|grow|none, damp, mass, flip, ones})` is a spring keyed to the layer's in-point, stepped on twos. Also `K.swing(tag, r)` and `K.shake(l, amt, from, to)`.
- **Captions:** `K.cap(c, small, keyword, tSmall, tKeyword, {c, smallC, shadow, size, x, y})`.
- **Text:** `K.text(c, str, font, size, colour, x, y, 'l'|'c'|'r', {maxW, track})`, `K.textW(t)` and `K.flatShadow(t)`.
- **Pieces:**
  - `K.polaroid(c, item, name, cx, cy, w, h, rot, {t, tape, blurAt})`
  - `K.tube(c, item, name, x, y, w, h, push)`
  - `K.dotted(c, name, drawFn, colour, t0, dur)`
  - `K.graphPaper(c, colour, step, opacity)`
  - `K.sequence(c, firstFramePath, name, t, x, y, width, {loop})`
  - `K.sfx(c, file, t, db)`
- **Shapes:** `K.shapeL`, `rectShape`, `ellShape`, `polyShape`, `pathShape`, `fill`, `stroke` (dashes), `trim` (write-on), `rectMask` and `ellMask`.
- **Effects:**
  - `K.cutout(l)` (torn edges + boil + hard shadow)
  - `K.paper(l, amt)`
  - `K.shadow(l, dist)`
  - `K.lensBlur(l, r)`
  - `K.wipe(l, t0, dur, angle)`
  - `K.grain(c)`
- **Footage:**
  - `K.art('file.png')` loads from `assets/`.
  - `K.gen('file.png')` loads a generated image from `assets/gen/`, or a labelled stand-in until it exists.
  - `K.imp(path)` imports anything.
- **Assembly:**
  - `K.assemble({...})` cuts the shots together in a main comp.
  - It adds the light leak, vignette and grain, the VO, and a marker on every line.
  - `K.cam(shotLayer, ax, ay, [[t, scale], ...])` puts camera pushes on a shot layer for match cuts.

## Gotchas (learned the hard way)
- **Colour management:** AE 2025+ creates projects with a linearized working space, so flat dark colours render lifted (near-black comes out grey-purple). The library turns this off; never turn it back on.
- **ExtendScript is ES3:**
  - No `let`/`const`, arrow functions, `Array.indexOf`/`forEach` or `JSON`; read JSON with `eval('(' + text + ')')`.
  - Bracket nested ternaries: `a ? b : (c ? d : e)`.
- **Layers:**
  - New shape layers sit at the comp centre. `K.shapeL` zeroes them so paths use comp coordinates.
  - Track mattes: `layer.setTrackMatte(matte, TrackMatteType.ALPHA)`, with the matte directly above.
  - Effects on adjustment layers can fail to render (a grid drawn by an effect vanished). Draw such things as shapes.
  - Drop Shadow opacity is 0–255 in new AE and 0–100 in old AE; the library checks.
- **Stills and edits:**
  - `CompItem.saveFrameToPng(t, file)` writes asynchronously, so wait before reading the file.
  - To swap an image in place: `layer.replaceSource(item, false)`.
  - A copied shot that must run longer needs its `duration` raised and its layers' `outPoint` extended.
- **Disk:** AE's disk cache can grow past 100 GB and fail a render with a full disk. Check free space before long renders. Clearing the cache (Settings → Media & Disk Cache) needs the user's yes.

## Render, mix, review
- **Render:** `"<AE folder>/aerender" -project <aep> -comp "<comp>" -OMtemplate "H.264 - Match Render Settings - 15 Mbps" -output <mp4>`. Add `-s <frame> -e <frame>` for a test range.
- **Review:** `zsh kit/review.sh <mp4>` prints the length and loudness and writes a contact sheet at 2 fps. Look at the sheet: shot order, caption contrast, cuts.
- **Mix target:** −14 LUFS integrated, peak ≤ −1 dB.
  - Sound effects sit about 6 dB under the voice inside the shots.
  - If the master is hot, lower every audio layer in the main comp by the same dB (for example −2.6), save and re-render.
  - For a quick share file, `ffmpeg -i in.mp4 -c:v copy -af volume=-2.6dB -c:a aac -b:a 256k out.mp4` gives the same result.
- **Still frames:** pull them at every cut (`ffmpeg -vf "select='eq(n\,F1)+eq(n\,F2)'"`) and look at both sides of each cut.
