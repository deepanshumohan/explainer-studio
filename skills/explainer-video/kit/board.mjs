// Render a storyboard for approval: one 9:16 panel per shot, in the brand's colours and fonts, with the VO line,
// the on-screen keyword, what happens, the match cut into the next shot and the sound. Drop a sketch or a generated
// frame into a panel with "image".
// usage: node kit/board.mjs <episode folder>      reads storyboard.json (+ brand.json), writes storyboard.html
//        and storyboard.png when Playwright is installed (npm i -D playwright && npx playwright install chromium)
// storyboard.json: { "title": "...", "panels": [ { "t": "0.0", "line": "Four counts.", "keyword": "4",
//   "small": "just", "bg": "ink", "fg": "paper", "does": "what happens", "next": "MC1: circle -> square",
//   "sound": "tick on 'counts'", "image": "assets/board/01.png" } ] }
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EP = path.resolve(process.argv[2] || '.');
const read = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);
const brand = read(path.join(EP, 'brand.json')) || read(path.join(EP, '../../brand.json')) || read(path.join(EP, '../brand.json'));
const sb = read(path.join(EP, 'storyboard.json'));
if (!brand || !sb) { console.error('need storyboard.json and a brand.json'); process.exit(1); }
const C = brand.colors, col = (k, d) => C[k] || k || d;
// AE wants PostScript names ("Georgia-Bold"); the browser wants a family, a weight and a style
const css = (ps) => { const [fam, sty = ''] = String(ps).split('-'); return `font-family:"${fam}",serif;font-weight:${/Bold|Black|Heavy/i.test(sty) ? 800 : /Medium|Semi/i.test(sty) ? 600 : /Light/i.test(sty) ? 300 : 400};font-style:${/Italic/i.test(sty) ? 'italic' : 'normal'}`; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const panels = sb.panels.map((p, i) => {
  const bg = col(p.bg, C.paper), fg = col(p.fg, C.paper);
  const img = p.image ? `<img src="${pathToFileURL(path.join(EP, p.image)).href}">` : '';
  return `<figure>
  <div class="frame" style="background:${bg};color:${fg}">${img}
    <div class="cap"><span class="small" style="color:${col(p.smallC, C.accent)}">${esc(p.small)}</span><span class="kw">${esc(p.keyword)}</span></div>
    <b class="n">${i + 1}</b><span class="t">${esc(p.t)}s</span>
  </div>
  <figcaption><p class="line">“${esc(p.line)}”</p><p>${esc(p.does)}</p>${p.next ? `<p class="mc">→ ${esc(p.next)}</p>` : ''}${p.sound ? `<p class="snd">♪ ${esc(p.sound)}</p>` : ''}</figcaption>
</figure>`;
}).join('\n');

const html = `<!doctype html><meta charset="utf-8"><title>${esc(sb.title)}</title>
<style>
  body{margin:0;padding:40px;background:${C.paper};color:${C.ink};${css(brand.fonts.body)}}
  h1{margin:0 0 28px;font-size:34px;${css(brand.fonts.keyword)}}
  main{display:grid;grid-template-columns:repeat(6,250px);gap:26px 22px}
  figure{margin:0} .frame{position:relative;width:250px;height:444px;overflow:hidden;border-radius:6px}
  .frame img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .cap{position:absolute;left:18px;right:12px;bottom:60px;display:flex;flex-direction:column}
  .kw{font-size:36px;line-height:1;${css(brand.fonts.keyword)};text-shadow:3px 3px 0 ${C.shadow}55}
  .small{font-size:13px;margin-bottom:4px;${css(brand.fonts.italic)}}
  .n{position:absolute;left:10px;top:8px;font-size:15px;opacity:.85} .t{position:absolute;right:10px;top:9px;font-size:11px;opacity:.7}
  figcaption{font-size:11.5px;line-height:1.35;margin-top:8px} figcaption p{margin:0 0 4px}
  .line{${css(brand.fonts.italic)}} .mc{color:${C.primary}} .snd{opacity:.7}
</style><h1>${esc(sb.title)}</h1><main>${panels}</main>`;
const out = path.join(EP, 'storyboard.html');
fs.writeFileSync(out, html); console.log(out);
try {
  const { chromium } = await import('playwright');
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1680, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.goto(pathToFileURL(out).href); await pg.screenshot({ path: path.join(EP, 'storyboard.png'), fullPage: true }); await b.close();
  console.log(path.join(EP, 'storyboard.png'));
} catch (e) { console.log('(no Playwright: open storyboard.html in a browser, or screenshot it)'); }
