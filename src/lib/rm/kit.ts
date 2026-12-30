/**
 * What else comes out of one finished video, on this computer and at no cost: carousel pictures from the
 * same scenes, a PDF of them for LinkedIn, and a second opening that starts from the strongest moment.
 */
import { paint, paintPage, type Look } from './look';
import fs from 'node:fs';
import path from 'node:path';
import { FFMPEG, run } from '../media/ffmpeg';
import { hyperframes } from './render';
import { esc, rich, sceneHtml } from './scenes';
import { prepareFolder, RM_DIR } from './template';
import { styleOf, type Scene, type Script, type TemplateId, type Timing, type VisualType } from './types';

export const SLIDE = { width: 1080, height: 1350 } as const;
const SECONDS = 4; // every slide is a still from its own four seconds, taken when everything is in place

/** As much of the narration as a slide can carry: whole sentences, and never more than about four lines. */
export function slideText(s: string, max = 170): string {
  const t = s.replace(/\s+/g, ' ').trim(); if (t.length <= max) return t;
  let out = '';
  for (const x of t.match(/[^.!?…]+[.!?…]*\s*/g) ?? [t]) { if ((out + x).trim().length > max) break; out += x; }
  return out.trim() || `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

export function composeSlides(o: { dir: string; script: Script; language: 'he' | 'en'; look?: Look | null; images?: Record<string, string>; accent?: string }) {
  const { put, icons, logo, fonts } = prepareFolder(o.dir, o.look);
  const images = Object.fromEntries(Object.entries(o.images ?? {}).map(([id, f], i) => [id, put(f, `img${i}`)]));
  const rtl = o.language === 'he'; const n = o.script.scenes.length;
  const slides = o.script.scenes.map((s: Scene, i) => {
    const from = i * SECONDS; const cover = i === 0;
    // No spoken words here, so everything that waits for its word comes in by itself. Never index 0: the first scene also has to finish coming in.
    const h = sceneHtml(s, { start: from * 1000, end: (from + SECONDS) * 1000, words: [] }, { icons, rtl, media: (id) => images[id] ?? null, index: i + 1, metric: !cover });
    const text = cover ? o.script.post.title || o.script.title : slideText(s.narration);
    const dots = Array.from({ length: n }, (_, k) => `<i${k === i ? ' class="on"' : ''}></i>`).join('');
    return `<div class="slide${cover ? ' cover' : ''}">${h.html}
<div class="txt clip" id="t${i}" data-start="${from}" data-duration="${SECONDS}" data-track-index="4"><div class="fit" data-max="${cover ? 92 : 58}" data-min="${cover ? 44 : 30}">${rich(text)}</div></div>
<div class="foot clip" id="f${i}" data-start="${from}" data-duration="${SECONDS}" data-track-index="5"><div class="pips">${dots}</div>${i < n - 1 ? `<span>${rtl ? 'להחליק' : 'Swipe'}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${rtl ? 'M19 12H5m6 6-6-6 6-6' : 'M5 12h14m-6 6 6-6-6-6'}"/></svg></span>` : ''}</div></div>`;
  });
  const css = fs.readFileSync(path.join(RM_DIR, 'template/style.css'), 'utf8') + fs.readFileSync(path.join(RM_DIR, 'template/slides.css'), 'utf8');
  fs.writeFileSync(path.join(o.dir, 'index.html'), paintPage(`<!doctype html>
<html lang="${o.language}"><head><meta charset="UTF-8"><meta name="viewport" content="width=${SLIDE.width}, height=${SLIDE.height}"><title>${esc(o.script.title)}</title>
<script src="assets/gsap.min.js"></script>
<style>
${fonts}
${css}
</style></head>
<body>
<div id="root" class="t-story t-slides" dir="${rtl ? 'rtl' : 'ltr'}" data-dir="${rtl ? 'rtl' : 'ltr'}" data-composition-id="main" data-start="0" data-duration="${n * SECONDS}" data-width="${SLIDE.width}" data-height="${SLIDE.height}" data-fps="30">
<div id="bg"></div><div id="bgdots" data-layout-ignore></div>
${logo}
<div id="cardglow"></div><div id="card"><div class="grid"></div><div id="scan" data-layout-ignore></div></div>
${slides.join('\n')}
<div id="bar" hidden><div></div></div>
</div>
<script src="assets/runtime.js"></script>
</body></html>`, o.look));
  return { times: o.script.scenes.map((_, i) => i * SECONDS + SECONDS - 0.5) };
}

export async function renderSlides(o: Parameters<typeof composeSlides>[0] & { work: string; signal?: AbortSignal }): Promise<string[]> {
  const { times } = composeSlides(o); const out = path.join(o.work, 'slides'); fs.mkdirSync(out, { recursive: true });
  const r = await hyperframes(['snapshot', o.dir, '--at', times.join(','), '--no-end', '--keep', '--output', out], { signal: o.signal, timeoutMs: 10 * 60_000 });
  const files: string[] = [];
  for (const [i, t] of times.entries()) {
    const png = path.join(out, `at-${t}s.png`); const jpg = path.join(o.work, `slide-${i + 1}.jpg`);
    if (!fs.existsSync(png)) throw new Error(`slides: picture ${i + 1} was not made. ${(r.stderr || r.stdout).split('\n').filter(Boolean).slice(-4).join(' ')}`);
    await run(FFMPEG, ['-y', '-v', 'error', '-i', png, '-vf', `scale=${SLIDE.width}:${SLIDE.height}`, '-q:v', '2', '-pix_fmt', 'yuvj444p', jpg], { timeoutMs: 60_000, signal: o.signal });
    files.push(jpg);
  }
  return files;
}

/** LinkedIn shows a carousel only as a document, so the same pictures also go into a small PDF, one on a page. */
export function picturesPdf(jpegs: Buffer[], w: number = SLIDE.width, h: number = SLIDE.height): Buffer {
  const parts: Buffer[] = []; const at: number[] = []; let size = 0;
  const add = (b: Buffer | string) => { const x = typeof b === 'string' ? Buffer.from(b, 'latin1') : b; parts.push(x); size += x.length; };
  const obj = (n: number, body: () => void) => { at[n] = size; add(`${n} 0 obj\n`); body(); add('\nendobj\n'); };
  add('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => add(`<< /Type /Pages /Count ${jpegs.length} /Kids [${jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  jpegs.forEach((j, i) => {
    const p = 3 + i * 3; const draw = `q ${w} 0 0 ${h} 0 0 cm /P Do Q`;
    obj(p, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /P ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R >>`));
    obj(p + 1, () => { add(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>\nstream\n`); add(j); add('\nendstream'); });
    obj(p + 2, () => add(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  });
  const xref = size; const count = 3 + jpegs.length * 3;
  add(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts);
}

// ───────────────────────── The second opening ─────────────────────────

const PULL: Record<VisualType, number> = { counter: 6, stamp: 5.5, chart: 5, compare: 4.5, quote: 4, chat: 3.5, call: 3.5, media: 3, checklist: 2.5, cards: 2.5, flow: 2, terminal: 2, burst: 1, choice: 0, cta: 0, swarm: 5, stream: 4.5, feed: 3.5, gift: 0 };
export interface Cut { scene: number; from: number; to: number } // ms
const LONGEST = 4_600; const SHORTEST = 1_500;

/** The part of a scene that can stand at the start: from its first frame to the end of a word, up to four and a half seconds. */
export function cutOf(timing: Timing, scene: number): Cut | null {
  const t = timing.scenes[scene]; if (!t || t.end - t.start < SHORTEST) return null;
  if (t.end - t.start <= LONGEST) return { scene, from: t.start, to: Math.max(t.start + SHORTEST, t.end - 160) }; // before the scene leaves the screen
  const ends = t.words.map((w) => w.end).filter((e) => e - t.start >= SHORTEST && e - t.start <= LONGEST - 80);
  // A sentence that ends is a better place to stop than the middle of one.
  const stop = t.words.filter((w) => /[.!?…,:]$/.test(w.text)).map((w) => w.end).filter((e) => ends.includes(e)).at(-1) ?? ends.at(-1);
  return { scene, from: t.start, to: stop ? stop + 80 : t.start + LONGEST };
}
/** The strongest moment that is not already the first one: a number, a verdict, a graph. */
export function pickOpening(script: Script, timing: Timing): Cut | null {
  const n = script.scenes.length; let best: Cut | null = null; let top = 0;
  for (let i = 1; i < n - 1; i++) {
    const cut = cutOf(timing, i); if (!cut) continue; const s = script.scenes[i];
    const whole = cut.to >= timing.scenes[i].end - 200; // the whole thought fits
    const score = PULL[s.visual.type] + (whole ? 2 : 0) + (/\d/.test(s.narration) ? 1 : 0) + (i / n) * 0.8;
    if (score > top) { top = score; best = cut; }
  }
  return best;
}

/**
 * The same video with that moment in front of it. Nothing is made anew, so it fits any voice. In the 3D style the scene
 * before it is still leaving during the first third of a second: the picture (not the sound) starts after that and
 * catches up within a second, so the very first frame is clean. The presenter's half always stays with the sound.
 */
const LEAVING = 0.36;
export async function makeOpening(video: string, cut: Cut, out: string, signal?: AbortSignal, look?: Look | null, template: TemplateId = 'tech-story') {
  const a = (cut.from / 1000).toFixed(3); const clean = styleOf(template) === 'depth' ? LEAVING : 0; const face = template === 'depth-avatar'; const b = (cut.to / 1000).toFixed(3); const d = (cut.to - cut.from) / 1000;
  const whoosh = path.join(RM_DIR, 'assets', 'sfx', 'whoosh.wav');
  await run(FFMPEG, ['-y', '-v', 'error', '-i', video, '-i', whoosh, '-filter_complex', [
    `[0:v]split=${face ? 3 : 2}[v1][v2]${face ? '[v3]' : ''}`, '[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[a1][a2]',
    // The progress line at the bottom belongs to the full video, so it is hidden in the moment in front.
    `[v1]trim=${(cut.from / 1000 + clean).toFixed(3)}:${b},setpts=PTS-STARTPTS,${clean ? `setpts='if(lt(T,${clean * 2}),PTS*1.5,PTS+${clean}/TB)',fps=30${face ? '[up]' : ','}` : ''}${face ? `;[v3]trim=${a}:${b},setpts=PTS-STARTPTS,fps=30,crop=iw:ih*852/1920:0:ih*1068/1920[low];[up][low]overlay=0:main_h*1068/1920,` : ''}drawbox=x=0:y=ih-10:w=iw:h=10:color=${paint('#dcd9fb', look).replace('#', '0x')}:t=fill,fps=30,format=yuv420p[t]`,
    `[a1]atrim=${a}:${b},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=${Math.max(0, d - 0.12).toFixed(3)}:d=0.12[ta]`,
    '[v2]fps=30,format=yuv420p[f]', '[t][ta][f][a2]concat=n=2:v=1:a=1[v][m]',
    `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.5,adelay=${Math.max(0, Math.round(d * 1000) - 140)}:all=1[w]`, '[m][w]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.94[a]',
  ].join(';'), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { timeoutMs: 20 * 60_000, signal });
}
