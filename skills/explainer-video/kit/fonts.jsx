// The PostScript names After Effects uses for installed fonts, so brand.json names fonts the way AE expects.
// usage: $.evalFile(KIT + '/fonts.jsx'); return listFonts('Georgia');   (AE 2024+; older AE: pick the font on a text layer and read td.font)
function listFonts(filter) {
  var out = [], f = (filter || '').toLowerCase(), all = app.fonts.allFonts;
  for (var i = 0; i < all.length; i++) for (var j = 0; j < all[i].length; j++) {
    var ft = all[i][j]; if (!f || ft.familyName.toLowerCase().indexOf(f) >= 0) out.push(ft.postScriptName + ' (' + ft.familyName + ' ' + ft.styleName + ')');
  }
  return out.length ? out : 'no installed font matches "' + filter + '"';
}
