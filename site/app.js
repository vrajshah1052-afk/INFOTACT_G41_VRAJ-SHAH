/* AeroTwin Task 2 Interactive Showcase App */
(function () {
  "use strict";

  const D = window.AEROTWIN_DATA;
  if (!D) {
    document.body.innerHTML = "<p style='padding:40px;font-family:sans-serif'>Missing data.js — run <code>python site/build_data.py</code> first.</p>";
    return;
  }

  const CFG = D.config.physics;
  const MU = CFG.mu, H = CFG.H, L = CFG.L, RHO = CFG.rho, BASE_DPDX = CFG.dPdx;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---------- Tooltip ----------
  const tipEl = $("#tooltip");
  function showTip(html, evt) {
    tipEl.innerHTML = html;
    tipEl.classList.add("show");
    tipEl.setAttribute("aria-hidden", "false");
    const pad = 14;
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    const rect = tipEl.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 10) x = evt.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = evt.clientY - rect.height - pad;
    tipEl.style.left = `${Math.max(8, x)}px`;
    tipEl.style.top = `${Math.max(8, y)}px`;
  }
  function hideTip() {
    tipEl.classList.remove("show");
    tipEl.setAttribute("aria-hidden", "true");
  }

  // ---------- Theme Toggle ----------
  const rootEl = document.documentElement;
  function setTheme(theme) {
    rootEl.setAttribute("data-theme", theme);
    $("#themeIcon").textContent = theme === "dark" ? "☀" : "☾";
    $("#themeLabel").textContent = theme === "dark" ? "Light" : "Dark";
    try { localStorage.setItem("aerotwin-theme", theme); } catch (_) {}
    renderAllCharts();
  }
  try {
    const saved = localStorage.getItem("aerotwin-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  } catch (_) {}
  $("#themeToggle").addEventListener("click", () => {
    setTheme(rootEl.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });

  // ---------- Scroll-spy nav ----------
  const navLinks = $$(".nav-links a");
  const sections = navLinks.map((a) => $(a.getAttribute("href"))).filter(Boolean);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${e.target.id}`));
      }
    });
  }, { rootMargin: "-30% 0px -55% 0px" });
  sections.forEach((s) => io.observe(s));

  // ---------- Color helpers ----------
  function lerp(a, b, t) { return a + (b - a) * t; }
  function viridisTurbo(t) {
    // Smooth dark-blue -> cyan -> emerald -> amber ramp
    const stops = [
      [0.0, [14, 24, 60]],
      [0.32, [2, 132, 199]],
      [0.62, [16, 185, 129]],
      [0.85, [245, 158, 11]],
      [1.0, [254, 240, 138]],
    ];
    t = Math.max(0, Math.min(1, t));
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i];
      const [t1, c1] = stops[i + 1];
      if (t <= t1) {
        const k = (t - t0) / (t1 - t0);
        return `rgb(${Math.round(lerp(c0[0], c1[0], k))},${Math.round(lerp(c0[1], c1[1], k))},${Math.round(lerp(c0[2], c1[2], k))})`;
      }
    }
    return "rgb(254,240,138)";
  }

  function pressureColor(t) {
    // t=0 (outlet -1 Pa) -> deep slate/indigo, t=1 (inlet 0 Pa) -> bright cyan-violet
    const r = Math.round(lerp(17, 56, t));
    const g = Math.round(lerp(24, 150, t));
    const b = Math.round(lerp(66, 224, t));
    return `rgb(${r},${g},${b})`;
  }

  function cssVar(name) {
    return getComputedStyle(rootEl).getPropertyValue(name).trim();
  }

  // ---------- HiDPI Canvas helper ----------
  function setupCanvas(canvas, logicalW, logicalH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(logicalW * dpr);
    canvas.height = Math.round(logicalH * dpr);
    canvas.style.width = "100%";
    canvas.style.height = "auto";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  // ---------- KPI Strip ----------
  const kpis = [
    { label: "Reynolds No.", value: D.derived.reynolds.toFixed(1), sub: "Laminar (< 2,000)", color: "var(--emerald)" },
    { label: "PDE Residual", value: "0.0", sub: `FD max ${D.reports.physics.pde_residual.pde_residual_finite_difference.max_abs.toExponential(2)}`, color: "var(--cyan)" },
    { label: "Peak Velocity U", value: `${D.derived.u_max.toFixed(4)}`, sub: "m/s at y = H/2", color: "var(--text)" },
    { label: "Training Points", value: "2,400", sub: "2,000 colloc + 400 BC", color: "var(--violet)" },
    { label: "Sparse Sensors", value: "60", sub: "2% Gaussian noise", color: "var(--amber)" },
    { label: "BC Violations", value: "0 / 200", sub: "10 / 10 tests pass", color: "var(--emerald)" },
  ];
  $("#kpiStrip").innerHTML = kpis.map((k) => `
    <div class="kpi">
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value" style="color:${k.color}">${k.value}</div>
      <div class="kpi-sub">${k.sub}</div>
    </div>
  `).join("");

  // ---------- HERO LIVE POISEUILLE SIMULATION ----------
  const heroCanvas = $("#heroCanvas");
  const HW = 760, HH = 290;
  const heroCtx = setupCanvas(heroCanvas, HW, HH);
  const heroPad = { l: 44, r: 22, t: 24, b: 40 };
  const heroPlotW = HW - heroPad.l - heroPad.r;
  const heroPlotH = HH - heroPad.t - heroPad.b;

  const heroLayers = { pressure: true, profile: true, sensors: true, bc: false };
  let heroPlaying = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let simDpdx = BASE_DPDX;
  let heroHover = null;

  const particles = Array.from({ length: 180 }, (_, i) => ({
    xn: Math.random(),
    yn: (i + 0.5) / 180 * 0.94 + 0.03,
    size: 1.5 + Math.random() * 1.4,
    alpha: 0.45 + Math.random() * 0.5,
  }));

  function updateHeroRegime() {
    const uMax = (-simDpdx * H * H) / (8 * MU);
    const uMean = (-simDpdx * H * H) / (12 * MU);
    const re = (RHO * uMean * H) / MU;
    const pOut = simDpdx * L;
    $("#dpdxVal").textContent = `${simDpdx} Pa/m`;
    $("#heroScaleChip").innerHTML = `U<sub>max</sub> = ${uMax.toFixed(4)} m/s · Δp = ${pOut.toFixed(1)} Pa`;
    const banner = $("#regimeBanner");
    const isTurb = re >= 2000;
    banner.classList.toggle("turbulent", isTurb);
    $("#regimeText").textContent = isTurb
      ? `Re = ${re.toFixed(0)} ≥ 2000 — Transition/turbulent! Laminar Poiseuille assumption breaks down (like pre-Day-9 bug)`
      : `Re = ${re.toFixed(1)} < 2000 — Laminar regime valid (exact Poiseuille solution applies)`;
  }

  $("#dpdxSlider").addEventListener("input", (e) => {
    simDpdx = Number(e.target.value);
    updateHeroRegime();
  });
  $("#simResetDpdx").addEventListener("click", () => {
    simDpdx = BASE_DPDX;
    $("#dpdxSlider").value = String(BASE_DPDX);
    updateHeroRegime();
  });
  $("#simPlayBtn").addEventListener("click", (e) => {
    heroPlaying = !heroPlaying;
    e.currentTarget.textContent = heroPlaying ? "Pause" : "Play";
    e.currentTarget.classList.toggle("active", heroPlaying);
  });
  $$("[data-hero-layer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.heroLayer;
      heroLayers[key] = !heroLayers[key];
      btn.classList.toggle("active", heroLayers[key]);
    });
  });

  heroCanvas.addEventListener("mousemove", (e) => {
    const rect = heroCanvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * HW;
    const my = ((e.clientY - rect.top) / rect.height) * HH;
    const xn = (mx - heroPad.l) / heroPlotW;
    const yn = 1 - (my - heroPad.t) / heroPlotH;
    if (xn >= 0 && xn <= 1 && yn >= 0 && yn <= 1) {
      heroHover = { xn, yn };
      const u = (-simDpdx / (2 * MU)) * (H * yn * H - (yn * H) ** 2);
      const p = simDpdx * xn * L;
      $("#heroProbe").textContent = `x*=${xn.toFixed(2)} y*=${yn.toFixed(2)} | u=${u.toFixed(4)} m/s | p=${p.toFixed(2)} Pa`;
    } else {
      heroHover = null;
    }
  });
  heroCanvas.addEventListener("mouseleave", () => {
    heroHover = null;
    $("#heroProbe").textContent = "Hover channel to inspect (x, y, u, p)";
  });

  let lastTs = performance.now();
  function drawHero(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    const speedFactor = Math.min(Math.abs(simDpdx) / 5, 4.5);
    const reNow = (RHO * ((-simDpdx * H * H) / (12 * MU)) * H) / MU;
    const isTurb = reNow >= 2000;

    heroCtx.clearRect(0, 0, HW, HH);
    heroCtx.fillStyle = "#060b16";
    heroCtx.fillRect(0, 0, HW, HH);

    // Pressure field background
    if (heroLayers.pressure) {
      const grad = heroCtx.createLinearGradient(heroPad.l, 0, heroPad.l + heroPlotW, 0);
      grad.addColorStop(0, "rgba(56, 189, 248, 0.36)");
      grad.addColorStop(0.5, "rgba(99, 102, 241, 0.22)");
      grad.addColorStop(1, "rgba(30, 27, 75, 0.42)");
      heroCtx.fillStyle = grad;
      heroCtx.fillRect(heroPad.l, heroPad.t, heroPlotW, heroPlotH);
    } else {
      heroCtx.fillStyle = "rgba(15, 23, 42, 0.7)";
      heroCtx.fillRect(heroPad.l, heroPad.t, heroPlotW, heroPlotH);
    }

    // Subtle interior guide lines
    heroCtx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    heroCtx.lineWidth = 1;
    heroCtx.beginPath();
    for (let i = 1; i < 4; i++) {
      const gy = heroPad.t + (heroPlotH * i) / 4;
      heroCtx.moveTo(heroPad.l, gy);
      heroCtx.lineTo(heroPad.l + heroPlotW, gy);
    }
    heroCtx.stroke();

    // Update & draw particles
    for (const pt of particles) {
      const uNorm = 4 * pt.yn * (1 - pt.yn);
      if (heroPlaying) {
        pt.xn += dt * 0.24 * speedFactor * uNorm;
        if (pt.xn > 1) pt.xn -= 1;
      }
      const jitter = isTurb && heroPlaying ? Math.sin(ts * 0.015 + pt.xn * 30 + pt.yn * 20) * 3.5 : 0;
      const px = heroPad.l + pt.xn * heroPlotW;
      const py = heroPad.t + (1 - pt.yn) * heroPlotH + jitter;
      const tailLen = Math.max(4, 24 * uNorm * Math.min(speedFactor, 2.2));
      heroCtx.strokeStyle = isTurb
        ? `rgba(251, 113, 133, ${pt.alpha * 0.75})`
        : `rgba(56, 189, 248, ${pt.alpha * (0.35 + 0.65 * uNorm)})`;
      heroCtx.lineWidth = pt.size * 0.9;
      heroCtx.beginPath();
      heroCtx.moveTo(Math.max(heroPad.l, px - tailLen), py);
      heroCtx.lineTo(px, py);
      heroCtx.stroke();

      heroCtx.fillStyle = isTurb ? "#fda4af" : viridisTurbo(uNorm);
      heroCtx.beginPath();
      heroCtx.arc(px, py, pt.size * 0.7, 0, Math.PI * 2);
      heroCtx.fill();
    }

    // Parabolic velocity profile curve overlay
    if (heroLayers.profile) {
      const anchors = [0.16, 0.5, 0.82];
      const maxArrow = 58;
      for (const axn of anchors) {
        const x0 = heroPad.l + axn * heroPlotW;
        heroCtx.strokeStyle = "rgba(226, 232, 240, 0.25)";
        heroCtx.lineWidth = 1;
        heroCtx.beginPath();
        heroCtx.moveTo(x0, heroPad.t);
        heroCtx.lineTo(x0, heroPad.t + heroPlotH);
        heroCtx.stroke();

        // Arrows
        heroCtx.strokeStyle = "rgba(56, 189, 248, 0.75)";
        heroCtx.lineWidth = 1.25;
        for (let k = 1; k < 10; k++) {
          const yn = k / 10;
          const uN = 4 * yn * (1 - yn);
          const py = heroPad.t + (1 - yn) * heroPlotH;
          const len = uN * maxArrow;
          heroCtx.beginPath();
          heroCtx.moveTo(x0, py);
          heroCtx.lineTo(x0 + len, py);
          heroCtx.stroke();
        }

        // Smooth parabola
        heroCtx.strokeStyle = isTurb ? "#fb7185" : "#7dd3fc";
        heroCtx.lineWidth = 2.2;
        heroCtx.beginPath();
        for (let k = 0; k <= 40; k++) {
          const yn = k / 40;
          const uN = 4 * yn * (1 - yn);
          const px = x0 + uN * maxArrow;
          const py = heroPad.t + (1 - yn) * heroPlotH;
          if (k === 0) heroCtx.moveTo(px, py);
          else heroCtx.lineTo(px, py);
        }
        heroCtx.stroke();
      }
    }

    // BC points
    if (heroLayers.bc) {
      const bcColors = ["#10b981", "#10b981", "#38bdf8", "#fb7185"];
      for (const b of D.boundary) {
        const px = heroPad.l + (b[0] / L) * heroPlotW;
        const py = heroPad.t + (1 - b[1] / H) * heroPlotH;
        heroCtx.fillStyle = bcColors[b[2]];
        heroCtx.fillRect(px - 1.5, py - 1.5, 3, 3);
      }
    }

    // Sparse sensors
    if (heroLayers.sensors) {
      for (const s of D.sensors) {
        const px = heroPad.l + (s[0] / L) * heroPlotW;
        const py = heroPad.t + (1 - s[1] / H) * heroPlotH;
        heroCtx.fillStyle = "rgba(245, 158, 11, 0.92)";
        heroCtx.beginPath();
        heroCtx.arc(px, py, 2.7, 0, Math.PI * 2);
        heroCtx.fill();
        heroCtx.strokeStyle = "#060b16";
        heroCtx.lineWidth = 0.8;
        heroCtx.stroke();
      }
    }

    // Walls (no-slip)
    heroCtx.strokeStyle = "#e2e8f0";
    heroCtx.lineWidth = 2.5;
    heroCtx.beginPath();
    heroCtx.moveTo(heroPad.l, heroPad.t);
    heroCtx.lineTo(heroPad.l + heroPlotW, heroPad.t);
    heroCtx.moveTo(heroPad.l, heroPad.t + heroPlotH);
    heroCtx.lineTo(heroPad.l + heroPlotW, heroPad.t + heroPlotH);
    heroCtx.stroke();

    // Axis labels
    heroCtx.fillStyle = "rgba(148, 163, 184, 0.85)";
    heroCtx.font = "11px Consolas, monospace";
    heroCtx.fillText("y = H", 4, heroPad.t + 4);
    heroCtx.fillText("y = 0", 4, heroPad.t + heroPlotH + 3);
    heroCtx.fillText("INLET p=0", heroPad.l, heroPad.t - 8);
    const outLabel = `OUTLET p=${(simDpdx * L).toFixed(1)} Pa`;
    heroCtx.fillText(outLabel, heroPad.l + heroPlotW - heroCtx.measureText(outLabel).width, heroPad.t - 8);

    // Crosshair hover
    if (heroHover) {
      const hx = heroPad.l + heroHover.xn * heroPlotW;
      const hy = heroPad.t + (1 - heroHover.yn) * heroPlotH;
      heroCtx.strokeStyle = "rgba(255,255,255,0.4)";
      heroCtx.setLineDash([4, 4]);
      heroCtx.lineWidth = 1;
      heroCtx.beginPath();
      heroCtx.moveTo(hx, heroPad.t);
      heroCtx.lineTo(hx, heroPad.t + heroPlotH);
      heroCtx.moveTo(heroPad.l, hy);
      heroCtx.lineTo(heroPad.l + heroPlotW, hy);
      heroCtx.stroke();
      heroCtx.setLineDash([]);
      heroCtx.fillStyle = "#fff";
      heroCtx.beginPath();
      heroCtx.arc(hx, hy, 4, 0, Math.PI * 2);
      heroCtx.fill();
    }

    requestAnimationFrame(drawHero);
  }
  updateHeroRegime();
  requestAnimationFrame(drawHero);

  // ---------- DOMAIN EXPLORER ----------
  const domCanvas = $("#domainCanvas");
  const DW = 760, DH = 390;
  const domCtx = setupCanvas(domCanvas, DW, DH);
  const domPad = { l: 58, r: 22, t: 22, b: 48 };
  const domW = DW - domPad.l - domPad.r;
  const domH = DH - domPad.t - domPad.b;

  let unitMode = "phys";
  const domLayers = { heatmap: "u", colloc: true, bc: true, sensors: true };

  $("#noiseSummaryRow").textContent =
    `Full-grid sensor noise residuals — u: mean ${D.derived.u_res_mean.toExponential(2)} m/s, std ${D.derived.u_res_std.toExponential(2)} m/s | ` +
    `p: mean ${D.derived.p_res_mean.toExponential(2)} Pa, std ${D.derived.p_res_std.toExponential(2)} Pa`;

  function drawDomain() {
    domCtx.clearRect(0, 0, DW, DH);
    domCtx.fillStyle = "#060b16";
    domCtx.fillRect(0, 0, DW, DH);

    const { n_x, n_y, u_exact, p_exact } = D.grid;
    const cellW = domW / n_x;
    const cellH = domH / n_y;
    const uMax = D.derived.u_max;
    const pMin = D.derived.p_outlet;

    if (domLayers.heatmap !== "none") {
      for (let j = 0; j < n_y; j++) {
        for (let i = 0; i < n_x; i++) {
          const idx = j * n_x + i;
          const color = domLayers.heatmap === "u"
            ? viridisTurbo(u_exact[idx] / uMax)
            : pressureColor((p_exact[idx] - pMin) / (0 - pMin));
          domCtx.fillStyle = color;
          domCtx.fillRect(domPad.l + i * cellW, domPad.t + (n_y - 1 - j) * cellH, cellW + 0.6, cellH + 0.6);
        }
      }
      // Subtle dark scrim so points stand out clearly
      domCtx.fillStyle = "rgba(6, 11, 22, 0.24)";
      domCtx.fillRect(domPad.l, domPad.t, domW, domH);
    } else {
      domCtx.fillStyle = "#0b1220";
      domCtx.fillRect(domPad.l, domPad.t, domW, domH);
    }

    if (domLayers.colloc) {
      domCtx.fillStyle = "rgba(196, 181, 253, 0.58)";
      for (const c of D.collocation) {
        const px = domPad.l + (c[0] / L) * domW;
        const py = domPad.t + (1 - c[1] / H) * domH;
        domCtx.fillRect(px - 1, py - 1, 2.1, 2.1);
      }
    }

    if (domLayers.bc) {
      const bcColors = ["#10b981", "#10b981", "#38bdf8", "#fb7185"];
      for (const b of D.boundary) {
        const px = domPad.l + (b[0] / L) * domW;
        const py = domPad.t + (1 - b[1] / H) * domH;
        domCtx.fillStyle = bcColors[b[2]];
        domCtx.beginPath();
        domCtx.arc(px, py, 2.7, 0, Math.PI * 2);
        domCtx.fill();
      }
    }

    if (domLayers.sensors) {
      for (const s of D.sensors) {
        const px = domPad.l + (s[0] / L) * domW;
        const py = domPad.t + (1 - s[1] / H) * domH;
        domCtx.fillStyle = "#f59e0b";
        domCtx.beginPath();
        domCtx.arc(px, py, 4.4, 0, Math.PI * 2);
        domCtx.fill();
        domCtx.strokeStyle = "#060b16";
        domCtx.lineWidth = 1.4;
        domCtx.stroke();
      }
    }

    // Highlight active x-slice from slider
    const sliceIdx = Number($("#xSliceSlider").value);
    const sx = domPad.l + (sliceIdx / (n_x - 1)) * domW;
    domCtx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    domCtx.setLineDash([5, 4]);
    domCtx.lineWidth = 1.4;
    domCtx.beginPath();
    domCtx.moveTo(sx, domPad.t);
    domCtx.lineTo(sx, domPad.t + domH);
    domCtx.stroke();
    domCtx.setLineDash([]);

    // Frame & ticks
    domCtx.strokeStyle = "rgba(226, 232, 240, 0.45)";
    domCtx.lineWidth = 1.2;
    domCtx.strokeRect(domPad.l, domPad.t, domW, domH);

    domCtx.fillStyle = "#cbd5e1";
    domCtx.font = "11px Consolas, monospace";
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const xLabel = unitMode === "phys" ? (t * L).toFixed(2) : t.toFixed(2);
      const yLabel = unitMode === "phys" ? (t * H).toFixed(4) : t.toFixed(2);
      domCtx.textAlign = "center";
      domCtx.fillText(xLabel, domPad.l + t * domW, domPad.t + domH + 17);
      domCtx.textAlign = "right";
      domCtx.fillText(yLabel, domPad.l - 7, domPad.t + (1 - t) * domH + 4);
    }
    domCtx.textAlign = "center";
    domCtx.fillStyle = "#94a3b8";
    domCtx.fillText(unitMode === "phys" ? "x [m]" : "x* = x / L [-]", domPad.l + domW / 2, DH - 10);
    domCtx.save();
    domCtx.translate(14, domPad.t + domH / 2);
    domCtx.rotate(-Math.PI / 2);
    domCtx.fillText(unitMode === "phys" ? "y [m]" : "y* = y / H [-]", 0, 0);
    domCtx.restore();
    domCtx.textAlign = "left";
  }

  domCanvas.addEventListener("mousemove", (e) => {
    const rect = domCanvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * DW;
    const my = ((e.clientY - rect.top) / rect.height) * DH;
    const xn = (mx - domPad.l) / domW;
    const yn = 1 - (my - domPad.t) / domH;
    if (xn < 0 || xn > 1 || yn < 0 || yn > 1) { hideTip(); return; }

    // Find nearest sparse sensor first
    let nearestSensor = null, minD = 0.028;
    for (const s of D.sensors) {
      const dx = s[0] / L - xn, dy = s[1] / H - yn;
      const d = Math.hypot(dx, dy);
      if (d < minD) { minD = d; nearestSensor = s; }
    }
    if (nearestSensor) {
      const [x, y, ue, pe, us, ps] = nearestSensor;
      const html = unitMode === "phys"
        ? `<strong style="color:#f59e0b">Sparse Sensor</strong><br>x=${x.toFixed(4)} m · y=${y.toFixed(5)} m<br>u_exact=${ue.toFixed(5)} · u_sensor=${us.toFixed(5)} m/s<br>p_exact=${pe.toFixed(3)} · p_sensor=${ps.toFixed(3)} Pa`
        : `<strong style="color:#f59e0b">Sparse Sensor (non-dim)</strong><br>x*=${(x/L).toFixed(3)} · y*=${(y/H).toFixed(3)}<br>u*=${(us/D.nondim.U).toFixed(3)} (exact ${(ue/D.nondim.U).toFixed(3)})<br>p*=${(ps/D.nondim.P).toFixed(3)} (exact ${(pe/D.nondim.P).toFixed(3)})`;
      showTip(html, e);
      return;
    }

    const { n_x, n_y, xs, ys, u_exact, p_exact, u_sensor } = D.grid;
    const ix = Math.min(n_x - 1, Math.max(0, Math.round(xn * (n_x - 1))));
    const iy = Math.min(n_y - 1, Math.max(0, Math.round(yn * (n_y - 1))));
    const idx = iy * n_x + ix;
    const html = unitMode === "phys"
      ? `<strong style="color:#38bdf8">Grid [${ix}, ${iy}]</strong><br>x=${xs[ix].toFixed(4)} m · y=${ys[iy].toFixed(5)} m<br>u_exact=${u_exact[idx].toFixed(5)} m/s<br>u_sensor=${u_sensor[idx].toFixed(5)} m/s<br>p_exact=${p_exact[idx].toFixed(4)} Pa`
      : `<strong style="color:#38bdf8">Grid [${ix}, ${iy}] (non-dim)</strong><br>x*=${(xs[ix]/L).toFixed(3)} · y*=${(ys[iy]/H).toFixed(3)}<br>u*=${(u_exact[idx]/D.nondim.U).toFixed(3)}<br>p*=${(p_exact[idx]/D.nondim.P).toFixed(3)}`;
    showTip(html, e);
  });
  domCanvas.addEventListener("mouseleave", hideTip);

  $$("#domainLayers [data-layer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const layer = btn.dataset.layer;
      if (layer === "grid_u") {
        domLayers.heatmap = domLayers.heatmap === "u" ? "none" : "u";
        $('[data-layer="grid_u"]').classList.toggle("active", domLayers.heatmap === "u");
        $('[data-layer="grid_p"]').classList.remove("active");
      } else if (layer === "grid_p") {
        domLayers.heatmap = domLayers.heatmap === "p" ? "none" : "p";
        $('[data-layer="grid_p"]').classList.toggle("active", domLayers.heatmap === "p");
        $('[data-layer="grid_u"]').classList.remove("active");
      } else {
        domLayers[layer] = !domLayers[layer];
        btn.classList.toggle("active", domLayers[layer]);
      }
      drawDomain();
    });
  });

  $$("#unitToggle button").forEach((btn) => {
    btn.addEventListener("click", () => {
      unitMode = btn.dataset.unit;
      $$("#unitToggle button").forEach((b) => b.classList.toggle("active", b === btn));
      drawDomain();
      drawProfileSlice();
    });
  });

  // ---------- 1D PROFILE SLICE SVG ----------
  function drawProfileSlice() {
    const ix = Number($("#xSliceSlider").value);
    const { n_x, n_y, xs, ys, u_exact, u_sensor, p_exact } = D.grid;
    const xVal = xs[ix];
    $("#sliceIdxLabel").textContent = `${ix} / ${n_x - 1}`;
    $("#sliceXLabel").textContent = unitMode === "phys"
      ? `x = ${xVal.toFixed(4)} m`
      : `x* = ${(xVal / L).toFixed(3)}`;

    const pts = [];
    let maxErr = 0;
    for (let j = 0; j < n_y; j++) {
      const idx = j * n_x + ix;
      pts.push({ y: ys[j], ue: u_exact[idx], us: u_sensor[idx], pe: p_exact[idx] });
      maxErr = Math.max(maxErr, Math.abs(u_sensor[idx] - u_exact[idx]));
    }
    const pSlice = pts[0].pe;
    $("#slicePVal").textContent = unitMode === "phys"
      ? `${pSlice.toFixed(3)} Pa`
      : `${(pSlice / D.nondim.P).toFixed(3)} p*`;
    $("#sliceErrVal").textContent = unitMode === "phys"
      ? `${maxErr.toFixed(5)} m/s`
      : `${(maxErr / D.nondim.U).toFixed(4)} u*`;

    const W = 440, Ht = 278, pl = 52, pr = 18, pt = 14, pb = 38;
    const pw = W - pl - pr, ph = Ht - pt - pb;
    const uScale = unitMode === "phys" ? 1 : D.nondim.U;
    const yScale = unitMode === "phys" ? 1 : H;
    const maxU = (D.derived.u_max / uScale) * 1.12;
    const minU = -0.04 * maxU;
    const yMax = H / yScale;

    const sx = (u) => pl + ((u - minU) / (maxU - minU)) * pw;
    const sy = (y) => pt + (1 - y / yMax) * ph;

    const textCol = cssVar("--text-muted");
    const gridCol = cssVar("--border");
    const cyan = cssVar("--cyan");
    const amber = cssVar("--amber");

    let svg = `<svg viewBox="0 0 ${W} ${Ht}" xmlns="http://www.w3.org/2000/svg">`;
    for (let i = 0; i <= 4; i++) {
      const gy = pt + (ph * i) / 4;
      const yv = ((1 - i / 4) * yMax);
      svg += `<line x1="${pl}" y1="${gy}" x2="${pl + pw}" y2="${gy}" stroke="${gridCol}" stroke-width="1"/>`;
      svg += `<text x="${pl - 6}" y="${gy + 4}" text-anchor="end" fill="${textCol}" font-size="10.5" font-family="Consolas,monospace">${unitMode === "phys" ? yv.toFixed(4) : yv.toFixed(2)}</text>`;

      const gx = pl + (pw * i) / 4;
      const uv = minU + ((maxU - minU) * i) / 4;
      svg += `<line x1="${gx}" y1="${pt}" x2="${gx}" y2="${pt + ph}" stroke="${gridCol}" stroke-width="1"/>`;
      svg += `<text x="${gx}" y="${pt + ph + 15}" text-anchor="middle" fill="${textCol}" font-size="10.5" font-family="Consolas,monospace">${uv.toFixed(unitMode === "phys" ? 3 : 2)}</text>`;
    }

    const lineD = pts.map((d, i) => `${i === 0 ? "M" : "L"}${sx(d.ue / uScale).toFixed(1)},${sy(d.y / yScale).toFixed(1)}`).join(" ");
    svg += `<path d="${lineD}" fill="none" stroke="${cyan}" stroke-width="2.6"/>`;

    pts.forEach((d, idx) => {
      const cx = sx(d.us / uScale).toFixed(1);
      const cy = sy(d.y / yScale).toFixed(1);
      svg += `<circle cx="${cx}" cy="${cy}" r="3.2" fill="${amber}" opacity="0.88" class="slice-pt" data-j="${idx}"/>`;
    });

    svg += `<text x="${pl + pw / 2}" y="${Ht - 6}" text-anchor="middle" fill="${textCol}" font-size="11" font-family="Consolas,monospace">${unitMode === "phys" ? "velocity u [m/s]" : "u* = u / U [-]"}</text>`;
    svg += `<text x="12" y="${pt + ph / 2}" transform="rotate(-90 12 ${pt + ph / 2})" text-anchor="middle" fill="${textCol}" font-size="11" font-family="Consolas,monospace">${unitMode === "phys" ? "y [m]" : "y* [-]"}</text>`;
    svg += `</svg>`;

    const box = $("#profileChart");
    box.innerHTML = svg;
    $$(".slice-pt", box).forEach((el) => {
      el.addEventListener("mousemove", (evt) => {
        const d = pts[Number(el.dataset.j)];
        showTip(`<strong>y = ${d.y.toFixed(5)} m</strong><br>u_exact: ${d.ue.toFixed(5)} m/s<br>u_sensor: ${d.us.toFixed(5)} m/s<br>residual: ${(d.us - d.ue >= 0 ? "+" : "")}${(d.us - d.ue).toFixed(5)} m/s`, evt);
      });
      el.addEventListener("mouseleave", hideTip);
    });
  }
  $("#xSliceSlider").addEventListener("input", () => {
    drawProfileSlice();
    drawDomain();
  });

  // ---------- DAY 11: NOISE × SENSORS LOG-LOG CHART ----------
  let d11Mode = "both";
  const d11ActiveNoises = new Set([1, 2, 5, 10]);
  const noisePalette = { 1: "#10b981", 2: "#38bdf8", 5: "#f59e0b", 10: "#fb7185" };

  function drawNoiseChart() {
    const W = 560, Ht = 300, pl = 54, pr = 22, pt = 18, pb = 42;
    const pw = W - pl - pr, ph = Ht - pt - pb;
    const xs = [10, 20, 50, 100, 200];
    const logMinX = Math.log10(8.5), logMaxX = Math.log10(235);
    const logMinY = Math.log10(0.06), logMaxY = Math.log10(13);
    const sx = (v) => pl + ((Math.log10(v) - logMinX) / (logMaxX - logMinX)) * pw;
    const sy = (v) => pt + (1 - (Math.log10(v) - logMinY) / (logMaxY - logMinY)) * ph;

    const textCol = cssVar("--text-muted");
    const gridCol = cssVar("--border");

    let svg = `<svg viewBox="0 0 ${W} ${Ht}" xmlns="http://www.w3.org/2000/svg">`;
    [0.1, 0.3, 1, 3, 10].forEach((yv) => {
      const gy = sy(yv);
      svg += `<line x1="${pl}" y1="${gy}" x2="${pl + pw}" y2="${gy}" stroke="${gridCol}" stroke-width="1"/>`;
      svg += `<text x="${pl - 7}" y="${gy + 4}" text-anchor="end" fill="${textCol}" font-size="10.5" font-family="Consolas,monospace">${yv}%</text>`;
    });
    xs.forEach((xv) => {
      const gx = sx(xv);
      svg += `<line x1="${gx}" y1="${pt}" x2="${gx}" y2="${pt + ph}" stroke="${gridCol}" stroke-width="1"/>`;
      svg += `<text x="${gx}" y="${pt + ph + 16}" text-anchor="middle" fill="${textCol}" font-size="10.5" font-family="Consolas,monospace">${xv}</text>`;
    });

    const ptsMeta = [];
    Array.from(d11ActiveNoises).sort((a, b) => a - b).forEach((noise) => {
      const rows = D.noise_study.filter((r) => r.noise_pct === noise).sort((a, b) => a.n_sensors - b.n_sensors);
      const col = noisePalette[noise];
      if (d11Mode === "plain" || d11Mode === "both") {
        const d = rows.map((r, i) => `${i === 0 ? "M" : "L"}${sx(r.n_sensors).toFixed(1)},${sy(r.plain_error_pct).toFixed(1)}`).join(" ");
        svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="5 4" opacity="0.78"/>`;
        rows.forEach((r) => {
          ptsMeta.push({ ...r, kind: "Plain", val: r.plain_error_pct, col });
          svg += `<circle cx="${sx(r.n_sensors).toFixed(1)}" cy="${sy(r.plain_error_pct).toFixed(1)}" r="3.4" fill="none" stroke="${col}" stroke-width="2" class="d11-pt" data-i="${ptsMeta.length - 1}"/>`;
        });
      }
      if (d11Mode === "noslip" || d11Mode === "both") {
        const d = rows.map((r, i) => `${i === 0 ? "M" : "L"}${sx(r.n_sensors).toFixed(1)},${sy(r.noslip_error_pct).toFixed(1)}`).join(" ");
        svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.6"/>`;
        rows.forEach((r) => {
          ptsMeta.push({ ...r, kind: "No-Slip", val: r.noslip_error_pct, col });
          svg += `<circle cx="${sx(r.n_sensors).toFixed(1)}" cy="${sy(r.noslip_error_pct).toFixed(1)}" r="4.2" fill="${col}" class="d11-pt" data-i="${ptsMeta.length - 1}"/>`;
        });
      }
      const last = rows[rows.length - 1];
      const ly = sy(d11Mode === "plain" ? last.plain_error_pct : last.noslip_error_pct);
      svg += `<text x="${sx(last.n_sensors) + 7}" y="${ly + 3}" fill="${col}" font-size="10.5" font-weight="600" font-family="Consolas,monospace">${noise}%</text>`;
    });

    svg += `<text x="${pl + pw / 2}" y="${Ht - 7}" text-anchor="middle" fill="${textCol}" font-size="11" font-family="Consolas,monospace">number of sensors (log scale)</text>`;
    svg += `<text x="13" y="${pt + ph / 2}" transform="rotate(-90 13 ${pt + ph / 2})" text-anchor="middle" fill="${textCol}" font-size="11" font-family="Consolas,monospace">mean rel. L2 error (%)</text>`;
    svg += `</svg>`;

    const box = $("#noiseChart");
    box.innerHTML = svg;
    $$(".d11-pt", box).forEach((el) => {
      el.addEventListener("mousemove", (evt) => {
        const m = ptsMeta[Number(el.dataset.i)];
        const ratio = (m.plain_error_pct / m.noslip_error_pct).toFixed(2);
        showTip(`<strong style="color:${m.col}">${m.noise_pct}% noise · n=${m.n_sensors}</strong><br>Plain: ${m.plain_error_pct.toFixed(3)}%<br>No-Slip: ${m.noslip_error_pct.toFixed(3)}%<br>Error cut: <strong>${ratio}×</strong>`, evt);
      });
      el.addEventListener("mouseleave", hideTip);
    });
  }

  $$("#d11Mode button").forEach((btn) => {
    btn.addEventListener("click", () => {
      d11Mode = btn.dataset.mode;
      $$("#d11Mode button").forEach((b) => b.classList.toggle("active", b === btn));
      drawNoiseChart();
    });
  });
  $$("#d11NoiseChips button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const n = Number(btn.dataset.noise);
      if (d11ActiveNoises.has(n) && d11ActiveNoises.size > 1) d11ActiveNoises.delete(n);
      else d11ActiveNoises.add(n);
      btn.classList.toggle("active", d11ActiveNoises.has(n));
      drawNoiseChart();
    });
  });

  // ---------- DAY 12: SENSOR PLACEMENT CHART ----------
  let d12Noise = 2, d12Fit = "noslip";
  const placeCols = { uniform: "#38bdf8", near_walls: "#f59e0b", centre: "#10b981" };

  function drawPlacementChart() {
    const colKey = d12Fit === "plain" ? "plain_error_pct" : "noslip_error_pct";
    const rows = D.placement_study.filter((r) => r.noise_pct === d12Noise);
    const maxVal = Math.max(...rows.map((r) => r[colKey])) * 1.15;

    const winner = d12Fit === "noslip" ? "centre" : "uniform";
    const badge = $("#d12Winner");
    badge.textContent = `Winner: ${winner}`;
    badge.className = `pill ${d12Fit === "noslip" ? "pill-emerald" : "pill-cyan"}`;

    const W = 560, Ht = 300, pl = 52, pr = 16, pt = 18, pb = 42;
    const pw = W - pl - pr, ph = Ht - pt - pb;
    const groups = [10, 20, 50, 100];
    const places = ["uniform", "near_walls", "centre"];
    const gw = pw / groups.length;
    const bw = Math.min(28, (gw - 24) / 3);
    const sy = (v) => pt + (1 - v / maxVal) * ph;

    const textCol = cssVar("--text-muted");
    const gridCol = cssVar("--border");

    let svg = `<svg viewBox="0 0 ${W} ${Ht}" xmlns="http://www.w3.org/2000/svg">`;
    for (let i = 0; i <= 4; i++) {
      const v = (maxVal * i) / 4;
      const gy = sy(v);
      svg += `<line x1="${pl}" y1="${gy}" x2="${pl + pw}" y2="${gy}" stroke="${gridCol}" stroke-width="1"/>`;
      svg += `<text x="${pl - 6}" y="${gy + 4}" text-anchor="end" fill="${textCol}" font-size="10.5" font-family="Consolas,monospace">${v.toFixed(v >= 10 ? 0 : 1)}%</text>`;
    }

    const meta = [];
    groups.forEach((n, gi) => {
      const gx0 = pl + gi * gw + (gw - bw * 3 - 8) / 2;
      places.forEach((kind, pi) => {
        const rec = rows.find((r) => r.n_sensors === n && r.placement === kind);
        const val = rec[colKey];
        const bx = gx0 + pi * (bw + 4);
        const by = sy(val);
        const bh = pt + ph - by;
        meta.push({ ...rec, val });
        svg += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw}" height="${Math.max(1, bh).toFixed(1)}" rx="4" fill="${placeCols[kind]}" opacity="0.92" class="d12-bar" data-i="${meta.length - 1}"/>`;
        svg += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by - 5).toFixed(1)}" text-anchor="middle" fill="${textCol}" font-size="9.5" font-family="Consolas,monospace">${val >= 10 ? val.toFixed(1) : val.toFixed(2)}</text>`;
      });
      svg += `<text x="${pl + gi * gw + gw / 2}" y="${pt + ph + 17}" text-anchor="middle" fill="${textCol}" font-size="11" font-family="Consolas,monospace">n=${n}</text>`;
    });

    svg += `<text x="${pl + pw / 2}" y="${Ht - 7}" text-anchor="middle" fill="${textCol}" font-size="11" font-family="Consolas,monospace">sensor count (${d12Noise}% noise · ${d12Fit === "plain" ? "plain parabola" : "no-slip enforced"})</text>`;
    svg += `<text x="13" y="${pt + ph / 2}" transform="rotate(-90 13 ${pt + ph / 2})" text-anchor="middle" fill="${textCol}" font-size="11" font-family="Consolas,monospace">mean rel. L2 error (%)</text>`;
    svg += `</svg>`;

    const box = $("#placementChart");
    box.innerHTML = svg;
    $$(".d12-bar", box).forEach((el) => {
      el.addEventListener("mousemove", (evt) => {
        const m = meta[Number(el.dataset.i)];
        showTip(`<strong style="color:${placeCols[m.placement]}">${m.placement} · n=${m.n_sensors} (${m.noise_pct}% noise)</strong><br>Plain: ${m.plain_error_pct.toFixed(3)}%<br>No-Slip: ${m.noslip_error_pct.toFixed(3)}%`, evt);
      });
      el.addEventListener("mouseleave", hideTip);
    });
  }

  $$("#d12Noise button").forEach((btn) => {
    btn.addEventListener("click", () => {
      d12Noise = Number(btn.dataset.noise);
      $$("#d12Noise button").forEach((b) => b.classList.toggle("active", b === btn));
      drawPlacementChart();
    });
  });
  $$("#d12Fit button").forEach((btn) => {
    btn.addEventListener("click", () => {
      d12Fit = btn.dataset.fit;
      $$("#d12Fit button").forEach((b) => b.classList.toggle("active", b === btn));
      drawPlacementChart();
    });
  });

  // ---------- LIVE MONTE CARLO SIMULATOR ----------
  let labPlace = "uniform";
  function randNormal() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function fitQuadratic(ys, us) {
    // Normal equations 3x3 for a*y^2 + b*y + c = u
    const M = [[0,0,0],[0,0,0],[0,0,0]], b = [0,0,0];
    for (let i = 0; i < ys.length; i++) {
      const phi = [ys[i] * ys[i], ys[i], 1];
      for (let r = 0; r < 3; r++) {
        b[r] += phi[r] * us[i];
        for (let c = 0; c < 3; c++) M[r][c] += phi[r] * phi[c];
      }
    }
    // Gaussian elimination
    const A = M.map((row, i) => [...row, b[i]]);
    for (let i = 0; i < 3; i++) {
      let maxR = i;
      for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[maxR][i])) maxR = r;
      [A[i], A[maxR]] = [A[maxR], A[i]];
      const piv = A[i][i] || 1e-12;
      for (let c = i; c < 4; c++) A[i][c] /= piv;
      for (let r = 0; r < 3; r++) {
        if (r === i) continue;
        const f = A[r][i];
        for (let c = i; c < 4; c++) A[r][c] -= f * A[i][c];
      }
    }
    return [A[0][3], A[1][3], A[2][3]];
  }
  function runLabSim() {
    const n = Number($("#labSensors").value);
    const noisePct = Number($("#labNoise").value);
    $("#labSensorsVal").textContent = String(n);
    $("#labNoiseVal").textContent = `${noisePct}%`;
    const sigma = noisePct / 100;

    const ys = [], us = [];
    for (let i = 0; i < n; i++) {
      let y;
      if (labPlace === "uniform") y = Math.random();
      else if (labPlace === "centre") y = 0.3 + Math.random() * 0.4;
      else y = i % 2 === 0 ? Math.random() * 0.2 : 1 - Math.random() * 0.2;
      const u = 4 * y * (1 - y) + randNormal() * sigma;
      ys.push(y); us.push(u);
    }

    const [a, b, c] = fitQuadratic(ys, us);
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) {
      const phi = ys[i] * (1 - ys[i]);
      num += phi * us[i];
      den += phi * phi;
    }
    const k = num / (den || 1e-12);

    let errP = 0, errN = 0, normT = 0;
    const grid = [];
    for (let i = 0; i <= 100; i++) {
      const y = i / 100;
      const t = 4 * y * (1 - y);
      const fp = a * y * y + b * y + c;
      const fn = k * y * (1 - y);
      errP += (fp - t) ** 2;
      errN += (fn - t) ** 2;
      normT += t ** 2;
      grid.push({ y, t, fp, fn });
    }
    const plainPct = (Math.sqrt(errP) / Math.sqrt(normT)) * 100;
    const noslipPct = (Math.sqrt(errN) / Math.sqrt(normT)) * 100;
    $("#labPlainErr").textContent = `${plainPct.toFixed(2)}%`;
    $("#labNoslipErr").textContent = `${noslipPct.toFixed(2)}%`;

    const W = 740, Ht = 260, pl = 48, pr = 18, pt = 14, pb = 34;
    const pw = W - pl - pr, ph = Ht - pt - pb;
    const sx = (y) => pl + y * pw;
    const sy = (u) => pt + (1 - (u + 0.2) / 1.45) * ph;
    const textCol = cssVar("--text-muted");
    const gridCol = cssVar("--border");

    let svg = `<svg viewBox="0 0 ${W} ${Ht}" xmlns="http://www.w3.org/2000/svg">`;
    [0, 0.25, 0.5, 0.75, 1.0].forEach((uv) => {
      const gy = sy(uv);
      svg += `<line x1="${pl}" y1="${gy}" x2="${pl + pw}" y2="${gy}" stroke="${gridCol}" stroke-width="1"/>`;
      svg += `<text x="${pl - 6}" y="${gy + 4}" text-anchor="end" fill="${textCol}" font-size="10.5" font-family="Consolas,monospace">${uv.toFixed(2)}</text>`;
    });
    if (labPlace === "centre") {
      svg += `<rect x="${sx(0.3)}" y="${pt}" width="${sx(0.7) - sx(0.3)}" height="${ph}" fill="rgba(16,185,129,0.08)"/>`;
    } else if (labPlace === "near_walls") {
      svg += `<rect x="${sx(0)}" y="${pt}" width="${sx(0.2) - sx(0)}" height="${ph}" fill="rgba(245,158,11,0.08)"/>`;
      svg += `<rect x="${sx(0.8)}" y="${pt}" width="${sx(1) - sx(0.8)}" height="${ph}" fill="rgba(245,158,11,0.08)"/>`;
    }
    const pathT = grid.map((d, i) => `${i === 0 ? "M" : "L"}${sx(d.y).toFixed(1)},${sy(d.t).toFixed(1)}`).join(" ");
    const pathP = grid.map((d, i) => `${i === 0 ? "M" : "L"}${sx(d.y).toFixed(1)},${sy(Math.max(-0.2, Math.min(1.25, d.fp))).toFixed(1)}`).join(" ");
    const pathN = grid.map((d, i) => `${i === 0 ? "M" : "L"}${sx(d.y).toFixed(1)},${sy(d.fn).toFixed(1)}`).join(" ");
    svg += `<path d="${pathT}" fill="none" stroke="${textCol}" stroke-width="1.6" stroke-dasharray="3 3"/>`;
    svg += `<path d="${pathP}" fill="none" stroke="#f59e0b" stroke-width="2.2"/>`;
    svg += `<path d="${pathN}" fill="none" stroke="#38bdf8" stroke-width="2.6"/>`;
    ys.forEach((y, i) => {
      svg += `<circle cx="${sx(y).toFixed(1)}" cy="${sy(Math.max(-0.18, Math.min(1.22, us[i]))).toFixed(1)}" r="3.4" fill="#a78bfa" opacity="0.9"/>`;
    });
    svg += `<text x="${pl + pw / 2}" y="${Ht - 7}" text-anchor="middle" fill="${textCol}" font-size="11" font-family="Consolas,monospace">y* = y / H  (dotted: exact · amber: plain fit · cyan: no-slip fit · violet: sampled sensors)</text>`;
    svg += `</svg>`;
    $("#labChart").innerHTML = svg;
  }
  $$("#labPlace button").forEach((btn) => {
    btn.addEventListener("click", () => {
      labPlace = btn.dataset.place;
      $$("#labPlace button").forEach((b) => b.classList.toggle("active", b === btn));
      runLabSim();
    });
  });
  $("#labSensors").addEventListener("input", runLabSim);
  $("#labNoise").addEventListener("input", runLabSim);
  $("#resampleBtn").addEventListener("click", runLabSim);

  // ---------- STUDY DATA TABLES ----------
  function renderStudyTable(tab) {
    if (tab === "d11") {
      const rows = D.noise_study.map((r) => `
        <tr>
          <td class="mono">${r.noise_pct.toFixed(0)}%</td>
          <td class="mono">${r.n_sensors}</td>
          <td class="mono" style="color:var(--amber)">${r.plain_error_pct.toFixed(4)}%</td>
          <td class="mono" style="color:var(--cyan)">${r.noslip_error_pct.toFixed(4)}%</td>
          <td class="mono" style="color:var(--emerald)">${(r.plain_error_pct / r.noslip_error_pct).toFixed(2)}×</td>
        </tr>`).join("");
      $("#studyTableWrap").innerHTML = `<table><thead><tr><th>Noise</th><th>Sensors</th><th>Plain L2 Error</th><th>No-Slip L2 Error</th><th>Reduction</th></tr></thead><tbody>${rows}</tbody></table>`;
    } else {
      const rows = D.placement_study.map((r) => `
        <tr>
          <td class="mono">${r.noise_pct.toFixed(0)}%</td>
          <td class="mono">${r.n_sensors}</td>
          <td><span class="pill ${r.placement === "centre" ? "pill-emerald" : r.placement === "uniform" ? "pill-cyan" : "pill-amber"}">${r.placement}</span></td>
          <td class="mono" style="color:var(--amber)">${r.plain_error_pct.toFixed(4)}%</td>
          <td class="mono" style="color:var(--cyan)">${r.noslip_error_pct.toFixed(4)}%</td>
        </tr>`).join("");
      $("#studyTableWrap").innerHTML = `<table><thead><tr><th>Noise</th><th>Sensors</th><th>Placement</th><th>Plain L2 Error</th><th>No-Slip L2 Error</th></tr></thead><tbody>${rows}</tbody></table>`;
    }
  }
  $$("#studyTableTab button").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("#studyTableTab button").forEach((b) => b.classList.toggle("active", b === btn));
      renderStudyTable(btn.dataset.tab);
    });
  });

  // ---------- PHYSICS AUDIT & SCALES ----------
  const pr = D.reports.physics;
  const br = D.reports.boundary;
  const ir = D.reports.integration;
  $("#auditList").innerHTML = [
    { name: "Symbolic PDE residual", meta: "Closed-form μ·d²u/dy² − dP/dx", val: pr.pde_residual.pde_residual_symbolic.toFixed(1), cls: "pill-emerald" },
    { name: "Finite-diff PDE residual", meta: `${pr.pde_residual.pde_residual_finite_difference.n_points_checked} interior y-points`, val: pr.pde_residual.pde_residual_finite_difference.max_abs.toExponential(2), cls: "pill-emerald" },
    { name: "No-slip walls (exact)", meta: `u(0)=${pr.boundary_condition_check.u_at_y0}, u(H)=${pr.boundary_condition_check.u_at_yH}`, val: "TRUE", cls: "pill-emerald" },
    { name: "Combined file wall check", meta: `${pr.combined_training_file_boundary_check.wall_points_checked} wall pts checked`, val: "0 VIOLATIONS", cls: "pill-emerald" },
    { name: "Boundary deduplication", meta: `Input rows: ${br.input_rows}`, val: `${br.duplicates_removed} dupes`, cls: "pill-cyan" },
    { name: "Collocation bounds check", meta: `${ir.counts.collocation_points} pts in [0, 1]²`, val: "PASSED", cls: "pill-emerald" },
  ].map((a) => `
    <div class="audit-row">
      <div><strong>${a.name}</strong><div class="meta">${a.meta}</div></div>
      <span class="pill ${a.cls}">${a.val}</span>
    </div>`).join("");

  const nd = D.nondim;
  $("#scaleGrid").innerHTML = [
    ["L", `${nd.L} m`, "Channel length"],
    ["H", `${nd.H} m`, "Channel height"],
    ["U", `${nd.U} m/s`, "Max velocity scale"],
    ["V", `${nd.V} m/s`, "Cross-flow scale U·H/L"],
    ["P", `${nd.P} Pa`, "Pressure drop -dPdx·L"],
    ["CONV_X", nd.CONV_X, "x-mom convection coeff"],
    ["PRES_X", nd.PRES_X, "x-mom pressure coeff"],
    ["ASPECT2", nd.ASPECT2, "(H / L)² aspect ratio²"],
    ["CONV_Y", nd.CONV_Y.toFixed(5), "y-mom convection coeff"],
    ["VISC_Y", nd.VISC_Y.toExponential(3), "y-mom viscous coeff"],
  ].map(([sym, val, desc]) => `
    <div class="scale-item">
      <div class="sym">${sym}</div>
      <div class="val">${val}</div>
      <div class="desc">${desc}</div>
    </div>`).join("");

  // ---------- PIPELINE DAG ----------
  const stages = [
    {
      num: "01", name: "Config Source", file: "config.yaml",
      role: "Single source of truth for physics constants (μ, H, L, dP/dx, ρ), seed=42, grid resolution, and noise level.",
      inputs: ["(root config)"],
      outputs: ["config_loader.py → load_config()"],
      stat: "5 physical constants · 6 dataset settings",
    },
    {
      num: "02", name: "Generate Benchmark", file: "data/generate_benchmark.py",
      role: "Evaluates analytical Poiseuille u(y) and p(x), injects 2% Gaussian sensor noise, samples 60 sparse sensors, 2,000 collocation & 400 BC points.",
      inputs: ["config.yaml"],
      outputs: ["poiseuille_full_grid.csv (1,600)", "poiseuille_sparse_sensors.csv (60)", "collocation_points.csv (2,000)", "boundary_points.csv (400)", "dataset_card.json"],
      stat: "seed = 42 · deterministic RNG",
    },
    {
      num: "03", name: "Preprocess BCs", file: "preprocessing/preprocess_boundary.py",
      role: "Deduplicates boundary rows, normalizes x_norm=x/L & y_norm=y/H into [0,1], and verifies no-slip walls & inlet/outlet pressure labels.",
      inputs: ["data/boundary_points.csv"],
      outputs: ["boundary_points_preprocessed.csv (400)", "preprocess_boundary_report.json"],
      stat: "0 duplicates · physics PASSED",
    },
    {
      num: "04", name: "Integrate Training", file: "preprocessing/integrate_collocation_boundary.py",
      role: "Normalizes collocation points, verifies [0,1] bounds, tags role/point_type, and merges into one PINN-ready CSV.",
      inputs: ["collocation_points.csv", "boundary_points_preprocessed.csv"],
      outputs: ["collocation_points_preprocessed.csv (2,000)", "pinn_training_points_combined.csv (2,400)", "integration_report.json"],
      stat: "2,400 combined training pts",
    },
    {
      num: "05", name: "Physics Residual Gate", file: "preprocessing/physics_residual_check.py",
      role: "Sanity gate proving symbolic & finite-difference Navier-Stokes residuals are ~0 and wall BCs carry zero violations before GPU training.",
      inputs: ["pinn_training_points_combined.csv", "poiseuille_full_grid.csv"],
      outputs: ["physics_residual_report.json"],
      stat: "symbolic 0.0 · FD max 1.01e-11",
    },
    {
      num: "06", name: "Checksum Manifest", file: "generate_dataset_manifest.py",
      role: "Hashes all 7 pipeline CSVs with MD5, records row/column metadata, and diffs against the previous manifest to prove reproducibility.",
      inputs: ["7 tracked CSVs"],
      outputs: ["MANIFEST.json"],
      stat: "7 files tracked · timestamped UTC",
    },
    {
      num: "07", name: "Loader, Studies & CI", file: "pinn_dataset.py · pytest",
      role: "Serves physical or O(1) non-dimensional arrays (NumPy/PyTorch), runs Day 11/12 sensor studies, executes EDA notebook, and enforces 10 pytest checks.",
      inputs: ["pinn_training_points_combined.csv", "nondim.py"],
      outputs: ["noise_sensor_results.csv", "sensor_placement_results.csv", "Week1_EDA.ipynb"],
      stat: "10 / 10 pytest passed (1.31s)",
    },
  ];

  let activeStage = 0;
  function renderDag() {
    $("#dagRow").innerHTML = stages.map((s, i) => `
      <button type="button" class="dag-node ${i === activeStage ? "active" : ""}" data-stage="${i}">
        <div class="step-num"><span>STEP ${s.num}</span><span>→</span></div>
        <div class="step-name">${s.name}</div>
        <div class="step-file">${s.file}</div>
      </button>`).join("");
    const cur = stages[activeStage];
    $("#dagDetail").innerHTML = `
      <div>
        <span class="pill pill-cyan" style="margin-bottom:8px;">Step ${cur.num} · ${cur.file}</span>
        <h3 style="margin-top:4px;">${cur.name}</h3>
        <p class="note-inline" style="margin:4px 0 10px; font-size:13.5px;">${cur.role}</p>
        <span class="pill pill-emerald">${cur.stat}</span>
      </div>
      <div style="display:flex; flex-direction:column; gap:10px;">
        <div class="card-subtle">
          <div class="kpi-label" style="margin-bottom:4px;">Inputs</div>
          <div class="mono" style="font-size:12px;">${cur.inputs.join("<br>")}</div>
        </div>
        <div class="card-subtle">
          <div class="kpi-label" style="margin-bottom:4px;">Outputs</div>
          <div class="mono" style="font-size:12px; color:var(--cyan);">${cur.outputs.join("<br>")}</div>
        </div>
      </div>`;
    $$(".dag-node").forEach((b) => b.addEventListener("click", () => {
      activeStage = Number(b.dataset.stage);
      renderDag();
    }));
  }
  renderDag();

  // ---------- GIT TIMELINE ----------
  $("#commitTimeline").innerHTML = D.commits.map((c) => `
    <div class="commit-item">
      <div class="commit-top">
        <span class="commit-hash">${c.hash}</span>
        <span class="commit-date">${c.date}</span>
      </div>
      <div class="commit-msg">${c.subject}</div>
    </div>`).join("");

  // ---------- MANIFEST TABLE ----------
  $("#manifestMeta").textContent = `Generated ${D.manifest.generated_at_utc.slice(0, 19).replace("T", " ")} UTC · ${D.manifest.file_count} files · seed ${D.manifest.random_seed}`;
  function renderManifest(filter = "") {
    const q = filter.trim().toLowerCase();
    const rows = D.manifest.files.filter((f) =>
      !q || f.path.toLowerCase().includes(q) || (f.columns || []).some((c) => c.toLowerCase().includes(q))
    );
    $("#manifestTable tbody").innerHTML = rows.map((f) => `
      <tr>
        <td class="mono">${f.path}</td>
        <td><span class="pill ${f.status === "OK" ? "pill-emerald" : "pill-rose"}">${f.status}</span></td>
        <td class="mono">${f.rows.toLocaleString()}</td>
        <td class="mono">${f.size_bytes.toLocaleString()}</td>
        <td class="mono" title="${f.md5}">${f.md5.slice(0, 10)}…</td>
        <td>${(f.columns || []).map((c) => `<span class="col-badge ${c.endsWith("_norm") ? "norm" : ""}">${c}</span>`).join("")}</td>
      </tr>`).join("");
  }
  renderManifest();
  $("#manifestSearch").addEventListener("input", (e) => renderManifest(e.target.value));

  // ---------- PYTORCH CODE SNIPPET ----------
  $("#pytorchCode").textContent = D.pytorch_snippet;
  $("#copyCodeBtn").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(D.pytorch_snippet);
      btn.textContent = "✓ Copied";
    } catch (_) {
      btn.textContent = "Select manually";
    }
    setTimeout(() => { btn.textContent = "Copy Snippet"; }, 1800);
  });

  // ---------- TESTS GRID ----------
  $("#testsGrid").innerHTML = D.tests.map((t) => `
    <div class="test-item">
      <div class="test-pass">PASS</div>
      <div>
        <div class="test-name">${t.name}</div>
        <div class="test-desc">${t.file} · ${t.check}</div>
      </div>
    </div>`).join("");

  // ---------- Initial render ----------
  function renderAllCharts() {
    drawDomain();
    drawProfileSlice();
    drawNoiseChart();
    drawPlacementChart();
    runLabSim();
  }
  renderStudyTable("d11");
  renderAllCharts();
})();
