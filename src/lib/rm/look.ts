/**
 * The look of a client: a logo or a name, and two colors. The video template is drawn in RevenueMind's indigo and
 * cyan; for another client every one of those shades turns to the client's hue and keeps its lightness, so text
 * stays exactly as readable. Green, red and yellow mean "good", "bad" and "careful" and stay as they are.
 */
export interface Look { /** Written instead of a logo when there is none. */ name?: string; logo?: string | null; primary?: string | null; accent?: string | null }

type Rgb = [number, number, number]; type Lch = [number, number, number];
const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const gam = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
export const hexRgb = (h: string): Rgb => { const x = h.length === 4 ? [...h.slice(1)].map((c) => c + c).join('') : h.slice(1, 7); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as Rgb; };
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
export function toLch(c: Rgb): Lch {
  const [r, g, b] = c.map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; const q = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, q), ((Math.atan2(q, a) * 180) / Math.PI + 360) % 360];
}
function raw([L, C, H]: Lch): Rgb {
  const a = C * Math.cos((H * Math.PI) / 180); const q = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * q) ** 3; const m = (L - 0.1055613458 * a - 0.0638541728 * q) ** 3; const s = (L - 0.0894841775 * a - 1.291485548 * q) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** The nearest color of that hue and lightness that a screen can show. */
function toRgb([L, C, H]: Lch): Rgb { let c = C; for (let i = 0; i < 40; i++) { const x = raw([L, c, H]); if (x.every((v) => v >= -0.0005 && v <= 1.0005)) return x.map((v) => gam(Math.min(1, Math.max(0, v)))) as Rgb; c *= 0.93; } return raw([L, 0, H]).map((v) => gam(Math.min(1, Math.max(0, v)))) as Rgb; }

const INDIGO = toLch(hexRgb('#6366f1')); const CYAN = toLch(hexRgb('#22d3ee'));
const lum = (c: Rgb) => { const [r, g, b] = c.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [lum(hexRgb(a)), lum(hexRgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** One color of the template in the client's colors. */
export function shade(c: Rgb, look: Look): Rgb {
  if (!look.primary) return c;
  const [L, C, H] = toLch(c); if (C < 0.008) return c;
  const main = H >= 232 && H < 335; const side = H >= 190 && H < 232; if (!main && !side) return c;
  const to = toLch(hexRgb(side ? look.accent || look.primary : look.primary)); const from = side ? CYAN : INDIGO;
  // Violet stays a step away from indigo, so a gradient is still a gradient.
  const turned: Lch = [L, C * Math.min(1.15, to[1] / from[1]), (to[2] + (H - from[2]) * 0.5 + 360) % 360];
  // The same lightness is not always the same brightness to the eye: correct it, so that contrast does not drop.
  const want = lum(c); let lo = 0; let hi = 1; for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (lum(toRgb([mid, turned[1], turned[2]])) < want) lo = mid; else hi = mid; }
  return toRgb([(lo + hi) / 2, turned[1], turned[2]]);
}
/** Every color written in a page or a style sheet. */
export function paint(text: string, look?: Look | null): string {
  if (!look?.primary) return text;
  return text
    .replace(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g, (h) => toHex(shade(hexRgb(h), look)))
    .replace(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/g, (m, r, g, b) => `${m.startsWith('rgba') ? 'rgba' : 'rgb'}(${shade([+r, +g, +b], look).map(Math.round).join(', ')}`);
}
/** A whole page: only its styles and its tags. What the video says is never touched, also when it says "#005". */
export const paintPage = (html: string, look?: Look | null) => (look?.primary ? html.replace(/<style>[\s\S]*?<\/style>|<[a-zA-Z][^>]*>/g, (x) => paint(x, look)) : html);
/** The sphere of dots is drawn by a program, which takes its colors from here. */
export function orbOf(look?: Look | null): { rgb: string; h: number; s: number } {
  const base: Rgb = [99, 102, 241]; if (!look?.primary) return { rgb: base.join(','), h: 238, s: 82 };
  const c = shade(base, look).map(Math.round) as Rgb; const [r, g, b] = c.map((v) => v / 255); const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min; const l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { rgb: c.join(','), h: Math.round(h * 60), s: Math.round(!d ? 0 : (d / (1 - Math.abs(2 * l - 1))) * 100) };
}
