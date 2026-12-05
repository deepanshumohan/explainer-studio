# Look: frames, captions, finish

Everything below comes from `brand.json`: colours, fonts, caption sizes, and the accent limit (default: the accent colour on at most 2 things per frame).

## A frame
- **9:16 at 1080×1920, 30 fps.** Keep text out of the bottom 280 px and the right 140 px, where the platform's buttons sit.
- **One subject, big.** It bleeds off the frame, sits on a flat colour field and has a hard flat shadow (Drop Shadow at distance 18, softness 2).
- **Hand-made finish on every cut-out:** Roughen Edges and Turbulent Displace, boiling on twos (`posterizeTime(12)`). Cut-out motion steps at 12 fps; characters and UI recordings stay at 30.
- **Over everything:** a slow light leak (Fractal Noise tinted bright, Screen at about 14%), a vignette (22–35%; lower on light grounds), and fine grain (Noise 3).

## Captions
- **Keyword:** one at a time, in the keyword font, 130–150 px, with a flat shadow, lower-middle, left-aligned. It grows in on the spoken word.
- **Filler:** the connector words ("that's why it's called") in the italic font at about 50 px, tucked above the keyword, fading in a beat earlier.
- **Contrast:** on a light field, use the ink colour with no shadow. Check every small caption against its field; faint filler captions are the most common miss.

## Pieces the kit draws (see after-effects.md)
- **Polaroid:** real UI, screenshots or video in a taped frame that drops in. It lens-blurs back when the next one lands.
- **Archive tube:** a rounded TV-tube frame with the photo graded sepia, film flicker, a vignette and a bezel. Use it for history.
- **Dotted trace:** an accent-coloured dotted line that draws itself around the thing being named.
- **Graph paper, tags that swing on a string, stamps, strike-throughs.** A negative is struck through in the brand colour, never with a red X.
- **A character as a PNG sequence:** played once or ping-ponged, on 1s.

## Images to generate
Only for what can't be drawn in AE or captured from the product:
- **Archive photos:** objects only, no faces, nothing that copies someone else's artwork; for a CRT or phone screen, ask for a plain or blank screen.
- **Paper textures:** seamless.
- **Wallpaper patterns:** transparent.

For each image, write the prompt, exact file name, size, what it is for and which shot uses it, into `script/image-prompts.md`. Saved images go in `assets/gen/`, and the build uses a labelled stand-in until each one exists.
