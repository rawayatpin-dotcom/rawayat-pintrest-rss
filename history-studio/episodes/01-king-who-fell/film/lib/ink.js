/* ink.js: a tiny hand-drawn cartoon engine. Everything is a pure function of time, so renders repeat exactly. */
(function () {
  const INK = "#1b1722";
  let c, sid = 0, boil = 0;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, u) => a + (b - a) * u;
  const rnd = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const E = {
    lin: (u) => u, in2: (u) => u * u, in3: (u) => u * u * u, out3: (u) => 1 - Math.pow(1 - u, 3),
    out5: (u) => 1 - Math.pow(1 - u, 5), io: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    back: (u) => { const s = 2.2, v = u - 1; return 1 + (s + 1) * v * v * v + s * v * v; }, hold: () => 0,
    spring: (u) => (u >= 1 ? 1 : 1 - Math.exp(-6 * u) * Math.cos(13 * u)),
  };
  /* key(t, [[time, value, ease-into-this-key], ...]) */
  const key = (t, ks) => {
    if (t <= ks[0][0]) return ks[0][1];
    for (let i = 1; i < ks.length; i++) if (t < ks[i][0]) {
      const a = ks[i - 1], b = ks[i], u = (t - a[0]) / (b[0] - a[0]);
      return lerp(a[1], b[1], (E[b[2] || "io"])(u));
    }
    return ks[ks.length - 1][1];
  };
  const pulse = (t, a, d) => clamp((t - a) / d);
  function begin(ctx, t) { c = ctx; sid = 0; boil = Math.floor(t * 9); }
  function trace(pts, close, j) {
    sid++;
    const n = pts.length, q = pts.map((p, i) => [
      p[0] + (rnd(sid * 13.3 + i * 7.7 + boil * 3.1) - 0.5) * 2 * j,
      p[1] + (rnd(sid * 5.9 + i * 3.3 + boil * 9.7) - 0.5) * 2 * j, p[2]]);
    const at = (i) => (close ? q[(i + n) % n] : q[clamp(i, 0, n - 1)]);
    c.beginPath(); c.moveTo(q[0][0], q[0][1]);
    for (let i = 0; i < (close ? n : n - 1); i++) {
      const a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2), k = 1 / 6;
      const c1 = b[2] ? b : [b[0] + (d[0] - a[0]) * k, b[1] + (d[1] - a[1]) * k];
      const c2 = d[2] ? d : [d[0] - (e[0] - b[0]) * k, d[1] - (e[1] - b[1]) * k];
      c.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], d[0], d[1]);
    }
    if (close) c.closePath();
  }
  function shape(pts, fill, o = {}) {
    const { stroke = INK, lw = 7, close = true, j = 1.6 } = o;
    trace(pts, close, j); c.lineJoin = c.lineCap = "round";
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke && lw) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  }
  const line = (pts, color, lw, o = {}) => shape(pts, null, { stroke: color || INK, lw: lw || 7, close: false, ...o });
  const oval = (x, y, rx, ry, fill, o) => {
    const p = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28318; p.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); }
    shape(p, fill, o);
  };
  const box = (x, y, w, h, fill, o) => shape([[x, y, 1], [x + w, y, 1], [x + w, y + h, 1], [x, y + h, 1]], fill, o);
  const tube = (pts, w, color, out = 7) => {
    c.lineCap = c.lineJoin = "round"; const id = sid;
    trace(pts, false, 1.2); c.strokeStyle = INK; c.lineWidth = w + out * 2; c.stroke();
    sid = id; trace(pts, false, 1.2); c.strokeStyle = color; c.lineWidth = w; c.stroke();
  };
  const at = (x, y, r, s, fn) => { c.save(); c.translate(x, y); if (r) c.rotate(r); if (Array.isArray(s)) c.scale(s[0], s[1]); else c.scale(s || 1, s || 1); fn(); c.restore(); };
  const bend = (x, y, a1, l1, a2, l2) => { const ex = x + Math.sin(a1) * l1, ey = y + Math.cos(a1) * l1; return [[x, y], [ex, ey], [ex + Math.sin(a2) * l2, ey + Math.cos(a2) * l2]]; };
  const blinkAt = (t, seed = 1) => { const p = 2.7 + seed * 0.37, u = (t + seed) % p; return u < 0.07 ? u / 0.07 : u < 0.1 ? 1 : u < 0.2 ? 1 - (u - 0.1) / 0.1 : 0; };
  window.Ink = { INK, clamp, lerp, rnd, E, key, pulse, begin, trace, shape, line, oval, box, tube, at, bend, blinkAt, ctx: () => c };
})();
