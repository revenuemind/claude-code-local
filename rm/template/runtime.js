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
    stamp: (tl, el, t) => { tl.fromTo(el, { opacity: 0, scale: 2.4, rotation: -2 }, { opacity: 1, scale: 1, rotation: -8, duration: 0.22, ease: 'power4.in' }, t - 0.12); },
  };

  const draws = [];
  function build() {
    $$('.fit').forEach(fit);
    const tl = gsap.timeline({ paused: true });
    $$('[data-at]').forEach((el) => { (IN[el.dataset.in] || IN.fade)(tl, el, Number(el.dataset.at), Number(el.dataset.dur) || 0); });
    $$('[data-scene-in]').forEach((el) => {
      const b = Number(el.dataset.sceneOut);
      if (b < DURATION - 0.05) tl.to(el, { opacity: 0, y: -18, duration: 0.14, ease: 'power2.in' }, b - 0.15);
    });
    $$('[data-burst]').forEach((el) => tl.fromTo(el, { opacity: 0, x: Number(el.dataset.x), y: Number(el.dataset.y), scale: 0.2 }, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.5)' }, Number(el.dataset.burst)));
    $$('[data-shake]').forEach((el) => { const t = Number(el.dataset.shake); [14, -12, 9, -6, 0].forEach((x, i) => tl.to(el, { x, duration: 0.06, ease: 'none' }, t + i * 0.06)); });
    $$('[data-pulse]').forEach((el) => { const t = Number(el.dataset.pulse); if (t < DURATION - 0.5) { tl.to(el, { scale: 1.05, duration: 0.16, ease: 'power2.out' }, t); tl.to(el, { scale: 1, duration: 0.22, ease: 'power2.inOut' }, t + 0.16); } });
    $$('[data-zoom]').forEach((el) => { const [a, b] = num(el.dataset.zoom); tl.fromTo(el, { scale: 1 }, { scale: 1.08, duration: b - a, ease: 'none' }, a); });
    // Captions: pop in, hard kill at the end.
    $$('.cap').forEach((el, i) => {
      const a = Number(el.dataset.start); const b = a + Number(el.dataset.duration); const inner = el.firstElementChild;
      if (i > 0) tl.fromTo(inner, { opacity: 0, scale: 0.82, y: 10 }, { opacity: 1, scale: 1, y: 0, duration: 0.17, ease: 'back.out(2)' }, a);
      tl.set(inner, { opacity: 0 }, b);
    });
    // Frame: scan line across the card, chapter dots, progress.
    tl.fromTo('#scan', { y: -140 }, { y: 760, duration: 6, ease: 'none', repeat: Math.max(0, Math.floor(DURATION / 6) - 1) }, 0);
    $$('#dots i').forEach((el) => { const t = Number(el.dataset.t); if (t > 0) { tl.fromTo(el, { backgroundColor: '#ffffff', scale: 1 }, { backgroundColor: el.dataset.on, scale: 1.25, duration: 0.25, ease: 'back.out(2)' }, t); tl.to(el, { scale: 1, duration: 0.2 }, t + 0.25); } });
    $$('#dots b').forEach((el) => tl.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 0.3, ease: 'power2.inOut' }, Number(el.dataset.t) - 0.25));
    tl.fromTo('#bar > div', { scaleX: 0 }, { scaleX: 1, duration: DURATION, ease: 'none' }, 0);

    // Frame-drawn parts: counters, moving dots, voice waves, the particle sphere.
    $$('[data-count]').forEach((el) => {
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
    const draw = (t) => { for (const f of draws) f(t); };
    window.addEventListener('hf-seek', (e) => draw(e.detail.time));
    draw(0);
    window.__timelines = window.__timelines || {};
    window.__timelines.main = tl;
  }
  const sample = 'אבגABC123';
  Promise.all(['500 40px Heebo', '700 40px Heebo', '800 40px Heebo', '900 40px Heebo', '500 30px "RM Mono"', '700 30px "RM Mono"', '800 30px "RM Mono"'].map((f) => document.fonts.load(f, sample))).then(() => document.fonts.ready).then(build);
})();
