"""
Day 12: same sensor count, different placement. Which gives lowest error?

  uniform    : anywhere in the channel
  near_walls : only in y/H < 0.2 or y/H > 0.8
  centre     : only in 0.3 < y/H < 0.7

Fits are the same as in noise_sensor_study.py (plain parabola, no-slip).
Assumption: noise is the same at every position. Real sensors may be worse
(or impossible to place) very close to a wall.
"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from config_loader import load_config
from studies.noise_sensor_study import exact, fit_errors

PLACEMENTS = ["uniform", "near_walls", "centre"]
SENSORS = [10, 20, 50, 100]
NOISE = [0.02, 0.10]
TRIALS = 1000


def place(kind, n, rng):
    if kind == "uniform":
        return rng.uniform(0, 1, n)
    if kind == "centre":
        return rng.uniform(0.3, 0.7, n)
    if kind == "near_walls":   # alternate walls so both get the same count
        d = rng.uniform(0, 0.2, n)
        return np.where(np.arange(n) % 2 == 0, d, 1 - d)
    raise ValueError(kind)


def run(seed, trials=TRIALS):
    rng = np.random.default_rng(seed)
    y_eval = np.linspace(0, 1, 201)
    rows = []
    for noise in NOISE:
        for n in SENSORS:
            for kind in PLACEMENTS:
                errs = []
                for _ in range(trials):
                    y = place(kind, n, rng)
                    u = exact(y) + rng.normal(0, noise, n)
                    errs.append(fit_errors(y, u, y_eval))
                mean = 100 * np.mean(errs, axis=0)
                rows.append({"noise_pct": 100 * noise, "n_sensors": n, "placement": kind,
                             "plain_error_pct": mean[0], "noslip_error_pct": mean[1]})
    return pd.DataFrame(rows)


def main():
    df = run(load_config()["dataset"]["random_seed"])
    df.round(4).to_csv(HERE / "sensor_placement_results.csv", index=False)

    fig, axes = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
    for ax, col, title in zip(axes, ["plain_error_pct", "noslip_error_pct"],
                              ["Plain parabola", "No-slip enforced"]):
        for kind in PLACEMENTS:
            g = df[(df["placement"] == kind) & (df["noise_pct"] == 2)]
            ax.loglog(g["n_sensors"], g[col], marker="o", label=kind)
        ax.set_title(f"{title} (2% noise)")
        ax.set_xlabel("number of sensors")
    axes[0].set_ylabel("mean relative L2 error (%)")
    axes[0].legend()
    fig.tight_layout()
    fig.savefig(HERE / "sensor_placement_study.png", dpi=130)
    print(df.round(3).to_string(index=False))


if __name__ == "__main__":
    main()
