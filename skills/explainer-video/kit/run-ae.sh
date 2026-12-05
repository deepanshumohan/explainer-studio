#!/bin/zsh
# Run ExtendScript in After Effects (macOS) and print what it returns.
# Works without any panel or MCP bridge: AppleScript's DoScriptFile, with a long timeout because big builds
# outlast AppleScript's default two minutes.
#   kit/run-ae.sh 'var EP="/path/to/episode"; $.evalFile(EP + "/ae/build.jsx"); return build(EP);'
# The body runs inside a function, so end it with `return <value>`; errors come back as "ERR line N: message".
# AE_APP overrides the app name (default: the newest "Adobe After Effects 20xx" in /Applications).
# Windows: save the same body in a .jsx and run  "AfterFX.exe" -r C:\path\to\script.jsx
LATEST=$(ls -d /Applications/Adobe\ After\ Effects\ 20* 2>/dev/null | sort | tail -1)
APP=${AE_APP:-${LATEST:t}}
[ -z "$APP" ] && { echo "After Effects not found in /Applications; set AE_APP"; exit 1; }
OUT=$(mktemp -t aeout); JSX=$(mktemp -t aejsx).jsx
cat > "$JSX" <<JSX
var __o = new File('$OUT'); var __r;
try { __r = (function () { $1 })(); } catch (e) { __r = 'ERR line ' + e.line + ': ' + e.message; }
__o.encoding = 'UTF-8'; __o.open('w'); __o.write(__r && __r.toSource ? __r.toSource() : String(__r)); __o.close();
JSX
osascript -e "with timeout of 3600 seconds" -e "tell application \"$APP\" to DoScriptFile \"$JSX\"" -e "end timeout" >/dev/null
cat "$OUT"; echo
