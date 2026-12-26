/** Word timings for a known script: from a transcript (best), from the pauses in the recording, or estimated. */
import { wordsOf, type Script, type SceneTiming, type Timing, type Word } from './types';

const norm = (w: string) => w.normalize('NFKD').replace(/[\u0591-\u05C7]/g, '').toLowerCase()
  .replace(/[ךםןףץ]/g, (c) => ({ ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }[c]!)).replace(/[^\p{L}\p{N}]/gu, '');

function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = a.length; const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const row = [i];
    for (let j = 1; j <= n; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return 1 - prev[n] / Math.max(m, n);
}

/** Speaking weight of a word: digits and Latin letters take longer than Hebrew letters. */
const weight = (w: string) => {
  let n = 1.2;
  for (const c of w) n += /\d/.test(c) ? 2.2 : /[a-z]/i.test(c) ? 0.75 : /\p{L}/u.test(c) ? 1 : /[%₪$]/.test(c) ? 3 : 0;
  return n + (/[.!?…:]$/.test(w) ? 2.5 : /[,;–—]$/.test(w) ? 1.2 : 0);
};

/** Global alignment of script words to heard words. Returns, per script word, the index of the heard word or -1. */
export function alignWords(script: string[], heard: string[]): { map: number[]; match: number } {
  const a = script.map(norm); const b = heard.map(norm);
  const m = a.length; const n = b.length;
  const GAP = -0.45;
  const score: Float32Array[] = Array.from({ length: m + 1 }, () => new Float32Array(n + 1));
  const from: Uint8Array[] = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  for (let i = 1; i <= m; i++) { score[i][0] = i * GAP; from[i][0] = 1; }
  for (let j = 1; j <= n; j++) { score[0][j] = j * GAP; from[0][j] = 2; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const s = similarity(a[i - 1], b[j - 1]);
    const d = score[i - 1][j - 1] + (s >= 0.5 ? s * 2 - 0.5 : -1);
    const u = score[i - 1][j] + GAP; const l = score[i][j - 1] + GAP;
    if (d >= u && d >= l) { score[i][j] = d; from[i][j] = 0; } else if (u >= l) { score[i][j] = u; from[i][j] = 1; } else { score[i][j] = l; from[i][j] = 2; }
  }
  const map = new Array<number>(m).fill(-1);
  let hits = 0;
  for (let i = m, j = n; i > 0 || j > 0;) {
    const f = from[i][j];
    if (i > 0 && j > 0 && f === 0) { if (similarity(a[i - 1], b[j - 1]) >= 0.5) { map[i - 1] = j - 1; hits++; } i--; j--; } else if (i > 0 && (f === 1 || j === 0)) i--; else j--;
  }
  return { map, match: m ? hits / m : 0 };
}

/** Spread words over the span between two known times by speaking weight. */
export function spread(words: string[], start: number, end: number): Word[] {
  const total = words.reduce((n, w) => n + weight(w), 0) || 1;
  let t = start;
  return words.map((w) => { const d = ((end - start) * weight(w)) / total; const r = { text: w, start: Math.round(t), end: Math.round(t + d) }; t += d; return r; });
}

function toScenes(script: Script, words: Word[], durationMs: number): SceneTiming[] {
  let k = 0;
  const scenes = script.scenes.map((s) => { const n = wordsOf(s.narration).length; const w = words.slice(k, k + n); k += n; return w; });
  return scenes.map((w, i) => {
    // A scene starts slightly before its first word so the picture leads the voice.
    const start = i === 0 ? 0 : Math.max(0, w[0].start - 120);
    const next = scenes[i + 1];
    return { start, end: next ? Math.max(start + 400, next[0].start - 120) : durationMs, words: w };
  });
}

