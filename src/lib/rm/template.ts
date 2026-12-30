/** Script + timing → a self-contained HyperFrames project folder (index.html + assets/). */
import { orbOf, paintPage, type Look } from './look';
import fs from 'node:fs';
import path from 'node:path';
import { buildCaptions, type Caption } from './captions';
import { esc, rich, sceneHtml, type SfxCue } from './scenes';
import { styleOf, type Script, type TemplateId, type Timing } from './types';
import { fromRoot } from '../root';

export const RM_DIR = fromRoot('rm');

export interface ComposeInput {
  dir: string;
  script: Script;
  timing: Timing;
  template: TemplateId;
  language: 'he' | 'en';
  voice?: string | null;
  /** The narration was made by AI, so the video says it in a small line. */
  aiVoice?: boolean;
  music?: string | null;
  musicVolume?: number;
  effects?: boolean;
  /** Loudness of the voice, 30 values a second, 0..1. */
  level?: number[];
  presenter?: { file: string; durationMs: number; faceY: number; strip: string } | null;
  look?: Look | null;
  images?: Record<string, string>;
}

const r = (n: number) => Math.round(n * 1000) / 1000;

function capHtml(c: Caption, i: number): string {
  // Consecutive words of the same kind share one run, so a Latin name of two words keeps its order.
  const runs: Array<{ hl: boolean; text: string }> = [];
  // On-screen chunks drop a closing comma or full stop; question and exclamation marks stay.
  const words = c.words.map((w, k) => (k === c.words.length - 1 ? { ...w, text: w.text.replace(/[.,;:–—]+$/, '') } : w));
  for (const w of words) { const p = runs[runs.length - 1]; if (p && p.hl === w.hl) p.text += ` ${w.text}`; else runs.push({ hl: w.hl, text: w.text }); }
  const inner = runs.map((x) => (x.hl ? `<em>${rich(x.text)}</em>` : rich(x.text))).join(' ');
  return `<div class="cap clip" id="c${i}" data-start="${r(c.start / 1000)}" data-duration="${r((c.end - c.start) / 1000)}" data-track-index="4"><div class="fit" data-max="62" data-min="38">${inner}</div></div>`;
}

/** The same chunk with every word by itself, so that the one being spoken can be marked. Latin words that stand together keep their order. */
function capWords(c: Caption, i: number): string {
  const latin = (s: string) => /^[^\u0590-\u05FF]*[A-Za-z0-9][^\u0590-\u05FF]*$/.test(s); let out = ''; let open = false;
  c.words.forEach((w, k) => {
    const text = k === c.words.length - 1 ? w.text.replace(/[.,;:–—]+$/, '') : w.text; const l = latin(text); const joined = l && !!c.words[k + 1] && latin(c.words[k + 1].text);
    if (k) out += ' '; if (joined && !open) { out += '<bdi dir="ltr">'; open = true; }
    out += `<span class="w${w.hl ? ' hl' : ''}" data-t="${r(w.at / 1000)}">${rich(text)}</span>`;
    if (open && !joined) { out += '</bdi>'; open = false; }
  });
  return `<div class="cap clip" id="c${i}" data-start="${r(c.start / 1000)}" data-duration="${r((c.end - c.start) / 1000)}" data-track-index="4"><div class="fit" data-max="62" data-min="38"><i class="hb"></i>${out}</div></div>`;
}

