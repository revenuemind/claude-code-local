/** Caption chunks: 1–4 words, broken at punctuation and pauses, one highlighted word per chunk where the script asks for it. */
import type { Scene, SceneTiming, Word } from './types';

export interface Caption { start: number; end: number; words: Array<{ text: string; hl: boolean; /** When it is spoken, ms. */ at: number }> }

const MAX_CHARS = 26;
const MAX_WORDS = 5;
const bare = (w: string) => w.replace(/[^\p{L}\p{N}%₪$+]/gu, '').toLowerCase();
/** Hebrew one-letter prefixes (ב, ל, ה…) and a hyphen should not stop a match. */
export const sameWord = (a: string, b: string) => {
  const x = bare(a); const y = bare(b);
  return !!x && !!y && (x === y || (x.length > 3 && y.length > 2 && x.endsWith(y) && x.length - y.length <= 2 && /^[בהוכלמש]+$/.test(x.slice(0, x.length - y.length))));
};

const chars = (ws: Word[]) => ws.reduce((n, w) => n + w.text.length + 1, -1);

/** Split a clause into the fewest chunks that fit, as even in length as possible, so no word is left alone. */
function balanced(ws: Word[]): Word[][] {
  const n = ws.length;
  const best: Array<{ cost: number; parts: number; from: number }> = [{ cost: 0, parts: 0, from: -1 }];
  for (let j = 1; j <= n; j++) {
    best[j] = { cost: Infinity, parts: Infinity, from: j - 1 };
    for (let i = Math.max(0, j - MAX_WORDS); i < j; i++) {
      const len = chars(ws.slice(i, j));
      if (len > MAX_CHARS && j - i > 1) continue;
      const parts = best[i].parts + 1; const cost = best[i].cost + len * len;
      if (parts < best[j].parts || (parts === best[j].parts && cost < best[j].cost)) best[j] = { cost, parts, from: i };
    }
  }
  const out: Word[][] = [];
  for (let j = n; j > 0; j = best[j].from) out.unshift(ws.slice(best[j].from, j));
  return out;
}

export function buildCaptions(scenes: Scene[], timing: SceneTiming[]): Caption[] {
  const out: Caption[] = [];
  scenes.forEach((scene, i) => {
    const t = timing[i];
    const hl = scene.emphasis.flatMap((e) => e.split(/\s+/)).filter(Boolean);
    const emit = (ws: typeof t.words) => out.push({ start: ws[0].start, end: ws[ws.length - 1].end, words: ws.map((w) => ({ text: w.text, hl: hl.some((h) => sameWord(w.text, h)), at: w.start })) });
    let clause: typeof t.words = [];
    t.words.forEach((w, k) => {
      clause.push(w);
      const next = t.words[k + 1];
      if (!next || /[.!?…:,;–—]["”']?$/.test(w.text) || next.start - w.end > 260) { balanced(clause).forEach(emit); clause = []; }
    });
  });
  // A flash of a chunk ("לפני,") joins its neighbour when the two fit on one pill and no sentence ends between them.
  for (let i = 0; i < out.length - 1; i++) {
    const a = out[i]; const b = out[i + 1];
    const short = b.start - a.start < 750 || b.end - b.start < 550;
    if (short && !/[.!?…]["”']?$/.test(a.words[a.words.length - 1].text) && b.start - a.end < 300 && chars([...a.words, ...b.words].map((w) => ({ text: w.text, start: 0, end: 0 }))) <= MAX_CHARS) {
      a.words.push(...b.words); a.end = b.end; out.splice(i + 1, 1); i--;
    }
  }
  // Captions stay up until the next one, unless there is a real silence.
  out.forEach((c, i) => {
    const next = out[i + 1];
    c.end = next ? Math.min(next.start, c.end + 700) : c.end + 500;
    if (c.end - c.start < 320) c.end = next ? Math.min(next.start, c.start + 320) : c.start + 320;
  });
  if (out[0]) out[0].start = 0; // the hook is readable from the first frame
  return out;
}
