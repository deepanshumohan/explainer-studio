// ae-lib.jsx: helpers for building an explainer natively in After Effects from a storyboard and VO cue times.
// Load it, make a kit, describe shots, assemble:
//
//   $.evalFile(KIT + '/ae-lib.jsx');
//   var K = ExplainerKit({ ep: EP });              // reads the workspace brand.json and EP/ae/cues.json
//   K.shot('S01 Hook', K.q('L1s'), 'ink', function (c, a) { ... a(K.q('w_four')) ... });
//   return K.assemble({ name: 'My explainer · master', vo: EP + '/vo/voice.wav' });
//
// One precomp per storyboard panel, cut together in a main comp on the VO's words. Motion inside a shot is an
// expression keyed to each layer's in-point (slide a layer to retime it) and steps on twos (12 fps) for a
// hand-made feel. Every element stays a separate, editable layer.
// ExtendScript is ES3: no let/const, no Array.indexOf/forEach, no JSON; bracket nested ternaries.

function ExplainerKit(cfg) {
  var K = {}, LOG = [];
  var EP = cfg.ep;
  function readJSON(path) { var f = new File(path); if (!f.exists) return null; f.encoding = 'UTF-8'; f.open('r'); var s = f.read(); f.close(); return eval('(' + s + ')'); }
  // brand.json: in the episode, in the workspace (<workspace>/episodes/<episode>), or next to the episode
  var brand = cfg.brand || readJSON(EP + '/brand.json') || readJSON(EP + '/../../brand.json') || readJSON(EP + '/../brand.json');
  if (!brand) throw new Error('no brand.json found (run the explainer-setup skill)');
  var Q = cfg.cues || readJSON(EP + '/ae/cues.json') || { cues: {}, lines: [] };
  var FPS = (brand.format && brand.format.fps) || 30, W = (brand.format && brand.format.width) || 1080, H = (brand.format && brand.format.height) || 1920;
  var C = brand.colors, F = brand.fonts, CAP = brand.caption || {};
  K.brand = brand; K.C = C; K.F = F; K.W = W; K.H = H; K.FPS = FPS; K.Q = Q; K.LOG = LOG;

  function rgb(h) { if (C[h]) h = C[h]; return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255]; }
  function q(name) { if (Q.cues[name] === undefined) throw new Error('missing cue ' + name); return Q.cues[name]; }
  K.rgb = rgb; K.q = q;

  // ── project setup ──
  app.beginSuppressDialogs();
  var proj = app.project; proj.expressionEngine = 'javascript-1.0';
  // Flat brand colours need colour management off. AE 2025+ defaults new projects to a linearized working space,
  // which lifts dark colours on export (a near-black renders as a grey-purple).
  try { proj.linearizeWorkingSpace = false; proj.workingSpace = ''; } catch (e) { LOG.push('colour settings: ' + e.message); }
  function folder(name, parent) { var f = proj.items.addFolder(name); if (parent) f.parentFolder = parent; return f; }
  var fComps = folder('Comps'), fShots = folder('Shots', fComps), fFoot = folder('Footage');
  var fArt = folder('Art', fFoot), fGen = folder('Generated images', fFoot), fSnd = folder('Sound', fFoot), fSeq = folder('Sequences', fFoot);
  K.folders = { comps: fComps, shots: fShots, footage: fFoot, art: fArt, generated: fGen, sound: fSnd, sequences: fSeq };

  // ── importing ──
  var CACHE = {};
  function imp(path, fld, seq) {
    if (CACHE[path]) return CACHE[path];
    var f = new File(path); if (!f.exists) throw new Error('missing file ' + path);
    var io = new ImportOptions(f); if (seq) { io.sequence = true; io.forceAlphabetical = true; }
    var it = proj.importFile(io); it.parentFolder = fld || fArt; if (seq) it.mainSource.conformFrameRate = FPS;
    CACHE[path] = it; return it;
  }
  // an image the storyboard asked to be generated, if it has been saved; else a stand-in (swap later with File > Replace Footage)
  function gen(file, standin) {
    var f = new File(EP + '/assets/gen/' + file);
    if (f.exists) return imp(f.fsName, fGen);
    LOG.push('stand-in used for ' + file);
    if (standin) return imp(standin, fGen);
    var c = proj.items.addComp('STAND-IN · ' + file, 1024, 1024, 1, 60, FPS); c.parentFolder = fGen; c.bgColor = rgb('sepiaLight');
    var t = c.layers.addText('STAND-IN\n' + file); return c;
  }
  K.imp = imp; K.gen = gen;
  K.art = function (file) { return imp(EP + '/assets/' + file, fArt); };
  K.sfxItem = function (file) { return imp(EP + '/assets/sfx/' + file, fSnd); };

  // ── expressions ──
  // a closed-form damped spring, 0 → 1 (c = damping, m = mass); deterministic, so renders match previews
  var SPR = 'function spr(t,c,m){if(t<=0)return 0;var k=100,w0=Math.sqrt(k/m),z=c/(2*Math.sqrt(k*m)),e=Math.exp(-z*w0*t);' +
    'if(z<1){var wd=w0*Math.sqrt(1-z*z);return 1-e*(Math.cos(wd*t)+(z*w0/wd)*Math.sin(wd*t));}' +
    'if(z==1)return 1-Math.exp(-w0*t)*(1+w0*t);var wh=w0*Math.sqrt(z*z-1),ch=(Math.exp(wh*t)+Math.exp(-wh*t))/2,sh=(Math.exp(wh*t)-Math.exp(-wh*t))/2;return 1-e*(ch+(z*w0/wh)*sh);}\n';
  var TW = 'posterizeTime(12);\n';
  K.SPR = SPR; K.TW = TW;
  function tr(l, m) { return l.property('ADBE Transform Group').property(m); }
  function P(l) { return tr(l, 'ADBE Position'); }
  function S(l) { return tr(l, 'ADBE Scale'); }
  function R(l) { return tr(l, 'ADBE Rotate Z'); }
  function O(l) { return tr(l, 'ADBE Opacity'); }
  function A(l) { return tr(l, 'ADBE Anchor Point'); }
  K.P = P; K.S = S; K.R = R; K.O = O; K.A = A;

  // place + animate in. o: { t, x, y, s (scale %), r, from: pop|drop|left|right|up|fade|grow|none, damp, mass, flip, ones (on 1s), out }
  function mv(l, o) {
    var t = o.t || 0, x = o.x, y = o.y, s = (o.s === undefined) ? 100 : o.s, r = o.r || 0, f = o.from || 'pop';
    var c = o.damp || 12, m = o.mass || 0.7, sx = o.flip ? -1 : 1;
    l.inPoint = Math.max(0, t); if (o.out) l.outPoint = o.out;
    var pre = (o.ones ? '' : TW) + SPR + 'var s=spr(time-inPoint,' + c + ',' + m + ');\n';
    if (f === 'drop') P(l).expression = pre + '[' + x + ',' + y + '-1100*(1-s)]';
    else if (f === 'left') P(l).expression = pre + '[' + x + '-1300*(1-s),' + y + ']';
    else if (f === 'right') P(l).expression = pre + '[' + x + '+1300*(1-s),' + y + ']';
    else if (f === 'up') P(l).expression = pre + '[' + x + ',' + y + '+1200*(1-s)]';
    else P(l).setValue([x, y]);
    if (f === 'pop' || f === 'grow') S(l).expression = pre + 'var k=' + s + '*' + (f === 'grow' ? '(0.55+0.45*s)' : 's') + ';[' + sx + '*k,k]';
    else S(l).setValue([sx * s, s]);
    if (f === 'drop') R(l).expression = pre + r + '+14*(1-s)';
    else R(l).setValue(r);
    if (f === 'fade' || f === 'grow') O(l).expression = 'Math.min(100,(time-inPoint)/0.25*100)';
    return l;
  }
  K.mv = mv;
  // a hanging tag that swings on its string and settles (anchor at the top of the string)
  K.swing = function (l, r) { R(l).expression = TW + 'var t=time-inPoint;' + r + '+22*Math.exp(-3.2*t)*Math.cos(9*t)'; };
  K.shake = function (l, amt, from, to) { R(l).expression = TW + 'var b=value; (time>' + from + '&&time<' + to + ')?b+wiggle(18,' + amt + ')-value:b'; };

  // ── effects ──
  function setP(fx, name, v) { try { fx.property(name).setValue(v); } catch (e) { LOG.push('fx ' + fx.matchName + '.' + name + ': ' + e.message); } }
  function fxAdd(l, match) { return l.property('ADBE Effect Parade').addProperty(match); }
  // a hard, flat drop shadow (Drop Shadow's opacity is 0–255 in newer AE, 0–100 in older)
  function shadow(l, dist) {
    var ds = fxAdd(l, 'ADBE Drop Shadow'); setP(ds, 'Shadow Color', rgb('shadow'));
    var op = ds.property('Opacity'); op.setValue(op.hasMax && op.maxValue > 100 ? 97 : 38);
    setP(ds, 'Direction', 140); setP(ds, 'Distance', dist || 18); setP(ds, 'Softness', 2); return ds;
  }
  // hand-cut paper: torn edges and a wobble that boils on twos
  function paper(l, amt) {
    var re = fxAdd(l, 'ADBE Roughen Edges'); setP(re, 'Border', 3); setP(re, 'Scale', 35); re.property('Evolution').expression = TW + 'time*240';
    var td = fxAdd(l, 'ADBE Turbulent Displace'); setP(td, 'Amount', amt || 5); setP(td, 'Size', 30); td.property('Evolution').expression = TW + 'time*200';
  }
  function cutout(l, o) { paper(l, o && o.amt); shadow(l, o && o.dist); return l; }
  function lensBlur(l, r) { var b = fxAdd(l, 'ADBE Camera Lens Blur'); setP(b, 'Blur Radius', r); return b; }
  // a write-on reveal
  function wipe(l, t0, dur, angle) {
    var w = fxAdd(l, 'ADBE Linear Wipe'); setP(w, 'Wipe Angle', angle); setP(w, 'Feather', 6);
    w.property('Transition Completion').expression = TW + 'linear(time,' + t0 + ',' + (t0 + dur) + ',100,0)'; return w;
  }
  K.setP = setP; K.fx = fxAdd; K.shadow = shadow; K.paper = paper; K.cutout = cutout; K.lensBlur = lensBlur; K.wipe = wipe;

  // ── layers ──
  function comp(name, dur, bg, fld) { var c = proj.items.addComp(name, W, H, 1, dur, FPS); c.parentFolder = fld || fShots; if (bg) c.bgColor = rgb(bg); return c; }
  function solid(c, color, name) { return c.layers.addSolid(rgb(color), name || 'field', W, H, 1, c.duration); }
  function field(c, color, name) { var l = solid(c, color, name || 'field'); l.moveToEnd(); return l; }
  // paper grain over a flat field
  function grain(c, amt) {
    var l = c.layers.addSolid([0.5, 0.5, 0.5], 'paper grain', W, H, 1, c.duration);
    var fn = fxAdd(l, 'ADBE Fractal Noise'); setP(fn, 'Contrast', 160); setP(fn, 'Scale', 18); fn.property('Evolution').expression = TW + 'time*90';
    l.blendingMode = BlendingMode.OVERLAY; O(l).setValue(amt || 12); return l;
  }
  function layer(c, item, name, o) { var l = c.layers.add(item); l.name = name; if (o) mv(l, o); return l; }
  function px(item, w) { return w / item.width * 100; }
  K.comp = comp; K.solid = solid; K.field = field; K.grain = grain; K.layer = layer; K.px = px;

  // shapes: shape layers sit at the comp centre by default, so zero them and draw in comp coordinates
  function shapeL(c, name) { var l = c.layers.addShape(); l.name = name; A(l).setValue([0, 0]); P(l).setValue([0, 0]); return l; }
  function group(l) { return l.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group'); }
  function fill(g, color) { g.property('ADBE Vectors Group').addProperty('ADBE Vector Graphic - Fill').property('ADBE Vector Fill Color').setValue(rgb(color)); return g; }
  function stroke(g, color, w, dash, gap) {
    var s = g.property('ADBE Vectors Group').addProperty('ADBE Vector Graphic - Stroke');
    s.property('ADBE Vector Stroke Color').setValue(rgb(color)); s.property('ADBE Vector Stroke Width').setValue(w); s.property('ADBE Vector Stroke Line Cap').setValue(2);
    if (dash) { var d = s.property('ADBE Vector Stroke Dashes'); d.addProperty('ADBE Vector Stroke Dash 1').setValue(dash); d.addProperty('ADBE Vector Stroke Gap 1').setValue(gap); }
    return s;
  }
  function trim(g, t0, dur) { var t = g.property('ADBE Vectors Group').addProperty('ADBE Vector Filter - Trim'); t.property('ADBE Vector Trim End').expression = TW + 'ease(time,' + t0 + ',' + (t0 + dur) + ',0,100)'; return t; }
  function at(g, ox, oy) { g.property('ADBE Vector Transform Group').property('ADBE Vector Position').setValue([ox || 0, oy || 0]); return g; }
  function rectShape(l, w, h, round, ox, oy) { var g = group(l), r = g.property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Rect'); r.property('ADBE Vector Rect Size').setValue([w, h]); r.property('ADBE Vector Rect Roundness').setValue(round || 0); return at(g, ox, oy); }
  function ellShape(l, w, h, ox, oy) { var g = group(l), e = g.property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Ellipse'); e.property('ADBE Vector Ellipse Size').setValue([w, h]); return at(g, ox, oy); }
  function polyShape(l, sides, r, ox, oy) { var g = group(l), s = g.property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Star'); s.property('ADBE Vector Star Type').setValue(2); s.property('ADBE Vector Star Points').setValue(sides); s.property('ADBE Vector Star Outer Radius').setValue(r); return at(g, ox, oy); }
  function pathShape(l, pts, closed) { var g = group(l), p = g.property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Group'), sh = new Shape(); sh.vertices = pts; sh.closed = !!closed; p.property('ADBE Vector Shape').setValue(sh); return g; }
  function rectMask(l, x0, y0, x1, y1, feather) { var m = l.property('ADBE Mask Parade').addProperty('ADBE Mask Atom'), sh = new Shape(); sh.vertices = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; sh.closed = true; m.property('ADBE Mask Shape').setValue(sh); if (feather) m.property('ADBE Mask Feather').setValue([feather, feather]); return m; }
  function ellMask(l, cx, cy, rx, ry, feather, invert) {
    var k = 0.5523, m = l.property('ADBE Mask Parade').addProperty('ADBE Mask Atom'), sh = new Shape();
    sh.vertices = [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
    sh.inTangents = [[-rx * k, 0], [0, -ry * k], [rx * k, 0], [0, ry * k]]; sh.outTangents = [[rx * k, 0], [0, ry * k], [-rx * k, 0], [0, -ry * k]]; sh.closed = true;
    m.property('ADBE Mask Shape').setValue(sh); if (feather) m.property('ADBE Mask Feather').setValue([feather, feather]); if (invert) m.inverted = true; return m;
  }
  K.shapeL = shapeL; K.group = group; K.fill = fill; K.stroke = stroke; K.trim = trim; K.rectShape = rectShape; K.ellShape = ellShape;
  K.polyShape = polyShape; K.pathShape = pathShape; K.rectMask = rectMask; K.ellMask = ellMask;

  // ── text ──
  function text(c, str, font, size, color, x, y, just, o) {
    o = o || {};
    var t = c.layers.addText(str), p = t.property('ADBE Text Properties').property('ADBE Text Document'), td = p.value;
    td.resetCharStyle(); td.resetParagraphStyle(); td.text = str; td.font = F[font] || font; td.fontSize = size;
    td.applyFill = true; td.fillColor = rgb(color); td.applyStroke = false; td.tracking = o.track || 0;
    td.justification = just === 'c' ? ParagraphJustification.CENTER_JUSTIFY : (just === 'r' ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY);
    p.setValue(td); t.name = o.name || ('text · ' + str); t.label = 11; P(t).setValue([x, y]);
    if (o.maxW) { var guard = 0; while (t.sourceRectAtTime(0, false).width > o.maxW && guard++ < 40) { td = p.value; td.fontSize = td.fontSize - 4; p.setValue(td); } }
    return t;
  }
  function textW(t) { return t.sourceRectAtTime(0, false).width; }
  function flatShadow(t, color, dist) { var ds = fxAdd(t, 'ADBE Drop Shadow'); setP(ds, 'Shadow Color', rgb(color || 'shadow')); var op = ds.property('Opacity'); op.setValue(op.hasMax && op.maxValue > 100 ? 115 : 45); setP(ds, 'Direction', 140); setP(ds, 'Distance', dist || 9); setP(ds, 'Softness', 0); return ds; }
  // the caption: one big keyword with a flat shadow, and a small italic connector tucked above it.
  // o: { x, y, size, c (keyword colour), smallC (connector colour, default accent), shadow: false, maxW }
  function cap(c, small, word, tSmall, tWord, o) {
    o = o || {}; var x = o.x || CAP.x || 80, y = o.y || CAP.y || 1380, size = o.size || CAP.keywordSize || 150;
    var w = text(c, word, 'keyword', size, o.c || 'paper', x, y, 'l', { maxW: o.maxW || CAP.maxWidth || 860, name: 'CAPTION · ' + word });
    if (o.shadow !== false) flatShadow(w, 'shadow', 9);
    var real = w.property('ADBE Text Properties').property('ADBE Text Document').value.fontSize;
    mv(w, { t: tWord, x: x, y: y, from: 'grow', damp: 13, mass: 0.6 });
    if (small) { var s = text(c, small, 'italic', CAP.fillerSize || 50, o.smallC || 'accent', x + 4, y - real * 0.82, 'l', { name: 'caption · ' + small }); mv(s, { t: tSmall, x: x + 4, y: y - real * 0.82, from: 'fade' }); }
    return w;
  }
  K.text = text; K.textW = textW; K.flatShadow = flatShadow; K.cap = cap;

  // ── composite pieces ──
  // a character or prop drawn as a PNG sequence (frames f0000.png …), played once or ping-ponged
  K.sequence = function (c, firstFrame, name, t, x, y, width, o) {
    o = o || {}; var it = imp(firstFrame, fSeq, true), l = c.layers.add(it), n = Math.round(it.duration * FPS);
    l.name = name; l.timeRemapEnabled = true;
    l.property('ADBE Time Remapping').expression = 'var n=' + n + ',i=Math.round((time-inPoint)/thisComp.frameDuration);\n' +
      (o.loop ? 'var p=2*(n-1);i=i%p;if(i>=n)i=p-i;\n' : 'i=Math.min(i,n-1);\n') + 'i*thisComp.frameDuration';
    l.outPoint = c.duration; mv(l, { t: t, x: x, y: y, s: px(it, width), r: o.r, flip: o.flip, from: o.from || 'pop', damp: 11, mass: 0.6, ones: true });
    shadow(l, 14); return l;
  };
  // a photo frame (real UI, a screenshot, a video) dropped in; o: { t, from, tape, blurAt, blur }
  K.polaroid = function (c, item, name, cx, cy, w, h, rot, o) {
    o = o || {}; var pad = 24, bot = 96;
    var fr = shapeL(c, 'polaroid · ' + name); fill(rectShape(fr, w + pad * 2, h + pad + bot, 6, 0, (bot - pad) / 2), 'white'); cutout(fr, { amt: 3 });
    var ph = c.layers.add(item); ph.name = 'photo · ' + name; ph.moveBefore(fr);
    var sc = Math.max(w / item.width, h / item.height) * 100; S(ph).setValue([sc, sc]);
    var mw = w / (sc / 100) / 2, mh = h / (sc / 100) / 2; rectMask(ph, item.width / 2 - mw, item.height / 2 - mh, item.width / 2 + mw, item.height / 2 + mh);
    ph.parent = fr; P(ph).setValue([0, 0]);
    if (item instanceof FootageItem && item.hasVideo && item.duration > 0.5 && !item.mainSource.isStill) { ph.timeRemapEnabled = true; ph.property('ADBE Time Remapping').expression = 'Math.min(time-inPoint,' + (item.duration - 0.05) + ')'; ph.outPoint = c.duration; }
    mv(fr, { t: o.t || 0, x: cx, y: cy, r: rot, from: o.from || 'drop', damp: 13, mass: 0.7 }); ph.inPoint = fr.inPoint;
    if (o.tape) { var tp = shapeL(c, 'tape · ' + name); fill(rectShape(tp, 170, 48, 0, 0, -h / 2 - pad + 4), 'paper'); O(tp).setValue(88); tp.parent = fr; P(tp).setValue([0, 0]); tp.inPoint = fr.inPoint; }
    if (o.blurAt) { var b = lensBlur(fr, 0); b.property('Blur Radius').expression = 'ease(time,' + o.blurAt + ',' + (o.blurAt + 0.3) + ',0,' + (o.blur || 8) + ')'; lensBlur(ph, 0).property('Blur Radius').expression = b.property('Blur Radius').expression; }
    return fr;
  };
  // the archive frame: a rounded TV tube, the photo graded sepia inside it, film flicker, a vignette and a bezel
  K.tube = function (c, item, name, x, y, w, h, push) {
    var ph = c.layers.add(item); ph.name = 'archive photo · ' + name;
    var sc = Math.max(w / item.width, h / item.height) * 100; P(ph).setValue([x + w / 2, y + h / 2]);
    S(ph).expression = 'var k=' + sc + '*linear(time,0,thisComp.duration,1,' + (push || 1.06) + ');[k,k]';
    var tn = fxAdd(ph, 'ADBE Tint'); setP(tn, 'Map Black To', rgb('sepiaDark')); setP(tn, 'Map White To', rgb('sepiaLight')); setP(tn, 'Amount to Tint', 100);
    setP(fxAdd(ph, 'ADBE Noise'), 'Amount of Noise', 6);
    try { fxAdd(ph, 'ADBE Exposure2').property('Exposure').expression = TW + 'random(-0.08,0.05)'; } catch (e) { LOG.push('flicker: ' + e.message); }
    var mt = shapeL(c, 'tube matte · ' + name); fill(rectShape(mt, w, h, 90, x + w / 2, y + h / 2), '#FFFFFF'); mt.moveBefore(ph); ph.setTrackMatte(mt, TrackMatteType.ALPHA);
    var vg = c.layers.addSolid(rgb('black'), 'tube vignette · ' + name, W, H, 1, c.duration); ellMask(vg, x + w / 2, y + h / 2, w * 0.62, h * 0.62, 260, true); O(vg).setValue(80);
    var vm = shapeL(c, 'tube matte 2 · ' + name); fill(rectShape(vm, w, h, 90, x + w / 2, y + h / 2), '#FFFFFF'); vm.moveBefore(vg); vg.setTrackMatte(vm, TrackMatteType.ALPHA);
    var bz = shapeL(c, 'tube bezel · ' + name); stroke(rectShape(bz, w, h, 90, x + w / 2, y + h / 2), 'black', 16); shadow(bz, 10);
    return ph;
  };
  // a dotted line that draws itself around something; draw(l) returns a shape group, e.g. function (l) { return K.ellShape(l, 400, 400, 540, 800); }
  K.dotted = function (c, name, draw, color, t0, dur) { var l = shapeL(c, 'dotted trace · ' + name), g = draw(l); stroke(g, color || 'accent', 10, 1, 19); trim(g, t0, dur || 0.8); paper(l, 3); l.inPoint = Math.max(0, t0); return l; };
  // graph paper as shape lines (an effect on an adjustment layer doesn't render reliably)
  K.graphPaper = function (c, color, step, opacity) {
    step = step || 54; var l = shapeL(c, 'graph paper');
    var v = fill(rectShape(l, 2, H, 0, 0, H / 2), color || 'secondary'), rv = v.property('ADBE Vectors Group').addProperty('ADBE Vector Filter - Repeater');
    rv.property('ADBE Vector Repeater Copies').setValue(Math.ceil(W / step) + 1); rv.property('ADBE Vector Repeater Transform').property('ADBE Vector Repeater Position').setValue([step, 0]);
    var h = fill(rectShape(l, W, 2, 0, W / 2, 0), color || 'secondary'), rh = h.property('ADBE Vectors Group').addProperty('ADBE Vector Filter - Repeater');
    rh.property('ADBE Vector Repeater Copies').setValue(Math.ceil(H / step) + 1); rh.property('ADBE Vector Repeater Transform').property('ADBE Vector Repeater Position').setValue([0, step]);
    O(l).setValue(opacity || 60); return l;
  };
  // a sound effect at a time inside a shot, at db (sfx sit ~6 dB under the voice)
  K.sfx = function (c, file, t, db) { var l = c.layers.add(K.sfxItem(file)); l.name = 'sfx · ' + file; l.label = 14; l.startTime = t; var v = ((db === undefined) ? -12 : db) - 6; l.property('ADBE Audio Group').property('ADBE Audio Levels').setValue([v, v]); return l; };

  // ── shots and assembly ──
  var SHOTS = [];
  // name, start time in the VO (seconds), background colour, build(c, a): a(t) turns a VO time into shot time
  K.shot = function (name, start, bg, build) { SHOTS.push({ name: name, start: start, bg: bg, build: build }); };
  // camera move on a shot layer in the main comp: keys = [[time, scale%], ...] around anchor (ax, ay)
  K.cam = function (l, ax, ay, keys) {
    A(l).setValue([ax, ay]); P(l).setValue([ax, ay]);
    for (var k = 0; k < keys.length; k++) S(l).setValueAtTime(keys[k][0], [keys[k][1], keys[k][1]]);
    for (k = 1; k <= S(l).numKeys; k++) { var e = new KeyframeEase(0, 85); S(l).setTemporalEaseAtKey(k, [e, e, e]); }
  };
  // o: { name, end (seconds; default cue END), vo (path), voGain (dB), only: [shot numbers], light (true), vignette (22; lower on light grounds), grain (3), after(main, layers) }
  K.assemble = function (o) {
    o = o || {}; var END = o.end || q('END');
    var main = comp(o.name || 'Explainer · master', END, 'ink', fComps), LAY = [], i;
    for (i = 0; i < SHOTS.length; i++) {
      if (o.only) { var keep = false; for (var oi = 0; oi < o.only.length; oi++) if (o.only[oi] === i + 1) keep = true; if (!keep) continue; }
      var sh = SHOTS[i], st = Math.round(sh.start * FPS) / FPS, en = (i + 1 < SHOTS.length) ? Math.round(SHOTS[i + 1].start * FPS) / FPS : END;
      var c = comp(sh.name, en - st + 0.5, sh.bg); field(c, sh.bg, 'field · ' + sh.name);
      (function (st0) { sh.build(c, function (t) { return t - st0; }); })(st);
      if (c.layers.length > 1) c.layers[c.layers.length].moveToEnd();
      var l = main.layers.add(c); l.startTime = st; l.outPoint = en; l.name = sh.name; LAY.push(l);
      main.markerProperty.setValueAtTime(st, new MarkerValue(sh.name));
    }
    if (o.after) o.after(main, LAY);
    // finish: a slow procedural light leak, a vignette and fine grain over everything
    if (o.light !== false) {
      var lk = main.layers.addSolid([0, 0, 0], 'light leak (screen)', W, H, 1, END), fn = fxAdd(lk, 'ADBE Fractal Noise');
      setP(fn, 'Contrast', 60); setP(fn, 'Brightness', -20); setP(fn, 'Scale', 900); fn.property('Evolution').expression = 'time*40';
      var tint = fxAdd(lk, 'ADBE Tint'); setP(tint, 'Map White To', rgb('bright'));
      lk.blendingMode = BlendingMode.SCREEN; O(lk).setValue(14); lk.moveToBeginning();
    }
    var vg = main.layers.addSolid(rgb('shadow'), 'vignette', W, H, 1, END); ellMask(vg, W / 2, H * 0.47, W * 0.65, H * 0.6, 500, true); O(vg).setValue(o.vignette === undefined ? 22 : o.vignette); vg.moveToBeginning();
    var adj = main.layers.addSolid([1, 1, 1], 'grain (adjustment)', W, H, 1, END); adj.adjustmentLayer = true; setP(fxAdd(adj, 'ADBE Noise'), 'Amount of Noise', o.grain || 3); adj.moveToBeginning();
    if (o.vo && new File(o.vo).exists) {
      var vo = main.layers.add(imp(o.vo, fSnd)); vo.name = 'VO'; vo.label = 6; vo.startTime = Q.voOffset || 0; vo.moveToEnd();
      var g = o.voGain || 0; vo.property('ADBE Audio Group').property('ADBE Audio Levels').setValue([g, g]);
    } else LOG.push('no VO layer (' + o.vo + ')');
    for (var nm in Q.cues) if (/^L\d+s$/.test(nm)) main.markerProperty.setValueAtTime(Q.cues[nm], new MarkerValue(Q.lines[parseInt(nm.substr(1), 10) - 1] || nm));
    app.endSuppressDialogs(false);
    return { comp: main.name, shots: LAY.length, duration: END, log: LOG };
  };
  return K;
}