/** The folder of a project with what every page needs: the runtime, the fonts, the icons and the logo. */
export function prepareFolder(dir: string, look?: Look | null) {
  const A = path.join(dir, 'assets');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(A, 'fonts'), { recursive: true });
  const src = path.join(RM_DIR, 'assets');
  for (const f of fs.readdirSync(path.join(src, 'fonts'))) fs.copyFileSync(path.join(src, 'fonts', f), path.join(A, 'fonts', f));
  fs.copyFileSync(path.join(src, 'gsap.min.js'), path.join(A, 'gsap.min.js'));
  fs.writeFileSync(path.join(A, 'runtime.js'), `window.__RM_ORB=${JSON.stringify(orbOf(look))};\n${fs.readFileSync(path.join(RM_DIR, 'template/runtime.js'), 'utf8')}`);
  const put = (file: string, name: string) => { const n = `${name}${path.extname(file).toLowerCase() || '.bin'}`; fs.copyFileSync(file, path.join(A, n)); return `assets/${n}`; };
  const icons = JSON.parse(fs.readFileSync(path.join(src, 'icons.json'), 'utf8')) as Record<string, string>;
  // A client without a logo gets the name in writing, never the logo of someone else.
  const own = look?.logo && fs.existsSync(look.logo) ? look.logo : null;
  const logo = `<div id="logo">${!own && look?.name ? `<b>${esc(look.name)}</b>` : `<img src="${put(own ?? path.join(src, 'logo-lockup.png'), 'logo')}" alt="">`}</div>`;
  const face = (w: string, sub: 'hebrew' | 'latin') => `@font-face{font-family:'Heebo';font-weight:${w};src:url('assets/fonts/heebo-${sub}-${w}-normal.woff2') format('woff2');unicode-range:${sub === 'hebrew' ? 'U+0307-0308,U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F' : 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-200B,U+2011-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'}}`;
  const fonts = ['500', '700', '800', '900'].flatMap((w) => [face(w, 'hebrew'), face(w, 'latin')]).join('\n')
    + ['500', '700', '800'].map((w) => `@font-face{font-family:'RM Mono';font-weight:${w};src:url('assets/fonts/jetbrains-mono-latin-${w}-normal.woff2') format('woff2')}`).join('\n');
  return { A, src, put, icons, logo, fonts };
}

