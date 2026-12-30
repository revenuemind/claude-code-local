/**
 * Scene visuals → HTML. Every element that appears carries data-at (seconds from
 * the start of the film) and data-in (how it appears); rm/template/runtime.js
 * turns those into one GSAP timeline. Sound cues are returned next to the markup
 * so the picture and the sound can never drift apart.
 */
import type { Scene, SceneTiming, Visual } from './types';
import { sameWord } from './captions';

export type Sfx = 'pop' | 'whoosh' | 'ding' | 'alert' | 'thud' | 'type' | 'tick' | 'riser';
export interface SfxCue { sound: Sfx; at: number; volume?: number }
export interface SceneHtml { html: string; sfx: SfxCue[] }
export interface SceneCtx { icons: Record<string, string>; rtl: boolean; media: (assetId: string) => string | null; index: number; metric: boolean; /** The style with depth: the scene stays a moment longer, so that two scenes meet in one move, and its parts come in sooner. */ depth?: boolean; last?: boolean }

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Escape, and isolate Latin words and numbers so they keep their order inside Hebrew text. */
export function rich(s: string): string {
  const token = /(?:(?<![\u0590-\u05FF])[+\-~])?[$€₪#@]?[A-Za-z0-9](?:[A-Za-z0-9.,:/+_&'’-]*[A-Za-z0-9])?[%₪$€+]?/g;
  let out = ''; let last = 0;
  const runs: Array<[number, number]> = [];
  for (const m of s.matchAll(token)) {
    const a = m.index!; const b = a + m[0].length;
    const prev = runs[runs.length - 1];
    if (prev && /^ +$/.test(s.slice(prev[1], a)) && /[A-Za-z]/.test(s.slice(prev[0], prev[1])) && /[A-Za-z0-9]/.test(m[0])) prev[1] = b;
    else runs.push([a, b]);
  }
  for (const [a, b] of runs) { out += esc(s.slice(last, a)) + `<bdi dir="ltr">${esc(s.slice(a, b))}</bdi>`; last = b; }
  return out + esc(s.slice(last));
}

const HEB = /[\u0590-\u05FF]/;
/** "45%" stays glued and left-to-right; "45 דק׳" reads right-to-left with the number first. */
const withUnit = (value: string, unit: string) => (HEB.test(unit) ? `<bdi dir="ltr">${esc(value)}</bdi>&nbsp;${esc(unit)}` : `<bdi dir="ltr">${esc(value + unit)}</bdi>`);
const r = (n: number) => Math.round(n * 1000) / 1000;

/** What the scene feels like: the space around it takes this color in the style with depth. */
export function toneOf(v: Visual): string {
  if (v.type === 'stamp' || v.type === 'counter' || v.type === 'swarm') return v.tone;
  if (v.type === 'stream') return v.block ? 'good' : v.tone;
  if (v.type === 'call') return v.state === 'missed' ? 'bad' : v.state === 'answered' ? 'good' : 'neutral';
  if (v.type === 'burst') return v.fail ? 'bad' : 'neutral';
  if (v.type === 'gift' || v.type === 'cta') return 'accent';
  return 'neutral';
}

export function sceneHtml(scene: Scene, t: SceneTiming, ctx: SceneCtx): SceneHtml {
  const start = t.start / 1000; const end = t.end / 1000; const dur = end - start;
  const sfx: SfxCue[] = [];
  const ic = (name: string, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ctx.icons[name] ?? ctx.icons.sparkles}</svg>`;

  /** When a cue is spoken; null when the narration does not contain it. */
  const spoken = (cue: string | undefined, after = -1): number | null => {
    if (!cue) return null;
    const want = cue.split(/\s+/).filter(Boolean);
    for (let i = 0; i < t.words.length; i++) {
      if (t.words[i].start / 1000 <= after) continue;
      if (want.every((w, k) => t.words[i + k] && sameWord(t.words[i + k].text, w))) return t.words[i].start / 1000;
    }
    return null;
  };
  /** The last time a word is said: "a guide" is named first, and only then asked for. */
  const asked = (cue: string): number | null => { let s: number | null = null; for (let n = spoken(cue); n !== null; n = spoken(cue, n)) s = n; return s; };
  /** Appearance times for a list: on the spoken cue when there is one, else evenly over the first part of the scene. */
  const times = (cues: Array<string | undefined>, opts: { from?: number; share?: number } = {}): number[] => {
    const first = start + (opts.from ?? 0.35) * (ctx.depth ? 0.45 : 1);
    const lastOk = Math.max(first + 0.1, end - 0.9);
    const span = Math.max(0, Math.min((dur - 0.9) * (opts.share ?? 0.62), 0.95 * (cues.length - 1)));
    const even = cues.map((_, i) => first + (cues.length > 1 ? (span * i) / (cues.length - 1) : 0));
    let prev = -1;
    return cues.map((c, i) => {
      const s = spoken(c, prev);
      let at = s !== null ? Math.max(start + 0.15, s - 0.12) : even[i];
      at = Math.min(lastOk, Math.max(at, prev + (i ? 0.16 : 0)));
      prev = at;
      return r(at);
    });
  };
  // The first frame is the hook and the thumbnail: whatever opens the first scene is already on screen.
  const at = (time: number, kind: string, extra = '') => `data-at="${r(time)}" data-in="${ctx.index === 0 && time <= start + 0.45 ? 'none' : kind}"${extra}`;

  const tail = ctx.depth && !ctx.last ? 0.3 : 0; const lane = ctx.depth && ctx.index % 2 ? 40 : 0;
  const canvas = (kind: string, p: object) => `<canvas class="fxc" width="900" height="620" data-fx="${kind}" data-from="${r(start)}" data-to="${r(end + tail)}" data-p="${esc(JSON.stringify(p))}" data-layout-ignore></canvas>`;
  const body = build(scene.visual);
  sfx.push({ sound: 'whoosh', at: Math.max(0, start - 0.08), volume: ctx.index === 0 ? 0.5 : 0.4 });
  const metric = ctx.metric && scene.metric
    ? `<div class="metric clip" id="m${ctx.index}" data-start="${r(start)}" data-duration="${r(dur)}" data-track-index="3"><div class="metric-in" ${at(start + 0.5, 'up')}><b dir="${HEB.test(scene.metric.value) ? 'rtl' : 'ltr'}">${rich(scene.metric.value)}</b><span>${rich(scene.metric.label)}</span></div></div>` : '';
  return {
    html: `<div class="heading clip" id="h${ctx.index}" data-start="${r(start)}" data-duration="${r(dur)}" data-track-index="2"><div class="pill fit" data-max="50" data-min="30" ${at(start, ctx.index === 0 ? 'none' : 'pill')}>${rich(scene.heading)}</div></div>
<section class="scene clip v-${scene.visual.type}" id="s${ctx.index}" data-start="${r(start)}" data-duration="${r(dur + tail)}" data-track-index="${1 + lane}" data-tone="${toneOf(scene.visual)}"><div class="scene-in" data-scene-in="${r(start)}" data-scene-out="${r(end)}">${body}</div></section>
${metric}`,
    sfx,
  };

  function build(v: Visual): string {
    switch (v.type) {
      case 'terminal': {
        const ts = times(v.lines.map((l) => l.cue), { share: 0.7 });
        ts.forEach((x) => sfx.push({ sound: 'type', at: x, volume: 0.35 }));
        return `<div class="window"><div class="bar"><i></i><i></i><i></i><span dir="ltr">${esc(v.title)}</span></div><div class="tl">${v.lines.map((l, i) => {
          const rtl = HEB.test(l.text);
          return `<div class="line ${l.tone}${rtl ? ' he' : ''}" dir="${rtl ? 'rtl' : 'ltr'}"><em ${at(ts[i], 'fade')}>${i === 0 && !rtl ? '$' : rtl ? '‹' : '›'}</em><span class="fit" data-max="${rtl ? 40 : 34}" data-min="24" ${at(ts[i], rtl ? 'type-rtl' : 'type', ` data-dur="${r(Math.min(0.75, 0.1 + l.text.length * 0.018))}"`)}>${rtl ? rich(l.text) : esc(l.text)}</span></div>`;
        }).join('')}</div>${v.progress ? `<div class="track"><div class="fill" ${at(ts[0] + 0.2, 'grow', ` data-dur="${r(Math.max(0.8, end - ts[0] - 1))}"`)}></div></div>` : ''}</div>${v.icon ? `<div class="tile corner" ${at(start + 0.3, 'pop')}>${ic(v.icon)}</div>` : ''}`;
      }
      case 'counter': {
        // The count starts early, so the card is never empty, and lands when the number is spoken.
        const said = spoken(v.cue) ?? start + 1.3;
        const from = r(start + 0.25);
        const d = r(Math.max(0.7, Math.min(said + 0.15, end - 0.7) - from));
        sfx.push({ sound: 'riser', at: from, volume: 0.35 }, { sound: 'ding', at: from + d, volume: 0.4 });
        const dec = Number.isInteger(v.to) ? 0 : 1;
        return `<div class="big ${v.tone}">${v.icon ? `<div class="halo" ${at(start + 0.1, 'pop')}>${ic(v.icon)}</div>` : ''}
<div class="num" dir="${HEB.test(v.suffix) || HEB.test(v.prefix) ? 'rtl' : 'ltr'}" ${at(from - 0.15, 'up')}><span class="suf">${esc(v.prefix)}</span><span data-count="${v.from},${v.to},${dec}" data-from="${r(from)}" data-dur="${d}">${v.to.toFixed(dec)}</span><span class="suf">${esc(v.suffix)}</span></div>
<div class="lab fit" data-max="50" data-min="32" ${at(start + 0.25, 'up')}>${rich(v.label)}</div>${v.note ? `<div class="note" ${at(from + d, 'up')}>${rich(v.note)}</div>` : ''}</div>`;
      }
      case 'cards': {
        const ts = times(v.items.map((c) => c.cue));
        ts.forEach((x) => sfx.push({ sound: 'pop', at: x, volume: 0.5 }));
        return `<div class="cards n${v.items.length}">${v.items.map((c, i) => `<div class="card ${c.tone}" ${at(ts[i], 'pop')}><div class="tile">${ic(c.icon)}</div><div class="ct"><b class="fit" data-max="44" data-min="28">${rich(c.title)}</b>${c.text ? `<span>${rich(c.text)}</span>` : ''}</div></div>`).join('')}</div>`;
      }
      case 'checklist': {
        const ts = times(v.items.map((c) => c.cue), { from: v.title ? 0.55 : 0.35 });
        ts.forEach((x, i) => sfx.push({ sound: v.items[i].ok ? 'ding' : 'alert', at: x + 0.12, volume: 0.32 }));
        return `<div class="list">${v.title ? `<h3 ${at(start + 0.15, 'up')}>${rich(v.title)}</h3>` : ''}${v.items.map((c, i) => `<div class="row ${c.ok ? 'good' : 'bad'}" ${at(ts[i], 'side')}><i ${at(ts[i] + 0.12, 'pop')}>${ic(c.ok ? 'check' : 'x')}</i><span class="fit" data-max="44" data-min="30">${rich(c.text)}</span></div>`).join('')}</div>`;
      }
      case 'flow': {
        const ts = times(v.nodes.map((c) => c.cue), { share: 0.6 });
        ts.forEach((x) => sfx.push({ sound: 'pop', at: x, volume: 0.45 }));
        return `<div class="flow n${v.nodes.length}">${v.nodes.map((n, i) => `${i ? `<div class="wire"><div class="wl" ${at(ts[i] - 0.15, 'wire')}></div><b class="dot" data-loop="${r(ts[i] + 0.25)},${r(end)}"></b></div>` : ''}<div class="slot"><div class="ghost"></div><div class="node ${n.tone}" ${at(ts[i], 'pop')}><div class="tile">${ic(n.icon)}</div><span>${rich(n.label)}</span></div></div>`).join('')}</div>${v.note ? `<div class="note mid" ${at(ts[ts.length - 1] + 0.45, 'up')}>${rich(v.note)}</div>` : ''}`;
      }
      case 'compare': {
        const a = start + 0.3; const b = r(Math.min(end - 1.2, Math.max(a + 0.7, (spoken(v.cue) ?? start + dur * 0.45) - 0.1)));
        sfx.push({ sound: 'alert', at: a + 0.1, volume: 0.25 }, { sound: 'ding', at: b + 0.1, volume: 0.4 });
        const col = (side: 'before' | 'after', t0: number) => `<div class="col ${side}" ${at(t0, side === 'before' ? 'side' : 'side-l')}><h4 class="fit" data-max="42" data-min="28">${ic(side === 'before' ? 'circle-x' : 'circle-check')}<span>${rich(v[side].title)}</span></h4>${v[side].items.map((x, i) => `<p ${at(t0 + 0.2 + i * 0.16, 'up')}>${rich(x)}</p>`).join('')}</div>`;
        return `<div class="compare">${col('before', a)}${col('after', b)}</div>`;
      }
      case 'chat': {
        const ts = times(v.messages.map((m) => m.cue), { from: 0.4, share: 0.66 });
        ts.forEach((x) => sfx.push({ sound: 'pop', at: x, volume: 0.45 }));
        return `<div class="chat"><div class="chead" ${at(start + 0.1, 'fade')}><div class="tile sm">${ic(v.icon)}</div><b>${rich(v.name)}</b><small>${ctx.rtl ? 'מחובר' : 'online'}</small></div>${v.messages.map((m, i) => `<div class="msg ${m.from}" ${at(ts[i], m.from === 'us' ? 'side-l' : 'side')}>${rich(m.text)}</div>`).join('')}</div>`;
      }
      case 'call': {
        const s = start + 0.15;
        if (v.state !== 'answered') sfx.push({ sound: 'alert', at: s, volume: 0.35 }, { sound: 'alert', at: s + 0.9, volume: 0.3 }); else sfx.push({ sound: 'ding', at: s, volume: 0.4 });
        const ts = times(v.transcript.map(() => undefined), { from: 1 });
        ts.forEach((x) => sfx.push({ sound: 'pop', at: x, volume: 0.35 }));
        const bars = Array.from({ length: 27 }, (_, i) => `<i data-wave="${i}"></i>`).join('');
        return `<div class="call ${v.state}" data-live="${r(start)},${r(end)}"><div class="ring" ${at(s, 'pop')}>${v.state === 'ringing' ? '<u></u><u></u>' : ''}<div class="face">${ic(v.state === 'missed' ? 'phone-missed' : v.state === 'answered' ? 'phone-call' : 'phone-incoming')}</div></div><b class="fit" data-max="58" data-min="36" ${at(s + 0.1, 'up')}>${rich(v.name)}</b><span class="st" ${at(s + 0.22, 'up')}>${rich(v.status)}</span>${v.state === 'answered' ? `<div class="wave" ${at(s + 0.35, 'fade')}>${bars}</div>` : ''}${v.transcript.map((x, i) => `<p ${at(ts[i], 'up')}>${rich(x)}</p>`).join('')}</div>`;
      }
      case 'stamp': {
        const s = r(Math.max(start + 0.35, Math.min(end - 0.9, (spoken(v.cue) ?? start + dur * 0.4) - 0.05)));
        sfx.push({ sound: 'thud', at: s, volume: 0.7 });
        return `<div class="stampw ${v.tone}"><div class="tile xl" ${at(start + 0.1, 'pop')}>${ic(v.icon)}</div>${v.label ? `<b class="under fit" data-max="50" data-min="32" ${at(start + 0.25, 'up')}>${rich(v.label)}</b>` : ''}<div class="stamp fit" data-max="138" data-min="70" ${at(s, 'stamp')}>${rich(v.text)}</div></div>`;
      }
      case 'quote': {
        const words = v.text.split(/\s+/);
        const hl = (v.highlight ?? '').split(/\s+/).filter(Boolean);
        const step = Math.min(0.12, (dur * 0.5) / words.length);
        return `<div class="quote"><p class="fit" data-max="104" data-min="52">${words.map((w, i) => `<span class="qw${hl.some((h) => sameWord(w, h)) ? ' hl' : ''}" ${at(start + 0.12 + i * step, 'word')}>${rich(w)}</span>`).join(' ')}</p></div>`;
      }
      case 'burst': {
        const c = start + 0.05; const o = ctx.index === 0 ? start : c + 0.35;
        const q = v.query ? r(Math.max(o + 0.9, start + dur * 0.5)) : 0;
        sfx.push({ sound: 'pop', at: c, volume: 0.6 }, { sound: 'whoosh', at: o, volume: 0.45 });
        if (v.query) { sfx.push({ sound: 'type', at: q + 0.15, volume: 0.4 }); if (v.fail) sfx.push({ sound: 'alert', at: q + 1.05, volume: 0.5 }); }
        const n = v.icons.length;
        return `<div class="burst${v.query ? ' q' : ''}">${v.icons.map((name, i) => {
          const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
          return `<div class="orbit" style="--x:${Math.round(Math.cos(ang) * 340)}px;--y:${Math.round(Math.sin(ang) * 178)}px"><div class="tile" data-burst="${r(o + i * 0.035)}" data-x="${Math.round(-Math.cos(ang) * 340)}" data-y="${Math.round(-Math.sin(ang) * 178)}">${ic(name)}</div></div>`;
        }).join('')}<div class="tile xl core" ${at(c, 'pop')}>${ic(v.center)}</div>${v.query ? `<div class="search${v.fail ? ' fail' : ''}" ${at(q, 'up')}${v.fail ? ` data-shake="${r(q + 1.05)}"` : ''}>${ic('search')}<span class="fit" data-max="44" data-min="28" ${at(q + 0.15, ctx.rtl ? 'type-rtl' : 'type', ' data-dur="0.8"')}>${rich(v.query)}</span>${v.fail ? `<i ${at(q + 1.05, 'pop')}>${ic('x')}</i>` : ''}</div>` : ''}</div>`;
      }
      case 'chart': {
        const ts = times(v.bars.map((b) => b.cue), { from: 0.4 });
        ts.forEach((x) => sfx.push({ sound: 'tick', at: x, volume: 0.45 }));
        const max = Math.max(...v.bars.map((b) => Math.abs(b.value)), 1);
        return `<div class="chart">${v.title ? `<h3 ${at(start + 0.12, 'up')}>${rich(v.title)}</h3>` : ''}<div class="bars">${v.bars.map((b, i) => `<div class="bar ${b.tone}"><div class="col2"><b ${at(ts[i] + 0.35, 'up')}>${withUnit(b.value.toLocaleString('en-US'), v.unit)}</b><div class="b" style="height:${Math.max(6, Math.round((Math.abs(b.value) / max) * 270))}px"><div ${at(ts[i], 'rise')}></div></div></div><span>${rich(b.label)}</span></div>`).join('')}</div></div>`;
      }
      case 'choice': {
        const a = start + 0.35;
        sfx.push({ sound: 'pop', at: a, volume: 0.5 }, { sound: 'pop', at: a + 0.18, volume: 0.5 }, { sound: 'ding', at: r(Math.min(end - 0.8, a + 1.2)), volume: 0.4 });
        return `<div class="choice"><h3 class="fit" data-max="62" data-min="40" ${at(start + 0.08, 'up')}>${rich(v.question)}</h3><div class="btns"><div class="btn ok" ${at(a, 'pop')} data-pulse="${r(a + 1)}">${rich(v.a)}</div><div class="btn no" ${at(a + 0.18, 'pop')} data-pulse="${r(a + 1.5)}">${rich(v.b)}</div></div><div class="hint" ${at(Math.min(end - 0.8, a + 1.2), 'up')}>${rich(v.hint)}</div></div>`;
      }
      case 'cta': {
        const b = r(Math.max(start + 0.5, Math.min(end - 1.1, (spoken(v.word) ?? start + dur * 0.35) - 0.1)));
        sfx.push({ sound: 'pop', at: b, volume: 0.55 }, { sound: 'ding', at: Math.min(end - 0.6, b + 0.7), volume: 0.45 });
        return `<div class="cta"><div class="tile xl" ${at(start + 0.08, 'pop')}>${ic(v.icon)}</div><h3 class="fit" data-max="60" data-min="38" ${at(start + 0.2, 'up')}>${rich(v.line)}</h3>${v.word ? `<div class="word fit" data-max="96" data-min="56" ${at(b, 'pop')}>${rich(v.word)}</div>` : ''}<div class="btn go" ${at(Math.min(end - 0.6, b + 0.7), 'pop')} data-pulse="${r(b + 1.4)}">${rich(v.button)}</div></div>`;
      }
      case 'swarm': {
        const c = r(Math.max(start + 0.25, Math.min(end - 1.4, (spoken(v.cue) ?? start + dur * 0.3) - 0.1))); const d = r(Math.max(0.9, Math.min(3, end - c - 0.7)));
        sfx.push({ sound: v.mode === 'gather' ? 'riser' : 'alert', at: c, volume: 0.35 }, { sound: v.mode === 'gather' ? 'ding' : 'whoosh', at: c + d * (v.mode === 'gather' ? 1 : 0.4), volume: 0.4 });
        const dec = Number.isInteger(v.count) ? 0 : 1;
        return `<div class="swarm ${v.mode} ${v.tone}">${canvas('swarm', { mode: v.mode, n: Math.round(Math.max(48, Math.min(230, v.count))), at: c, d, tone: v.tone })}${v.mode === 'gather' || v.mode === 'lose' ? `<div class="tile xl core" ${at(start + 0.05, 'pop')}>${ic(v.icon)}</div>` : `<div class="tile corner" ${at(start + 0.2, 'pop')}>${ic(v.icon)}</div>`}<div class="sum" ${at(start + 0.15, 'up')}><b dir="${HEB.test(v.suffix) || HEB.test(v.prefix) ? 'rtl' : 'ltr'}"><span class="suf">${esc(v.prefix)}</span><span data-count="0,${v.count},${dec}" data-from="${v.mode === 'gather' ? c : r(start + 0.2)}" data-dur="${v.mode === 'gather' ? r(d * 0.92) : r(Math.max(0.6, c + d * 0.8 - start - 0.2))}">${v.count.toFixed(dec)}</span><span class="suf">${esc(v.suffix)}</span></b><span class="lb">${rich(v.label)}</span></div></div>`;
      }
      case 'stream': {
        const c = r(Math.max(start + 0.35, Math.min(end - 1.3, (spoken(v.cue) ?? start + dur * 0.3) - 0.1))); const b = v.block ? r(Math.max(c + 0.5, Math.min(end - 0.8, c + 0.9))) : null;
        sfx.push({ sound: 'pop', at: start + 0.1, volume: 0.5 }, { sound: 'whoosh', at: c, volume: 0.45 }); if (b) sfx.push({ sound: 'thud', at: b, volume: 0.6 });
        const tile = (x: { icon: string; label: string }, side: string, t0: number) => `<div class="node ${side}" ${at(t0, side === 'a' ? 'side' : 'side-l')}><div class="tile">${ic(x.icon)}</div><span>${rich(x.label)}</span></div>`;
        return `<div class="stream ${v.tone}${b ? ' blocked' : ''}">${canvas('stream', { at: c, block: b, rtl: ctx.rtl, tone: v.tone })}${tile(v.from, 'a', start + 0.05)}${tile(v.to, `b${v.block ? ' good' : ''}`, start + 0.22)}${v.block ? `<div class="stamp fit" data-max="92" data-min="50" ${at(b!, 'stamp')}>${rich(v.block)}</div>` : v.count !== undefined || v.label ? `<div class="sum" ${at(c - 0.1, 'up')}>${v.count !== undefined ? `<b dir="ltr"><span data-count="0,${v.count},0" data-from="${c}" data-dur="${r(Math.max(0.6, Math.min(1.8, end - c - 0.7)))}">${v.count}</span></b>` : ''}${v.label ? `<span class="lb">${rich(v.label)}</span>` : ''}</div>` : ''}</div>`;
      }
      case 'feed': {
        const ts = times(v.items.map((m) => m.cue), { from: 0.25, share: 0.62 });
        ts.forEach((x) => sfx.push({ sound: 'pop', at: x, volume: 0.4 }));
        return `<div class="feed n${v.items.length}${v.total !== undefined || v.label ? ' withsum' : ''}">${canvas('feed', { at: r(start), n: 90 })}<div class="fhead" ${at(start + 0.05, 'fade')}><div class="tile sm">${ic(v.icon)}</div><b>${rich(v.title)}</b></div>${v.items.map((m, i) => `<div class="frow ${m.tone}" ${at(ts[i], i % 2 ? 'side-l' : 'side')}><i></i><span class="fit" data-max="38" data-min="25" dir="${HEB.test(m.text) ? 'rtl' : 'ltr'}">${rich(m.text)}</span></div>`).join('')}${v.total !== undefined || v.label ? `<div class="sum" ${at(ts[0] + 0.2, 'up')}>${v.total !== undefined ? `<b dir="ltr"><span data-count="0,${v.total},0" data-from="${r(ts[0] + 0.2)}" data-dur="${r(Math.max(0.8, end - ts[0] - 1.2))}">${v.total}</span></b>` : ''}${v.label ? `<span class="lb">${rich(v.label)}</span>` : ''}</div>` : ''}</div>`;
      }
      case 'gift': {
        const open = r(start + 0.3); const w = r(Math.max(open + 0.7, Math.min(end - 1.9, (asked(v.word) ?? start + dur * 0.4) - 0.15))); const go = r(Math.min(end - 0.9, w + 0.95));
        const it = v.items.map((_, i) => r(open + 0.45 + i * 0.18));
        sfx.push({ sound: 'riser', at: start + 0.02, volume: 0.35 }, { sound: 'pop', at: open + 0.1, volume: 0.6 }, { sound: 'type', at: w, volume: 0.4 }, { sound: 'whoosh', at: go, volume: 0.45 }, { sound: 'ding', at: go + 0.45, volume: 0.5 });
        return `<div class="giftw"><div class="gtop"><div class="book" ${at(open, 'book')}><div class="spine"></div><div class="cover">${ic(v.icon)}<b class="fit" data-max="40" data-min="24">${rich(v.title)}</b></div></div><div class="gside"><h3 class="fit" data-max="52" data-min="30" ${at(open + 0.15, 'up')}>${v.items.length ? (ctx.rtl ? 'מה מקבלים' : 'What you get') : rich(v.title)}</h3>${v.items.map((x, i) => `<p ${at(it[i], 'side')}><i>${ic('check')}</i><span class="fit" data-max="37" data-min="25">${rich(x)}</span></p>`).join('')}</div></div>
<div class="ask" ${at(w - 0.35, 'up')}><small>${ctx.rtl ? 'כתבו בתגובות' : 'Comment'}</small><b data-w="${w}"><span ${at(w, HEB.test(v.word) ? 'type-rtl' : 'type', ' data-dur="0.45"')}>${rich(v.word)}</span></b><i class="send" ${at(w - 0.2, 'pop')} data-pulse="${go}">${ic('send')}</i></div>${v.line ? `<div class="dm" ${at(go + 0.4, 'pop')}>${ic('mail')}<span>${rich(v.line)}</span></div>` : ''}</div>`;
      }
      case 'media': {
        const src = ctx.media(v.assetId);
        if (!src) return `<div class="quote"><p class="fit" data-max="90" data-min="48"><span class="qw" ${at(start + 0.1, 'word')}>${rich(v.caption ?? scene.heading)}</span></p></div>`;
        return `<div class="media"><div class="frame"><img src="${esc(src)}" alt="" data-zoom="${r(start)},${r(end)}"></div>${v.caption ? `<div class="note mid" ${at(start + 0.5, 'up')}>${rich(v.caption)}</div>` : ''}</div>`;
      }
    }
  }
}
