/* film.js: every shot is placed by the voice timing (lib/timing.js). Change the voice, and the film re-times itself. */
(function () {
  const { INK, clamp, lerp, rnd, E, key, pulse, shape, line, oval, box, tube, at, blinkAt } = Ink;
  const { king, historian, horse, deer, brush, C } = Cast, W = 1080, H = 1920;
  const T = {}; TIMING.lines.forEach((l) => (T[l.id] = l)); const END = TIMING.duration;
  const X = () => Ink.ctx();
  const word = (l, i, part) => (l.words ? l.start + l.words[i] : lerp(l.start, l.end, part)); // when word i is spoken
  const fill = (c) => { X().fillStyle = c; X().fillRect(-900, -900, W + 2700, H + 1800); };
  const cam = (x, y, z, r, fn) => at(W / 2, 860, r || 0, z, () => at(-x, -y, 0, 1, fn));
  const shake = (t, a, d, amp) => { const u = pulse(t, a, d); return u <= 0 || u >= 1 ? [0, 0] : [Math.sin(t * 90) * amp * (1 - u), Math.cos(t * 77) * amp * (1 - u)]; };
  const say = (l, t) => t >= l.start && t < l.end;
  function big(txt, x, y, size, color, o = {}) {
    const c = X(); c.save(); c.translate(x, y); c.rotate(o.rot || 0); c.scale(o.s || 1, o.s || 1);
    c.font = `${size}px ${o.font || "HanSans"}`; c.textAlign = o.align || "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    if (!o.plain) { c.strokeStyle = INK; c.lineWidth = size * 0.2; c.strokeText(txt, 0, 0); } c.fillStyle = color; c.fillText(txt, 0, 0); c.restore();
  }
  function rays(cx, cy, t, a, b, n = 22, spin = 0.12) {
    fill(a); const c = X(); c.fillStyle = b;
    for (let i = 0; i < n; i++) { const g = (i / n) * 6.2832 + t * spin, w = 0.07 + rnd(i) * 0.07; c.beginPath(); c.moveTo(cx + Math.cos(g) * 130, cy + Math.sin(g) * 130); c.lineTo(cx + Math.cos(g - w) * 2200, cy + Math.sin(g - w) * 2200); c.lineTo(cx + Math.cos(g + w) * 2200, cy + Math.sin(g + w) * 2200); c.fill(); }
  }

  /* ---------- places ---------- */
  function mountain(x, y, w, h, col, snow) {
    shape([[x - w, y, 1], [x - w * 0.55, y - h * 0.5], [x - w * 0.18, y - h * 0.94], [x, y - h], [x + w * 0.2, y - h * 0.9], [x + w * 0.6, y - h * 0.46], [x + w, y, 1]], col, { lw: 8, j: 1 });
    for (const k of [0.72, 0.5]) line([[x - w * 0.5 * k, y - h * 0.32 * k], [x - w * 0.12, y - h * k], [x + w * 0.14, y - h * k * 0.94], [x + w * 0.5 * k, y - h * 0.28 * k]], snow, 9, { j: 1 });
  }
  function pine(x, y, s) {
    at(x, y, 0, s, () => { tube([[0, 0], [14, -120], [-10, -240], [6, -360]], 34, "#b04a2f"); for (const [a, b, r] of [[-86, -250, 92], [84, -290, 86], [0, -390, 112]]) shape([[a - r, b + 24], [a - r * 0.8, b - 24], [a - r * 0.3, b - 52], [a + r * 0.3, b - 52], [a + r * 0.85, b - 22], [a + r, b + 24], [a, b + 38]], "#1f6a46", { lw: 8 }); });
  }
  function field(scroll, o = {}) {
    fill(o.sky || "#bfe3d6"); oval(800, 470, 112, 112, C.RED, { lw: 8, j: 0.8 });
    const m = scroll * 0.06; for (let i = 0; i < 7; i++) { const x = ((i * 420 - m) % 2940 + 2940) % 2940 - 620; mountain(x, 1130, 370, 470 + rnd(i + 4) * 170, i % 2 ? "#2f8c84" : "#25706f", "#d8f0e2"); }
    shape([[-700, 1110, 1], [200, 1080], [620, 1120], [1500, 1085], [2700, 1110, 1], [2700, 2300, 1], [-700, 2300, 1]], "#d9b04c", { lw: 8, j: 0.8 });
    const n = scroll * 0.34; for (let i = 0; i < 6; i++) { const x = ((i * 460 - n) % 2760 + 2760) % 2760 - 500; pine(x, 1220 + (i % 2) * 24, 0.72); }
    shape([[-700, 1360, 1], [300, 1332], [760, 1370], [1500, 1340], [2700, 1360, 1], [2700, 2500, 1], [-700, 2500, 1]], "#e6a53a", { lw: 8, j: 0.8 });
    for (let i = 0; i < 13; i++) { const x = ((i * 210 + rnd(i) * 120 - scroll) % 2730 + 2730) % 2730 - 600, y = 1440 + rnd(i + 9) * 330; line([[x - 16, y], [x - 24, y - 40]], "#8a5a1e", 8); line([[x, y], [x + 2, y - 52]], "#8a5a1e", 8); line([[x + 16, y], [x + 26, y - 38]], "#8a5a1e", 8); }
  }
  function palace() {
    fill("#7e2a26"); // red hall
    box(110, 250, 860, 900, "#173a5e", { lw: 12 });
    X().save(); X().beginPath(); X().rect(118, 258, 844, 884); X().clip();
    oval(290, 420, 74, 74, "#f4efe2", { lw: 7 }); oval(790, 420, 74, 74, C.RED, { lw: 7 });
    mountain(180, 1000, 190, 380, "#2f8c84", "#d8f0e2"); mountain(900, 1000, 190, 380, "#2f8c84", "#d8f0e2"); mountain(340, 1010, 200, 450, "#25706f", "#d8f0e2"); mountain(740, 1010, 200, 450, "#25706f", "#d8f0e2"); mountain(540, 1020, 230, 590, "#2f8c84", "#d8f0e2");
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) oval(130 + i * 110 + (r % 2) * 55, 1040 + r * 44, 62, 44, r % 2 ? "#3f7fb8" : "#e9f3ee", { lw: 6 });
    X().restore();
    for (const x of [-10, 970]) { box(x, -40, 120, 1340, C.RED, { lw: 10 }); box(x - 8, 210, 136, 60, "#2f8c84", { lw: 8 }); box(x - 8, 282, 136, 26, C.GOLD, { lw: 7 }); }
    box(-100, 1250, 1280, 900, "#c98a3f", { lw: 10 }); for (let i = 0; i < 5; i++) line([[-100, 1330 + i * 130], [1180, 1330 + i * 130]], "#9c6527", 7);
  }
  const rock = (x, y, s) => at(x, y, 0, s, () => { shape([[-190, 0, 1], [-170, -110], [-80, -186], [50, -170], [150, -100], [190, 0, 1]], "#8d95a5", { lw: 9 }); line([[-90, -130], [-40, -90], [-60, -40]], "#5f6778", 8); });
  const bush = (x, y, s, w = 0) => at(x, y, Math.sin(w * 40) * 0.03 * (w ? 1 : 0), s, () => { shape([[-200, 0, 1], [-216, -90], [-140, -164], [-50, -190], [60, -196], [150, -150], [214, -80], [200, 0, 1]], "#2c7d4c", { lw: 9 }); for (const [a, b] of [[-100, -80], [10, -110], [110, -70]]) line([[a - 26, b], [a, b - 26], [a + 28, b]], "#1a5733", 8); });
  function dust(x, y, u, n = 11, R = 420) { if (u <= 0 || u >= 1) return; const m = n * 2, q = []; for (let i = 0; i < m; i++) { const s = i % 2 ? 1 : -1, d = E.out3(u) * R * (0.35 + rnd(i) * 0.95); q.push([x + s * d, y - rnd(i + 20) * 150 * E.out3(u) - u * 50 * rnd(i + 5), (34 + rnd(i + 3) * 78) * Math.pow(1 - u, 0.7)]); } for (const [a, b, r] of q) oval(a, b, r + 8, r * 0.86 + 8, INK, { lw: 0 }); for (const [a, b, r] of q) oval(a, b, r, r * 0.86, "#f3dba8", { lw: 0 }); for (const [a, b, r] of q) oval(a + r * 0.2, b + r * 0.25, r * 0.62, r * 0.5, "#e6c583", { lw: 0 }); }
  function clods(t, cx, cy) { for (let i = 0; i < 14; i++) { const a = rnd(i) * 6.28, d = 300 + rnd(i + 7) * 480 + t * 60, r = 12 + rnd(i + 3) * 26; shape([[cx + Math.cos(a) * d - r, cy + Math.sin(a) * d], [cx + Math.cos(a) * d, cy + Math.sin(a) * d - r], [cx + Math.cos(a) * d + r, cy + Math.sin(a) * d], [cx + Math.cos(a) * d, cy + Math.sin(a) * d + r * 0.8]], i % 3 ? "#6b3a1c" : C.GOLD, { lw: 6 }); } }

  /* ---------- the opening image; also the picture inside the book, so the film loops ---------- */
  function hook(t) {
    rays(540, 660, t, "#e2452c", "#f0643a");
    at(800, 330, -0.5 - t * 0.12, 0.62, () => horse({ y: 330, panic: 1, neck: -0.35, legs: [[1.3 + Math.sin(t * 13) * 0.3, 0.6], [-1.2, -0.3 + Math.sin(t * 11) * 0.3], [0.7, 1.5], [-0.6 + Math.sin(t * 12) * 0.3, -1.2]] }));
    clods(t, 540, 690);
    const z = 1.42 + t * 0.07;
    at(500, 700 + t * 18, 2.72 + t * 0.2, z, () => king({ y: 330, legs: "fly", kick: Math.sin(t * 12) * 0.22, mouth: "scream", wide: 1.4, brow: 1.1, hat: 0.4 + t * 0.12, hatY: -26 - t * 16, aL: [-2.1 + Math.sin(t * 14) * 0.25, 90, -2.7, 85], aR: [2.1 + Math.sin(t * 13 + 1) * 0.25, 90, 2.7, 85], lookY: -0.6 }));
  }
  function rider(t, o = {}) {
    const ph = t * 13, b = Math.abs(Math.sin(ph * 0.5)) * -34;
    at(o.x || 0, (o.y || 0) + b, Math.sin(ph * 0.5) * 0.045 + (o.rot || 0), o.s || 1, () => {
      const kg = (behind) => at(-10, -330, -0.06, 0.92, () => king({ legs: "none", ...o.k, behind }));
      horse({ ph, neck: Math.sin(ph) * 0.07 });
      kg(true);
      if (o.bow) { at(228, -590, 0.05, 1, () => { line([[-10, -170], [70, -80], [78, 0], [70, 80], [-10, 170]], "#7b3f1d", 18); line([[-10, -168, 1], [-104, 0, 1], [-10, 168, 1]], "#fffdf6", 6); line([[-104, 0], [120, 0]], "#c98a3f", 9); shape([[112, -16, 1], [150, 0, 1], [112, 16, 1]], "#cfd6df", { lw: 5 }); }); }
      tube([[70, -430], [96, -330], [60, -270]], 40, "#f6efe0"); oval(66, -256, 40, 24, C.BLACK, { lw: 6 });
    });
  }

  /* ---------- shots ---------- */
  const S = {};
  S.fall = (t) => hook(t);
  S.shh = (t, a) => { // "then ordered a cover-up"
    const u = t - a; fill("#3a2752"); rays(540, 700, t, "#3a2752", "#46305f", 16, 0.05);
    const l = u < 0.45 ? 0 : u < 0.85 ? -1 : u < 1.3 ? 1 : 0;
    at(540, 1660, 0, 1, () => king({ s: 2.25 * lerp(1.12, 1, E.out5(clamp(u / 0.25))), shh: 1, aL: [-0.4, 90, 0, 85], frontR: false, aR: [0.6, 1, 0.2, 1], lookX: l, brow: 0.5, tilt: 0.5, wide: 1.1, hat: 0.5, leaf: 1, mouth: "o" }));
  };
  S.hunt = (t, a) => {
    const u = t - a, sc = t * 1250; field(sc);
    deer({ x: 860 + Math.sin(u * 2) * 26, y: 1390 - Math.abs(Math.sin(t * 5.5)) * 130, ph: t * 11, s: 1.05, front: 1, lookX: -1 });
    rider(t, { x: 380, y: 1540, s: 1.02, bow: 1, k: { turn: 0.8, lookX: 0.8, tilt: 1, brow: -0.2, mouth: "smirk", aL: [0.9, 90, 1.5, 100], aR: [1.45, 95, 1.5, 70], frontR: 1, blink: blinkAt(t) } });
    for (let i = 0; i < 4; i++) { const v = (t * 2.4 + i * 0.25) % 1; oval(150 - v * 260, 1540 - v * 60, 46 * (1 - v), 38 * (1 - v), "#f3dba8", { lw: 6 }); }
    const p = E.spring(clamp((u - 0.05) / 0.5)); big("KOREA, 1404", 510, 370, 132, "#fffdf6", { s: p, rot: -0.04 });
  };
  S.problem = (t, a) => { // he glances back; whip-pan to the man running behind him
    const u = t - a, l = T.l03, mid = word(l, 7, 0.56) - 0.1 - a, w = E.io(clamp((u - mid + 0.12) / 0.26));
    const sc = t * 1250; field(sc - w * 900);
    at(w * 1500, 0, 0, 1, () => rider(t, { x: 440, y: 1800, s: 1.55, k: { turn: -1, lookX: -1, brow: u > 0.6 ? 0.9 : 0.1, wide: u > 0.6 ? 1.25 : 1, mouth: u > 0.6 ? "wobble" : "flat", aL: [0.7, 80, 1.4, 90], aR: [1.2, 80, 1.5, 70], blink: u > 0.45 && u < 0.6 ? 1 : 0 } }));
    const x = -1500 + w * 1500 + 500, b = -Math.abs(Math.sin(t * 9)) * 44;
    historian({ x, y: 1590 + b, s: 1.62, legs: "run", phase: t * 18, scrib: t, rot: 0.07, flap: Math.sin(t * 30), blink: blinkAt(t, 3), turn: 0.35, lookX: 0.3 });
    for (let i = 0; i < 3; i++) { const v = (t * 2 + i / 3) % 1; shape([[x - 120 - v * 170, 760 - v * 90 + i * 60], [x - 138 - v * 170, 792 - v * 90 + i * 60], [x - 104 - v * 170, 794 - v * 90 + i * 60]], "#8fd0ee", { lw: 5 }); }
    const n = u - mid - 0.22; if (n > 0) big("THE HISTORIAN", 512, 350, 104, C.GOLD, { s: E.spring(clamp(n / 0.5)), rot: 0.03 });
  };
  S.everything = (t, a, b) => { // three habits, three notes
    const k = Math.min(2, Math.floor(((t - a) / (b - a)) * 3)), s = a + (k * (b - a)) / 3, u = t - s, pop = lerp(1.06, 1, E.out5(clamp(u / 0.18)));
    cam(540, 860, pop, 0, () => {
      palace(); const kx = 340, ky = 1500;
      if (k === 0) { const v = E.out3(clamp((u - 0.22) / 0.2)); king({ x: kx, y: ky, s: 1.32, hy: v * 26, headRot: v * 0.16 - (u < 0.22 ? 0.16 : 0), blink: 1, mouth: u < 0.22 ? "o" : "scream", brow: u < 0.22 ? 1 : -0.5, sq: u < 0.22 ? 1.04 : 0.95 }); if (v > 0) for (let i = 0; i < 9; i++) oval(kx + 120 + v * (120 + rnd(i) * 230), 970 + (rnd(i + 5) - 0.5) * 260 * v, 13, 13, "#bfe6f5", { lw: 5 }); big("ACHOO!", 520, 370, 130, "#fffdf6", { s: v, rot: -0.08 }); }
      if (k === 1) { king({ x: kx, y: ky, s: 1.32, headRot: 0.2, hx: 20, blink: 1, mouth: "talk", hat: 0.5, sq: 1 + Math.sin(u * 9) * 0.02 }); const r = 26 + Math.abs(Math.sin(u * 5)) * 44; oval(kx + 150, 1010 - r * 0.6, r, r, "#cdeef8", { lw: 6 }); for (let i = 0; i < 3; i++) big("Z", 420 + i * 92, 470 - i * 66, 76 + i * 26, "#fffdf6", { rot: Math.sin(t * 4 + i) * 0.14 }); }
      if (k === 2) { const w = Math.sin(t * 26) * 0.16; king({ x: kx, y: ky, s: 1.32, turn: -0.6, lookX: -0.7, lookY: 0.5, mouth: "smile", blink: 0.4, brow: 0.5, aL: [-0.95, 92, 0.55 + w, 70], frontL: 1 }); for (const d of [-1, 1]) line([[kx - 250 + d * 14, 1280 + d * 20], [kx - 284 + d * 14, 1280 + d * 28]], INK, 9); big("scratch scratch", 480, 390, 84, "#fffdf6", { rot: -0.05 }); }
      historian({ x: 805, y: 1530, s: 1.28, flip: 1, scrib: t, turn: 0.7, lookX: 0.8, lookY: -0.2, brow: k === 2 ? 0.8 : 0, blink: blinkAt(t, 5) });
    });
  };
  S.peek = (t, a, b) => {
    const u = (t - a) / (b - a), p = E.io(clamp(u / 0.42)), slam = u > 0.62, r = slam ? E.out5(clamp((u - 0.62) / 0.12)) : 0;
    cam(540 + p * 40, 860, lerp(1.04, 1.16, E.io(clamp(u / 0.6))), 0, () => {
      palace(); const px = p * (1 - r);
      king({ x: 330 + px * 90, y: 1500, s: 1.32, hx: px * 92, hy: -px * 26 + r * 12, headRot: px * 0.24, turn: slam ? -0.9 : 1, lookX: slam ? -1 : 1, lookY: slam ? -0.6 : 0.8, wide: slam ? 0.9 : 1.2, brow: slam ? 0.9 : 0.3, mouth: slam ? "o" : "smirk", sq: 1 + px * 0.05 });
      historian({ x: 830, y: 1530, s: 1.28, flip: slam ? 0 : 1, scrib: slam ? 0 : t, turn: slam ? -0.9 : 0.4, lookX: slam ? -1 : 0, brow: slam ? -0.5 : 0, headRot: slam ? -0.05 : 0, half: slam ? 0.42 : 0.62, sq: slam ? lerp(1.06, 1, r) : 1 });
      if (slam) { const q = clamp((u - 0.62) / 0.3); if (q < 1) for (let i = 0; i < 6; i++) { const g = -2.6 + i * 0.42, d = 150 + E.out3(q) * 90; line([[760 + Math.cos(g) * d, 1100 + Math.sin(g) * d], [760 + Math.cos(g) * (d + 60 * (1 - q)), 1100 + Math.sin(g) * (d + 60 * (1 - q))]], "#fffdf6", 14); } }
    });
    if (slam) big("NOPE.", 540, 380, 150, C.GOLD, { s: E.spring(clamp((u - 0.62) / 0.24)), rot: -0.05 });
  };
  S.trip = (t, a, hit) => { // the horse goes down, the king goes up, the king comes down
    const l = T.l06, down = word(l, 6, 0.4), fly = down + 0.12, gone = t >= down, u = clamp((t - down) / 0.5), k = shake(t, hit, 0.5, 42);
    const sc = gone ? down * 1250 + E.out3(clamp((t - down) / 0.8)) * 620 : t * 1250;
    at(k[0], k[1], 0, 1, () => {
      field(sc);
      const rx = 1180 - (Math.min(t, down) - (down - 0.62)) * 1100; if (t > down - 0.75) rock(rx - (sc - Math.min(sc, down * 1250)) * 0.6, 1590, 0.62);
      if (!gone) rider(t, { x: 420, y: 1540, s: 1.1, k: { turn: 0.9, lookX: 1, mouth: "smile", tilt: 0.6, aL: [0.8, 80, 1.4, 90], aR: [1.3, 80, 1.5, 70] } });
      else at(420 + u * 60, 1540 + u * 60, E.out3(u) * 0.62, 1.1, () => horse({ panic: 1, neck: 0.35 * u, legs: [[-0.9 * u, -1.6 * u], [-0.7, -0.9], [-1.1 * u, -1.7 * u], [-0.5, -1.1]] }));
      dust(640, 1560, clamp((t - down) / 0.7), 7, 330);
      if (t >= fly && t < hit) { const v = (t - fly) / (hit - fly), y = 1180 - Math.sin(v * Math.PI) * 660 + v * v * 420, x = lerp(470, 600, v); at(x, y - 60, lerp(0.5, 3.3, E.io(v)), 1.05 + Math.sin(v * Math.PI) * 0.3, () => king({ y: 330, legs: "fly", kick: Math.sin(t * 16) * 0.25, mouth: "scream", wide: 1.5, brow: 1.2, hat: v, hatY: -v * 50, aL: [-2.1 + Math.sin(t * 17) * 0.4, 90, -2.7, 85], aR: [2.1 + Math.sin(t * 15) * 0.4, 90, 2.7, 85] })); }
      if (t >= hit) { const v = t - hit, wob = Math.exp(-v * 5) * Math.sin(v * 30) * 0.14; X().save(); X().beginPath(); X().rect(-100, -100, 1300, 1610); X().clip(); at(600, 1510, Math.PI + wob, [1.25 * (1 + Math.exp(-v * 9) * 0.2), 1.25 * (1 - Math.exp(-v * 9) * 0.25)], () => king({ y: 420, legs: "fly", kick: Math.sin(t * 7) * 0.16, aL: [-1.4, 60, -1.2, 40], aR: [1.4, 60, 1.2, 40] })); X().restore(); shape([[330, 1540, 1], [430, 1478], [600, 1500], [770, 1474], [880, 1540, 1]], "#c98a2c", { lw: 8 }); dust(600, 1520, clamp(v / 0.9), 11, 520); }
    });
    if (t >= hit && t < hit + 0.07) { fill("#fffdf6"); }
  };
  S.fine = (t, a) => { // he checks both sides; we can see what he cannot
    const u = t - a, L = T.l08, R = T.l09, O = T.l10, zoom = 1 + E.io(clamp((t - O.start) / (O.end - O.start + 0.3))) * 0.3;
    const turn = key(t, [[L.start - 0.05, 0], [L.start + 0.16, -1, "back"], [R.start - 0.05, -1], [R.start + 0.18, 1, "back"], [O.start, 1], [O.start + 0.2, 0, "back"]]);
    const upR = key(t, [[L.start + 0.3, 0], [L.start + 0.52, 1, "out3"], [R.start - 0.12, 1], [R.start + 0.02, 0, "in2"]]), upL = key(t, [[R.start + 0.34, 0], [R.start + 0.54, 1, "out3"], [O.start - 0.1, 1], [O.start + 0.04, 0, "in2"]]);
    cam(540, 860 + (zoom - 1) * 520, zoom, 0, () => {
      field(4200);
      const hide = (y, fn) => { X().save(); X().beginPath(); X().rect(-900, -900, 3000, 900 + y); X().clip(); fn(); X().restore(); };
      if (upR > 0.01) hide(1470, () => historian({ x: 905, y: 1700 - upR * 345, s: 0.98, legs: "none", scrib: t, turn: -0.7, lookX: -0.9, blink: 0 }));
      bush(905, 1490, 1.02, upR > 0.02 && upR < 0.98 ? t : 0);
      if (upL > 0.01) hide(1480, () => historian({ x: 150, y: 1700 - upL * 340, s: 0.98, legs: "none", scrib: t, turn: 0.7, lookX: 0.9 }));
      rock(150, 1500, 1.08);
      const rise = E.back(clamp(u / 0.35)), ok = say(T.l07, t) || t < T.l07.end + 0.25;
      king({ x: 530, y: 1530 + (1 - rise) * 300, s: 1.3, turn, lookX: turn, hat: 0.6, leaf: 1, mouth: ok ? "smile" : "grit", wide: ok ? 1 : 1.25, brow: ok ? 0.8 : 0.4, tilt: ok ? 0 : 0.6, sq: lerp(0.86, 1, E.spring(clamp(u / 0.5))), blink: ok && u > 0.4 && u < 0.52 ? 1 : 0, aR: ok ? [1.1, 90, 2.7, 80] : [0.7, 90, 0.2, 85], frontR: ok, aL: [-0.7, 90, -0.2, 85] });
      dust(530, 1540, clamp(u / 0.7 + 0.2), 8, 420);
    });
  };
  S.whisper = (t, a, sneak) => { // one held close-up: the order, then the silence
    const u = t - a, l = T.l11, after = t > l.end, z = 1 + clamp(u / 4) * 0.07;
    rays(540, 640, 0, "#2c2350", "#342a5c", 14, 0);
    cam(540, 860, z, 0, () => {
      if (sneak > 0) historian({ x: 905, y: 1700 - E.out3(sneak) * 470 + 500, s: 1.5, legs: "none", book: false, turn: -0.5, lookX: -0.7 });
      const m = say(l, t) ? ["o", "talk", "flat", "talk"][Math.floor(t * 9) % 4] : "flat", ey = after ? key(t, [[l.end + 0.5, 0], [l.end + 0.9, 1], [T.l12.end - 0.1, 1]]) : Math.sin(u * 7) > 0.2 ? 0.7 : -0.7;
      king({ x: 500, y: 1720, s: 2.2, hat: 0.6, leaf: 1, mouth: after ? "wobble" : m, lookX: ey, brow: after ? 0.8 : 0.1, tilt: after ? 0 : 0.8, wide: after ? 1.2 : 0.95, headRot: after ? 0 : 0.05, blink: after && t > l.end + 0.2 && t < l.end + 0.32 ? 1 : 0, aL: after ? [-0.6, 90, -0.1, 85] : [-1.5, 92, 2.2, 70], frontL: !after, aR: [0.5, 90, 0.1, 85] });
    });
  };
  S.twist = (t, a) => {
    const u = t - a, k = shake(t, a, 0.4, 30), z = lerp(1.5, 1, E.out5(clamp(u / 0.28))) + u * 0.03; at(k[0], k[1], 0, 1, () => {
      rays(540, 700, t, "#f6b22c", "#fbc85a", 24, 0.2);
      cam(540, 860, z, 0, () => {
        king({ x: 215, y: 1290, s: 0.98, turn: 0.8, lookX: 1, wide: 1.5, brow: 1.3, mouth: "scream", hat: 0.6, hatY: -Math.abs(Math.sin(t * 12)) * 14, aL: [-2.3, 90, -2.8, 80], aR: [2.3 + Math.sin(t * 20) * 0.1, 90, 2.8, 80] });
        historian({ x: 640, y: 1830, s: 1.86, scrib: t, half: 0.6, blink: u > 1 && u < 1.14 ? 1 : 0, mouth: u > 1.15 ? "smirk" : "flat", lookX: u > 1.15 ? -0.8 : 0, turn: u > 1.15 ? -0.3 : 0 });
      });
    });
  };
  function plate(x, y, k, t) { const c = X(); c.save(); c.translate(x, y); c.scale(k, k); c.beginPath(); c.rect(0, 0, W, H); c.clip(); hook(t); c.restore(); }
  function pages(t, tFall, tOrder, still) {
    box(40, 330, 1000, 1120, "#2b5fae", { lw: 12 }); box(66, 306, 474, 1110, C.PAPER, { lw: 9 }); box(540, 306, 474, 1110, "#f7ead0", { lw: 9 });
    for (let i = 0; i < 6; i++) line([[600 + i * 68, 340], [600 + i * 68, 1380]], "#dcbf97", 3, { j: 0.4 });
    if (t >= tFall) { const u = E.out5(clamp((t - tFall) / 0.2)), k = 0.385; at(303, 860, still ? 0 : (1 - u) * 0.1 - 0.012, lerp(1.25, 1, u), () => { const e = still ? 6 * (1 - E.io(clamp((t - 1e6) * 3))) : 6; if (e > 0.3) box(-W * k / 2 - e, -H * k / 2 - e, W * k + 2 * e, H * k + 2 * e, INK, { lw: e }); plate(-W * k / 2, -H * k / 2, k, 0); }); }
    const q = [..."勿令史官知之"], c = X(), d = tOrder == null ? 0 : (t - tOrder) / 0.17;
    q.forEach((ch, i) => { if (d > i) { const u = clamp(d - i); c.save(); c.globalAlpha = u; c.translate(908, 420 + i * 158); c.scale(lerp(1.3, 1, u), lerp(1.3, 1, u)); c.font = "164px Brush"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = INK; c.fillText(ch, 0, 0); c.restore(); } });
    const e = still ? 1 : E.back(clamp((d - 2.5) / 1.4)); if (tOrder != null && d > 2.5) at(688, 640, -0.04, e, () => { box(-142, -190, 284, 380, "#ffd24a", { lw: 8 }); ["\u201CDo not", "let the", "historian", "know.\u201D"].forEach((s, i) => big(s, 0, -128 + i * 84, 50, INK, { plain: 1 })); });
    if (d > 0 && d < 6.6) brush(938 + Math.sin(t * 40) * 26, 440 + Math.min(5.4, d) * 158, 0.42);
    return d;
  }
  S.page = (t, a) => { // the real sentence from the 1404 entry
    const o = T.l15.start, u = t - a, go = E.io(clamp((t - o + 0.15) / 0.3)); fill("#5b2a22"); for (let i = 0; i < 6; i++) line([[-60, 180 + i * 330], [1140, 160 + i * 330]], "#74382c", 10);
    cam(lerp(303, 720, go), lerp(840, 850, go), lerp(1.55, 1.18, go) + u * 0.02, lerp(-0.03, 0.02, go), () => pages(t, a, o));
  };
  S.deer = (t, a, b) => { // the running gag breaks on the third beat
    const u = (t - a) / (b - a), p = E.io(clamp((u - 0.42) / 0.16));
    cam(540 + p * 700, 860, 1, 0, () => {
      field(4200); pine(1560, 1300, 1.05);
      const lift = E.back(clamp((u - 0.08) / 0.16)); at(200, 1450 - lift * 190, -lift * 0.35, 1, () => rock(0, 0, 0.95));
      king({ x: 500, y: 1452, s: 1.26, turn: -0.9, lookX: -1, lookY: 0.9, hat: 0.6, leaf: 1, brow: 0.2, tilt: 1, mouth: "grit", aL: [-1.5, 92, -2.1, 92], frontL: 1, headRot: -0.1 });
      deer({ x: 1200, y: 1530, s: 1.62, stand: 1, writer: 1, front: 1, scrib: u > 0.8 ? 0 : t, lookX: u > 0.8 ? 0.2 : 0.9 });
    });
  };
  S.today = (t, a) => { // push into the picture until it is the first frame again
    const u = clamp((t - a) / (END - a)), z = Math.exp(lerp(0, Math.log(1 / 0.385), E.in2(clamp(u * 1.004)))), k = 0.385;
    const cx = 303, cy = 860, f = E.io(clamp(u * 1.6)), X0 = lerp(540, cx, f), Y0 = lerp(900, cy, f), sy = lerp(860, 960, E.in2(u));
    fill("#0f3b40"); const c = X();
    c.save(); c.translate(W / 2, sy); c.scale(z * lerp(0.9, 1, f), z * lerp(0.9, 1, f)); c.translate(-X0, -Y0);
    c.fillStyle = "#1a565b"; c.beginPath(); c.moveTo(330, -900); c.lineTo(750, -900); c.lineTo(1500, 1500); c.lineTo(-420, 1500); c.fill();
    box(-60, 1440, 1200, 900, "#d9d3c4", { lw: 12 }); box(300, 1530, 480, 130, "#fffdf6", { lw: 8 }); c.fillStyle = INK; c.textAlign = "center"; c.font = "62px HanSans"; c.fillText("KOREA, 1404", 540, 1616);
    pages(1e6 + Math.max(0, u - 0.62), 0, 0, 1);
    line([[-20, 1440], [-20, 210], [1100, 210], [1100, 1440]], "#bfe6e6", 9); line([[900, 260], [1040, 420]], "#e8ffff", 16); line([[860, 300], [960, 416]], "#e8ffff", 8);
    c.restore();
  };

  const hit = T.l06.end + 0.12, g = 0.08, half = word(T.l01, 6, 0.53) - 0.1;
  const CUTS = [
    [0, "fall"], [half, "shh"], [T.l02.start - g, "hunt"], [T.l03.start - g, "problem"], [T.l04.start - g, "everything"], [T.l05.start - g, "peek"], [T.l06.start - g, "trip"],
    [T.l07.start - 0.16, "fine"], [T.l11.start - 0.2, "whisper"], [T.l13.start - 0.03, "twist"], [T.l14.start - 0.05, "page"], [T.l16.start - 0.12, "deer"], [T.l17.start - 0.1, "today"], [END, null]];
  function paint(ctx, t, grain) {
    t = Math.min(t, END - 0.0001); Ink.begin(ctx, t); ctx.setTransform(1, 0, 0, 1, 0, 0);
    let i = CUTS.findIndex((c, k) => t >= c[0] && t < CUTS[k + 1][0]); const [a, n] = CUTS[i], b = CUTS[i + 1][0];
    if (n === "trip") S.trip(t, a, hit); else if (n === "whisper") S.whisper(t, a, clamp((t - (T.l12.end - 0.15)) / 0.55)); else S[n](t, a, b);
    if (grain) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 0.5; const k = Math.floor(t * 9) % 4; ctx.drawImage(grain, -(k % 2) * 40, -(k >> 1) * 40); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
  }
  window.Film = { paint, CUTS, hit, half, END };
  window.CUES = Object.fromEntries(CUTS.slice(0, -1).map((c) => [c[1], c[0]])); Object.assign(CUES, { hit, end: END, down: word(T.l06, 6, 0.4), whip: word(T.l03, 7, 0.56) - 0.1, slam: lerp(CUES.peek, CUES.trip, 0.62), popR: T.l08.start + 0.3, popL: T.l09.start + 0.34, order: T.l15.start, sneak: T.l12.end - 0.15, deerPan: lerp(CUES.deer, CUES.today, 0.42) });
})();
