// Cut a short version of an episode's master comp at the VO's pauses, without re-recording anything.
// Each segment is the whole master comp trimmed to one stretch, so picture, VO, sfx and the finish come from the
// master, and any fix there shows up in every cut. Two-frame audio fades at each cut stop sfx tails clicking.
// usage (project open):
//   $.evalFile(KIT + '/cutdown.jsx');
//   return cutdown('Episode · master', 'Episode · 30s', [[0, 6.0, 'Hook'], [24.5, 27.0, 'What we made'], ...]);
// EDL rows: [source in, source out, label] in master seconds, or [comp, in, out, label] to splice in another comp
// (a re-voiced line, for instance; see revoice-cut-reference.jsx).
function cutdown(masterName, newName, EDL, FPS) {
  FPS = FPS || 30;
  var fr = function (t) { return Math.round(t * FPS) / FPS; };
  function find(name) { for (var i = 1; i <= app.project.numItems; i++) { var it = app.project.item(i); if (it instanceof CompItem && it.name === name) return it; } return null; }
  var master = find(masterName); if (!master) throw new Error('master comp "' + masterName + '" not found');
  var old = find(newName); if (old) old.remove();
  var rows = [], total = 0, i;
  for (i = 0; i < EDL.length; i++) {
    var r = EDL[i], src = (r[0] instanceof CompItem) ? r[0] : master, o = (r[0] instanceof CompItem) ? 1 : 0;
    rows.push({ src: src, a: fr(r[o]), b: fr(r[o + 1]), label: r[o + 2] || ('cut ' + (i + 1)) }); total += fr(r[o + 1]) - fr(r[o]);
  }
  var c = app.project.items.addComp(newName, master.width, master.height, 1, total, FPS); c.parentFolder = master.parentFolder;
  var at = 0, FADE = 2 / FPS, log = [];
  for (i = 0; i < rows.length; i++) {
    var s = rows[i], n = s.b - s.a, l = c.layers.add(s.src);
    l.name = (i + 1) + ' · ' + s.label; l.startTime = at - s.a; l.inPoint = at; l.outPoint = at + n; l.moveToEnd();
    var p = l.property('ADBE Audio Group').property('ADBE Audio Levels');
    if (i > 0) { p.setValueAtTime(at, [-48, -48]); p.setValueAtTime(at + FADE, [0, 0]); }
    if (i < rows.length - 1) { p.setValueAtTime(at + n - FADE, [0, 0]); p.setValueAtTime(at + n, [-48, -48]); }
    c.markerProperty.setValueAtTime(at, new MarkerValue(s.label));
    log.push(s.label + ' @' + at.toFixed(2)); at += n;
  }
  app.project.save();
  return { comp: c.name, duration: c.duration, cuts: log };
}