export function composeProject(o: ComposeInput): { captions: Caption[]; sfx: SfxCue[] } {
  const { A, src, put, icons, logo, fonts } = prepareFolder(o.dir, o.look);
  const images = Object.fromEntries(Object.entries(o.images ?? {}).map(([id, f], i) => [id, put(f, `img${i}`)]));

  const D = o.timing.durationMs / 1000;
  const rtl = o.language === 'he';
  const avatar = o.template.endsWith('-avatar') && !!o.presenter; const depth = styleOf(o.template) === 'depth';
  if (depth) fs.copyFileSync(path.join(RM_DIR, 'template/depth.js'), path.join(A, 'depth.js'));
  const sfx: SfxCue[] = [];
  const scenes = o.script.scenes.map((s, i) => {
    const h = sceneHtml(s, o.timing.scenes[i], { icons, rtl, media: (id) => images[id] ?? null, index: i, metric: !avatar, depth, last: i === o.script.scenes.length - 1 });
    sfx.push(...h.sfx);
    return h.html;
  });
  const captions = buildCaptions(o.script.scenes, o.timing.scenes);
  const sfxClean = (o.effects === false ? [] : sfx).filter((s) => s.at >= 0 && s.at < D - 0.2).sort((a, b) => a.at - b.at);
  const used = new Set(sfxClean.map((s) => s.sound));
  if (used.size) fs.mkdirSync(path.join(A, 'sfx'), { recursive: true });
  for (const s of used) fs.copyFileSync(path.join(src, 'sfx', `${s}.wav`), path.join(A, 'sfx', `${s}.wav`));

  // Four chapters: dots light up as the scenes that start each quarter begin.
  const starts = o.timing.scenes.map((t) => t.start / 1000);
  const marks = [0, 1, 2, 3].map((k) => starts[Math.min(starts.length - 1, Math.round((k * starts.length) / 4))]);
  const dots = `<div id="dots"><s></s>${[1, 2, 3].map((k) => `<b style="left:${14 + (k - 1) * 100.6}px;width:100.6px" data-t="${r(marks[k])}"></b>`).join('')}${marks.map((t, k) => `<i class="${k ? '' : 'on'}" style="left:${k * 100.6}px" data-t="${k ? r(t) : 0}" data-on="#6366f1"></i>`).join('')}</div>`;

  const css = fs.readFileSync(path.join(RM_DIR, 'template/style.css'), 'utf8') + (depth ? fs.readFileSync(path.join(RM_DIR, 'template/depth.css'), 'utf8') : '');

  const presenter = avatar ? (() => {
    const p = o.presenter!;
    const file = put(p.file, 'presenter');
    const d = Math.min(D, p.durationMs / 1000);
    // The face sits 465 px below the top of the stage, wherever it is in the source clip.
    const top = Math.max(910 - 1920, Math.min(120, 465 - p.faceY));
    return `<div id="stage" class="clip" data-start="0" data-duration="${r(d)}" data-track-index="0" style="background:${esc(p.strip)}"></div><video id="presenter" class="clip" src="${file}" data-start="0" data-duration="${r(d)}" data-track-index="0" muted playsinline style="top:${1010 + top}px;z-index:3;clip-path:inset(${Math.max(0, -top)}px 0 0 0)"></video><div id="seam" class="clip" data-start="0" data-duration="${r(D)}" data-track-index="0"></div>`;
  })() : '';
  // The sphere fills the lower part when there is no presenter, and takes over when a short presenter clip ends.
  const orb = !avatar || o.presenter!.durationMs < o.timing.durationMs - 300 ? `<canvas id="orb" width="1080" height="800" data-beats="${starts.slice(1).map(r).join(',') || 0}"></canvas>` : '';

  const audio: string[] = [];
  if (o.voice) audio.push(`<audio id="voice" class="clip" src="${put(o.voice, 'voice')}" data-start="0" data-duration="${r(D)}" data-track-index="5" data-volume="1"></audio>`);
  if (o.music) audio.push(`<audio id="music" class="clip" src="${put(o.music, 'music')}" data-start="0" data-duration="${r(D)}" data-track-index="6" data-volume="${o.musicVolume ?? 0.13}"></audio>`);
  // Overlapping effects go to separate lanes.
  const lanes: number[] = [];
  sfxClean.forEach((s, i) => {
    let lane = lanes.findIndex((t) => t <= s.at); if (lane < 0) { lane = lanes.length; lanes.push(0); } lanes[lane] = s.at + 0.9;
    audio.push(`<audio id="fx${i}" class="clip" src="assets/sfx/${s.sound}.wav" data-start="${r(s.at)}" data-track-index="${7 + lane}" data-volume="${s.volume ?? 0.4}"></audio>`);
  });

  const level = (o.level ?? []).map((n) => Math.round(n * 100) / 100);
  const html = `<!doctype html>
<html lang="${o.language}" data-resolution="portrait">
<head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>${esc(o.script.title)}</title>
<script src="assets/gsap.min.js"></script>
<style>
${fonts}
${css}
</style></head>
<body>
<div id="root" class="${avatar ? 't-avatar' : 't-story'}${depth ? ' depth' : ''}" dir="${rtl ? 'rtl' : 'ltr'}" data-dir="${rtl ? 'rtl' : 'ltr'}" data-composition-id="main" data-start="0" data-duration="${r(D)}" data-width="1080" data-height="1920" data-fps="30">
<div id="bg">${depth ? '<div class="blob a" data-layout-ignore></div><div class="blob b" data-layout-ignore></div>' : ''}</div><div id="bgdots" data-layout-ignore></div>${orb}
${logo}<div class="corner-l"></div><div class="corner-r"></div>${dots}
${o.aiVoice ? `<div id="ai">${rtl ? 'קול AI' : 'AI voice'}</div>` : ''}<div id="cat"><i></i><span>${rich(o.script.category)}</span></div>
${depth ? '<div id="cardglow"><div id="rim" data-layout-ignore></div></div><div id="card"><canvas id="world" width="980" height="620" data-layout-ignore></canvas><div id="flash" data-layout-ignore></div></div>' : '<div id="cardglow"></div><div id="card"><div class="grid"></div><div id="scan" data-layout-ignore></div></div>'}
${presenter}
${scenes.join('\n')}
${depth ? '<canvas id="fx" width="1080" height="1006" data-layout-ignore></canvas><canvas id="wave" width="1080" height="26" data-layout-ignore></canvas>\n' : ''}${captions.map(depth ? capWords : capHtml).join('\n')}
<div id="bar"><div></div></div>
${audio.join('\n')}
</div>
<script>window.__RM_LEVEL=${JSON.stringify(level)};</script>
${depth ? '<script src="assets/depth.js"></script>\n' : ''}<script src="assets/runtime.js"></script>
</body></html>`;
  fs.writeFileSync(path.join(o.dir, 'index.html'), paintPage(html, o.look));
  return { captions, sfx: sfxClean };
}
