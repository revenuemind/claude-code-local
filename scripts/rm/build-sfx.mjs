/** Dev-only: synthesise the interface sounds into rm/assets/sfx/*.wav (no samples, no licences). */
import fs from 'node:fs';
const SR = 44100;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
function lp(x, f) { let y = 0; return x.map((v, i) => { const c = typeof f === 'function' ? f(i / SR) : f; const k = 1 - Math.exp((-2 * Math.PI * c) / SR); y += k * (v - y); return y; }); }
function hp(x, f) { const l = lp(x, f); return x.map((v, i) => v - l[i]); }
const make = (sec, fn) => Array.from({ length: Math.round(sec * SR) }, (_, i) => fn(i / SR, i));
const sine = (fn) => { let p = 0; return (t) => { p += (2 * Math.PI * fn(t)) / SR; return Math.sin(p); }; };
const S = {
  pop() { const o = sine((t) => 320 + 520 * Math.exp(-t / 0.018)); return make(0.16, (t) => o(t) * env(t, 0.002, 0.035)); },
  whoosh() { const n = make(0.55, () => rnd()); const l = hp(lp(n, (t) => 300 + 3800 * Math.sin(Math.PI * Math.min(1, t / 0.5)) ** 2), 220); return l.map((v, i) => { const t = i / SR; return v * Math.sin(Math.PI * Math.min(1, t / 0.55)) ** 1.6 * 1.5; }); },
  ding() { const a = sine(() => 1318.5); const b = sine(() => 1975.5); const c = sine(() => 2637); return make(0.75, (t) => (a(t) * 0.6 + b(t) * 0.35 * Math.exp(-t / 0.2) + c(t) * 0.15 * Math.exp(-t / 0.1)) * env(t, 0.003, 0.2)); },
  alert() { const a = sine((t) => (t < 0.11 ? 587 : 440)); const b = sine((t) => (t < 0.11 ? 1174 : 880)); return make(0.34, (t) => (a(t) + 0.35 * b(t)) * 0.6 * (t < 0.11 ? env(t, 0.004, 0.12) : env(t - 0.11, 0.004, 0.08))); },
  thud() { const o = sine((t) => 48 + 120 * Math.exp(-t / 0.03)); const n = lp(make(0.45, () => rnd()), 900); return make(0.45, (t, i) => o(t) * env(t, 0.002, 0.13) + n[i] * 1.6 * env(t, 0.001, 0.03)); },
  type() { const n = hp(make(0.5, () => rnd()), 1800); const hits = [0, 0.062, 0.118, 0.19, 0.247, 0.318, 0.371, 0.44]; return n.map((v, i) => { const t = i / SR; let e = 0; hits.forEach((h, k) => { if (t >= h) e += Math.exp(-(t - h) / 0.006) * (0.6 + 0.4 * ((k * 37) % 10) / 10); }); return v * e * 0.55; }); },
  tick() { const o = sine(() => 1900); return make(0.06, (t) => o(t) * env(t, 0.001, 0.01)); },
  riser() { const n = lp(make(1.1, () => rnd()), (t) => 400 + 5200 * (t / 1.1) ** 2); const o = sine((t) => 180 + 420 * (t / 1.1) ** 1.5); return n.map((v, i) => { const t = i / SR; return (v * 1.1 + o(t) * 0.35) * (t / 1.1) ** 1.4 * (t > 1.05 ? (1.1 - t) / 0.05 : 1); }); },
};
for (const [name, fn] of Object.entries(S)) {
  const x = fn(); const m = Math.max(...x.map(Math.abs)); const n = x.length; const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, (v / m) * 0.85 * Math.min(1, (n - i) / 200))) * 32767), 44 + i * 2));
  fs.writeFileSync(new URL(`../../rm/assets/sfx/${name}.wav`, import.meta.url), b);
}
