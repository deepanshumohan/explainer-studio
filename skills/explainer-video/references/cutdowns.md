# Cutdowns: two versions under 30 s from the master

No re-recording, no rebuilding. A cutdown is an edit list on the master comp, made with `kit/cutdown.jsx`. Each segment is the whole master comp trimmed to one stretch, so picture, voice, sound effects and finish all come from the master, and every fix there shows up in every cut. There are two-frame audio fades at each cut so sound-effect tails don't click.

```js
$.evalFile('<skill dir>/kit/cutdown.jsx');
return cutdown('<Episode> · master', '<Episode> · 30s', [
  [0.00, 6.00, 'Hook'],                      // [master in, master out, label]
  [24.50, 27.00, 'What we made'],
  [30.10, 39.40, 'How it works'],
  [40.20, 45.00, 'Payoff'],
  [52.00, 57.20, 'End card']
]);
```
A row can also be `[otherComp, in, out, label]`, to splice in a comp with a re-voiced line.

## Choosing the cuts
- **Cut only in the voice's pauses**, never inside a word. Read the gaps from `ae/words.json`: a cut sits after the last word's end and before the next line's snapped start.
- **Prefer shot boundaries.** If a cut lands mid-shot, check that what's on screen still makes sense without the line that set it up.
- **A camera push at the end of a shot plus a hard cut** reads as a punch-in. A push into a circle followed by a shot that starts zoomed in on another shape plays as a match cut, even when the two weren't designed to meet.
- **Keep the sentence logic:** a line that answers a problem needs the problem before it, and a line that says "it" needs the thing it points to.

## The two standard cuts
1. **Quick product cut** (about 28 s): hook + stat → "So we made <name>" → how to use it → payoff → "No sign-up. It's free." → end card.
2. **Story cut** (about 28 s): hook + stat → origin → the turn (what broke about the old way) → "So we made <name>", plus what the name means if it has one → end card.

If a cut needs a line said differently (a shorter or corrected meaning, say), re-voice just that line (voice.md). Build it into its own comp from copies of the shots it covers, with any changed card swapped by `replaceSource`, and splice that comp in as a row.

## Check
Render each cut and run `zsh kit/review.sh`. Then pull stills on both sides of every cut and look at them. Report:
- the length (under 30 s);
- the loudness;
- anything orphaned (a tag or caption whose line was cut).
