// Time every cue of an edit from the recorded voiceover.
// It hears each word (kit/words.py, faster-whisper), aligns the heard words to the script (so a spoken "47" matches a
// written "Forty-seven"), fills in words the transcriber missed, snaps each line's first word to the real speech
// onset (kit/onsets.py), and writes ae/cues.json:
//   { voOffset, lines, cues: { L1s, L1e, ..., <your named cues>, END } }
// Named cues come from cues.config.json in the episode folder:
//   { "script": "script/script.txt", "vo": "vo/voice.wav", "tail": 1.8,
//     "same": { "forty-seven": "47" },                       // written form -> what the transcriber writes
//     "cues": { "w_four": [1, "four"], "w_hold2": [3, "hold", 2], "w_box_end": [5, "box", 1, "end"] } }
//   a cue is [line number, word, nth occurrence in that line (default 1), "end" for the word's end time]
// usage: node kit/cues.mjs <episode folder>
// env: PYTHON = a python with faster-whisper, numpy and soundfile (default python3)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = path.dirname(fileURLToPath(import.meta.url));
const EP = path.resolve(process.argv[2] || '.');
const CFG = JSON.parse(fs.readFileSync(path.join(EP, 'cues.config.json'), 'utf8'));
const PY = process.env.PYTHON || 'python3';
const WAV = path.join(EP, CFG.vo);
fs.mkdirSync(path.join(EP, 'ae'), { recursive: true });

// 1. the words, cached until the VO changes
const wordsFile = path.join(EP, 'ae/words.json');
if (!fs.existsSync(wordsFile) || fs.statSync(wordsFile).mtimeMs < fs.statSync(WAV).mtimeMs) {
  fs.writeFileSync(wordsFile, execFileSync(PY, [path.join(KIT, 'words.py'), WAV], { maxBuffer: 1 << 26 }));
}
const heard = JSON.parse(fs.readFileSync(wordsFile, 'utf8'));

// 2. the script: one line per beat, an optional [tag] at the start of each line
const lines = fs.readFileSync(path.join(EP, CFG.script), 'utf8').split('\n')
  .map((l) => l.replace(/^\[[^\]]*\]\s*/, '').trim()).filter((l) => l && !l.startsWith('#'));
const SAME = Object.fromEntries(Object.entries(CFG.same || {}).map(([k, v]) => [k.toLowerCase(), v.toLowerCase()]));
const norm = (w) => { let s = w.toLowerCase().replace(/[“”"!?,;:…]/g, '').replace(/\.$/, ''); s = SAME[s] ?? s; return s.replace(/[^a-z0-9']/g, ''); };
const script = []; lines.forEach((l, li) => l.split(/\s+/).forEach((w) => script.push({ li, raw: w, n: norm(w) })));
const H = heard.map((h) => ({ ...h, n: norm(h.w) }));

// 3. Needleman-Wunsch alignment; a near match (shared prefix or suffix) still pairs, so misheard names line up
const sim = (a, b) => { if (a === b) return 3; let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++; return k >= 3 || (a.length > 3 && b.length > 3 && a.slice(-3) === b.slice(-3)) ? 1 : -2; };
const n = script.length, m = H.length, G = -1;
const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), T = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
for (let i = 1; i <= n; i++) { D[i][0] = i * G; T[i][0] = 1; } for (let j = 1; j <= m; j++) { D[0][j] = j * G; T[0][j] = 2; }
for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
  const a = D[i - 1][j - 1] + sim(script[i - 1].n, H[j - 1].n), b = D[i - 1][j] + G, c = D[i][j - 1] + G;
  if (a >= b && a >= c) { D[i][j] = a; T[i][j] = 0; } else if (b >= c) { D[i][j] = b; T[i][j] = 1; } else { D[i][j] = c; T[i][j] = 2; }
}
for (let i = n, j = m; i > 0 || j > 0;) { const t = T[i][j]; if (t === 0) { script[i - 1].t0 = H[j - 1].t0; script[i - 1].t1 = H[j - 1].t1; i--; j--; } else if (t === 1) i--; else j--; }

// 4. words the transcriber merged or missed: interpolate between their neighbours
for (let i = 0; i < n; i++) if (script[i].t0 === undefined) {
  let a = i - 1; while (a >= 0 && script[a].t1 === undefined) a--; let b = i + 1; while (b < n && script[b].t0 === undefined) b++;
  const ta = a >= 0 ? script[a].t1 : 0, tb = b < n ? script[b].t0 : ta + 0.4, k = (i - a) / (b - a);
  script[i].t0 = ta + (tb - ta) * k; script[i].t1 = script[i].t0 + 0.15; script[i].guessed = true;
}

// 5. snap each line's first word to the speech onset (whisper stretches starts back over pauses)
const on = JSON.parse(execFileSync(PY, [path.join(KIT, 'onsets.py'), WAV], { input: JSON.stringify(script.map((s) => [s.t0, s.t1])) }));
script.forEach((s, i) => { const first = i === 0 || script[i - 1].li !== s.li, next = script[i + 1]; if (first && (!next || on[i] < next.t1)) s.t0 = on[i]; });

// 6. cues
const cues = {};
lines.forEach((l, li) => { const ws = script.filter((s) => s.li === li); cues[`L${li + 1}s`] = +ws[0].t0.toFixed(3); cues[`L${li + 1}e`] = +ws[ws.length - 1].t1.toFixed(3); });
for (const [name, [li, w, nth = 1, end]] of Object.entries(CFG.cues || {})) {
  const s = script.filter((x) => x.li === li - 1 && x.n === norm(w))[nth - 1];
  if (!s) throw new Error(`cue ${name}: word "${w}" #${nth} is not in line ${li}`);
  cues[name] = +(end === 'end' ? s.t1 : s.t0).toFixed(3);
}
cues.END = +(cues[`L${lines.length}e`] + (CFG.tail ?? 1.8)).toFixed(3);
const guessed = script.filter((s) => s.guessed).map((s) => s.raw);
fs.writeFileSync(path.join(EP, 'ae/cues.json'), JSON.stringify({ voOffset: 0, lines, cues, guessed }, null, 1));
console.log(`cues ${Object.keys(cues).length}, END ${cues.END}s, words heard ${m}/${n}, guessed: ${guessed.join(' ') || 'none'}`);
lines.forEach((l, i) => console.log(`L${i + 1} ${cues[`L${i + 1}s`]}–${cues[`L${i + 1}e`]}  ${l}`));