export function timingFromTranscript(script: Script, heard: Word[], durationMs: number, source: 'whisper' | 'provider' = 'whisper'): Timing {
  const text = script.scenes.flatMap((s) => wordsOf(s.narration));
  const { map, match } = alignWords(text, heard.map((w) => w.text));
  const words: Word[] = new Array(text.length);
  let i = 0;
  while (i < text.length) {
    if (map[i] >= 0) { const h = heard[map[i]]; words[i] = { text: text[i], start: h.start, end: Math.max(h.end, h.start + 60) }; i++; continue; }
    let j = i; while (j < text.length && map[j] < 0) j++;
    const lo = i > 0 ? words[i - 1].end : Math.max(0, heard[0]?.start ?? 0);
    const hi = j < text.length ? heard[map[j]].start : Math.min(durationMs, heard.at(-1)?.end ?? durationMs);
    spread(text.slice(i, j), lo, Math.max(hi, lo + 60 * (j - i))).forEach((w, k) => { words[i + k] = w; });
    i = j;
  }
  for (let k = 1; k < words.length; k++) { if (words[k].start < words[k - 1].start) words[k].start = words[k - 1].start + 20; if (words[k].end <= words[k].start) words[k].end = words[k].start + 60; if (words[k - 1].end > words[k].start) words[k - 1].end = Math.max(words[k - 1].start + 20, words[k].start); }
  return { source, match, durationMs, scenes: toScenes(script, words, durationMs) };
}

/** No speech recognition: walk the words along the voiced parts of the recording and snap sentence ends to its pauses. */
export function timingFromPauses(script: Script, speech: Array<{ start: number; end: number }>, durationMs: number): Timing {
  const text = script.scenes.flatMap((s) => wordsOf(s.narration));
  const parts = speech.length ? speech : [{ start: 0, end: durationMs }];
  const voiced = parts.reduce((n, p) => n + p.end - p.start, 0);
  const at = (v: number, endSide: boolean) => { let left = v; for (const [i, p] of parts.entries()) { const d = p.end - p.start; if (left < d || (endSide && left <= d) || i === parts.length - 1) return p.start + Math.min(left, d); left -= d; } return durationMs; };
  // Sentences first: each sentence end moves to the nearest pause, then words fill the sentence.
  const cum: number[] = [0]; text.forEach((w) => cum.push(cum[cum.length - 1] + weight(w)));
  const total = cum[cum.length - 1] || 1;
  const breaks: number[] = []; let v = 0; for (const p of parts.slice(0, -1)) { v += p.end - p.start; breaks.push(v); }
  const anchors: Array<{ i: number; v: number }> = [{ i: 0, v: 0 }];
  text.forEach((w, i) => {
    if (i === text.length - 1 || !/[.!?…:]["”']?$/.test(w)) return;
    const want = (cum[i + 1] / total) * voiced;
    const best = breaks.filter((b) => b > anchors[anchors.length - 1].v + 200).sort((x, y) => Math.abs(x - want) - Math.abs(y - want))[0];
    anchors.push({ i: i + 1, v: best !== undefined && Math.abs(best - want) < 1200 ? best : Math.max(want, anchors[anchors.length - 1].v + 150) });
  });
  anchors.push({ i: text.length, v: voiced });
  const words: Word[] = [];
  for (let k = 0; k < anchors.length - 1; k++) {
    const a = anchors[k]; const b = anchors[k + 1];
    for (const w of spread(text.slice(a.i, b.i), a.v, Math.max(b.v, a.v + 1))) words.push({ text: w.text, start: Math.round(at(w.start, false)), end: Math.round(at(w.end, true)) });
  }
  return { source: 'pauses', durationMs, scenes: toScenes(script, words, durationMs) };
}

/** No voice at all: reading pace with a short breath between scenes. */
export function timingEstimate(script: Script): Timing {
  let t = 0;
  const words: Word[] = [];
  for (const s of script.scenes) {
    const w = wordsOf(s.narration);
    const span = Math.max(2400, w.reduce((n, x) => n + weight(x), 0) * 68);
    words.push(...spread(w, t + 150, t + 150 + span));
    t += 150 + span + 350;
  }
  const durationMs = Math.round(t + 900);
  return { source: 'estimate', durationMs, scenes: toScenes(script, words, durationMs) };
}
