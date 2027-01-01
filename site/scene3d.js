// Day 16: dependency-free 3D views drawn on canvas from data.js.
(() => {
  const D = window.AEROTWIN_DATA, $ = s => document.querySelector(s);
  const canvas = $("#c3d"), ctx = canvas.getContext("2d"), note = $("#note3d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let mode = "channel", yaw = -0.6, pitch = -0.4, zoom = 1, playing = !still, visible = false, t = 0, W = 0, H = 0, items = [];

  const { L, H: Hc } = D.config.physics, U = D.nondim.U;
  const uStar = y => 4 * y * (1 - y);              // y in [0,1]
  const X = x => -1.6 + 3.2 * x, Y = y => -0.55 + 1.1 * y;
  const dots = Array.from({ length: 140 }, (_, i) => ({ x: (i * 0.618) % 1, y: 0.04 + 0.92 * ((i * 0.377) % 1), z: ((i * 0.733) % 1) - 0.5 }));

  function project([x, y, z]) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = x * cy + z * sy, z1 = z * cy - x * sy;
    const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    const f = (mode === "errors" ? 0.8 : 1) * zoom * Math.min(W / 5, H / 3.3) * 4 / (4 + z2);
    return [W / 2 + x1 * f, H / 2 - y2 * f, z2];
  }
  const add = (pts, draw) => { const p = pts.map(project); items.push({ d: p.reduce((a, q) => a + q[2], 0) / p.length, p, draw }); };
  const path = p => { ctx.beginPath(); p.forEach((q, i) => ctx[i ? "lineTo" : "moveTo"](q[0], q[1])); };
  const face = (pts, fill) => add(pts, p => { path(p); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = "rgba(148,163,184,.5)"; ctx.stroke(); });
  const line = (a, b, col, w = 1.5) => add([a, b], p => { path(p); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); ctx.lineWidth = 1; });
  const dot = (a, col, r) => add([a], p => { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], r, 0, 7); ctx.fillStyle = col; ctx.fill(); });
  const text = (a, s) => add([a], p => { ctx.fillStyle = getComputedStyle(document.body).color; ctx.font = "12px sans-serif"; ctx.textAlign = "center"; ctx.fillText(s, p[0][0], p[0][1]); });
  const on = id => $(id).checked;

  function channel() {
    for (let i = 0; i < 16; i++) {                 // plates, shaded by pressure
      const a = i / 16, b = (i + 1) / 16, col = `hsla(${220 + 100 * a},70%,55%,.28)`;
      for (const y of [0, 1]) face([[X(a), Y(y), -0.6], [X(b), Y(y), -0.6], [X(b), Y(y), 0.6], [X(a), Y(y), 0.6]], col);
    }
    if (on("#lProfile")) for (const x0 of [0.08, 0.42, 0.76]) for (let j = 0; j < 12; j++) {
      const a = j / 12, b = (j + 1) / 12, px = y => X(x0) + 0.75 * uStar(y);
      face([[px(a), Y(a), -0.45], [px(b), Y(b), -0.45], [px(b), Y(b), 0.45], [px(a), Y(a), 0.45]], "rgba(56,189,248,.22)");
      line([X(x0), Y(b), 0], [px(b), Y(b), 0], "#38bdf8");
    }
    if (on("#lFlow")) for (const q of dots) {
      const x = (q.x + t * 0.25 * uStar(q.y)) % 1;
      line([X(x), Y(q.y), q.z], [X(Math.max(0, x - 0.03 * uStar(q.y))), Y(q.y), q.z], "#7dd3fc", 2);
    }
    if (on("#lSensor")) for (const s of D.sensors) dot([X(s[0] / L), Y(s[1] / Hc), 0], "#f59e0b", 3.5);
    text([X(0), -0.75, 0.6], "inlet"); text([X(1), -0.75, 0.6], `outlet (L = ${L} m)`);
  }

  function errors() {
    const key = $("#fit3d").value, rows = D.noise_study;
    const ns = [...new Set(rows.map(r => r.n_sensors))], noise = [...new Set(rows.map(r => r.noise_pct))];
    const max = Math.max(...rows.map(r => r.plain_error_pct));
    for (const r of rows) {
      const i = ns.indexOf(r.n_sensors), k = noise.indexOf(r.noise_pct);
      const x = -1.3 + i * 0.6, z = -0.75 + k * 0.45, y0 = -0.75, y1 = y0 + 1.4 * r[key] / max, w = 0.14;
      const c = s => `hsl(${200 + k * 40},70%,${s}%)`;
      const v = (dx, y, dz) => [x + dx * w, y, z + dz * w];
      for (const [a, b, s] of [[[-1, -1], [1, -1], 45], [[1, -1], [1, 1], 35], [[1, 1], [-1, 1], 45], [[-1, 1], [-1, -1], 35]])
        face([v(a[0], y0, a[1]), v(b[0], y0, b[1]), v(b[0], y1, b[1]), v(a[0], y1, a[1])], c(s));
      face([v(-1, y1, -1), v(1, y1, -1), v(1, y1, 1), v(-1, y1, 1)], c(62));
      if (r.noise_pct === 2 || r.noise_pct === 10) text([x, y1 + 0.08, z], r[key].toFixed(1) + "%");
    }
    ns.forEach((n, i) => text([-1.3 + i * 0.6, -0.9, -0.95], n + " sensors"));
    noise.forEach((n, k) => text([1.6, -0.75, -0.75 + k * 0.45], n + "% noise"));
  }

  function draw() {
    const r = canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
    W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    items = []; mode === "channel" ? channel() : errors();
    items.sort((a, b) => b.d - a.d).forEach(i => i.draw(i.p));
  }

  function setMode(m) {
    mode = m;
    document.querySelectorAll("[data-m3]").forEach(b => b.classList.toggle("active", b.dataset.m3 === m));
    $("#channelCtl").hidden = m !== "channel"; $("#errorCtl").hidden = m === "channel";
    note.textContent = m === "channel"
      ? `Not to scale: real channel is ${L / Hc} times longer than it is tall. Depth is for viewing only (flow is 2D). Peak velocity ${U} m/s.`
      : "Bar height = mean error of the parabola fit (values shown for 2% and 10% noise). Synthetic data, so this is a best case.";
    draw();
  }

  function downloadObj() {                          // velocity surface, real units
    const n = 30, rows = ["# velocity profile surface: x = u (m/s), y = height (m), z = depth (m, illustrative)"];
    for (let j = 0; j <= n; j++) for (const z of [0, Hc]) rows.push(`v ${U * uStar(j / n)} ${Hc * j / n} ${z}`);
    for (let j = 0; j < n; j++) { const a = 2 * j + 1; rows.push(`f ${a} ${a + 1} ${a + 3} ${a + 2}`); }
    const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: "velocity_profile.obj" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const turn = (dx, dy) => { yaw += dx; pitch = Math.max(-1.3, Math.min(1.3, pitch + dy)); draw(); };
  let last = null;
  canvas.onpointerdown = e => { last = e; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => { if (last) { turn((e.clientX - last.clientX) * 0.008, (last.clientY - e.clientY) * 0.008); last = e; } };
  canvas.onpointerup = canvas.onpointercancel = () => { last = null; };
  canvas.onkeydown = e => { const k = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (k) { e.preventDefault(); turn(...k); } };
  document.querySelectorAll("[data-m3]").forEach(b => b.onclick = () => setMode(b.dataset.m3));
  document.querySelectorAll("#model3d input, #model3d select").forEach(i => i.onchange = draw);
  $("#zin").onclick = () => { zoom = Math.min(2, zoom * 1.15); draw(); };
  $("#zout").onclick = () => { zoom = Math.max(0.5, zoom / 1.15); draw(); };
  $("#reset3d").onclick = () => { yaw = -0.6; pitch = -0.4; zoom = 1; draw(); };
  $("#play3d").textContent = playing ? "Pause" : "Play";
  $("#play3d").onclick = e => { playing = !playing; e.target.textContent = playing ? "Pause" : "Play"; };
  $("#obj3d").onclick = downloadObj;
  addEventListener("resize", draw);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) draw(); }).observe(canvas);
  let prev = 0;
  requestAnimationFrame(function loop(now) {
    if (visible && playing && mode === "channel") { t += Math.min(0.05, (now - prev) / 1000); draw(); }
    prev = now; requestAnimationFrame(loop);
  });
  setMode("channel");
})();
