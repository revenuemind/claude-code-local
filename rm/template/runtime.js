/* Turns the data-* attributes that scenes.ts writes into one paused GSAP timeline. Everything shown is a function of time. */
(function () {
  const root = document.getElementById('root');
  const DURATION = Number(root.dataset.duration);
  const ORB = window.__RM_ORB || { rgb: '99,102,241', h: 238, s: 82 };
  const $$ = (q, el) => Array.from((el || document).querySelectorAll(q));
  const num = (s) => s.split(',').map(Number);

  /** Largest font size at which the element's text stays inside its box. */
  function fit(el) {
    const max = Number(el.dataset.max); const min = Number(el.dataset.min);
    let lo = min; let hi = max;
    const ok = (px) => { el.style.fontSize = px + 'px'; return el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 2; };
    if (ok(max)) return;
    while (hi - lo > 1) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    el.style.fontSize = Math.floor(lo) + 'px';
  }

  const IN = {
    none: () => {},
    fade: (tl, el, t) => tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power1.out' }, t),
    up: (tl, el, t) => tl.fromTo(el, { opacity: 0, y: 34 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out' }, t),
    pop: (tl, el, t) => tl.fromTo(el, { opacity: 0, scale: 0.55 }, { opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(1.9)' }, t),
    pill: (tl, el, t) => tl.fromTo(el, { opacity: 0, scale: 0.86, y: 14 }, { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: 'back.out(1.7)' }, t),
    word: (tl, el, t) => tl.fromTo(el, { opacity: 0, y: 40, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'back.out(1.6)' }, t),
    side: (tl, el, t) => tl.fromTo(el, { opacity: 0, x: 70 }, { opacity: 1, x: 0, duration: 0.38, ease: 'power3.out' }, t),
    'side-l': (tl, el, t) => tl.fromTo(el, { opacity: 0, x: -70 }, { opacity: 1, x: 0, duration: 0.38, ease: 'power3.out' }, t),
    wire: (tl, el, t) => tl.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 0.35, ease: 'power2.inOut' }, t),
    rise: (tl, el, t) => tl.fromTo(el, { scaleY: 0 }, { scaleY: 1, duration: 0.6, ease: 'back.out(1.3)' }, t),
    grow: (tl, el, t, d) => tl.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: d || 1, ease: 'power1.inOut' }, t),
    type: (tl, el, t, d) => tl.fromTo(el, { clipPath: 'inset(-10% 100% -10% 0%)' }, { clipPath: 'inset(-10% 0% -10% 0%)', duration: d || 0.5, ease: 'steps(' + Math.max(4, el.textContent.length) + ')' }, t),
    'type-rtl': (tl, el, t, d) => tl.fromTo(el, { clipPath: 'inset(-10% 0% -10% 100%)' }, { clipPath: 'inset(-10% 0% -10% 0%)', duration: d || 0.5, ease: 'steps(' + Math.max(4, el.textContent.length) + ')' }, t),
    book: (tl, el, t) => tl.fromTo(el, { opacity: 0, y: 120, scale: 0.6, rotation: 8 }, { opacity: 1, y: 0, scale: 1, rotation: -3, duration: 0.55, ease: 'back.out(1.5)' }, t),
    stamp: (tl, el, t) => { tl.fromTo(el, { opacity: 0, scale: 2.4, rotation: -2 }, { opacity: 1, scale: 1, rotation: -8, duration: 0.22, ease: 'power4.in' }, t - 0.12); },
  };

  // Many small things: seeded, so that every frame can be drawn alone and always comes out the same.
  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const inkOf = (tone, l) => ({ good: '52,211,153', bad: '251,90,114', warn: '251,191,36' }[tone] ? 'rgba(' + { good: '52,211,153', bad: '251,90,114', warn: '251,191,36' }[tone] + ',' : 'hsla(' + ORB.h + ',' + Math.max(40, ORB.s) + '%,' + (l || 78) + '%,');
  const FX = {
    swarm(c, t, p) {
      const n = p.n; const ink = inkOf(p.tone); const calm = inkOf('neutral');
      const chip = (x, y, s, col, a) => { c.fillStyle = col + a.toFixed(3) + ')'; c.beginPath(); c.roundRect(x - s, y - s * 0.72, s * 2, s * 1.44, s * 0.42); c.fill(); };
      if (p.mode === 'escape') {
        const yaw = -0.5 + Math.sin(t * 0.7) * 0.28; const pit = 0.32; const cx = 430; const cy = 196; const open = clamp((t - p.at) / 0.35);
        const proj = (x, y, z) => { const X = x * Math.cos(yaw) + z * Math.sin(yaw); const Z = -x * Math.sin(yaw) + z * Math.cos(yaw); const Y = y * Math.cos(pit) - Z * Math.sin(pit); const W = y * Math.sin(pit) + Z * Math.cos(pit); const k = 900 / (900 + W); return [cx + X * k, cy + Y * k, k]; };
        const B = [230, 112, 120]; const v = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x * B[0], y * B[1], z * B[2]]);
        const line = (a, b, al, w) => { const P = proj(...a); const Q = proj(...b); c.strokeStyle = (open > 0 ? ink : calm) + al + ')'; c.lineWidth = w; c.beginPath(); c.moveTo(P[0], P[1]); c.lineTo(Q[0], Q[1]); c.stroke(); };
        for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) { const same = v[i].filter((q, k) => q === v[j][k]).length; if (same !== 2) continue; if (open > 0 && v[i][0] > 0 && v[j][0] > 0) continue; line(v[i], v[j], 0.75, 3.5); }
        // The wall on the right swings open like a door.
        const o = -open * 2; const d = [[0, -1], [0, 1], [2, 1], [2, -1]].map(([w, y]) => [B[0] + Math.sin(-o) * w * B[2], y * B[1], -B[2] + Math.cos(o) * w * B[2]]); d.forEach((a, i) => line(a, d[(i + 1) % 4], 0.9, 4));
        const nx = 11; const ny = 5; const m = Math.min(n, 220);
        for (let i = 0; i < m; i++) {
          const gx = i % nx; const gy = Math.floor(i / nx) % ny; const gz = Math.floor(i / (nx * ny)); const deep = Math.max(1, Math.ceil(m / (nx * ny)) - 1);
          const jig = open ? 9 : 3; let x = (gx / (nx - 1) - 0.5) * 380 + Math.sin(t * 5 + i) * jig * 0.5; let y = (gy / (ny - 1) - 0.5) * 164 + Math.cos(t * 6 + i * 2) * jig * 0.4; let z = (gz / deep - 0.5) * 170;
          const s0 = p.at + 0.15 + p.d * 0.8 * ((nx - 1 - gx) / nx * 0.6 + rnd(i, 1) * 0.4); const q = (t - s0) / 1.15; const goes = rnd(i, 2) < 0.72;
          if (goes && q > 0) {
            if (q > 1) continue; const e = q * q * (3 - 2 * q); const k1 = clamp(q / 0.35); const k2 = clamp((q - 0.25) / 0.75);
            x = x + (B[0] + 40 - x) * k1 + k2 * k2 * (420 + rnd(i, 3) * 300); y = y * (1 - k1 * 0.6) + k2 * k2 * (rnd(i, 4) - 0.45) * 520; z = z * (1 - k1) - k2 * k2 * (420 * rnd(i, 5));
            const P = proj(x, y, z); chip(P[0], P[1], 8 * P[2] * (1 + e * 0.5), ink, 1 - clamp((q - 0.8) / 0.2)); const T = proj(x - 26 * k1 - 40 * k2, y, z); c.strokeStyle = ink + '0.35)'; c.lineWidth = 4 * P[2]; c.beginPath(); c.moveTo(T[0], T[1]); c.lineTo(P[0], P[1]); c.stroke();
          } else { const P = proj(x, y, z); chip(P[0], P[1], 7.5 * P[2], open && goes ? ink : calm, 0.45 + 0.5 * clamp((P[2] - 0.8) * 2.4)); }
        }
        return;
      }
      const cx = 450; const cy = 191; let glow = 0;
      for (let i = 0; i < n; i++) {
        const th = rnd(i, 1) * 6.2832 + t * (0.12 + rnd(i, 6) * 0.16); const R = 215 + rnd(i, 2) * 250; const z = 0.62 + rnd(i, 3) * 0.7; const s0 = p.at + p.d * 0.78 * rnd(i, 4); const q = (t - s0) / 0.6; const miss = p.mode === 'lose' && rnd(i, 5) < 0.55;
        const grow = clamp((t - p.at + 1.1) * 2.2 - rnd(i, 7));
        if (q >= 1 && !miss) { glow = Math.max(glow, 1 - (q - 1) * 2.4); continue; }
        const e = q > 0 ? q * q : 0; const pos = (f) => { const a = th + f * 1.7; const r = R * (1 - f) + 40 * f; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.56]; };
        if (miss && q > 0.45) { const u = (q - 0.45) * 0.6; if (u > 1.4) continue; const A = pos(0.2); chip(A[0] + (rnd(i, 8) - 0.5) * 60 * u, A[1] + u * u * 420, 8.5 * z, inkOf('bad'), 0.9 * (1 - clamp(u / 1.1))); continue; }
        const A = pos(e); if (e > 0.02) { const Z = pos(Math.max(0, e - 0.09)); c.strokeStyle = ink + '0.4)'; c.lineWidth = 4 * z; c.lineCap = 'round'; c.beginPath(); c.moveTo(Z[0], Z[1]); c.lineTo(A[0], A[1]); c.stroke(); }
        chip(A[0], A[1], 9 * z, q > 0 ? ink : calm, (0.35 + 0.5 * (z - 0.6)) * grow + (q > 0 ? 0.3 : 0));
      }
      if (glow > 0) { const g = c.createRadialGradient(cx, cy, 40, cx, cy, 190); g.addColorStop(0, ink + (0.55 * glow).toFixed(3) + ')'); g.addColorStop(1, ink + '0)'); c.fillStyle = g; c.fillRect(cx - 200, cy - 200, 400, 400); }
    },
    stream(c, t, p) {
      const L = [171, 170]; const R = [729, 170]; const A = p.rtl ? R : L; const B = p.rtl ? L : R; const ink = inkOf(p.tone === 'good' && p.block ? 'bad' : p.tone); const sg = Math.sign(B[0] - A[0]); const end = p.block ? 88 : 0;
      c.setLineDash([4, 14]); c.lineCap = 'round'; c.lineWidth = 4; c.strokeStyle = inkOf('neutral') + '0.4)'; c.beginPath(); c.moveTo(A[0] + sg * 96, A[1]); c.lineTo(B[0] - sg * 96, B[1]); c.stroke(); c.setLineDash([]);
      const at = (i, q) => { const h = (rnd(i, 1) - 0.5) * 210; const x0 = A[0] + sg * 70; const x1 = B[0] - sg * (62 + end * 0.6); return [x0 + (x1 - x0) * q, A[1] + Math.sin(q * Math.PI) * h]; };
      for (let i = 0; i < 60; i++) {
        const s = p.at + i * 0.085 + rnd(i, 2) * 0.05; const q = (t - s) / 0.62; if (q < 0) continue; const late = p.block && s + 0.62 > p.block;
        if (q > 1) { const u = (q - 1) * 1.5; if (u > 1) continue;
          if (late) { const P = at(i, 1); c.fillStyle = ink + (0.9 * (1 - u)).toFixed(3) + ')'; c.beginPath(); c.arc(P[0] - sg * u * (90 + rnd(i, 4) * 120), P[1] + (rnd(i, 3) - 0.5) * 160 * u + 150 * u * u, 7, 0, 6.2832); c.fill(); }
          else { c.strokeStyle = ink + (0.6 * (1 - u)).toFixed(3) + ')'; c.lineWidth = 4 * (1 - u) + 1; c.beginPath(); c.arc(B[0], B[1], 84 + u * 46, 0, 6.2832); c.stroke(); } continue; }
        for (let k = 7; k >= 0; k--) { const P = at(i, Math.max(0, q - k * 0.028)); c.fillStyle = ink + (k ? 0.36 * (1 - k / 8) : 1).toFixed(3) + ')'; c.beginPath(); c.arc(P[0], P[1], k ? 6.5 - k * 0.55 : 9, 0, 6.2832); c.fill(); }
      }
      if (p.block && t > p.block - 0.25) { const o = clamp((t - p.block + 0.25) / 0.3); const col = inkOf('good'); c.lineWidth = 7; c.strokeStyle = col + '0.95)'; const mid = sg > 0 ? Math.PI : 0; c.beginPath(); c.arc(B[0], B[1], 128, mid - 1.5 * o, mid + 1.5 * o); c.stroke(); const g = c.createRadialGradient(B[0], B[1], 60, B[0], B[1], 130); g.addColorStop(0, col + '0)'); g.addColorStop(1, col + (0.3 * o).toFixed(3) + ')'); c.fillStyle = g; c.beginPath(); c.arc(B[0], B[1], 128, 0, 6.2832); c.fill(); }
    },
    feed(c, t, p) {
      const ink = inkOf('neutral', 70);
      for (let i = 0; i < p.n; i++) { const z = 0.35 + rnd(i, 1) * 0.9; const h = 800; const y = 700 - ((rnd(i, 2) * h + (t - p.at + 2) * 120 * z) % h); const x = rnd(i, 3) * 940 - 20 + Math.sin(t * 0.8 + i) * 10; const s = 26 * z; c.strokeStyle = ink + (0.1 + 0.2 * z).toFixed(3) + ')'; c.fillStyle = ink + (0.05 + 0.05 * z).toFixed(3) + ')'; c.lineWidth = 2; c.beginPath(); c.roundRect(x - s, y - s * 0.6, s * 2, s * 1.2, s * 0.4); c.fill(); c.stroke(); }
    },
  };

  const draws = [];
  const D = window.__RM_DEPTH ? window.__RM_DEPTH({ $$, num, rnd, clamp, inkOf, ORB, DURATION, draws }) : null;
  if (D) Object.assign(IN, D.IN);
  function build() {
    $$('.fit').forEach(fit);
    if (D) D.measure();
    const tl = gsap.timeline({ paused: true });
    $$('[data-at]').forEach((el) => { (IN[el.dataset.in] || IN.fade)(tl, el, Number(el.dataset.at), Number(el.dataset.dur) || 0); });
    if (!D) $$('[data-scene-in]').forEach((el) => {
      const b = Number(el.dataset.sceneOut);
      if (b < DURATION - 0.05) tl.to(el, { opacity: 0, y: -18, duration: 0.14, ease: 'power2.in' }, b - 0.15);
    });
    $$('[data-burst]').forEach((el) => tl.fromTo(el, { opacity: 0, x: Number(el.dataset.x), y: Number(el.dataset.y), scale: 0.2 }, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.5)' }, Number(el.dataset.burst)));
    $$('[data-shake]').forEach((el) => { const t = Number(el.dataset.shake); [14, -12, 9, -6, 0].forEach((x, i) => tl.to(el, { x, duration: 0.06, ease: 'none' }, t + i * 0.06)); });
    $$('[data-pulse]').forEach((el) => { const t = Number(el.dataset.pulse); if (t < DURATION - 0.5) { tl.to(el, { scale: 1.05, duration: 0.16, ease: 'power2.out' }, t); tl.to(el, { scale: 1, duration: 0.22, ease: 'power2.inOut' }, t + 0.16); } });
    $$('[data-zoom]').forEach((el) => { const [a, b] = num(el.dataset.zoom); tl.fromTo(el, { scale: 1 }, { scale: 1.08, duration: b - a, ease: 'none' }, a); });
    // Captions: pop in, hard kill at the end.
    if (!D) $$('.cap').forEach((el, i) => {
      const a = Number(el.dataset.start); const b = a + Number(el.dataset.duration); const inner = el.firstElementChild;
      if (i > 0) tl.fromTo(inner, { opacity: 0, scale: 0.82, y: 10 }, { opacity: 1, scale: 1, y: 0, duration: 0.17, ease: 'back.out(2)' }, a);
      tl.set(inner, { opacity: 0 }, b);
    });
    // Frame: scan line across the card, chapter dots, progress.
    if (!D) tl.fromTo('#scan', { y: -140 }, { y: 760, duration: 6, ease: 'none', repeat: Math.max(0, Math.floor(DURATION / 6) - 1) }, 0);
    $$('#dots i').forEach((el) => { const t = Number(el.dataset.t); if (t > 0) { tl.fromTo(el, { backgroundColor: '#ffffff', scale: 1 }, { backgroundColor: el.dataset.on, scale: 1.25, duration: 0.25, ease: 'back.out(2)' }, t); tl.to(el, { scale: 1, duration: 0.2 }, t + 0.25); } });
    $$('#dots b').forEach((el) => tl.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 0.3, ease: 'power2.inOut' }, Number(el.dataset.t) - 0.25));
    tl.fromTo('#bar > div', { scaleX: 0 }, { scaleX: 1, duration: DURATION, ease: 'none' }, 0);

    // Frame-drawn parts: counters, moving dots, voice waves, the particle sphere.
    if (!D) $$('[data-count]').forEach((el) => {
      const [a, b, dec] = num(el.dataset.count); const t0 = Number(el.dataset.from); const d = Number(el.dataset.dur);
      const f = (v) => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      el.textContent = f(b); el.style.minWidth = el.offsetWidth + 'px';
      draws.push((t) => { const p = Math.min(1, Math.max(0, (t - t0) / d)); el.textContent = f(a + (b - a) * (1 - Math.pow(1 - p, 3))); });
    });
    $$('[data-loop]').forEach((el) => {
      const [a, b] = num(el.dataset.loop); const rtl = getComputedStyle(el).direction === 'rtl'; const w = el.parentElement.clientWidth;
      draws.push((t) => { const on = t >= a && t < b; el.style.opacity = on ? 1 : 0; if (on) { const p = ((t - a) % 0.9) / 0.9; el.style.transform = 'translateX(' + (rtl ? -1 : 1) * p * w + 'px)'; } });
    });
    const LEVEL = window.__RM_LEVEL || [];
    const level = (t) => { const i = t * 30; const k = Math.floor(i); const x = LEVEL[k] || 0; const y = LEVEL[k + 1] || 0; return x + (y - x) * (i - k); };
    $$('[data-live]').forEach((el) => {
      const waves = $$('[data-wave]', el); const rings = $$('u', el); const [a, b] = num(el.dataset.live);
      draws.push((t) => {
        if (t < a || t > b) return;
        waves.forEach((w, i) => { const v = 0.25 + 0.75 * Math.abs(Math.sin(t * 7 + i * 0.9) * Math.sin(t * 3.1 + i * 0.37)); w.style.transform = 'scaleY(' + (0.15 + v * (LEVEL.length ? 0.3 + level(t) : 0.8)).toFixed(3) + ')'; });
        rings.forEach((u, i) => { const p = ((t - a) / 1.1 + i * 0.5) % 1; u.style.transform = 'scale(' + (1 + p * 0.9).toFixed(3) + ')'; u.style.opacity = (0.5 * (1 - p)).toFixed(3); });
      });
    });
    const orb = document.getElementById('orb');
    if (orb) {
      const c = orb.getContext('2d'); const N = 640; const pts = [];
      for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2; const rr = Math.sqrt(1 - y * y); const th = i * 2.399963; pts.push([Math.cos(th) * rr, y, Math.sin(th) * rr]); }
      const beats = num(orb.dataset.beats || '0');
      draws.push((t) => {
        const W = orb.width; const H = orb.height; c.clearRect(0, 0, W, H);
        const lv = LEVEL.length ? level(t) : 0.35 + 0.25 * Math.sin(t * 2.6);
        let hit = 0; for (const b of beats) if (t >= b && t < b + 0.7) hit = Math.max(hit, 1 - (t - b) / 0.7);
        const R = 222 + lv * 34 + hit * 38; const ay = t * 0.55; const ax = 0.35 + Math.sin(t * 0.4) * 0.15;
        const g = c.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 395); g.addColorStop(0, 'rgba(' + ORB.rgb + ',' + (0.28 + lv * 0.2).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + ORB.rgb + ',0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        for (let i = 0; i < N; i++) {
          const p = pts[i]; const k = 1 + 0.16 * lv * Math.sin(p[1] * 6 + t * 4 + p[0] * 3) + hit * 0.22 * ((i * 7919) % 100) / 100;
          const x1 = p[0] * Math.cos(ay) - p[2] * Math.sin(ay); const z1 = p[0] * Math.sin(ay) + p[2] * Math.cos(ay);
          const y1 = p[1] * Math.cos(ax) - z1 * Math.sin(ax); const z2 = p[1] * Math.sin(ax) + z1 * Math.cos(ax);
          const s = 1.25 / (1.9 - z2 * 0.6); const a = 0.25 + 0.75 * (z2 + 1) / 2;
          c.fillStyle = 'hsla(' + (ORB.h + p[1] * 26 + (z2 > 0 ? 0 : 14)) + ',' + ORB.s + '%,' + (62 - z2 * 8) + '%,' + a.toFixed(3) + ')';
          c.beginPath(); c.arc(W / 2 + x1 * R * k * s, H / 2 + y1 * R * k * s, (2.2 + (z2 + 1) * 2.1) * s, 0, 6.2832); c.fill();
        }
      });
    }
    $$('[data-fx]').forEach((el) => { const c = el.getContext('2d'); const f = FX[el.dataset.fx]; const p = JSON.parse(el.dataset.p); const a = Number(el.dataset.from); const b = Number(el.dataset.to); let blank = false; draws.push((t) => { const on = t >= a - 0.05 && t <= b + 0.05; if (!on && blank) return; c.clearRect(0, 0, el.width, el.height); blank = !on; if (on) f(c, t, p); }); });
    if (D) D.build(tl, level);
    const draw = (t) => { for (const f of draws) f(t); };
    window.addEventListener('hf-seek', (e) => draw(e.detail.time));
    draw(0);
    window.__timelines = window.__timelines || {};
    window.__timelines.main = tl;
  }
  const sample = 'אבגABC123';
  Promise.all(['500 40px Heebo', '700 40px Heebo', '800 40px Heebo', '900 40px Heebo', '500 30px "RM Mono"', '700 30px "RM Mono"', '800 30px "RM Mono"'].map((f) => document.fonts.load(f, sample))).then(() => document.fonts.ready).then(build);
})();
