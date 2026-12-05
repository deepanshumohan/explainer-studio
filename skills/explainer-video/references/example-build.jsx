// Example episode: box breathing in about 18 seconds, built natively in After Effects with kit/ae-lib.jsx.
// Seven shots from example-storyboard.json; every cue read from ae/cues.json (node KIT/cues.mjs <episode>).
// Tested end to end: scratch VO -> cues -> this build -> aerender -> cutdown.
// run: KIT/run-ae.sh 'app.newProject(); var EP="<episode>", KIT="<kit>"; $.evalFile(EP + "/ae/build.jsx"); var r = build(EP, KIT); app.project.save(new File(EP + "/ae/<slug>.aep")); return r;'
function build(EP, KIT) {
  $.evalFile(KIT + '/ae-lib.jsx');
  var K = ExplainerKit({ ep: EP }), q = K.q, C = K.C, B = K.brand;

  // the square that every shot shares: same place, same size, so the colour cuts read as one object
  var SQ = { x0: 280, y0: 560, x1: 800, y1: 1080 };
  var SIDES = [[[SQ.x0, SQ.y0], [SQ.x1, SQ.y0]], [[SQ.x1, SQ.y0], [SQ.x1, SQ.y1]], [[SQ.x1, SQ.y1], [SQ.x0, SQ.y1]], [[SQ.x0, SQ.y1], [SQ.x0, SQ.y0]]];
  // sides before `n` are already drawn; side n draws from t0 over dur (pass n = 4 for a finished square)
  function box(c, n, color, t0, dur) {
    for (var i = 0; i < 4 && i <= n; i++) {
      var l = K.shapeL(c, 'box side ' + (i + 1)), g = K.pathShape(l, SIDES[i], false); K.stroke(g, color, 26);
      if (i === n) K.trim(g, t0, dur); K.paper(l, 2); K.shadow(l, 10);
    }
  }

  // S01 · "Four counts. That's the whole trick." Cold open: a bright circle already counting 8 -> 4
  K.shot('S01 Four counts', 0, 'ink', function (c, a) {
    var ring = K.shapeL(c, 'count circle'); K.fill(K.ellShape(ring, 560, 560, 540, 820), 'bright'); K.shadow(ring, 16);
    K.mv(ring, { t: 0, x: 0, y: 0, from: 'none' });
    var num = K.text(c, '8', 'keyword', 300, 'ink', 540, 925, 'c', { name: 'count' });
    var tc = a(q('w_counts'));
    num.property('ADBE Text Properties').property('ADBE Text Document').expression =
      'var n=time<' + tc + '?Math.max(4,8-Math.floor(time/' + (tc / 4) + ')):4; String(n)';
    var sm = K.text(c, 'counts', 'italic', 64, 'accent', 540, 1190, 'c'); K.mv(sm, { t: tc, x: 540, y: 1190, from: 'fade' });
    K.cap(c, "that's the whole", 'trick', a(q('w_trick')) - 0.4, a(q('w_trick')));
  });
  // S02 · "Breathe in for four." The top side draws over the line
  K.shot('S02 In', q('L2s'), 'primary', function (c, a) {
    box(c, 0, 'paper', a(q('L2s')), q('L2e') - q('L2s'));
    K.cap(c, 'breathe', 'in', 0, a(q('w_in')));
  });
  // S03 · "Hold for four."
  K.shot('S03 Hold', q('L3s'), 'secondary', function (c, a) {
    box(c, 1, 'paper', 0, q('L3e') - q('L3s'));
    K.cap(c, '', 'hold', 0, 0, { c: 'ink', shadow: false });
  });
  // S04 · "Breathe out for four, and hold again." Bottom on "out", left on "again"
  K.shot('S04 Out', q('L4s'), 'warm', function (c, a) {
    box(c, 2, 'paper', a(q('w_out')), a(q('w_again')) - a(q('w_out')));
    var l = K.shapeL(c, 'box side 4'), g = K.pathShape(l, SIDES[3], false); K.stroke(g, 'paper', 26); K.trim(g, a(q('w_again')), 0.6); K.paper(l, 2); K.shadow(l, 10);
    K.cap(c, 'breathe', 'out', 0, a(q('w_out')));
  });
  // S05 · "Four sides. That's why it's called box breathing." Graph paper; an accent trace runs round the square
  K.shot('S05 Box breathing', q('L5s'), 'paper', function (c, a) {
    K.graphPaper(c, 'secondary', 54, 35);
    box(c, 4, 'ink', 0, 0);
    K.dotted(c, 'square', function (l) { return K.rectShape(l, SQ.x1 - SQ.x0 + 80, SQ.y1 - SQ.y0 + 80, 30, (SQ.x0 + SQ.x1) / 2, (SQ.y0 + SQ.y1) / 2); }, 'accent', a(q('w_box')), 0.9);
    K.cap(c, "that's why it's called", 'box breathing', a(q('w_sides')) + 0.4, a(q('w_box')), { c: 'ink', smallC: 'primary', shadow: false });
  });
  // S06 · "Our free timer draws the box for you." A polaroid of the product drops in (replace the stand-in with a screenshot)
  K.shot('S06 Free timer', q('L6s'), 'bright', function (c, a) {
    var ui = K.gen('product-ui.png');
    K.polaroid(c, ui, 'product', 540, 760, 620, 760, -3, { t: 0.1, tape: true });
    K.cap(c, 'our', 'free', 0, a(q('w_free')), { c: 'ink', smallC: 'ink', shadow: false });
  });
  // S07 · "Your tagline here." End card: name, URL, tagline with one accent word
  K.shot('S07 End card', q('L7s'), 'paper', function (c, a) {
    var nm = K.text(c, B.name, 'keyword', 120, 'ink', 540, 860, 'c'); K.mv(nm, { t: 0, x: 540, y: 860, from: 'grow' });
    var u = K.text(c, B.url, 'body', 40, 'primary', 540, 940, 'c'); K.mv(u, { t: 0.2, x: 540, y: 940, from: 'fade' });
    var words = B.tagline.split(' '), last = words.pop(), d1 = K.text(c, words.join(' ') + ' ', 'body', 96, 'ink', 0, 1120, 'l'), d2 = K.text(c, last, 'body', 96, 'accent', 0, 1120, 'l');
    var x0 = 540 - (K.textW(d1) + K.textW(d2)) / 2;
    K.mv(d1, { t: 0, x: x0, y: 1120, from: 'fade' }); K.mv(d2, { t: a(q('w_here')), x: x0 + K.textW(d1) + 24, y: 1120, from: 'grow' });
  });

  return K.assemble({
    name: 'Example · box breathing',
    vo: EP + '/vo/voice.wav',
    after: function (main, L) {
      // MC1: push into the counting circle at the end of S01; S02 lands pushed in on the same centre and pulls out to the square
      K.cam(L[0], 540, 820, [[L[0].outPoint - 0.35, 100], [L[0].outPoint, 320]]);
      K.cam(L[1], 540, 820, [[L[1].inPoint, 220], [L[1].inPoint + 0.45, 100]]);
    }
  });
}
