// Day 15: small UX helpers. Runs after app.js.
(() => {
  const D = window.AEROTWIN_DATA;
  const el = (tag, props) => Object.assign(document.createElement(tag), props);

  const skip = el("a", { className: "btn skip", href: "#explorer", textContent: "Skip to dataset explorer" });
  const bar = el("div", { id: "progress" });
  const top = el("button", { id: "toTop", type: "button", className: "btn", textContent: "Back to top", hidden: true });
  top.onclick = () => window.scrollTo({ top: 0 });
  document.body.prepend(skip, bar);
  document.body.append(top);

  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    top.hidden = scrollY < 600;
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Screen readers: announce which toggle buttons are on.
  const toggles = () => document.querySelectorAll(".chip[data-layer], .chip[data-hero-layer], .chip[data-noise], .segmented button");
  const sync = () => toggles().forEach(b => b.setAttribute("aria-pressed", b.classList.contains("active")));
  document.addEventListener("click", () => setTimeout(sync));
  sync();

  // Download the velocity slice currently selected on the slider.
  const slider = document.querySelector("#xSliceSlider");
  const chart = document.querySelector("#profileChart");
  const btn = el("button", { id: "sliceCsv", type: "button", className: "btn", textContent: "Download this slice (CSV)" });
  btn.onclick = () => {
    const { n_x, n_y, xs, ys, u_exact, u_sensor, p_exact } = D.grid;
    const ix = Number(slider.value);
    const rows = ["x_m,y_m,u_exact_mps,u_sensor_mps,p_exact_Pa"];
    for (let j = 0; j < n_y; j++) {
      const i = j * n_x + ix;
      rows.push([xs[ix], ys[j], u_exact[i], u_sensor[i], p_exact[i]].join(","));
    }
    const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    el("a", { href: url, download: `slice_x${ix}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  chart.after(btn);
})();
