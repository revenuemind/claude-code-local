/* The style with depth: a space behind the card, a camera that moves through the scenes, and things that land with weight. Loaded before runtime.js. Everything shown is a function of time. */
window.__RM_DEPTH = function (k) {
  const { $$, num, rnd, clamp, ORB, DURATION, draws } = k;
  const RGB = { good: [52, 211, 153], bad: [251, 90, 114], warn: [251, 191, 36] }; const base = ORB.rgb.split(',').map(Number);
  const colorOf = (tone) => RGB[tone] || base; const css = (c, a) => 'rgba(' + c.map(Math.round).join(',') + ',' + a.toFixed(3) + ')'; const light = (c, f) => c.map((v) => v + (255 - v) * f);
  const events = []; const spots = new Map(); let scenes = [];
  const toneFor = (el) => { const s = el.closest('.scene'); if (el.closest('.stream') && el.classList.contains('stamp')) return 'good'; const own = ['good', 'bad', 'warn'].find((x) => el.classList.contains(x) || (el.parentElement && el.parentElement.classList.contains(x))); return own || (s ? s.dataset.tone : 'neutral'); };
  const mark = (t, el, kind, dy) => { const p = spots.get(el); if (p) events.push({ t, x: p.x, y: p.y + (dy || 0), w: p.w, kind, c: colorOf(toneFor(el)), id: events.length + 1 }); };
  const side = (el) => { const p = spots.get(el); return p ? Math.max(-1, Math.min(1, (p.x - 540) / 380)) : 0; };
  /** An icon is drawn line by line while its tile lands. */
  const sketch = (tl, el, t) => {
    $$('.ic', el).forEach((svg) => { const holder = svg.closest('[data-at]'); if (holder && holder !== el) return; const parts = Array.from(svg.children); if (!parts.length) return; parts.forEach((x) => x.setAttribute('pathLength', '1'));
      tl.fromTo(parts, { strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out', stagger: 0.05 }, t + 0.1); parts.forEach((x, i) => tl.fromTo(x, { opacity: 0 }, { opacity: 1, duration: 0.01, ease: 'none' }, t + 0.13 + i * 0.05)); tl.set(parts, { strokeDasharray: 'none' }, t + 0.75 + parts.length * 0.05); });
  };
  const show = (tl, el, t, d) => tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: d || 0.12, ease: 'none' }, t);
  const IN = {
    up: (tl, el, t) => { show(tl, el, t, 0.18); tl.fromTo(el, { y: 70, z: -160, rotationX: -55 }, { y: 0, z: 26, rotationX: 0, duration: 0.62, ease: 'expo.out' }, t); sketch(tl, el, t); },
    fade: (tl, el, t) => { show(tl, el, t, 0.22); tl.fromTo(el, { z: -120 }, { z: 12, duration: 0.5, ease: 'expo.out' }, t); sketch(tl, el, t); },
    pop: (tl, el, t) => { const s = side(el); const tile = el.classList.contains('tile') || el.classList.contains('halo'); show(tl, el, t); tl.fromTo(el, { z: -900, x: s * 160, y: -60, rotationY: s * -70 || 50, rotationX: 40 }, { z: tile ? 70 : 34, x: 0, y: 0, rotationY: 0, rotationX: 0, duration: 0.72, ease: 'back.out(1.35)' }, t); sketch(tl, el, t); mark(t + 0.24, el, el.closest('.row,.gside,.search') ? 'tick' : 'pop'); },
    word: (tl, el, t) => { show(tl, el, t); tl.fromTo(el, { rotationX: -90, y: 50, z: 220 }, { rotationX: 0, y: 0, z: 0, duration: 0.5, ease: 'back.out(1.5)' }, t); },
    side: (tl, el, t) => { show(tl, el, t, 0.16); tl.fromTo(el, { x: 420, z: -420, rotationY: -62 }, { x: 0, z: 30, rotationY: 0, duration: 0.7, ease: 'expo.out' }, t); sketch(tl, el, t); },
    'side-l': (tl, el, t) => { show(tl, el, t, 0.16); tl.fromTo(el, { x: -420, z: -420, rotationY: 62 }, { x: 0, z: 30, rotationY: 0, duration: 0.7, ease: 'expo.out' }, t); sketch(tl, el, t); },
    book: (tl, el, t) => { show(tl, el, t); tl.fromTo(el, { z: -1100, y: 160, rotationY: 400, rotationX: 30, rotation: 20 }, { z: 60, y: 0, rotationY: -20, rotationX: 4, rotation: -2, duration: 1.05, ease: 'expo.out' }, t); tl.to(el, { rotationY: 14, duration: Math.max(1, DURATION - t - 1.05), ease: 'sine.inOut' }, t + 1.05); sketch(tl, el, t + 0.2); mark(t + 0.26, el, 'gift'); },
    stamp: (tl, el, t) => {
      show(tl, el, t - 0.16, 0.06); tl.fromTo(el, { z: 1050, rotation: 16, rotationX: -30 }, { z: 60, rotation: -7, rotationX: 0, duration: 0.18, ease: 'power3.in' }, t - 0.16);
      tl.to(el, { scale: 0.93, duration: 0.05, ease: 'power2.out' }, t + 0.02); tl.to(el, { scale: 1, duration: 0.4, ease: 'elastic.out(1.1, .4)' }, t + 0.07); mark(t + 0.02, el, 'slam'); shake(tl, el, t + 0.02, 15);
    },
  };
  function shake(tl, el, t, by) { const s = el.closest('.scene'); const q = [document.getElementById('card'), document.getElementById('cardglow')].concat(s ? $$('.scene-in', s) : []); [1, -0.8, 0.55, -0.35, 0.15, 0].forEach((f, i) => tl.to(q, { x: by * f, y: by * 0.7 * f * (i % 2 ? 1 : -1), duration: 0.045, ease: 'none' }, t + i * 0.045)); tl.fromTo('#flash', { opacity: 0.75 }, { opacity: 0, duration: 0.3, ease: 'power2.out', immediateRender: false }, t); }

  function measure() {
    scenes = $$('.scene').map((s) => { const inner = s.querySelector('.scene-in'); const rig = document.createElement('div'); rig.className = 'rig'; inner.replaceWith(rig); rig.appendChild(inner); return { s, rig, inner, a: Number(inner.dataset.sceneIn), b: Number(inner.dataset.sceneOut), tone: s.dataset.tone }; });
    $$('[data-at],[data-count],[data-burst]').forEach((el) => { const r = el.getBoundingClientRect(); spots.set(el, { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }); });
    // Where something is about to land there is already an outline of it.
    $$('.cards .card,.list .row,.feed .frow').forEach((el) => { const s = scenes.find((x) => x.s.contains(el)); if (Number(el.dataset.at) < s.a + 0.5) return; const g = document.createElement('div'); g.className = 'gh'; g.dataset.gone = el.dataset.at; g.style.cssText = 'left:' + el.offsetLeft + 'px;top:' + el.offsetTop + 'px;width:' + el.offsetWidth + 'px;height:' + el.offsetHeight + 'px'; el.parentElement.appendChild(g); });
    $$('.tile,.cards .card,.btn,.frow,.row,.book .cover,.word,.compare .col').forEach((el) => { const g = document.createElement('s'); g.className = 'sheen'; el.appendChild(g); });
  }

  // ───────────── numbers that roll like a meter ─────────────
  function reels(el, tl) {
    const [, b, dec] = num(el.dataset.count); const t0 = Number(el.dataset.from); const d = Number(el.dataset.dur); const text = b.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const whole = Math.round(Math.abs(b) * Math.pow(10, dec)); let place = text.replace(/\D/g, '').length; const wheels = []; el.textContent = ''; const box = document.createElement('i'); box.className = 'reels'; box.style.fontStyle = 'normal'; el.appendChild(box);
    for (const ch of text) {
      if (!/\d/.test(ch)) { const x = document.createElement('i'); x.style.cssText = 'font-style:normal;height:1.06em;line-height:1.06em'; x.textContent = ch; box.appendChild(x); if (ch === ',') wheels.push({ s: x, comma: place }); continue; }
      place--; const r = document.createElement('i'); r.className = 'reel'; const s = document.createElement('i'); s.className = 'strip'; s.style.fontStyle = 'normal'; for (let q = 0; q <= 10; q++) { const c = document.createElement('span'); c.textContent = q % 10; s.appendChild(c); } r.appendChild(s); box.appendChild(r); wheels.push({ s, k: place });
    }
    const cell = wheels.find((w) => w.k === 0).s.offsetHeight / 11; const at = (t) => whole * (1 - Math.pow(1 - clamp((t - t0) / d), 3));
    // The value only goes up and never shows more than the real number: a wheel moves on when the one beside it passes nine.
    draws.push((t) => {
      const v = t >= t0 + d ? whole : at(t); const fast = Math.abs(at(t + 0.033) - v);
      for (const w of wheels) {
        if (w.comma !== undefined) { w.s.style.opacity = clamp((v - Math.pow(10, w.comma)) * 2.5 + 1); continue; }
        const u = v / Math.pow(10, w.k) + 1e-9; const f = u - Math.floor(u); const y = (Math.floor(u) % 10) + (w.k ? clamp((f - 1 + Math.pow(10, -w.k)) * Math.pow(10, w.k)) : f); const sp = fast / Math.pow(10, w.k);
        w.s.style.transform = 'translateY(' + (-y * cell).toFixed(2) + 'px)'; w.s.style.filter = sp > 0.6 && t < t0 + d ? 'blur(' + Math.min(4, sp * 1.6).toFixed(1) + 'px)' : 'none'; w.s.parentElement.style.opacity = w.k <= dec ? 1 : clamp((v - Math.pow(10, w.k)) * 2.5 + 1);
      }
    });
    const holder = el.closest('.num, .sum b'); if (holder && t0 + d < DURATION - 0.3) { tl.to(holder, { scale: 1.13, duration: 0.1, ease: 'power2.out' }, t0 + d); tl.to(holder, { scale: 1, duration: 0.45, ease: 'elastic.out(1, .45)' }, t0 + d + 0.1); mark(t0 + d, el, 'land'); }
  }

  // ───────────── from one scene to the next ─────────────
  const MOVES = ['dive', 'cube', 'whip', 'drop', 'cube2'];
  function camera(tl) {
    const T = 0.3; // the time the two scenes share
    scenes.forEach((x, i) => {
      const { rig, inner, a, b } = x; const flip = i % 2 ? -1 : 1; const last = i === scenes.length - 1;
      // While a scene plays the camera walks around it; the angle stays small, so every word reads.
      tl.fromTo(inner, { rotationY: 6.5 * flip, rotationX: 3.2 }, { rotationY: -5 * flip, rotationX: -1.6, duration: b - a + (last ? 0 : T), ease: 'sine.inOut' }, a);
      if (i === 0) tl.fromTo(rig, { z: -170, rotationY: -22, y: 10 }, { z: 0, rotationY: 0, y: 0, duration: 1.15, ease: 'expo.out' }, 0);
      const go = (move, el, out, t) => {
        const e = 'power2.inOut'; const set = (from, to, ease, d) => tl.fromTo(el, from, { ...to, duration: d || T, ease, immediateRender: false }, t);
        if (move === 'dive') return out ? (set({ z: 0 }, { z: 1150 }, 'power2.in', 0.28), tl.fromTo(el, { opacity: 1 }, { opacity: 0, duration: 0.14, ease: 'none', immediateRender: false }, t + 0.13)) : set({ z: -1500, rotation: -6 * flip }, { z: 0, rotation: 0 }, 'expo.out', 0.7);
        if (move === 'whip') return out ? set({ x: 0, rotationY: 0, filter: 'blur(0px)' }, { x: -1250, rotationY: 30, filter: 'blur(14px)' }, 'power2.in', 0.24) : set({ x: 1250, rotationY: -30, filter: 'blur(12px)' }, { x: 0, rotationY: 0, filter: 'blur(0px)' }, 'expo.out', 0.55);
        const up = move === 'drop'; const s = move === 'cube2' ? -1 : 1; const half = up ? 320 : 470; const axis = up ? 'rotationX' : 'rotationY'; const o = { transformOrigin: '50% 50% ' + -half + 'px' };
        if (out) { set({ ...o, [axis]: 0 }, { [axis]: (up ? 90 : -90) * s }, e); tl.fromTo(el, { opacity: 1 }, { opacity: 0, duration: 0.1, ease: 'none', immediateRender: false }, t + T - 0.12); } else { set({ ...o, [axis]: (up ? -90 : 90) * s }, { [axis]: 0 }, e); tl.set(el, { transformOrigin: '50% 50% 0px' }, t + T + 0.02); }
      };
      if (i > 0) { const m = MOVES[(i - 1) % MOVES.length]; go(m, rig, false, a); tl.set(scenes[i - 1].rig, { transformOrigin: m === 'drop' ? '50% 50% -320px' : m.startsWith('cube') ? '50% 50% -470px' : '50% 50% 0px' }, a - 0.001); go(m, scenes[i - 1].rig, true, a); events.push({ t: a + 0.02, x: 540, y: 675, w: 600, kind: 'rush', c: colorOf(x.tone), id: events.length + 1 }); }
    });
  }

  // ───────────── the words that are spoken ─────────────
  function captions(tl) {
    $$('.cap').forEach((el, i) => {
      const a = Number(el.dataset.start); const b = a + Number(el.dataset.duration); const inner = el.firstElementChild; const box = inner.querySelector('.hb');
      if (i > 0) { tl.fromTo(inner, { opacity: 0 }, { opacity: 1, duration: 0.07, ease: 'none' }, a); tl.fromTo(inner, { rotationX: -80, y: 26, scale: 0.9 }, { rotationX: 0, y: 0, scale: 1, duration: 0.26, ease: 'back.out(1.8)' }, a); }
      tl.set(inner, { opacity: 0 }, b);
      const ws = $$('.w', inner).map((w) => ({ w, t: Math.max(a, Number(w.dataset.t)), hl: w.classList.contains('hl'), x: w.offsetLeft - 7, n: w.offsetWidth + 14 }));
      ws.forEach((q, j) => {
        const next = ws[j + 1]; const t = j ? q.t : a;
        tl.set(box, { x: q.x, width: q.n }, j ? t : Math.max(0, a - 0.01)); if (j) tl.fromTo(box, { scaleX: 0.94, scaleY: 0.76 }, { scaleX: 1, scaleY: 1, duration: 0.14, ease: 'back.out(2.5)', immediateRender: false }, t);
        tl.set(q.w, { color: '#ffffff' }, t); if (next) tl.set(q.w, { color: q.hl ? '#4f46e5' : '#0f172a' }, Math.max(t + 0.01, next.t));
        if (q.hl && next) tl.fromTo(q.w, { scale: 1 }, { scale: 1.09, duration: 0.09, yoyo: true, repeat: 1, ease: 'power2.out' }, t);
      });
    });
    $$('.heading').forEach((el, i) => { const a = Number(el.dataset.start); const b = a + Number(el.dataset.duration); const p = el.firstElementChild; const o = { transformOrigin: '50% 50% -47px' }; if (i) tl.fromTo(p, { ...o, rotationX: -96 }, { rotationX: 0, duration: 0.42, ease: 'back.out(1.5)' }, a); if (b < DURATION - 0.1) tl.to(p, { ...o, rotationX: 96, duration: 0.13, ease: 'power2.in' }, b - 0.135); });
  }

  // ───────────── the space ─────────────
  function space(tl, level) {
    const cv = document.getElementById('world'); const c = cv.getContext('2d'); const W = cv.width; const H = cv.height; const cuts = scenes.slice(1).map((x) => x.a);
    const ease = (x) => { const p = clamp(x); return p * p * (3 - 2 * p); };
    const pos = (t) => t * 0.42 + cuts.reduce((n, b) => n + 2.6 * ease((t - b + 0.1) / 0.62), 1.6 * ease((t + 0.3) / 1.1));
    const mood = (t) => { let i = 0; while (i < scenes.length - 1 && t >= scenes[i + 1].a) i++; const to = colorOf(scenes[i].tone); if (!i) return to; const from = colorOf(scenes[i - 1].tone); const p = ease((t - scenes[i].a) / 0.45); return to.map((v, q) => from[q] + (v - from[q]) * p); };
    draws.push((t) => {
      const m = mood(t); const z0 = pos(t); const speed = (pos(t + 0.02) - pos(t - 0.02)) / 0.04; const lv = level(t) || 0.3 + 0.12 * Math.sin(t * 2.4); const vx = W / 2 + Math.sin(t * 0.36) * 90; const hy = 300 + Math.sin(t * 0.29) * 26;
      let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a0b20'); g.addColorStop(0.5, css(m.map((v) => v * 0.2), 1)); g.addColorStop(1, '#070716'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      g = c.createRadialGradient(vx, hy, 10, vx, hy, 470); g.addColorStop(0, css(light(m, 0.25), 0.5 + lv * 0.25)); g.addColorStop(0.35, css(m, 0.24)); g.addColorStop(1, css(m, 0)); c.fillStyle = g; c.fillRect(0, 0, W, H);
      // Floor and ceiling run towards the viewer.
      const near = 210; c.lineWidth = 2;
      for (const up of [1, -1]) {
        for (let i = 0; i < 16; i++) { const z = i + 1 - (z0 * 1.6 % 1); if (z < 0.35) continue; const y = hy + (up * near * 1.5) / z; if (y < -10 || y > H + 10) continue; c.strokeStyle = css(light(m, 0.35), (up > 0 ? 0.6 : 0.28) * Math.min(1, 1.6 / z)); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
        for (let i = -11; i <= 11; i++) { c.strokeStyle = css(light(m, 0.35), up > 0 ? 0.3 : 0.12); c.beginPath(); c.moveTo(vx + i * 26, hy + up * 24); c.lineTo(vx + i * 330, hy + up * 24 + (up * (near * 1.5) * 330) / 300); c.stroke(); }
      }
      // Beams of light.
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const x = W * (0.16 + 0.34 * i) + Math.sin(t * 0.5 + i * 2) * 90; const s = Math.sin(t * 0.42 + i * 1.7) * 210; g = c.createLinearGradient(0, 0, 0, H * 0.95); g.addColorStop(0, css(light(m, 0.3), 0.17 + 0.05 * Math.sin(t * 1.3 + i))); g.addColorStop(1, css(m, 0)); c.fillStyle = g; c.beginPath(); c.moveTo(x - 24, -20); c.lineTo(x + 24, -20); c.lineTo(x + s + 170, H); c.lineTo(x + s - 170, H); c.fill(); }
      // Three rings turn around a far core, faster while someone speaks.
      for (let q = 0; q < 3; q++) { const R = 150 + q * 74 + lv * 22; const tilt = 0.9 + q * 0.75 + Math.sin(t * 0.3 + q) * 0.35; const turn = t * (0.5 - q * 0.33) + q; c.lineWidth = 3 - q * 0.6; let last = null; for (let i = 0; i <= 72; i++) { const a = (i / 72) * 6.2832; const x = Math.cos(a) * R; const y = Math.sin(a) * R * Math.cos(tilt); const d = Math.sin(a) * Math.sin(tilt); const f = 1 / (1 - d * 0.32); const X = vx + (x * Math.cos(turn) - y * Math.sin(turn)) * f; const Y = hy - 20 + (x * Math.sin(turn) + y * Math.cos(turn)) * f; if (last && (i + q * 5) % 9 > 1) { c.strokeStyle = css(light(m, 0.4), 0.2 + 0.34 * (d + 1) / 2); c.beginPath(); c.moveTo(last[0], last[1]); c.lineTo(X, Y); c.stroke(); } last = [X, Y]; } }
      // Dust; when the camera rushes forward every grain becomes a line.
      c.lineCap = 'round';
      for (let i = 0; i < 170; i++) { const ax = (rnd(i, 1) - 0.5) * 2600; const ay = (rnd(i, 2) - 0.5) * 1700; const z = 0.12 + (((rnd(i, 3) - z0 * 0.3) % 1) + 1) % 1; const x = vx + ax * 0.2 / z; const y = hy + ay * 0.2 / z; if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue; const zz = z + 0.004 + speed * 0.013; c.strokeStyle = css(light(m, 0.6), Math.min(0.95, 0.16 / z)); c.lineWidth = Math.min(5, 0.75 / z); c.beginPath(); c.moveTo(vx + ax * 0.2 / zz, hy + ay * 0.2 / zz); c.lineTo(x, y); c.stroke(); }
      c.globalCompositeOperation = 'source-over';
      g = c.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 640); g.addColorStop(0, 'rgba(4,5,16,.22)'); g.addColorStop(1, 'rgba(4,5,16,.5)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    });
    tl.fromTo('#rim', { rotation: 0 }, { rotation: DURATION * 34, duration: DURATION, ease: 'none' }, 0);
    draws.push((t) => { $$('.blob').forEach((b, i) => { const q = i * 2.6; b.style.transform = 'translate(' + (Math.sin(t * 0.32 + q) * 300).toFixed(1) + 'px,' + (Math.cos(t * 0.25 + q) * 170 - 120).toFixed(1) + 'px)'; }); });
    // The seam between the two halves is the voice itself.
    const wv = document.getElementById('wave'); const w = wv.getContext('2d'); const ink = light(base, 0.1);
    draws.push((t) => { w.clearRect(0, 0, 1080, 26); for (let i = 0; i < 90; i++) { const far = Math.abs(i - 45) / 45; const lv = level(Math.max(0, t - far * 0.4)) || 0.22; const h = 3 + 21 * lv * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + t * 6) * Math.cos(i * 0.6 - t * 3))); w.fillStyle = css(ink, 0.85 - far * 0.35); w.fillRect(i * 12 + 2, 26 - h, 7, h); } });
  }

  // ───────────── what a hit leaves in the air ─────────────
  function air() {
    const cv = document.getElementById('fx'); const c = cv.getContext('2d'); let blank = false; const party = [base, RGB.good, RGB.warn, [34, 211, 238], [255, 255, 255], [168, 85, 247]];
    const many = { slam: 54, land: 26, pop: 9, tick: 7, gift: 110, rush: 0 }; const life = { slam: 0.95, land: 0.8, pop: 0.5, tick: 0.45, gift: 2.4, rush: 0.4 };
    draws.push((t) => {
      const now = events.filter((e) => t >= e.t && t < e.t + life[e.kind]); if (!now.length && blank) return; c.clearRect(0, 0, cv.width, cv.height); blank = !now.length;
      for (const e of now) {
        const age = t - e.t; const p = age / life[e.kind]; const big = e.kind === 'slam' ? 1 : e.kind === 'land' ? 0.72 : 0.34;
        if (e.kind === 'rush') { c.save(); c.beginPath(); c.roundRect(50, 365, 980, 620, 33); c.clip(); const x = -300 + 1700 * p; const g = c.createLinearGradient(x - 260, 0, x + 260, 0); g.addColorStop(0, css(light(e.c, 0.5), 0)); g.addColorStop(0.5, css(light(e.c, 0.6), 0.34 * (1 - p))); g.addColorStop(1, css(light(e.c, 0.5), 0)); c.fillStyle = g; c.fillRect(50, 365, 980, 620); c.restore(); continue; }
        const out = 1 - Math.pow(1 - p, 3);
        if (e.kind !== 'gift') for (let r = 0; r < (big > 0.5 ? 2 : 1); r++) { const q = clamp(out * 1.15 - r * 0.2); if (q <= 0) continue; const R = (e.w / 2) * (big > 0.5 ? 0.75 : 0.9) + q * 330 * big; c.strokeStyle = css(light(e.c, 0.35), 0.75 * (1 - q) * (big > 0.5 ? 1 : 0.7)); c.lineWidth = 2 + 13 * big * (1 - q); c.beginPath(); c.ellipse(e.x, e.y, R, R * (big > 0.5 ? 0.6 : 0.92), 0, 0, 6.2832); c.stroke(); }
        for (let i = 0; i < many[e.kind]; i++) {
          const a = rnd(e.id * 31 + i, 1) * 6.2832; const v = (e.kind === 'gift' ? 260 + 620 * rnd(i, e.id) : (200 + 900 * rnd(i, e.id)) * (0.35 + big * 0.75)); const drag = (1 - Math.exp(-age * 3.4)) / 3.4; const x0 = e.x + Math.cos(a) * e.w * (e.kind === 'gift' ? 0.2 : 0.4); const y0 = e.y + Math.sin(a) * e.w * 0.16;
          const at = (d) => [x0 + Math.cos(a) * v * d, y0 + Math.sin(a) * v * d * 0.85 - (e.kind === 'gift' ? 330 * d : 0)]; const [x, y1] = at(drag); const y = y1 + (e.kind === 'gift' ? 210 : 520) * age * age;
          if (e.kind === 'gift') { const col = party[i % party.length]; c.save(); c.translate(x + Math.sin(age * 5 + i) * 16, y); c.rotate(a + age * (3 + 6 * rnd(i, 9))); c.scale(1, Math.cos(age * (6 + 5 * rnd(i, 8)) + i)); c.fillStyle = css(col, 0.95 * clamp((1 - p) * 2.6)); c.fillRect(-10, -6, 20, 12); c.restore(); continue; }
          const [px, py] = at(Math.max(0, drag - 0.028)); c.strokeStyle = css(light(e.c, 0.25 + 0.5 * rnd(i, 4)), 1 - p); c.lineWidth = (2 + 4 * rnd(i, 5)) * (1 - p * 0.6); c.lineCap = 'round'; c.beginPath(); c.moveTo(px, py + 520 * Math.max(0, age - 0.03) ** 2); c.lineTo(x, y); c.stroke();
        }
      }
    });
  }

  function build(tl, level) {
    camera(tl); captions(tl); $$('[data-count]').forEach((el) => reels(el, tl)); space(tl, level); air();
    // Light runs over glass and paper when they land, and once more while they stand.
    $$('.sheen').forEach((g, i) => { const el = g.parentElement; const h = el.closest('[data-at],[data-burst]'); const s = scenes.find((x) => x.s.contains(el)); if (!h || !s) return; const t = Math.max(s.a, Number(h.dataset.at || h.dataset.burst)); for (const q of [t + 0.3, t + 2.2 + (i % 4) * 0.12, t + 4.4 + (i % 4) * 0.12]) if (q < s.b - 0.5) { tl.fromTo(g, { xPercent: -130 }, { xPercent: 330, duration: 0.75, ease: 'power1.inOut', immediateRender: false }, q); tl.fromTo(g, { opacity: 0 }, { opacity: 1, duration: 0.1, ease: 'none', immediateRender: false }, q); tl.set(g, { opacity: 0 }, q + 0.76); } });
    $$('.gh').forEach((g) => tl.to(g, { opacity: 0, duration: 0.2, ease: 'none' }, Number(g.dataset.gone) + 0.15));
    // A finger that cannot decide between the two answers.
    $$('.choice').forEach((el) => {
      const s = scenes.find((x) => x.s.contains(el)); const [p, n] = $$('.btn', el); if (!s || !p || !n) return; const h = document.createElement('div'); h.className = 'hand'; h.innerHTML = '<svg viewBox="0 0 24 24" width="96" height="96" fill="#fff" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M8.5 11V4.2a1.7 1.7 0 0 1 3.4 0V9l5.6 1.2a2.3 2.3 0 0 1 1.8 2.6l-.8 5.2a4 4 0 0 1-4 3.4h-2.6a4 4 0 0 1-3-1.4l-4.3-5a1.6 1.6 0 0 1 2.3-2.2z"/></svg>'; s.inner.appendChild(h);
      const o = s.inner.getBoundingClientRect(); const mid = (b) => { const r = spots.get(b); return [r.x - o.left - 40, r.y - o.top + 6]; }; const A = mid(p); const B = mid(n); let t = s.a + 1.5; tl.set(h, { x: 400, y: 640, z: 130 }, s.a); tl.to(h, { opacity: 1, duration: 0.15 }, t);
      for (let i = 0; t < s.b - 1.1 && i < 7; i++) { const [q, el2] = i % 2 ? [B, n] : [A, p]; tl.to(h, { x: q[0], y: q[1], duration: 0.5, ease: 'power3.inOut' }, t); tl.to(h, { scale: 0.86, duration: 0.09, yoyo: true, repeat: 1 }, t + 0.56); tl.to(el2, { y: 9, duration: 0.09, yoyo: true, repeat: 1 }, t + 0.58); events.push({ t: t + 0.6, x: o.left + q[0] + 40, y: o.top + q[1] - 6, w: 60, kind: 'pop', c: i % 2 ? RGB.bad : RGB.good, id: events.length + 1 }); t += 1.15; }
    });
    // The word to write keeps knocking until the end.
    $$('.ask').forEach((el) => { const w = Number(el.querySelector('b').dataset.w); const s = scenes.find((x) => x.s.contains(el)); if (s) for (let t = w + 1.9; t < s.b - 0.6; t += 1.25) { tl.to(el, { scale: 1.035, z: 60, duration: 0.14, ease: 'power2.out' }, t); tl.to(el, { scale: 1, z: 26, duration: 0.4, ease: 'elastic.out(1, .5)' }, t + 0.14); } });
    $$('.line').forEach((ln) => { const s = ln.querySelector('span'); const sc = scenes.find((x) => x.s.contains(ln)); if (!s || !sc) return; const he = ln.classList.contains('he'); const c = document.createElement('i'); c.className = 'caret'; const range = document.createRange(); range.selectNodeContents(s); const n = range.getBoundingClientRect().width; ln.style.position = 'relative'; const x0 = s.offsetLeft; const full = s.offsetWidth; ln.appendChild(c); const t0 = Number(s.dataset.at); const d = Number(s.dataset.dur) || 0.5; const nxt = ln.nextElementSibling ? Number(ln.nextElementSibling.querySelector('span').dataset.at) : sc.b + 0.3;
      draws.push((t) => { const on = t >= t0 && t < nxt; c.style.opacity = on && (t < t0 + d || Math.floor(t * 2.4) % 2 === 0) ? 1 : 0; if (on) { const p = clamp((t - t0) / d); const w = Math.min(n + 8, full * p); c.style.transform = 'translateX(' + (he ? x0 + full - w - 16 : x0 + w) + 'px)'; } }); });
  }
  return { IN, measure, build };
};
