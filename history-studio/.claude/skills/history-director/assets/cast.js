/* cast.js: the King (square, blue, loud eyebrows), the Historian (thin, green, never blinks fast), a horse and a deer. */
(function () {
  const { INK, clamp, lerp, shape, line, oval, box, tube, at, bend } = Ink;
  const SKIN = "#f0bd8c", BLUE = "#2458b8", BLUE2 = "#1b4390", GOLD = "#f3bd3a", RED = "#d8402b", GREEN = "#3f9a62", BLACK = "#241f2c", PAPER = "#fbf1da";
  const D = { lookX: 0, lookY: 0, blink: 0, wide: 1, brow: 0, tilt: 0, turn: 0, mouth: "flat", headRot: 0, hx: 0, hy: 0, hat: 0, hatY: 0, sq: 1, s: 1, x: 0, y: 0, rot: 0, legs: "stand" };

  function eye(x, y, r, p, half) {
    const open = clamp(1 - p.blink) * p.wide * (half || 1);
    if (open < 0.12) return line([[x - r, y], [x, y + r * 0.25], [x + r, y]], INK, 7);
    oval(x, y, r, r * 1.12 * open, "#fffdf6", { lw: 6 });
    const k = Ink.ctx(); k.save(); Ink.trace([[x - r, y - r * open], [x + r, y - r * open], [x + r, y + r * open], [x - r, y + r * open]], true, 0); k.restore();
    oval(x + p.lookX * r * 0.5, y + p.lookY * r * 0.42 * open, r * 0.42, r * 0.46 * Math.min(1, open), INK, { lw: 0, j: 0.4 });
    oval(x + p.lookX * r * 0.5 - r * 0.13, y + p.lookY * r * 0.42 * open - r * 0.16, r * 0.12, r * 0.12, "#fff", { lw: 0, j: 0 });
    if (half) line([[x - r * 1.1, y - r * 0.9 * open], [x + r * 1.1, y - r * 0.9 * open]], INK, 9);
  }
  function mouth(kind, x, y, w) {
    if (kind === "flat") line([[x - w * 0.5, y], [x + w * 0.5, y]], INK, 8);
    else if (kind === "smirk") line([[x - w * 0.5, y + 4], [x, y + 6], [x + w * 0.6, y - 10]], INK, 8);
    else if (kind === "smile") shape([[x - w * 0.6, y - 6, 1], [x, y], [x + w * 0.6, y - 6, 1], [x, y + w * 0.62]], "#7c1f26", { lw: 7 });
    else if (kind === "o") oval(x, y + 6, w * 0.26, w * 0.32, "#7c1f26", { lw: 7 });
    else if (kind === "scream") { oval(x, y + w * 0.2, w * 0.5, w * 0.62, "#7c1f26", { lw: 8 }); oval(x, y + w * 0.5, w * 0.28, w * 0.2, "#e4695f", { lw: 0 }); }
    else if (kind === "grit") { box(x - w * 0.55, y - 12, w * 1.1, 28, "#fffdf6", { lw: 7 }); for (let i = -1; i < 2; i++) line([[x + i * w * 0.27, y - 12], [x + i * w * 0.27, y + 16]], INK, 5); }
    else if (kind === "wobble") line([[x - w * 0.5, y], [x - w * 0.25, y - 9], [x, y + 5], [x + w * 0.25, y - 9], [x + w * 0.5, y + 2]], INK, 8);
    else if (kind === "talk") oval(x, y + 4, w * 0.34, w * 0.2, "#7c1f26", { lw: 7 });
  }
  const hand = (p, r = 26) => oval(p[0], p[1], r, r * 0.95, SKIN, { lw: 7 });

  function king(q) {
    const p = { ...D, ...q };
    at(p.x, p.y, p.rot, [p.s * (p.flip ? -1 : 1) * (2 - p.sq), p.s * p.sq], () => {
      const f = p.legs === "fly";
      if (f) { for (const [x, a, b] of [[-55, -0.9 + (p.kick || 0), -0.2], [55, 0.8 - (p.kick || 0), 1.6]]) { const L = bend(x, -60, a, 80, b, 80); tube(L, 50, "#f6efe0"); oval(L[2][0], L[2][1], 44, 28, BLACK, { lw: 6 }); } }
      else if (p.legs === "stand") { oval(-58, -10, 52, 26, BLACK, { lw: 6 }); oval(58, -10, 52, 26, BLACK, { lw: 6 }); }
      const aL = p.aL || [-0.5, 90, -0.15, 85], aR = p.aR || [0.5, 90, 0.15, 85];
      const L = bend(-108, -300, aL[0], aL[1], aL[2], aL[3]), R = bend(108, -300, aR[0], aR[1], aR[2], aR[3]);
      const arm = (A) => { tube(A, 74, BLUE); const n = A.length, d = Math.hypot(A[n - 1][0] - A[n - 2][0], A[n - 1][1] - A[n - 2][1]) || 1, u = [(A[n - 1][0] - A[n - 2][0]) / d, (A[n - 1][1] - A[n - 2][1]) / d]; tube([[A[n - 1][0] - u[0] * 4, A[n - 1][1] - u[1] * 4], [A[n - 1][0] + u[0] * 10, A[n - 1][1] + u[1] * 10]], 60, "#fffdf6", 6); hand([A[n - 1][0] + u[0] * 38, A[n - 1][1] + u[1] * 38]); };
      if (p.behind !== false) { if (!p.frontL) arm(L); if (!p.frontR) arm(R); }
      shape([[-112, -345], [0, -362], [112, -345], [140, -180], [172, -34, 1], [0, -16], [-172, -34, 1], [-140, -180]], BLUE, { lw: 9 });
      shape([[60, -340], [112, -345], [140, -180], [172, -34, 1], [92, -22], [96, -180]], BLUE2, { stroke: null });
      line([[-46, -352], [0, -282], [46, -352]], "#fffdf6", 18); line([[-46, -352], [0, -282], [46, -352]], RED, 7);
      oval(0, -222, 52, 52, GOLD, { lw: 7 });
      line([[-24, -206], [-30, -238], [-2, -248], [8, -222], [-6, -208], [18, -200], [30, -226], [20, -246]], "#a8641a", 8);
      shape([[-146, -160], [0, -146], [146, -160], [150, -126], [0, -112], [-150, -126]], RED, { lw: 7 });
      for (const x of [-92, -40, 40, 92]) box(x - 14, -152 + Math.abs(x) * -0.05, 28, 26, GOLD, { lw: 5 });
      box(-22, -150, 44, 34, "#fffdf6", { lw: 6 });
      at(p.hx + p.turn * 10, -345 + p.hy, p.headRot, 1, () => {
        const t = p.turn;
        // hat wings behind the head
        at(p.hat * 20, p.hatY, p.hat * 0.25, 1, () => { for (const s of [-1, 1]) shape([[s * 40 - t * 26, -210], [s * 92 - t * 30, -318], [s * 48 - t * 30, -330], [s * 10 - t * 26, -220]], BLACK, { lw: 7 }); });
        oval(-112 - t * 14 + (t > 0 ? -2 : 10) * t, -92, 20, 30, SKIN); oval(112 - t * 14, -92, 20, 30, SKIN);
        shape([[-108, -170], [0, -186], [108, -170], [116, -80], [84, -4], [0, 16], [-84, -4], [-116, -80]], SKIN, { lw: 9 });
        const m = t * 34;
        oval(-74 + m, -58, 24, 15, "#e88d6d", { lw: 0 }); oval(74 + m, -58, 24, 15, "#e88d6d", { lw: 0 });
        eye(-46 + m, -100, 32, p); eye(46 + m, -100, 32, p);
        for (const s of [-1, 1]) line([[s * 82 + m, -148 - p.brow * 24 + s * p.tilt * 4], [s * 46 + m, -160 - p.brow * 26], [s * 12 + m, -146 - p.brow * 22 - p.tilt * 16]], INK, 17);
        shape([[-14 + m * 1.25, -78], [16 + m * 1.25, -80], [22 + m * 1.35, -52], [-18 + m * 1.35, -52]], "#e2a273", { lw: 6 });
        mouth(p.mouth, m, -16, 62);
        for (const s of [-1, 1]) line([[s * 4 + m, -40], [s * 36 + m, -36], [s * 62 + m, -14]], INK, 12);
        shape([[-24 + m, 6], [24 + m, 6], [6 + m, 66, 1]], INK, { lw: 5 });
        at(p.hat * 26, p.hatY, p.hat * 0.25, 1, () => {
          shape([[-114, -156, 1], [-104, -226], [-40, -252], [40, -252], [104, -226], [114, -156, 1], [0, -174]], BLACK, { lw: 8 });
          shape([[-62 + t * 12, -236], [-40, -296], [40, -296], [62 + t * 12, -236]], "#39323f", { lw: 7 });
          line([[-108, -178], [0, -196], [108, -178]], GOLD, 7);
        });
        if (p.leaf) at(-34 + p.hat * 20, -276 + p.hatY, -0.7, 1.15, () => { shape([[0, 0], [26, -34], [6, -70], [-20, -34]], "#7fb24a", { lw: 6 }); line([[0, 4], [3, -52]], INK, 4); });
      });
      if (p.behind !== false) { if (p.frontL) arm(L); if (p.frontR) arm(R); }
      if (p.shh) { const A = bend(108, -300, 1.0, 112, -2.05, 128); tube(A, 74, BLUE); tube([[74, -302], [60, -308]], 58, "#fffdf6", 6); tube([[22, -330], [8, -408]], 22, SKIN, 6); hand([30, -318], 36); }
    });
  }

  function brush(x, y, r) { at(x, y, r, 1, () => { tube([[0, 0], [0, -120]], 11, "#b9793b", 5); shape([[-13, -4], [13, -4], [9, 24], [0, 50, 1], [-9, 24]], BLACK, { lw: 4 }); }); }

  function historian(q) {
    const p = { ...D, half: 0.62, book: true, scrib: 0, ...q };
    at(p.x, p.y, p.rot, [p.s * (p.flip ? -1 : 1) * (2 - p.sq), p.s * p.sq], () => {
      if (p.legs === "run") { const a = Math.sin(p.phase) * 0.9; for (const [x, k] of [[-22, a], [22, -a]]) { const L = bend(x, -110, k, 60, k - 0.5, 62); tube(L, 36, "#f6efe0"); oval(L[2][0] + 14, L[2][1], 34, 18, BLACK, { lw: 6 }); } }
      else if (p.legs !== "none") { oval(-36, -8, 38, 20, BLACK, { lw: 6 }); oval(36, -8, 38, 20, BLACK, { lw: 6 }); }
      const B = p.legs === "run" ? -96 : -18;
      shape([[-66, -430], [0, -442], [66, -430], [84, -250], [112, B, 1], [0, B + 14], [-112, B, 1], [-84, -250]], GREEN, { lw: 9 });
      shape([[30, -434], [66, -430], [84, -250], [112, B, 1], [60, B + 8], [52, -250]], "#2c7849", { stroke: null });
      line([[-32, -436], [0, -380], [32, -436]], "#fffdf6", 14);
      shape([[-86, -268], [0, -256], [86, -268], [90, -240], [0, -228], [-90, -240]], BLACK, { lw: 5 });
      at(p.hx + p.turn * 8, -432 + p.hy, p.headRot, 1, () => {
        const t = p.turn, m = t * 26;
        for (const s of [-1, 1]) shape([[s * 60, -196], [s * 176, -214 + (p.flap || 0) * s * 10], [s * 188, -186], [s * 172, -168], [s * 60, -176]], BLACK, { lw: 7 });
        shape([[-74, -178], [0, -190], [74, -178], [82, -90], [48, 0], [0, 18], [-48, 0], [-82, -90]], "#f3c99b", { lw: 9 });
        eye(-34 + m, -104, 25, p, p.half); eye(34 + m, -104, 25, p, p.half);
        for (const s of [-1, 1]) line([[s * 60 + m, -146 - p.brow * 20], [s * 14 + m, -146 - p.brow * 26]], INK, 9);
        line([[2 + m * 1.3, -94], [14 + m * 1.4, -60], [-4 + m * 1.3, -56]], INK, 7);
        mouth(p.mouth, m, -26, 44);
        line([[-3 + m, 14], [m, 60]], INK, 7); line([[4 + m, 14], [6 + m, 54]], INK, 5);
        shape([[-80, -166, 1], [-76, -222], [76, -222], [80, -166, 1], [0, -178]], BLACK, { lw: 8 });
        shape([[-50, -220], [-44, -276], [44, -276], [50, -220]], "#39323f", { lw: 7 });
      });
      if (p.book) {
        const w = p.scrib ? Math.sin(p.scrib * 34) * 14 : 0, w2 = p.scrib ? Math.cos(p.scrib * 21) * 7 : 0;
        tube(bend(-66, -385, -0.5, 80, 0.95, 88), 46, GREEN);
        at(-6, -300, -0.08, 1, () => { box(-70, -44, 140, 98, "#2b5fae", { lw: 7 }); box(-60, -52, 120, 92, PAPER, { lw: 6 }); for (let i = 0; i < 4; i++) line([[-40 + i * 24, -40], [-40 + i * 24, 22 - i * 5]], "#8b7f73", 5); });
        hand([-62, -276], 21);
        const h = [66 + w, -338 + w2]; tube([[66, -385], [112, -330], h], 44, GREEN); brush(h[0] - 12, h[1] + 6, 0.5); hand(h, 22);
      }
    });
  }

  function horse(q) {
    const p = { ph: 0, s: 1, x: 0, y: 0, rot: 0, panic: 0, neck: 0, ...q };
    at(p.x, p.y, p.rot, [p.s * (p.flip ? -1 : 1), p.s], () => {
      const C = "#f6ead2", C2 = "#e0cda9", leg = (x, y, a, b, col) => { const L = bend(x, y, a, 118, b, 118); tube(L, 40, col); at(L[2][0], L[2][1], -b, 1, () => box(-26, -6, 54, 34, BLACK, { lw: 6 })); };
      const g = (o) => [Math.sin(p.ph + o) * 0.85, Math.sin(p.ph + o - 0.9) * 0.8 - 0.25];
      let a = g(0.5), b = g(2.7); if (p.legs) { a = p.legs[0]; b = p.legs[1]; }
      leg(150, -290, a[0], a[1], C2); leg(-150, -300, b[0], b[1] + 0.1, C2);
      line([[-226, -360], [-300, -372 + Math.sin(p.ph) * 26], [-350, -300 + Math.sin(p.ph + 1) * 30]], INK, 46);
      shape([[-222, -384], [-120, -432], [30, -408], [170, -424], [226, -352], [186, -262], [40, -236], [-120, -240], [-218, -276]], C, { lw: 10 });
      a = p.legs ? p.legs[2] : g(0); b = p.legs ? p.legs[3] : g(2.2); leg(182, -290, a[0], a[1], C); leg(-178, -300, b[0], b[1] + 0.1, C);
      at(180, -384, p.neck, 1, () => {
        shape([[-50, -20], [-10, -120], [40, -210], [106, -200], [96, -90], [46, 34]], C, { lw: 10 });
        shape([[-56, -14], [-34, -120], [18, -226], [44, -232], [28, -160], [-4, -70], [-18, 10]], BLACK, { lw: 6 });
        at(82, -204, 0.55, 1, () => {
          shape([[-46, -52], [30, -48], [116, -28], [150, 8], [134, 44], [70, 46], [-30, 48]], C, { lw: 10 });
          shape([[-34, -46], [-46, -104], [-4, -58]], C, { lw: 8 }); oval(132, 6, 6, 8, INK, { lw: 0 });
          if (p.panic) { oval(26, -14, 24, 26, "#fffdf6", { lw: 6 }); oval(30, -10, 8, 9, INK, { lw: 0 }); shape([[92, 34], [136, 36], [118, 80], [88, 66]], "#7c1f26", { lw: 7 }); } else { oval(26, -12, 11, 13, INK, { lw: 0 }); line([[96, 30], [134, 30]], INK, 6); }
          line([[60, -44], [66, 46]], RED, 10); line([[-20, -50], [60, -10]], RED, 10);
        });
      });
      if (p.saddle !== false) { shape([[-70, -424], [60, -412], [74, -300], [-80, -300]], RED, { lw: 8 }); line([[-66, -318], [66, -318]], GOLD, 10); }
    });
  }

  function deer(q) {
    const p = { ph: 0, s: 1, x: 0, y: 0, rot: 0, ...q };
    at(p.x, p.y, p.rot, [p.s * (p.flip ? -1 : 1), p.s], () => {
      const C = "#c9793c", leg = (x, a, b) => tube(bend(x, -150, a, 72, b, 78), 20, "#a35c2b"), k = Math.sin(p.ph);
      if (p.stand) { leg(-70, 0, 0); leg(62, 0, 0); leg(-46, 0.05, 0); leg(84, -0.05, 0); } else { leg(-70, -0.9 * k - 0.3, -0.9 * k); leg(70, 0.9 * k + 0.4, 0.7 * k); leg(-54, -0.7 * k - 0.2, -0.8 * k); leg(86, 0.8 * k + 0.2, 0.6 * k); }
      shape([[-110, -214], [-20, -226], [84, -216], [108, -160], [40, -126], [-80, -130], [-122, -170]], C, { lw: 9 }); oval(-112, -186, 24, 28, "#fff6e4", { lw: 6 });
      shape([[60, -200], [92, -300], [136, -298], [118, -168]], C, { lw: 9 });
      shape([[96, -346], [140, -356], [206, -318], [196, -292], [134, -284], [98, -300]], C, { lw: 9 });
      for (const s of [0, 26]) line([[110 + s, -350], [104 + s, -410], [120 + s, -440]], "#7a4a24", 11);
      shape([[104, -338], [58, -368], [92, -312]], C, { lw: 7 }); oval(200, -312, 11, 9, INK, { lw: 0 });
      if (p.front) { oval(136, -326, 17, 18, "#fffdf6", { lw: 5 }); oval(138 + (p.lookX || 0) * 7, -324, 8, 9, INK, { lw: 0 }); } else oval(146, -326, 10, 12, INK, { lw: 0 });
      if (p.writer) { at(196, -216, 0.12, 1, () => { box(-52, -34, 104, 74, "#2b5fae", { lw: 6 }); box(-44, -40, 88, 70, PAPER, { lw: 5 }); for (let i = 0; i < 3; i++) line([[-26 + i * 24, -28], [-26 + i * 24, 14]], "#8b7f73", 5); }); const w = Math.sin((p.scrib || 0) * 34) * 10; tube([[92, -190], [150, -170], [206 + w, -236]], 20, "#a35c2b"); brush(202 + w, -232, 0.5); }
    });
  }
  window.Cast = { king, historian, horse, deer, brush, C: { SKIN, BLUE, GOLD, RED, GREEN, BLACK, PAPER } };
})();
